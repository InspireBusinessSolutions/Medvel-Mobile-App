/**
 * DEVELOPMENT ONLY: a backend with made-up data, used to check the app's
 * screens against the design prototype (doctor-prototype.html) without a
 * hospital server or a doctor account. Every name and figure here is invented
 * (the prototype's own demo data). It is registered only in development builds
 * and only when EXPO_PUBLIC_BACKEND=preview; release builds never contain it.
 */
import {
  AuthError,
  type Backend,
  type CarePlan,
  type ChangeEvent,
  type ClinicalTemplates,
  type DayView,
  type DoctorHome,
  type Labs,
  type Medicines,
  type OpdPatient,
  type PatientRow,
  type Performance,
  type PerformanceFigure,
  type PerformanceMetric,
  type PerformancePeriod,
  type RecordSummary,
  type Specialty,
  type VitalsRow,
  type WardOrder,
  type CriticalResultDetail,
  type NewsAlertDetail,
  type NewsFields,
  type NewsSummary,
  type ResultAfterDischarge,
  type ReassignDoctor,
} from '../types';
import { ER, setUpOperations, workday } from './workday';
import { discharge } from './discharge';
import { ai } from './ai';
import { tele } from './tele';
import { duty } from './duty';
import { prescribing } from './prescribing';
import { clinic, clinicDay } from './clinic';
import { collaboration, openConsults, openQueries } from './collaboration';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const ahead = (ms: number) => new Date(Date.now() + ms).toISOString();
/** Today at hh:mm in the phone's time zone. */
const at = (h: number, m = 0, dayOffset = 0) => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return new Date(d.getTime() + dayOffset * DAY).toISOString();
};
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const wait = <T,>(v: T): Promise<T> => new Promise((r) => setTimeout(() => r(v), 120));

const DOCTOR = 'Dr. Priya Nair';

function patient(id: string, name: string, age: number, gender: 'MALE' | 'FEMALE', ward: string, bed: string, dx: string, day: number, mrn: string, payer: string, allergies: string | null, relation: PatientRow['relation'] = 'treating'): PatientRow {
  return {
    visitId: id,
    patientId: `pt-${id}`,
    name,
    mrn,
    ipNumber: `IP-26-${mrn.slice(-4)}`,
    visitNumber: null,
    type: 'IPD',
    status: 'ACTIVE',
    age,
    gender,
    ward,
    bed,
    room: null,
    admittedAt: ago((day - 1) * DAY + 3 * HOUR),
    dischargedAt: null,
    dayOfStay: day,
    diagnosis: dx,
    payer,
    allergies,
    treatingDoctor: relation === 'treating' ? DOCTOR : 'Dr. Arjun Mehta',
    relation,
  };
}

const PATIENTS: PatientRow[] = [
  patient('p1', 'Ramesh Kumar', 62, 'MALE', 'Ward 3', 'W3-12', 'Community-acquired pneumonia (right lower lobe)', 3, 'MV-204518', 'Star Health', 'Penicillin (rash, 2019)'),
  patient('p2', 'Lakshmi Devi', 71, 'FEMALE', 'Medical ICU', 'ICU-4', 'CKD stage 4 with fluid overload', 5, 'MV-203977', 'CGHS', null),
  patient('p3', 'Mohammed Irfan', 45, 'MALE', 'Ward 3', 'W3-07', 'Diabetic foot infection, left foot (post debridement)', 6, 'MV-204102', 'Star Health', null),
  patient('p4', 'Sunita Sharma', 38, 'FEMALE', 'Ward 3', 'W3-03', 'Dengue fever without warning signs', 4, 'MV-204390', 'Medi Assist (ICICI Lombard)', null),
  patient('p5', 'Venkat Rao', 55, 'MALE', 'Ward 3', 'W3-15', 'Acute pancreatitis (likely gallstone)', 1, 'MV-204611', 'Self pay', 'Sulfa drugs'),
  patient('p6', 'Ananya Gupta', 29, 'FEMALE', 'Ward 3', 'W3-09', 'Acute pyelonephritis · pregnant, 20 weeks', 2, 'MV-204555', 'HDFC Ergo', null),
  patient('p8', 'Kamala Reddy', 80, 'FEMALE', 'Ward 3', 'W3-01', 'COPD exacerbation · right pleural effusion', 4, 'MV-204260', 'Ayushman Bharat PM-JAY', null),
  patient('p7', 'Harish Patel', 67, 'MALE', 'Cardiology ward', 'C2-05', 'Heart failure · uncontrolled diabetes (cross-consult)', 3, 'MV-203880', 'Self pay', null, 'care_team'),
];

const COVER: Record<string, Partial<PatientRow>> = {
  p1: { insurer: 'Star Health', preAuthorizationStatus: 'APPROVED', preAuthorizationReference: 'SH-88190', preAuthorizedAmount: 90000, runningBill: 61200 },
  p3: { insurer: 'Star Health', preAuthorizationStatus: 'APPROVED', preAuthorizationReference: 'SH-88213', preAuthorizedAmount: 120000, runningBill: 138400, openInsuranceQueries: 1 },
  p4: { insurer: 'ICICI Lombard', preAuthorizationStatus: 'PENDING', runningBill: 24800 },
};
PATIENTS.forEach((p) => Object.assign(p, COVER[p.visitId]));

