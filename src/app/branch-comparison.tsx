import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Figure, FigureKey, PeriodType } from '@/backend/types';
import { ScreenHeader } from '@/components/ScreenHeader';
import { BottomSheet, Card, ChangeChip, Initials, Loading, Notice, OptionRow, type IconName } from '@/components/insights/ui';
import { FIGURES } from '@/insights/catalogue';
import { useInsights } from '@/insights/InsightsProvider';
import { formatValue, periodLabel, periodWords } from '@/insights/periods';
import { usePeriodicRefresh } from '@/insights/usePeriodicRefresh';
import { useWide, wideBody } from '@/insights/useWide';
import { formatWhen } from '@/lib/format';
import { useSession } from '@/session/SessionProvider';
import { colors, palette, radius } from '@/theme';

const PERIODS: { key: PeriodType; label: string }[] = [
  { key: 'day', label: 'Day' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'quarter', label: 'Quarter' },
  { key: 'year', label: 'Year' },
];

const OLDEST_OFFSET: Record<PeriodType, number> = { day: -400, week: -160, month: -48, quarter: -16, year: -4 };

const METRICS: FigureKey[] = [
  'billed',
  'collected',
  'outstanding',
  'opd',
  'registrations',
  'admissions',
  'discharges',
  'er',
  'surgeries',
  'inpatients',
  'occupancy',
  'conversion',
  'averageStay',
  'bedDays',
];

type Loaded = {
  key: string;
  figures: Record<string, Figure>;
  errors: Record<string, string>;
};

