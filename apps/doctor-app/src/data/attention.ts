import { router } from 'expo-router';

import type { ChangeEvent, ChangeKind, DoctorHome, PatientRow } from '@/backend/types';
import type { IconName } from '@/components/ui/Icon';
import { flagLabel, when, day } from '@/lib/clinical';
import { ESCALATION, mins } from '@/lib/work';
import { URGENCY } from '@/lib/consults';
import { trendText } from '@/lib/news';
import type { Sev } from '@/theme';

/** One "Needs you now" card: something only this doctor can act on. */
export interface AttentionItem {
  id: string;
  tone: Sev;
  label: string;
  title: string;
  detail: string;
  at: string;
  visitId: string | null;
  tab: string;
  /** An early-warning alert, on its own screen. */
  newsAlertId?: string;
  /** A result after discharge, to mark reviewed. */
  dischargeResultId?: string;
  /** A critical result to answer, on its own screen. */
  criticalAlertId?: string;
  /** A consult to answer, or an answer to one I asked for, on its own screen. */
  consultId?: string;
  /** An insurance query to answer, on its own screen. */
  insuranceQueryId?: string;
  /** A patient at home who needs a look, or missed a review. */
  followUpId?: string;
  /** Where it is dealt with, when that is not the patient record. */
  screen?: '/follow-ups';
  /** What the server calls this item when it is marked read. */
  readKey: string;
}

/** Opens the place where this item is dealt with. */
export function openAttention(it: AttentionItem) {
  if (it.criticalAlertId) router.push({ pathname: '/critical/[alertId]', params: { alertId: it.criticalAlertId } });
  else if (it.newsAlertId) router.push({ pathname: '/news/[alertId]', params: { alertId: it.newsAlertId } });
  else if (it.consultId) router.push({ pathname: '/consult/[consultId]', params: { consultId: it.consultId } });
  else if (it.insuranceQueryId) router.push({ pathname: '/insurance-query/[queryId]', params: { queryId: it.insuranceQueryId } });
  else if (it.followUpId) router.push({ pathname: '/follow-up/[followUpId]', params: { followUpId: it.followUpId } });
  else if (it.screen) router.push(it.screen);
  else if (it.visitId) router.push({ pathname: '/patient/[visitId]', params: { visitId: it.visitId, tab: it.tab } });
}

