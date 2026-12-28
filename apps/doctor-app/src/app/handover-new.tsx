import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { HandoverDraft, HandoverSeverity } from '@/backend/types';
import { Choice } from '@/components/Choice';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, EmptyState, Hint, LightChip, LoadError, Notice, page } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { useAction } from '@/components/useAction';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { PCard, Sec, SmallButton } from '@/components/work';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { bedLabel, when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

type Patient = HandoverDraft['patients'][number];
const SEVERITIES: [HandoverSeverity, string][] = [['UNSTABLE', 'Unstable'], ['WATCHER', 'Watch'], ['STABLE', 'Stable']];
const SHORT = 6;

/** DA-HO-02: writing a handover (I-PASS), starting from what the record already says. */
export default function NewHandoverScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<HandoverDraft>('handover-draft', () => backend.getHandoverDraft());
  const [dirty, setDirty] = useState(false);
  const back = useLeaveGuard(dirty);
  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <ScreenHeader title="New handover" subtitle="Filled in from the record. Check it before you send." onBack={back} />
      <View style={page.body}>
        {load.data && !load.fromCache ? (
          <Form draft={load.data} onDirty={() => setDirty(true)} onSent={() => { setDirty(false); invalidate('handovers'); router.replace('/handover'); }} />
        ) : load.error ? (
          <View style={{ padding: 16, paddingTop: 36 }}><LoadError error={load.error} onRetry={() => void load.reload()} hasData={false} /></View>
        ) : (
          <View style={{ padding: 16, paddingTop: 36 }}><Skeleton variant="list" label="Filling in your handover" /></View>
        )}
      </View>
    </SafeAreaView>
  );
}

function Form({ draft, onDirty, onSent }: { draft: HandoverDraft; onDirty: () => void; onSent: () => void }) {
  const { backend } = useSession();
  // The first copy is kept: a reload must not overwrite what is being typed.
  const [patients, setPatients] = useState<(Patient & { on: boolean })[]>(() => draft.patients.map((p) => ({ ...p, on: true })));
  const [toId, setToId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [note, setNote] = useState('');
  const act = useAction();
  const patch = (id: string, p: Partial<Patient & { on: boolean }>) => { onDirty(); setPatients((all) => all.map((x) => (x.visitId === id ? { ...x, ...p } : x))); };
  const chosen = patients.filter((p) => p.on);
  const people = draft.receivers.filter((r) => `${r.name} ${r.department ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()));
  const shown = q.trim() ? people.slice(0, 20) : people.slice(0, SHORT);
  const picked = draft.receivers.find((r) => r.id === toId);
  const missing = chosen.find((p) => !p.summary.trim());
  const send = () => void act.run('send', () => backend.sendHandover({
    toId: toId!, note: note.trim() || undefined,
    patients: chosen.map((p) => ({ visitId: p.visitId, severity: p.severity, summary: p.summary.trim(), contingency: p.contingency.trim() || undefined, tasks: p.tasks.filter((t) => t.text.trim()).map((t) => ({ text: t.text.trim(), dueAt: t.dueAt })) })),
  })).then((ok) => { if (ok) onSent(); });
  if (!patients.length) return <View style={{ paddingTop: 36 }}><EmptyState title="No patients to hand over" message="You have no patients in a bed right now." /></View>;
  return (
    <KeyboardForm contentContainerStyle={s.content}>
      <Sec>WHO TAKES OVER</Sec>
      <PCard style={{ gap: 8 }}>
        {draft.receivers.length > SHORT ? <TextField label="Find a doctor" hideLabel placeholder="Name or department" value={q} onChange={setQ} autoCorrect={false} /> : null}
        {picked && !shown.some((r) => r.id === picked.id) ? <Choice label={picked.name} detail={picked.department} on onPress={() => setToId(null)} /> : null}
        {shown.map((r) => <Choice key={r.id} label={r.name} detail={r.department} tag={r.onRoster ? 'On the roster' : null} on={r.id === toId} onPress={() => { onDirty(); setToId(r.id); }} />)}
        {!shown.length ? <Text style={s.small}>No doctor found.</Text> : null}
      </PCard>
      <Sec right={`${chosen.length} of ${patients.length}`}>PATIENTS</Sec>
      {patients.map((p) => (
        <PCard key={p.visitId} style={{ gap: 10 }}>
          <Choice multi label={`${p.name} · ${bedLabel(p)}`} detail={p.newsScore != null ? `NEWS ${p.newsScore}` : p.mrn} on={p.on} onPress={() => patch(p.visitId, { on: !p.on })} />
          {p.on ? (
            <>
              <View style={s.chips}>{SEVERITIES.map(([k, l]) => <LightChip key={k} label={l} on={p.severity === k} onPress={() => patch(p.visitId, { severity: k })} />)}</View>
              <TextArea label="Summary" value={p.summary} onChange={(v) => patch(p.visitId, { summary: v })} minHeight={70} maxLength={2000} />
              <Text style={s.label}>To do</Text>
              {p.tasks.map((t, i) => (
                <View key={i} style={s.task}>
                  <View style={{ flex: 1 }}>
                    <TextField label={`Task ${i + 1} for ${p.name}`} hideLabel value={t.text} maxLength={300} placeholder="What must be done" onChange={(v) => patch(p.visitId, { tasks: p.tasks.map((x, j) => (j === i ? { ...x, text: v } : x)) })} />
                    {t.dueAt ? <Text style={s.small}>{`Due ${when(t.dueAt)}`}</Text> : null}
                  </View>
                  <SmallButton label="Remove" accessibilityLabel={`Remove task ${i + 1} for ${p.name}`} onPress={() => patch(p.visitId, { tasks: p.tasks.filter((_, j) => j !== i) })} />
                </View>
              ))}
              {p.tasks.length < 20 ? <SmallButton label="Add a task" accessibilityLabel={`Add a task for ${p.name}`} onPress={() => patch(p.visitId, { tasks: [...p.tasks, { text: '', dueAt: null }] })} /> : null}
              <TextArea label="If this happens, do this" value={p.contingency} onChange={(v) => patch(p.visitId, { contingency: v })} placeholder="For example: if BP falls below 90, give 500 mL and call me" minHeight={50} maxLength={2000} />
            </>
          ) : null}
        </PCard>
      ))}
      <TextArea label="Note for the doctor (optional)" value={note} onChange={(v) => { onDirty(); setNote(v); }} minHeight={50} maxLength={2000} />
      {act.error ? <Notice tone="r">{act.error}</Notice> : null}
      {missing ? <Notice tone="a">{`Write a summary for ${missing.name}.`}</Notice> : null}
      <Button label={picked ? `Send to ${picked.name}` : 'Choose who takes over'} disabled={!toId || !chosen.length || !!missing || !!act.busy} busy={act.busy === 'send'} onPress={send} />
      <Hint>{`The doctor must accept. If nobody accepts in ${draft.acceptWithinMinutes} minutes, the unit head is told. You stay responsible until it is accepted.`}</Hint>
    </KeyboardForm>
  );
}

const s = StyleSheet.create({
  content: { padding: 16, paddingTop: 36, paddingBottom: 40, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  task: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontSize: 13, fontWeight: '700', color: colors.label },
  small: { fontSize: 12.5, color: colors.muted },
});
