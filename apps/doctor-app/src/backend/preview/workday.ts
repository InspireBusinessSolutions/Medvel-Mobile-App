/** DEVELOPMENT ONLY: made-up follow-ups, ER cases and operations (see adapter.ts). */
import type { Backend, ErCase, ErCaseDetail, FollowUpDetail, FollowUpItem, OtBookingDetail, OtItem, PatientRow, ReviewSlots, VisitFollowUp } from '../types';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const ME = 'u-preview';
const NAME = 'Dr. Priya Nair';
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const now = () => new Date().toISOString();
const wait = <T,>(v: T): Promise<T> => new Promise((r) => setTimeout(() => r(v), 120));
const keyOf = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const at = (h: number, m = 0, dayOffset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const find = <T extends { id: string }>(rows: T[], id: string): T => {
  const row = rows.find((r) => r.id === id);
  if (!row) throw new Error('Not found.');
  return row;
};

// ---------------------------------------------------------------- ER

function er(c: Pick<ErCase, 'id' | 'caseNumber' | 'name' | 'mrn' | 'age' | 'gender' | 'complaint' | 'triage' | 'bay' | 'status' | 'phase' | 'why'> & { inMinutes: number; closedMinutesAgo?: number } & Partial<ErCaseDetail>): ErCaseDetail {
  const { inMinutes, closedMinutesAgo, ...rest } = c;
  const closedAt = closedMinutesAgo == null ? null : ago(closedMinutesAgo * MIN);
  return {
    open: !closedAt, arrivedAt: ago(((closedMinutesAgo ?? 0) + inMinutes) * MIN), closedAt, minutesInEr: inMinutes, waitingMinutes: c.phase === 'waiting' ? inMinutes : null, visitId: null,
    doctorId: c.why === 'mine' ? ME : c.why === 'unassigned' ? null : 'dk', doctorName: c.why === 'mine' ? NAME : c.why === 'unassigned' ? null : 'Dr. Kiran Shetty',
    consultId: null, consultWaiting: false, openConsults: 0, admission: null, triagedAt: ago(inMinutes * MIN), vitals: [], doctorNotes: [], nurseNotes: [], consults: [], outcome: null, ...rest,
  };
}
const vitals = (id: string, minutes: number, bp: [number, number], pulse: number, spo2: number, temperatureC: number, respiratoryRate: number) => ({ id, recordedAt: ago(minutes * MIN), bpSystolic: bp[0], bpDiastolic: bp[1], pulse, spo2, temperatureC, respiratoryRate, oxygenSupplemental: spo2 < 94, consciousness: 'ALERT' });
export const ER: ErCaseDetail[] = [
  er({ id: 'e1', caseNumber: 'ER-26-1041', name: 'Shankar Goud', mrn: 'MV-204700', age: 52, gender: 'MALE', complaint: 'Vomiting, breathless, glucose “HI” on the meter', triage: 'EMERGENT', bay: '3', status: 'WAITING', phase: 'waiting', why: 'mine', inMinutes: 16, newsScore: 6, newsComplete: true, newsPreviousScore: null, vitalsRecordedAt: ago(14 * MIN),
    vitals: [vitals('v1', 14, [98, 60], 118, 93, 37.4, 26)], nurseNotes: [{ id: 'n1', number: 'N-1', text: 'Two IV lines in. Blood sent for ketones and gas.', by: 'Sr. Anitha Mathew', at: ago(9 * MIN), important: true }] }),
  er({ id: 'e3', caseNumber: 'ER-26-1038', name: 'Lalitha Bai', mrn: 'MV-204688', age: 68, gender: 'FEMALE', complaint: 'Fever and confusion, likely urine infection', triage: 'URGENT', bay: '6', status: 'IN_TREATMENT', phase: 'for_admission', why: 'admission', inMinutes: 75, newsScore: 5, newsComplete: true, newsPreviousScore: 7, vitalsRecordedAt: ago(20 * MIN),
    admission: { at: ago(12 * MIN), doctorId: ME, doctorName: NAME, ward: 'Ward 3', remarks: 'Needs IV antibiotics', askedOfMe: true }, vitals: [vitals('v3', 20, [112, 70], 104, 95, 38.4, 22), vitals('v2', 70, [96, 58], 122, 92, 39.1, 26)],
    doctorNotes: [{ id: 'd1', code: 'EDV-1', type: 'Emergency', text: 'Urosepsis likely. Cultures sent, ceftriaxone given, 1 L saline running.', by: 'Dr. Kiran Shetty', at: ago(40 * MIN) }] }),
  er({ id: 'e5', caseNumber: 'ER-26-1040', name: 'Joseph Mathew', mrn: 'MV-204695', age: 47, gender: 'MALE', complaint: 'Fall from a ladder, wrist pain', triage: 'LESS_URGENT', bay: '8', status: 'IN_TREATMENT', phase: 'under_treatment', why: 'department', inMinutes: 48 }),
  er({ id: 'e2', caseNumber: 'ER-26-1030', name: 'Venkat Rao', mrn: 'MV-204611', age: 55, gender: 'MALE', complaint: 'Epigastric pain and vomiting: pancreatitis', triage: 'URGENT', bay: null, status: 'ADMITTED', phase: 'admitted', why: 'mine', inMinutes: 240, closedMinutesAgo: 35, visitId: 'p5' }),
  er({ id: 'e4', caseNumber: 'ER-26-1033', name: 'Naresh Kumar', mrn: 'MV-204650', age: 34, gender: 'MALE', complaint: 'Chest discomfort: gastritis, ECG and troponin normal', triage: 'NON_URGENT', bay: null, status: 'DISCHARGED', phase: 'discharged', why: 'department', inMinutes: 60, closedMinutesAgo: 120, outcome: 'Discharged: antacid for 5 days' }),
];
const changeEr = (id: string, next: Partial<ErCaseDetail>) => {
  const i = ER.findIndex((c) => c.id === id);
  if (i >= 0) ER[i] = { ...ER[i], ...next };
};

// ---------------------------------------------------------------- operations

const LABEL: Record<OtItem, string> = { CONSENT: 'Consent signed', PRE_OP_TESTS: 'Pre-op tests done', BLOOD: 'Blood arranged', ANAESTHESIA: 'Anaesthesia check done' };
type Case = Pick<OtBookingDetail, 'procedure' | 'theatre' | 'surgeon' | 'anesthetist' | 'myRole'> & { id: string; when: string; mins: number; done: OtItem[] } & Partial<OtBookingDetail>;
function operation(p: PatientRow, { id, when, mins, done, ...c }: Case): OtBookingDetail {
  const checks = (Object.keys(LABEL) as OtItem[]).map((key) => ({ key, label: LABEL[key], state: done.includes(key) ? ('DONE' as const) : ('MISSING' as const), done: done.includes(key), ticked: false, source: done.includes(key) ? 'In the hospital’s records' : null, at: null, note: null }));
  const stage = c.stage ?? 'booked';
  return {
    id, bookingNumber: `OT-${id}`, at: when, endsAt: new Date(Date.parse(when) + mins * MIN).toISOString(), durationMinutes: mins, date: keyOf(when), today: keyOf(when) === keyOf(now()), location: null, ward: p.ward, bed: p.bed, mine: c.myRole === 'surgeon', name: p.name, mrn: p.mrn, age: p.age, gender: p.gender, visitId: p.visitId, diagnosis: p.diagnosis,
    emergency: false, requestType: 'ELECTIVE', anesthesiaType: 'General', bloodGroup: 'B_POSITIVE', infective: false, standby: false, equipmentRequired: null, remarks: null, stage, checks, missing: stage === 'booked' ? checks.filter((x) => !x.done).map((x) => x.label) : [], sentAt: null, sentBy: null, inTheatreAt: null,
    sendBy: new Date(Date.parse(when) - 30 * MIN).toISOString(), lateToSend: false, hasNotes: !!c.operationNotes, operationNotes: null,
    team: [...(c.surgeon ? [{ role: 'Surgeon', name: c.surgeon }] : []), ...(c.anesthetist ? [{ role: 'Anaesthetist', name: c.anesthetist }] : [])], ...c,
  };
}
let OPERATIONS: OtBookingDetail[] = [];
export function setUpOperations(byId: (id: string) => PatientRow): OtBookingDetail[] {
  OPERATIONS = [
    operation(byId('p7'), { id: 't0', when: at(10, 0, -2), mins: 90, procedure: 'Laparoscopic cholecystectomy', theatre: 'OT 1', surgeon: 'Dr. Rohan Desai', anesthetist: 'Dr. Sameer Khan', myRole: 'treating', done: ['CONSENT', 'PRE_OP_TESTS', 'BLOOD', 'ANAESTHESIA'], stage: 'done',
      operationNotes: { operationNumber: 'OIP-26-0311', from: at(10, 5, -2), to: at(11, 20, -2), postOperativeDiagnosis: 'Gallstones with chronic inflammation', sections: [{ title: 'Operation notes', text: 'Four ports. Cystic duct and artery clipped and divided. Gallbladder removed in a bag. No leak.' }, { title: 'Plan after the operation', text: 'Sips from 6 hours. Drain out tomorrow if below 30 mL.' }], bloodLost: '50 mL', anesthesiaType: 'General', mopCount: 'Correct', planChanged: null, writtenBy: 'Dr. Rohan Desai', updatedAt: at(12, 0, -2), approvedAt: at(12, 30, -2), approvedBy: 'Dr. Rohan Desai', files: [] } }),
    operation(byId('p2'), { id: 't1', when: at(13), mins: 45, procedure: 'Dialysis catheter (right neck vein)', theatre: 'OT 2', surgeon: NAME, anesthetist: 'Dr. Sameer Khan', myRole: 'surgeon', done: ['PRE_OP_TESTS', 'CONSENT'] }),
    operation(byId('p8'), { id: 't2', when: at(14, 30), mins: 30, procedure: 'Pleural tap (ultrasound guided)', theatre: 'Procedure room 2', surgeon: 'Dr. Sana Qureshi', anesthetist: null, myRole: 'treating', done: ['CONSENT', 'PRE_OP_TESTS', 'BLOOD', 'ANAESTHESIA'] }),
    operation(byId('p7'), { id: 't3', when: at(9, 0, 3), mins: 60, procedure: 'Coronary angiography', theatre: 'Cath lab', surgeon: 'Dr. Arjun Mehta', anesthetist: null, myRole: 'treating', done: ['PRE_OP_TESTS'] }),
  ];
  return OPERATIONS;
}

// ---------------------------------------------------------------- follow-ups

function follow(f: Pick<FollowUpItem, 'id' | 'visitId' | 'patientName' | 'dueDate' | 'status' | 'bucket'> & Partial<FollowUpDetail>): FollowUpDetail {
  return {
    doctorId: ME, doctorName: NAME, flagReason: null, flaggedAt: null, contactPhone: '+919800000000', contactEmail: null, channel: 'WHATSAPP', language: 'te', conditionTemplate: 'GENERAL', consentAt: ago(5 * DAY), consentEvidence: 'Told me at the bedside, daughter present', consentWithdrawnAt: null, canMessage: true, checkInState: 'due', checkInDays: [2, 7], medicines: [], nextCheckInAt: null, reviewedAt: null,
    templateName: 'General', checkIns: [], messages: [], events: [{ id: `${f.id}-1`, kind: 'BOOKED', at: ago(5 * DAY), by: NAME, note: null }], ...f,
  };
}
export const FOLLOW_UPS: FollowUpDetail[] = [
  follow({ id: 'f1', visitId: 'p4', patientName: 'Meena Shah', dueDate: at(10, 30, 4), status: 'FLAGGED', bucket: 'flagged', flagReason: 'Wound red or leaking, pain 8 of 10', flaggedAt: ago(2 * HOUR), checkInState: 'flagged', conditionTemplate: 'SURGERY', templateName: 'After surgery', medicines: [{ name: 'Amoxicillin', dosage: '500 mg', slots: ['MORNING', 'NIGHT'], until: keyOf(at(0, 0, 2)) }],
    checkIns: [
      { id: 'k1', day: 2, status: 'FLAGGED', scheduledAt: ago(3 * HOUR), sentAt: ago(3 * HOUR), submittedAt: ago(2 * HOUR), answers: [{ question: 'How bad is your pain?', answer: '8 of 10', flagged: true }, { question: 'Is the wound red, swollen, open or leaking?', answer: 'Yes', flagged: true }, { question: 'Have you had fever or chills?', answer: 'No', flagged: false }], flags: [], note: 'It started last night', photoDocumentId: null },
      { id: 'k2', day: 7, status: 'DUE', scheduledAt: at(9, 0, 5), sentAt: null, submittedAt: null, answers: [], flags: [], note: null, photoDocumentId: null },
    ] }),
  follow({ id: 'f2', visitId: 'p3', patientName: 'Arun Joshi', dueDate: at(11, 0, -1), status: 'MISSED', bucket: 'missed', consentAt: null, consentEvidence: null, canMessage: false, checkInState: null, checkInDays: [] }),
  follow({ id: 'f3', visitId: 'p6', patientName: 'Mohan Lal', dueDate: at(17, 30), status: 'DUE', bucket: 'dueToday', checkInState: 'fine' }),
  follow({ id: 'f4', visitId: 'p8', patientName: 'Fatima Begum', dueDate: at(10, 0, 9), status: 'DUE', bucket: 'noResponse', checkInState: 'no_response' }),
];
const changeFollow = (id: string, next: Partial<FollowUpDetail>, kind: string, note: string | null = null) => {
  const i = FOLLOW_UPS.findIndex((f) => f.id === id);
  FOLLOW_UPS[i] = { ...FOLLOW_UPS[i], ...next, events: [...FOLLOW_UPS[i].events, { id: `${id}-${Date.now()}`, kind, at: now(), by: NAME, note }] };
  return FOLLOW_UPS[i];
};
const slotsOn = (date: string): ReviewSlots => {
  const [y, m, d] = date.split('-').map(Number);
  const slots = Array.from({ length: 26 }, (_, i) => {
    const t = new Date(y, m - 1, d, 8, i * 30);
    return { at: t.toISOString(), time: `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`, free: i !== 4 && i !== 5 };
  }).filter((x) => Date.parse(x.at) > Date.now());
  return { date, booked: 2, slots };
};
const visitFollowUp = (visitId: string): VisitFollowUp => ({
  followUp: FOLLOW_UPS.find((f) => f.visitId === visitId) ?? null, reviewDate: null, patientPhone: '+919800000000', doctorId: ME, doctorName: NAME, wentHomeAt: visitId === 'p4' ? ago(2 * DAY) : null,
  templates: [
    { key: 'GENERAL', name: 'General', checkInDays: [2, 7], questions: ['How do you feel compared with the day you went home?', 'Have you had fever or chills?', 'Are you taking all your medicines as you were told?'] },
    { key: 'SURGERY', name: 'After surgery', checkInDays: [2, 5, 10], questions: ['How bad is your pain?', 'Is the wound red, swollen, open or leaking?', 'Have you had fever or chills?'] },
  ],
  languages: [{ key: 'en', name: 'English' }, { key: 'hi', name: 'हिन्दी' }, { key: 'te', name: 'తెలుగు' }, { key: 'ta', name: 'தமிழ்' }, { key: 'kn', name: 'ಕನ್ನಡ' }],
  channels: [{ channel: 'SMS', missing: null }, { channel: 'WHATSAPP', missing: null }, { channel: 'EMAIL', missing: 'Email is not set up at this hospital yet.' }],
  medicines: [{ id: 'm1', name: 'Amoxicillin', dosage: '500 mg', frequency: '1-0-0-1', days: 5, slots: ['MORNING', 'NIGHT'], until: keyOf(at(0, 0, 3)) }, { id: 'm2', name: 'Paracetamol', dosage: '650 mg', frequency: 'When needed', days: 5, slots: [], until: keyOf(at(0, 0, 3)) }],
  readings: visitId === 'p4' ? [2, 1, 0].map((d) => ({ id: `h${d}`, bpSystolic: 138 + d * 6, bpDiastolic: 84 + d * 2, pulse: 82 + d * 3, spo2: 96, temperatureC: null, weightKg: 71.5 + d * 0.4, glucoseMgDl: 142 + d * 11, recordedAt: ago(d * DAY + HOUR) })) : [],
});

export const workday = {
  listFollowUps: async () => wait(FOLLOW_UPS.map(({ checkIns: _c, events: _e, messages: _m, templateName: _t, ...f }) => f)),
  getFollowUp: async (id) => wait(find(FOLLOW_UPS, id)),
  updateFollowUp: async (id, change) => {
    const f = find(FOLLOW_UPS, id);
    if (change.action === 'MOVE') return wait(changeFollow(id, { dueDate: change.reviewAt, ...(f.status === 'MISSED' ? { status: 'DUE' as const, bucket: 'upcoming' as const } : {}) }, 'MOVED'));
    if (change.action === 'SEEN_FINE') {
      const keep = Date.parse(f.dueDate) > Date.now() && !change.close;
      return wait(changeFollow(id, keep ? { status: 'DUE', bucket: 'upcoming', flagReason: null, checkInState: 'fine' } : { status: 'SEEN_FINE', bucket: 'done', flagReason: null, reviewedAt: now() }, 'SEEN_FINE', change.note ?? null));
    }
    return wait(changeFollow(id, {}, change.action, change.action === 'MESSAGE' ? (change.text ?? null) : null));
  },
  getReviewSlots: async (date) => wait(slotsOn(date)),
  getVisitFollowUp: async (visitId) => wait(visitFollowUp(visitId)),
  saveVisitFollowUp: async (visitId, { reviewAt, messages }) => {
    const before = FOLLOW_UPS.find((f) => f.visitId === visitId);
    const agreed = messages ? { consentAt: now(), consentEvidence: messages.consentEvidence, consentWithdrawnAt: null, channel: messages.channel, language: messages.language, conditionTemplate: messages.template, checkInDays: messages.checkInDays, checkInState: 'due' as const, canMessage: true } : messages === null ? { consentWithdrawnAt: now(), checkInState: 'stopped' as const, canMessage: false } : {};
    if (before) changeFollow(before.id, { dueDate: reviewAt, status: 'DUE', bucket: 'upcoming', ...agreed }, 'MOVED');
    else FOLLOW_UPS.push(follow({ id: `f${Date.now()}`, visitId, patientName: 'Patient', dueDate: reviewAt, status: 'DUE', bucket: 'upcoming', ...(messages ? agreed : { consentAt: null, consentEvidence: null, canMessage: false, checkInState: null, checkInDays: [] }) }));
    return wait(visitFollowUp(visitId));
  },
  listMyErCases: async () => wait({ asOf: now(), cases: [...ER] }),
  getErCase: async (id) => wait(find(ER, id)),
  attendErCase: async (id) => changeEr(id, { status: 'IN_TREATMENT', phase: 'under_treatment', why: 'mine', doctorId: ME, doctorName: NAME, waitingMinutes: null }),
  admitErCase: async (id) => changeEr(id, { status: 'ADMITTED', phase: 'admitted', open: false, closedAt: now(), admission: null, why: 'mine', visitId: 'p5' }),
  requestErAdmission: async (id, input) => changeEr(id, { phase: 'for_admission', admission: { at: now(), doctorId: input.doctorId, doctorName: 'Dr. Arjun Mehta', ward: null, remarks: input.remarks ?? null, askedOfMe: false } }),
  addErDoctorNote: async (id, note) => changeEr(id, { doctorNotes: [{ id: `d${Date.now()}`, code: 'EDV-9', type: note.type, text: note.text, by: NAME, at: now() }, ...find(ER, id).doctorNotes] }),
  listMyOtBookings: async () => wait({ asOf: now(), businessDate: keyOf(now()), bookings: OPERATIONS }),
  getOtBooking: async (id) => wait(find(OPERATIONS, id)),
  setOtCheck: async (id, item, state) => {
    const b = find(OPERATIONS, id);
    b.checks = b.checks.map((c) => (c.key === item ? { ...c, state: state ?? 'MISSING', done: !!state, ticked: !!state, source: state ? NAME : null, at: state ? now() : null } : c));
    b.missing = b.checks.filter((c) => !c.done).map((c) => c.label);
    return wait({ ...b });
  },
  getOperations: async (visitId) => wait(OPERATIONS.filter((b) => b.visitId === visitId).reverse()),
  otFilePath: (id) => `/preview/ot/${id}`,
} satisfies Partial<Backend>;