/** Critical work is first, followed by consult, insurance and follow-up attention (DA-HOME-03). */
export function attentionItems(h: DoctorHome | null): AttentionItem[] {
  if (!h) return [];
  const value = (v: string | null, unit: string | null) => `${v ?? '—'}${unit ? ` ${unit}` : ''}`;
  const consults: AttentionItem[] = (h.needsAttention.consultRequests ?? []).map((q) => ({
    id: `q:${q.id}`,
    readKey: `consult:${q.id}`,
    consultId: q.id,
    tone: q.urgency === 'EMERGENCY' || q.late ? 'r' : q.urgency === 'URGENT' ? 'a' : 'n',
    label: q.transfer ? 'TRANSFER OF CARE' : 'CONSULT REQUEST',
    title: `${q.department} · ${q.patientName}`,
    detail: [URGENCY[q.urgency].label, q.question, q.late ? `not seen, was due ${when(q.dueAt!)}` : q.status === 'REQUESTED' && q.dueAt ? `see it by ${when(q.dueAt)}` : `asked ${when(q.at)}`].filter(Boolean).join(' · '),
    at: q.at,
    visitId: q.visitId,
    tab: 'consults',
  }));
  const insurance: AttentionItem[] = (h.needsAttention.insuranceQueries ?? []).map((q) => ({
    id: `i:${q.id}`,
    readKey: `insurance:${q.id}`,
    insuranceQueryId: q.id,
    tone: q.overdue ? 'r' : 'a',
    label: 'INSURANCE QUERY',
    title: [q.bed ? `Bed ${q.bed}` : null, q.patientName].filter(Boolean).join(' · '),
    detail: [q.question, `${q.overdue ? 'overdue, was ' : ''}due ${when(q.dueAt)}`].filter(Boolean).join(' · '),
    at: q.at,
    visitId: q.visitId,
    tab: 'summary',
  }));
  const answers: AttentionItem[] = (h.needsAttention.consultAnswers ?? []).map((q) => ({
    id: `qa:${q.id}`,
    readKey: `consult-answer:${q.id}`,
    consultId: q.id,
    tone: q.declined ? 'a' : 'g',
    label: q.declined ? 'TRANSFER DECLINED' : 'CONSULT ANSWERED',
    title: `${q.department} · ${q.patientName}`,
    detail: `${q.doctorName ?? 'The consultant'} · ${when(q.at)}`,
    at: q.at,
    visitId: q.visitId,
    tab: 'consults',
  }));
  const followUps: AttentionItem[] = (h.needsAttention.flaggedFollowUps ?? []).map((f) => ({
    id: `f:${f.id}`,
    readKey: f.key ?? `follow-up:${f.id}`,
    followUpId: f.id,
    tone: f.status === 'FLAGGED' ? 'r' : 'a',
    label: f.status === 'FLAGGED' ? 'PATIENT AT HOME NEEDS YOU' : f.status === 'MISSED' ? 'REVIEW MISSED' : 'FOLLOW-UP',
    title: f.patientName,
    detail: [f.reason, `Review ${new Date(f.dueDate) < new Date() ? 'was' : 'is'} ${day(f.dueDate)}`].filter(Boolean).join(' · '),
    at: f.dueDate,
    visitId: f.visitId,
    tab: 'summary',
  }));
  const items: AttentionItem[] = [
    ...h.needsAttention.criticalResults.map((r) => ({
      id: `c:${r.id}`,
      readKey: `critical:${r.id}`,
      criticalAlertId: r.id,
      tone: 'r' as const,
      label: 'CRITICAL RESULT',
      title: `${r.test} ${value(r.value, r.unit)} · ${r.patientName}`,
      detail: [flagLabel(r.flag), r.bed ? `Bed ${r.bed}` : null, r.normalRange ? `normal ${r.normalRange}` : null, r.minutesOpen != null ? `not answered for ${mins(r.minutesOpen)}` : null, r.level ? ESCALATION[r.level] : null, when(r.at)].filter(Boolean).join(' · '),
      at: r.at,
      visitId: r.visitId,
      tab: 'labs',
    })),
    ...(h.needsAttention.newsAlerts ?? []).map((a) => ({
      id: `n:${a.id}`,
      readKey: `news:${a.id}`,
      newsAlertId: a.id,
      tone: a.urgent ? 'r' as const : 'a' as const,
      label: a.urgent ? 'URGENT NEWS2 ALERT' : 'NEWS2 ALERT',
      title: `${a.patientName} · NEWS ${trendText(a.score, a.previousScore, a.complete)}`,
      detail: [a.reason, a.rapidTeamTold ? 'Rapid response / ICU told too' : null, a.inEr ? 'Emergency' : a.ward, a.bed ? `Bed ${a.bed}` : null, when(a.at)].filter(Boolean).join(' · '),
      at: a.at,
      visitId: a.visitId,
      tab: 'vitals',
    })),
    ...h.needsAttention.resultsAfterDischarge.map((r) => ({
      id: `d:${r.id}`,
      readKey: `discharge-result:${r.id}`,
      dischargeResultId: r.id,
      screen: '/follow-ups' as const,
      tone: r.critical ? 'r' as const : 'a' as const,
      label: 'RESULT AFTER DISCHARGE',
      title: r.kind === 'radiology' ? `${r.test} report · ${r.patientName}` : `${r.test} ${value(r.value, r.unit)} · ${r.patientName}`,
      detail: `${flagLabel(r.flag) ? `${flagLabel(r.flag)} · ` : ''}${r.kind === 'radiology' ? 'Report' : 'Result'} ${when(r.at)} · discharged ${when(r.dischargedAt)}`,
      at: r.at,
      visitId: r.visitId,
      tab: r.kind === 'radiology' ? 'radiology' : 'labs',
    })),
    ...consults,
    ...insurance,
    ...answers,
    ...followUps,
  ];
  // Red first, whatever kind it is. Within a colour the order above stays.
  return [...items.filter((i) => i.tone === 'r'), ...items.filter((i) => i.tone !== 'r')];
}

/** Icon and record tab for each kind of change. */
export const CHANGE_KIND: Record<ChangeKind, { icon: IconName; tab: string }> = {
  lab: { icon: 'flask', tab: 'labs' },
  radiology: { icon: 'img', tab: 'radiology' },
  vitals: { icon: 'pulse', tab: 'vitals' },
  admission: { icon: 'bed', tab: 'summary' },
  progress_note: { icon: 'doc', tab: 'notes' },
  medicine: { icon: 'pill', tab: 'medicines' },
  nurse_note: { icon: 'doc', tab: 'notes' },
  completed_order: { icon: 'check', tab: 'summary' },
};

export const changeTone = (e: ChangeEvent): Sev => (e.severity === 'critical' ? 'r' : e.severity === 'abnormal' ? 'a' : 'n');

/** Every unseen change on my patients, newest first, with its patient. */
export function flatChanges(patients: PatientRow[], news: Map<string, ChangeEvent[]>): { p: PatientRow; e: ChangeEvent }[] {
  return patients.flatMap((p) => (news.get(p.visitId) ?? []).map((e) => ({ p, e }))).sort((a, b) => (a.e.at < b.e.at ? 1 : -1));
}
