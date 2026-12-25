import { router } from 'expo-router';

import type { OtBooking } from '@/backend/types';
import { QRow, type ChipTone } from '@/components/work';
import { when } from '@/lib/clinical';
import { clockOf } from '@/lib/work';
import { sev } from '@/theme';

/** DA-OT-01: where the case stands. */
export const STAGE: Record<OtBooking['stage'], { label: string; tone: ChipTone }> = {
  booked: { label: 'Scheduled', tone: '' },
  sent: { label: 'Sent to theatre', tone: 'b' },
  in_theatre: { label: 'In theatre', tone: 'v' },
  in_operation: { label: 'Operation on', tone: 'v' },
  done: { label: 'Done', tone: 'g' },
  past: { label: 'Time over, nothing recorded', tone: 'a' },
};
const ROLE: Record<NonNullable<OtBooking['myRole']>, string> = { surgeon: 'You operate', anaesthetist: 'You give anaesthesia', treating: 'Your patient' };

export const ready = (b: OtBooking) => b.checks.filter((c) => c.done).length;
/** Not started yet: readiness still matters. */
export const isBefore = (b: OtBooking) => b.stage === 'booked' || b.stage === 'sent';
export const bloodGroupText = (g: string | null) => g?.replace(/[_ ]?POS(ITIVE)?$/i, '+').replace(/[_ ]?NEG(ATIVE)?$/i, '−') ?? null;
export const openOt = (id: string) => router.push({ pathname: '/ot-case/[bookingId]', params: { bookingId: id } });

/** `otRow()`: procedure, patient and theatre, team, status, and what is missing (DA-OT-03). */
export function OtRow({ b, last }: { b: OtBooking; last?: boolean }) {
  const stage = STAGE[b.stage];
  const chips: { text: string; tone?: ChipTone }[] = [
    ...(b.emergency ? [{ text: 'Emergency', tone: 'r' as const }] : []),
    { text: stage.label, tone: stage.tone },
    ...(isBefore(b) ? (b.missing.length ? b.missing.map((m) => ({ text: `Missing: ${m.charAt(0).toLowerCase()}${m.slice(1)}`, tone: 'a' as const })) : [{ text: 'Ready', tone: 'g' as const }]) : []),
    ...(b.lateToSend ? [{ text: 'Not sent to theatre yet', tone: 'r' as const }] : []),
    ...(b.hasNotes ? [{ text: 'Operation notes' }] : []),
    ...(b.infective ? [{ text: 'Infective', tone: 'r' as const }] : []),
  ];
  const team = [b.myRole ? ROLE[b.myRole] : null, b.myRole !== 'surgeon' && b.surgeon ? b.surgeon : null, b.myRole !== 'anaesthetist' ? `Anaesthetist: ${b.anesthetist ?? 'not set'}` : null].filter(Boolean).join(' · ');
  return (
    <QRow
      icon="ot"
      tokBg={sev.v[0]}
      tokColor={sev.v[1]}
      title={b.procedure}
      line={`${[b.name, b.bed, b.theatre].filter(Boolean).join(' · ')}\n${team}`}
      chips={chips}
      right={clockOf(b.at)}
      rightStrong
      onPress={() => openOt(b.id)}
      last={last}
      label={`${b.procedure} for ${b.name}, ${when(b.at)}, ${b.theatre}. ${team}. ${chips.map((c) => c.text).join(', ')}`}
    />
  );
}
