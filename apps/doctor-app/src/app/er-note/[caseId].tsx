import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ER_NOTE_TYPES, type ErCaseDetail, type ErNoteType } from '@/backend/types';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, Hint, LightChip, Notice, SectionTitle, page } from '@/components/ui';
import { TextArea } from '@/components/ui/TextArea';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { ageSex } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';

const TYPE: Record<ErNoteType, string> = { Emergency: 'Emergency', Normal: 'Normal', 'Normal Revisit': 'Revisit', 'Tele-Consultation': 'By phone' };

/** DA-ER-04: a doctor visit in the ER with its note. */
export default function ErNoteScreen() {
  const { caseId } = useLocalSearchParams<{ caseId: string }>();
  const { backend, status } = useSession();
  const c = useCachedLoad<ErCaseDetail>(`er:${caseId}`, () => backend.getErCase(caseId)).data;
  const [type, setType] = useState<ErNoteType>('Emergency');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const leave = useLeaveGuard(!!text.trim() && !busy);
  const save = async () => {
    if (status === 'offline') return setError('This needs a connection. The note has not been saved.');
    setBusy(true);
    setError(null);
    try {
      await backend.addErDoctorNote(caseId, { type, text: text.trim() });
      invalidate('er');
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the note. Try again.');
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <ScreenHeader title="ER note" subtitle={c ? [c.name, ageSex(c.age, c.gender), c.caseNumber].filter(Boolean).join(' · ') : undefined} onBack={leave} />
      <View style={page.body}>
        <KeyboardForm contentContainerStyle={s.content}>
          <Card style={{ gap: 12 }}>
            <SectionTitle inCard>Type of visit</SectionTitle>
            <View style={s.chips}>
              {ER_NOTE_TYPES.map((t) => (
                <LightChip key={t} label={TYPE[t]} on={type === t} onPress={() => setType(t)} />
              ))}
            </View>
            <TextArea label="Assessment and plan" value={text} onChange={setText} minHeight={180} maxLength={8000} editable={!busy} placeholder="Findings, treatment given and plan" />
            {error ? <Notice tone="r">{error}</Notice> : null}
            <Button label="Save note" onPress={() => void save()} busy={busy} disabled={busy || !text.trim()} />
            <Hint>Saved with your name and the time now, as an ER doctor visit.</Hint>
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
