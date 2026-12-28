import type { Gender, PatientRow, ResultFlag, VitalsRow } from '@/backend/types';

/** "54 M", "3 F", or "" when neither is known. */
export function ageSex(age: number | null, gender: Gender | null): string {
  const g = gender === 'MALE' ? 'M' : gender === 'FEMALE' ? 'F' : gender === 'OTHER' ? 'O' : '';
  return [age != null ? String(age) : '', g].filter(Boolean).join(' ');
}

/** "Ward 3 · Bed 12" (whatever is known). */
export function bedLabel(p: { ward: string | null; bed: string | null; room?: string | null }): string {
  return [p.ward, p.room ? `Room ${p.room}` : null, p.bed ? `Bed ${p.bed}` : null].filter(Boolean).join(' · ');
}

/** One line under a patient's name: age/sex, MRN, bed. */
export function patientLine(p: PatientRow): string {
  return [ageSex(p.age, p.gender), p.mrn, bedLabel(p) || (p.type === 'OPD' ? 'Out-patient' : null)].filter(Boolean).join(' · ');
}

export function isCritical(flag: ResultFlag | null): boolean {
  return flag === 'CRITICAL_HIGH' || flag === 'CRITICAL_LOW';
}

export function flagTone(flag: ResultFlag | null): 'critical' | 'warn' | 'neutral' {
  if (isCritical(flag)) return 'critical';
  if (flag === 'HIGH' || flag === 'LOW') return 'warn';
  return 'neutral';
}

export function flagLabel(flag: ResultFlag | null): string | null {
  switch (flag) {
    case 'CRITICAL_HIGH':
      return 'Critical high';
    case 'CRITICAL_LOW':
      return 'Critical low';
    case 'HIGH':
      return 'High';
    case 'LOW':
      return 'Low';
    default:
      return null;
  }
}

/** Adult ranges used only to colour vitals; the API decides what counts as a change. */
export const VITAL_LIMITS = {
  bpSystolic: [90, 160],
  bpDiastolic: [50, 100],
  pulse: [50, 120],
  temperatureC: [35.5, 38.0],
  spo2: [92, 101],
} as const;

export function vitalOut(key: keyof typeof VITAL_LIMITS, v: number | null): boolean {
  if (v == null) return false;
  const [lo, hi] = VITAL_LIMITS[key];
  return v < lo || v > hi;
}

/** BP, pulse, temperature, SpO2 and weight in one short line. */
export function vitalsLine(v: VitalsRow): string {
  return [
    v.bpSystolic != null && v.bpDiastolic != null ? `BP ${v.bpSystolic}/${v.bpDiastolic}` : null,
    v.pulse != null ? `HR ${v.pulse}` : null,
    v.temperatureC != null ? `T ${v.temperatureC.toFixed(1)}°C` : null,
    v.spo2 != null ? `SpO₂ ${v.spo2}%` : null,
    v.respiratoryRate != null ? `RR ${v.respiratoryRate}` : null,
    v.weightKg != null ? `Wt ${v.weightKg} kg` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');

/** "14:05" today, "Yesterday 14:05", else "12 Dec 14:05" (phone's clock). */
export function when(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (d.toDateString() === now.toDateString()) return time;
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `Yesterday ${time}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : ''} ${time}`;
}

/** "12 Dec 2026" */
export function day(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "5 min ago", "3 h ago", "2 d ago". */
export function ago(iso: string, now = Date.now()): string {
  const ms = now - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return '';
  const min = Math.max(0, Math.round(ms / 60000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

export function fileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/** The ward chart pattern "1-0-0-1" reads "Morn, Night", also inside a longer line; other text stays as written. */
export function timesOf(text: string): string {
  return text.replace(/\b\d(?:-\d){3}\b/g, (f) => ['Morn', 'Aft', 'Eve', 'Night'].filter((_, i) => f.split('-')[i] !== '0').join(', ') || f);
}
