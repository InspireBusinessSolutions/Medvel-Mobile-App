/** DEVELOPMENT ONLY: a few made-up answers; AI is off in preview mode (see adapter.ts). */
import type { Backend, DiagnosisCode, QuestionReply } from '../types';

const wait = <T,>(v: T): Promise<T> => new Promise((r) => setTimeout(() => r(v), 120));
const no = async (): Promise<never> => { throw new Error('Not in preview mode.'); };
let codes: DiagnosisCode[] = [{ id: 'c1', system: 'ICD-11', code: '1D21', display: 'Dengue with warning signs', primary: true }];
const reply = (title: string): QuestionReply => ({ understood: true, usedAi: false, note: null, answers: [{ key: 'preview', title, empty: 'Nothing.', choose: null, items: [{ title: 'Sunita Sharma · Bed 12', detail: 'Platelets 91,000', at: new Date().toISOString(), tone: 'amber', visitId: 'p4', link: { to: 'patient', visitId: 'p4', tab: 'results' } }] }] });

type Calls = 'getAi' | 'getReadyQuestions' | 'askQuestion' | 'getOverview' | 'draftBrief' | 'draftCaseSheet' | 'draftDischargeSummary' | 'draftVoiceNote' | 'giveRecordingConsent' | 'draftFromConversation' | 'getDocumentReading' | 'readDocument' | 'confirmDocumentReading' | 'rejectDocumentReading' | 'searchDiagnosisCodes' | 'getDiagnosisCodes' | 'addDiagnosisCode' | 'removeDiagnosisCode';
export const ai: Pick<Backend, Calls> = {
  getAi: async () => wait({ freeQuestions: false, voiceNotes: false, drafts: false, documentReading: false, scribe: false, limitReached: false }),
  getReadyQuestions: async () => wait({ ready: [{ key: 'pending_cultures', text: 'Pending cultures' }, { key: 'news5', text: 'NEWS2 of 5 or more' }, { key: 'discharges_today', text: 'Discharges today' }], examples: ['creat trend bed 12', 'who is on heparin'] }),
  askQuestion: async (q) => wait(q.key || /bed|on/.test(q.question) ? reply(q.question) : { understood: false, usedAi: false, note: null, answers: [] }),
  getOverview: async (visitId) => wait({ visitId, name: 'Sunita Sharma', mrn: 'MV-4', dob: null, gender: 'FEMALE', allergies: 'Penicillin', longTermConditions: null, now: { type: 'IPD', startedAt: new Date().toISOString(), complaint: 'Fever', diagnosis: 'Dengue fever', plan: 'Fluids' }, visits: [], operations: [], medicinesNow: [], medicinesBefore: [], results: [{ name: 'Platelets', value: '91000', unit: '/uL', flag: 'LOW', at: new Date().toISOString(), before: '58000' }], scans: [], outside: [] }),
  draftBrief: no, draftCaseSheet: no, draftDischargeSummary: no, draftVoiceNote: no, giveRecordingConsent: no, draftFromConversation: no, readDocument: no, confirmDocumentReading: no, rejectDocumentReading: no,
  getDocumentReading: async () => wait(null),
  searchDiagnosisCodes: async (_s, q) => wait({ results: [{ code: '1D20', display: 'Dengue without warning signs', from: 'common' as const }].filter((c) => c.display.toLowerCase().includes(q.toLowerCase())), serviceDown: false }),
  getDiagnosisCodes: async () => wait([...codes]),
  addDiagnosisCode: async (_v, c) => { codes = [...codes.filter((x) => x.code !== c.code).map((x) => (c.primary ? { ...x, primary: false } : x)), { ...c, id: c.code }]; return wait([...codes]); },
  removeDiagnosisCode: async (_v, id) => { codes = codes.filter((c) => c.id !== id); return wait([...codes]); },
};
