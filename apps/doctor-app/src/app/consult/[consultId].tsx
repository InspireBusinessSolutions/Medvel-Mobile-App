import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ConsultDetail, ErCaseDetail } from '@/backend/types';
import { AlertTimeline } from '@/components/AlertTimeline';
import { PILL } from '@/components/ConsultRow';
import { ErNotes, ErSnapshot } from '@/components/ErSnapshot';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, Hint, LoadError, Notice, Pill, SectionTitle, Updated, page } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { MY_PATIENTS_KEY } from '@/data/myPatients';
import { setInboxCount } from '@/data/inboxCount';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { clearAlertPush } from '@/device/push';
import { when } from '@/lib/clinical';
import { URGENCY, consultPlace, consultStage, stepLabel } from '@/lib/consults';
import { mins } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** DA-REF-02 to DA-REF-04: one consult or transfer, with its stages, and what I can do about it. */
export default function ConsultScreen() {
  const { consultId } = useLocalSearchParams<{ consultId: string }>();
  const { backend, status, user } = useSession();
  const load = useCachedLoad<ConsultDetail>(`consult:${consultId}`, () => backend.getConsultRequest(consultId), { everyMs: 30_000 });
  const q = load.data;
  /** Asked from the ER and not admitted yet. */
  const erCaseId = q && !q.visitId ? (q.erCaseId ?? null) : null;
  const er = useCachedLoad<ErCaseDetail>(erCaseId && q?.status !== 'CLOSED' ? `er:${erCaseId}` : null, () => backend.getErCase(erCaseId!), { everyMs: 60_000 });
  const offline = status === 'offline';
  const [opinion, setOpinion] = useState('');
  const [reason, setReason] = useState('');
  const [declining, setDeclining] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const leave = useLeaveGuard(!!(opinion.trim() || reason.trim()) && !busy);

  const refresh = async () => {
    void clearAlertPush(consultId);
    invalidate('home');
    invalidate('consults');
    invalidate('er');
    invalidate(MY_PATIENTS_KEY);
    if (q?.visitId) invalidate(`p:${q.visitId}`);
    void backend.getUnreadNotificationCount().then(setInboxCount).catch(() => undefined);
    await load.reload();
  };
  const act = async (name: string, run: () => Promise<void>, after?: string) => {
    if (offline) return setError('This needs a connection. Nothing was sent.');
    setBusy(name);
    setError(null);
    setDone(null);
    try {
      await run();
      setDone(after ?? null);
      setOpinion('');
      setReason('');
      setDeclining(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
    } finally {
      // Also after a refusal: a colleague may have been first.
      await refresh();
      setBusy(null);
    }
  };

  // A request sent to me by name counts as seen when I open it. One sent to several doctors has to be taken,
  // and in the ER the time counts from when I say I am coming.
  const toMe = q?.direction === 'to_me';
  const seeNow = !!q && toMe && q.status === 'REQUESTED' && !q.mustTake && !q.erCaseId && !load.fromCache && !offline;
  const marked = useRef('');
  useEffect(() => {
    if (!seeNow || marked.current === consultId) return;
    marked.current = consultId;
    backend
      .markConsultSeen(consultId)
      .then(refresh)
      .catch(() => {
        marked.current = '';
      });
    // refresh is new each render; the request and its state decide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seeNow, consultId, backend]);

  const mine = !!q && toMe && !q.mustTake && q.status !== 'CLOSED';
  const answered = !!q?.opinion;
  const canOpen = !!q?.visitId && !(q.mustTake && toMe);
  const canClose = !!q && q.status !== 'CLOSED' && (q.requestedById === user?.id || (mine && answered && !(q.transfer && !q.acceptedAt && !q.declinedAt)));
  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <ScreenHeader title={q?.transfer ? 'Transfer of care' : 'Consult'} subtitle={q ? [q.patientName, consultPlace(q)].filter(Boolean).join(' · ') : undefined} onBack={leave} />
      <View style={page.body}>
        <KeyboardForm contentContainerStyle={s.content}>
          {!q ? (
            load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData={false} /> : <Skeleton variant="list" label="Loading the consult" />
          ) : (
            <>
              {load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData /> : null}
              <Card tone={q.late ? 'critical' : undefined} style={{ gap: 8 }}>
                <View style={s.pills}>
                  <Pill tone={PILL[consultStage(q).tone]}>{consultStage(q).label}</Pill>
                  <Pill tone={PILL[URGENCY[q.urgency].tone]}>{URGENCY[q.urgency].label}</Pill>
                </View>
                <Text style={s.question} selectable>
                  {q.question}
                </Text>
                <Text style={s.line}>{`${[q.requestedByName, q.requestedByDepartment].filter(Boolean).join(', ')} asked ${q.direction === 'to_me' && !q.mustTake ? 'you' : (q.doctorName ?? q.department)} · ${when(q.requestedAt)}`}</Text>
                {q.transfer && !q.acceptedAt && !q.declinedAt ? <Text style={s.line}>The treating doctor changes only when the transfer is accepted.</Text> : null}
              </Card>
              {er.data ? <ErSnapshot c={er.data} /> : null}
              <Stages q={q} />
              {done ? <Notice tone="g">{done}</Notice> : null}
              {error ? <Notice tone="r">{error}</Notice> : null}

              {q.erCaseId && toMe && q.status === 'REQUESTED' ? (
                <Card style={{ gap: 10 }}>
                  <Text style={s.line}>{q.mustTake ? `Sent to the doctors on duty in ${q.department}. The first to answer takes the patient.` : 'Tell the ER that you are on your way. The time is recorded.'}</Text>
                  <Button label="I am attending" onPress={() => void act('take', () => backend.markConsultSeen(consultId), 'The ER knows that you are coming.')} busy={busy === 'take'} disabled={!!busy} />
                </Card>
              ) : null}
              {q.erCaseId && mine && q.status !== 'REQUESTED' && !q.patientSeenAt ? <Button label="Patient seen" icon="check" onPress={() => void act('patient', () => backend.markConsultPatientSeen(consultId), 'The time is recorded.')} busy={busy === 'patient'} disabled={!!busy} /> : null}
              {erCaseId && !q.mustTake ? <Button label="Open ER patient" kind="secondary" onPress={() => router.push({ pathname: '/er-case/[caseId]', params: { caseId: erCaseId } })} /> : null}
              {er.data ? <ErNotes c={er.data} limit={3} /> : null}

              {q.mustTake && toMe && !q.erCaseId && q.status === 'REQUESTED' ? (
                <Card style={{ gap: 10 }}>
                  <Text style={s.line}>{`Sent to the doctors on duty in ${q.department}. The first to take it answers, and can then open the patient’s record.`}</Text>
                  <Button label="I will see this patient" onPress={() => void act('take', () => backend.markConsultSeen(consultId), 'You took this consult.')} busy={busy === 'take'} disabled={!!busy} />
                </Card>
              ) : null}

              {canOpen ? <Button label="Open patient record" kind="secondary" onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId: q.visitId! } })} /> : null}

              {mine && q.transfer && !q.acceptedAt && !q.declinedAt ? (
                <Card style={{ gap: 10 }}>
                  <SectionTitle inCard>Take over the care?</SectionTitle>
                  {declining ? (
                    <>
                      <TextArea label="Why you cannot take over" value={reason} onChange={setReason} minHeight={64} maxLength={500} editable={!busy} placeholder="The treating doctor sees this" />
                      <Button label="Decline the transfer" kind="danger" onPress={() => void act('decline', () => backend.declineConsultTransfer(consultId, reason.trim()), 'Declined. The treating doctor stays the same.')} busy={busy === 'decline'} disabled={!!busy || reason.trim().length < 3} />
                      <Button label="Back" kind="secondary" size="small" onPress={() => setDeclining(false)} />
                    </>
                  ) : (
                    <>
                      <Text style={s.line}>{`If you accept, you become the treating doctor of ${q.patientName}.`}</Text>
                      <Button label="Accept the patient" onPress={() => void act('accept', () => backend.acceptConsultTransfer(consultId), `You are now the treating doctor of ${q.patientName}.`)} busy={busy === 'accept'} disabled={!!busy} />
                      <Button label="Decline" kind="secondary" onPress={() => setDeclining(true)} disabled={!!busy} />
                    </>
                  )}
                </Card>
              ) : null}

              {q.opinion ? (
                <Card style={{ gap: 6 }}>
                  <SectionTitle inCard right={q.opinionAt ? when(q.opinionAt) : undefined}>
                    Opinion
                  </SectionTitle>
                  <Text style={s.question} selectable>
                    {q.opinion}
                  </Text>
                  <Text style={s.line}>{q.doctorName ?? ''}</Text>
                </Card>
              ) : null}
              {q.declinedAt ? (
                <Notice tone="a" title={`Declined by ${q.doctorName ?? 'the consultant'}, ${when(q.declinedAt)}`}>
                  {q.declineReason ?? undefined}
                </Notice>
              ) : null}

              {mine && !answered ? (
                <Card style={{ gap: 10 }}>
                  <TextArea label="Your opinion" value={opinion} onChange={setOpinion} minHeight={120} maxLength={8000} editable={!busy} placeholder="Findings, impression and advice" />
                  <Button label="Save opinion" onPress={() => void act('opinion', () => backend.addConsultOpinion(consultId, opinion.trim()), 'Saved in the patient’s record. The visit is recorded for billing.')} busy={busy === 'opinion'} disabled={!!busy || opinion.trim().length < 3} />
                  <Hint>{q.erCaseId ? 'Saved in the ER notes' : 'Saved in the progress notes'}, and as a consult visit for billing. The doctor who asked is told.</Hint>
                </Card>
              ) : null}

              <AlertTimeline steps={q.steps.map((x) => ({ id: x.id, label: stepLabel(x.kind, !!q.erCaseId), at: x.at, person: x.person, by: x.by, note: x.kind === 'PUSH_FAILED' ? null : x.note }))} />
              {canClose ? <Button label="Close this consult" kind="secondary" onPress={() => void act('close', () => backend.closeConsultRequest(consultId), 'Closed.')} busy={busy === 'close'} disabled={!!busy} /> : null}
              {canClose ? <Hint>{q.direction === 'to_me' ? 'After closing, the patient’s record is no longer open to you.' : 'After closing, the consultant can no longer open the patient’s record.'}</Hint> : null}
              <Updated at={load.updatedAt} offline={offline} />
            </>
          )}
        </KeyboardForm>
      </View>
    </SafeAreaView>
  );
}

