import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { RecordSummary } from '@/backend/types';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/ui';
import { TextArea } from '@/components/ui/TextArea';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { vitalsLine, when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors, radius } from '@/theme';

type Soap = { s: string; o: string; a: string; p: string };
const SOAP_FIELDS: { key: keyof Soap; label: string; placeholder: string }[] = [
  { key: 's', label: 'Subjective', placeholder: 'What the patient reports' },
  { key: 'o', label: 'Objective', placeholder: 'Examination, vitals, results' },
  { key: 'a', label: 'Assessment', placeholder: 'Your assessment' },
  { key: 'p', label: 'Plan', placeholder: 'Plan for today' },
];

/** The note text stored on the server: SOAP sections as labelled lines. */
function soapText(n: Soap): string {
  return SOAP_FIELDS.filter((f) => n[f.key].trim())
    .map((f) => `${f.label}: ${n[f.key].trim()}`)
    .join('\n');
}

/**
 * DA-PT-10: add a progress note to today's round. SOAP template or free text.
 * Saved as a doctor visit on the hospital system, so it also counts the visit.
 */
export default function NoteScreen() {
  const { visitId } = useLocalSearchParams<{ visitId: string }>();
  const { backend, status } = useSession();
  const record = useCachedLoad<RecordSummary>(`p:${visitId}:summary`, () => backend.getRecord(visitId));
  const [mode, setMode] = useState<'soap' | 'free'>('soap');
  const [soap, setSoap] = useState<Soap>({ s: '', o: '', a: '', p: '' });
  const [free, setFree] = useState('');
  const [saving, setSaving] = useState(false);

  const text = mode === 'soap' ? soapText(soap) : free.trim();
  const v = record.data?.latestVitals;

  const save = async () => {
    setSaving(true);
    try {
      await backend.addProgressNote(visitId, text);
      invalidate(`p:${visitId}:`);
      router.back();
    } catch (e) {
      Alert.alert('Not saved', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  };

  const leave = () => {
    if (!text) return router.back();
    Alert.alert('Discard this note?', 'What you typed will be lost.', [
      { text: 'Keep writing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => router.back() },
    ]);
  };

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <ScreenHeader title="Progress note" subtitle={record.data?.name} right={<Text style={s.close} onPress={leave} accessibilityRole="button">Close</Text>} />
      <View style={s.body}>
        <KeyboardForm contentContainerStyle={s.form}>
          <View style={s.toggle} accessibilityRole="tablist">
            {(['soap', 'free'] as const).map((m) => (
              <Pressable key={m} onPress={() => setMode(m)} accessibilityRole="tab" accessibilityState={{ selected: mode === m }} style={[s.toggleItem, mode === m && s.toggleOn]}>
                <Text style={[s.toggleText, mode === m && s.toggleTextOn]}>{m === 'soap' ? 'SOAP' : 'Free text'}</Text>
              </Pressable>
            ))}
          </View>
          {mode === 'soap' ? (
            <>
              {SOAP_FIELDS.map((f) => (
                <TextArea key={f.key} label={f.label} placeholder={f.placeholder} value={soap[f.key]} onChange={(t) => setSoap({ ...soap, [f.key]: t })} minHeight={72} maxLength={1200} />
              ))}
              {v ? (
                <Pressable onPress={() => setSoap({ ...soap, o: [soap.o.trim(), `${vitalsLine(v)} (${when(v.recordedAt)})`].filter(Boolean).join('\n') })} accessibilityRole="button" style={s.insert}>
                  <Text style={s.insertText}>Add latest vitals to Objective</Text>
                </Pressable>
              ) : null}
            </>
          ) : (
            <TextArea label="Note" placeholder="Today's progress" value={free} onChange={setFree} minHeight={200} maxLength={4000} />
          )}
          {status === 'offline' ? <Text style={s.warn}>No connection. Saving needs the internet.</Text> : null}
          {record.data && !record.data.editable ? <Text style={s.warn}>This visit is closed; notes cannot be added.</Text> : null}
          <Button label="Save note" icon="check" onPress={save} busy={saving} disabled={!text || record.data?.editable === false} />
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
  toggle: { flexDirection: 'row', backgroundColor: colors.subtle, borderRadius: radius.md, padding: 4 },
  toggleItem: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  toggleOn: { backgroundColor: colors.card },
  toggleText: { fontSize: 14, fontWeight: '600', color: colors.muted },
  toggleTextOn: { color: colors.brandText },
  insert: { alignSelf: 'flex-start', paddingHorizontal: 14, minHeight: 40, justifyContent: 'center', borderRadius: radius.md, backgroundColor: colors.brandSoft },
  insertText: { fontSize: 14, fontWeight: '700', color: colors.brandText },
  warn: { fontSize: 13, color: colors.warn },
});
