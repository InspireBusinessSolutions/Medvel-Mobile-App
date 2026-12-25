import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ConsultTargets, ConsultUrgency, ErCaseDetail, RecordSummary } from '@/backend/types';
import { Choice } from '@/components/Choice';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, EmptyState, Hint, LightChip, LoadError, Notice, SectionTitle, page } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { ageSex, bedLabel } from '@/lib/clinical';
import { URGENCY } from '@/lib/consults';
import { useSession } from '@/session/SessionProvider';

type Target = { kind: 'doctor' | 'department'; id: string };
const SHORT = 8;

/**
 * DA-REF-01, DA-REF-04: ask a doctor or a department for an opinion, or hand over the care.
 * With `er=1` the id is an ER case (DA-ER-01): the second choice then asks a doctor to admit the patient.
 */
export default function ConsultRequestScreen() {
  const { visitId, er } = useLocalSearchParams<{ visitId: string; er?: string }>();
  const inEr = er === '1';
  const { backend, status, user } = useSession();
  const record = useCachedLoad<RecordSummary>(inEr ? null : `p:${visitId}:summary`, () => backend.getRecord(visitId));
  const erCase = useCachedLoad<ErCaseDetail>(inEr ? `er:${visitId}` : null, () => backend.getErCase(visitId)).data;
  const targets = useCachedLoad<ConsultTargets>('consult-targets', () => backend.getConsultTargets());
  const [who, setWho] = useState<Target['kind']>('department');
  const [target, setTarget] = useState<Target | null>(null);
  const [transfer, setTransfer] = useState(false);
  const [q, setQ] = useState('');
  const [question, setQuestion] = useState('');
  const [urgency, setUrgency] = useState<ConsultUrgency>(inEr ? 'URGENT' : 'ROUTINE');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const leave = useLeaveGuard(!!question.trim() && !busy);
  const r = record.data;
  const kind = transfer ? 'doctor' : who;

  const rows = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const fits = (text: string) => words.every((w) => text.toLowerCase().includes(w));
    if (kind === 'department') return (targets.data?.departments ?? []).filter((d) => fits(d.name)).map((d) => ({ id: d.id, label: d.name, detail: d.onDuty.length ? `On duty: ${d.onDuty.join(', ')}` : d.head ? `Nobody on duty now. Goes to ${d.head}` : 'Nobody on duty now', tag: d.onDuty.length ? 'On duty' : null }));
    return (targets.data?.doctors ?? [])
      .filter((d) => d.id !== user?.id && fits(`${d.name} ${d.department ?? ''}`))
      .sort((a, b) => Number(b.onDuty) - Number(a.onDuty))
      .map((d) => ({ id: d.id, label: d.name, detail: d.department, tag: d.onDuty ? 'On duty' : null }));
  }, [targets.data, kind, q, user?.id]);
  const chosen = target?.kind === kind ? target.id : null;
  const shown = chosen && !q.trim() ? rows.filter((x) => x.id === chosen) : rows.slice(0, SHORT);

  const send = async () => {
    if (!chosen) return setError(kind === 'doctor' ? 'Choose the doctor.' : 'Choose the department.');
    if (!(inEr && transfer) && question.trim().length < 3) return setError('Write the question for the consultant.');
    if (status === 'offline') return setError('This needs a connection. The request has not been sent.');
    setBusy(true);
    setError(null);
    try {
      if (inEr && transfer) {
        await backend.requestErAdmission(visitId, { doctorId: chosen, ...(question.trim() ? { remarks: question.trim() } : {}) });
        invalidate('er');
        return router.back();
      }
      const made = await backend.createConsultRequest({ ...(inEr ? { erCaseId: visitId } : { visitId }), ...(kind === 'doctor' ? { doctorId: chosen } : { departmentId: chosen }), question: question.trim(), urgency, transfer });
      invalidate('consults');
      invalidate('er');
      router.replace({ pathname: '/consult/[consultId]', params: { consultId: made.id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the request. Try again.');
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <ScreenHeader title={transfer ? (inEr ? 'Ask for admission' : 'Transfer of care') : 'Ask for a consult'} subtitle={erCase ? [erCase.name, ageSex(erCase.age, erCase.gender), erCase.caseNumber].filter(Boolean).join(' · ') : r ? [r.name, ageSex(r.age, r.gender), bedLabel(r)].filter(Boolean).join(' · ') : undefined} onBack={leave} />
      <View style={page.body}>
        <KeyboardForm contentContainerStyle={s.content}>
          <Card style={{ gap: 10 }}>
            <SectionTitle inCard>What do you need?</SectionTitle>
            <Choice label="An opinion" detail={inEr ? 'A specialist comes to see the patient in the ER' : 'You stay the treating doctor'} on={!transfer} onPress={() => setTransfer(false)} />
            {inEr ? <Choice label="Admission under another doctor" detail="The doctor is alerted, and accepts in the app" on={transfer} onPress={() => setTransfer(true)} /> : <Choice label="Hand over the care" detail={r && r.relation !== 'treating' ? 'Only the treating doctor can do this' : 'The other doctor has to accept first'} on={transfer} onPress={() => setTransfer(true)} disabled={!r || r.relation !== 'treating'} />}
          </Card>

          <Card style={{ gap: 10 }}>
            <SectionTitle inCard>{transfer ? 'To which doctor?' : 'Who should see the patient?'}</SectionTitle>
            {transfer ? null : (
              <View style={s.chips}>
                <LightChip label="A department" on={who === 'department'} onPress={() => setWho('department')} />
                <LightChip label="A doctor" on={who === 'doctor'} onPress={() => setWho('doctor')} />
              </View>
            )}
            {targets.error ? <LoadError error={targets.error} onRetry={() => void targets.reload()} hasData={!!targets.data} /> : null}
            {targets.loading && !targets.data ? <Skeleton variant="list" label="Loading doctors" /> : null}
            {targets.data ? <TextField label={kind === 'doctor' ? 'Find a doctor' : 'Find a department'} hideLabel value={q} onChange={setQ} placeholder={kind === 'doctor' ? 'Name or department' : 'Department'} autoCorrect={false} /> : null}
            {targets.data && !rows.length ? <EmptyState icon="search" title="Nothing found" /> : null}
            {shown.map((x) => (
              <Choice
                key={x.id}
                label={x.label}
                detail={x.detail}
                tag={x.tag}
                on={chosen === x.id}
                onPress={() => {
                  setTarget(chosen === x.id ? null : { kind, id: x.id });
                  setQ('');
                }}
              />
            ))}
            {!chosen && rows.length > shown.length ? <Hint>{`${rows.length - shown.length} more. Type a name to find them.`}</Hint> : null}
          </Card>

          <Card style={{ gap: 10 }}>
            <TextArea label={inEr && transfer ? 'Remarks (optional)' : transfer ? 'Reason and hand-over' : 'Question for the consultant'} value={question} onChange={setQuestion} minHeight={100} editable={!busy} placeholder={transfer ? 'Why, and what the next doctor needs to know' : 'For example: new AF with fast rate, please advise on rate control'} />
            {inEr && transfer ? null : (
              <>
                <SectionTitle inCard>How urgent?</SectionTitle>
                <View style={s.chips}>
                  {(inEr ? (['URGENT', 'EMERGENCY'] as const) : (['ROUTINE', 'URGENT', 'EMERGENCY'] as const)).map((u) => (
                    <LightChip key={u} label={URGENCY[u].label} on={urgency === u} onPress={() => setUrgency(u)} />
                  ))}
                </View>
              </>
            )}
            {error ? <Notice tone="r">{error}</Notice> : null}
            <Button label={transfer ? (inEr ? 'Ask for admission' : 'Send transfer request') : 'Send request'} onPress={() => void send()} busy={busy} disabled={busy} />
            <Hint>{inEr && transfer ? 'The doctor gets an urgent alert now.' : urgency === 'ROUTINE' ? 'The consultant is alerted now.' : 'The consultant is alerted now. If nobody sees it in time, the department’s doctor on duty is alerted, then its head.'}</Hint>
          </Card>
        </KeyboardForm>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  content: { padding: 16, paddingTop: 36, paddingBottom: 40, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