/** Requested, seen, opinion added, closed: each with its time and how long it took. */
function Stages({ q }: { q: ConsultDetail }) {
  const seen = q.erCaseId ? 'Attending' : 'Seen';
  const rows: { label: string; at: string | null; after: string | null }[] = [
    { label: 'Requested', at: q.requestedAt, after: null },
    { label: seen, at: q.seenAt, after: q.seenMinutes == null ? (q.dueAt ? `${q.late ? 'was due' : 'due'} ${when(q.dueAt)}` : null) : `after ${mins(q.seenMinutes)}` },
    ...(q.erCaseId ? [{ label: 'Patient seen', at: q.patientSeenAt ?? null, after: q.patientSeenMinutes == null ? null : `after ${mins(q.patientSeenMinutes)}` }] : []),
    ...(q.transfer ? [{ label: q.declinedAt ? 'Declined' : 'Accepted', at: q.acceptedAt ?? q.declinedAt, after: null }] : []),
    ...(q.transfer && !q.opinionAt ? [] : [{ label: 'Opinion added', at: q.opinionAt, after: q.opinionMinutes == null ? null : `after ${mins(q.opinionMinutes)}` }]),
    { label: 'Closed', at: q.closedAt, after: null },
  ];
  return (
    <Card style={{ gap: 10 }}>
      {rows.map((r) => (
        <View key={r.label} style={s.stage} accessible accessibilityLabel={`${r.label}: ${r.at ? when(r.at) : 'not yet'}${r.after ? `, ${r.after}` : ''}`}>
          <View style={[s.dot, r.at ? s.dotOn : null]} />
          <Text style={[s.stageName, !r.at && { color: colors.muted, fontWeight: '400' }]}>{r.label}</Text>
          <Text style={[s.line, !r.at && q.late && r.label === seen && { color: colors.danger, fontWeight: '600' }]}>{[r.at ? when(r.at) : null, r.after].filter(Boolean).join(' · ') || '—'}</Text>
        </View>
      ))}
    </Card>
  );
}

const s = StyleSheet.create({
  content: { padding: 16, paddingTop: 36, paddingBottom: 40, gap: 12 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  question: { fontSize: 15, lineHeight: 22, color: colors.text },
  line: { fontSize: 13, lineHeight: 19, color: colors.muted },
  stage: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: colors.inputBorder },
  dotOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  stageName: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.text },
});
