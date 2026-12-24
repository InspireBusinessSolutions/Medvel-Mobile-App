import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';

import { isCacheUsable, makeCacheEntry, type CacheOwner } from '@/lib/cachePolicy';
import { utf8Decode, utf8Encode } from '@/lib/utf8';
import { KEYS, deleteSecure, getSecure, setSecure } from '@/security/secureStorage';

/**
 * Last loaded data, for instant display and offline reading (NFR-02, NFR-05).
 *
 * - One file, encrypted with AES-256-GCM. The key is random, created on first
 *   save and kept in secure storage (this device only, not backed up).
 * - Bound to the signed-in doctor at one hospital; anyone else gets nothing.
 * - Patient data expires 24 hours after it was saved. The "last looked" times
 *   (visit IDs and times only, no patient data) are kept longer.
 * - clearOfflineCache() deletes the file and the key (sign-out, remote sign-out,
 *   PIN wipe), so any surviving copy can no longer be decrypted.
 */
const FILE_NAME = 'doctor.cache';
export const PATIENT_DATA_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const FILE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/** Most entries kept; the oldest go first. */
const MAX_ENTRIES = 150;
/**
 * Keys that outlive the 24-hour limit: the last-looked times (no patient data), and
 * chat messages not sent yet, which must not vanish because the phone was offline.
 */
const LONG_LIVED = new Set(['seen', 'chat-outbox']);

interface Item {
  savedAt: number;
  data: unknown;
}

type Store = Record<string, Item>;

let memory: { owner: CacheOwner; store: Store } | null = null;
let writing: Promise<void> = Promise.resolve();

const sameOwner = (a: CacheOwner, b: CacheOwner) => a.userId === b.userId && a.organizationId === b.organizationId;
const file = () => new File(Paths.document, FILE_NAME);

async function loadKey(create: boolean): Promise<Crypto.AESEncryptionKey | null> {
  const stored = await getSecure(KEYS.cacheKey);
  if (stored) return Crypto.AESEncryptionKey.import(stored, 'base64');
  if (!create) return null;
  const key = await Crypto.AESEncryptionKey.generate();
  await setSecure(KEYS.cacheKey, await key.encoded('base64'));
  return key;
}

function fresh(store: Store, now: number): Store {
  const out: Store = {};
  for (const [k, item] of Object.entries(store)) {
    if (!item || typeof item.savedAt !== 'number' || item.savedAt > now + 60_000) continue;
    if (!LONG_LIVED.has(k) && now - item.savedAt >= PATIENT_DATA_MAX_AGE_MS) continue;
    out[k] = item;
  }
  return out;
}

async function readFile(owner: CacheOwner, now: number): Promise<Store> {
  try {
    const f = file();
    if (!f.exists) return {};
    const key = await loadKey(false);
    if (!key) {
      await clearOfflineCache();
      return {};
    }
    const sealed = Crypto.AESSealedData.fromCombined(await f.text());
    const plain = await Crypto.aesDecryptAsync(sealed, key, { output: 'bytes' });
    const entry: unknown = JSON.parse(utf8Decode(plain));
    if (!isCacheUsable(entry, owner, now, FILE_MAX_AGE_MS)) {
      await clearOfflineCache();
      return {};
    }
    const data = (entry as { data: unknown }).data;
    return data && typeof data === 'object' ? fresh(data as Store, now) : {};
  } catch {
    // Tampered, truncated or from a lost key: unusable, remove it.
    await clearOfflineCache();
    return {};
  }
}

async function storeFor(owner: CacheOwner, now = Date.now()): Promise<Store> {
  if (memory && sameOwner(memory.owner, owner)) return memory.store;
  const store = await readFile(owner, now);
  memory = { owner, store };
  return store;
}

async function persist(owner: CacheOwner, store: Store, now: number) {
  const key = await loadKey(true);
  if (!key) return;
  const plain = utf8Encode(JSON.stringify(makeCacheEntry(owner, store, now)));
  const sealed = await Crypto.aesEncryptAsync(plain, key);
  await file().write(await sealed.combined('base64'));
}

/** The saved copy for this key, or null (missing, expired, someone else's). */
export async function getCached<T>(owner: CacheOwner, key: string, now = Date.now()): Promise<{ data: T; savedAt: number } | null> {
  const store = await storeFor(owner, now);
  const item = store[key];
  if (!item) return null;
  if (!LONG_LIVED.has(key) && now - item.savedAt >= PATIENT_DATA_MAX_AGE_MS) return null;
  return { data: item.data as T, savedAt: item.savedAt };
}

export async function putCached(owner: CacheOwner, key: string, data: unknown, now = Date.now()): Promise<void> {
  const store = await storeFor(owner, now);
  store[key] = { savedAt: now, data };
  const keys = Object.keys(store);
  if (keys.length > MAX_ENTRIES) {
    keys
      .filter((k) => !LONG_LIVED.has(k))
      .sort((a, b) => store[a].savedAt - store[b].savedAt)
      .slice(0, keys.length - MAX_ENTRIES)
      .forEach((k) => delete store[k]);
  }
  const snapshot = { ...store };
  writing = writing.then(() => persist(owner, snapshot, now)).catch(() => undefined);
  await writing;
}

/** Whether anything readable is saved for this doctor (decides offline vs unreachable). */
export async function hasOfflineData(owner: CacheOwner, now = Date.now()): Promise<boolean> {
  const store = await storeFor(owner, now);
  return Object.keys(store).some((k) => !LONG_LIVED.has(k));
}

export async function clearOfflineCache(): Promise<void> {
  memory = null;
  try {
    const f = file();
    if (f.exists) f.delete();
  } catch {
    // Deleting the key below still makes any leftover file unreadable.
  }
  await deleteSecure(KEYS.cacheKey).catch(() => undefined);
}
