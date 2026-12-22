import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { ApiError } from '@/api/client';
import { getCached, putCached } from '@/cache/offlineCache';
import { useSession } from '@/session/SessionProvider';

/** Mounted loads by key, so a save on one screen can reload what other screens show. */
const mounted = new Map<string, Set<() => Promise<void>>>();

/** Reload, silently, every mounted load whose key starts with this prefix (after a save). */
export function invalidate(prefix: string) {
  for (const [key, reloads] of mounted) if (key.startsWith(prefix)) reloads.forEach((r) => void r());
}

export interface CachedLoad<T> {
  data: T | null;
  /** When the data on screen was loaded from the server (epoch ms). */
  updatedAt: number | null;
  /** True only on the first load, when there is nothing to show yet (skeleton). */
  loading: boolean;
  /** True while a pull-to-refresh started by the user runs. */
  pulling: boolean;
  error: ApiError | Error | null;
  /** The data on screen came from this phone's saved copy (offline). */
  fromCache: boolean;
  /** Reload; `pull` = the user pulled down (shows the spinner). */
  reload: (pull?: boolean) => Promise<void>;
}

interface State<T> {
  /** The owner and key this state belongs to; state for another key is ignored. */
  for: string;
  data: T | null;
  updatedAt: number | null;
  done: boolean;
  error: ApiError | Error | null;
  fromCache: boolean;
}

/**
 * Loads data with the saved copy first (instant, and readable offline), then
 * the server. Background reloads are silent: the old data stays on screen.
 * Reloads by itself when the app returns to the front, when the connection
 * returns, and every `everyMs`. `key` null = do not load.
 */
export function useCachedLoad<T>(key: string | null, load: () => Promise<T>, opts: { everyMs?: number } = {}): CachedLoad<T> {
  const { cacheOwner, status } = useSession();
  const ownerKey = cacheOwner ? `${cacheOwner.userId}@${cacheOwner.organizationId}` : null;
  const scope = key && ownerKey ? `${ownerKey}|${key}` : '';
  const [state, setState] = useState<State<T> | null>(null);
  const [pulling, setPulling] = useState(false);
  const loadRef = useRef(load);
  const ownerRef = useRef(cacheOwner);
  const fromCacheRef = useRef(false);
  // Declared before the loading effects, so they always see the latest values.
  useEffect(() => {
    loadRef.current = load;
    ownerRef.current = cacheOwner;
  });
  const online = status === 'signed-in';
  const current = state && state.for === scope ? state : null;

  const reload = useCallback(
    async (pull = false) => {
      if (!scope || !key) return;
      if (pull) setPulling(true);
      try {
        const next = await loadRef.current();
        fromCacheRef.current = false;
        setState({ for: scope, data: next, updatedAt: Date.now(), done: true, error: null, fromCache: false });
        const owner = ownerRef.current;
        if (owner) await putCached(owner, key, next).catch(() => undefined);
      } catch (e) {
        const error = e instanceof Error ? e : new Error('Could not load.');
        setState((prev) => (prev && prev.for === scope ? { ...prev, done: true, error } : { for: scope, data: null, updatedAt: null, done: true, error, fromCache: false }));
      } finally {
        if (pull) setPulling(false);
      }
    },
    [scope, key],
  );

  useEffect(() => {
    if (!key || !scope) return;
    const set = mounted.get(key) ?? new Set();
    const r = () => reload();
    set.add(r);
    mounted.set(key, set);
    return () => {
      set.delete(r);
      if (set.size === 0) mounted.delete(key);
    };
  }, [key, scope, reload]);

  // Saved copy first, then the server.
  useEffect(() => {
    if (!key || !scope) return;
    let active = true;
    (async () => {
      const owner = ownerRef.current;
      const saved = owner ? await getCached<T>(owner, key).catch(() => null) : null;
      if (!active) return;
      if (saved) {
        fromCacheRef.current = true;
        setState({ for: scope, data: saved.data, updatedAt: saved.savedAt, done: true, error: null, fromCache: true });
      }
      if (online) await reload();
      else if (!saved) setState({ for: scope, data: null, updatedAt: null, done: true, error: new ApiError('network', 'No connection.'), fromCache: false });
    })();
    return () => {
      active = false;
    };
    // online is read once here; the next effect reloads when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  // Back online, back to the front, or on a timer: reload silently.
  useEffect(() => {
    if (!scope || !online) return;
    // The connection returned while the saved copy was on screen.
    const back = fromCacheRef.current ? setTimeout(() => void reload(), 0) : null;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void reload();
    });
    const timer = opts.everyMs
      ? setInterval(() => {
          if (AppState.currentState === 'active') void reload();
        }, opts.everyMs)
      : null;
    return () => {
      if (back) clearTimeout(back);
      sub.remove();
      if (timer) clearInterval(timer);
    };
  }, [scope, online, opts.everyMs, reload]);

  return {
    data: current?.data ?? null,
    updatedAt: current?.updatedAt ?? null,
    loading: !!key && !current?.done,
    pulling,
    error: current?.error ?? null,
    fromCache: current?.fromCache ?? false,
    reload,
  };
}
