/** DEVELOPMENT ONLY: a made-up prescription (see adapter.ts). */
import type { Backend, DrugFlags, Favourites, Prescription, RxItem } from '../types';

const wait = <T,>(v: T): Promise<T> => new Promise((r) => setTimeout(() => r(v), 120));
const NONE: DrugFlags = { highRisk: false, narcotic: false, antibiotic: false, lookAlike: [], tallMan: null };
const knowledge = { name: 'Preview list', complete: false, count: 3 };
const rx: Prescription = { visitId: 'preview', type: 'OPD', editable: true, allergies: 'Penicillin', phone: '9876543210', language: 'te', languages: [{ key: 'en', name: 'English' }, { key: 'te', name: 'Telugu' }, { key: 'hi', name: 'Hindi' }], instructionChoices: ['After food', 'Before food', 'At bedtime'], knowledge, registrationNumber: null, advice: null, signedAt: null, signedBy: null, items: [], last: null };
let favourites: Favourites = { medicines: [], sets: [] };
let n = 0;

type Calls = 'searchMedicines' | 'getPrescription' | 'checkMedicines' | 'addMedicines' | 'stopMedicine' | 'signPrescription' | 'sendPrescription' | 'getPrescriptionPage' | 'getFavourites' | 'addFavourite' | 'removeFavourite' | 'saveOrderSet' | 'removeOrderSet' | 'getAntibioticReviews' | 'reviewAntibiotic' | 'getNotFilled';
export const prescribing: Pick<Backend, Calls> = {
  searchMedicines: async (q) => wait({ knowledge, results: [
    { key: 'a', generic: 'PARACETAMOL', brand: 'Dolo 650', strength: '650 mg', route: 'Oral', storeItemId: null, stock: { state: 'IN' as const, quantity: 240 }, flags: NONE, instead: null },
    { key: 'b', generic: 'AMOXICILLIN', brand: 'Mox 500', strength: '500 mg', route: 'Oral', storeItemId: null, stock: { state: 'OUT' as const, quantity: 0 }, flags: { ...NONE, antibiotic: true }, instead: null },
    { key: 'c', generic: 'MORPHINE', brand: null, strength: '10 mg', route: null, storeItemId: null, stock: { state: 'LOW' as const, quantity: 3 }, flags: { ...NONE, highRisk: true, narcotic: true }, instead: null },
  ].filter((r) => `${r.generic} ${r.brand}`.toLowerCase().includes(q.toLowerCase())) }),
  getPrescription: async (visitId) => wait({ ...rx, visitId, items: [...rx.items] }),
  checkMedicines: async (_v, medicines) => wait({ knowledge, medicines: medicines.map((m) => ({ flags: NONE, alerts: /amox|penicill/i.test(m.genericName) ? [{ kind: 'ALLERGY', level: 'BLOCK' as const, severity: 'CONTRAINDICATED' as const, medicine: m.genericName, title: 'Allergy: Penicillin', text: 'The patient is recorded as allergic to penicillins.', instead: 'AZITHROMYCIN' }] : [] })) }),
  addMedicines: async (_v, medicines) => {
    rx.items = [...rx.items, ...medicines.map((m): RxItem => ({ id: `rx${++n}`, genericName: m.genericName.toUpperCase(), brandName: m.brandName ?? null, dosage: m.dosage, frequency: m.frequency, durationDays: m.durationDays, route: m.route ?? null, instructions: m.instructions ?? null, storeItemId: null, startedAt: new Date().toISOString(), stoppedAt: null, stopReason: null, dispensedAt: null, flags: NONE, antibioticReview: null }))];
    rx.signedAt = null;
    return wait({ ...rx });
  },
  stopMedicine: async (_v, id) => { rx.items = rx.items.filter((i) => i.id !== id); rx.signedAt = null; return wait({ ...rx }); },
  signPrescription: async (_v, input) => { Object.assign(rx, { signedAt: new Date().toISOString(), signedBy: 'Preview doctor', registrationNumber: input.registrationNumber ?? rx.registrationNumber ?? 'PREVIEW', advice: input.advice ?? null, language: input.language ?? rx.language }); return wait({ ...rx }); },
  sendPrescription: async () => { throw new Error('Nothing is sent from the preview.'); },
  getPrescriptionPage: async () => wait('<h1>Preview prescription</h1>'),
  getFavourites: async () => wait(favourites),
  addFavourite: async (m) => { favourites = { ...favourites, medicines: [...favourites.medicines, { brandName: null, route: null, instructions: null, storeItemId: null, ...m, id: `f${++n}` }] }; return wait(favourites); },
  removeFavourite: async (id) => { favourites = { ...favourites, medicines: favourites.medicines.filter((f) => f.id !== id) }; return wait(favourites); },
  saveOrderSet: async (_id, input) => { favourites = { ...favourites, sets: [...favourites.sets, { id: `s${++n}`, mine: true, ...input }] }; return wait(favourites); },
  removeOrderSet: async (id) => { favourites = { ...favourites, sets: favourites.sets.filter((x) => x.id !== id) }; return wait(favourites); },
  getAntibioticReviews: async () => wait({ asOf: new Date().toISOString(), reviews: [] }),
  reviewAntibiotic: async () => wait({ asOf: new Date().toISOString(), reviews: [] }),
  getNotFilled: async () => wait({ asOf: new Date().toISOString(), days: 14, prescriptions: 0, notFilled: 0, partly: 0, medicines: 0, filled: 0, rows: [] }),
};
