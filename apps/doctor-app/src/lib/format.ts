/** Indian number formatting: ₹ with lakh (L) and crore (Cr). */
export function formatInr(value: number): string {
  const sign = value < 0 ? '−' : '';
  const v = Math.abs(value);
  if (v >= 1e7) return `${sign}₹${(v / 1e7).toFixed(2)} Cr`;
  if (v >= 1e5) return `${sign}₹${(v / 1e5).toFixed(1)} L`;
  return `${sign}₹${Math.round(v).toLocaleString('en-IN')}`;
}

export function formatCount(value: number): string {
  return Math.round(value).toLocaleString('en-IN');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The wall clock in a timezone: date, weekday and time. Falls back to the phone's own clock for an unknown zone. */
function clockIn(now: Date, timeZone: string): { y: number; m: number; d: number; wd: number; h: number; min: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
    }).formatToParts(now);
    const v = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const y = v('year'), m = v('month'), d = v('day'), h = v('hour') % 24, min = v('minute');
    if ([y, m, d, h, min].every(Number.isFinite)) return { y, m, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay(), h, min };
  } catch {
    // unknown zone: the phone's clock
  }
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate(), wd: now.getDay(), h: now.getHours(), min: now.getMinutes() };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Hospital business date as YYYY-MM-DD in the given timezone (from local midnight). */
export function dateKeyIn(now: Date, timeZone: string): string {
  const c = clockIn(now, timeZone);
  return `${c.y}-${pad(c.m)}-${pad(c.d)}`;
}

/** e.g. "Thu 10 Dec" in the given timezone. */
export function dayLabelIn(now: Date, timeZone: string): string {
  const c = clockIn(now, timeZone);
  return `${DAYS[c.wd]} ${c.d} ${MONTHS[c.m - 1]}`;
}

/** e.g. "17:45" in the given timezone. */
export function timeLabelIn(now: Date, timeZone: string): string {
  const c = clockIn(now, timeZone);
  return `${pad(c.h)}:${pad(c.min)}`;
}

/** The name to greet someone by: the first name, or the title with it ("Dr. Arvind"). */
export function greetingName(fullName: string | null | undefined): string {
  const words = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  const title = /^(dr|mr|mrs|ms|miss|prof)\.?$/i.test(words[0]);
  return title && words.length > 1 ? `${words[0]} ${words[1]}` : words[0];
}

export function greetingFor(now: Date, timeZone: string): string {
  const h = clockIn(now, timeZone).h;
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export function initials(name: string): string {
  const parts = name.replace(/^Dr\.?\s+/i, '').trim().split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? '?').concat(parts.length > 1 ? parts[parts.length - 1][0] : '').toUpperCase();
}

/** Device-session timestamps, e.g. "10 Dec, 17:45" in the phone's zone. */
export function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${hh}:${mm}`;
}

/** Compact rupees for small tiles: ₹950, ₹12.4k, ₹1.2L, ₹1.1Cr (prototype `moneyS`). */
export function formatInrShort(value: number): string {
  const v = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  // One decimal, dropped when it is .0; a value that rounds up moves to the next unit (99,999 -> ₹1L).
  const short = (n: number) => String(Number(n.toFixed(1)));
  if (v >= 9.995e6) return `${sign}₹${short(v / 1e7)}Cr`;
  if (v >= 99_950) return `${sign}₹${short(v / 1e5)}L`;
  if (v >= 999.5) return `${sign}₹${short(v / 1e3)}k`;
  return `${sign}₹${Math.round(v)}`;
}
