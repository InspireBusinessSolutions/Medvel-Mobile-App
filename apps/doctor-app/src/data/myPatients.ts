import type { Backend, ChangeEvent, PatientRow } from '@/backend/types';
import type { CacheOwner } from '@/lib/cachePolicy';

import { seenTimes } from './seen';

export interface MyPatients {
  patients: PatientRow[];
  /** Events on these patients since the oldest "last looked" time (the API caps it at 3 days). */
  events: ChangeEvent[];
}

/** Cache key shared by Home and My in-patients, so both open instantly from one load. */
export const MY_PATIENTS_KEY = 'my-patients';

/**
 * DA-HOME-04 / DA-PT-01: my admitted patients and what changed on them.
 * On the first use nothing is new; later, a new admission shows until opened.
 */
export async function loadMyPatients(backend: Backend, owner: CacheOwner | null): Promise<MyPatients> {
  const patients = await backend.listMyInpatients();
  if (!owner || patients.length === 0) return { patients, events: [] };
  let serverSeen: Record<string, string> | undefined;
  try {
    serverSeen = await backend.getPatientSeenTimes();
  } catch {
    serverSeen = undefined;
  }
  const seen = await seenTimes(owner, patients, new Date(), serverSeen);
  const oldest = patients.reduce((min, p) => (seen[p.visitId] && seen[p.visitId] < min ? seen[p.visitId] : min), new Date().toISOString());
  const changes = await backend.getChanges(oldest);
  return { patients, events: changes.events };
}

/** Events newer than when I last looked at each patient, newest first. */
export function unseenEvents(events: ChangeEvent[], seen: Record<string, string>): Map<string, ChangeEvent[]> {
  const byVisit = new Map<string, ChangeEvent[]>();
  for (const e of events) {
    const last = seen[e.visitId];
    if (last && e.at <= last) continue;
    const list = byVisit.get(e.visitId) ?? [];
    list.push(e);
    byVisit.set(e.visitId, list);
  }
  for (const list of byVisit.values()) list.sort((a, b) => (a.at < b.at ? 1 : -1));
  return byVisit;
}
