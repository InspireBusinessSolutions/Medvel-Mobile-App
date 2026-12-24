/**
 * NFR-05: when saved data may be shown.
 *
 * - Saved data belongs to one user at one hospital; anyone else gets nothing.
 * - The file expires after CACHE_MAX_AGE_MS unless a shorter limit is passed
 *   (patient data: 24 hours, see offlineCache).
 * - A clock set backwards (saved "in the future") is treated as unusable.
 */
export const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface CacheOwner {
  userId: string;
  organizationId: string;
}

export interface CacheEntry<T> {
  /** Raise when a screen's data changes shape, so a copy saved by an older version is not used. */
  v: 4;
  owner: CacheOwner;
  savedAt: number;
  data: T;
}

export function makeCacheEntry<T>(owner: CacheOwner, data: T, now: number): CacheEntry<T> {
  return { v: 4, owner, savedAt: now, data };
}

export function isCacheUsable(entry: unknown, owner: CacheOwner, now: number, maxAgeMs = CACHE_MAX_AGE_MS): entry is CacheEntry<unknown> {
  if (!entry || typeof entry !== 'object') return false;
  const e = entry as Partial<CacheEntry<unknown>>;
  if (e.v !== 4 || typeof e.savedAt !== 'number' || !e.owner) return false;
  if (e.owner.userId !== owner.userId || e.owner.organizationId !== owner.organizationId) return false;
  if (e.savedAt > now + 60_000) return false;
  return now - e.savedAt < maxAgeMs;
}
