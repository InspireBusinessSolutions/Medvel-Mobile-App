import { router } from 'expo-router';

import type { ConsultRequest } from '@/backend/types';
import { ListRow, Pill } from '@/components/ui';
import { when } from '@/lib/clinical';
import { URGENCY, consultPlace, consultStage } from '@/lib/consults';
import { mins } from '@/lib/work';

/** How long each step took, for example "seen after 6 min · opinion after 48 min". */
export function consultTimes(q: ConsultRequest): string {
  if (q.status === 'REQUESTED') return `${q.late ? 'waiting' : 'asked'} ${mins(q.elapsedMinutes)}${q.late ? '' : ' ago'}`;
  return [q.seenMinutes != null ? `${q.erCaseId ? 'attending' : 'seen'} after ${mins(q.seenMinutes)}` : null, q.patientSeenMinutes != null ? `patient seen after ${mins(q.patientSeenMinutes)}` : null, q.opinionMinutes != null ? `opinion after ${mins(q.opinionMinutes)}` : null].filter(Boolean).join(' · ') || `asked ${when(q.requestedAt)}`;
}

/** One consult in a list: `patient` names the patient first, otherwise the doctors come first. */
export function ConsultRow({ q, first, patient }: { q: ConsultRequest; first?: boolean; patient?: boolean }) {
  const stage = consultStage(q);
  const u = URGENCY[q.urgency];
  const to = q.doctorName ?? q.department;
  const people = q.direction === 'to_me' ? `From ${q.requestedByName}` : q.direction === 'by_me' ? `To ${to}` : `${q.requestedByName} to ${to}`;
  const place = consultPlace(q);
  return (
    <ListRow
      first={first}
      icon={q.transfer ? 'swap' : q.er && !q.visitId ? 'siren' : 'stet'}
      tone={stage.tone === 'r' ? 'r' : u.tone}
      title={patient ? q.patientName : `${q.transfer ? 'Transfer of care' : q.department} · ${to}`}
      time={when(q.requestedAt)}
      body={[[patient ? (q.transfer ? 'Transfer of care' : null) : null, people, patient && place ? place : null].filter(Boolean).join(' · '), q.question, consultTimes(q)].join('\n')}
      tags={
        <>
          <Pill tone={PILL[stage.tone]}>{stage.label}</Pill>
          {q.urgency !== 'ROUTINE' ? <Pill tone={q.urgency === 'EMERGENCY' ? 'critical' : 'warn'}>{u.label}</Pill> : null}
        </>
      }
      unread={q.direction === 'to_me' && q.status === 'REQUESTED'}
      onPress={() => router.push({ pathname: '/consult/[consultId]', params: { consultId: q.id } })}
    />
  );
}

export const PILL = { r: 'critical', a: 'warn', b: 'info', g: 'good', v: 'violet', n: 'neutral' } as const;
