import type { NotificationResponse } from 'expo-notifications';

/** The business day of a tapped daily-summary push, or null for any other alert. */
export function dailySummaryDate(r: NotificationResponse | null | undefined): string | null {
  const data = r?.notification?.request?.content?.data as Record<string, unknown> | undefined;
  if (!data || data.type !== 'DAILY_SUMMARY') return null;
  const date = typeof data.businessDate === 'string' ? data.businessDate.slice(0, 10) : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
}
