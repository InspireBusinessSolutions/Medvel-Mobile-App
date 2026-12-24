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
  type ChangeEvent,
  type CriticalAlert,
  type AlertSettings,
  type CriticalAlertDetail,
  type MyStatus,
  type DayView,
  type DoctorHome,
  type ErCase,
  type Labs,
  type Medicines,
  type OpdPatient,
  type OtBooking,
  type PatientRow,
  type Performance,
  type PerformanceFigure,
  type PerformanceMetric,
  type PerformancePeriod,
  type RecordSummary,
  type VitalsRow,
} from '../types';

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
      historyOfPresentIllness: 'Fever and cough with rusty sputum for 4 days, breathless on walking for 1 day.',
      examinationFindings: 'Crackles right base. RR 24, SpO₂ 93% on air.',
      diagnosis: p.diagnosis,
      treatmentPlan: 'Ceftriaxone and azithromycin. Repeat chest X-ray. Chase cultures.',
      updatedAt: ago(DAY),
      doctorName: DOCTOR,
    },
    latestVitals: VITALS[0],
    editable: true,
  };
}

const VITALS: VitalsRow[] = [0, 1, 2, 3, 4, 5].map((i) => ({
  id: `v${i}`,
  bpSystolic: [112, 118, 120, 124, 122, 126][i],
  bpDiastolic: [70, 72, 74, 76, 78, 80][i],
  pulse: [104, 98, 96, 92, 90, 88][i],
  temperatureC: [38.4, 38.1, 37.6, 37.4, 37.9, 38.2][i],
  spo2: [93, 94, 95, 95, 96, 96][i],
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
    points: vals.map((v, i) => ({ value: String(v), numeric: v, flag: flags[i], at: ago((2 - i) * DAY + 2 * HOUR), orderId: `o-${name}-${i}` })).reverse(),
  })),
  pending: [
    { orderId: 'pd1', test: 'Blood culture ×2', orderedAt: ago(2 * DAY), daysPending: 2 },
    { orderId: 'pd2', test: 'Sputum culture', orderedAt: ago(2 * DAY), daysPending: 2 },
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
    given: 3,
    missed: i === 2 ? 1 : 0,
    held: 0,
    doses: [
      { date: todayKey(), slot: 'MORNING' as const, status: 'GIVEN' as const, note: null, recordedAt: at(6), by: 'Sister Mary' },
      ...(i === 2 ? [{ date: todayKey(), slot: 'AFTERNOON' as const, status: 'MISSED' as const, note: 'Patient asleep', recordedAt: at(12), by: 'Sister Mary' }] : []),
    ],
  })),
};

const ER: ErCase[] = [
  { id: 'e1', caseNumber: 'ER-26-1041', name: 'Shankar Goud', mrn: 'MV-204700', age: 52, gender: 'MALE', complaint: 'Vomiting, breathless, glucose “HI” on the meter', triage: 'EMERGENT', bay: '3', status: 'WAITING', open: true, arrivedAt: ago(16 * MIN), closedAt: null, waitingMinutes: 16, visitId: null },
  { id: 'e3', caseNumber: 'ER-26-1038', name: 'Lalitha Bai', mrn: 'MV-204688', age: 68, gender: 'FEMALE', complaint: 'Fever and confusion, likely urine infection', triage: 'URGENT', bay: '6', status: 'IN_TREATMENT', open: true, arrivedAt: ago(60 * MIN), closedAt: null, waitingMinutes: null, visitId: null },
  { id: 'e2', caseNumber: 'ER-26-1030', name: 'Venkat Rao', mrn: 'MV-204611', age: 55, gender: 'MALE', complaint: 'Epigastric pain and vomiting: pancreatitis', triage: 'URGENT', bay: null, status: 'ADMITTED', open: false, arrivedAt: ago(8 * HOUR), closedAt: ago(35 * MIN), waitingMinutes: null, visitId: 'p5' },
  { id: 'e4', caseNumber: 'ER-26-1033', name: 'Naresh Kumar', mrn: 'MV-204650', age: 34, gender: 'MALE', complaint: 'Chest discomfort: gastritis, ECG and troponin normal', triage: 'NON_URGENT', bay: null, status: 'DISCHARGED', open: false, arrivedAt: ago(3 * HOUR), closedAt: ago(2 * HOUR), waitingMinutes: null, visitId: null },
];

