import { router } from 'expo-router';

import type { AppAlert } from '@/backend/types';

/**
 * Where tapping an alert goes: a bill or refund alert (discount, cancellation,
 * large bill, refund) opens its details; the daily summary opens the summary as
 * it was sent; a waiting critical result opens that report; any other alert opens the figure behind it.
 */
export function openAlert(a: AppAlert): void {
  if (a.type === 'DAILY_SUMMARY') {
    router.push({ pathname: '/daily-summary', params: { date: a.businessDate } });
    return;
  }
  if (a.type === 'CRITICAL_RESULT_WAITING') {
    router.push('/critical-results');
    return;
  }
  if (a.hasDetails) {
    router.push({ pathname: '/alert/[id]', params: { id: a.id, title: a.title, figure: a.opens.figure, date: a.opens.date } });
    return;
  }
  router.push({ pathname: '/figure/[key]', params: { key: a.opens.figure, date: a.opens.date } });
}