const NEWS: Record<string, NewsFields> = {
  p1: { newsScore: 5, newsComplete: true, newsPreviousScore: 2 },
  p2: { newsScore: 7, newsComplete: false, newsPreviousScore: 4 },
  p3: { newsScore: 1, newsComplete: true, newsPreviousScore: 1 },
  p4: { newsScore: 0, newsComplete: true, newsPreviousScore: null, vitalsRecordedAt: ago(9.5 * HOUR), vitalsOverdue: true },
  p6: { newsScore: null, news2ExcludedReason: 'PREGNANCY' },
  p8: { newsScore: 3, newsComplete: true, newsPreviousScore: 5, newsScale2: true },
};
PATIENTS.forEach((p) => Object.assign(p, { vitalsRecordedAt: ago(20 * MIN) }, NEWS[p.visitId]));

const EVENTS: ChangeEvent[] = [
  { visitId: 'p5', kind: 'admission', title: 'Venkat Rao admitted from ER', detail: 'Acute pancreatitis · W3-15', severity: 'info', at: ago(35 * MIN) },
  { visitId: 'p2', kind: 'lab', title: 'Critical potassium 6.4', detail: 'Lakshmi Devi · ICU-4', severity: 'critical', at: ago(28 * MIN) },
  { visitId: 'p1', kind: 'vitals', title: 'SpO₂ 93% on air, RR 24', detail: 'Ramesh Kumar · W3-12', severity: 'abnormal', at: ago(25 * MIN) },
  { visitId: 'p1', kind: 'radiology', title: 'Chest X-ray reported', detail: 'More consolidation, small effusion', severity: 'abnormal', at: ago(18 * MIN) },
  { visitId: 'p4', kind: 'lab', title: 'Platelets 91,000', detail: 'Sunita Sharma · up from 58,000', severity: 'info', at: ago(12 * MIN) },
  { visitId: 'p3', kind: 'progress_note', title: 'Surgery review note', detail: 'Mohammed Irfan · wound healthy', severity: 'info', at: ago(8 * MIN) },
];

function record(p: PatientRow): RecordSummary {
  return {
    ...p,
    chiefComplaint: p.diagnosis,
    chronicConditions: p.visitId === 'p2' ? 'CKD stage 4, hypertension' : 'Type 2 diabetes',
    bloodGroup: 'B+',
    careTeam: [
      { name: DOCTOR, role: 'Treating doctor' },
      { name: 'Dr. Kiran', role: 'Duty doctor' },
    ],
    caseSheet: {
      presentingComplaints: 'Fever and cough for 4 days',
      pastHistory: null,
      extra: {},
      historyOfPresentIllness: 'Fever and cough with rusty sputum for 4 days, breathless on walking for 1 day.',
      examinationFindings: 'Crackles right base. RR 24, SpO₂ 93% on air.',
      diagnosis: p.diagnosis,
      treatmentPlan: 'Ceftriaxone and azithromycin. Repeat chest X-ray. Chase cultures.',
      updatedAt: ago(DAY),
      doctorName: DOCTOR,
    },
    latestVitals: VITALS[0],
    editable: true,
    news: p.type === 'IPD' ? newsOf(p) : null,
  };
}

const SIGNS: NewsSummary['parts'] = [
  { sign: 'respiratoryRate', label: 'Breathing rate', value: '24/min', points: 2 },
  { sign: 'spo2', label: 'SpO₂', value: '95%', points: 1 },
  { sign: 'oxygen', label: 'Oxygen given', value: 'Room air', points: 0 },
  { sign: 'bpSystolic', label: 'Systolic BP', value: '112 mmHg', points: 0 },
  { sign: 'pulse', label: 'Pulse', value: '104/min', points: 1 },
  { sign: 'consciousness', label: 'Alertness', value: 'Alert', points: 0 },
  { sign: 'temperatureC', label: 'Temperature', value: '38.4 °C', points: 1 },
];
function newsOf(p: PatientRow): NewsSummary {
  const excluded = p.news2ExcludedReason ?? null;
  return { score: excluded ? null : (p.newsScore ?? null), complete: p.newsComplete ?? true, previousScore: p.newsPreviousScore ?? null, observedAt: excluded ? null : (p.vitalsRecordedAt ?? null), parts: excluded || p.newsScore == null ? [] : SIGNS, missing: p.newsComplete === false ? ['Alertness'] : [], scale2: !!p.newsScale2, excluded, vitalsRecordedAt: p.vitalsRecordedAt ?? null, vitalsOverdue: !!p.vitalsOverdue };
}

const VITALS: VitalsRow[] = [0, 1, 2, 3, 4, 5].map((i) => ({
  id: `v${i}`,
  bpSystolic: [112, 118, 120, 124, 122, 126][i],
  bpDiastolic: [70, 72, 74, 76, 78, 80][i],
  pulse: [104, 98, 96, 92, 90, 88][i],
  temperatureC: [38.4, 38.1, 37.6, 37.4, 37.9, 38.2][i],
  spo2: [93, 94, 95, 95, 96, 96][i],
  respiratoryRate: [24, 22, 20, 18, 18, 20][i],
  oxygenSupplemental: false,
  consciousness: 'ALERT',
  weightKg: 68,
  recordedAt: ago(i * 6 * HOUR + 20 * MIN),
}));

