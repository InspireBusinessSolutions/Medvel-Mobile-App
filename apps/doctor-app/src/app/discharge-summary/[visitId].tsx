import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { DischargeSummary } from '@/backend/types';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Hint, LoadError, Notice, page } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { useAction } from '@/components/useAction';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { CardSec, PCard } from '@/components/work';
import { useAi } from '@/data/useAi';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { bedLabel, when } from '@/lib/clinical';
import { SECTIONS } from '@/lib/discharge';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** DA-DIS-03: read, edit and sign the discharge summary. */
export default function DischargeSummaryScreen() {
  const { visitId } = useLocalSearchParams<{ visitId: string }>();
  const { backend } = useSession();
  const load = useCachedLoad<DischargeSummary>(`p:${visitId}:discharge-summary`, () => backend.getDischargeSummary(visitId));
  const [dirty, setDirty] = useState(false);
  const back = useLeaveGuard(dirty);
  const d = load.data;
  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <ScreenHeader title="Discharge summary" subtitle={d ? `${d.patient} · ${bedLabel(d)}` : undefined} onBack={back} />
      <View style={page.body}>
        {/* A saved copy could be older than what someone else wrote: only a fresh one is edited or signed. */}
        {d && !load.fromCache ? (
          <Form d={d} onDirty={setDirty} onReload={() => void load.reload()} />
        ) : load.error ? (
          <View style={s.pad}><LoadError error={load.error} onRetry={() => void load.reload()} hasData={false} /></View>
        ) : (
          <View style={s.pad}><Skeleton variant="details" label="Loading the summary" /></View>
        )}
      </View>
    </SafeAreaView>
  );
}

