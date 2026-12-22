import type { AskAnswer, Figure, FigureKey } from '@/backend/types';
import { FIGURES, keyLabel } from '@/insights/catalogue';
import { bucketTitle, changeOf, compareLabel, formatValue, periodLabel } from '@/insights/periods';

/** Questions offered on the Ask screen; each needs one figure the user may see. */
export const ASK_SUGGESTIONS: { text: string; needs: FigureKey | 'dues' }[] = [
  { text: 'Collections this week by department', needs: 'collected' },
  { text: 'Which department fell the most this month?', needs: 'billed' },
  { text: 'How full are the wards today?', needs: 'occupancy' },
  { text: 'Who owes us the most?', needs: 'dues' },
  { text: 'OPD visits yesterday vs last year', needs: 'opd' },
  { text: 'Top 5 doctors by revenue this month', needs: 'billed' },
  { text: 'Admissions trend this year', needs: 'admissions' },
];

export interface AnswerRow {
  key: string;
  label: string;
  value: number | null;
  compareValue: number | null;
  /** Share of the total, 0–100, for figures that add up (money and counts). */
  share: number | null;
}

/** Figures whose parts add up to the total, so a share of total means something. */
const adds = (f: Figure) => f.kind === 'flow' && (f.unit === 'money' || f.unit === 'count');

const change = (r: AnswerRow) => (r.value == null || r.compareValue == null ? null : r.value - r.compareValue);

/** The rows under an answer: by department or doctor, a breakdown, or a trend, sorted and cut to "top N" as asked. */
export function answerRows(a: AskAnswer): AnswerRow[] {
  const f = a.figure;
  if (!f) return [];
  const by = a.understood.by;
  const total = adds(f) && f.total ? f.total : null;
  const share = (v: number | null) => (total && v != null ? (v / total) * 100 : null);
  let rows: AnswerRow[];
  if (by === 'trend') {
    rows = f.series.map((p, i) => ({ key: p.key, label: bucketTitle(p.key, f.granularity), value: p.value, compareValue: f.compareSeries[i]?.value ?? null, share: null }));
  } else if ((by === 'department' || by === 'doctor') && f.groups) {
    rows = f.groups.map((g) => ({ key: g.key, label: g.label, value: g.value, compareValue: g.compareValue, share: share(g.value) }));
  } else if (by === 'breakdown' && f.breakdown.length) {
    rows = f.breakdown.map((b) => ({ key: b.key, label: keyLabel(b.key), value: b.value, compareValue: b.compareValue, share: share(b.value) }));
  } else {
    return [];
  }
  const sort = a.understood.sort;
  const num = (v: number | null, missing: number) => (v == null ? missing : v);
  if (sort === 'lowest') rows.sort((x, y) => num(x.value, Infinity) - num(y.value, Infinity));
  else if (sort === 'biggestFall') rows.sort((x, y) => num(change(x), Infinity) - num(change(y), Infinity));
  else if (sort === 'biggestRise') rows.sort((x, y) => num(change(y), -Infinity) - num(change(x), -Infinity));
  else if (sort === 'highest' || by !== 'trend') rows.sort((x, y) => num(y.value, -Infinity) - num(x.value, -Infinity));
  const top = a.understood.top;
  return top ? rows.slice(0, top) : rows;
}

/** "vs Nov", "vs same period last year". */
export function answerCompare(a: AskAnswer): string {
  const f = a.figure;
  if (!f || f.compareTotal == null) return '';
  return compareLabel(a.understood.compare, a.understood.period, a.understood.offset ?? 0, f.from, !!f.upTo);
}

/** How the question was read: "Collected revenue · Dec 2026 · by department · Main branch". */
export function understoodText(a: AskAnswer): string {
  const u = a.understood;
  if (a.kind === 'topDues') return ['Largest open bills', u.branch?.name, u.department?.name].filter(Boolean).join(' · ');
  if (!u.figure) return '';
  const parts: string[] = [FIGURES[u.figure].title];
  if (a.figure) parts.push(periodLabel(u.period, u.offset ?? 0, a.figure.from, a.figure.periodTo));
  if (u.by === 'trend') parts.push(a.figure?.granularity === 'month' ? 'month by month' : 'day by day');
  else if (u.by === 'breakdown') parts.push('broken down');
  else if (u.by) parts.push(`by ${u.by}`);
  if (u.compare === 'last_year') parts.push('vs last year');
  for (const name of [u.branch?.name, u.department?.name, u.doctor?.name]) if (name) parts.push(name);
  return parts.join(' · ');
}

/** One sentence that answers a "which / who" question, e.g. "Highest: Cardiology, ₹4,20,000 (32% of the total)." */
export function leadSentence(a: AskAnswer, rows: AnswerRow[]): string | null {
  const f = a.figure;
  const first = rows[0];
  const sort = a.understood.sort;
  if (!f || !first || !sort) return null;
  const value = formatValue(f.unit, first.value);
  if (sort === 'biggestFall' || sort === 'biggestRise') {
    const c = changeOf(f.unit, first.value, first.compareValue);
    if (!c) return `No comparison for ${first.label}.`;
    const grew = (first.value ?? 0) > (first.compareValue ?? 0);
    if (sort === 'biggestFall' && grew) return `Nothing fell: every one is up or level. Smallest rise: ${first.label}, ${c.text}.`;
    if (sort === 'biggestRise' && !grew && !c.flat) return `Nothing rose: every one is down or level. Smallest fall: ${first.label}, ${c.text}.`;
    return `${sort === 'biggestFall' ? 'Biggest fall' : 'Biggest rise'}: ${first.label}, ${c.text} (${value} now).`;
  }
  const shareText = first.share != null ? ` (${Math.round(first.share)}% of the total)` : '';
  return `${sort === 'lowest' ? 'Lowest' : 'Highest'}: ${first.label}, ${value}${shareText}.`;
}

/** Where "Open details" goes: the figure screen with the same period, comparison and filters. */
export function figureLink(a: AskAnswer): { pathname: '/figure/[key]'; params: Record<string, string> & { key: string } } | null {
  const u = a.understood;
  if (!a.figure || !u.figure) return null;
  const params: Record<string, string> & { key: string } = { key: u.figure };
  if (u.period) {
    params.period = u.period;
    params.offset = String(u.offset ?? 0);
  } else {
    params.from = a.figure.from;
    params.to = a.figure.periodTo;
  }
  if (u.compare === 'last_year') params.compare = 'last_year';
  if (u.department) params.dept = u.department.id;
  if (u.doctor) {
    params.doc = u.doctor.id;
    params.docName = u.doctor.name;
  }
  return { pathname: '/figure/[key]', params };
}
