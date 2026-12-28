import { router } from 'expo-router';

import type { CriticalResultList } from '@/backend/types';
import { Hint } from '@/components/ui';
import { Empty, Kq, ListCard, QRow, Sec, WorkScreen } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { flagLabel, when } from '@/lib/clinical';
import { useNow } from '@/lib/useNow';
import { ESCALATION, mins } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { sev } from '@/theme';

type CriticalAlert = CriticalResultList['alerts'][number];

function AlertRow({ a, last, now }: { a: CriticalAlert; last?: boolean; now: number }) {
  const open = a.status === 'OPEN';
  const minutes = open ? Math.max(0, Math.floor((now - Date.parse(a.releasedAt)) / 60_000)) : a.minutesOpen;
  const chips = open
    ? [{ text: `Open ${mins(minutes)}`, tone: 'r' as const }, ...(a.level ? [{ text: ESCALATION[a.level] ?? 'Escalated', tone: 'a' as const }] : []), ...(a.assignedToMe ? [] : [{ text: `With ${a.assignedTo.name}`, tone: '' as const }])]
    : a.status === 'ACKNOWLEDGED'
      ? [{ text: a.acknowledged?.byMe ? 'Acknowledged by you' : `Acknowledged by ${a.acknowledged?.by ?? 'a doctor'}`, tone: 'g' as const }, ...(a.acknowledged?.kind === 'KNOWN_EXPECTED' ? [{ text: 'Known / expected', tone: '' as const }] : [])]
      : [{ text: 'Withdrawn by the lab', tone: '' as const }];
  return (
    <QRow
      icon="warn"
      tokBg={open ? sev.r[0] : sev.n[0]}
      tokColor={open ? sev.r[1] : sev.n[1]}
      title={`${a.test} ${a.value}${a.unit ? ` ${a.unit}` : ''}`}
      meta={flagLabel(a.flag)}
      line={[a.patientName, a.bed ? `Bed ${a.bed}` : a.inEr ? 'ER' : null].filter(Boolean).join(' · ')}
      chips={chips}
      right={when(a.releasedAt)}
      rightStrong={open}
      dim={a.status === 'WITHDRAWN'}
      onPress={() => router.push({ pathname: '/critical/[alertId]', params: { alertId: a.id } })}
      last={last}
      label={`${a.test} ${a.value} for ${a.patientName}. ${open ? `Open for ${minutes} minutes` : a.status.toLowerCase()}`}
    />
  );
}

/** Critical results sent to me (4.4): open ones to acknowledge, then the last 48 hours. */
export default function CriticalListScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<CriticalResultList>('critical:list', () => backend.listCriticalResults(), { everyMs: 60 * 1000 });
  const now = useNow(30_000);
  return (
    <WorkScreen title="Critical results" subtitle="Acknowledge to stop the escalation" load={load} label="critical results">
      {(d) => {
        const open = d.alerts.filter((a) => a.status === 'OPEN');
        const done = d.alerts.filter((a) => a.status !== 'OPEN');
        return (
          <>
            <Kq
              items={[
                { label: 'Open', value: String(open.length) },
                { label: 'Last 48 hours', value: String(d.alerts.length) },
              ]}
            />
            <Sec>NEEDS ACKNOWLEDGING</Sec>
            <ListCard>{open.length ? open.map((a, i) => <AlertRow key={a.id} a={a} now={now} last={i === open.length - 1} />) : <Empty>Nothing open. Well done.</Empty>}</ListCard>
            {done.length ? (
              <>
                <Sec>DONE</Sec>
                <ListCard>
                  {done.map((a, i) => (
                    <AlertRow key={a.id} a={a} now={now} last={i === done.length - 1} />
                  ))}
                </ListCard>
              </>
            ) : null}
            <Hint>A critical value is sent the moment the lab enters it. If no one acknowledges it, it escalates (by default): a second alert and phone call at 10 minutes, the head of department at 20, the duty doctor and medical director at 30.</Hint>
          </>
        );
      }}
    </WorkScreen>
  );
}
