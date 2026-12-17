import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';

import type { AskAnswer } from '@/backend/types';
import type { CacheOwner } from '@/lib/cachePolicy';
import { utf8Decode, utf8Encode } from '@/lib/utf8';
import { KEYS, deleteSecure, getSecure, setSecure } from '@/security/secureStorage';

/**
 * The Ask chat: questions and answers, kept on this phone after the app closes.
 *
 * - Saved encrypted (AES-256-GCM) with its own random key in secure storage, like the
 *   saved figures; the file holds only ciphertext.
 * - Bound to one user at one hospital; another account on this phone sees nothing.
 * - The last 30 turns from the last 30 days. Deleted (file and key) on sign-out.
 */
export interface AskTurn {
  id: string;
  question: string;
  status: 'asking' | 'done' | 'failed';
  answer: AskAnswer | null;
  error: string | null;
  /** When it was asked (ms). */
  askedAt: number;
}

const MAX_TURNS = 30;
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const FILE_NAME = 'ask-chat.cache';

let turns: AskTurn[] = [];
let owner: CacheOwner | null = null;
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const newId = () => `q${Date.now().toString(36)}${(seq += 1)}`;
const sameOwner = (a: CacheOwner | null, b: CacheOwner | null) => !!a && !!b && a.userId === b.userId && a.organizationId === b.organizationId;

const chatFile = () => new File(Paths.document, FILE_NAME);

async function loadKey(create: boolean): Promise<Crypto.AESEncryptionKey | null> {
  const stored = await getSecure(KEYS.askKey);
  if (stored) return Crypto.AESEncryptionKey.import(stored, 'base64');
  if (!create) return null;
  const key = await Crypto.AESEncryptionKey.generate();
  await setSecure(KEYS.askKey, await key.encoded('base64'));
  return key;
}

function isTurn(v: unknown): v is AskTurn {
  const t = v as Partial<AskTurn> | null;
  return !!t && typeof t.id === 'string' && typeof t.question === 'string' && (t.status === 'done' || t.status === 'failed') && typeof t.askedAt === 'number';
}

/** Only finished turns from the last 30 days, newest 30. */
const keep = (list: AskTurn[], now = Date.now()) => list.filter((t) => t.status !== 'asking' && now - t.askedAt < MAX_AGE_MS && t.askedAt <= now + 60_000).slice(-MAX_TURNS);

async function deleteSaved() {
  try {
    const f = chatFile();
    if (f.exists) f.delete();
  } catch {
    // Deleting the key below still makes a leftover file unreadable.
  }
  await deleteSecure(KEYS.askKey).catch(() => undefined);
}

// Saves run one after another, so an older save never overwrites a newer one.
let saving: Promise<void> = Promise.resolve();
function save() {
  const who = owner;
  const list = keep(turns);
  saving = saving.then(async () => {
    try {
      if (!who) return;
      if (!list.length) {
        await deleteSaved();
        return;
      }
      const key = await loadKey(true);
      if (!key) return;
      const sealed = await Crypto.aesEncryptAsync(utf8Encode(JSON.stringify({ v: 1, owner: who, turns: list })), key);
      const f = chatFile();
      if (!f.exists) f.create();
      await f.write(await sealed.combined('base64'));
    } catch {
      // Not saved: the chat still shows until the app closes.
    }
  });
}

async function readSaved(who: CacheOwner): Promise<AskTurn[]> {
  try {
    const f = chatFile();
    if (!f.exists) return [];
    const key = await loadKey(false);
    if (!key) return [];
    const plain = await Crypto.aesDecryptAsync(Crypto.AESSealedData.fromCombined(await f.text()), key, { output: 'bytes' });
    const data = JSON.parse(utf8Decode(plain)) as { v?: number; owner?: CacheOwner; turns?: unknown[] };
    if (data.v !== 1 || !sameOwner(data.owner ?? null, who) || !Array.isArray(data.turns)) return [];
    return keep(data.turns.filter(isTurn));
  } catch {
    return [];
  }
}

export const askHistory = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: () => turns,
  /** Shows this account's saved chat (once per account); questions asked meanwhile stay after it. */
  async load(who: CacheOwner) {
    if (sameOwner(owner, who)) return;
    owner = who;
    const saved = await readSaved(who);
    if (!sameOwner(owner, who)) return;
    const ids = new Set(turns.map((t) => t.id));
    turns = [...saved.filter((t) => !ids.has(t.id)), ...turns].slice(-MAX_TURNS);
    emit();
  },
  start(question: string): string {
    const id = newId();
    turns = [...turns, { id, question, status: 'asking' as const, answer: null, error: null, askedAt: Date.now() }].slice(-MAX_TURNS);
    emit();
    return id;
  },
  /** Asks the same question again in place (regenerate): the old answer is replaced. */
  restart(id: string) {
    turns = turns.map((t) => (t.id === id ? { ...t, status: 'asking' as const, answer: null, error: null, askedAt: Date.now() } : t));
    emit();
  },
  finish(id: string, result: { answer: AskAnswer } | { error: string }) {
    turns = turns.map((t) => (t.id !== id ? t : 'answer' in result ? { ...t, status: 'done', answer: result.answer } : { ...t, status: 'failed', error: result.error }));
    emit();
    save();
  },
  /** The user cleared the chat: gone from the screen and from the phone. */
  clearChat() {
    turns = turns.filter((t) => t.status === 'asking');
    emit();
    save();
  },
  /** Sign-out: forget the chat and delete the saved copy and its key. */
  async clear() {
    turns = [];
    owner = null;
    emit();
    saving = saving.then(deleteSaved);
    await saving;
  },
};
