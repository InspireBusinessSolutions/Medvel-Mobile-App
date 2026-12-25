import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Performance, PerformanceExtra, PerformanceFigure, PerformancePeriod } from '@/backend/types';
import { Button, Hint } from '@/components/ui';
import { TrendChart } from '@/components/ui/Chart';
import { Text } from '@/components/ui/Text';
import { CardSec, Kq, MChip, MRow, PCard, Seg, WorkScreen, delta, DELTA_COLOR } from '@/components/work';
import { HOSPITAL_TIME_ZONE } from '@/config';
import { useCachedLoad } from '@/data/useCachedLoad';
import { formatCount, formatInr, formatInrShort } from '@/lib/format';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

const PERIODS: [PerformancePeriod, string][] = [
  ['day', 'Today'],
  ['week', 'Week'],
  ['month', 'Month'],
  ['quarter', 'Quarter'],
  ['year', 'Year'],
];
const PERIOD_NAME: Record<PerformancePeriod, [string, string]> = {
  day: ['Today so far', 'the same weekday last week'],
  week: ['This week so far', 'the same days of last week'],
  month: ['This month so far', 'the same days of last month'],
  quarter: ['This quarter so far', 'the same days of last quarter'],
  year: ['This financial year so far', 'the same days of last year'],
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Service lines the hospital bills under (from the billing categories). */
const LINE_NAME: Record<string, string> = {
  OPD_CONSULTATION: 'OP consultations',
  IP: 'Inpatient care',
  OT: 'Operation theatre',
  PACKAGES: 'Packages',
  LAB: 'Lab tests',
  RADIOLOGY: 'Radiology',
  PHARMACY: 'Pharmacy',
  ER: 'Emergency',
};
const lineName = (k: string) => LINE_NAME[k] ?? k.charAt(0) + k.slice(1).toLowerCase().replace(/_/g, ' ');

const dayMonth = (key: string) => `${Number(key.slice(8, 10))} ${MONTHS[Number(key.slice(5, 7)) - 1]}`;
function rangeText(p: Performance): string {
  if (!p.from || !p.to) return '';
  if (p.from === p.to) return dayMonth(p.from);
  return `${dayMonth(p.from)} – ${dayMonth(p.to)}`;
}

/** Trend points up to now (later days or hours of the period have not happened yet). */
function trend(f: PerformanceFigure, p: Performance): { values: number[]; labels: string[] } {
  const hourNow = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: HOSPITAL_TIME_ZONE }).format(new Date()));
  const pts = f.series.filter((pt) => {
    if (/^\d{2}$/.test(pt.key)) return Number(pt.key) <= hourNow;
    if (p.to && /^\d{4}-\d{2}(-\d{2})?$/.test(pt.key)) return pt.key <= p.to;
    return true;
  });
  const label = (k: string) => {
    if (/^\d{2}$/.test(k)) {
      const h = Number(k);
      return h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`;
    }
    if (/^\d{4}-\d{2}$/.test(k)) return MONTHS[Number(k.slice(5, 7)) - 1];
    if (p.granularity === 'week') return dayMonth(k);
    return String(Number(k.slice(8, 10)));
  };
  const daily = pts.every((pt) => /^\d{4}-\d{2}-\d{2}$/.test(pt.key));
  // As in the prototype: a month reads by calendar week (Mon–Sun, "1–6 Dec"), a quarter by month.
  if (p.period === 'quarter' && pts.length && pts.every((pt) => /^\d{4}-\d{2}/.test(pt.key))) return group(pts, (k) => k.slice(0, 7), (first) => MONTHS[Number(first.slice(5, 7)) - 1]);
  if (p.period === 'month' && daily && pts.length > 7) {
    const weekOf = (k: string) => {
      const d = new Date(`${k}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
      return d.toISOString().slice(0, 10);
    };
    return group(pts, weekOf, (first, last) => (first === last ? dayMonth(first) : `${Number(first.slice(8, 10))}–${dayMonth(last)}`));
  }
  return { values: pts.map((pt) => pt.value ?? 0), labels: pts.map((pt) => label(pt.key)) };
}

