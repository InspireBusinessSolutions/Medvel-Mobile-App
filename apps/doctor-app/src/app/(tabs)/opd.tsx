import { router } from 'expo-router';
import { Alert } from 'react-native';

import type { OpdPatient, OpdToday } from '@/backend/types';
import { Hint, RoundButton } from '@/components/ui';
import { Empty, Kq, ListCard, QRow, Sec, WorkScreen } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { ageSex } from '@/lib/clinical';
import { clockOf, dayName, mins } from '@/lib/work';
import { useNow } from '@/lib/useNow';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

const EVERY_MIN = 60 * 1000;

function right(p: OpdPatient, now: number): { text: string; color?: string; strong?: boolean } {
  if (p.status === 'seen') return { text: 'Seen' };
  if (p.status === 'no_show') return { text: 'No-show', color: colors.danger };
  if (p.status === 'waiting') return { text: p.arrivedAt ? `Waiting ${mins(Math.max(0, Math.round((now - Date.parse(p.arrivedAt)) / 60000)))}` : 'Arrived' };
  return { text: clockOf(p.at), strong: true };
}

/** Prototype OPD tab: today's queue in token order — who is waiting and for how long, who is booked, who was seen. */
export default function OpdScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<OpdToday>('opd', () => backend.getOpdToday(), { everyMs: EVERY_MIN });
  const c = load.data?.counts;
  const now = useNow();
  return (
    <WorkScreen tab title="OPD" subtitle={c && load.data ? `${dayName(load.data.businessDate)} · ${c.waiting} waiting · ${c.booked} booked · ${c.seen} seen` : 'Today’s clinic'} right={<RoundButton icon="cal" label="Calendar" onPress={() => router.navigate('/calendar')} />} load={load} label="OPD queue">
      {(d) => {
        const open = d.patients.filter((p) => p.status === 'waiting' || p.status === 'booked');
        const done = d.patients.filter((p) => p.status === 'seen' || p.status === 'no_show');
        const token = (p: OpdPatient) => String(d.patients.indexOf(p) + 1);
        const row = (p: OpdPatient, i: number, list: OpdPatient[]) => {
          const r = right(p, now);
          return (
            <QRow
              key={p.id}
              tok={token(p)}
              title={p.name}
              meta={ageSex(p.age, p.gender)}
              line={[p.kind === 'walk_in' ? 'Walk-in' : `Appointment ${clockOf(p.at)}`, p.complaint].filter(Boolean).join(' · ')}
              chips={[{ text: p.status === 'waiting' ? 'Arrived' : p.status === 'booked' ? 'Not arrived yet' : p.status === 'seen' ? 'Seen' : 'Did not come', tone: p.status === 'waiting' ? 'g' : p.status === 'no_show' ? 'r' : p.status === 'seen' ? '' : 'b' }]}
              right={r.text}
              rightColor={r.color}
              rightStrong={r.strong}
              dim={p.status === 'seen' || p.status === 'no_show'}
              last={i === list.length - 1}
              onPress={() =>
                p.visitId
                  ? router.push({ pathname: '/patient/[visitId]', params: { visitId: p.visitId, tab: 'summary' } })
                  : Alert.alert(p.name, 'The visit opens once the front desk checks the patient in.')
              }
            />
          );
        };
        return (
          <>
            <ListCard>{open.length ? open.map((p, i) => row(p, i, open)) : <Empty>{d.patients.length ? 'Everyone booked today has been seen.' : 'No OPD patients booked for you today.'}</Empty>}</ListCard>
            {done.length ? (
              <>
                <Sec>SEEN TODAY</Sec>
                <ListCard>{done.map((p, i) => row(p, i, done))}</ListCard>
              </>
            ) : null}
            <Kq
              items={[
                { label: 'Seen today', value: String(d.counts.seen) },
                { label: 'Still to come', value: String(d.counts.waiting + d.counts.booked) },
              ]}
            />
            <Hint>Appointments and walk-ins with you today, in time order. The front desk checks patients in; tap a patient to open their visit.</Hint>
          </>
        );
      }}
    </WorkScreen>
  );
}
