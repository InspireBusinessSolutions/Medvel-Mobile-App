import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { PatientOverview } from '@/backend/types';
import { AllergyPill, Button, Notice } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { useAction } from '@/components/useAction';
import { CardSec, PCard, WorkScreen } from '@/components/work';
import { useAi } from '@/data/useAi';
import { useCachedLoad } from '@/data/useCachedLoad';
import { day, when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** DA-AI-06: past visits, diagnoses, treatments and key results on one screen, straight from the record. */
export default function OverviewScreen() {
  const { visitId } = useLocalSearchParams<{ visitId: string }>();
  const { backend } = useSession();
  const load = useCachedLoad<PatientOverview>(`p:${visitId}:overview`, () => backend.getOverview(visitId));
  const ai = useAi();
  const { busy, error, run } = useAction();
  const [lines, setLines] = useState<string[] | null>(null);
  return (
    <WorkScreen title="One-page summary" subtitle={load.data ? [load.data.name, load.data.mrn].join(' · ') : null} load={load} label="the summary">
      {(o) => (
        <>
          {o.allergies ? <View style={{ alignItems: 'flex-start' }}><AllergyPill>{o.allergies}</AllergyPill></View> : null}
          {error ? <Notice tone="r">{error}</Notice> : null}
          {lines ? (
            <PCard style={{ gap: 6 }}>
              <CardSec>WRITTEN BY AI. CHECK IT BELOW</CardSec>
              {lines.map((l, i) => <Text key={i} style={s.text}>{`• ${l}`}</Text>)}
            </PCard>
          ) : ai.drafts ? <Button size="small" kind="secondary" icon="spark" label="Sum it up in a few lines (AI)" busy={busy === 'brief'} onPress={() => void run('brief', async () => setLines((await backend.draftBrief(visitId)).lines))} /> : null}
          <PCard style={{ gap: 6 }}>
            <CardSec>NOW</CardSec>
            <Row label={o.now.type === 'IPD' ? 'Admitted' : 'Visit'} value={when(o.now.startedAt)} />
            <Row label="Came with" value={o.now.complaint} />
            <Row label="Diagnosis" value={o.now.diagnosis} />
            <Row label="Plan" value={o.now.plan} />
            <Row label="Long-term conditions" value={o.longTermConditions} />
            <Row label="Medicines now" value={o.medicinesNow.map((m) => `${m.name} ${m.dosage}, ${m.frequency}`).join('\n')} />
          </PCard>
          <PCard style={{ gap: 6 }}>
            <CardSec>KEY RESULTS, ABNORMAL FIRST</CardSec>
            {!o.results.length ? <Text style={s.meta}>No results in the last year.</Text> : null}
            {o.results.map((r) => {
              const bad = !!r.flag && r.flag !== 'NORMAL';
              return (
                <View key={r.name + r.at} style={s.result}>
                  <Text style={[s.text, { flex: 1 }]}>{r.name}</Text>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[s.value, bad && { color: colors.danger }]}>{[r.value, r.unit, bad ? `(${r.flag!.toLowerCase().replace('_', ' ')})` : null].filter(Boolean).join(' ')}</Text>
                    <Text style={s.meta}>{`${day(r.at)}${r.before ? `, before ${r.before}` : ''}`}</Text>
                  </View>
                </View>
              );
            })}
            {o.scans.map((x) => <Row key={x.id} label={`${x.name}${x.at ? `, ${day(x.at)}` : ''}`} value={x.impression} />)}
          </PCard>
          {o.outside.length ? (
            <PCard style={{ gap: 6 }}>
              <CardSec>OUTSIDE REPORTS, CHECKED BY A DOCTOR</CardSec>
              {o.outside.map((r) => <Row key={r.id} label={`${r.title}${r.reportDate ? `, ${day(r.reportDate)}` : ''}`} value={[r.summary, r.values.filter((v) => v.flag === 'HIGH' || v.flag === 'LOW').map((v) => `${v.name} ${v.value} ${v.unit} (${v.flag.toLowerCase()})`).join(', ')].filter(Boolean).join('\n')} />)}
            </PCard>
          ) : null}
          <PCard style={{ gap: 6 }}>
            <CardSec>PAST VISITS</CardSec>
            {!o.visits.length ? <Text style={s.meta}>This is the first visit here.</Text> : null}
            {o.visits.map((v) => <Row key={v.visitId} label={`${v.type === 'IPD' ? 'Admission' : 'OP visit'}, ${day(v.startedAt)}, ${v.doctorName}`} value={[v.diagnosis ?? v.complaint ?? 'No diagnosis written', v.treatment].filter(Boolean).join('\n')} />)}
            {o.operations.map((x) => <Row key={x.id} label={`Operation, ${day(x.at)}`} value={x.name} />)}
            {o.medicinesBefore.length ? <Row label="Medicines in the last year" value={o.medicinesBefore.join(', ')} /> : null}
          </PCard>
          <Button size="small" kind="secondary" label="Open the full record" onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId } })} />
        </>
      )}
    </WorkScreen>
  );
}
const Row = ({ label, value }: { label: string; value: string | null }) => (value?.trim() ? <View><Text style={s.meta}>{label}</Text><Text style={s.text}>{value}</Text></View> : null);

const s = StyleSheet.create({
  text: { fontSize: 14, lineHeight: 20, color: colors.text },
  value: { fontSize: 14, fontWeight: '700', color: colors.text },
  meta: { fontSize: 12.5, color: colors.muted },
  result: { flexDirection: 'row', gap: 10, paddingVertical: 4 },
});