function ot(id: string, when: string, mins: number, procedure: string, theatre: string, p: PatientRow, checks: [string, boolean][], team: [string, string][], stage: OtBooking['stage'] = 'booked'): OtBooking {
  const today = new Date(when).toDateString() === new Date().toDateString();
  return {
    id,
    bookingNumber: `OT-${id}`,
    at: when,
    endsAt: new Date(Date.parse(when) + mins * MIN).toISOString(),
    durationMinutes: mins,
    today,
    procedure,
    theatre,
    location: null,
    bed: p.bed,
    mine: team.some(([r, n]) => r === 'Surgeon' && n === DOCTOR),
    surgeon: team.find(([r]) => r === 'Surgeon')?.[1] ?? null,
    name: p.name,
    mrn: p.mrn,
    age: p.age,
    gender: p.gender,
    visitId: p.visitId,
    diagnosis: p.diagnosis,
    emergency: false,
    requestType: 'ELECTIVE',
    anesthesiaType: team.find(([r]) => r === 'Anaesthetist') ? 'General' : 'Local',
    bloodGroup: 'B_POS',
    infective: false,
    standby: false,
    remarks: null,
    stage,
    checks: checks.map(([label, done], i) => ({ key: `k${i}`, label, done })),
    team: team.map(([role, name]) => ({ role, name })),
  };
}
const byId = (id: string) => PATIENTS.find((p) => p.visitId === id)!;
const OT_LIST: OtBooking[] = [
  ot('t1', at(13), 45, 'Dialysis catheter (right neck vein)', 'OT 2', byId('p2'), [['Pre-anaesthesia check', false], ['Medical clearance', true], ['Financial clearance', true]], [['Treating doctor', DOCTOR], ['Surgeon', DOCTOR], ['Anaesthetist', 'Dr. Sameer Khan']]),
  ot('t2', at(14, 30), 30, 'Pleural tap (ultrasound guided)', 'Procedure room 2', byId('p8'), [['Pre-anaesthesia check', true], ['Medical clearance', true], ['Financial clearance', true]], [['Treating doctor', DOCTOR], ['Surgeon', 'Dr. Sana Qureshi']]),
  ot('t3', at(9, 0, 3), 60, 'Coronary angiography', 'Cath lab', byId('p7'), [['Pre-anaesthesia check', false], ['Medical clearance', true], ['Financial clearance', false]], [['Treating doctor', 'Dr. Arjun Mehta'], ['Surgeon', 'Dr. Arjun Mehta']]),
];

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
).map(([id, name, age, gender, complaint, h, m, status]) => ({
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
  visitId: status === 'booked' ? null : 'p1',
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
    criticalResults: CRITICAL.status === 'OPEN' ? [{ id: CRITICAL.id, alertId: CRITICAL.id, visitId: 'p2', patientName: 'Lakshmi Devi', bed: 'ICU-4', test: 'Potassium', value: '6.4', unit: 'mmol/L', flag: 'CRITICAL_HIGH', normalRange: '3.5–5.1', at: CRITICAL.releasedAt, level: CRITICAL.level, minutesOpen: 28, assignedToMe: true }] : [],
    resultsAfterDischarge: [{ id: 'd1', visitId: 'p1', patientName: 'Arun Joshi', test: 'Blood culture', value: 'Growth', unit: null, flag: 'HIGH', at: ago(3 * HOUR), dischargedAt: ago(8 * DAY) }],
  },
  work: {
    er: { open: 2, waiting: 1, longestWaitMinutes: 16 },
    ot: { today: 2, nextAt: OT_LIST[0].at, upcoming: 3 },
    opd: { waiting: 4, booked: 2, seen: 1, noShow: 0 },
    pendingResults: { count: 9, afterDischarge: 1 },
    dischargesToday: 2,
  },
});