const LABS: Labs = {
  tests: (
    [
      ['Creatinine', 'mg/dL', '0.7–1.3', [0.9, 1.1, 1.6], ['NORMAL', 'NORMAL', 'HIGH']],
      ['eGFR', 'mL/min', '60–120', [84, 68, 42], ['NORMAL', 'NORMAL', 'LOW']],
      ['WBC', '×10³/µL', '4–11', [16.2, 14.8, 13.1], ['HIGH', 'HIGH', 'HIGH']],
      ['CRP', 'mg/L', '0–5', [182, 140, 96], ['HIGH', 'HIGH', 'HIGH']],
      ['Sodium', 'mmol/L', '135–145', [136, 135, 134], ['NORMAL', 'NORMAL', 'LOW']],
      ['Potassium', 'mmol/L', '3.5–5.1', [4.0, 4.1, 4.2], ['NORMAL', 'NORMAL', 'NORMAL']],
    ] as const
  ).map(([name, unit, range, vals, flags]) => ({
    key: name.toLowerCase(),
    name,
    unit,
    normalRange: range,
    points: vals.map((v, i) => ({ value: String(v), numeric: v, flag: flags[i], at: ago((2 - i) * DAY + 2 * HOUR), orderId: `o-${name}-${i}` })),
  })),
  pending: [
    { orderId: 'pd1', test: 'Blood culture ×2', kind: 'LAB', stage: 'Sample taken', orderedAt: ago(2 * DAY), daysPending: 2 },
    { orderId: 'pd2', test: 'Sputum culture', kind: 'LAB', stage: 'Sample taken', orderedAt: ago(2 * DAY), daysPending: 2 },
    { orderId: 'pd3', test: 'CT chest', kind: 'RADIOLOGY', stage: 'Ordered', orderedAt: ago(3 * HOUR), daysPending: 0 },
  ],
};

const MEDS: Medicines = {
  prescribedBy: DOCTOR,
  items: (
    [
      ['CEFTRIAXONE', '2 g IV', 'Once daily', 7],
      ['AZITHROMYCIN', '500 mg IV', 'Once daily', 5],
      ['PARACETAMOL', '650 mg oral', '6-hourly if fever', 5],
      ['PANTOPRAZOLE', '40 mg IV', 'Once daily', 5],
    ] as const
  ).map(([drugName, dosage, frequency, durationDays], i) => ({
    id: `m${i}`,
    drugName,
    dosage,
    frequency,
    durationDays,
    instructions: null,
    startedAt: ago(2 * DAY),
    stoppedAt: null,
    stopReason: null,
    given: 3,
    missed: i === 2 ? 1 : 0,
    held: 0,
    notCharted: i === 0 ? 1 : 0,
    doses: [
      ...(i === 0 ? [{ date: todayKey(), slot: 'NIGHT' as const, status: 'NOT_CHARTED' as const, note: null, recordedAt: null, by: null, scanned: false }] : []),
      { date: todayKey(), slot: 'MORNING' as const, status: 'GIVEN' as const, note: null, recordedAt: at(6), by: 'Sister Mary', scanned: true },
      ...(i === 2 ? [{ date: todayKey(), slot: 'AFTERNOON' as const, status: 'MISSED' as const, note: 'Patient asleep', recordedAt: at(12), by: 'Sister Mary', scanned: false }] : []),
    ],
  })),
};

const ORDERS: WardOrder[] = [
  { kind: 'MEDICINE', id: 'o1', number: null, stat: false, lines: ['CEFTRIAXONE 2 g IV', '1-0-0-0 · 7 days'], remarks: null, doctorName: DOCTOR, orderedAt: ago(5 * HOUR), status: 'DONE', acknowledgedBy: 'Sister Mary', acknowledgedAt: ago(4.8 * HOUR), doneBy: 'Sister Mary', doneAt: ago(4 * HOUR) },
  { kind: 'MONITORING', id: 'o2', number: 'NID00000012', stat: false, lines: ['SpO₂ every 2 hours; call if below 92%'], remarks: null, doctorName: DOCTOR, orderedAt: ago(3 * HOUR), status: 'ACKNOWLEDGED', acknowledgedBy: 'Sister Mary', acknowledgedAt: ago(2.9 * HOUR), doneBy: null, doneAt: null },
];
const TEMPLATES: ClinicalTemplates = {
  soap: [
    { id: 't1', name: 'Medicine round', sections: [{ key: 'overnight', label: 'Overnight', placeholder: 'Events since the last round' }, { key: 'exam', label: 'Examination', text: 'Chest: \nAbdomen: ' }, { key: 'plan', label: 'Plan today' }] },
    { id: 'builtin-soap', name: 'SOAP', sections: [{ key: 'subjective', label: 'Subjective', placeholder: 'What the patient reports' }, { key: 'objective', label: 'Objective', placeholder: 'Examination, vitals, results' }, { key: 'assessment', label: 'Assessment', placeholder: 'Your assessment' }, { key: 'plan', label: 'Plan', placeholder: 'Plan for today' }] },
  ],
  caseSheet: { id: 'builtin-case-sheet', name: 'Case sheet', sections: [
    { key: 'presentingComplaints', label: 'Presenting complaints', placeholder: 'Complaint and duration', required: true }, { key: 'historyOfPresentIllness', label: 'History of present illness', required: true }, { key: 'pastHistory', label: 'Past, family and personal history' },
    { key: 'examinationFindings', label: 'Examination', required: true }, { key: 'diagnosis', label: 'Diagnosis', required: true }, { key: 'treatmentPlan', label: 'Plan', required: true },
  ] },
  carePlans: [{ id: 'c1', name: 'Risk of falls', sections: [{ problem: 'Risk of falling', goal: 'No falls during this stay', interventions: 'Bed low, side rails up. Call bell in reach.' }] }],
};
const PLANS: CarePlan[] = [];
const SPECIALTIES: Specialty[] = [
  { key: 'icu', name: 'ICU', entryName: 'ICU reading', suggested: true, figures: [{ label: 'Fluid balance, 24 h', value: '-600 mL' }], schedule: [], theatre: [], fields: [{ key: 'gcs', label: 'GCS', type: 'number', unit: '/15', min: 3, max: 15, chart: true }, { key: 'airway', label: 'Airway', type: 'select', options: ['Own airway', 'Oral tube', 'Tracheostomy'] }, { key: 'plan', label: 'Plan for the day', type: 'long' }], records: [{ id: 's2', thisVisit: true, data: { gcs: 14, airway: 'Own airway' }, recordedAt: ago(3 * HOUR), by: DOCTOR, voided: null }, { id: 's1', thisVisit: true, data: { gcs: 12 }, recordedAt: ago(DAY), by: DOCTOR, voided: null }] },
  { key: 'immunisation', name: 'Immunisation', entryName: 'Vaccine given', suggested: false, figures: [], theatre: [], records: [], fields: [{ key: 'vaccine', label: 'Vaccine', type: 'select', options: ['BCG', 'OPV 0', 'Other'], required: true }, { key: 'givenOn', label: 'Given on', type: 'date', required: true }], schedule: [{ name: 'BCG', age: 'Birth', dueOn: '2026-10-25', givenOn: '2026-10-25', state: 'GIVEN' }, { name: 'OPV 1', age: '6 weeks', dueOn: '2026-12-06', givenOn: null, state: 'DUE' }] },
];