/** Sums consecutive points sharing a bucket; the label gets the bucket's first and last keys. */
function group(pts: { key: string; value: number | null }[], bucket: (k: string) => string, name: (first: string, last: string) => string) {
  const out: { b: string; first: string; last: string; v: number }[] = [];
  for (const pt of pts) {
    const b = bucket(pt.key);
    const cur = out[out.length - 1];
    if (cur && cur.b === b) {
      cur.v += pt.value ?? 0;
      cur.last = pt.key;
    } else out.push({ b, first: pt.key, last: pt.key, v: pt.value ?? 0 });
  }
  return { values: out.map((o) => o.v), labels: out.map((o) => name(o.first, o.last)) };
}

const num = (v: number | null, digits = 0) => (v == null ? '—' : digits ? String(Number(v.toFixed(digits))) : formatCount(Math.round(v)));
const part = (f: PerformanceFigure, key: string) => {
  const b = f.breakdown.find((x) => x.key === key);
  return { value: b ? b.value : f.value == null ? null : 0, compareValue: b ? b.compareValue : f.compareValue == null ? null : 0 };
};

/**
 * Prototype "My performance" (practice()): my own OP, IP, procedure and
 * billing figures for today, the week, month, quarter or financial year so far,
 * each against the same stretch of the previous period, with a trend.
 */
