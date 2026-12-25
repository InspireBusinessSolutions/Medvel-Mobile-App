import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { CarePlan, CarePlanItem, ClinicalTemplates, RecordSummary } from '@/backend/types';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TopBar } from '@/components/TopBar';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { Button, Card, EmptyState, LightChip, LoadError, SectionTitle } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

const STATUS: Record<CarePlanItem['status'], string> = { ACTIVE: 'Active', MET: 'Goal met', STOPPED: 'Stopped' };
const EMPTY: CarePlanItem = { problem: '', goal: '', interventions: '', status: 'ACTIVE' };

/** DA-PT-09: care plans for this visit, started from the department's formats. Nurses read them at the nurse station. */
export default function CarePlanScreen() {
  const { visitId } = useLocalSearchParams<{ visitId: string }>();
  const { backend, status } = useSession();
  const record = useCachedLoad<RecordSummary>(`p:${visitId}:summary`, () => backend.getRecord(visitId));
  const plans = useCachedLoad<CarePlan[]>(`p:${visitId}:care-plans`, () => backend.listCarePlans(visitId));
  const templates = useCachedLoad<ClinicalTemplates>('templates', () => backend.getTemplates());
  const [edit, setEdit] = useState<{ plan?: CarePlan; title: string; items: CarePlanItem[] } | null>(null);
  const [saving, setSaving] = useState(false);
  const editable = !!record.data?.editable;
  const leave = useLeaveGuard(!!edit);

  const setItem = (i: number, patch: Partial<CarePlanItem>) => setEdit((e) => e && { ...e, items: e.items.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
  const items = edit?.items.filter((i) => i.problem.trim()) ?? [];
  const save = async () => {
    if (!edit) return;
    setSaving(true);
    try {
      await backend.saveCarePlan(visitId, { title: edit.title.trim(), items: items.map((i) => ({ ...i, problem: i.problem.trim(), goal: i.goal.trim(), interventions: i.interventions.trim() })) }, edit.plan);
      setEdit(null);
      invalidate(`p:${visitId}:care-plans`);
    } catch (e) {
      Alert.alert('Not saved', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <TopBar />
      <ScreenHeader title="Care plan" subtitle={record.data?.name} onBack={leave} />
      <View style={s.body}>
        <KeyboardForm contentContainerStyle={s.form}>
          {edit ? (
            <>
              <TextArea label="Name of the plan" value={edit.title} onChange={(title) => setEdit({ ...edit, title })} minHeight={48} maxLength={100} />
              {edit.items.map((item, i) => (
                <Card key={i} style={{ gap: 10 }}>
                  <TextArea label="Problem" value={item.problem} onChange={(problem) => setItem(i, { problem })} minHeight={48} maxLength={300} />
                  <TextArea label="Goal" value={item.goal} onChange={(goal) => setItem(i, { goal })} minHeight={48} maxLength={500} />
                  <TextArea label="Care to give" value={item.interventions} onChange={(interventions) => setItem(i, { interventions })} minHeight={72} maxLength={2000} />
                  <View style={s.chips}>
                    {(Object.keys(STATUS) as CarePlanItem['status'][]).map((k) => <LightChip key={k} label={STATUS[k]} on={item.status === k} onPress={() => setItem(i, { status: k })} />)}
                    {edit.items.length > 1 ? <LightChip label="Remove" on={false} onPress={() => setEdit({ ...edit, items: edit.items.filter((_, k) => k !== i) })} /> : null}
                  </View>
                </Card>
              ))}
              <Button label="Add a problem" kind="secondary" icon="plus" onPress={() => setEdit({ ...edit, items: [...edit.items, { ...EMPTY }] })} />
              <Button label="Save care plan" icon="check" onPress={save} busy={saving} disabled={!edit.title.trim() || !items.length || status === 'offline'} />
              <Button label="Cancel" kind="secondary" onPress={() => setEdit(null)} />
            </>
          ) : (
            <>
              {plans.loading && !plans.data ? <Skeleton variant="details" label="Loading care plans" /> : null}
              {plans.error ? <LoadError error={plans.error} onRetry={() => void plans.reload()} hasData={!!plans.data} /> : null}
              {plans.data?.length === 0 ? <Card><EmptyState icon="clip" title="No care plan yet" message={editable ? 'Start from a format below, or write your own.' : undefined} /></Card> : null}
              {plans.data?.map((p) => (
                <Card key={p.id} style={{ gap: 10 }}>
                  <SectionTitle inCard right={editable ? <Text style={s.link} onPress={() => setEdit({ plan: p, title: p.title, items: p.items.map((i) => ({ ...i })) })} accessibilityRole="button">Edit</Text> : null}>{p.title}</SectionTitle>
                  {p.items.map((i, k) => (
                    <View key={k} style={{ gap: 2 }}>
                      <Text style={s.problem}>{`${i.problem}${i.status === 'ACTIVE' ? '' : ` · ${STATUS[i.status].toLowerCase()}`}`}</Text>
                      {i.goal ? <Text style={s.text}>{`Goal: ${i.goal}`}</Text> : null}
                      {i.interventions ? <Text style={s.text}>{i.interventions}</Text> : null}
                    </View>
                  ))}
                  <Text style={s.small}>{`${p.updatedBy} · ${when(p.updatedAt)}`}</Text>
                </Card>
              ))}
              {editable ? (
                <Card style={{ gap: 10 }}>
                  <SectionTitle inCard>Start a care plan</SectionTitle>
                  <View style={s.chips}>
                    {(templates.data?.carePlans ?? []).map((t) => <LightChip key={t.id} label={t.name} on={false} onPress={() => setEdit({ title: t.name, items: t.sections.map((x) => ({ ...x, status: 'ACTIVE' })) })} />)}
                    <LightChip label="Write my own" on={false} onPress={() => setEdit({ title: '', items: [{ ...EMPTY }] })} />
                  </View>
                </Card>
              ) : null}
            </>
          )}
        </KeyboardForm>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brandDark },
  body: { flex: 1, backgroundColor: colors.bg, marginTop: -22, zIndex: 1 },
  form: { paddingHorizontal: 16, paddingTop: 36, gap: 14, paddingBottom: 48 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  link: { fontSize: 13.5, fontWeight: '600', color: colors.brandText },
  problem: { fontSize: 14, fontWeight: '700', color: colors.text },
  text: { fontSize: 13.5, lineHeight: 20, color: colors.text },
  small: { fontSize: 12, color: colors.muted },
});
