import { useSyncExternalStore } from 'react';

/**
 * How many things are waiting for the doctor (the orange number on the bell).
 * Home and Notifications set it from what they load; the app bar shows it.
 */
let count = 0;
const listeners = new Set<() => void>();

export function setInboxCount(n: number) {
  if (n === count) return;
  count = n;
  listeners.forEach((l) => l());
}

export function useInboxCount(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => count,
  );
}
