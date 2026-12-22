import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { CaseSheet, PreviousVisit, RecordSummary } from '@/backend/types';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, LoadError } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { TextArea } from '@/components/ui/TextArea';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { day } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors, radius } from '@/theme';

type Sheet = Record<keyof CaseSheet, string>;
const EMPTY: Sheet = { historyOfPresentIllness: '', examinationFindings: '', diagnosis: '', treatmentPlan: '' };
const FIELDS: { key: keyof CaseSheet; label: string; placeholder: string }[] = [
  { key: 'historyOfPresentIllness', label: 'History of present illness', placeholder: 'Onset, duration, progression…' },
  { key: 'examinationFindings', label: 'Examination', placeholder: 'General and systemic examination' },
  { key: 'diagnosis', label: 'Diagnosis', placeholder: 'Provisional or final diagnosis' },
  { key: 'treatmentPlan', label: 'Plan', placeholder: 'Investigations, treatment, follow-up' },
];

const toSheet = (c: CaseSheet | null | undefined): Sheet => ({
  historyOfPresentIllness: c?.historyOfPresentIllness ?? '',
  examinationFindings: c?.examinationFindings ?? '',
  diagnosis: c?.diagnosis ?? '',
  treatmentPlan: c?.treatmentPlan ?? '',
});

/** DA-PT-09: write or edit this visit's case sheet; copy from an earlier visit to save typing. */
export default function CaseSheetScreen() {
  const { visitId } = useLocalSearchParams<{ visitId: string }>();
  const { backend, status } = useSession();
  const record = useCachedLoad<RecordSummary>(`p:${visitId}:summary`, () => backend.getRecord(visitId));
  const visits = useCachedLoad<PreviousVisit[]>(`p:${visitId}:visits`, () => backend.getPreviousVisits(visitId));
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);

  // Start from the saved case sheet once it has loaded; after that the doctor's typing wins.
  const base = toSheet(record.data?.caseSheet);
  const current = sheet ?? (record.data ? base : null);
  const changed = current != null && FIELDS.some((f) => current[f.key].trim() !== base[f.key].trim());
  const withSheet = (visits.data ?? []).filter((v) => v.caseSheet && FIELDS.some((f) => v.caseSheet![f.key]));

  const copyFrom = (v: PreviousVisit) => {
    const from = toSheet(v.caseSheet);
    const now = current ?? EMPTY;
    const apply = () => setSheet(from);
    setPicking(false);
    if (FIELDS.some((f) => now[f.key].trim())) {
      Alert.alert('Replace what is written?', `The case sheet will be replaced with the one from ${day(v.startedAt)}. You can edit it before saving.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Replace', onPress: apply },
      ]);
    } else apply();
  };

  const save = async () => {
    if (!current) return;
    setSaving(true);
    try {
      const body: Partial<Sheet> = {};
      for (const f of FIELDS) body[f.key] = current[f.key].trim();
      await backend.saveCaseSheet(visitId, body);
      invalidate(`p:${visitId}:summary`);
      router.back();
    } catch (e) {
      Alert.alert('Not saved', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  };

  const leave = () => {
    if (!changed) return router.back();
    Alert.alert('Discard changes?', 'What you typed will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => router.back() },
    ]);
  };

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <ScreenHeader title="Case sheet" subtitle={record.data ? record.data.name : undefined} right={<Text style={s.cancel} onPress={leave} accessibilityRole="button">Close</Text>} />
      <View style={s.body}>
        {!current ? (
          record.error ? (
            <View style={{ padding: 16 }}>
              <LoadError error={record.error} onRetry={() => void record.reload()} hasData={false} />
            </View>
          ) : (
            <View style={{ padding: 16 }}>
              <Skeleton variant="details" label="Loading the case sheet" />
            </View>
          )
        ) : (
          <KeyboardForm contentContainerStyle={s.form}>
            {record.data && !record.data.editable ? <Text style={s.warn}>This visit is closed; the case sheet cannot be changed.</Text> : null}
            {withSheet.length ? (
              <Pressable onPress={() => setPicking(!picking)} accessibilityRole="button" style={s.copy}>
                <Text style={s.copyText}>{picking ? 'Hide previous visits' : 'Copy from a previous visit'}</Text>
              </Pressable>
            ) : null}
            {picking
              ? withSheet.map((v) => (
                  <Card key={v.visitId} onPress={() => copyFrom(v)} accessibilityLabel={`Copy the case sheet from ${day(v.startedAt)}`} style={{ gap: 2 }}>
                    <Text style={s.visitTitle}>{`${v.type === 'IPD' ? 'Admission' : 'OP visit'} · ${day(v.startedAt)}`}</Text>
                    <Text style={s.visitMeta} numberOfLines={2}>
                      {[v.doctorName, v.caseSheet?.diagnosis].filter(Boolean).join(' · ')}
                    </Text>
                  </Card>
                ))
              : null}
            {FIELDS.map((f) => (
              <TextArea key={f.key} label={f.label} placeholder={f.placeholder} value={current[f.key]} onChange={(v) => setSheet({ ...current, [f.key]: v })} editable={!!record.data?.editable} minHeight={f.key === 'diagnosis' ? 56 : 110} />
            ))}
            {status === 'offline' ? <Text style={s.warn}>No connection. Saving needs the internet; keep this screen open and try again when connected.</Text> : null}
            <Button label="Save case sheet" icon="check" onPress={save} busy={saving} disabled={!changed || !record.data?.editable} />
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
  visitTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  visitMeta: { fontSize: 13, color: colors.muted },
});
