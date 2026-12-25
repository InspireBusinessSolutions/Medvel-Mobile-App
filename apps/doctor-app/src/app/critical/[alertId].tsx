import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { CriticalResultDetail, ReassignDoctor } from '@/backend/types';
import { AlertTimeline } from '@/components/AlertTimeline';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, Hint, Icon, LoadError, Notice, Pill, SectionTitle, TextInput, Updated, page } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { setInboxCount } from '@/data/inboxCount';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { clearAlertPush } from '@/device/push';
import { ageSex, bedLabel, flagLabel, isCritical, when } from '@/lib/clinical';
import { useNow } from '@/lib/useNow';
import { useSession } from '@/session/SessionProvider';
import { colors, font, radius } from '@/theme';

const MIN_REASON = 3;
type Action = 'acting' | 'known_expected' | 'reassign';

/** Who is told next, by the step the result is at now. */
const NEXT_STEP = ['you get a second alert and a phone call', 'the head of department and the ward in-charge are told', 'the duty doctor and the medical director are told'];

/** DA-CRIT-03: one critical result, with everything needed to act on it, and the three answers. */
export default function CriticalResultScreen() {
  const { alertId } = useLocalSearchParams<{ alertId: string }>();
  const { backend, status } = useSession();
  const result = useCachedLoad<CriticalResultDetail>(`critical:${alertId}`, () => backend.getCriticalResult(alertId), { everyMs: 30_000 });
  const [passing, setPassing] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  useLeaveGuard(!!note.trim() && !busy);
  const r = result.data;
  const offline = status === 'offline';

  const run = async (action: Action, send: () => Promise<void>) => {
    if (offline) {
      setError('This needs a connection. The result keeps going to other doctors until your answer is sent.');
      return;
    }
    setBusy(action);
    setError(null);
    try {
      await send();
      setNote('');
      setPassing(false);
      void clearAlertPush(alertId);
      void backend.getUnreadNotificationCount().then(setInboxCount).catch(() => undefined);
      invalidate('home');
      invalidate('critical:list');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send. Try again.');
    } finally {
      setBusy(null);
      // Also after a refusal: someone else may have answered first.
      void result.reload();
    }
  };
  const acknowledge = (kind: 'acting' | 'known_expected') => {
    if (kind === 'known_expected' && note.trim().length < MIN_REASON) {
      setError('Write why this result is known or expected.');
      return;
    }
    void run(kind, () => backend.acknowledgeCriticalResult(alertId, kind, note.trim() || undefined));
  };

  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <ScreenHeader title="Critical result" subtitle={r ? [r.patientName, bedLabel(r)].filter(Boolean).join(' · ') : undefined} />
      <View style={page.body}>
        <KeyboardForm contentContainerStyle={s.content}>
          {!r ? (
            result.error ? <LoadError error={result.error} onRetry={() => void result.reload()} hasData={false} /> : <Skeleton variant="list" label="Loading the result" />
          ) : (
            <>
              {result.error ? <LoadError error={result.error} onRetry={() => void result.reload()} hasData /> : null}
              <ResultCard r={r} />
              {r.acknowledged ? (
                <Notice tone="g" title={`${r.acknowledged.kind === 'ACTING' ? 'Seen – acting' : 'Seen – known/expected'} · ${r.acknowledged.byMe ? 'you' : r.acknowledged.by}, ${when(r.acknowledged.at)}`}>
                  {r.acknowledged.note ?? undefined}
                </Notice>
              ) : r.status === 'WITHDRAWN' ? (
                <Notice tone="b" title="Withdrawn by the lab">The lab corrected this result or took the critical mark off. Nothing to acknowledge.</Notice>
              ) : r.passedOn ? (
                <Notice tone="b" title={`Passed to ${r.assignedTo.name}`}>They were alerted, and the time to answer started again. You do not need to do anything.</Notice>
              ) : null}
              {error ? <Notice tone="r">{error}</Notice> : null}
              {r.canAct && !passing ? (
                <Card style={{ gap: 10 }}>
                  <TextArea label="Note" value={note} onChange={setNote} placeholder="What you are doing, or why this is known or expected" minHeight={64} maxLength={500} editable={!busy} />
                  <Button label="Seen – acting" onPress={() => acknowledge('acting')} busy={busy === 'acting'} disabled={!!busy} />
                  <Button label="Seen – known/expected" kind="secondary" onPress={() => acknowledge('known_expected')} busy={busy === 'known_expected'} disabled={!!busy} />
                  <Button label="Not my patient" kind="secondary" onPress={() => { setError(null); setPassing(true); }} disabled={!!busy} />
                  <Hint>Known/expected needs a reason. Repeats of this test then stay quiet for 24 hours, unless clearly worse.</Hint>
                </Card>
              ) : null}
              {r.canAct && passing ? <PassOn busy={busy === 'reassign'} note={note} setNote={setNote} onCancel={() => setPassing(false)} onSend={(to) => void run('reassign', () => backend.reassignCriticalResult(alertId, to.id, note.trim()))} /> : null}
              <PatientCard r={r} />
              <Previous r={r} />
              <AlertTimeline steps={r.timeline} />
              <Updated at={result.updatedAt} offline={offline} />
            </>
          )}
        </KeyboardForm>
      </View>
    </SafeAreaView>
  );
}