const byId = (id: string) => PATIENTS.find((p) => p.visitId === id)!;
const OT_LIST = setUpOperations(byId);

const OPD: OpdPatient[] = (
  [
    ['o14', 'Mohan Lal', 58, 'MALE', 'Diabetes and blood pressure review', 10, 0, 'seen'],
    ['o15', 'Fatima Begum', 44, 'FEMALE', 'Fever for 5 days, body ache', 10, 15, 'waiting'],
    ['o16', 'Arun Joshi', 70, 'MALE', 'Heart failure, discharged 10 Dec', 10, 30, 'waiting'],
    ['o17', 'Divya S.', 31, 'FEMALE', 'Hypothyroidism, TSH report', 10, 45, 'waiting'],
    ['o18', 'Rakesh Yadav', 49, 'MALE', 'Cough for 3 weeks, weight loss', 11, 0, 'waiting'],
    ['o19', 'Gopal Krishna', 65, 'MALE', 'COPD review', 11, 15, 'booked'],
    ['o20', 'Meena Kumari', 52, 'FEMALE', 'Joint pains, morning stiffness', 11, 30, 'booked'],
  ] as const
).map(([id, name, age, gender, complaint, h, m, status], i) => ({
  id,
  kind: 'appointment' as const,
  at: at(h, m),
  arrivedAt: status === 'booked' ? null : ago((40 - (m / 15) * 5) * MIN),
  name,
  mrn: `MV-3${id.slice(1)}00`,
  age,
  gender,
  complaint,
  status,
  visitKind: /review|discharged|report/i.test(complaint) ? ('FOLLOW_UP' as const) : ('NEW' as const),
  mode: 'IN_PERSON' as const,
  queue: status === 'booked' ? null : { token: i + 1, state: status === 'seen' ? ('done' as const) : ('waiting' as const), calledAt: null, callCount: 0, noAnswer: false, startedAt: null, doneAt: null, vitalsDone: i !== 3, reports: { ready: i === 3 ? 1 : 0, total: i === 3 ? 1 : i === 2 ? 2 : 0 } },
  waitingMinutes: status === 'booked' ? null : status === 'seen' ? 12 : 40 - (m / 15) * 5,
  visitId: status === 'booked' ? null : `opd-${id}`,
}));

function figure(value: number, compareValue: number, unit = 'count', breakdown: [string, number, number][] = [], points = 22): PerformanceFigure {
  const series = Array.from({ length: points }, (_, i) => ({ key: `2026-12-${String(i + 1).padStart(2, '0')}`, value: Math.max(0, Math.round((value / points) * (0.6 + ((i * 37) % 9) / 10))) }));
  return { unit, value, compareValue, unavailable: null, series, compareSeries: [], breakdown: breakdown.map(([key, v, c]) => ({ key, value: v, compareValue: c })) };
}
function performance(period: PerformancePeriod): Performance {
  const k = { day: 0.05, week: 0.25, month: 1, quarter: 3, year: 9 }[period];
  const n = (x: number) => Math.round(x * k);
  const metrics: Record<PerformanceMetric, PerformanceFigure> = {
    opd: figure(n(318), n(296), 'count', [['NEW', n(112), n(104)], ['FOLLOW_UP', n(206), n(192)]]),
    walkins: figure(n(64), n(70)),
    appointments: figure(n(270), n(250), 'count', [['COMPLETED', n(254), n(226)], ['NO_SHOW', n(16), n(24)]]),
    admissions: figure(n(38), n(35)),
    discharges: figure(n(36), n(33)),
    inpatients: figure(7.4, 6.9),
    bedDays: figure(n(162), n(151)),
    averageStay: figure(4.2, 4.6, 'days'),
    surgeries: figure(n(9), n(7)),
    er: figure(n(22), n(25)),
    billed: figure(n(1460000), n(1310000), 'inr', [['OPD_CONSULTATION', n(412000), n(388000)], ['IP', n(612000), n(540000)], ['OT', n(186000), n(152000)], ['LAB', n(158000), n(150000)], ['RADIOLOGY', n(92000), n(80000)]]),
  };
  return { asOf: new Date().toISOString(), period, refreshedAt: ago(5 * MIN), from: '2026-12-01', to: todayKey(), compareFrom: '2026-11-01', compareTo: '2026-11-22', granularity: period === 'year' ? 'month' : period === 'quarter' ? 'week' : 'day', metrics };
}

