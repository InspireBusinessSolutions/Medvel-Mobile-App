/**
 * The contract between the doctor app and a hospital-system backend.
 *
 * Screens and providers only use these types. Each hospital system (MedVel
 * first) supplies an adapter in src/backend/<name>/ that maps its own API onto
 * them. The backend is always the authority on sign-in and on which patients
 * a doctor may open; the app only reflects what it says.
 */

export type MobilePlatform = 'android' | 'ios';

/** Who this installation is, sent at sign-in and refresh. */
export interface DeviceIdentity {
  /** Random, stable per installation; not secret, never a hardware ID. */
  deviceId: string;
  deviceName: string;
  platform: MobilePlatform;
  /** x.y.z */
  appVersion: string;
}

export interface Credentials {
  /** Hospital / tenant code. */
  organization: string;
  login: string;
  password: string;
}

export interface AppUser {
  id: string;
  name: string;
  /** Backend role id, e.g. DOCTOR. */
  role: string;
  roleLabel: string;
  branchName: string | null;
  departmentName: string | null;
}

export interface Organization {
  id: string;
  name: string;
  code: string;
}

/** Result of a successful sign-in or refresh. */
export interface SessionGrant {
  accessToken: string;
  /** Epoch ms. */
  accessExpiresAt: number;
  refreshToken: string;
  user: AppUser;
  organization: Organization;
}

export interface DeviceSession {
  id: string;
  deviceId: string;
  name: string | null;
  platform: string | null;
  appVersion: string | null;
  signedInAt: string;
  lastActiveAt: string;
  expiresAt: string;
}

/** One-time authenticator setup material. Shown once; never stored or logged. */
export interface AuthenticatorEnrollment {
  secret: string;
  otpauthUri: string;
  /** Adapter-private state needed to confirm the setup (kept in memory only). */
  handle: unknown;
}

/** Normalised reasons a sign-in or session step fails, whatever the backend. */
export type AuthErrorCode =
  | 'invalid_credentials'
  | 'account_inactive'
  | 'mfa_required'
  | 'mfa_invalid'
  | 'mfa_setup_required'
  | 'mfa_setup_expired'
  | 'mfa_already_enabled'
  | 'no_app_access'
  | 'session_ended'
  | 'unsupported_app_version';

