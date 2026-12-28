import { router } from 'expo-router';

import type { InboxItem, NoticeCategory } from '@/backend/types';
import type { IconName } from '@/components/ui';

export const NOTICE_KIND: Record<NoticeCategory, { label: string; icon: IconName; detail?: string }> = {
  critical: { label: 'Results', icon: 'flask', detail: 'Results after discharge. Critical results always ring.' },
  news: { label: 'Early warning', icon: 'pulse', detail: 'NEWS2 of 5 or 6. Urgent scores always ring.' },
  consult: { label: 'Consults', icon: 'stet', detail: 'Routine requests and answers. Urgent and emergency ones always ring.' },
  er: { label: 'ER', icon: 'siren', detail: 'Updates on your ER cases. Requests that need you now always ring.' },
  chat: { label: 'Chats', icon: 'msg' },
  insurance: { label: 'Insurance', icon: 'shield', detail: 'Questions from the TPA desk' },
  follow_up: { label: 'Follow-ups', icon: 'cal', detail: 'Check-ins from patients at home, missed reviews' },
  ot: { label: 'Theatre', icon: 'ot', detail: 'Operations booked. Changes within 12 hours always ring.' },
  handover: { label: 'Handover', icon: 'user', detail: 'Your handover was accepted. A handover to you always rings.' },
  discharge: { label: 'Discharge', icon: 'bed', detail: 'Steps waiting for you' },
  medicine: { label: 'Medicines', icon: 'pill', detail: 'Antibiotic reviews' },
  tele: { label: 'Teleconsults', icon: 'video', detail: 'Patients waiting online' },
  other: { label: 'Other', icon: 'info' },
};

/** Opens what an alert in the inbox is about. False when there is nothing to open. */
export function openNotice(it: InboxItem): boolean {
  const d = it.data;
  switch (d.type) {
    case 'critical_result': router.push({ pathname: '/critical/[alertId]', params: { alertId: d.alertId } }); return true;
    case 'news_alert': router.push({ pathname: '/news/[alertId]', params: { alertId: d.alertId } }); return true;
    case 'discharge_result': router.push('/follow-ups'); return true;
    case 'consult': router.push({ pathname: '/consult/[consultId]', params: { consultId: d.consultId } }); return true;
    case 'chat': router.push({ pathname: '/chat/[conversationId]', params: { conversationId: d.conversationId } }); return true;
    case 'insurance_query': router.push({ pathname: '/insurance-query/[queryId]', params: { queryId: d.queryId } }); return true;
    case 'follow_up': router.push({ pathname: '/follow-up/[followUpId]', params: { followUpId: d.followUpId } }); return true;
    case 'er_case': router.push({ pathname: '/er-case/[caseId]', params: { caseId: d.erCaseId } }); return true;
    case 'ot_case': router.push({ pathname: '/ot-case/[bookingId]', params: { bookingId: d.bookingId } }); return true;
    case 'handover': router.push('/handover'); return true;
    case 'discharge': router.push('/discharges'); return true;
    case 'tele': router.push({ pathname: '/teleconsult/[teleId]', params: { teleId: d.teleId } }); return true;
    case 'antibiotic-review': router.push('/antibiotic-reviews'); return true;
    default:
      if (!d.visitId) return false;
      router.push({ pathname: '/patient/[visitId]', params: { visitId: d.visitId } });
      return true;
  }
}