const AFTER_DISCHARGE: ResultAfterDischarge[] = [
  { id: 'd1', visitId: 'p1', patientName: 'Arun Joshi', mrn: 'MV-203100', contactPhone: '+919800000000', test: 'Blood culture', value: 'Growth: E. coli', unit: null, flag: 'HIGH', critical: true, previousValue: null, at: ago(3 * HOUR), dischargedAt: ago(8 * DAY), kind: 'lab', fromEr: false },
  { id: 'd2', visitId: 'p1', patientName: 'Arun Joshi', mrn: 'MV-203100', contactPhone: '+919800000000', test: 'CT abdomen', value: 'Small left renal stone, no obstruction.', unit: null, flag: null, critical: false, previousValue: null, at: ago(5 * HOUR), dischargedAt: ago(8 * DAY), kind: 'radiology', fromEr: false },
];
let news: NewsAlertDetail = {
  id: 'n1', visitId: 'p1', erCaseId: null, inEr: false, patientName: 'Ramesh Kumar', mrn: 'MV-204518', age: 62, gender: 'MALE', ward: 'Ward 3', bed: 'W3-12', diagnosis: 'Community-acquired pneumonia (right lower lobe)',
  score: 5, previousScore: 2, complete: true, reason: 'Score 5 or more, up 3', urgent: false, status: 'OPEN', level: 0, escalationTarget: 'TREATING_OR_ON_CALL_DOCTOR', at: ago(20 * MIN), nextEscalationAt: null,
  assignedTo: { id: 'u-preview', name: DOCTOR }, assignedToMe: true, acknowledged: null, canAct: true, canChangeSettings: true, now: newsOf(byId('p1')),
  history: [1, 1, 2, 2, 5].map((score, i) => ({ score, complete: true, at: ago((4 - i) * 6 * HOUR + 20 * MIN) })),
  timeline: [
    { id: 'nt1', label: 'Early-warning alert raised', at: ago(20 * MIN), person: null, by: null, note: 'NEWS2 2 → 5' },
    { id: 'nt2', label: 'Alert sent', at: ago(20 * MIN), person: DOCTOR, by: null, note: 'Treating doctor' },
  ],
};

const home = (): DoctorHome => ({
  asOf: new Date().toISOString(),
  businessDate: todayKey(),
  figuresRefreshedAt: ago(5 * MIN),
  counters: {
    opSeen: { value: 14, compareValue: 12, unavailable: null },
    ipUnderMe: { value: 7, compareValue: null, unavailable: null },
    admitted: { value: 2, compareValue: 1, unavailable: null },
    discharged: { value: 2, compareValue: 3, unavailable: null },
    billed: { value: 84200, compareValue: 77900, unavailable: null },
  },
  needsAttention: {
    criticalResults: [{ id: 'c1', visitId: 'p2', patientName: 'Lakshmi Devi', bed: 'ICU-4', test: 'Potassium', value: '6.4', unit: 'mmol/L', flag: 'CRITICAL_HIGH', normalRange: '3.5–5.1', at: ago(28 * MIN) }],
    newsAlerts: news.status === 'OPEN' ? [news] : [],
    resultsAfterDischarge: AFTER_DISCHARGE,
    consultRequests: openConsults().map((q) => ({ ...q, at: q.requestedAt })),
    insuranceQueries: openQueries().map((q) => ({ id: q.id, visitId: q.visitId, patientName: q.patientName, bed: q.bed, insurer: q.insurer, question: q.subject ?? q.question, dueAt: q.dueAt, at: q.receivedAt, overdue: q.overdue })),
    flaggedFollowUps: [{ id: 'f1', visitId: 'p4', patientName: 'Meena Shah', dueDate: ahead(4 * DAY), status: 'FLAGGED', reason: 'Wound red or leaking, pain 8 of 10', key: 'follow-up:f1:1' }],
  },
  work: {
    er: { open: 2, waiting: 1, longestWaitMinutes: 16 },
    ot: { today: 2, nextAt: OT_LIST[1].at, upcoming: 3 },
    opd: { waiting: 4, withDoctor: 0, booked: 2, seen: 1, noShow: 0 },
    pendingResults: { count: 9, afterDischarge: 1 },
    dischargesToday: 2,
  },
});

const REASSIGN_DOCTORS: ReassignDoctor[] = [
  { id: 'u2', name: 'Dr. Farhan Ali', department: 'Nephrology', onDuty: true, offDuty: false },
  { id: 'u3', name: 'Dr. Kavya Menon', department: 'General Medicine', onDuty: true, offDuty: false },
  { id: 'u4', name: 'Dr. Rohit Sen', department: 'Surgery', onDuty: false, offDuty: true },
];
let critical: CriticalResultDetail = {
  id: 'c1', visitId: 'p2', patientName: 'Lakshmi Devi', mrn: 'MV-20417', age: 58, gender: 'FEMALE', ward: 'ICU', bed: 'ICU-4', diagnosis: 'Acute kidney injury on CKD stage 4', inEr: false,
  test: 'Potassium', value: '6.4', unit: 'mmol/L', flag: 'CRITICAL_HIGH', normalRange: '3.5–5.1', releasedAt: ago(14 * MIN), status: 'OPEN', level: 1, nextEscalationAt: ahead(6 * MIN),
  assignedTo: { id: 'u-preview', name: DOCTOR }, assignedToMe: true, acknowledged: null, canAct: true, passedOn: false,
  previous: [{ value: '5.8', flag: 'HIGH', at: ago(14 * HOUR) }, { value: '5.2', flag: 'HIGH', at: ago(38 * HOUR) }, { value: '4.7', flag: 'NORMAL', at: ago(3 * DAY) }],
  timeline: [
    { id: 't1', label: 'Result released by the lab', at: ago(14 * MIN), person: null, by: null, note: 'Potassium 6.4 mmol/L' },
    { id: 't2', label: 'Alert sent', at: ago(14 * MIN), person: DOCTOR, by: null, note: 'Treating doctor' },
    { id: 't3', label: 'Arrived on phone', at: ago(14 * MIN), person: DOCTOR, by: null, note: null },
    { id: 't4', label: 'Escalated', at: ago(4 * MIN), person: null, by: null, note: 'Not acknowledged in 10 minutes: second alert and phone call' },
  ],
};

