import { useState } from 'react';

import { useSession } from '@/session/SessionProvider';

/** Runs one server action at a time, with its error in words. `run` returns true when it worked. */
export function useAction() {
  const { status } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<unknown>): Promise<boolean> => {
    if (busy) return false;
    if (status === 'offline') {
      setError('This needs a connection. Nothing was saved.');
      return false;
    }
    setBusy(key);
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Not saved. Try again.');
      return false;
    } finally {
      setBusy(null);
    }
  };
  return { busy, error, setError, run };
}
