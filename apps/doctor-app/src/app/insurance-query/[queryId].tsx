import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { InsuranceQueryDetail, InsuranceReportKind, QueryFile, ResultFlag } from '@/backend/types';
import { Choice } from '@/components/Choice';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, Hint, ListRow, LoadError, Notice, Pill, SectionTitle, Updated, page } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { setInboxCount } from '@/data/inboxCount';
import { openQueryFile } from '@/data/openDocument';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { clearAlertPush } from '@/device/push';
import { flagLabel, when } from '@/lib/clinical';
import { preAuth, rupees } from '@/lib/insurance';
import { mins } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

const KIND: Record<InsuranceReportKind, string> = { lab: 'Lab report', radiology: 'Radiology report', document: 'Document' };
/** Reports listed before "Show all". */
const SHORT = 6;

/** DA-INS-02: one TPA query with what is needed to answer it, and reports attached with one tap. */
export default function InsuranceQueryScreen() {
  const { queryId } = useLocalSearchParams<{ queryId: string }>();
  const { backend, status } = useSession();
  const load = useCachedLoad<InsuranceQueryDetail>(`insurance-one:${queryId}`, () => backend.getInsuranceQuery(queryId));
  const q = load.data;
  const offline = status === 'offline';
  const [answer, setAnswer] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const leave = useLeaveGuard(!!answer.trim() && !busy && q?.status !== 'ANSWERED');

  // Loading it told the desk that it was seen; the lists show that too.
  const live = !!q && !load.fromCache;
  useEffect(() => {
    if (!live) return;
    invalidate('insurance:');
    void clearAlertPush(queryId);
  }, [live, queryId]);

  const send = async () => {
    if (!q) return;
    if (offline) return setError('This needs a connection. Your answer has not been sent.');
    setBusy(true);
    setError(null);
    try {
      await backend.answerInsuranceQuery(queryId, answer.trim(), q.reports.filter((r) => picked.includes(`${r.kind}:${r.id}`)).map((r) => ({ kind: r.kind, id: r.id })));
      setAnswer('');
      invalidate('home');
      invalidate('insurance:');
      void backend.getUnreadNotificationCount().then(setInboxCount).catch(() => undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send. Try again.');
    } finally {
      await load.reload();
      setBusy(false);
    }
  };
  const open = async (file: QueryFile) => {
    setError(null);
    try {
      await openQueryFile(file);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open the file.');
    }
  };

  const facts: [string, string][] = q
    ? [
        ['Insurer or TPA', q.insurer ?? 'Not recorded'],
        ['Pre-authorisation', [preAuth(q.preAuthorizationStatus).label, q.preAuthorizedAmount == null ? null : rupees(q.preAuthorizedAmount), q.preAuthorizationReference].filter(Boolean).join(' · ')],
        ['Diagnosis', q.diagnosis ?? 'Not recorded'],
        ['Length of stay', q.daysInHospital == null ? 'Not known' : `${q.daysInHospital} day${q.daysInHospital === 1 ? '' : 's'}${q.discharged ? ', discharged' : ''}`],
      ]
    : [];
  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <ScreenHeader title="TPA query" subtitle={q ? [q.bed ? `Bed ${q.bed}` : q.ward, q.patientName].filter(Boolean).join(' · ') : undefined} onBack={leave} />
      <View style={page.body}>
        <KeyboardForm contentContainerStyle={s.content}>
          {!q ? (
            load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData={false} /> : <Skeleton variant="list" label="Loading the query" />
          ) : (
            <>
              {load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData /> : null}
              <Card tone={q.overdue ? 'critical' : undefined} style={{ gap: 8 }}>
                <View style={s.between}>
                  <Text style={s.title}>{q.subject || 'Question'}</Text>
                  {q.status === 'ANSWERED' ? <Pill tone="good">Answered</Pill> : <Pill tone={q.overdue ? 'critical' : 'warn'}>{q.overdue ? 'Overdue' : 'To answer'}</Pill>}
                </View>
                {q.question ? (
                  <Text style={s.text} selectable>
                    {q.question}
                  </Text>
                ) : null}
                {q.queryAttachments.map((f, i) => (
                  <ListRow key={f.id} first={i === 0} icon={f.mimeType.startsWith('image/') ? 'img' : 'doc'} title={f.title} body="From the insurance desk" onPress={() => void open(f)} />
                ))}
                <Text style={[s.line, q.overdue && { color: colors.danger, fontWeight: '600' }]}>{`${q.overdue ? 'Was due' : 'Due'} ${when(q.dueAt)} · received ${when(q.receivedAt)}`}</Text>
              </Card>

              {q.status === 'ANSWERED' ? (
                <Card style={{ gap: 6 }}>
                  <SectionTitle inCard right={q.answeredAt ? when(q.answeredAt) : undefined}>
                    Your answer
                  </SectionTitle>
                  <Text style={s.text} selectable>
                    {q.answer}
                  </Text>
                  {q.answerAttachments.map((f, i) => (
                    <ListRow key={f.id} first={i === 0} icon="doc" title={f.title} onPress={() => void open(f)} />
                  ))}
                  <Text style={s.line}>{`Billing sees this as answered${q.responseMinutes != null ? `, after ${mins(q.responseMinutes)}` : ''}.`}</Text>
                </Card>
              ) : null}

              <Card style={{ gap: 6 }}>
                <SectionTitle inCard>For your answer</SectionTitle>
                {facts.map(([k, v]) => (
                  <View key={k} style={s.kv}>
                    <Text style={s.k}>{k}</Text>
                    <Text style={s.v}>{v}</Text>
                  </View>
                ))}
                {q.keyResults.length ? <Text style={[s.k, { marginTop: 6 }]}>Key results</Text> : null}
                {q.keyResults.map((r, i) => {
                  const flag = flagLabel(r.flag as ResultFlag | null);
                  return (
                    <View key={`${r.test}-${i}`} style={s.kv}>
                      <Text style={[s.v, { flex: 1.2 }]}>{r.test}</Text>
                      <Text style={[s.v, flag ? { color: colors.danger, fontWeight: '700' } : null]}>{[r.value ?? '—', flag, r.at ? when(r.at) : null].filter(Boolean).join(' · ')}</Text>
                    </View>
                  );
                })}
                {q.visitId ? <Button label="Open patient record" kind="secondary" size="small" onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId: q.visitId! } })} /> : null}
              </Card>

              {error ? <Notice tone="r">{error}</Notice> : null}
              {q.status === 'OPEN' ? (
                <Card style={{ gap: 10 }}>
                  <TextArea label="Your answer" value={answer} onChange={setAnswer} minHeight={110} maxLength={8000} editable={!busy} placeholder="For example: needs IV antibiotics until the 5th, CRP still 90" />
                  {q.reports.length ? (
                    <>
                      <SectionTitle inCard right={picked.length ? `${picked.length} attached` : undefined}>
                        Attach reports
                      </SectionTitle>
                      {(all ? q.reports : q.reports.slice(0, SHORT)).map((r) => {
                        const key = `${r.kind}:${r.id}`;
                        const on = picked.includes(key);
                        return <Choice key={key} multi label={r.title} detail={`${KIND[r.kind]} · ${when(r.at)}`} on={on} onPress={() => setPicked((p) => (on ? p.filter((x) => x !== key) : [...p, key]))} disabled={busy} />;
                      })}
                      {!all && q.reports.length > SHORT ? <Button label={`Show all ${q.reports.length} reports`} kind="secondary" size="small" onPress={() => setAll(true)} /> : null}
                    </>
                  ) : (
                    <Hint>There are no reports in this stay to attach yet.</Hint>
                  )}
                  <Button label={picked.length ? `Send with ${picked.length} report${picked.length === 1 ? '' : 's'}` : 'Send answer'} onPress={() => void send()} busy={busy} disabled={busy || !answer.trim()} />
                </Card>
              ) : null}
              <Updated at={load.updatedAt} offline={offline} />
            </>
          )}
        </KeyboardForm>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  content: { padding: 16, paddingTop: 36, paddingBottom: 40, gap: 12 },
  between: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  text: { fontSize: 15, lineHeight: 22, color: colors.text },
  line: { fontSize: 13, lineHeight: 19, color: colors.muted },
  kv: { flexDirection: 'row', gap: 12 },
  k: { width: 118, fontSize: 13, lineHeight: 20, color: colors.muted },
  v: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },
});
