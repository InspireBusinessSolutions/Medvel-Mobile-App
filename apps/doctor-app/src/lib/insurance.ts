import type { PatientRow } from '@/backend/types';
import type { Sev } from '@/theme';

const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

const STATUS: Record<string, { label: string; tone: Sev }> = {
  NOT_REQUESTED: { label: 'Not requested', tone: 'a' },
  PENDING: { label: 'Waiting for approval', tone: 'a' },
  APPROVED: { label: 'Approved', tone: 'g' },
  PARTIALLY_APPROVED: { label: 'Partly approved', tone: 'a' },
  REJECTED: { label: 'Rejected', tone: 'r' },
};
/** Pre-authorisation as the insurance desk recorded it. */
export function preAuth(status: string | null | undefined): { label: string; tone: Sev } {
  if (!status) return { label: 'Not recorded', tone: 'n' };
  return STATUS[status] ?? { label: status, tone: 'n' };
}

type Cover = Pick<PatientRow, 'preAuthorizedAmount' | 'runningBill'>;
/** The approved amount against the running bill (DA-INS-01). Null when either is not known. */
export function cover(p: Cover): { over: number; percent: number | null; text: string; tone: Sev } | null {
  const { preAuthorizedAmount: approved, runningBill: bill } = p;
  if (approved == null || bill == null) return null;
  const over = bill - approved;
  const percent = approved > 0 ? Math.round((bill / approved) * 100) : null;
  if (over > 0) return { over, percent, text: `${rupees(over)} over the approved amount`, tone: 'r' };
  return { over, percent, text: `${rupees(-over)} of the approval left`, tone: percent != null && percent >= 80 ? 'a' : 'g' };
}

export { rupees };
