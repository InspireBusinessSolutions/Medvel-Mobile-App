import type { DraftMedicine } from '@/backend/types';

/** Medicines read from a photo or a conversation, on their way to the prescription screen. Kept in memory only. */
const waiting = new Map<string, { from: string; medicines: DraftMedicine[] }>();
export const leaveRxDraft = (visitId: string, from: string, medicines: DraftMedicine[]) => { waiting.set(visitId, { from, medicines }); };
export const peekRxDraft = (visitId: string) => waiting.get(visitId) ?? null;
export const clearRxDraft = (visitId: string) => { waiting.delete(visitId); };