export class AuthError extends Error {
  constructor(
    public readonly code: AuthErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

// ---------- Doctor app (4.2, 4.3) ----------

export type Gender = 'MALE' | 'FEMALE' | 'OTHER';
export type ResultFlag = 'NORMAL' | 'LOW' | 'HIGH' | 'CRITICAL_LOW' | 'CRITICAL_HIGH';
/** Why this doctor may open the patient: treating doctor, care team, or emergency (break-glass) access. */
/** Why this doctor may open the patient. critical_result: they were sent a critical result on this visit. */
export type PatientRelation = 'treating' | 'care_team' | 'critical_result' | 'break_glass';

export interface DoctorProfile {
  id: string;
  name: string;
  branchName: string | null;
  departmentName: string | null;
  /** The hospital's IANA timezone and today's business date there. */
  timeZone: string;
  businessDate: string;
}

/** A patient visit as it appears in lists and search. */
export interface PatientRow {
  visitId: string;
  patientId: string;
  name: string;
  /** UHID / MRN. */
  mrn: string;
  ipNumber: string | null;
  visitNumber: string | null;
  type: 'OPD' | 'IPD';
  status: 'ACTIVE' | 'CLOSED';
  age: number | null;
  gender: Gender | null;
  ward: string | null;
  bed: string | null;
  room: string | null;
  admittedAt: string;
  dischargedAt: string | null;
  dayOfStay: number;
  diagnosis: string | null;
  payer: string;
  allergies: string | null;
  treatingDoctor: string;
  relation: PatientRelation;
}

export interface Counter {
  value: number | null;
  /** The same weekday last week (null when not compared). */
  compareValue: number | null;
  /** Why the figure is missing, if it is. */
  unavailable: string | null;
}

export interface CriticalResult {
  id: string;
  visitId: string | null;
  patientName: string;
  bed: string | null;
  test: string;
  value: string | null;
  unit: string | null;
  flag: ResultFlag | null;
  normalRange: string | null;
  at: string;
  /** The alert to open (acknowledge / pass on). Missing on servers before 4.4. */
  alertId?: string;
  /** 0 sent, 1 second alert, 2 head of department, 3 duty doctor and medical director. */
  level?: number;
  minutesOpen?: number;
  assignedToMe?: boolean;
}

export type CriticalStatus = 'OPEN' | 'ACKNOWLEDGED' | 'WITHDRAWN';
export type CriticalAckKind = 'ACTING' | 'KNOWN_EXPECTED';

/** A critical result sent to this doctor (DA-CRIT-01..03). */
export interface CriticalAlert {
  id: string;
  visitId: string | null;
  patientName: string;
  mrn: string | null;
  age: number | null;
  gender: Gender | null;
  ward: string | null;
  bed: string | null;
  diagnosis: string | null;
  inEr: boolean;
  test: string;
  value: string;
  unit: string | null;
  flag: ResultFlag;
  normalRange: string | null;
  releasedAt: string;
  status: CriticalStatus;
  level: number;
  assignedTo: { id: string; name: string };
  assignedToMe: boolean;
  /** TREATING, ON_CALL (treating doctor off duty) or REASSIGNED. */
  routedAs: string;
  nextEscalationAt: string | null;
  acknowledged: { by: string; byMe: boolean; at: string; kind: CriticalAckKind; note: string | null } | null;
  /** Minutes from release to acknowledgement, or to now while open. */
  minutesOpen: number;
}

export interface CriticalAlerts {
  asOf: string;
  alerts: CriticalAlert[];
}

export interface CriticalTimelineEvent {
  id: string;
  /** RELEASED, NOTIFIED, PUSH_SENT, PUSH_FAILED, CALL_DUE, ESCALATED, ACKNOWLEDGED, REASSIGNED, VALUE_CHANGED, WITHDRAWN, NO_RECIPIENT */
  kind: string;
  label: string;
  level: number;
  at: string;
  /** Who it was sent to (NOTIFIED, PUSH_*, CALL_DUE, REASSIGNED). */
  person: string | null;
  /** Who did it (ACKNOWLEDGED, REASSIGNED). */
  by: string | null;
  note: string | null;
}

export interface CriticalAlertDetail extends CriticalAlert {
  /** Earlier values of the same test for this patient, newest first. */
  previous: { value: string; flag: ResultFlag | null; at: string }[];
  canAct: boolean;
  escalation: { secondPushMinutes: number; seniorMinutes: number; dutyDoctorMinutes: number };
  timeline: CriticalTimelineEvent[];
}

export interface DoctorOption {
  id: string;
  name: string;
  department: string | null;
  onDuty: boolean;
  /** What they set in the app (servers before 4.20 leave it out). */
  status?: DoctorStatusKind | null;
}

// ---------------------------------------------------------------- status, on call, alerts (4.2, 4.17, 4.20)

export type DoctorStatusKind = 'IN_OPD' | 'AVAILABLE' | 'IN_PROCEDURE' | 'DND' | 'OFF_DUTY';

export interface MyStatus {
  status: DoctorStatusKind | null;
  label: string;
  detail: string;
  note: string | null;
  updatedAt: string | null;
  options: { key: DoctorStatusKind; label: string; detail: string }[];
}

export interface OnCallDoctor {
  id: string;
  name: string;
  mobile: string | null;
  specialization: string | null;
  slot: 'MORNING' | 'EVENING' | 'NIGHT';
  /** When this shift ends. */
  until: string;
  status: DoctorStatusKind | null;
  statusLabel: string | null;
}

export interface OnCallNow {
  asOf: string;
  departments: { department: string; doctors: OnCallDoctor[] }[];
}

export type AlertLevel = 'URGENT' | 'FYI' | 'OFF';

export interface AlertSettings {
  categories: { key: string; label: string; detail: string | null; level: AlertLevel; defaultLevel: AlertLevel; locked: boolean }[];
  /** Hospital time, "HH:MM". */
  quietHours: { enabled: boolean; start: string; end: string; activeNow: boolean };
  /** While on a rostered shift, Urgent alerts ring in quiet hours too. */
  onCallRings: boolean;
  onCallNow: boolean;
  /** Alerts waiting for quiet hours or a procedure to end. */
  held: number;
  timeZone: string;
}

export interface AlertSettingsChange {
  levels?: Record<string, AlertLevel>;
  quietHours?: { enabled: boolean; start: string; end: string };
  onCallRings?: boolean;
}

/** One alert sent to me and how it reached me. */
export interface SentAlert {
  id: string;
  category: string;
  label: string;
  visitId: string | null;
  tab: string | null;
  patientName: string | null;
  /** URGENT rang, FYI silent, HELD waiting, INBOX not pushed, FAILED not delivered. */
  delivery: 'URGENT' | 'FYI' | 'HELD' | 'INBOX' | 'FAILED';
  heldUntil: string | null;
  at: string;
  deliveredAt: string | null;
  error: string | null;
}

export interface ResultAfterDischarge {
  id: string;
  visitId: string;
  patientName: string;
  test: string;
  value: string | null;
  unit: string | null;
  flag: ResultFlag | null;
  at: string;
  dischargedAt: string;
}

export interface DoctorHome {
  asOf: string;
  businessDate: string;
  /** When the summary figures (OP, admissions, billing) were last brought up to date. */
  figuresRefreshedAt: string | null;
  counters: { opSeen: Counter; ipUnderMe: Counter; admitted: Counter; discharged: Counter; billed: Counter };
  needsAttention: { criticalResults: CriticalResult[]; resultsAfterDischarge: ResultAfterDischarge[] };
  /** Counts behind the Home tiles. Missing on older servers; a part that failed is null. */
  work?: WorkSummary;
}

export interface WorkSummary {
  er: { open: number; waiting: number; longestWaitMinutes: number | null } | null;
  ot: { today: number; nextAt: string | null; upcoming: number } | null;
  opd: OpdCounts | null;
  pendingResults: { count: number; afterDischarge: number } | null;
  dischargesToday: number | null;
}

// ---------------------------------------------------------------- working day

export type ErTriage = 'RESUSCITATION' | 'EMERGENT' | 'URGENT' | 'LESS_URGENT' | 'NON_URGENT';
export type ErStatus = 'WAITING' | 'IN_TREATMENT' | 'ADMITTED' | 'DISCHARGED' | 'LEFT_WITHOUT_TREATMENT';

/** An ER case assigned to me. */
export interface ErCase {
  id: string;
  caseNumber: string;
  name: string;
  mrn: string;
  age: number | null;
  gender: Gender | null;
  complaint: string;
  triage: ErTriage | null;
  bay: string | null;
  status: ErStatus;
  open: boolean;
  arrivedAt: string;
  closedAt: string | null;
  waitingMinutes: number | null;
  /** The admission this ER case became, if any (opens the ward record). */
  visitId: string | null;
}

export interface ErCases {
  asOf: string;
  cases: ErCase[];
}

export interface OtCheck {
  key: string;
  label: string;
  done: boolean;
}

/** An OT booking where I am the treating doctor or a surgeon. */
export interface OtBooking {
  id: string;
  bookingNumber: string;
  at: string;
  endsAt: string;
  durationMinutes: number;
  today: boolean;
  procedure: string;
  theatre: string;
  location: string | null;
  /** Patient bed when the case is an in-patient. */
  bed: string | null;
  /** I am the operating surgeon (or treating doctor when no surgeon is set). */
  mine: boolean;
  /** Primary surgeon name. */
  surgeon: string | null;
  name: string;
  mrn: string | null;
  age: number | null;
  gender: Gender | null;
  visitId: string | null;
  diagnosis: string | null;
  emergency: boolean;
  requestType: string;
  anesthesiaType: string | null;
  bloodGroup: string | null;
  infective: boolean;
  standby: boolean;
  remarks: string | null;
  stage: 'booked' | 'in_theatre' | 'in_operation' | 'past';
  checks: OtCheck[];
  team: { role: string; name: string }[];
}

export interface OtList {
  asOf: string;
  businessDate: string;
  bookings: OtBooking[];
}

export interface OpdCounts {
  waiting: number;
  booked: number;
  seen: number;
  noShow: number;
}

export interface OpdPatient {
  id: string;
  kind: 'appointment' | 'walk_in';
  at: string;
  arrivedAt: string | null;
  name: string;
  mrn: string;
  age: number | null;
  gender: Gender | null;
  complaint: string | null;
  status: 'booked' | 'waiting' | 'seen' | 'no_show';
  visitId: string | null;
}

export interface OpdToday {
  asOf: string;
  businessDate: string;
  counts: OpdCounts;
  patients: OpdPatient[];
}

export interface PendingOrder {
  id: string;
  orderedAt: string;
  sampleTakenAt: string | null;
  status: string;
  stage: string;
  tests: string[];
  name: string;
  mrn: string;
  visitId: string | null;
  bed: string | null;
  afterDischarge: boolean;
  waitingMinutes: number;
}

export interface PendingResults {
  asOf: string;
  orders: PendingOrder[];
}

export interface DischargesToday {
  asOf: string;
  businessDate: string;
  patients: PatientRow[];
}

/** Calendar: one day of my work. */
export interface DayView {
  asOf: string;
  date: string;
  today: string;
  kind: 'past' | 'today' | 'future';
  opd: { counts: OpdCounts; patients: OpdPatient[] };
  admissions: PatientRow[];
  discharges: PatientRow[];
  ot: OtBooking[];
  /** What was billed under me that day, by service line (past days and today). */
  billed: { total: number | null; breakdown: { key: string; value: number | null }[]; unavailable: string | null } | null;
}

// ---------------------------------------------------------------- my performance

export type PerformancePeriod = 'day' | 'week' | 'month' | 'quarter' | 'year';
export type PerformanceMetric = 'opd' | 'walkins' | 'appointments' | 'admissions' | 'discharges' | 'inpatients' | 'bedDays' | 'averageStay' | 'surgeries' | 'er' | 'billed';

export interface PerformanceFigure {
  /** count, percent, days, or inr (rupees). */
  unit: string;
  value: number | null;
  compareValue: number | null;
  unavailable: string | null;
  series: { key: string; value: number | null }[];
  compareSeries: { key: string; value: number | null }[];
  breakdown: { key: string; value: number | null; compareValue: number | null }[];
}

export interface Performance {
  asOf: string;
  period: PerformancePeriod;
  refreshedAt: string | null;
  /** Business dates (YYYY-MM-DD) of the period so far, and of the stretch it is compared with. */
  from: string | null;
  to: string | null;
  compareFrom: string | null;
  compareTo: string | null;
  granularity: 'hour' | 'day' | 'week' | 'month' | null;
  metrics: Record<PerformanceMetric, PerformanceFigure>;
}

export type ChangeKind = 'lab' | 'radiology' | 'vitals' | 'admission' | 'progress_note' | 'medicine';

export interface ChangeEvent {
  visitId: string;
  kind: ChangeKind;
  title: string;
  detail: string | null;
  severity: 'critical' | 'abnormal' | 'info';
  at: string;
}

export interface Changes {
  since: string;
  asOf: string;
  events: ChangeEvent[];
}

export interface VitalsRow {
  id: string;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  pulse: number | null;
  temperatureC: number | null;
  spo2: number | null;
  weightKg: number | null;
  recordedAt: string;
}

export interface CaseSheet {
  historyOfPresentIllness: string | null;
  examinationFindings: string | null;
  diagnosis: string | null;
  treatmentPlan: string | null;
}

export interface RecordSummary extends PatientRow {
  chiefComplaint: string | null;
  chronicConditions: string | null;
  bloodGroup: string | null;
  careTeam: { name: string; role: string }[];
  caseSheet: (CaseSheet & { updatedAt: string; doctorName: string }) | null;
  latestVitals: VitalsRow | null;
  /** False once the visit is closed: notes and the case sheet are read-only. */
  editable: boolean;
}

export interface LabPoint {
  value: string | null;
  numeric: number | null;
  flag: ResultFlag | null;
  at: string;
  orderId: string;
}

export interface LabTest {
  key: string;
  name: string;
  unit: string | null;
  normalRange: string | null;
  /** Oldest first. */
  points: LabPoint[];
}

export interface Labs {
  tests: LabTest[];
  pending: { orderId: string; test: string; orderedAt: string; daysPending: number }[];
}

export interface RadiologyStudy {
  id: string;
  studyNumber: string;
  modality: string;
  bodyPart: string;
  title: string | null;
  status: string;
  orderedAt: string;
  reportedAt: string | null;
  findings: string | null;
  impression: string | null;
  imageCount: number;
}

export interface MedicineDose {
  date: string;
  slot: 'MORNING' | 'AFTERNOON' | 'EVENING' | 'NIGHT';
  status: 'GIVEN' | 'MISSED' | 'HELD';
  note: string | null;
  recordedAt: string;
  by: string;
}

export interface Medicine {
  id: string;
  drugName: string;
  dosage: string;
  frequency: string;
  durationDays: number;
  instructions: string | null;
  startedAt: string;
  given: number;
  missed: number;
  held: number;
  /** Newest first. */
  doses: MedicineDose[];
}

export interface Medicines {
  prescribedBy: string | null;
  items: Medicine[];
}

export interface ProgressNote {
  id: string;
  code: string;
  note: string | null;
  at: string;
  doctors: string[];
}

export interface PatientDocument {
  id: string;
  title: string;
  category: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  uploadedBy: string;
}

export interface PreviousVisit {
  visitId: string;
  type: 'OPD' | 'IPD';
  number: string | null;
  startedAt: string;
  endedAt: string | null;
  doctorName: string;
  chiefComplaint: string | null;
  caseSheet: CaseSheet | null;
  lastVitals: VitalsRow | null;
}

/** A patient outside my care, found for emergency (break-glass) access. */
export interface EmergencyMatch {
  visitId: string;
  name: string;
  mrn: string;
  ipNumber: string | null;
  ward: string | null;
  bed: string | null;
  treatingDoctor: string;
}

export interface BackendCapabilities {
  /** Authenticated users can list and sign out their own devices. */
  deviceList: boolean;
  /** The app can set up an authenticator for a user who has none. */
  authenticatorEnrollment: boolean;
  /** Critical results can be acknowledged and passed on in the app (4.4). */
  criticalWorkflow: boolean;
  /** The phone can be registered for push alerts. */
  pushAlerts: boolean;
  /** My status, on call now and alert settings (4.2, 4.17, 4.20). */
  statusAndAlerts: boolean;
}

export interface Backend {
  id: string;
  /** Product name shown in messages, e.g. "MedVel". */
  displayName: string;
  capabilities: BackendCapabilities;
  /** How the organization code is labelled on the sign-in form. */
  organizationLabel: string;

  signIn(credentials: Credentials, device: DeviceIdentity, oneTimeCode?: string): Promise<SessionGrant>;
  refresh(refreshToken: string, device: DeviceIdentity): Promise<SessionGrant>;
  /** Revokes the session server-side. Must work even if the access token has expired. */
  signOut(refreshToken: string): Promise<void>;
  beginAuthenticatorEnrollment(credentials: Credentials, assertAccess: (user: AppUser) => void): Promise<AuthenticatorEnrollment>;
  confirmAuthenticatorEnrollment(enrollment: AuthenticatorEnrollment, code: string): Promise<void>;

  /** DA-AUTH-01: only accounts given doctor-app access (a UX gate; the API still authorizes every call). */
  hasAppAccess(user: AppUser): boolean;

  listMyDevices(): Promise<DeviceSession[]>;
  revokeMyDevice(sessionId: string): Promise<void>;

  getProfile(): Promise<DoctorProfile>;
  getHome(): Promise<DoctorHome>;
  /** What is new on my open patients since this time (the backend caps how far back). */
  getChanges(since: string): Promise<Changes>;
  listMyInpatients(): Promise<PatientRow[]>;
  /** My own figures for a period, compared with the previous one. */
  getPerformance(period: PerformancePeriod): Promise<Performance>;
  /** ER cases assigned to me (open, and closed today). */
  listMyErCases(): Promise<ErCases>;
  /** My OT bookings, today and the next days. */
  listMyOtBookings(): Promise<OtList>;
  /** Today's OPD queue: appointments and walk-ins. */
  getOpdToday(): Promise<OpdToday>;
  /** Lab orders not yet reported on my patients. */
  listPendingResults(): Promise<PendingResults>;
  /** My in-patients discharged today. */
  listDischargesToday(): Promise<DischargesToday>;
  /** Calendar: one day of my work (YYYY-MM-DD, hospital time). */
  getDay(date: string): Promise<DayView>;
  searchPatients(query: string): Promise<PatientRow[]>;

  getRecord(visitId: string): Promise<RecordSummary>;
  getVitals(visitId: string): Promise<VitalsRow[]>;
  getLabs(visitId: string): Promise<Labs>;
  getRadiology(visitId: string): Promise<RadiologyStudy[]>;
  getMedicines(visitId: string): Promise<Medicines>;
  getProgressNotes(visitId: string): Promise<ProgressNote[]>;
  getDocuments(visitId: string): Promise<PatientDocument[]>;
  getPreviousVisits(visitId: string): Promise<PreviousVisit[]>;
  /** Address and headers to open a document file (the caller adds the access token). */
  documentFilePath(documentId: string): string;

  saveCaseSheet(visitId: string, sheet: Partial<Record<keyof CaseSheet, string>>): Promise<void>;
  addProgressNote(visitId: string, note: string): Promise<void>;
  /** Admitted patients outside my care, minimal details only, to open with emergency access. Logged. */
  emergencySearch(query: string): Promise<EmergencyMatch[]>;
  /** Emergency access to a patient not under this doctor: reason required, time-limited, logged. */
  openBreakGlass(visitId: string, reason: string): Promise<{ expiresAt: string }>;

  /** Critical results sent to me: open first, then the last 48 hours. */
  listCriticalResults(): Promise<CriticalAlerts>;
  /** One critical result with earlier values and who was told when. Opening it is logged. */
  getCriticalResult(alertId: string): Promise<CriticalAlertDetail>;
  /** Stops the escalation. KNOWN_EXPECTED needs a reason and quietens repeats of the same test for 24 hours. */
  acknowledgeCriticalResult(alertId: string, kind: CriticalAckKind, note?: string): Promise<CriticalAlertDetail>;
  /** "Not my patient": passes it to another doctor and restarts the clock. */
  reassignCriticalResult(alertId: string, toDoctorId: string, reason: string): Promise<CriticalAlertDetail>;
  /** Doctors to pass a result to, on duty first. */
  listDoctors(query: string): Promise<DoctorOption[]>;
  /** Registers this phone's push token for alerts (tied to the signed-in session). */
  registerPushDevice(deviceId: string, platform: 'android' | 'ios', token: string): Promise<void>;
  unregisterPushDevice(deviceId: string): Promise<void>;

  getMyStatus(): Promise<MyStatus>;
  /** Colleagues see it; it also decides how alerts reach me. */
  setMyStatus(status: DoctorStatusKind, note?: string | null): Promise<MyStatus>;
  /** Doctors on a rostered shift now, by department. */
  getOnCallNow(): Promise<OnCallNow>;
  getAlertSettings(): Promise<AlertSettings>;
  saveAlertSettings(change: AlertSettingsChange): Promise<AlertSettings>;
  /** The last alerts sent to me and how each was delivered. */
  listMyAlerts(): Promise<SentAlert[]>;
}
