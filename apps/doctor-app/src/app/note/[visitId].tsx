import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ClinicalTemplates, NoteTemplate, RecordSummary } from '@/backend/types';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TopBar } from '@/components/TopBar';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { Dictation } from '@/components/Dictation';
import { Button, Card, LightChip, Notice, SectionTitle } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { useAi } from '@/data/useAi';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { vitalsLine, when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors, radius } from '@/theme';

const FREE = 'free';
const MAX = 8000;

/** Used until the hospital's formats have loaded. */
const SOAP: NoteTemplate = {
  id: 'builtin-soap',
  name: 'SOAP',
  sections: [
    { key: 'subjective', label: 'Subjective', placeholder: 'What the patient reports' },
    { key: 'objective', label: 'Objective', placeholder: 'Examination, vitals, results' },
    { key: 'assessment', label: 'Assessment', placeholder: 'Your assessment' },
    { key: 'plan', label: 'Plan', placeholder: 'Plan for today' },
  ],
};

/**
 * DA-PT-04: a quick note (one box) or a progress note in the department's
 * format (DA-PT-09). Both are saved to the record as a doctor visit entry,
 * which is what billing reads.
 */
export default function NoteScreen() {
  const { visitId, kind } = useLocalSearchParams<{ visitId: string; kind?: string }>();
  const quick = kind === 'quick';
  const { backend, status } = useSession();
  const record = useCachedLoad<RecordSummary>(`p:${visitId}:summary`, () => backend.getRecord(visitId));
  const loaded = useCachedLoad<ClinicalTemplates>('templates', () => backend.getTemplates());
  const templates = loaded.data?.soap.length ? loaded.data.soap : [SOAP];
  const [chosen, setChosen] = useState<string | null>(null);
  const [typed, setTyped] = useState<Record<string, Record<string, string>>>({});
  const [free, setFree] = useState('');
  const [saving, setSaving] = useState(false);

  const mode = quick || chosen === FREE ? FREE : (templates.find((t) => t.id === chosen) ?? templates[0]).id;
  const template = templates.find((t) => t.id === mode);
  const value = (key: string) => typed[mode]?.[key] ?? template?.sections.find((x) => x.key === key)?.text ?? '';
  const set = (key: string, text: string) => setTyped((all) => ({ ...all, [mode]: { ...all[mode], [key]: text } }));
  const touched = template ? Object.keys(typed[mode] ?? {}).length > 0 : !!free.trim();
  const text = template ? template.sections.filter((x) => value(x.key).trim()).map((x) => `${x.label}: ${value(x.key).trim()}`).join('\n') : free.trim();
  const v = record.data?.latestVitals;
  const vitalsSection = template?.sections.find((x) => /objective|exam|vital/i.test(`${x.key} ${x.label}`));

  const save = async () => {
    setSaving(true);
    try {
      await backend.addProgressNote(visitId, text, quick ? 'quick' : 'progress');
      invalidate(`p:${visitId}:`);
      router.back();
    } catch (e) {
      Alert.alert('Not saved', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  };

  const ai = useAi();
  const [voice, setVoice] = useState<{ heard: string; unclear: string[]; done: boolean } | null>(null);
  const [writing, setWriting] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  /** DA-AI-02: what was said becomes a draft in the note box; nothing is saved until "Save note". */
  const spoken = async (heard: string) => {
    setVoice({ heard, unclear: [], done: false });
    setVoiceError(null);
    setWriting(true);
    try {
      const d = await backend.draftVoiceNote(visitId, heard);
      setChosen(FREE);
      setFree((old) => [text || old.trim(), d.note].filter(Boolean).join('\n'));
      setVoice({ heard, unclear: d.unclear, done: true });
    } catch (e) {
      setVoiceError(e instanceof Error ? e.message : 'The note could not be written.');
    } finally {
      setWriting(false);
    }
  };

  const leave = useLeaveGuard(touched || listening || writing || !!voiceError);

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <TopBar />
      <ScreenHeader title={quick ? 'Quick note' : 'Progress note'} subtitle={record.data?.name} onBack={leave} right={<Text style={s.close} onPress={leave} accessibilityRole="button">Close</Text>} />
      <View style={s.body}>
        <KeyboardForm contentContainerStyle={s.form}>
          {quick ? null : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }}>
              {templates.map((t) => <LightChip key={t.id} label={t.name} on={mode === t.id} onPress={() => setChosen(t.id)} />)}
              <LightChip label="Free text" on={mode === FREE} onPress={() => setChosen(FREE)} />
            </ScrollView>
          )}
          {ai.voiceNotes && record.data?.editable !== false ? (
            <Card style={{ gap: 10 }}>
              <SectionTitle inCard>Dictate</SectionTitle>
              {writing ? <Text style={s.hint}>Writing the note…</Text> : <Dictation visitId={visitId} feature="voiceNotes" label="Speak the note" onBusy={setListening} onText={(t) => void spoken(t)} />}
              {voiceError && voice ? (
                <>
                  <Notice tone="r">{voiceError}</Notice>
                  <Button size="small" kind="secondary" label="Try again" onPress={() => void spoken(voice.heard)} />
                  <Button size="small" kind="secondary" label="Use the words as heard" onPress={() => { setChosen(FREE); setFree([text, voice.heard].filter(Boolean).join('\n')); setVoiceError(null); }} />
                </>
              ) : null}
              {voice?.done ? <Notice tone="a" icon="warn" title="Drafted by AI from your voice">{`Check it before you save.${voice.unclear.length ? ` Not clear: ${voice.unclear.join('; ')}.` : ''}`}</Notice> : null}
              {voice ? <Text style={s.hint}>{`Heard: ${voice.heard}`}</Text> : null}
            </Card>
          ) : null}
          {template ? (
            template.sections.map((f) => (
              <View key={`${mode}:${f.key}`} style={{ gap: 6 }}>
                <TextArea label={f.label} placeholder={f.placeholder} value={value(f.key)} onChange={(t) => set(f.key, t)} minHeight={72} maxLength={2000} />
                {v && f.key === vitalsSection?.key ? (
                  <Pressable onPress={() => set(f.key, [value(f.key).trim(), `${vitalsLine(v)} (${when(v.recordedAt)})`].filter(Boolean).join('\n'))} accessibilityRole="button" style={s.insert}>
                    <Text style={s.insertText}>{`Add latest vitals to ${f.label}`}</Text>
                  </Pressable>
                ) : null}
              </View>
            ))
          ) : (
            <TextArea label="Note" placeholder={quick ? 'Write the note' : 'Today’s progress'} value={free} onChange={setFree} minHeight={quick ? 120 : 200} maxLength={MAX} />
          )}
          {text.length > MAX ? <Text style={s.warn}>{`This note is too long by ${text.length - MAX} letters.`}</Text> : null}
          {status === 'offline' ? <Text style={s.warn}>No connection. Saving needs the internet.</Text> : null}
          {record.data && !record.data.editable ? <Text style={s.warn}>This visit is closed; notes cannot be added.</Text> : null}
          <Button label="Save note" icon="check" onPress={save} busy={saving} disabled={!text || !touched || listening || writing || text.length > MAX || record.data?.editable === false} />
          <Text style={s.hint}>Saving also records a doctor visit under your name for billing.</Text>
        </KeyboardForm>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brandDark },
  body: { flex: 1, backgroundColor: colors.bg, marginTop: -22, zIndex: 1 },
  form: { paddingHorizontal: 16, paddingTop: 36, gap: 14, paddingBottom: 48 },
  close: { color: '#fff', fontSize: 15, fontWeight: '600', padding: 8 },
  insert: { alignSelf: 'flex-start', paddingHorizontal: 14, minHeight: 40, justifyContent: 'center', borderRadius: radius.md, backgroundColor: colors.brandSoft },
  insertText: { fontSize: 14, fontWeight: '700', color: colors.brandText },
  warn: { fontSize: 13, color: colors.warn },
  hint: { fontSize: 12.5, color: colors.muted },
});