/** The prototype's critical potassium (crit:p2): open, escalated to the HOD at 20 minutes. */
const CRITICAL: CriticalAlert = {
  id: 'crit-p2',
  visitId: 'p2',
  patientName: 'Lakshmi Devi',
  mrn: 'MV-204533',
  age: 71,
  gender: 'FEMALE',
  ward: 'Medical ICU',
  bed: 'ICU-4',
  diagnosis: 'CKD 4 with fluid overload',
  inEr: false,
  test: 'Potassium',
  value: '6.4',
  unit: 'mmol/L',
  flag: 'CRITICAL_HIGH',
  normalRange: '3.5–5.1',
  releasedAt: ago(28 * MIN),
  status: 'OPEN',
  level: 2,
  assignedTo: { id: 'u-preview', name: DOCTOR },
  assignedToMe: true,
  routedAs: 'TREATING',
  nextEscalationAt: ahead(2 * MIN),
  acknowledged: null,
  minutesOpen: 28,
};
const critTimeline = (): CriticalAlertDetail['timeline'] => {
  const t0 = Date.parse(CRITICAL.releasedAt);
  const at = (m: number) => new Date(t0 + m * MIN).toISOString();
  const ev = (id: string, kind: string, label: string, level: number, m: number, person: string | null, note: string | null, by: string | null = null) => ({ id, kind, label, level, at: at(m), person, by, note });
  const rows = [
    ev('e1', 'RELEASED', 'Result released by the lab', 0, 0, null, 'Potassium 6.4 mmol/L'),
    ev('e2', 'NOTIFIED', 'Alert sent', 0, 0, DOCTOR, 'Treating doctor'),
    ev('e3', 'PUSH_SENT', 'Delivered to phone', 0, 0, DOCTOR, '1 phone'),
    ev('e4', 'ESCALATED', 'Escalated', 1, 10, null, 'Not acknowledged in 10 minutes: second alert and phone call'),
    ev('e5', 'CALL_DUE', 'Phone call needed', 1, 10, DOCTOR, 'Phone call needed: no automatic call service is set up yet (D-11). Ward to phone.'),
    ev('e6', 'ESCALATED', 'Escalated', 2, 20, null, 'Not acknowledged in 20 minutes: head of department (General Medicine)'),
    ev('e7', 'NOTIFIED', 'Alert sent', 2, 20, 'Dr. Anita Das', 'Head of department'),
  ];
  if (CRITICAL.acknowledged) rows.push(ev('e8', 'ACKNOWLEDGED', 'Acknowledged', CRITICAL.level, CRITICAL.minutesOpen, null, CRITICAL.acknowledged.note, DOCTOR));
  return rows;
};
const critDetail = (): CriticalAlertDetail => ({
  ...CRITICAL,
  previous: [{ value: '5.6', flag: 'HIGH', at: ago(DAY) }, { value: '5.1', flag: 'NORMAL', at: ago(2 * DAY) }],
  canAct: CRITICAL.status === 'OPEN',
  escalation: { secondPushMinutes: 10, seniorMinutes: 20, dutyDoctorMinutes: 30 },
  timeline: critTimeline(),
});

const STATUS_OPTIONS: MyStatus['options'] = [
  { key: 'IN_OPD', label: 'In OPD', detail: 'Alerts come to you as set' },
  { key: 'AVAILABLE', label: 'Available', detail: 'Calls and alerts come straight to you' },
  { key: 'IN_PROCEDURE', label: 'In procedure', detail: 'FYI alerts held until you finish; Urgent still rings' },
  { key: 'DND', label: 'Do not disturb', detail: 'Only critical results come through' },
  { key: 'OFF_DUTY', label: 'Off duty', detail: 'Critical results go to the doctor on duty; other alerts stay in the app' },
];
let myStatus: MyStatus = { status: 'IN_OPD', label: 'In OPD', detail: STATUS_OPTIONS[0].detail, note: 'Room 12', updatedAt: ago(2 * HOUR), options: STATUS_OPTIONS };
let alertSettings: AlertSettings = {
  categories: [
    { key: 'critical', label: 'Critical results', detail: 'Always Urgent (hospital policy). Comes through in quiet hours and on Do not disturb.', level: 'URGENT', defaultLevel: 'URGENT', locked: true },
    { key: 'admission', label: 'New admission under me', detail: null, level: 'URGENT', defaultLevel: 'URGENT', locked: false },
    { key: 'after_discharge', label: 'Result after discharge', detail: 'A result that arrives once the patient has gone home', level: 'FYI', defaultLevel: 'FYI', locked: false },
    { key: 'results', label: 'Other lab results', detail: 'Normal and abnormal results on my patients. Off: shown in the app only.', level: 'OFF', defaultLevel: 'OFF', locked: false },
  ],
  quietHours: { enabled: true, start: '22:00', end: '06:00', activeNow: false },
  onCallRings: true,
  onCallNow: false,
  held: 0,
  timeZone: 'Asia/Kolkata',
};

