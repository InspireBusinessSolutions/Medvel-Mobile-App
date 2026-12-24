import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { HomeReading } from '@/backend/types';
import { when } from '@/lib/clinical';
import { colors } from '@/theme';

import { Card, SectionTitle } from './ui';
import { TrendChart } from './ui/Chart';
import { Text } from './ui/Text';

type Metric = 'pulse' | 'spo2' | 'temperatureC' | 'bpSystolic' | 'bpDiastolic' | 'respiratoryRate' | 'weightKg' | 'glucoseMgDl';
type Row = { recordedAt: string } & Partial<Record<Metric, number | null>>;

const METRICS: { key: Metric; label: string }[] = [
  { key: 'pulse', label: 'Pulse' },
  { key: 'spo2', label: 'SpO₂' },
  { key: 'temperatureC', label: 'Temp' },
  { key: 'bpSystolic', label: 'Systolic BP' },
  { key: 'bpDiastolic', label: 'Diastolic BP' },
  { key: 'respiratoryRate', label: 'Resp. rate' },
  { key: 'weightKg', label: 'Weight' },
  { key: 'glucoseMgDl', label: 'Sugar' },
];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const POINTS = 8;

/** One sign over time, to choose from those that were measured. `rows` are newest first. */
export function VitalTrend({ rows, title = 'Trend' }: { rows: Row[]; title?: string }) {
  const measured = METRICS.filter((m) => rows.some((r) => r[m.key] != null));
  const [picked, setPicked] = useState<Metric | null>(null);
  const metric = measured.find((m) => m.key === picked) ?? measured[0];
  if (!metric) return null;
  const series = rows.filter((r) => r[metric.key] != null).slice(0, POINTS).reverse();
  const days = new Set(series.map((r) => new Date(r.recordedAt).toDateString()));
  // Within one day the time tells the points apart, otherwise the date.
  const label = (iso: string) => {
    const d = new Date(iso);
    return days.size === 1 ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  };
  return (
    <Card>
      <SectionTitle inCard right={`Last ${series.length}`}>
        {title}
      </SectionTitle>
      <View style={s.chips}>
        {measured.map((m) => (
          <Pressable key={m.key} onPress={() => setPicked(m.key)} accessibilityRole="button" accessibilityState={{ selected: metric.key === m.key }} style={[s.chip, metric.key === m.key && s.on]}>
            <Text style={[s.chipText, metric.key === m.key && { color: '#fff' }]}>{m.label}</Text>
          </Pressable>
        ))}
      </View>
      <TrendChart values={series.map((r) => r[metric.key] as number)} labels={series.map((r) => label(r.recordedAt))} label={`${metric.label} trend`} />
    </Card>
  );
}

const readingText = (r: HomeReading) =>
  [
    r.bpSystolic != null && r.bpDiastolic != null ? `BP ${r.bpSystolic}/${r.bpDiastolic}` : null,
    r.pulse != null ? `Pulse ${r.pulse}` : null,
    r.spo2 != null ? `SpO₂ ${r.spo2}%` : null,
    r.temperatureC != null ? `${r.temperatureC.toFixed(1)} °C` : null,
    r.weightKg != null ? `${r.weightKg} kg` : null,
    r.glucoseMgDl != null ? `Sugar ${r.glucoseMgDl} mg/dL` : null,
  ]
    .filter(Boolean)
    .join(' · ');

/** DA-FU-07: what the patient measured at home after discharge. `readings` are oldest first. */
export function HomeReadings({ readings }: { readings: HomeReading[] }) {
  if (!readings.length) return null;
  const rows = [...readings].reverse();
  return (
    <>
      <VitalTrend rows={rows} title="Measured at home" />
      <Card style={{ gap: 6 }}>
        <SectionTitle inCard right={rows.length > 10 ? 'Last 10' : undefined}>
          Sent in by the patient
        </SectionTitle>
        {rows.slice(0, 10).map((r) => (
          <View key={r.id} style={s.reading}>
            <Text style={s.time}>{when(r.recordedAt)}</Text>
            <Text style={s.value}>{readingText(r)}</Text>
          </View>
        ))}
      </Card>
    </>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  chip: { height: 32, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.inputBorder, justifyContent: 'center' },
  on: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { fontSize: 12.5, fontWeight: '600', color: colors.label },
  reading: { flexDirection: 'row', gap: 10 },
  time: { width: 104, fontSize: 12.5, lineHeight: 19, color: colors.muted },
  value: { flex: 1, fontSize: 13.5, lineHeight: 19, color: colors.text },
});
