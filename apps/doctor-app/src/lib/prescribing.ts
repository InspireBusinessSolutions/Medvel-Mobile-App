import type { DrugFlags, RxInput, SafetyAlert } from '@/backend/types';

import { timesOf } from './clinical';

export const DAY_TIMES = ['Morning', 'Afternoon', 'Evening', 'Night'];
export const ONCE: Record<string, string> = { SOS: 'Only if needed', STAT: 'Once, now', WEEKLY: 'Once a week' };
export const ROUTES = ['Oral', 'IV', 'IM', 'SC', 'Inhaled', 'Skin', 'Eye', 'Ear'];

export const frequencyText = (f: string) => ONCE[f] ?? timesOf(f);
export const lineText = (m: { frequency: string; durationDays: number; route?: string | null; instructions?: string | null }) =>
  [m.route, frequencyText(m.frequency), m.frequency === 'STAT' ? null : `${m.durationDays} day${m.durationDays === 1 ? '' : 's'}`, m.instructions].filter(Boolean).join(' · ');

/** What an earlier line (favourite, last prescription) becomes when it is prescribed again. */
export const asInput = (m: { genericName: string; brandName?: string | null; dosage: string; frequency: string; durationDays: number; route?: string | null; instructions?: string | null; storeItemId?: string | null }): RxInput => ({
  genericName: m.genericName, brandName: m.brandName ?? undefined, dosage: m.dosage, frequency: m.frequency, durationDays: m.durationDays, route: m.route ?? undefined, instructions: m.instructions ?? undefined, storeItemId: m.storeItemId ?? undefined,
});

/** The older web screens wrote times as free text; those must be chosen again. */
export const knownFrequency = (f: string, inPatient: boolean) => /^\d(-\d){3}$/.test(f) || (!inPatient && f in ONCE);

export const flagTags = (f: DrugFlags): { text: string; tone: 'r' | 'a' | 'v' }[] => [
  ...(f.narcotic ? [{ text: 'Narcotic', tone: 'v' as const }] : []),
  ...(f.highRisk ? [{ text: 'High risk', tone: 'r' as const }] : []),
  ...(f.lookAlike.length ? [{ text: `Looks like ${f.lookAlike.join(', ')}`, tone: 'a' as const }] : []),
];
export const worst = (alerts: SafetyAlert[]) => (alerts.some((a) => a.level === 'BLOCK') ? 'BLOCK' : alerts.some((a) => a.level === 'REASON') ? 'REASON' : alerts.length ? 'WARN' : null);
