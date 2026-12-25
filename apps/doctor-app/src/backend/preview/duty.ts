/** DEVELOPMENT ONLY: made-up on-call list, handover, inbox and payout (see adapter.ts). */
import type { AlertPreferences, Backend, Handover, InboxItem } from '../types';

const wait = <T,>(v: T): Promise<T> => new Promise((r) => setTimeout(() => r(v), 120));
const ago = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
let handovers: Handover[] = [
  { id: 'h1', status: 'SENT', mine: false, canAccept: true, from: 'Dr Kiran Rao', to: 'Preview doctor', acceptedBy: null, escalatedTo: null, note: 'Quiet evening.', sentAt: ago(6), acceptedAt: null, escalatesAt: ago(-24), checklist: false, events: [{ kind: 'SENT', by: 'Dr Kiran Rao', note: null, at: ago(6) }],
    patients: [{ visitId: 'p1', name: 'Ramesh Kumar', mrn: 'MV-204518', ward: 'Ward 3', bed: 'W3-12', left: false, severity: 'UNSTABLE', summary: '62 y male; pneumonia; day 3; NEWS 5', contingency: 'If SpO2 is below 90 on 4 L: chest X-ray and call ICU', tasks: [{ id: 't1', text: 'Check results: Creatinine', dueAt: null, doneAt: null, doneBy: null }] }] },
];
const inbox: InboxItem[] = [
  { id: 'i1', category: 'handover', urgent: true, body: 'Handover of 1 patient from Dr Kiran Rao. Please read it and accept within 30 minutes.', patient: null, data: { type: 'handover', handoverId: 'h1' }, push: 'SENT', at: ago(6), readAt: null },
  { id: 'i2', category: 'ot', urgent: false, body: 'Your operation on 24 Dec, 9:00 am in OT 1 was booked.', patient: null, data: { type: 'ot_case', bookingId: 'o1' }, push: 'HELD', at: ago(300), readAt: null },
];
let prefs: AlertPreferences = { categories: ['critical', 'news', 'consult', 'er', 'chat', 'insurance', 'follow_up', 'ot', 'handover', 'discharge', 'medicine', 'tele'], muted: [], quietStart: null, quietEnd: null };
const list = () => wait({ asOf: new Date().toISOString(), handovers: [...handovers] });
const change = (id: string, p: Partial<Handover>) => { handovers = handovers.map((h) => (h.id === id ? { ...h, ...p } : h)); return list(); };

type Calls = 'getPayout' | 'getOnCall' | 'getHandoverDraft' | 'listHandovers' | 'sendHandover' | 'acceptHandover' | 'cancelHandover' | 'setHandoverTask' | 'getInbox' | 'readInbox' | 'getAlertPreferences' | 'setAlertPreferences';
export const duty: Pick<Backend, Calls> = {
  getPayout: async (month) => wait({ month, tdsPercent: 10, onPaidOnly: true, feesPaise: 1_000_00, tdsPaise: 100_00, netPaise: 900_00, paidPaise: 0, duePaise: 900_00, noRule: 0, byCategory: [{ category: 'OPD_CONSULTATION', lines: 1, netPaise: 2_000_00, feePaise: 1_000_00 }], rows: [{ lineId: 'l1', billNumber: 'INV-1', date: `${month}-01`, patient: 'Ramesh Kumar', mrn: 'MV-204518', description: 'Consultation', category: 'OPD_CONSULTATION', netPaise: 2_000_00, refundedPaise: 0, rule: '50% of the bill line', feePaise: 1_000_00 }], payments: [] }),
  getOnCall: async () => wait({ asOf: new Date().toISOString(), doctors: [{ id: 'd1', name: 'Dr Kiran Rao', mobile: '9800000001', department: 'Emergency', status: 'AVAILABLE' }, { id: 'd2', name: 'Dr Meera Shah', mobile: null, department: 'General Medicine', status: 'IN_OT' }] }),
  getHandoverDraft: async () => wait({ acceptWithinMinutes: 30, receivers: [{ id: 'd1', name: 'Dr Kiran Rao', department: 'Emergency', onRoster: true, status: 'AVAILABLE' }], patients: [{ visitId: 'p1', name: 'Ramesh Kumar', mrn: 'MV-204518', ward: 'Ward 3', bed: 'W3-12', newsScore: 5, severity: 'UNSTABLE', summary: '62 y male; pneumonia; day 3; NEWS 5', contingency: '', tasks: [{ text: 'Check results: Creatinine', dueAt: null }] }] }),
  listHandovers: list,
  sendHandover: async () => { throw new Error('Nothing is sent from the preview.'); },
  acceptHandover: (id) => change(id, { status: 'ACCEPTED', canAccept: false, checklist: true, acceptedBy: 'Preview doctor', acceptedAt: new Date().toISOString(), escalatesAt: null }),
  cancelHandover: (id) => change(id, { status: 'CANCELLED' }),
  setHandoverTask: async (taskId, done) => { handovers = handovers.map((h) => ({ ...h, patients: h.patients.map((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, doneAt: done ? new Date().toISOString() : null, doneBy: done ? 'Preview doctor' : null } : t)) })) })); return list(); },
  getInbox: async (q) => { const items = inbox.filter((i) => !q.category || i.category === q.category); const unread: Record<string, number> = {}; for (const i of inbox) if (!i.readAt) unread[i.category] = (unread[i.category] ?? 0) + 1; return wait({ items: items.map((i) => ({ ...i })), unread, nextBefore: null }); },
  readInbox: async (w) => { for (const i of inbox) if (w.all || w.ids?.includes(i.id) || w.category === i.category) i.readAt ??= new Date().toISOString(); },
  getAlertPreferences: async () => wait(prefs),
  setAlertPreferences: async (p) => { prefs = { ...prefs, ...p }; return wait(prefs); },
};
