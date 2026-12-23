import { router } from 'expo-router';

import type { ChangeEvent, ChangeKind, DoctorHome, PatientRow } from '@/backend/types';
import type { IconName } from '@/components/ui/Icon';
import { flagLabel, when } from '@/lib/clinical';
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
  /** A critical result alert to open (acknowledge / pass on); otherwise the record opens. */
  alertId?: string;
}

/** Where tapping a "needs you" item goes: the critical result screen, else the patient's record. */
export function openAttention(it: AttentionItem): (() => void) | undefined {
  if (it.alertId) return () => router.push({ pathname: '/critical/[alertId]', params: { alertId: it.alertId! } });
  if (it.visitId) return () => router.push({ pathname: '/patient/[visitId]', params: { visitId: it.visitId!, tab: it.tab } });
  return undefined;
}

const ESCALATED = ['', 'second alert sent', 'escalated to head of department', 'escalated to duty doctor'];

/** Critical results first, then results that arrived after discharge (DA-HOME-03). */
export function attentionItems(h: DoctorHome | null): AttentionItem[] {
  if (!h) return [];
  const value = (v: string | null, unit: string | null) => `${v ?? '—'}${unit ? ` ${unit}` : ''}`;
  return [
    ...h.needsAttention.criticalResults.map((r) => ({
      id: `c:${r.id}`,
      tone: 'r' as const,
      label: 'CRITICAL RESULT',
      title: `${r.test} ${value(r.value, r.unit)} · ${r.patientName}`,
      detail: [
        flagLabel(r.flag),
        r.bed ? `Bed ${r.bed}` : null,
        r.minutesOpen != null ? `not acknowledged for ${r.minutesOpen} min` : r.normalRange ? `normal ${r.normalRange}` : null,
        r.level ? ESCALATED[r.level] : null,
        r.assignedToMe === false ? 'with another doctor' : null,
        when(r.at),
      ]
        .filter(Boolean)
        .join(' · '),
      at: r.at,
      visitId: r.visitId,
      tab: 'labs',
      alertId: r.alertId,
    })),
    ...h.needsAttention.resultsAfterDischarge.map((r) => ({
      id: `d:${r.id}`,
      tone: 'a' as const,
      label: 'RESULT AFTER DISCHARGE',
      title: `${r.test} ${value(r.value, r.unit)} · ${r.patientName}`,
      detail: `${flagLabel(r.flag) ? `${flagLabel(r.flag)} · ` : ''}Result ${when(r.at)} · discharged ${when(r.dischargedAt)}`,
      at: r.at,
      visitId: r.visitId,
      tab: 'labs',
    })),
  ];
}

/** Icon and record tab for each kind of change. */
export const CHANGE_KIND: Record<ChangeKind, { icon: IconName; tab: string }> = {
  lab: { icon: 'flask', tab: 'labs' },
  radiology: { icon: 'img', tab: 'radiology' },
  vitals: { icon: 'pulse', tab: 'vitals' },
  admission: { icon: 'bed', tab: 'summary' },
  progress_note: { icon: 'doc', tab: 'notes' },
  medicine: { icon: 'pill', tab: 'medicines' },
};

export const changeTone = (e: ChangeEvent): Sev => (e.severity === 'critical' ? 'r' : e.severity === 'abnormal' ? 'a' : 'n');

/** Every unseen change on my patients, newest first, with its patient. */
export function flatChanges(patients: PatientRow[], news: Map<string, ChangeEvent[]>): { p: PatientRow; e: ChangeEvent }[] {
  return patients.flatMap((p) => (news.get(p.visitId) ?? []).map((e) => ({ p, e }))).sort((a, b) => (a.e.at < b.e.at ? 1 : -1));
}