export function createPreviewBackend(): Backend {
  const reviewedNotifications = new Set<string>();
  const user = { id: 'u-preview', name: DOCTOR, role: 'DOCTOR', roleLabel: 'Doctor', branchName: 'Main branch', departmentName: 'General Medicine' };
  const organization = { id: 'org-preview', name: 'MedVel Hospitals', code: 'preview' };
  const grant = () => ({ accessToken: 'preview', accessExpiresAt: Date.now() + 12 * HOUR, refreshToken: 'preview-refresh', user, organization });
  return {
    id: 'preview',
    displayName: 'MedVel',
    organizationLabel: 'Hospital code',
    capabilities: { deviceList: true, authenticatorEnrollment: false },
    async signIn(c) {
      if (!c.password) throw new AuthError('invalid_credentials', 'Enter any password (preview).');
      return wait(grant());
    },
    refresh: async () => wait(grant()),
    signOut: async () => undefined,
    beginAuthenticatorEnrollment: async () => {
      throw new AuthError('mfa_setup_required', 'Not in preview.');
    },
    confirmAuthenticatorEnrollment: async () => undefined,
    hasAppAccess: () => true,
    listMyDevices: async () => wait([{ id: 's1', deviceId: 'd1', name: 'Pixel 8', platform: 'android', appVersion: '1.0.0', signedInAt: ago(5 * DAY), lastActiveAt: ago(MIN), expiresAt: ahead(25 * DAY) }]),
    revokeMyDevice: async () => undefined,
    getProfile: async () => wait({ id: user.id, name: DOCTOR, branchName: 'Main branch', departmentName: 'General Medicine', timeZone: 'Asia/Kolkata', businessDate: todayKey() }),
    getHome: async () => {
      const snapshot = home();
      return wait({ ...snapshot, needsAttention: { ...snapshot.needsAttention, resultsAfterDischarge: snapshot.needsAttention.resultsAfterDischarge.filter((result) => !reviewedNotifications.has(`discharge-result:${result.id}`)) } });
    },
    getDoctorStatus: async () => wait({ status: 'AVAILABLE', source: 'SCHEDULE', scheduledStatus: 'AVAILABLE', updatedAt: ago(MIN) }),
    setDoctorStatus: async (status) => wait({ status: status ?? 'AVAILABLE', source: status ? 'MANUAL' : 'SCHEDULE', scheduledStatus: 'AVAILABLE', updatedAt: new Date().toISOString() }),
    getUnreadNotificationCount: async () => wait(3),
    markNotificationsRead: async (keys, all) => { if (all) AFTER_DISCHARGE.forEach((r) => reviewedNotifications.add(`discharge-result:${r.id}`)); else (keys ?? []).forEach((key) => reviewedNotifications.add(key)); return wait(all ? 3 : (keys?.length ?? 0)); },
    getPatientSeenTimes: async () => wait({}),
    markPatientSeen: async () => undefined,
    setNewsSettings: async (visitId, input) => {
      const p = PATIENTS.find((x) => x.visitId === visitId);
      if (p) Object.assign(p, input.scale2 == null ? {} : { newsScale2: input.scale2 }, input.excludedReason === undefined ? {} : { news2ExcludedReason: input.excludedReason });
      if (p && visitId === news.visitId) news = { ...news, now: newsOf(p) };
    },
    setErNewsSettings: async (caseId, input) => {
      const c = ER.find((x) => x.id === caseId);
      if (c) Object.assign(c, input.scale2 == null ? {} : { newsScale2: input.scale2 }, input.excludedReason === undefined ? {} : { news2ExcludedReason: input.excludedReason });
    },
    getNewsAlert: async () => wait(news),
    acknowledgeNewsAlert: async (_id, note) => {
      const at = new Date().toISOString();
      news = { ...news, status: 'ACKNOWLEDGED', canAct: false, canChangeSettings: false, acknowledged: { by: DOCTOR, byMe: true, at, note: note ?? null }, timeline: [...news.timeline, { id: 'nt9', label: 'Acknowledged', at, person: null, by: DOCTOR, note: note ?? null }] };
    },
    reportNewsDelivered: async () => undefined,
    acknowledgeCriticalResult: async (_id, kind, note) => {
      const at = new Date().toISOString();
      critical = { ...critical, status: 'ACKNOWLEDGED', canAct: false, nextEscalationAt: null, acknowledged: { by: DOCTOR, byMe: true, at, kind: kind === 'acting' ? 'ACTING' : 'KNOWN_EXPECTED', note: note ?? null }, timeline: [...critical.timeline, { id: 't9', label: 'Acknowledged', at, person: null, by: DOCTOR, note: note ?? null }] };
    },
    listCriticalResults: async () => wait({ asOf: new Date().toISOString(), alerts: [{ ...critical, minutesOpen: 14 }] }),
    getCriticalResult: async () => wait(critical),
    reassignCriticalResult: async (_id, toDoctorId, reason) => {
      const to = REASSIGN_DOCTORS.find((d) => d.id === toDoctorId)!;
      const at = new Date().toISOString();
      critical = { ...critical, level: 0, nextEscalationAt: ahead(10 * MIN), assignedTo: { id: to.id, name: to.name }, assignedToMe: false, canAct: false, passedOn: true, timeline: [...critical.timeline, { id: `t${Date.now()}`, label: 'Passed to another doctor', at, person: to.name, by: DOCTOR, note: reason }] };
    },
    listDoctorsForReassign: async () => wait(REASSIGN_DOCTORS),
    reportCriticalDelivered: async () => undefined,
    registerPushDevice: async () => undefined,
    ...collaboration,
    ...workday,
    ...clinic(OPD, todayKey),
    ...prescribing,
    ...duty,
    ...discharge,
    ...tele,
    ...ai,
    listDischargeResults: async () => wait(AFTER_DISCHARGE.filter((r) => !reviewedNotifications.has(`discharge-result:${r.id}`))),
    reviewDischargeResult: async (id) => {
      reviewedNotifications.add(`discharge-result:${id}`);
    },
    getChanges: async (since) => wait({ since, asOf: new Date().toISOString(), events: EVENTS }),
    listMyInpatients: async () => wait(PATIENTS),
    searchPatients: async (q) => wait(PATIENTS.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()))),
    getPerformance: async (period) => wait(performance(period)),
    listPendingResults: async () =>
      wait({
        asOf: new Date().toISOString(),
        orders: [
          { id: 'l1', orderedAt: ago(2 * DAY), sampleTakenAt: ago(2 * DAY), status: 'COLLECTED', stage: 'Sample taken', tests: ['Blood culture ×2'], name: 'Ramesh Kumar', mrn: 'MV-204518', visitId: 'p1', kind: 'LAB', ward: 'Ward 3', bed: 'W3-12', afterDischarge: false, waitingMinutes: 2 * 24 * 60, daysPending: 2 },
          { id: 'l2', orderedAt: ago(5 * HOUR), sampleTakenAt: null, status: 'ORDERED', stage: 'Ordered, sample not taken', tests: ['Lipase', 'Amylase'], name: 'Venkat Rao', mrn: 'MV-204611', visitId: 'p5', kind: 'LAB', ward: 'Ward 3', bed: 'W3-15', afterDischarge: false, waitingMinutes: 300, daysPending: 0 },
          { id: 'l3', orderedAt: ago(9 * DAY), sampleTakenAt: ago(9 * DAY), status: 'RESULTS_ENTERED', stage: 'Result entered, being checked', tests: ['Urine culture'], name: 'Arun Joshi', mrn: 'MV-203100', visitId: 'p1', bed: null, kind: 'LAB', ward: null, afterDischarge: true, waitingMinutes: 9 * 24 * 60, daysPending: 9 },
        ],
      }),
    listDischargesToday: async () => wait({ asOf: new Date().toISOString(), businessDate: todayKey(), patients: [byId('p3'), byId('p4')].map((p) => ({ ...p, status: 'CLOSED' as const, dischargedAt: ago(HOUR) })) }),
    getDay: async (date): Promise<DayView> => {
      const today = todayKey();
      const kind = date === today ? 'today' : date < today ? 'past' : 'future';
      return wait({
        asOf: new Date().toISOString(),
        date,
        today,
        kind,
        opd: kind === 'today' ? { counts: { waiting: 4, withDoctor: 0, booked: 2, seen: 1, noShow: 0 }, patients: OPD } : { counts: { waiting: 0, withDoctor: 0, booked: kind === 'future' ? 3 : 0, seen: kind === 'past' ? 3 : 0, noShow: 0 }, patients: OPD.slice(0, 3).map((p) => ({ ...p, status: kind === 'future' ? 'booked' : 'seen' })) },
        admissions: kind === 'future' ? [] : [byId('p5')],
        discharges: kind === 'future' ? [] : [byId('p3')],
        ot: OT_LIST.filter((b) => b.date === date),
        ...clinicDay(date),
        billed: kind === 'future' ? null : { total: 84200, breakdown: [{ key: 'OPD_CONSULTATION', value: 18200 }, { key: 'IP', value: 41000 }, { key: 'LAB', value: 25000 }], unavailable: null },
      });
    },
    getRecord: async (visitId) => wait(record(byId(visitId) ?? PATIENTS[0])),
    getVitals: async () => wait(VITALS),
    getLabs: async () => wait(LABS),
    getRadiology: async () => wait([{ id: 'r1', studyNumber: 'RAD-1', modality: 'X-ray', bodyPart: 'Chest', title: 'Chest X-ray PA', status: 'REPORTED', orderedAt: ago(4 * HOUR), reportedAt: ago(18 * MIN), findings: 'Increasing right lower zone consolidation with a small right pleural effusion.', impression: 'Worsening right lower lobe pneumonia.', imageCount: 1, images: [{ id: 'im1', fileName: 'im1.dcm', mimeType: 'application/dicom', sizeBytes: 524288 }], thisVisit: true }]),
    getMedicines: async () => wait(MEDS),
    getProgressNotes: async () => wait([{ id: 'nn1', code: 'NURSE', kind: 'nurse', visitType: 'Nurse note', note: 'Slept in short spells. Took half of breakfast.', at: ago(HOUR), doctors: ['Sister Mary'] }, { id: 'n1', code: 'PN-1', kind: 'doctor', visitType: 'Progress note', note: 'Rounds: febrile overnight, cough with rusty sputum. Crackles right base. Plan: continue antibiotics, repeat CXR, chase cultures.', at: ago(2 * HOUR), doctors: [DOCTOR] }]),
    getDocuments: async () => wait([{ id: 'doc1', title: 'Discharge summary (previous admission)', category: 'Discharge summary', fileName: 'summary.pdf', mimeType: 'application/pdf', sizeBytes: 182000, uploadedAt: ago(40 * DAY), uploadedBy: 'Medical records' }]),
    getNurseOrderCatalog: async () => wait([{ id: 'lab-preview', name: 'Complete blood count', code: 'CBC', departmentName: 'Laboratory', serviceGroupName: 'Haematology', specimenType: 'Blood', specimenContainer: 'EDTA tube', isSampleNeeded: true }]),
    placeOrders: async (_visitId, o) => {
      const now = new Date().toISOString();
      const row = (kind: WardOrder['kind'], lines: string[], remarks: string | null, stat = false): WardOrder => ({ kind, id: `o${ORDERS.length + 1}`, number: null, stat, lines, remarks, doctorName: DOCTOR, orderedAt: now, status: 'NEW', acknowledgedBy: null, acknowledgedAt: null, doneBy: null, doneAt: null });
      o.medicines?.forEach((m) => ORDERS.unshift(row('MEDICINE', [`${m.drugName} ${m.dosage}`, `${m.frequency} · ${m.durationDays} days`], m.instructions ?? null)));
      if (o.investigations) ORDERS.unshift(row('INVESTIGATION', ['Complete blood count'], o.investigations.remarks ?? null, o.investigations.items.some((i) => i.isStat)));
      if (o.monitoring) ORDERS.unshift(row('MONITORING', [o.monitoring], null));
      return wait((['investigations', 'medicines', 'monitoring'] as const).filter((k) => o[k]).map((section) => ({ section, ok: true, error: null })));
    },
    listOrders: async () => wait([...ORDERS]),
    getTemplates: async () => wait(TEMPLATES),
    listCarePlans: async () => wait([...PLANS]),
    saveCarePlan: async (_visitId, input, plan) => {
      const saved = { ...input, id: plan?.id ?? `cp${PLANS.length + 1}`, updatedAt: new Date().toISOString(), updatedBy: DOCTOR };
      const i = PLANS.findIndex((p) => p.id === plan?.id);
      if (i >= 0) PLANS[i] = saved;
      else PLANS.unshift(saved);
      return wait(undefined);
    },
    getSpecialties: async () => wait(SPECIALTIES.map((s) => ({ ...s, records: [...s.records] }))),
    addSpecialtyEntry: async (_visitId, key, data) => {
      const s = SPECIALTIES.find((x) => x.key === key);
      if (s) s.records.unshift({ id: `s${s.records.length + 1}`, thisVisit: true, data: Object.fromEntries(Object.entries(data).filter(([, v]) => v).map(([k, v]) => [k, s.fields.find((f) => f.key === k)?.type === 'number' ? Number(v) : v])), recordedAt: new Date().toISOString(), by: DOCTOR, voided: null });
      return wait(undefined);
    },
    voidSpecialtyEntry: async (_visitId, id, reason) => {
      for (const s of SPECIALTIES) s.records = s.records.map((r) => (r.id === id ? { ...r, voided: { at: new Date().toISOString(), by: DOCTOR, reason } } : r));
      return wait(undefined);
    },
    getStudyViewer: async (_visitId, orderId) => wait({ orderId, studyNumber: 'RAD-1', title: 'CT chest', modality: 'CT', orderedAt: ago(4 * HOUR), pacs: 'not_linked', series: [{ id: 'se1', source: 'upload', description: 'Axial (drawing, not a patient)', modality: 'CT', instances: [{ id: 'im1', label: 'im1.dcm', frames: 12, canWindow: true, windowCenter: 40, windowWidth: 400, problem: null }] }], otherPatientIds: [] }),
    studyFramePath: (_visitId, _orderId, f) => {
      const r = 20 + f.frame * 2;
      const shade = f.window ? Math.max(20, Math.min(235, 128 - f.window.center / 8)) : 128;
      return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#000"/><ellipse cx="128" cy="128" rx="105" ry="85" fill="rgb(${shade},${shade},${shade})"/><circle cx="88" cy="125" r="${r}" fill="#111"/><circle cx="168" cy="125" r="${r}" fill="#111"/><text x="8" y="20" fill="#fff" font-size="12">DEMO ${f.frame + 1}</text></svg>`)}`;
    },
    getPreviousVisits: async () => wait([{ visitId: 'pv1', type: 'OPD', number: 'OP-1', startedAt: ago(60 * DAY), endedAt: ago(60 * DAY), doctorName: DOCTOR, chiefComplaint: 'Diabetes review', caseSheet: { presentingComplaints: 'Tired, passing more urine for 2 weeks', historyOfPresentIllness: 'Missed tablets while travelling.', pastHistory: 'Type 2 diabetes since 2018. Appendix removed 2001.', examinationFindings: 'Chest clear. No foot ulcer.', diagnosis: 'Type 2 diabetes, poor control', treatmentPlan: 'Metformin 1 g twice daily. Review in 4 weeks.', extra: {} }, lastVitals: { ...VITALS[5], id: 'pv1v', recordedAt: ago(60 * DAY) } }]),
    getFileLink: async () => { throw new Error('The preview has no files.'); },
    documentFilePath: (id) => `/preview/${id}`,
    radiologyImageFilePath: (orderId, imageId) => `/preview/radiology/${orderId}/${imageId}`,
    saveCaseSheet: async () => undefined,
    addProgressNote: async () => undefined,
    emergencySearch: async () => wait([]),
    openBreakGlass: async () => wait({ expiresAt: ahead(12 * HOUR) }),
  };
}
