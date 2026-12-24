import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { CaseSheet, ClinicalTemplates, PreviousVisit, ProgressNote, RecordSummary } from '@/backend/types';
import { DiagnosisCodes } from '@/components/DiagnosisCodes';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TopBar } from '@/components/TopBar';
import { useAction } from '@/components/useAction';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { Button, Card, LoadError, Notice, SectionTitle } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { useAi } from '@/data/useAi';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { sectionText, sheetInput, sheetSections } from '@/lib/caseSheet';
import { day, when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors, radius } from '@/theme';

type Draft = Record<string, string>;

/** Copied text goes under what is written, with the date it came from, so nothing is lost and its age stays visible. */
const withCopy = (draft: Draft, key: string, text: string, from: string): Draft => ({ ...draft, [key]: [draft[key]?.trim(), `[From ${from}] ${text.trim()}`].filter(Boolean).join('\n') });

/**
 * DA-PT-03: this visit's case sheet in the hospital's format, with the daily
 * progress notes under it. DA-PT-08: copy findings from an earlier visit.
 */
export default function CaseSheetScreen() {
  const { visitId, copyFrom, copyKey } = useLocalSearchParams<{ visitId: string; copyFrom?: string; copyKey?: string }>();
  const { backend, status } = useSession();
  const record = useCachedLoad<RecordSummary>(`p:${visitId}:summary`, () => backend.getRecord(visitId));
  const templates = useCachedLoad<ClinicalTemplates>('templates', () => backend.getTemplates());
  const visits = useCachedLoad<PreviousVisit[]>(`p:${visitId}:visits`, () => backend.getPreviousVisits(visitId));
  const notes = useCachedLoad<ProgressNote[]>(`p:${visitId}:notes`, () => backend.getProgressNotes(visitId));
  const [draft, setDraft] = useState<Draft | null>(null);
  // What the sheet held when typing began: later background reloads must not count as my changes.
  const [started, setStarted] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);

  const r = record.data;
  const saved = r ? (r.caseSheet ?? null) : null;
  const sections = sheetSections(templates.data?.caseSheet, saved);
  const blank: CaseSheet = { presentingComplaints: r?.chiefComplaint ?? null, historyOfPresentIllness: null, pastHistory: null, examinationFindings: null, diagnosis: null, treatmentPlan: null, extra: {} };
  const base: Draft = started ?? Object.fromEntries(sections.map((s) => [s.key, sectionText(saved, s.key)]));
  // A new sheet starts from the complaint noted at registration and the format's starting text.
  const opening: Draft = saved ? base : Object.fromEntries(sections.map((s) => [s.key, sectionText(blank, s.key) || (s.text ?? '')]));

  const asked = copyFrom ? visits.data?.find((v) => v.visitId === copyFrom) : undefined;
  const ready = !!r && (!!templates.data || !!templates.error) && (!copyFrom || !!visits.data || !!visits.error);
  const askedText = asked && copyKey ? sectionText(asked.caseSheet, copyKey).trim() : '';
  const current: Draft | null = draft ?? (ready ? (asked && copyKey && askedText ? withCopy(opening, copyKey, askedText, day(asked.startedAt)) : opening) : null);
  const change = (next: Draft) => {
    if (!started) setStarted(base);
    setDraft(next);
  };

  const input = current ? sheetInput(base, current) : {};
  const changed = Object.keys(input).length > 0;
  const missing = current ? sections.filter((s) => s.required && !current[s.key]?.trim()) : [];
  const earlier = (visits.data ?? []).filter((v) => v.caseSheet && sheetSections(null, v.caseSheet).some((s) => sectionText(v.caseSheet, s.key).trim()));
  const picked = earlier.find((v) => v.visitId === pickedId);
  const labels = new Map(sections.map((s) => [s.key, s.label]));

  const copy = (v: PreviousVisit, keys: string[]) => {
    if (!current) return;
    change(keys.reduce((d, k) => withCopy(d, k, sectionText(v.caseSheet, k), day(v.startedAt)), current));
    setPicking(false);
    setPickedId(null);
  };

  const save = async () => {
    setSaving(true);
    try {
      await backend.saveCaseSheet(visitId, input);
      invalidate(`p:${visitId}:summary`);
      router.back();
    } catch (e) {
      Alert.alert('Not saved', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  };

  const leave = useLeaveGuard(!!draft && changed);
  const ai = useAi();
  const aiAct = useAction();
  const [aiNote, setAiNote] = useState<string | null>(null);
  /** DA-AI-03: AI fills the empty sections and adds under the written ones; the doctor corrects and saves. */
  const draftIt = () => void aiAct.run('draft', async () => {
    const { missing: todo, ...d } = await backend.draftCaseSheet(visitId);
    if (!current) return;
    const keys = (Object.keys(d) as (keyof typeof d)[]).filter((k) => d[k].trim() && sections.some((x) => x.key === k));
    change(keys.reduce<Draft>((all, k) => ({ ...all, [k]: all[k]?.trim() === d[k].trim() ? all[k] : all[k]?.trim() ? `${all[k].trim()}\n[AI draft] ${d[k].trim()}` : d[k].trim() }), current));
    setAiNote(todo.length ? `Still to add: ${todo.join('; ')}.` : 'Correct it, then save.');
  });

  const rounds = (notes.data ?? []).filter((n) => n.kind !== 'nurse' && n.note);

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <TopBar />
      <ScreenHeader title={templates.data?.caseSheet.name ?? 'Case sheet'} subtitle={r?.name} onBack={leave} right={<Text style={s.cancel} onPress={leave} accessibilityRole="button">Close</Text>} />
      <View style={s.body}>
        {!current || !r ? (
          <View style={{ padding: 16, paddingTop: 36 }}>{record.error ? <LoadError error={record.error} onRetry={() => void record.reload()} hasData={false} /> : <Skeleton variant="details" label="Loading the case sheet" />}</View>
        ) : (
          <KeyboardForm contentContainerStyle={s.form}>
            {!r.editable ? <Text style={s.warn}>This visit is closed; the case sheet cannot be changed.</Text> : null}
            {templates.error && !templates.data ? <Notice tone="a">The hospital’s format could not be loaded; the standard one is shown.</Notice> : null}
            {earlier.length && r.editable ? (
              <Pressable onPress={() => { setPicking(!picking); setPickedId(null); }} accessibilityRole="button" style={s.copy}>
                <Text style={s.copyText}>{picking ? 'Hide earlier visits' : 'Copy from an earlier visit'}</Text>
              </Pressable>
            ) : null}
            {picking && !picked
              ? earlier.map((v) => (
                  <Card key={v.visitId} onPress={() => setPickedId(v.visitId)} accessibilityLabel={`Choose what to copy from ${day(v.startedAt)}`} style={{ gap: 2 }}>
                    <Text style={s.visitTitle}>{`${v.type === 'IPD' ? 'Admission' : 'OP visit'} · ${day(v.startedAt)}`}</Text>
                    <Text style={s.visitMeta} numberOfLines={2}>{[v.doctorName, v.caseSheet?.diagnosis].filter(Boolean).join(' · ')}</Text>
                  </Card>
                ))
              : null}
            {picking && picked ? (
              <Card style={{ gap: 10 }}>
                <SectionTitle inCard right={<Text style={s.link} onPress={() => setPickedId(null)} accessibilityRole="button">Other visit</Text>}>{`From ${day(picked.startedAt)}`}</SectionTitle>
                {sheetSections(templates.data?.caseSheet, picked.caseSheet).filter((x) => sectionText(picked.caseSheet, x.key).trim()).map((x) => (
                  <View key={x.key} style={s.copyRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.visitMeta}>{x.label}</Text>
                      <Text style={s.noteText} numberOfLines={3}>{sectionText(picked.caseSheet, x.key)}</Text>
                    </View>
                    <Button size="small" kind="secondary" label="Copy" onPress={() => copy(picked, [x.key])} />
                  </View>
                ))}
              </Card>
            ) : null}
            {ai.drafts && r.editable ? <Button size="small" kind="secondary" icon="spark" label={aiAct.busy ? 'Drafting…' : 'Draft from the record with AI'} busy={!!aiAct.busy} onPress={draftIt} /> : null}
            {aiAct.error ? <Notice tone="r">{aiAct.error}</Notice> : null}
            {aiNote ? <Notice tone="a" icon="warn" title="Drafted by AI. Read every line.">{aiNote}</Notice> : null}
            {sections.map((f) => (
              <TextArea key={f.key} label={f.required ? `${f.label} *` : f.label} placeholder={f.placeholder} value={current[f.key] ?? ''} onChange={(v) => change({ ...current, [f.key]: v })} editable={r.editable && !aiAct.busy} minHeight={f.key === 'diagnosis' || f.key === 'presentingComplaints' ? 56 : 96} maxLength={8000} />
            ))}
            {missing.length && r.editable ? <Text style={s.visitMeta}>{`Still empty: ${missing.map((m) => labels.get(m.key)).join(', ')}. You can save now and finish later.`}</Text> : null}
            {status === 'offline' ? <Text style={s.warn}>No connection. Saving needs the internet; keep this screen open and try again when connected.</Text> : null}
            {r.editable ? <Button label="Save case sheet" icon="check" onPress={save} busy={saving} disabled={!changed} /> : null}
            <DiagnosisCodes visitId={visitId} editable={r.editable} />
            <Card style={{ paddingBottom: 6 }}>
              <SectionTitle inCard right={r.editable ? <Text style={s.link} onPress={() => router.push({ pathname: '/note/[visitId]', params: { visitId } })} accessibilityRole="link">Add</Text> : null}>Daily progress notes</SectionTitle>
              {notes.error && !notes.data ? <Text style={s.warn}>The notes could not be loaded.</Text> : null}
              {notes.data && !rounds.length ? <Text style={s.visitMeta}>No progress notes yet.</Text> : null}
              {rounds.map((n) => (
                <View key={n.id} style={s.round}>
                  <Text style={s.visitMeta}>{`${when(n.at)} · ${n.doctors.join(', ')}`}</Text>
                  <Text style={s.noteText}>{n.note}</Text>
                </View>
              ))}
            </Card>
          </KeyboardForm>
        )}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brandDark },
  body: { flex: 1, backgroundColor: colors.bg, marginTop: -22, zIndex: 1 },
  form: { paddingHorizontal: 16, paddingTop: 36, gap: 14, paddingBottom: 48 },
  cancel: { color: '#fff', fontSize: 15, fontWeight: '600', padding: 8 },
  warn: { fontSize: 13, color: colors.warn },
  copy: { alignSelf: 'flex-start', paddingHorizontal: 14, minHeight: 40, justifyContent: 'center', borderRadius: radius.md, backgroundColor: colors.brandSoft },
  copyText: { fontSize: 14, fontWeight: '700', color: colors.brandText },
  copyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  link: { fontSize: 13.5, fontWeight: '600', color: colors.brandText },
  visitTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  visitMeta: { fontSize: 13, color: colors.muted },
  round: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.divider, gap: 3 },
  noteText: { fontSize: 13.5, lineHeight: 20, color: colors.text },
});
