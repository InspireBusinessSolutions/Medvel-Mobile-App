import type { AiFeatures } from '@/backend/types';
import { useSession } from '@/session/SessionProvider';

import { useCachedLoad } from './useCachedLoad';

const OFF: AiFeatures = { freeQuestions: false, voiceNotes: false, drafts: false, documentReading: false, scribe: false, limitReached: false };
/** The AI features the hospital switched on. All off until the server says otherwise. */
export function useAi(): AiFeatures {
  const { backend, status } = useSession();
  const load = useCachedLoad<AiFeatures>('ai', () => backend.getAi());
  return status === 'offline' ? OFF : (load.data ?? OFF);
}
