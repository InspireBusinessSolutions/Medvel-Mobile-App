import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { NewsAlertDetail, NewsSettingsInput } from '@/backend/types';
import { AlertTimeline } from '@/components/AlertTimeline';
import { KeyboardForm } from '@/components/KeyboardForm';
import { NewsCard } from '@/components/News';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, Hint, LoadError, Notice, Pill, SectionTitle, Updated, page } from '@/components/ui';
import { TrendChart } from '@/components/ui/Chart';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { setInboxCount } from '@/data/inboxCount';
import { MY_PATIENTS_KEY } from '@/data/myPatients';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { clearAlertPush } from '@/device/push';
import { ageSex, bedLabel, when } from '@/lib/clinical';
import { NEWS_ALERT, trendText } from '@/lib/news';
import { clockOf } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { colors, font } from '@/theme';

/** Who is told next, by the step an urgent alert is at now. */
const NEXT_STEP = ['everyone told gets a second alert and a phone call', 'the head of department and the ward in-charge are told', 'the duty doctor and the medical director are told'];

/** DA-EWS-02: one early-warning alert, the points behind it, its trend, and the answer. */
export default function NewsAlertScreen() {
  const { alertId } = useLocalSearchParams<{ alertId: string }>();
  const { backend, status } = useSession();
  const alert = useCachedLoad<NewsAlertDetail>(`news:${alertId}`, () => backend.getNewsAlert(alertId), { everyMs: 30_000 });
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useLeaveGuard(!!note.trim() && !busy);
  const a = alert.data;
  const offline = status === 'offline';

  const refreshLists = () => {
    invalidate('home');
    invalidate(MY_PATIENTS_KEY);
    invalidate('er');
    if (a?.visitId) invalidate(`p:${a.visitId}`);
  };
  const acknowledge = async () => {
    if (offline) {
      setError('This needs a connection. Your answer has not been sent.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await backend.acknowledgeNewsAlert(alertId, note.trim() || undefined);
      setNote('');
      void clearAlertPush(alertId);
      void backend.getUnreadNotificationCount().then(setInboxCount).catch(() => undefined);
      refreshLists();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send. Try again.');
    } finally {
      setBusy(false);
      // Also after a refusal: someone else may have answered first.
      void alert.reload();
    }
  };
  const change = async (input: NewsSettingsInput) => {
    if (!a) return;
    if (offline) throw new Error('This needs a connection.');
    if (a.visitId) await backend.setNewsSettings(a.visitId, input);
    else if (a.erCaseId) await backend.setErNewsSettings(a.erCaseId, input);
    refreshLists();
    await alert.reload();
  };

  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <ScreenHeader title="Early-warning alert" subtitle={a ? [a.patientName, a.inEr ? 'Emergency' : null, bedLabel(a)].filter(Boolean).join(' · ') : undefined} />
      <View style={page.body}>
        <KeyboardForm contentContainerStyle={s.content}>
          {!a ? (
            alert.error ? <LoadError error={alert.error} onRetry={() => void alert.reload()} hasData={false} /> : <Skeleton variant="list" label="Loading the alert" />
          ) : (
            <>
              {alert.error ? <LoadError error={alert.error} onRetry={() => void alert.reload()} hasData /> : null}
              <ScoreCard a={a} />
              {a.acknowledged ? (
                <Notice tone="g" title={`Seen · ${a.acknowledged.byMe ? 'you' : a.acknowledged.by}, ${when(a.acknowledged.at)}`}>
                  {a.acknowledged.note ?? undefined}
                </Notice>
              ) : a.status === 'CLOSED' ? (
                <Notice tone="b" title="Closed">This alert no longer needs an answer. The log below says why.</Notice>
              ) : null}
              {error ? <Notice tone="r">{error}</Notice> : null}
              {a.canAct ? (
                <Card style={{ gap: 10 }}>
                  <TextArea label="Note" value={note} onChange={setNote} placeholder="What you are doing, for example: seeing the patient now" minHeight={64} maxLength={500} editable={!busy} />
                  <Button label="Acknowledge" onPress={() => void acknowledge()} busy={busy} disabled={busy} />
                  <Hint>{`${a.urgent ? 'This stops the alert going further. ' : ''}You are alerted again only if the score rises.`}</Hint>
                </Card>
              ) : null}
              {a.now ? <NewsCard n={a.now} gender={a.gender} onChange={a.canChangeSettings ? change : undefined} /> : null}
              {a.history.length > 1 ? (
                <Card>
                  <SectionTitle inCard right={`Last ${a.history.length}`}>
                    Score trend
                  </SectionTitle>
                  <TrendChart values={a.history.map((h) => h.score)} labels={a.history.map((h) => clockOf(h.at))} threshold={NEWS_ALERT} thresholdLabel="Alert at 5" label="Early-warning score trend" />
                </Card>
              ) : null}
              <PatientCard a={a} />
              <AlertTimeline steps={a.timeline} />
              <Updated at={alert.updatedAt} offline={offline} />
            </>
          )}
        </KeyboardForm>
      </View>
    </SafeAreaView>
  );
}

