import type { TeleRow } from '@/backend/types';
import type { ChipTone } from '@/components/work';
import { mins } from '@/lib/work';

export const TELE_LEVEL: Record<'URGENT' | 'SOON' | 'ROUTINE', { text: string; tone: ChipTone }> = { URGENT: { text: 'Urgent', tone: 'r' }, SOON: { text: 'See soon', tone: 'a' }, ROUTINE: { text: 'No warning signs', tone: 'g' } };
export const SINCE: Record<string, string> = { TODAY: 'Since today', DAYS: 'For a few days', WEEKS: 'For weeks or longer' };

export function teleState(t: TeleRow, now: number): string {
  switch (t.state) {
    case 'ready': return t.joinedAt ? `Waiting ${mins(Math.max(0, Math.round((now - Date.parse(t.joinedAt)) / 60_000)))}` : 'Waiting';
    case 'with_doctor': return 'With you';
    case 'ended': return 'Done';
    case 'no_show': return 'Did not join';
    case 'cancelled': return 'Cancelled';
    default: return t.triage ? 'Not online now' : 'Link not opened';
  }
}
export function telePayment(t: TeleRow): { text: string; tone: ChipTone } | null {
  if (!t.fee) return null;
  const rs = `₹${t.fee.toLocaleString('en-IN')}`;
  return t.payment === 'PAID' ? { text: `${rs} paid`, tone: 'g' } : t.payment === 'WAITING' ? { text: `${rs} not paid`, tone: 'a' } : t.payment === 'REFUND_DUE' ? { text: 'Refund due', tone: 'a' } : t.payment === 'REFUNDED' ? { text: 'Refunded', tone: '' } : null;
}
