import type { ErCase, ErPhase, ErWhy } from '@/backend/types';
import type { Sev } from '@/theme';

/** DA-ER-02: where an ER patient stands. */
export const PHASE: Record<ErPhase, { label: string; tone: Sev }> = {
  waiting: { label: 'Waiting to be seen', tone: 'a' },
  under_treatment: { label: 'Under treatment', tone: 'b' },
  for_admission: { label: 'For admission', tone: 'v' },
  admitted: { label: 'Admitted', tone: 'g' },
  discharged: { label: 'Sent home', tone: 'n' },
  referred: { label: 'Referred elsewhere', tone: 'n' },
  left: { label: 'Left without treatment', tone: 'n' },
};

/** Why the case is on my list. */
export function whyText(c: Pick<ErCase, 'why' | 'doctorName'>): string {
  const WHY: Record<ErWhy, string> = {
    mine: 'You are treating',
    consult: 'Your opinion was asked',
    admission: 'Admission under you',
    department: c.doctorName ?? 'Your department',
    unassigned: 'No doctor yet',
    seen: c.doctorName ? `You saw the patient · with ${c.doctorName}` : 'You saw the patient',
  };
  return WHY[c.why];
}

/** Waits for something only I can do. */
export const needsMe = (c: ErCase) => c.open && (c.consultWaiting || !!c.admission?.askedOfMe || (c.why === 'mine' && c.phase === 'waiting'));
