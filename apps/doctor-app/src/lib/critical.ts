import type { CriticalAlert, CriticalAlertDetail } from '@/backend/types';

/** "45 min", "2 h 5 min". */
export function minutesText(m: number): string {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/** Who is told next and when, while a result is open (DA-CRIT-04). */
export function nextStep(a: Pick<CriticalAlert, 'level' | 'nextEscalationAt'>, e: CriticalAlertDetail['escalation'] | null, now = Date.now()): string {
  if (!a.nextEscalationAt) return 'Everyone in the escalation chain has been told.';
  const inMin = Math.max(0, Math.ceil((Date.parse(a.nextEscalationAt) - now) / 60_000));
  const when = inMin <= 0 ? 'any moment now' : `in ${minutesText(inMin)}`;
  switch (a.level) {
    case 0:
      return `Second alert and a phone call ${when}${e ? ` (at ${e.secondPushMinutes} minutes)` : ''}.`;
    case 1:
      return `Goes to the head of department ${when}${e ? ` (at ${e.seniorMinutes} minutes)` : ''}.`;
    default:
      return `Goes to the duty doctor and medical director ${when}${e ? ` (at ${e.dutyDoctorMinutes} minutes)` : ''}.`;
  }
}

export const LEVEL_LABEL = ['Sent', 'Second alert', 'Head of department told', 'Duty doctor told'];

export function routedLabel(routedAs: string): string | null {
  if (routedAs === 'ON_CALL') return 'Sent to you as on-call: the treating doctor is off duty';
  if (routedAs === 'REASSIGNED') return 'Passed on by another doctor';
  return null;
}

/** The record line under the patient name: "71F · ICU-4 · CKD 4". */
export function patientBits(a: Pick<CriticalAlert, 'age' | 'gender' | 'ward' | 'bed' | 'inEr' | 'diagnosis'>): string {
  const sex = a.gender === 'MALE' ? 'M' : a.gender === 'FEMALE' ? 'F' : '';
  return [a.age != null ? `${a.age}${sex}` : sex || null, a.bed ? `Bed ${a.bed}` : a.ward, a.inEr ? 'ER' : null, a.diagnosis].filter(Boolean).join(' · ');
}