function ResultCard({ r }: { r: CriticalResultDetail }) {
  const now = useNow(15_000);
  const open = r.status === 'OPEN';
  const minutes = Math.max(0, Math.floor((now - new Date(r.releasedAt).getTime()) / 60_000));
  const next = open && !r.passedOn && r.nextEscalationAt ? NEXT_STEP[r.level] : null;
  return (
    <Card tone={open ? 'critical' : undefined} style={{ gap: 6 }}>
      <View style={s.between}>
        <Text style={s.test}>{r.test}</Text>
        <Pill tone="critical">{isCritical(r.flag) ? flagLabel(r.flag) : 'Marked critical by the lab'}</Pill>
      </View>
      <Text style={[s.value, open && { color: colors.danger }]} accessibilityLabel={`Result ${r.value} ${r.unit ?? ''}`}>
        {r.value}
        {r.unit ? <Text style={s.unit}>{` ${r.unit}`}</Text> : null}
      </Text>
      <Text style={s.line}>{`Normal range ${r.normalRange ?? 'not recorded'}`}</Text>
      <Text style={s.line}>{`Released ${when(r.releasedAt)}${open ? ` · waiting ${minutes < 120 ? `${minutes} min` : `${Math.floor(minutes / 60)} h`}` : ''}`}</Text>
      {next ? <Text style={s.next}>{`If nobody answers by ${when(r.nextEscalationAt!)}, ${next}.`}</Text> : null}
      {open && !r.assignedToMe && !r.passedOn ? <Text style={s.line}>{`First sent to ${r.assignedTo.name}. Any doctor who was told can answer.`}</Text> : null}
    </Card>
  );
}

function PatientCard({ r }: { r: CriticalResultDetail }) {
  const line = [ageSex(r.age, r.gender), r.mrn].filter(Boolean).join(' · ');
  const rows: [string, string][] = [
    ['Ward', r.ward ?? (r.inEr ? 'Emergency' : 'Out-patient')],
    ['Bed', r.bed ?? '—'],
    ['Diagnosis', r.diagnosis ?? 'Not recorded'],
  ];
  return (
    <Card style={{ gap: 8 }}>
      <SectionTitle inCard>Patient</SectionTitle>
      <View>
        <Text style={s.name}>{r.patientName}</Text>
        {line ? <Text style={s.line}>{line}</Text> : null}
      </View>
      {rows.map(([k, v]) => (
        <View key={k} style={s.kv}>
          <Text style={s.k}>{k}</Text>
          <Text style={s.v}>{v}</Text>
        </View>
      ))}
      {r.visitId ? <Button label="Open patient record" kind="secondary" size="small" onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId: r.visitId!, tab: 'labs' } })} /> : null}
    </Card>
  );
}

function Previous({ r }: { r: CriticalResultDetail }) {
  return (
    <Card style={{ gap: 6 }}>
      <SectionTitle inCard>Previous values</SectionTitle>
      {r.previous.length ? (
        r.previous.map((p) => (
          <View key={p.at} style={s.kv}>
            <Text style={s.k}>{when(p.at)}</Text>
            <Text style={[s.v, isCritical(p.flag) && { color: colors.danger, fontWeight: '700' }]}>{`${p.value}${r.unit ? ` ${r.unit}` : ''}${flagLabel(p.flag) ? ` · ${flagLabel(p.flag)}` : ''}`}</Text>
          </View>
        ))
      ) : (
        <Text style={s.line}>No earlier result of this test.</Text>
      )}
    </Card>
  );
}

