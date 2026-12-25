import { useEffect, useState } from 'react';

import { getCached, putCached } from '@/cache/offlineCache';
import type { CacheOwner } from '@/lib/cachePolicy';

/**
 * DA-HOME-04: when the doctor last looked at each patient, kept on this phone
 * (visit IDs and times only). "What changed" shows what is newer than this;
 * opening the patient marks it seen. On the first use nothing is new; after
 * that a patient who joins the list counts from just before their admission,
 * so a new admission under me shows until I open it.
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
export async function seenTimes(owner: CacheOwner, visits: { visitId: string; admittedAt: string }[], now = new Date(), serverSeen?: Record<string, string>): Promise<SeenMap> {
  const map = { ...(await load(owner)) };
  let changed = false;
  const firstUse = !Object.keys(map).length && !Object.keys(serverSeen ?? {}).length;
  for (const { visitId: id, admittedAt } of visits) {
    const serverAt = serverSeen?.[id];
    if (serverAt && (!map[id] || serverAt > map[id])) {
      map[id] = serverAt;
      changed = true;
      continue;
    }
    if (!map[id]) {
      map[id] = firstUse ? now.toISOString() : new Date(Date.parse(admittedAt) - 1).toISOString();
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
