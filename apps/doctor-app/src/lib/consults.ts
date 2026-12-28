import type { ConsultRequest, ConsultStepKind, ConsultUrgency } from '@/backend/types';
import type { Sev } from '@/theme';

import { bedLabel } from './clinical';

export const URGENCY: Record<ConsultUrgency, { label: string; tone: Sev }> = {
  ROUTINE: { label: 'Routine', tone: 'n' },
  URGENT: { label: 'Urgent', tone: 'a' },
  EMERGENCY: { label: 'Emergency', tone: 'r' },
};

/** Where a consult stands, in words (DA-REF-02). */
export function consultStage(q: ConsultRequest): { label: string; tone: Sev } {
  if (q.declinedAt) return { label: 'Declined', tone: 'a' };
  if (q.acceptedAt) return { label: 'Care taken over', tone: 'g' };
  if (q.erCaseId && q.status === 'REQUESTED') return q.late ? { label: 'Nobody attending in time', tone: 'r' } : { label: 'Waiting', tone: 'a' };
  if (q.erCaseId && q.status === 'SEEN') return q.patientSeenAt ? { label: 'Patient seen', tone: 'g' } : { label: 'Attending', tone: 'b' };
  switch (q.status) {
    case 'REQUESTED':
      return q.late ? { label: 'Not seen in time', tone: 'r' } : { label: 'Requested', tone: 'a' };
    case 'SEEN':
      return { label: 'Seen', tone: 'b' };
    case 'OPINION_ADDED':
      return { label: 'Opinion added', tone: 'g' };
    case 'CLOSED':
      return { label: 'Closed', tone: 'n' };
  }
}

export const STEP_LABEL: Record<ConsultStepKind, string> = {
  REQUESTED: 'Requested',
  NOTIFIED: 'Alert sent',
  PUSH_FAILED: 'Alert did not reach a phone',
  SEEN: 'Seen',
  ESCALATED: 'Not seen in time, passed on',
  NO_RECIPIENT: 'Nobody else to pass it to',
  OPINION: 'Opinion added',
  ACCEPTED: 'Took over the care',
  DECLINED: 'Declined to take over',
  CLOSED: 'Closed',
  PATIENT_SEEN: 'Patient seen',
};

/** In the ER, taking the request means going to the patient. */
export const stepLabel = (kind: ConsultStepKind, er: boolean): string => (er && kind === 'SEEN' ? 'Attending' : (STEP_LABEL[kind] ?? kind));

/** Where the patient is: "ER bay 3", or the bed once admitted. */
export const consultPlace = (q: ConsultRequest): string => (q.er && !q.visitId ? `ER${q.er.bay ? ` bay ${q.er.bay.replace(/^bay\s*/i, '')}` : ''}` : bedLabel(q));
