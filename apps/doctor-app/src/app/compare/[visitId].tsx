import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { CaseSheet, PreviousVisit, RecordSummary, VitalsRow } from '@/backend/types';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TopBar } from '@/components/TopBar';
import { Card, EmptyState, LoadError } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { useCachedLoad } from '@/data/useCachedLoad';
import { day, vitalsLine } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors, radius } from '@/theme';

type Side = { title: string; doctor: string; complaint: string | null; sheet: CaseSheet | null; vitals: VitalsRow | null };

const ROWS: { label: string; get: (s: Side) => string | null }[] = [
  { label: 'Doctor', get: (s) => s.doctor },
  { label: 'Chief complaint', get: (s) => s.complaint },
  { label: 'Diagnosis', get: (s) => s.sheet?.diagnosis ?? null },
  { label: 'History', get: (s) => s.sheet?.historyOfPresentIllness ?? null },
  { label: 'Examination', get: (s) => s.sheet?.examinationFindings ?? null },
  { label: 'Plan', get: (s) => s.sheet?.treatmentPlan ?? null },
  { label: 'Vitals', get: (s) => (s.vitals ? vitalsLine(s.vitals) : null) },
];

/** DA-PT-12: this visit next to an earlier one, field by field. */
export default function CompareScreen() {
  const { visitId, other } = useLocalSearchParams<{ visitId: string; other?: string }>();
  const { backend } = useSession();
  const record = useCachedLoad<RecordSummary>(`p:${visitId}:summary`, () => backend.getRecord(visitId));
  const visits = useCachedLoad<PreviousVisit[]>(`p:${visitId}:visits`, () => backend.getPreviousVisits(visitId));
  const [pick, setPick] = useState<string | null>(other ?? null);

  const list = visits.data ?? [];
  const chosen = list.find((v) => v.visitId === pick) ?? list[0];
  const r = record.data;
  const loading = (record.loading && !r) || (visits.loading && !visits.data);
  const error = (!r && record.error) || (!visits.data && visits.error) || null;

  const now: Side | null = r
    ? { title: `This visit · ${day(r.admittedAt)}`, doctor: r.treatingDoctor, complaint: r.chiefComplaint, sheet: r.caseSheet, vitals: r.latestVitals }
    : null;
  const then: Side | null = chosen
    ? { title: `${chosen.type === 'IPD' ? 'Admission' : 'OP visit'} · ${day(chosen.startedAt)}`, doctor: chosen.doctorName, complaint: chosen.chiefComplaint, sheet: chosen.caseSheet, vitals: chosen.lastVitals }
    : null;

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <TopBar />
      <ScreenHeader title="Compare visits" subtitle={r?.name} />
      <ScrollView style={s.body} contentContainerStyle={s.content}>
        {loading ? (
          <Skeleton variant="details" label="Loading visits" />
        ) : error ? (
          <LoadError error={error} onRetry={() => void Promise.all([record.reload(), visits.reload()])} hasData={false} />
        ) : !then || !now ? (
          <EmptyState icon="clock" title="No previous visit to compare" />
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
              {list.map((v) => {
                const on = v.visitId === chosen?.visitId;
                return (
                  <Pressable key={v.visitId} onPress={() => setPick(v.visitId)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[s.chip, on && s.chipOn]}>
                    <Text style={[s.chipText, on && s.chipTextOn]}>{`${v.type === 'IPD' ? 'IP' : 'OP'} ${day(v.startedAt)}`}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={s.cols}>
              <Text style={[s.colHead, { color: colors.brandText }]}>{now.title}</Text>
              <Text style={s.colHead}>{then.title}</Text>
            </View>
            {ROWS.map((row) => {
              const a = row.get(now);
              const b = row.get(then);
              if (!a && !b) return null;
              const differs = (a ?? '').trim() !== (b ?? '').trim();
              return (
                <Card key={row.label} style={{ gap: 6 }}>
                  <Text style={s.rowLabel}>{row.label}</Text>
                  <View style={s.cols}>
                    <Text style={[s.cell, differs && s.cellChanged]}>{a || '—'}</Text>
                    <Text style={s.cell}>{b || '—'}</Text>
                  </View>
                </Card>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brandDark },
  body: { flex: 1, backgroundColor: colors.bg, marginTop: -22, zIndex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 36, gap: 10, paddingBottom: 48 },
  chips: { gap: 8, paddingBottom: 4 },
  chip: { paddingHorizontal: 14, minHeight: 36, justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  chipOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.label },
  chipTextOn: { color: '#fff' },
  cols: { flexDirection: 'row', gap: 12 },
  colHead: { flex: 1, fontSize: 13, fontWeight: '700', color: colors.label },
  rowLabel: { fontSize: 12, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.3 },
  cell: { flex: 1, fontSize: 14, color: colors.text },
  cellChanged: { backgroundColor: colors.brandSoft, borderRadius: radius.sm, padding: 4, marginLeft: -4, marginTop: -4 },
});
