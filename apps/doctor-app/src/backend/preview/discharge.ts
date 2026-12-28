/** DEVELOPMENT ONLY: a made-up planned discharge (see adapter.ts). */
import type { Backend, Delegates, DischargePlan, DischargeSummary } from '../types';

const wait = <T,>(v: T): Promise<T> => new Promise((r) => setTimeout(() => r(v), 120));
const ago = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
let planned = true;
const summary: DischargeSummary = { visitId: 'p1', patient: 'Ramesh Kumar', mrn: 'MV-204518', ward: 'Ward 3', bed: 'W3-12', treatingDoctor: 'Preview doctor', discharged: false, canSign: 'SELF', saved: true, version: 1, aiDrafted: false, sections: { diagnosis: 'Community-acquired pneumonia', course: 'Came with: fever and cough for 4 days', treatment: 'IV antibiotics', condition: 'No fever for 24 hours', medicines: '1. AMOXICILLIN 500 mg, 1 morning, 1 afternoon, 1 night, 5 days', advice: '', review: '' }, updatedAt: ago(50), updatedBy: 'Preview doctor', signedAt: null, documentId: null, pendingTests: ['Blood culture'], signatures: [] };
const plan = (): DischargePlan => ({
  visitId: 'p1', name: 'Ramesh Kumar', mrn: 'MV-204518', ward: 'Ward 3', bed: 'W3-12', doctorId: 'u-preview', doctor: 'Preview doctor', payer: 'Star Health', insured: true, plannedAt: ago(90), left: false, approved: false, current: summary.signedAt ? 'TPA_SENT' : 'SIGN', flags: ['1 test still pending', 'No review date'],
  steps: [
    { key: 'DRAFT', state: 'done', reason: null, detail: null, since: null, doneAt: ago(50), minutes: null },
    { key: 'SIGN', state: summary.signedAt ? 'done' : 'waiting', reason: null, detail: null, since: ago(50), doneAt: summary.signedAt, minutes: summary.signedAt ? null : 50 },
    { key: 'TPA_SENT', state: 'waiting', reason: null, detail: 'Star Health', since: null, doneAt: null, minutes: null },
    { key: 'TPA_APPROVAL', state: 'waiting', reason: null, detail: null, since: null, doneAt: null, minutes: null },
    { key: 'PHARMACY', state: 'blocked', reason: 'Ward stock not counted (Sister Mary)', detail: '1 return not accepted by the pharmacy', since: ago(40), doneAt: null, minutes: 40 },
    { key: 'BILL', state: 'waiting', reason: null, detail: 'No bill made yet', since: ago(90), doneAt: null, minutes: 90 },
    { key: 'LEFT', state: 'waiting', reason: null, detail: null, since: null, doneAt: null, minutes: null },
  ],
});
let delegates: Delegates = { mine: [], iSignFor: [], doctors: [{ id: 'd1', name: 'Dr Kiran Rao', department: 'Emergency' }] };

type Calls = 'listDischargePlans' | 'getDischargePlan' | 'planDischarge' | 'cancelDischargePlan' | 'getDischargeSummary' | 'saveDischargeSummary' | 'signDischargeSummary' | 'getDelegates' | 'addDelegate' | 'removeDelegate';
export const discharge: Pick<Backend, Calls> = {
  listDischargePlans: async () => wait({ asOf: new Date().toISOString(), patients: planned ? [plan()] : [] }),
  getDischargePlan: async (id) => wait(planned && id === 'p1' ? plan() : null),
  planDischarge: async () => { planned = true; },
  cancelDischargePlan: async () => { planned = false; },
  getDischargeSummary: async () => wait({ ...summary }),
  saveDischargeSummary: async (_v, version, sections, aiDrafted) => { Object.assign(summary, { version: version + 1, sections, aiDrafted: !!aiDrafted, signedAt: null }); return wait({ ...summary }); },
  signDischargeSummary: async () => { const at = new Date().toISOString(); Object.assign(summary, { signedAt: at, signatures: [{ version: summary.version, by: 'Preview doctor', forDoctor: null, at }, ...summary.signatures] }); return wait({ ...summary }); },
  getDelegates: async () => wait(delegates),
  addDelegate: async (id) => { delegates = { ...delegates, mine: [{ id: 'x1', doctorId: id, name: 'Dr Kiran Rao', since: new Date().toISOString() }] }; return wait(delegates); },
  removeDelegate: async () => { delegates = { ...delegates, mine: [] }; return wait(delegates); },
};
