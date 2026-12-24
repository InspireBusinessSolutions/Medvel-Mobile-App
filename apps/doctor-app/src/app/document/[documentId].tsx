import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { DocumentReading } from '@/backend/types';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, Hint, LightChip, LoadError, Notice, page, SectionTitle } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { useAction } from '@/components/useAction';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { useAi } from '@/data/useAi';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** DA-AI-04: what an uploaded report says, read by AI (or from a health-record file) and checked by the doctor before it counts. */
export default function DocumentReadingScreen() {
  const { documentId, title, visitId } = useLocalSearchParams<{ documentId: string; title?: string; visitId: string }>();
  const { backend } = useSession();
  const load = useCachedLoad<{ reading: DocumentReading | null }>(`p:${visitId}:reading:${documentId}`, async () => ({ reading: await backend.getDocumentReading(documentId) }));
  const ai = useAi();
  const { busy, error, run } = useAction();
  const [dirty, setDirty] = useState(false);
  const back = useLeaveGuard(dirty);
  const r = load.data?.reading;
  const after = async () => { setDirty(false); invalidate(`p:${visitId}:`); await load.reload(); };
  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <ScreenHeader title="What it says" subtitle={title} onBack={back} />
      <View style={page.body}>
        <KeyboardForm contentContainerStyle={s.content}>
          {error ? <Notice tone="r">{error}</Notice> : null}
          {!load.data ? (load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData={false} /> : <Skeleton variant="details" label="Loading" />) : null}
          {load.data && !r ? (
            ai.documentReading ? (
              <>
                <Notice tone="b" title="Not read yet">The file is sent to the AI service, which reads the values and a short summary. You check them before they count.</Notice>
                <Button label={busy === 'read' ? 'Reading…' : 'Read it with AI'} busy={busy === 'read'} onPress={() => void run('read', async () => { await backend.readDocument(documentId); await after(); })} />
              </>
            ) : <Notice tone="b">{ai.limitReached ? 'The hospital’s AI limit for this month is used up.' : 'Reading documents is switched off for your hospital.'}</Notice>
          ) : null}
          {r ? <Reading key={`${r.id}:${r.status}`} r={r} busy={busy} onDirty={() => setDirty(true)} onSave={(input) => void run('save', async () => { await backend.confirmDocumentReading(documentId, input); await after(); })} onReject={() => void run('reject', async () => { await backend.rejectDocumentReading(documentId); await after(); })} /> : null}
        </KeyboardForm>
      </View>
    </SafeAreaView>
  );
}

const FLAGS = [['LOW', 'Low'], ['NORMAL', 'Normal'], ['HIGH', 'High'], ['UNKNOWN', 'Not marked']] as const;
type Input = Pick<DocumentReading, 'title' | 'reportDate' | 'summary' | 'values'>;
function Reading({ r, busy, onDirty, onSave, onReject }: { r: DocumentReading; busy: string | null; onDirty: () => void; onSave: (input: Input) => void; onReject: () => void }) {
  const [m, setM] = useState<Input>({ title: r.title, reportDate: r.reportDate, summary: r.summary, values: r.values });
  const [editing, setEditing] = useState<number | null>(null);
  const [changed, setChanged] = useState(false);
  const set = (patch: Partial<Input>) => { setM({ ...m, ...patch }); setChanged(true); onDirty(); };
  const setValue = (i: number, patch: Partial<Input['values'][number]>) => set({ values: m.values.map((v, k) => (k === i ? { ...v, ...patch } : v)) });
  const dateOk = !m.reportDate || (/^\d{4}-\d{2}-\d{2}$/.test(m.reportDate) && !Number.isNaN(Date.parse(m.reportDate)));
  const empty = m.values.some((v) => !v.name.trim() || !v.value.trim());
  return (
    <>
      {r.status === 'CONFIRMED' ? <Notice tone="g" title="Checked">{`Part of the record since ${r.confirmedAt ? when(r.confirmedAt) : 'now'}.`}</Notice> : <Notice tone="a" title="Draft">Compare every value with the document. It does not count until you confirm it.</Notice>}
      <TextField label="Title" value={m.title} onChange={(title) => set({ title })} maxLength={200} />
      <TextField label="Date on the report (YYYY-MM-DD)" value={m.reportDate ?? ''} onChange={(d) => set({ reportDate: d.trim() || null })} maxLength={10} />
      <TextArea label="Summary" value={m.summary} onChange={(summary) => set({ summary })} minHeight={90} maxLength={4000} />
      <Card style={{ gap: 6 }}>
        <SectionTitle inCard right={`${m.values.length}`}>Values</SectionTitle>
        {!m.values.length ? <Text style={s.meta}>No measured values.</Text> : null}
        {m.values.map((v, i) => editing === i ? (
          <View key={i} style={s.edit}>
            <TextField label="Test" value={v.name} onChange={(name) => setValue(i, { name })} maxLength={200} />
            <TextField label="Value" value={v.value} onChange={(value) => setValue(i, { value })} maxLength={200} />
            <TextField label="Unit" value={v.unit} onChange={(unit) => setValue(i, { unit })} maxLength={50} />
            <TextField label="Normal range" value={v.range} onChange={(range) => setValue(i, { range })} maxLength={100} />
            <View style={s.wrap}>{FLAGS.map(([k, label]) => <LightChip key={k} label={label} on={v.flag === k} onPress={() => setValue(i, { flag: k })} />)}</View>
            <View style={s.wrap}>
              <Text style={s.link} accessibilityRole="button" onPress={() => setEditing(null)}>Done</Text>
              <Text style={[s.link, { color: colors.danger }]} accessibilityRole="button" onPress={() => { set({ values: m.values.filter((_, k) => k !== i) }); setEditing(null); }}>Remove</Text>
            </View>
          </View>
        ) : (
          <View key={i} style={s.row}>
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{v.name}</Text>
              {v.range ? <Text style={s.meta}>{`Normal ${v.range}`}</Text> : null}
            </View>
            <Text style={[s.name, (v.flag === 'HIGH' || v.flag === 'LOW') && { color: colors.danger }]}>{[v.value, v.unit].filter(Boolean).join(' ')}</Text>
            <Text style={s.link} accessibilityRole="button" accessibilityLabel={`Change ${v.name}`} onPress={() => setEditing(i)}>Change</Text>
          </View>
        ))}
      </Card>
      {!dateOk ? <Notice tone="a">Write the date as year-month-day, for example 2026-12-24.</Notice> : null}
      {r.status === 'CONFIRMED' && !changed ? null : <Button label="I checked it, add to the record" icon="check" busy={busy === 'save'} disabled={!!busy || !m.title.trim() || !dateOk || empty} onPress={() => onSave(m)} />}
      <Button kind="secondary" label={r.status === 'CONFIRMED' ? 'Take it out of the record' : 'This reading is wrong, discard it'} busy={busy === 'reject'} disabled={!!busy} onPress={onReject} />
      <Hint>The document itself always stays under Documents.</Hint>
    </>
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 36, paddingBottom: 48, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderBottomWidth: 1, borderBottomColor: colors.divider },
  edit: { gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.divider },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  name: { fontSize: 14, fontWeight: '600', color: colors.text },
  meta: { fontSize: 12.5, color: colors.muted },
  link: { fontSize: 13.5, fontWeight: '600', color: colors.brandText, padding: 6 },
});