export function createPreviewBackend(): Backend {
  const user = { id: 'u-preview', name: DOCTOR, role: 'DOCTOR', roleLabel: 'Doctor', branchName: 'Main branch', departmentName: 'General Medicine' };
  const organization = { id: 'org-preview', name: 'MedVel Hospitals', code: 'preview' };
  const grant = () => ({ accessToken: 'preview', accessExpiresAt: Date.now() + 12 * HOUR, refreshToken: 'preview-refresh', user, organization });
  return {
    id: 'preview',
    displayName: 'MedVel',
    organizationLabel: 'Hospital code',
    capabilities: { deviceList: true, authenticatorEnrollment: false, criticalWorkflow: true, pushAlerts: false, statusAndAlerts: true },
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
    getHome: async () => wait(home()),
    getChanges: async (since) => wait({ since, asOf: new Date().toISOString(), events: EVENTS }),
    listMyInpatients: async () => wait(PATIENTS),
    searchPatients: async (q) => wait(PATIENTS.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()))),
    getPerformance: async (period) => wait(performance(period)),
    listMyErCases: async () => wait({ asOf: new Date().toISOString(), cases: ER }),
    listMyOtBookings: async () => wait({ asOf: new Date().toISOString(), businessDate: todayKey(), bookings: OT_LIST }),
    getOpdToday: async () => wait({ asOf: new Date().toISOString(), businessDate: todayKey(), counts: { waiting: 4, booked: 2, seen: 1, noShow: 0 }, patients: OPD }),
    listPendingResults: async () =>
      wait({
        asOf: new Date().toISOString(),
        orders: [
          { id: 'l1', orderedAt: ago(2 * DAY), sampleTakenAt: ago(2 * DAY), status: 'COLLECTED', stage: 'Sample taken', tests: ['Blood culture ×2'], name: 'Ramesh Kumar', mrn: 'MV-204518', visitId: 'p1', bed: 'W3-12', afterDischarge: false, waitingMinutes: 2 * 24 * 60 },
          { id: 'l2', orderedAt: ago(5 * HOUR), sampleTakenAt: null, status: 'ORDERED', stage: 'Ordered, sample not taken', tests: ['Lipase', 'Amylase'], name: 'Venkat Rao', mrn: 'MV-204611', visitId: 'p5', bed: 'W3-15', afterDischarge: false, waitingMinutes: 300 },
          { id: 'l3', orderedAt: ago(9 * DAY), sampleTakenAt: ago(9 * DAY), status: 'RESULTS_ENTERED', stage: 'Result entered, being checked', tests: ['Urine culture'], name: 'Arun Joshi', mrn: 'MV-203100', visitId: 'p1', bed: null, afterDischarge: true, waitingMinutes: 9 * 24 * 60 },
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
        opd: kind === 'today' ? { counts: { waiting: 4, booked: 2, seen: 1, noShow: 0 }, patients: OPD } : { counts: { waiting: 0, booked: kind === 'future' ? 3 : 0, seen: kind === 'past' ? 3 : 0, noShow: 0 }, patients: OPD.slice(0, 3).map((p) => ({ ...p, status: kind === 'future' ? 'booked' : 'seen' })) },
        admissions: kind === 'future' ? [] : [byId('p5')],
        discharges: kind === 'future' ? [] : [byId('p3')],
        ot: OT_LIST.filter((b) => b.at.slice(0, 10) === date || (kind === 'today' && b.today)),
        billed: kind === 'future' ? null : { total: 84200, breakdown: [{ key: 'OPD_CONSULTATION', value: 18200 }, { key: 'IP', value: 41000 }, { key: 'LAB', value: 25000 }], unavailable: null },
      });
    },
    getRecord: async (visitId) => wait(record(byId(visitId) ?? PATIENTS[0])),
    getVitals: async () => wait(VITALS),
    getLabs: async () => wait(LABS),
    getRadiology: async () => wait([{ id: 'r1', studyNumber: 'RAD-1', modality: 'X-ray', bodyPart: 'Chest', title: 'Chest X-ray PA', status: 'REPORTED', orderedAt: ago(4 * HOUR), reportedAt: ago(18 * MIN), findings: 'Increasing right lower zone consolidation with a small right pleural effusion.', impression: 'Worsening right lower lobe pneumonia.', imageCount: 1 }]),
    getMedicines: async () => wait(MEDS),
    getProgressNotes: async () => wait([{ id: 'n1', code: 'PN-1', note: 'Rounds: febrile overnight, cough with rusty sputum. Crackles right base. Plan: continue antibiotics, repeat CXR, chase cultures.', at: ago(2 * HOUR), doctors: [DOCTOR] }]),
    getDocuments: async () => wait([{ id: 'doc1', title: 'Discharge summary (previous admission)', category: 'Discharge summary', fileName: 'summary.pdf', mimeType: 'application/pdf', sizeBytes: 182000, uploadedAt: ago(40 * DAY), uploadedBy: 'Medical records' }]),
    getPreviousVisits: async () => wait([{ visitId: 'pv1', type: 'OPD', number: 'OP-1', startedAt: ago(60 * DAY), endedAt: ago(60 * DAY), doctorName: DOCTOR, chiefComplaint: 'Diabetes review', caseSheet: null, lastVitals: null }]),
    documentFilePath: (id) => `/preview/${id}`,
    saveCaseSheet: async () => undefined,
    addProgressNote: async () => undefined,
    emergencySearch: async () => wait([]),
    openBreakGlass: async () => wait({ expiresAt: ahead(12 * HOUR) }),
    listCriticalResults: async () => wait({ asOf: new Date().toISOString(), alerts: [{ ...CRITICAL }] }),
    getCriticalResult: async () => wait(critDetail()),
    acknowledgeCriticalResult: async (_id, kind, note) => {
      Object.assign(CRITICAL, { status: 'ACKNOWLEDGED', nextEscalationAt: null, acknowledged: { by: DOCTOR, byMe: true, at: new Date().toISOString(), kind, note: note?.trim() || null } });
      return wait(critDetail());
    },
    reassignCriticalResult: async (_id, toDoctorId) => {
      Object.assign(CRITICAL, { assignedTo: { id: toDoctorId, name: 'Dr. Kiran' }, assignedToMe: false, routedAs: 'REASSIGNED', level: 0 });
      return wait(critDetail());
    },
    listDoctors: async (q) =>
      wait(
        [
          { id: 'd-kiran', name: 'Dr. Kiran', department: 'Medical ICU', onDuty: true },
          { id: 'd-vikram', name: 'Dr. Vikram Reddy', department: 'General Medicine', onDuty: true },
          { id: 'd-anita', name: 'Dr. Anita Das', department: 'General Medicine', onDuty: false },
        ].filter((d) => d.name.toLowerCase().includes(q.toLowerCase())),
      ),
    registerPushDevice: async () => undefined,
    unregisterPushDevice: async () => undefined,
    getMyStatus: async () => wait(myStatus),
    setMyStatus: async (status, note) => {
      const o = STATUS_OPTIONS.find((x) => x.key === status)!;
      myStatus = { ...myStatus, status, label: o.label, detail: o.detail, note: note === undefined ? myStatus.note : note, updatedAt: new Date().toISOString() };
      return wait(myStatus);
    },
    getOnCallNow: async () =>
      wait({
        asOf: new Date().toISOString(),
        departments: [
          { department: 'Cardiology', doctors: [{ id: 'oc2', name: 'Dr. Kavya Iyer', mobile: '9800000002', specialization: 'Cardiology', slot: 'MORNING' as const, until: at(14), status: 'AVAILABLE' as const, statusLabel: 'Available' }] },
          { department: 'General Medicine', doctors: [{ id: 'oc1', name: 'Dr. Vikram Reddy', mobile: '9800000001', specialization: 'Medicine', slot: 'MORNING' as const, until: at(14), status: 'IN_OPD' as const, statusLabel: 'In OPD' }] },
          { department: 'Nephrology', doctors: [{ id: 'oc3', name: 'Dr. Deepa Menon', mobile: null, specialization: 'Nephrology', slot: 'MORNING' as const, until: at(14), status: null, statusLabel: null }] },
        ],
      }),
    getAlertSettings: async () => wait(alertSettings),
    saveAlertSettings: async (c) => {
      alertSettings = {
        ...alertSettings,
        categories: alertSettings.categories.map((x) => (c.levels?.[x.key] && !x.locked ? { ...x, level: c.levels[x.key] } : x)),
        quietHours: c.quietHours ? { ...c.quietHours, activeNow: false } : alertSettings.quietHours,
        onCallRings: c.onCallRings ?? alertSettings.onCallRings,
      };
      return wait(alertSettings);
    },
    listMyAlerts: async () =>
      wait([
        { id: 'sa1', category: 'admission', label: 'New admission under me', visitId: 'p5', tab: 'summary', patientName: 'Venkat Rao', delivery: 'URGENT' as const, heldUntil: null, at: ago(75 * MIN), deliveredAt: ago(75 * MIN), error: null },
        { id: 'sa2', category: 'after_discharge', label: 'Result after discharge', visitId: 'p1', tab: 'labs', patientName: 'Arun Joshi', delivery: 'FYI' as const, heldUntil: null, at: ago(3 * HOUR), deliveredAt: ago(3 * HOUR), error: null },
      ]),
  };
}