/** "Not my patient": choose the doctor and say why. The clock starts again for them. */
function PassOn({ busy, note, setNote, onCancel, onSend }: { busy: boolean; note: string; setNote: (v: string) => void; onCancel: () => void; onSend: (to: ReassignDoctor) => void }) {
  const { backend } = useSession();
  const doctors = useCachedLoad<ReassignDoctor[]>('doctors', () => backend.listDoctorsForReassign());
  const [q, setQ] = useState('');
  const [to, setTo] = useState<ReassignDoctor | null>(null);
  const words = q.trim().toLowerCase();
  const found = (doctors.data ?? []).filter((d) => !words || `${d.name} ${d.department ?? ''}`.toLowerCase().includes(words));
  return (
    <Card style={{ gap: 10 }}>
      <SectionTitle inCard>Not my patient: who should act?</SectionTitle>
      {to ? (
        <DoctorRow d={to} on onPress={() => setTo(null)} />
      ) : (
        <>
          <TextInput value={q} onChangeText={setQ} placeholder="Search doctor or department" placeholderTextColor={colors.faint} style={s.search} accessibilityLabel="Search doctor or department" autoCorrect={false} />
          {!doctors.data ? (
            doctors.error ? <LoadError error={doctors.error} onRetry={() => void doctors.reload()} hasData={false} /> : <Skeleton variant="list" label="Loading doctors" />
          ) : found.length ? (
            found.slice(0, 8).map((d) => <DoctorRow key={d.id} d={d} onPress={() => setTo(d)} />)
          ) : (
            <Text style={s.line}>No doctor found.</Text>
          )}
          {found.length > 8 ? <Hint>{`${found.length - 8} more: search by name or department.`}</Hint> : null}
        </>
      )}
      <TextArea label="Why" value={note} onChange={setNote} placeholder="For example: moved to surgery today" minHeight={56} maxLength={500} editable={!busy} />
      <Button label={to ? `Send to ${to.name}` : 'Choose a doctor'} onPress={() => to && onSend(to)} busy={busy} disabled={!to || note.trim().length < MIN_REASON} />
      <Button label="Cancel" kind="secondary" onPress={onCancel} disabled={busy} />
      <Hint>They get an urgent alert at once and the time to answer starts again.</Hint>
    </Card>
  );
}

function DoctorRow({ d, on, onPress }: { d: ReassignDoctor; on?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }} accessibilityLabel={[d.name, d.department, d.onDuty ? 'on duty' : d.offDuty ? 'off duty' : null].filter(Boolean).join(', ')} style={({ pressed }) => [s.doctor, on && s.doctorOn, pressed && { backgroundColor: colors.hover }]}>
      <View style={{ flex: 1 }}>
        <Text style={s.v}>{d.name}</Text>
        {d.department ? <Text style={s.line}>{d.department}</Text> : null}
      </View>
      {d.onDuty ? <Pill tone="good">On duty</Pill> : d.offDuty ? <Pill>Off duty</Pill> : null}
      {on ? <Icon name="check" color={colors.brand} size={18} /> : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  content: { padding: 16, paddingTop: 36, paddingBottom: 40, gap: 12 },
  between: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  test: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  value: { fontFamily: font.display, fontSize: 36, lineHeight: 44, fontWeight: '700', color: colors.text },
  unit: { fontSize: 16, color: colors.muted },
  line: { fontSize: 13, lineHeight: 19, color: colors.muted },
  next: { fontSize: 13, lineHeight: 19, color: colors.warnText, fontWeight: '600' },
  name: { fontSize: 15.5, fontWeight: '700', color: colors.text },
  kv: { flexDirection: 'row', gap: 12 },
  k: { width: 104, fontSize: 13, lineHeight: 20, color: colors.muted },
  v: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },
  search: { height: 46, borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, paddingHorizontal: 12, fontSize: 15, color: colors.text },
  doctor: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md },
  doctorOn: { borderColor: colors.brand, backgroundColor: colors.brandPale },
});