function Form({ d: opened, onDirty, onReload }: { d: DischargeSummary; onDirty: (d: boolean) => void; onReload: () => void }) {
  const { backend } = useSession();
  // What this screen last read or saved. A background reload never replaces what is being typed.
  const [d, setD] = useState(opened);
  const [text, setText] = useState(opened.sections);
  const [editing, setEditing] = useState(!opened.saved);
  const act = useAction();
  const ai = useAi();
  const [drafted, setDrafted] = useState<string[] | null>(null);
  const changed = !d.saved || SECTIONS.some(([k]) => text[k] !== d.sections[k]);
  const newer = opened.version > d.version;
  const missing = SECTIONS.filter(([k, , needed]) => needed && !text[k].trim()).map(([, l]) => l.toLowerCase());
  const done = (next: DischargeSummary) => {
    setD(next);
    setText(next.sections);
    setEditing(false);
    setDrafted(null);
    onDirty(false);
    for (const key of ['discharge-plans', `p:${d.visitId}:`]) invalidate(key);
  };
  const save = () => void act.run('save', async () => done(await backend.saveDischargeSummary(d.visitId, d.version, text, !!drafted)));
  /** DA-AI-03: medicines and the review date come from the orders, not from AI. */
  const draftIt = () => void act.run('draft', async () => { const r = await backend.draftDischargeSummary(d.visitId); onDirty(true); setText(r.sections); setDrafted(r.missing); });
  const sign = () => void act.run('sign', async () => done(await backend.signDischargeSummary(d.visitId, d.version)));
  return (
    <KeyboardForm contentContainerStyle={s.content}>
      {d.signedAt ? <Notice tone="g" icon="check" title={`Signed ${when(d.signedAt)}`}>{d.signatures[0]?.forDoctor ? `By ${d.signatures[0].by} for ${d.signatures[0].forDoctor}.` : `By ${d.signatures[0]?.by}.`}</Notice> : null}
      {d.aiDrafted && !d.signedAt ? <Notice tone="a" icon="warn" title="Drafted by AI">Read every line and correct it before you sign.</Notice> : null}
      {!d.saved ? <Notice tone="b" icon="info">Filled in from the record. Check it, add what is missing, and save.</Notice> : null}
      {newer ? <Notice tone="a" icon="warn" title="Someone changed this summary">Your text is not saved over theirs. Go back and open it again to see it.</Notice> : null}
      {d.pendingTests.length ? <Notice tone="a">{`Still pending: ${d.pendingTests.join(', ')}. The printed summary says so.`}</Notice> : null}
      {editing ? (
        <>
          {ai.drafts && !d.signedAt && !drafted ? <Button size="small" kind="secondary" icon="spark" label={act.busy === 'draft' ? 'Drafting…' : changed && d.saved ? 'Replace with an AI draft' : 'Draft from the record with AI'} busy={act.busy === 'draft'} disabled={!!act.busy} onPress={draftIt} /> : null}
          {drafted ? <Notice tone="a" icon="warn" title="Drafted by AI. Read every line.">{drafted.length ? `Still to add: ${drafted.join('; ')}.` : 'Correct it, then save.'}</Notice> : null}
          {SECTIONS.map(([k, label, needed]) => <TextArea key={k} label={`${label}${needed ? '' : ' (optional)'}`} value={text[k]} onChange={(v) => { onDirty(true); setText({ ...text, [k]: v }); }} minHeight={k === 'course' ? 130 : 70} maxLength={8000} />)}
          {d.signedAt ? <Notice tone="a">Saving a change removes the signature. The summary must be signed again.</Notice> : null}
        </>
      ) : (
        <PCard style={{ gap: 12 }}>
          {SECTIONS.map(([k, label]) => (
            <View key={k}>
              <Text style={s.label}>{label}</Text>
              <Text style={[s.text, !text[k].trim() && { color: colors.muted }]}>{text[k].trim() || 'Not written'}</Text>
            </View>
          ))}
        </PCard>
      )}
      {act.error ? <Notice tone="r">{act.error}</Notice> : null}
      {editing ? <Button label="Save" busy={act.busy === 'save'} disabled={!!act.busy || !changed || newer} onPress={save} /> : null}
      {editing && d.saved && !changed ? <Button kind="secondary" label="Done" onPress={() => { setEditing(false); onDirty(false); }} /> : null}
      {!editing && !d.signedAt ? (
        d.canSign ? (
          <>
            {missing.length ? <Notice tone="a">{`Fill in before you sign: ${missing.join(', ')}.`}</Notice> : null}
            <Button label={d.canSign === 'DELEGATE' ? `Sign for ${d.treatingDoctor}` : 'I have read it and sign'} busy={act.busy === 'sign'} disabled={!!act.busy || !!missing.length || newer} onPress={sign} />
          </>
        ) : <Notice tone="b">{`Only ${d.treatingDoctor}, or a doctor they named, can sign.`}</Notice>
      ) : null}
      {!editing ? <Button kind="secondary" label="Edit" disabled={!!act.busy} onPress={() => setEditing(true)} /> : null}
      {d.signedAt && d.documentId ? <Button kind="secondary" label="See the printed page under Documents" onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId: d.visitId, tab: 'documents' } })} /> : null}
      {act.error && /changed/i.test(act.error) ? <Button kind="secondary" label="Load the newest version" onPress={onReload} /> : null}
      {d.signatures.length ? (
        <PCard>
          <CardSec>SIGNATURES</CardSec>
          {d.signatures.map((x, i) => <Text key={i} style={s.small}>{`Version ${x.version}: ${x.by}${x.forDoctor ? ` for ${x.forDoctor}` : ''}, ${when(x.at)}`}</Text>)}
        </PCard>
      ) : null}
      <Hint>Every signature is kept with the exact text that was signed.</Hint>
    </KeyboardForm>
  );
}

const s = StyleSheet.create({
  pad: { padding: 16, paddingTop: 36 },
  content: { padding: 16, paddingTop: 36, paddingBottom: 40, gap: 12 },
  label: { fontSize: 13, fontWeight: '700', color: colors.label, marginBottom: 2 },
  text: { fontSize: 14.5, lineHeight: 21, color: colors.text },
  small: { fontSize: 12.5, lineHeight: 19, color: colors.muted },
});
