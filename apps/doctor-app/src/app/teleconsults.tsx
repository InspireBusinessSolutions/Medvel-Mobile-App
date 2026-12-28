import { router } from 'expo-router';

import type { TeleRow } from '@/backend/types';
import { Hint } from '@/components/ui';
import { Empty, ListCard, QRow, Sec, WorkScreen, type ChipTone } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { ageSex } from '@/lib/clinical';
import { TELE_LEVEL, telePayment, teleState } from '@/lib/tele';
import { useNow } from '@/lib/useNow';
import { clockOf } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** DA-OPD-04, 05: today's teleconsultations; urgent answers put a patient first. */
export default function TeleconsultsScreen() {
  const { backend } = useSession();
  const load = useCachedLoad('teleconsults', () => backend.listTeleconsults(), { everyMs: 15_000 });
  const now = useNow();
  const row = (t: TeleRow, i: number, list: TeleRow[]) => {
    const pay = telePayment(t);
    const chips: { text: string; tone: ChipTone }[] = [{ text: t.kind === 'VIDEO' ? 'Video' : 'Chat', tone: 'b' }, ...(t.triage ? [TELE_LEVEL[t.triage.level]] : []), ...(pay ? [pay] : [])];
    const over = t.state === 'ended' || t.state === 'no_show' || t.state === 'cancelled';
    return <QRow key={t.id} tok={clockOf(t.at)} title={t.patient} meta={ageSex(t.age, t.gender)} line={t.triage ? t.triage.problem || t.triage.reasons.join(', ') || 'No problem written' : 'Has not answered the questions yet'} chips={chips} right={teleState(t, now)} rightColor={t.state === 'ready' ? colors.warnDeep : t.state === 'with_doctor' ? colors.brand : undefined} rightStrong={t.state === 'ready' || t.state === 'with_doctor'} dim={over} last={i === list.length - 1} onPress={() => router.push({ pathname: '/teleconsult/[teleId]', params: { teleId: t.id } })} />;
  };
  return (
    <WorkScreen title="Teleconsults" subtitle="Video and chat, today" load={load} label="teleconsultations">
      {(d) => {
        const waiting = d.consults.filter((t) => t.state === 'ready' || t.state === 'with_doctor');
        const booked = d.consults.filter((t) => t.state === 'booked');
        const over = d.consults.filter((t) => ['ended', 'no_show', 'cancelled'].includes(t.state));
        return (
          <>
            <Sec right={String(waiting.length)}>ONLINE NOW</Sec>
            <ListCard>{waiting.length ? waiting.map(row) : <Empty>No patient is waiting online.</Empty>}</ListCard>
            {booked.length ? <><Sec right={String(booked.length)}>BOOKED</Sec><ListCard>{booked.map(row)}</ListCard></> : null}
            {over.length ? <><Sec>FINISHED</Sec><ListCard>{over.map(row)}</ListCard></> : null}
            <Hint>Patients answer short questions first. Warning signs come to the top and ring your phone; “see soon” moves up by half an hour. The questions only decide the order.</Hint>
          </>
        );
      }}
    </WorkScreen>
  );
}
