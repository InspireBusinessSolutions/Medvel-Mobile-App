import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ErCaseDetail } from '@/backend/types';
import { ConsultRow } from '@/components/ConsultRow';
import { ErNotes, ErSnapshot } from '@/components/ErSnapshot';
import { NewsSettings } from '@/components/News';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, Group, GroupLabel, Hint, LoadError, Notice, Pill, Updated, page } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { VitalTrend } from '@/components/VitalTrend';
import { MY_PATIENTS_KEY } from '@/data/myPatients';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { clearAlertPush } from '@/device/push';
import { ageSex, when } from '@/lib/clinical';
import { PHASE, whyText } from '@/lib/er';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** One ER patient: triage, vitals, notes and consults, and what I can do (DA-ER-01, 03, 04). */
export default function ErCaseScreen() {
  const { caseId } = useLocalSearchParams<{ caseId: string }>();
  const { backend, status } = useSession();
  const load = useCachedLoad<ErCaseDetail>(`er:${caseId}`, () => backend.getErCase(caseId), { everyMs: 30_000 });
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const c = load.data;

  const act = async (name: string, run: () => Promise<void>, after: string) => {
    if (status === 'offline') return setError('This needs a connection. Nothing was changed.');
    setBusy(name);
    setError(null);
    setDone(null);
    try {
      await run();
      setAsking(false);
      setDone(after);
      void clearAlertPush(caseId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
    } finally {
      // Also after a refusal: a colleague may have been first. Covers the list and this case.
      invalidate('er');
      invalidate('home');
      invalidate(MY_PATIENTS_KEY);
      await load.reload();
      setBusy(null);
    }
  };
  const canAttend = !!c?.open && c.why !== 'mine' && (c.why === 'unassigned' || c.why === 'department');
  const askedOfMe = !!c?.admission?.askedOfMe;
  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <ScreenHeader
        title={c?.name ?? 'ER patient'}
        subtitle={c ? [ageSex(c.age, c.gender), c.caseNumber, whyText(c)].filter(Boolean).join(' · ') : undefined}
        extra={
          c ? (
            <View style={s.pills}>
              <Pill onDark="accent">{PHASE[c.phase].label}</Pill>
              <Pill onDark="muted">{c.mrn}</Pill>
              {c.doctorName ? <Pill onDark="muted">{`With ${c.doctorName}`}</Pill> : null}
            </View>
          ) : null
        }
      />
      <View style={page.body}>
        <ScrollView style={page.fill} contentContainerStyle={s.content}>
          {!c ? (
            load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData={false} /> : <Skeleton variant="details" label="Loading the ER patient" />
          ) : (
            <>
              {load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData /> : null}
              {done ? <Notice tone="g">{done}</Notice> : null}
              {error ? <Notice tone="r">{error}</Notice> : null}

              {c.consultId ? (
                <Notice tone={c.consultWaiting ? 'r' : 'b'} icon="stet" title={c.consultWaiting ? 'The ER asks for your opinion' : 'You are consulted on this patient'} onPress={() => router.push({ pathname: '/consult/[consultId]', params: { consultId: c.consultId! } })}>
                  Tap to open the consult.
                </Notice>
              ) : null}
              {c.admission ? (
                <Notice tone="a" icon="bed" title={askedOfMe ? 'Admission under your care requested' : `For admission${c.admission.doctorName ? ` under ${c.admission.doctorName}` : ''}`}>
                  {[c.admission.ward, c.admission.remarks, c.admission.at ? `asked ${when(c.admission.at)}` : null].filter(Boolean).join(' · ')}
                </Notice>
              ) : null}

              <ErSnapshot c={c} />

              {c.open ? (
                <Card style={{ gap: 10 }}>
                  {asking ? (
                    <>
                      <Text style={s.line}>{`${c.name} is admitted, and you become the treating doctor in the ward. The admission desk gives the bed.`}</Text>
                      <Button label="Accept the admission" onPress={() => void act('admit', () => backend.admitErCase(caseId), 'Admitted under your care.')} busy={busy === 'admit'} disabled={!!busy} />
                      <Button label="Back" kind="secondary" size="small" onPress={() => setAsking(false)} disabled={!!busy} />
                    </>
                  ) : (
                    <>
                      {canAttend || (c.why === 'mine' && c.phase === 'waiting') ? <Button label="I am treating this patient" onPress={() => void act('attend', () => backend.attendErCase(caseId), 'You are treating this patient.')} busy={busy === 'attend'} disabled={!!busy} /> : null}
                      {askedOfMe ? <Button label="Accept admission under my care" icon="bed" onPress={() => setAsking(true)} disabled={!!busy} /> : null}
                      <Button label="Write an ER note" icon="edit" kind={canAttend || askedOfMe ? 'secondary' : 'primary'} onPress={() => router.push({ pathname: '/er-note/[caseId]', params: { caseId } })} disabled={!!busy} />
                      <Button label="Ask for a consult or admission" icon="stet" kind="secondary" onPress={() => router.push({ pathname: '/consult-request/[visitId]', params: { visitId: caseId, er: '1' } })} disabled={!!busy} />
                      {!askedOfMe && c.phase !== 'waiting' ? <Button label="Admit under my care" icon="bed" kind="secondary" onPress={() => setAsking(true)} disabled={!!busy} /> : null}
                    </>
                  )}
                </Card>
              ) : null}
              {c.visitId ? <Button label="Open ward record" onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId: c.visitId!, tab: 'summary' } })} /> : null}
              {c.outcome ? <Notice tone="b" title={PHASE[c.phase].label}>{c.outcome}</Notice> : null}

              <ErNotes c={c} />
              {c.vitals.length > 1 ? <VitalTrend rows={c.vitals} title="ER vitals" /> : null}
              {c.consults.length ? (
                <>
                  <GroupLabel>Consults</GroupLabel>
                  <Group>
                    {c.consults.map((q, i) => (
                      <ConsultRow key={q.id} q={q} first={i === 0} />
                    ))}
                  </Group>
                </>
              ) : null}
              {c.open ? (
                <NewsSettings
                  scale2={!!c.newsScale2}
                  excluded={c.news2ExcludedReason}
                  gender={c.gender}
                  onChange={async (input) => {
                    await backend.setErNewsSettings(caseId, input);
                    invalidate('er');
                  }}
                />
              ) : null}
              <Hint>Your notes are saved as ER doctor visits, as on the ER screens.</Hint>
              <Updated at={load.updatedAt} offline={status === 'offline'} />
            </>
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  content: { padding: 16, paddingTop: 36, paddingBottom: 40, gap: 12 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  line: { fontSize: 13.5, lineHeight: 20, color: colors.muted },
});