function ScoreCard({ a }: { a: NewsAlertDetail }) {
  const open = a.status === 'OPEN';
  const next = open && a.urgent && a.nextEscalationAt ? NEXT_STEP[a.level] : null;
  return (
    <Card tone={open ? (a.urgent ? 'critical' : 'warn') : undefined} style={{ gap: 6 }}>
      <View style={s.between}>
        <Text style={s.title}>NEWS2 score</Text>
        <Pill tone={a.urgent ? 'critical' : 'warn'}>{a.urgent ? 'Urgent' : 'Needs review'}</Pill>
      </View>
      <Text style={[s.value, open && a.urgent && { color: colors.danger }]} accessibilityLabel={`Score ${a.complete === false ? 'at least ' : ''}${a.score}${a.previousScore != null ? `, was ${a.previousScore}` : ''}`}>
        {trendText(a.score, a.previousScore, a.complete)}
      </Text>
      <Text style={s.line}>{a.reason}</Text>
      <Text style={s.line}>{`Vitals taken ${when(a.at)}`}</Text>
      {open && a.urgent ? <Text style={a.rapidTeamTold ? s.line : s.next}>{a.rapidTeamTold ? 'The rapid-response or ICU team was alerted too.' : 'No rapid-response team is set in MedVel, so nobody else was alerted. Call for help yourself if needed.'}</Text> : null}
      {next ? <Text style={s.next}>{`If nobody answers by ${when(a.nextEscalationAt!)}, ${next}.`}</Text> : null}
      {open && !a.assignedToMe && a.assignedTo ? <Text style={s.line}>{`First sent to ${a.assignedTo.name}. Any doctor who was told can answer.`}</Text> : null}
    </Card>
  );
}

function PatientCard({ a }: { a: NewsAlertDetail }) {
  const line = [ageSex(a.age ?? null, a.gender ?? null), a.mrn].filter(Boolean).join(' · ');
  const rows: [string, string][] = [
    ['Ward', a.ward ?? (a.inEr ? 'Emergency' : '—')],
    [a.inEr ? 'Bay' : 'Bed', a.bed ?? '—'],
    ['Diagnosis', a.diagnosis ?? 'Not recorded'],
  ];
  return (
    <Card style={{ gap: 8 }}>
      <SectionTitle inCard>Patient</SectionTitle>
      <View>
        <Text style={s.name}>{a.patientName}</Text>
        {line ? <Text style={s.line}>{line}</Text> : null}
      </View>
      {rows.map(([k, v]) => (
        <View key={k} style={s.kv}>
          <Text style={s.k}>{k}</Text>
          <Text style={s.v}>{v}</Text>
        </View>
      ))}
      {a.visitId ? <Button label="Open patient record" kind="secondary" size="small" onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId: a.visitId!, tab: 'vitals' } })} /> : null}
    </Card>
  );
}

const s = StyleSheet.create({
  content: { padding: 16, paddingTop: 36, paddingBottom: 40, gap: 12 },
  between: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  value: { fontFamily: font.display, fontSize: 36, lineHeight: 44, fontWeight: '700', color: colors.text },
  line: { fontSize: 13, lineHeight: 19, color: colors.muted },
  next: { fontSize: 13, lineHeight: 19, color: colors.warnText, fontWeight: '600' },
  name: { fontSize: 15.5, fontWeight: '700', color: colors.text },
  kv: { flexDirection: 'row', gap: 12 },
  k: { width: 104, fontSize: 13, lineHeight: 20, color: colors.muted },
  v: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },
});