export default function BranchComparisonScreen() {
  const wide = useWide();
  const { backend } = useSession();
  const insights = useInsights();
  const { branches, hidden } = insights;
  const [metricState, setMetricState] = useState<FigureKey>('billed');
  const [period, setPeriod] = useState<PeriodType>('day');
  const [offset, setOffset] = useState(0);
  const [selection, setSelection] = useState<string[] | null>(null);
  const [branchSheet, setBranchSheet] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [reload, setReload] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const sequence = useRef(0);

  const availableMetrics = useMemo(() => METRICS.filter((key) => !hidden.includes(key)), [hidden]);
  const metric = availableMetrics.includes(metricState) ? metricState : availableMetrics[0] ?? null;
  const branchIds = useMemo(() => (branches?.branches ?? []).map((branch) => branch.id), [branches]);
  const selectedIds = useMemo(() => {
    if (!selection) return branchIds;
    const valid = selection.filter((id) => branchIds.includes(id));
    return valid.length >= 2 ? valid : branchIds;
  }, [branchIds, selection]);

  const selectedBranches = useMemo(
    () => (branches?.branches ?? []).filter((branch) => selectedIds.includes(branch.id)),
    [branches, selectedIds],
  );

  const requestKey = JSON.stringify([metric, period, offset, selectedIds]);
  const refreshPeriodically = useCallback(() => setReload((value) => value + 1), []);
  usePeriodicRefresh(refreshPeriodically, !!metric && selectedIds.length >= 2, backend.refreshNow);

  useEffect(() => {
    if (!metric || selectedIds.length < 2) return;
    const id = ++sequence.current;
    const key = requestKey;
    Promise.all(
      selectedIds.map(async (branchId) => {
        try {
          const figure = await backend.getFigure({ figure: metric, branchId, period, offset, compare: 'previous' });
          return { branchId, figure };
        } catch (error) {
          return { branchId, error: error instanceof Error ? error.message : 'Could not load this branch.' };
        }
      }),
    ).then((results) => {
      if (id !== sequence.current) return;
      const figures: Record<string, Figure> = {};
      const errors: Record<string, string> = {};
      for (const result of results) {
        if ('figure' in result && result.figure) figures[result.branchId] = result.figure;
        else errors[result.branchId] = 'error' in result ? result.error : 'Could not load this branch.';
      }
      setLoaded({ key, figures, errors });
      setRefreshing(false);
    });
    return () => {
      if (sequence.current === id) sequence.current += 1;
    };
  }, [backend, metric, offset, period, reload, requestKey, selectedIds]);

  const current = loaded?.key === requestKey ? loaded : null;
  const loading = !!metric && selectedIds.length >= 2 && current === null;
  const firstFigure = selectedBranches.map((branch) => current?.figures[branch.id]).find(Boolean) ?? null;
  const periodName = firstFigure
    ? periodLabel(period, offset, firstFigure.from, firstFigure.periodTo)
    : `${offset === 0 ? 'Current' : 'Previous'} ${periodWords(period, offset)}`;
  const canGoBack = offset > OLDEST_OFFSET[period];

  const toggleBranch = (id: string) => {
    setSelection((current) => {
      const currentIds = current ?? branchIds;
      const selected = currentIds.includes(id);
      if (selected && currentIds.length === 2) return currentIds;
      return selected ? currentIds.filter((x) => x !== id) : [...currentIds, id];
    });
  };

  const onRefresh = () => {
    setRefreshing(true);
    setReload((value) => value + 1);
  };

  const metricInfo = metric ? FIGURES[metric] : null;

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <ScreenHeader title="Compare branches" subtitle="The same metric and period, side by side" />
      <ScrollView
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={[s.body, wide && wideBody]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}>
        {branches === null ? (
          <Loading text="Loading branches" variant="list" />
        ) : branches.branches.length < 2 ? (
          <Notice icon="business-outline" text="You need access to at least two branches to compare them." />
        ) : (
          <>
            <Pressable onPress={() => setBranchSheet(true)} accessibilityRole="button" accessibilityLabel={`Branches: ${selectedBranches.map((b) => b.name).join(', ')}. Change`} style={s.branchButton}>
              <Ionicons name="business-outline" size={18} color={colors.brandText} />
              <View style={{ flex: 1 }}>
                <Text style={s.branchButtonLabel}>BRANCHES</Text>
                <Text style={s.branchButtonText}>{selectedBranches.map((b) => b.name).join(' · ')}</Text>
              </View>
              <Ionicons name="chevron-down" size={18} color={colors.brandText} />
            </Pressable>

            {availableMetrics.length ? (
              <View style={s.metricSection}>
                <Text style={s.sectionLabel}>METRIC</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.metricRow}>
                  {availableMetrics.map((key) => {
                    const selected = metric === key;
                    return (
                      <Pressable
                        key={key}
                        onPress={() => setMetricState(key)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected }}
                        style={[s.metricChip, selected && s.metricChipOn]}>
                        <Ionicons name={FIGURES[key].icon as IconName} size={15} color={selected ? '#fff' : colors.brandText} />
                        <Text style={[s.metricChipText, selected && s.metricChipTextOn]}>{FIGURES[key].title}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : (
              <Notice icon="lock-closed-outline" text="No figures are included in your account access." />
            )}

            {metricInfo ? (
              <>
                <View style={s.periodRow} accessibilityRole="tablist">
                  {PERIODS.map((item) => {
                    const selected = period === item.key;
                    return (
                      <Pressable
                        key={item.key}
                        onPress={() => {
                          setPeriod(item.key);
                          setOffset(0);
                        }}
                        accessibilityRole="tab"
                        accessibilityState={{ selected }}
                        style={[s.periodButton, selected && s.periodButtonOn]}>
                        <Text style={[s.periodText, selected && s.periodTextOn]}>{item.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={s.periodNav}>
                  <Pressable disabled={!canGoBack} onPress={() => setOffset((value) => value - 1)} accessibilityRole="button" accessibilityLabel="Previous period" style={[s.arrow, !canGoBack && s.disabled]}>
                    <Ionicons name="chevron-back" size={19} color={colors.label} />
                  </Pressable>
                  <Text style={s.periodName}>{periodName}</Text>
                  <Pressable disabled={offset >= 0} onPress={() => setOffset((value) => Math.min(0, value + 1))} accessibilityRole="button" accessibilityLabel="Next period" style={[s.arrow, offset >= 0 && s.disabled]}>
                    <Ionicons name="chevron-forward" size={19} color={colors.label} />
                  </Pressable>
                </View>

                {loading ? (
                  <Loading text={`Loading ${metricInfo.title.toLowerCase()}`} variant="list" />
                ) : current ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.cards}>
                    {selectedBranches.map((branch) => {
                      const figure = current.figures[branch.id];
                      const error = current.errors[branch.id];
                      return (
                        <Card key={branch.id} style={s.branchCard}>
                          <View style={s.branchCardHead}>
                            <Initials name={branch.name} />
                            <Text style={s.branchName}>{branch.name}</Text>
                          </View>
                          {figure ? (
                            <>
                              {figure.unavailable ? (
                                <Notice icon="information-circle-outline" text={figure.unavailable} />
                              ) : (
                                <>
                                  <Text style={s.metricTitle}>{metricInfo.title}</Text>
                                  <Text style={s.value}>{formatValue(figure.unit, figure.total)}</Text>
                                  <ChangeChip
                                    unit={figure.unit}
                                    cur={figure.total}
                                    prev={figure.compareTotal}
                                    upIsGood={metricInfo.upIsGood}
                                    variant="plain"
                                    suffix={`vs previous ${period}`}
                                  />
                                  <Text style={s.range}>{periodLabel(period, offset, figure.from, figure.periodTo)}</Text>
                                  <Text style={s.updated}>{figure.refreshedAt ? `Updated ${formatWhen(figure.refreshedAt)}` : 'Updated time unavailable'}</Text>
                                </>
                              )}
                            </>
                          ) : (
                            <Notice icon="alert-circle-outline" tone="danger" text={error ?? 'Could not load this branch.'} />
                          )}
                        </Card>
                      );
                    })}
                  </ScrollView>
                ) : null}
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      <BottomSheet visible={branchSheet} title="Branches to compare" onClose={() => setBranchSheet(false)}>
        {(branches?.branches ?? []).map((branch) => {
          const selected = selectedIds.includes(branch.id);
          return (
            <OptionRow
              key={branch.id}
              title={branch.name}
              sub={selected ? 'Included' : 'Not included'}
              selected={selected}
              disabled={selected && selectedIds.length === 2}
              onPress={() => toggleBranch(branch.id)}
              left={<Initials name={branch.name} />}
            />
          );
        })}
        <Text style={s.sheetNote}>Choose at least two branches. The same metric and period are loaded for each branch.</Text>
      </BottomSheet>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brandDark },
  body: { padding: 16, gap: 14, paddingBottom: 32 },
  branchButton: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 14 },
  branchButtonLabel: { color: colors.muted, fontSize: 10, fontWeight: '700', letterSpacing: 0.7 },
  branchButtonText: { color: colors.text, fontSize: 14, fontWeight: '700', marginTop: 2 },
  metricSection: { gap: 7 },
  sectionLabel: { color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 0.7 },
  metricRow: { gap: 8, paddingRight: 4 },
  metricChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingHorizontal: 12, paddingVertical: 9 },
  metricChipOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  metricChipText: { color: colors.brandText, fontSize: 12.5, fontWeight: '700' },
  metricChipTextOn: { color: '#fff' },
  periodRow: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 4, gap: 2 },
  periodButton: { flex: 1, minHeight: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  periodButtonOn: { backgroundColor: palette.brand100 },
  periodText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  periodTextOn: { color: colors.brandText },
  periodNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 8, minHeight: 44 },
  periodName: { color: colors.text, fontSize: 13, fontWeight: '700' },
  arrow: { width: 36, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.35 },
  cards: { gap: 12, paddingRight: 4 },
  branchCard: { width: 280, gap: 10 },
  branchCardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  branchName: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '700' },
  metricTitle: { color: colors.muted, fontSize: 12.5, fontWeight: '600' },
  value: { color: colors.text, fontSize: 32, lineHeight: 38, fontWeight: '800' },
  range: { color: colors.label, fontSize: 12.5, marginTop: 4 },
  updated: { color: colors.muted, fontSize: 11.5 },
  sheetNote: { color: colors.muted, fontSize: 12, lineHeight: 17, textAlign: 'center', paddingHorizontal: 12, paddingTop: 8 },
});
