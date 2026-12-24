/** DEVELOPMENT ONLY: made-up teleconsultations (see adapter.ts). */
import type { Backend, Teleconsult, TeleRow } from '../types';

const wait = <T,>(v: T): Promise<T> => new Promise((r) => setTimeout(() => r(v), 120));
const inMin = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
const row = (id: string, over: Partial<TeleRow>): Teleconsult => ({ id, at: inMin(20), kind: 'VIDEO', patient: 'Lakshmi Devi', mrn: 'MV-1', age: 62, gender: 'FEMALE', phone: '+919800000000', state: 'ready', here: true, joinedAt: inMin(-6), startedAt: null, endedAt: null, triage: { level: 'URGENT', reasons: ['Severe', 'Getting worse quickly'], problem: 'Pain in the left leg since yesterday', since: 'DAYS' }, fee: 500, payment: 'PAID', visitId: null, prescription: null, ...over, messages: [] });
const all: Teleconsult[] = [row('t1', {}), row('t2', { at: inMin(-10), patient: 'Imran Khan', age: 35, gender: 'MALE', kind: 'CHAT', triage: { level: 'ROUTINE', reasons: [], problem: 'Skin rash', since: 'WEEKS' }, payment: 'WAITING', here: false, state: 'booked' })];
const find = (id: string) => { const t = all.find((x) => x.id === id); if (!t) throw new Error('Not found.'); return t; };
const copy = (t: Teleconsult) => wait({ ...t, messages: [...t.messages] });

type Calls = 'listTeleconsults' | 'getTeleconsult' | 'startTeleconsult' | 'getTeleVideoLink' | 'sendTeleMessage' | 'endTeleconsult' | 'teleNoShow';
export const tele: Pick<Backend, Calls> = {
  listTeleconsults: async () => wait({ asOf: new Date().toISOString(), consults: all.map((t) => ({ ...t })) }),
  getTeleconsult: async (id) => copy(find(id)),
  startTeleconsult: async (id) => copy(Object.assign(find(id), { state: 'with_doctor', startedAt: new Date().toISOString(), visitId: 'p1' })),
  getTeleVideoLink: async () => { throw new Error('No video in preview mode.'); },
  sendTeleMessage: async (id, text) => { const t = find(id); t.messages.push({ id: `m${t.messages.length}`, from: 'DOCTOR', text, documentId: null, at: new Date().toISOString() }); return copy(t); },
  endTeleconsult: async (id) => ({ ...(await copy(Object.assign(find(id), { state: 'ended', endedAt: new Date().toISOString() }))), prescriptionSent: 'none' }),
  teleNoShow: async (id) => { Object.assign(find(id), { state: 'no_show' }); },
};
