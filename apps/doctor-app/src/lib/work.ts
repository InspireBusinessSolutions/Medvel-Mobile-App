import type { ErTriage } from '@/backend/types';
import type { Sev } from '@/theme';

/** "9:05 am" in the phone's clock (the hospital's, for doctors on site). */
export const clockOf = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s/g, ' ').toLowerCase();

/** "16 min", "1 h 5 min" */
export const mins = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);

/** How far an unanswered critical result has gone, by level. */
export const ESCALATION = ['Sent', 'Second alert sent', 'Seniors told', 'Duty doctor told'];

export const TRIAGE: Record<ErTriage, { label: string; tone: Sev }> = {
  RESUSCITATION: { label: 'Red · resuscitation', tone: 'r' },
  EMERGENT: { label: 'Red · emergent', tone: 'r' },
  URGENT: { label: 'Orange · urgent', tone: 'a' },
  LESS_URGENT: { label: 'Yellow · less urgent', tone: 'b' },
  NON_URGENT: { label: 'Green · non-urgent', tone: 'g' },
};

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** YYYY-MM-DD → "Fri 18 Dec" */
export function dayName(key: string): string {
  const d = new Date(`${key}T00:00:00Z`);
  return `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
}
export const weekdayShort = (key: string) => WD[new Date(`${key}T00:00:00Z`).getUTCDay()];
export const dayOfMonth = (key: string) => new Date(`${key}T00:00:00Z`).getUTCDate();
/** YYYY-MM-DD plus n days. */
export function addDaysKey(key: string, n: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** The hospital-time YYYY-MM-DD of an instant. */
export function dateKeyOf(iso: string | Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
  return parts;
}

/** Paid by an insurer, TPA or company (anything but self pay / cash). */
export const isInsured = (payer: string | null | undefined) => Boolean(payer) && !/^(self pay|cash)$/i.test(payer!.trim());

/**
 * Home. Expo Router's typed-route generator names the group's index "/" or
 * "/(tabs)/index" depending on version; both open the same screen.
 */
export const HOME = '/' as import('expo-router').Href;
