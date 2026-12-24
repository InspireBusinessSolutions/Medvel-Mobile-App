import type { DischargePlan, DischargeStepKey, SummarySection } from '@/backend/types';

import { when } from './clinical';
import { mins } from './work';

type Step = DischargePlan['steps'][number];
export const STEP: Record<DischargeStepKey, { done: string; todo: string }> = {
  DRAFT: { done: 'Summary drafted', todo: 'Write the summary' },
  SIGN: { done: 'Summary signed', todo: 'Sign the summary' },
  TPA_SENT: { done: 'Sent to the TPA desk', todo: 'Send to the TPA desk' },
  TPA_APPROVAL: { done: 'Approved by the insurer', todo: 'Insurer’s approval' },
  PHARMACY: { done: 'Pharmacy returns done', todo: 'Pharmacy returns' },
  BILL: { done: 'Bill settled', todo: 'Bill to be settled' },
  LEFT: { done: 'Patient left', todo: 'Patient to leave' },
};
/** How long a step waits, or why it is stuck. */
export function stepText(s: Step): string {
  if (s.state === 'done') return s.doneAt ? `Done ${when(s.doneAt)}` : 'Done';
  if (s.state === 'blocked') return [`Blocked: ${s.reason}`, s.detail].filter(Boolean).join('. ');
  return [s.detail, s.minutes == null ? 'After the step before' : `Waiting ${mins(s.minutes)}`].filter(Boolean).join(' · ');
}
/** The doctor's own next step, as one line: "Summary for Bed 12 waiting for your signature, 45 min". */
export function nudge(p: DischargePlan): string | null {
  const s = p.steps.find((x) => x.key === p.current);
  if (!s || p.left) return null;
  const who = p.bed ? `Bed ${p.bed}` : p.name;
  if (s.key === 'SIGN') return `Summary for ${who} is waiting for a signature, ${mins(s.minutes ?? 0)}`;
  if (s.key === 'DRAFT') return `Summary for ${who} is not written yet, ${mins(s.minutes ?? 0)}`;
  return null;
}
export const SECTIONS: [SummarySection, string, boolean][] = [
  ['diagnosis', 'Diagnosis', true],
  ['course', 'Hospital course', true],
  ['treatment', 'Treatment given', false],
  ['condition', 'Condition at discharge', true],
  ['medicines', 'Medicines to take at home', false],
  ['advice', 'Advice and warning signs', true],
  ['review', 'Review', false],
];
