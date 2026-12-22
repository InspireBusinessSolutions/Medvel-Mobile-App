import { useEffect, useState } from 'react';

import { getCached, putCached } from '@/cache/offlineCache';
import type { CacheOwner } from '@/lib/cachePolicy';

/**
 * DA-HOME-04: when the doctor last looked at each patient, kept on this phone
 * (visit IDs and times only). "What changed" shows what is newer than this;
 * opening the patient marks it seen. A patient never opened counts from the
 * time it first appeared on this phone, so day one does not list everything.
 */
type SeenMap = Record<string, string>;

let memory: { ownerKey: string; map: SeenMap } | null = null;
const listeners = new Set<() => void>();
const keyOf = (o: CacheOwner) => `${o.userId}@${o.organizationId}`;

async function load(owner: CacheOwner): Promise<SeenMap> {
  if (memory?.ownerKey === keyOf(owner)) return memory.map;
  const saved = await getCached<SeenMap>(owner, 'seen').catch(() => null);
  memory = { ownerKey: keyOf(owner), map: saved?.data ?? {} };
  return memory.map;
}

async function save(owner: CacheOwner, map: SeenMap) {
  memory = { ownerKey: keyOf(owner), map };
  listeners.forEach((l) => l());
  await putCached(owner, 'seen', map).catch(() => undefined);
}

/** Last looked times for these visits; visits not seen before start now. */
export async function seenTimes(owner: CacheOwner, visitIds: string[], now = new Date()): Promise<SeenMap> {
  const map = { ...(await load(owner)) };
  let changed = false;
  for (const id of visitIds) {
    if (!map[id]) {
      map[id] = now.toISOString();
      changed = true;
    }
  }
  if (changed) await save(owner, map);
  return map;
}

export async function markSeen(owner: CacheOwner, visitId: string, at = new Date()) {
  const map = { ...(await load(owner)), [visitId]: at.toISOString() };
  await save(owner, map);
}

/** Re-renders when any patient is marked seen. */
export function useSeenVersion(): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    const l = () => setV((x) => x + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return v;
}

/** The last looked times already loaded (empty until seenTimes or markSeen ran). */
export function seenSnapshot(owner: CacheOwner | null): SeenMap {
  return owner && memory?.ownerKey === keyOf(owner) ? memory.map : {};
}

export function forgetSeenInMemory() {
  memory = null;
}