export default function PerformanceScreen() {
  const params = useLocalSearchParams<{ period?: string }>();
  const initial = PERIODS.some(([k]) => k === params.period) ? (params.period as PerformancePeriod) : 'month';
  const [period, setPeriod] = useState<PerformancePeriod>(initial);
  const [metric, setMetric] = useState<'op' | 'adm' | 'bill'>('op');
  const { backend } = useSession();
  const load = useCachedLoad<Performance>(`performance:${period}`, () => backend.getPerformance(period));

  return (
    <WorkScreen
      title="My performance"
      subtitle="Only you and hospital management see this"
      extra={<Seg options={PERIODS} value={period} onChange={setPeriod} label="Period" />}
      load={load}
      label="your figures">
      {(p) => {
        const m = p.metrics;
        const [name, cmp] = PERIOD_NAME[p.period];
        const kd = (f: PerformanceFigure, low?: boolean) => delta(f.value, f.compareValue, low);
        const em = (f: PerformanceFigure) => {
          const d = kd(f);
          return d ? { em: d.text, emColor: DELTA_COLOR[d.tone] } : {};
        };
        const series = metric === 'op' ? m.opd : metric === 'adm' ? m.admissions : m.billed;
        const t = trend(series, p);
        const newP = part(m.opd, 'NEW');
        const fuP = part(m.opd, 'FOLLOW_UP');
        const noShow = part(m.appointments, 'NO_SHOW');
        const billLines = m.billed.breakdown.filter((b) => (b.value ?? 0) !== 0 || (b.compareValue ?? 0) !== 0).sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
        const x = p.extra ?? null;
        const xd = (k: 'consultMinutes' | 'waitMinutes' | 'tele' | 'erConsults' | 'readmitted' | 'collected', low?: boolean) => (x?.before ? delta(x.now[k], x.before[k], low) : null);
        const minutes = (v: PerformanceExtra['waitMinutes']) => (v == null ? '—' : `${v} min`);
        const unavailable = Object.values(m).find((f) => f.unavailable)?.unavailable;
        return (
          <>
            <Hint>
              <Text style={{ fontWeight: '700' }}>{`${name}: `}</Text>
              {`${rangeText(p)}. Green and red show the change from ${cmp}.`}
            </Hint>
            {unavailable ? <Hint>{unavailable}</Hint> : null}
            <Kq
              items={[
                { label: 'OP consultations', value: num(m.opd.value), ...em(m.opd) },
                { label: 'IP admissions', value: num(m.admissions.value), ...em(m.admissions) },
                { label: 'Procedures', value: num(m.surgeries.value), ...em(m.surgeries) },
                { label: 'Total billing', value: m.billed.value == null ? '—' : formatInrShort(m.billed.value), ...em(m.billed) },
              ]}
            />
            <PCard>
              <CardSec right={<Text style={s.secNote}>{p.granularity === 'hour' ? 'By hour' : p.period === 'quarter' || p.granularity === 'month' ? 'By month' : p.period === 'month' || p.granularity === 'week' ? 'By week' : 'By day'}</Text>}>TREND</CardSec>
              <View style={s.mchips}>
                <MChip label="OP" on={metric === 'op'} onPress={() => setMetric('op')} />
                <MChip label="Admissions" on={metric === 'adm'} onPress={() => setMetric('adm')} />
                <MChip label="Billing (₹ lakh)" on={metric === 'bill'} onPress={() => setMetric('bill')} />
              </View>
              {t.values.length ? (
                <TrendChart
                  values={metric === 'bill' ? t.values.map((v) => v / 1e5) : t.values}
                  labels={t.labels}
                  color={metric === 'bill' ? '#b45309' : metric === 'adm' ? colors.info : colors.brand}
                  height={140}
                  label="Trend"
                  format={metric === 'bill' ? (v) => String(Number(v.toFixed(2))) : (v) => String(Math.round(v))}
                />
              ) : (
                <Text style={s.none}>No figures for this period yet.</Text>
              )}
            </PCard>
            <PCard style={s.rows}>
              <CardSec>OUTPATIENTS (OP)</CardSec>
              <MRow name="Consultations" value={num(m.opd.value)} d={kd(m.opd)} />
              <MRow name="New patients" value={num(newP.value)} d={delta(newP.value, newP.compareValue)} />
              <MRow name="Follow-ups" value={num(fuP.value)} d={delta(fuP.value, fuP.compareValue)} />
              <MRow name="Walk-ins" sub="Came without an appointment" value={num(m.walkins.value)} d={kd(m.walkins)} />
              <MRow name="Appointments" value={num(m.appointments.value)} d={kd(m.appointments)} />
              <MRow name="No-shows" sub="Booked but did not come" value={num(noShow.value)} d={delta(noShow.value, noShow.compareValue, true)} />
              {x ? (
                <>
                  <MRow name="Teleconsultations" value={num(x.now.tele)} d={xd('tele')} />
                  <MRow name="Time with each patient" sub={x.now.timedConsults ? `Average of ${x.now.timedConsults} timed consultations` : 'Counted from Start to Finish in the OPD queue'} value={minutes(x.now.consultMinutes)} d={null} />
                  <MRow name="Waiting time" sub="From check-in until you started" value={minutes(x.now.waitMinutes)} d={xd('waitMinutes', true)} />
                </>
              ) : null}
            </PCard>
            <PCard style={s.rows}>
              <CardSec>INPATIENTS (IP)</CardSec>
              <MRow name="Admissions" value={num(m.admissions.value)} d={kd(m.admissions)} />
              <MRow name="Discharges" value={num(m.discharges.value)} d={kd(m.discharges)} />
              <MRow name={p.period === 'day' ? 'Patients under you now' : 'Patients under you'} sub={p.period === 'day' ? undefined : 'Average on any day'} value={num(m.inpatients.value, 1)} d={kd(m.inpatients)} />
              <MRow name="Bed-days" sub="One patient in a bed for one day" value={num(m.bedDays.value)} d={kd(m.bedDays)} />
              <MRow name="Average length of stay" value={m.averageStay.value == null ? '—' : `${num(m.averageStay.value, 1)} days`} d={kd(m.averageStay, true)} />
            </PCard>
            <PCard style={s.rows}>
              <CardSec>PROCEDURES AND ER</CardSec>
              <MRow name="Procedures done" sub="Operations in theatre" value={num(m.surgeries.value)} d={kd(m.surgeries)} />
              <MRow name="ER cases" sub="Seen by you in the emergency" value={num(m.er.value)} d={kd(m.er)} />
              {x ? <MRow name="ER consults answered" value={num(x.now.erConsults)} d={xd('erConsults')} /> : null}
            </PCard>
            <PCard style={s.rows}>
              <CardSec>BILLING</CardSec>
              {billLines.length ? (
                billLines.map((b) => <MRow key={b.key} name={lineName(b.key)} value={b.value == null ? '—' : formatInr(b.value)} d={delta(b.value, b.compareValue)} />)
              ) : (
                <Text style={s.none}>Nothing billed under you in this period yet.</Text>
              )}
              <View style={s.tot}>
                <Text style={s.totText}>Total billed</Text>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={s.totText}>{m.billed.value == null ? '—' : formatInr(m.billed.value)}</Text>
                  {kd(m.billed) ? <Text style={[s.totEm, { color: DELTA_COLOR[kd(m.billed)!.tone] }]}>{kd(m.billed)!.text}</Text> : null}
                </View>
              </View>
              <Text style={s.note}>Bills raised for your patients, after discounts and cancellations.</Text>
              {x ? (
                <>
                  <MRow name="Collected" sub="Received on your bills in this period, less refunds" value={formatInr(x.now.collected)} d={xd('collected')} />
                  <MRow name="Waiting for insurance" sub={`${x.waitingInsurance.bills} open bill${x.waitingInsurance.bills === 1 ? '' : 's'} today, any period`} value={formatInr(x.waitingInsurance.amount)} d={null} />
                </>
              ) : null}
            </PCard>
            {x ? (
              <PCard style={s.rows}>
                <CardSec>MY OUTCOMES</CardSec>
                <MRow name="Average length of stay" value={m.averageStay.value == null ? '—' : `${num(m.averageStay.value, 1)} days`} d={kd(m.averageStay, true)} />
                <MRow name="Readmitted" sub={`Back in a bed within ${x.readmitDays} days, of ${x.now.discharged} discharged`} value={x.now.readmissionPercent == null ? '—' : `${x.now.readmitted} (${x.now.readmissionPercent}%)`} d={xd('readmitted', true)} />
                <MRow name="Patients rate you" sub={x.now.feedback.count ? `Out of 5, from ${x.now.feedback.count} feedback form${x.now.feedback.count === 1 ? '' : 's'}` : 'No feedback in this period yet'} value={x.now.feedback.doctor == null ? '—' : String(x.now.feedback.doctor)} d={null} />
                <MRow name="Patients rate the visit" sub="Out of 5" value={x.now.feedback.overall == null ? '—' : String(x.now.feedback.overall)} d={null} />
                <Text style={s.note}>Your own figures only. They are not compared with other doctors. Recent discharges can still come back, so the latest readmission figure may rise.</Text>
              </PCard>
            ) : null}
            <Button kind="secondary" label="My payout" onPress={() => router.push('/payout')} />
          </>
        );
      }}
    </WorkScreen>
  );
}

const s = StyleSheet.create({
  secNote: { fontSize: 12, fontWeight: '500', color: colors.muted },
  mchips: { flexDirection: 'row', gap: 6, marginBottom: 4, flexWrap: 'wrap' },
  none: { fontSize: 13, color: colors.muted, paddingVertical: 12, textAlign: 'center' },
  rows: { paddingHorizontal: 10 },
  tot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 2, borderTopColor: colors.text, marginTop: 4, paddingTop: 9, paddingHorizontal: 4 },
  totText: { fontSize: 15, fontWeight: '700', color: colors.text },
  totEm: { fontSize: 11.5, fontWeight: '700' },
  note: { fontSize: 12.5, color: colors.muted, marginTop: 6, paddingHorizontal: 4 },
});
