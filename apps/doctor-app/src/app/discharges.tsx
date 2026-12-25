import { router } from 'expo-router';
import { View } from 'react-native';

import type { DischargePlan, DischargePlans, DischargesToday } from '@/backend/types';
import { PatientCard } from '@/components/PatientCard';
import { Hint, LoadError, Notice } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { Empty, ListCard, PCard, Pc2, Sec, SmallButton, Stepz, WorkScreen } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { bedLabel } from '@/lib/clinical';
import { STEP, nudge, stepText } from '@/lib/discharge';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** DA-DIS-02: my planned discharges with the current step and red flags, then who went home today. */
export default function DischargesScreen() {
  const { backend, user } = useSession();
  const plans = useCachedLoad<DischargePlans>('discharge-plans', () => backend.listDischargePlans(), { everyMs: 60_000 });
  const gone = useCachedLoad<DischargesToday>('discharges', () => backend.listDischargesToday(), { everyMs: 2 * 60 * 1000 });
  return (
    <WorkScreen title="Discharges today" subtitle="What each one waits for" load={plans} label="discharges">
      {(d) => {
        const open = d.patients.filter((p) => !p.left);
        const nudges = open.map((p) => ({ p, text: nudge(p), minutes: p.steps.find((x) => x.key === p.current)?.minutes ?? 0 })).filter((n) => n.text).sort((a, b) => b.minutes - a.minutes);
        return (
          <>
            {nudges.map(({ p, text, minutes }) => (
              <Notice key={p.visitId} tone={minutes >= 45 ? 'a' : 'b'} icon="edit" title={text!} onPress={() => router.push({ pathname: '/discharge-summary/[visitId]', params: { visitId: p.visitId } })}>
                {p.doctorId === user?.id ? p.name : `${p.name}, for ${p.doctor}`}
              </Notice>
            ))}
            <Sec right={String(open.length)}>PLANNED</Sec>
            {open.length ? open.map((p) => <PlanCard key={p.visitId} p={p} />) : <Empty>No discharge planned. Open a patient and tap Discharge.</Empty>}
            <Sec right={gone.data ? String(gone.data.patients.length) : undefined}>WENT HOME TODAY</Sec>
            {gone.error && !gone.data ? <LoadError error={gone.error} onRetry={() => void gone.reload()} hasData={false} /> : null}
            {gone.data ? (
              <ListCard>
                {gone.data.patients.length ? gone.data.patients.map((p) => (
                  <View key={p.visitId} style={{ paddingBottom: 8 }}>
                    <PatientCard p={p} last onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId: p.visitId, tab: 'summary' } })} />
                    <View style={{ flexDirection: 'row', paddingHorizontal: 8 }}>
                      <SmallButton icon="cal" label="Review and check-ins" onPress={() => router.push({ pathname: '/review/[visitId]', params: { visitId: p.visitId } })} />
                    </View>
                  </View>
                )) : <Empty>None of your patients has been discharged today.</Empty>}
              </ListCard>
            ) : null}
            <Hint>Results that arrive after a patient goes home still reach you under “Needs you now”.</Hint>
          </>
        );
      }}
    </WorkScreen>
  );
}

function PlanCard({ p }: { p: DischargePlan }) {
  const now = p.steps.find((x) => x.key === p.current);
  const stuck = p.steps.filter((x) => x.state === 'blocked' && x.key !== p.current);
  return (
    <PCard style={{ gap: 8 }}>
      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{`${p.name} · ${bedLabel(p)}`}</Text>
      <Stepz states={p.steps.map((x) => (x.state === 'done' ? 'ok' : x.state === 'blocked' ? 'blk' : x.minutes == null ? 'na' : 'wait'))} />
      {[now, ...stuck].map((x) => x ? <Text key={x.key} style={{ fontSize: 13.5, color: x.state === 'blocked' ? colors.danger : colors.text }}><Text style={{ fontWeight: '700' }}>{STEP[x.key].todo}: </Text>{stepText(x)}</Text> : null)}
      {p.flags.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>{p.flags.map((f) => <Pc2 key={f} tone={/critical|NEWS/i.test(f) ? 'r' : 'a'}>{f}</Pc2>)}</View> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <SmallButton primary={p.current === 'DRAFT' || p.current === 'SIGN'} label="Summary" accessibilityLabel={`Discharge summary of ${p.name}`} onPress={() => router.push({ pathname: '/discharge-summary/[visitId]', params: { visitId: p.visitId } })} />
        <SmallButton label="All steps" accessibilityLabel={`All discharge steps of ${p.name}`} onPress={() => router.push({ pathname: '/discharge/[visitId]', params: { visitId: p.visitId } })} />
      </View>
    </PCard>
  );
}
