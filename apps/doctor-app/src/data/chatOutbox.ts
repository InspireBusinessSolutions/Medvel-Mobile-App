import * as Crypto from 'expo-crypto';
import { useSyncExternalStore } from 'react';

import { ApiError, isTransient } from '@/api/client';
import type { ChatAttachment, ChatMessage } from '@/backend/types';
import { getCached, putCached } from '@/cache/offlineCache';
import { invalidate } from '@/data/useCachedLoad';
import type { CacheOwner } from '@/lib/cachePolicy';
import { backend } from '@/session/runtime';

/**
 * DA-CHAT-04: messages this phone has not handed to the server yet. They are
 * kept in the encrypted store, so they survive closing the app, and go out in
 * the order they were written once the server can be reached. Each has its own
 * id: the server stores a message once, however often the phone sends it.
 */
export interface OutboxMessage {
  clientMessageId: string;
  conversationId: string;
  text: string;
  attachments: ChatAttachment[];
  createdAt: string;
  /** The server refused it; it waits for the doctor to send again or delete it. */
  failed: string | null;
}

/** Listed in offlineCache's LONG_LIVED, so it outlives the 24-hour limit for saved patient data. */
const KEY = 'chat-outbox';
const NONE: OutboxMessage[] = [];

let owner: CacheOwner | null = null;
let items: OutboxMessage[] = NONE;
let sending = false;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Called with each message once the server has stored it. */
const sentListeners = new Set<(m: ChatMessage) => void>();
export const onMessageSent = (l: (m: ChatMessage) => void) => {
  sentListeners.add(l);
  return () => void sentListeners.delete(l);
};

const same = (a: CacheOwner | null, b: CacheOwner | null) => a?.userId === b?.userId && a?.organizationId === b?.organizationId;

function show(next: OutboxMessage[]) {
  items = next;
  listeners.forEach((l) => l());
}
async function store(next: OutboxMessage[]) {
  show(next);
  if (owner) await putCached(owner, KEY, next).catch(() => undefined);
}

/** At sign-in: what is still waiting for this doctor. Nobody else's messages are ever shown or sent. */
export async function openOutbox(next: CacheOwner | null) {
  if (same(owner, next)) return;
  owner = next;
  show(NONE);
  if (!next) return;
  const saved = await getCached<OutboxMessage[]>(next, KEY).catch(() => null);
  if (!same(owner, next)) return;
  // A message written while the saved ones were being read comes after them.
  if (saved?.data.length) show([...saved.data, ...items.filter((m) => !saved.data.some((s) => s.clientMessageId === m.clientMessageId))]);
  void flushOutbox();
}

export async function queueMessage(conversationId: string, text: string, attachments: ChatAttachment[] = []) {
  await store([...items, { clientMessageId: Crypto.randomUUID(), conversationId, text, attachments, createdAt: new Date().toISOString(), failed: null }]);
  void flushOutbox();
}

export async function retryMessage(clientMessageId: string) {
  await store(items.map((m) => (m.clientMessageId === clientMessageId ? { ...m, failed: null } : m)));
  void flushOutbox();
}

export async function discardMessage(clientMessageId: string) {
  await store(items.filter((m) => m.clientMessageId !== clientMessageId));
}

/** Sends what waits, oldest first. Stops when the server cannot be reached; the next call goes on from there. */
export async function flushOutbox() {
  if (sending) return;
  sending = true;
  let sent = false;
  try {
    for (;;) {
      const from = owner;
      const next = items.find((m) => !m.failed);
      if (!from || !next) return;
      try {
        const stored = await backend.sendChatMessage(next.conversationId, { text: next.text, attachmentIds: next.attachments.map((a) => a.id), clientMessageId: next.clientMessageId });
        if (!same(owner, from)) return;
        sent = true;
        // The chat on screen gets the stored message before the waiting copy goes, so it never blinks away.
        sentListeners.forEach((l) => l(stored));
        await store(items.filter((m) => m.clientMessageId !== next.clientMessageId));
      } catch (e) {
        if (!same(owner, from) || !refused(e)) return;
        await store(items.map((m) => (m.clientMessageId === next.clientMessageId ? { ...m, failed: e instanceof Error ? e.message : 'The server did not accept it.' } : m)));
      }
    }
  } finally {
    sending = false;
    if (sent) invalidate('chats');
  }
}

/** Trying the same message again would give the same answer. */
const refused = (e: unknown) => e instanceof ApiError && !isTransient(e) && !['unauthorized', 'upgrade_required', 'config'].includes(e.kind);

export const useOutbox = () => useSyncExternalStore(subscribe, () => items, () => NONE);
export const outboxCount = () => items.length;
