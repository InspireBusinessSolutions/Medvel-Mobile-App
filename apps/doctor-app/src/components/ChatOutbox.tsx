import { useEffect } from 'react';
import { AppState } from 'react-native';

import { connectivity } from '@/api/connectivity';
import { flushOutbox, openOutbox } from '@/data/chatOutbox';
import { useSession } from '@/session/SessionProvider';

const TRY_AGAIN_MS = 30_000;

/**
 * DA-CHAT-04: hands messages typed offline to the server as soon as it can be
 * reached, whatever screen is open. Renders nothing.
 */
export function ChatOutbox() {
  const { cacheOwner, status } = useSession();
  const userId = cacheOwner?.userId;
  const organizationId = cacheOwner?.organizationId;
  useEffect(() => {
    void openOutbox(userId && organizationId ? { userId, organizationId } : null);
  }, [userId, organizationId]);
  useEffect(() => {
    if (status !== 'signed-in') return;
    void flushOutbox();
    const back = connectivity.onBack(() => void flushOutbox());
    const front = AppState.addEventListener('change', (s) => {
      if (s === 'active') void flushOutbox();
    });
    const timer = setInterval(() => void flushOutbox(), TRY_AGAIN_MS);
    return () => {
      back();
      front.remove();
      clearInterval(timer);
    };
  }, [status]);
  return null;
}
