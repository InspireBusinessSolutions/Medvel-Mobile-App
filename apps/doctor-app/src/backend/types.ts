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
export type PatientRelation = 'treating' | 'care_team' | 'consultation' | 'handed_over' | 'break_glass';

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
export interface PatientRow extends NewsFields {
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
  /** Paid by a company, insurer or scheme. */
  insured?: boolean;
  insurer?: string | null;
  preAuthorizationStatus?: string | null;
  preAuthorizationReference?: string | null;
  preAuthorizedAmount?: number | null;
  runningBill?: number | null;
  openInsuranceQueries?: number;
  allergies: string | null;
  treatingDoctor: string;
  relation: PatientRelation;
}

/** The early-warning score (NEWS2) as it stands on a list row. */
export interface NewsFields {
  newsScore?: number | null;
  /** False: a sign was not recorded, so the score is at least this. */
  newsComplete?: boolean;
  newsPreviousScore?: number | null;
  /** SpO₂ scored on scale 2, for long-term low oxygen. */
  newsScale2?: boolean;
  /** Why NEWS2 is not used for this patient. */
  news2ExcludedReason?: 'CHILD' | 'PREGNANCY' | null;
  vitalsRecordedAt?: string | null;
  /** No vitals for more than 8 hours. */
  vitalsOverdue?: boolean;
}

/** NEWS2 with the points of each sign. */
export interface NewsSummary {
  score: number | null;
  complete: boolean;
  previousScore: number | null;
  observedAt: string | null;
  parts: { sign: string; label: string; value: string; points: number }[];
  /** Signs the newest vitals lack. */
  missing: string[];
  scale2: boolean;
  excluded: 'CHILD' | 'PREGNANCY' | null;
  vitalsRecordedAt: string | null;
  vitalsOverdue: boolean;
}

export interface NewsSettingsInput {
  scale2?: boolean;
  excludedReason?: 'PREGNANCY' | null;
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
  /** 0 at release, 1 second alert, 2 seniors, 3 duty doctor and medical director. */
  level?: number;
  minutesOpen?: number;
}

/** One critical result: what the doctor needs to act on it, and everything that happened. */
export interface CriticalResultDetail {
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
  flag: ResultFlag | null;
  normalRange: string | null;
  releasedAt: string;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'WITHDRAWN';
  /** 0 at release, 1 second alert, 2 seniors, 3 duty doctor and medical director. */
  level: number;
  nextEscalationAt: string | null;
  assignedTo: { id: string; name: string };
  assignedToMe: boolean;
  acknowledged: { by: string; byMe: boolean; at: string; kind: 'ACTING' | 'KNOWN_EXPECTED'; note: string | null } | null;
  canAct: boolean;
  /** I passed it to another doctor: it waits for them now. */
  passedOn: boolean;
  /** Earlier values of the same test, newest first. */
  previous: { value: string; flag: ResultFlag | null; at: string }[];
  timeline: AlertStep[];
}

/** Critical results sent to me: open ones, then the last 48 hours. */
export interface CriticalResultList {
  asOf: string;
  /** minutesOpen: from release to the answer, or to now while open. */
  alerts: (Omit<CriticalResultDetail, 'canAct' | 'previous' | 'timeline'> & { minutesOpen: number })[];
}

/** One step in the log of an alert. */
export interface AlertStep {
  id: string;
  label: string;
  at: string;
  person: string | null;
  by: string | null;
  note: string | null;
}

/** A doctor to pass a critical result to; those on duty come first. */
export interface ReassignDoctor {
  id: string;
  name: string;
  department: string | null;
  onDuty: boolean;
  offDuty: boolean;
}

export interface ResultAfterDischarge {
  id: string;
  /** Null for an ER patient who was sent home. */
  visitId: string | null;
  mrn?: string | null;
  contactPhone?: string | null;
  critical?: boolean;
  /** The value before the lab corrected it. */
  previousValue?: string | null;
  fromEr?: boolean;
  patientName: string;
  test: string;
  value: string | null;
  unit: string | null;
  flag: ResultFlag | null;
  at: string;
  dischargedAt: string;
  /** Missing on older servers, which send lab results only. */
  kind?: 'lab' | 'radiology';
}

export type ConsultUrgency = 'ROUTINE' | 'URGENT' | 'EMERGENCY';
export type ConsultStatus = 'REQUESTED' | 'SEEN' | 'OPINION_ADDED' | 'CLOSED';

export interface ConsultRequestAttention {
  id: string;
  visitId: string | null;
  patientName: string;
  department: string;
  urgency: ConsultUrgency;
  at: string;
  dueAt: string | null;
  question?: string;
  status?: ConsultStatus;
  /** I am asked to take over the care of the patient. */
  transfer?: boolean;
  /** Not seen in time. */
  late?: boolean;
}

/** An answer to a consult or transfer I asked for. */
export interface ConsultAnswerAttention {
  id: string;
  visitId: string | null;
  patientName: string;
  department: string;
  doctorName: string | null;
  declined: boolean;
  at: string;
}

export interface ConsultRequest {
  id: string;
  visitId: string | null;
  patientName: string;
  ward: string | null;
  bed: string | null;
  department: string;
  /** Null while a department request has not been taken by anyone. */
  doctorId: string | null;
  doctorName: string | null;
  requestedById: string;
  requestedByName: string;
  requestedByDepartment: string | null;
  question: string;
  urgency: ConsultUrgency;
  status: ConsultStatus;
  transfer: boolean;
  direction: 'to_me' | 'by_me' | 'other';
  /** Sent to several doctors: one of them has to take it. */
  mustTake: boolean;
  requestedAt: string;
  dueAt: string | null;
  late: boolean;
  seenAt: string | null;
  opinion: string | null;
  opinionAt: string | null;
  acceptedAt: string | null;
  declinedAt: string | null;
  declineReason: string | null;
  closedAt: string | null;
  escalatedAt: string | null;
  seenMinutes: number | null;
  opinionMinutes: number | null;
  elapsedMinutes: number;
  /** Asked from the ER: there "seen" on the request means that I am attending. */
  erCaseId?: string | null;
  er?: { caseNumber: string; bay: string | null; triage: ErTriage | null; status: ErStatus } | null;
  /** ER only: when the patient was seen, and how long after the request. */
  patientSeenAt?: string | null;
  patientSeenMinutes?: number | null;
}

export type ConsultStepKind = 'REQUESTED' | 'NOTIFIED' | 'PUSH_FAILED' | 'SEEN' | 'ESCALATED' | 'NO_RECIPIENT' | 'OPINION' | 'ACCEPTED' | 'DECLINED' | 'CLOSED' | 'PATIENT_SEEN';
export interface ConsultDetail extends ConsultRequest {
  steps: { id: string; kind: ConsultStepKind; at: string; person: string | null; by: string | null; note: string | null }[];
}
export interface ConsultTargets {
  departments: { id: string; name: string; onDuty: string[]; head: string | null }[];
  doctors: { id: string; name: string; department: string | null; onDuty: boolean }[];
}
/** Exactly one of doctorId and departmentId, and one of visitId and erCaseId. */
export interface NewConsult { visitId?: string; erCaseId?: string; doctorId?: string; departmentId?: string; question: string; urgency: ConsultUrgency; transfer: boolean }
/** How fast I see and answer consults (DA-REF-06). */
export interface ConsultMetrics {
  days: number;
  received: number;
  seen: number;
  waiting: number;
  takenByOthers: number;
  medianMinutes: number | null;
  averageMinutes: number | null;
  medianOpinionMinutes: number | null;
  inTimePercent: number | null;
  byUrgency: { urgency: ConsultUrgency; limitMinutes: number | null; count: number; inTime: number | null; medianMinutes: number | null }[];
}

/** Who sent this patient in (DA-REF-05). */
export interface ReferralSource { id: string; source: string | null; externalDoctor: string | null; phone: string | null; address: string | null; referredTo: string | null; type: string | null; remarks: string | null }

export type ReferrerChannel = 'SMS' | 'WHATSAPP' | 'EMAIL';
/** One referring doctor who is kept informed about this patient, with every update sent and every opening. */
export interface ReferrerLink {
  id: string;
  recipientName: string;
  recipientPhone: string;
  recipientEmail: string | null;
  deliveryChannel: ReferrerChannel;
  sections: string[];
  consentGivenAt: string;
  consentEvidence: string | null;
  consentRecordedBy: string | null;
  fullRecordRequested: boolean;
  fullRecordApprovedAt: string | null;
  fullRecordApprovedBy: string | null;
  revokedAt: string | null;
  /** No more updates follow: the discharge summary went out. */
  finished: boolean;
  createdAt: string;
  messages: { id: string; title: string; status: 'PENDING' | 'SENT' | 'FAILED'; sentAt: string | null; expiresAt: string | null; expired: boolean; error: string | null; views: number }[];
  views: number;
  lastViewedAt: string | null;
  accesses: { id: string; event: string; at: string; ipAddress: string | null; update: string | null }[];
}
export interface ReferrerLinks {
  links: ReferrerLink[];
  policy: { sections: string[]; linkLifetimeHours: number; fullRecordEnabled: boolean };
  /** `missing`: why this channel cannot be used at this hospital yet. */
  channels: { channel: ReferrerChannel; missing: string | null }[];
  contacts: { referralId: string; name: string; phone: string | null; source: string | null }[];
  /** Only the treating doctor sends, revokes and approves. */
  canManage: boolean;
}
export interface NewReferrerLink { referralId?: string; recipientName: string; phone: string; email?: string; channel: ReferrerChannel; consentGiven: true; consentEvidence: string; fullRecordRequested: boolean }

export interface InsuranceQueryAttention {
  id: string;
  visitId: string | null;
  patientName: string;
  bed: string | null;
  insurer: string | null;
  dueAt: string;
  at: string;
  question?: string;
  overdue?: boolean;
}

export interface InsuranceQuery {
  id: string;
  visitId: string | null;
  patientId: string | null;
  patientName: string;
  mrn: string | null;
  ipNumber: string | null;
  bed: string | null;
  ward: string | null;
  discharged: boolean;
  insurer: string | null;
  preAuthorizationStatus: string | null;
  preAuthorizationReference: string | null;
  preAuthorizedAmount: number | null;
  doctorId: string;
  doctorName: string;
  subject: string | null;
  question: string;
  answer: string | null;
  answeredAt: string | null;
  diagnosis: string | null;
  daysInHospital: number | null;
  dueAt: string;
  receivedAt: string;
  seenAt: string | null;
  status: 'OPEN' | 'ANSWERED';
  overdue: boolean;
  responseMinutes: number | null;
}
export type InsuranceReportKind = 'lab' | 'radiology' | 'document';
export interface QueryFile { id: string; title: string; fileName: string; mimeType: string }
export interface InsuranceQueryDetail extends InsuranceQuery {
  queryAttachments: QueryFile[];
  answerAttachments: QueryFile[];
  keyResults: { test: string; value: string | null; flag: string | null; at: string | null }[];
  /** Reports of this stay that can go with the answer. */
  reports: { kind: InsuranceReportKind; id: string; title: string; at: string }[];
}

export interface FollowUpAttention {
  id: string;
  visitId: string | null;
  patientName: string;
  dueDate: string;
  status: 'DUE' | 'MISSED' | 'FLAGGED';
  /** Why the patient needs a look. */
  reason?: string | null;
  /** What the server calls this item when it is marked read: a new flag is a new item. */
  key?: string;
}

export interface DoctorHome {
  asOf: string;
  businessDate: string;
  /** When the summary figures (OP, admissions, billing) were last brought up to date. */
  figuresRefreshedAt: string | null;
  counters: { opSeen: Counter; ipUnderMe: Counter; admitted: Counter; discharged: Counter; billed: Counter };
  needsAttention: {
    criticalResults: CriticalResult[];
    newsAlerts?: NewsScoreAlert[];
    resultsAfterDischarge: ResultAfterDischarge[];
    consultRequests?: ConsultRequestAttention[];
    consultAnswers?: ConsultAnswerAttention[];
    insuranceQueries?: InsuranceQueryAttention[];
    flaggedFollowUps?: FollowUpAttention[];
  };
  /** Counts behind the Home tiles. Missing on older servers; a part that failed is null. */
  work?: WorkSummary;
}

export interface NewsScoreAlert {
  id: string;
  visitId: string | null;
  erCaseId?: string | null;
  patientName: string;
  mrn?: string | null;
  age?: number | null;
  gender?: Gender | null;
  ward: string | null;
  bed: string | null;
  diagnosis?: string | null;
  inEr?: boolean;
  score: number;
  /** False: the score is at least this, a sign was not recorded. */
  complete?: boolean;
  previousScore: number | null;
  reason: string;
  urgent: boolean;
  escalationTarget?: string | null;
  /** False when the hospital has set no rapid-response team. */
  rapidTeamTold?: boolean;
  at: string;
}

/** One early-warning alert, on its own screen. */
export interface NewsAlertDetail extends NewsScoreAlert {
  status: 'OPEN' | 'ACKNOWLEDGED' | 'CLOSED';
  /** 0 when raised, 1 second alert, 2 seniors, 3 duty doctor and medical director. Only urgent alerts go up. */
  level: number;
  nextEscalationAt: string | null;
  assignedTo: { id: string; name: string } | null;
  assignedToMe: boolean;
  acknowledged: { by: string; byMe: boolean; at: string; note: string | null } | null;
  canAct: boolean;
  canChangeSettings: boolean;
  /** The score now, which may differ from the score that raised the alert. */
  now: NewsSummary | null;
  /** Scores of this stay, oldest first. */
  history: { score: number; complete: boolean; at: string }[];
  timeline: AlertStep[];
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
export type ErStatus = 'WAITING' | 'IN_TREATMENT' | 'ADMITTED' | 'DISCHARGED' | 'REFERRED' | 'LEFT_WITHOUT_TREATMENT';
/** Where the patient stands, for the list. */
export type ErPhase = 'waiting' | 'under_treatment' | 'for_admission' | 'admitted' | 'discharged' | 'referred' | 'left';
/** Why this case is on my list. */
export type ErWhy = 'mine' | 'consult' | 'admission' | 'department' | 'unassigned' | 'seen';

/** An ER case of mine or of my department. */
export interface ErCase extends NewsFields {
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
  phase: ErPhase;
  /** Until now, or until the case was closed. */
  minutesInEr: number;
  doctorId: string | null;
  doctorName: string | null;
  why: ErWhy;
  /** My own open consult on this case. */
  consultId: string | null;
  consultWaiting: boolean;
  openConsults: number;
  /** Set while the patient waits to be admitted. */
  admission: { at: string | null; doctorId: string | null; doctorName: string | null; ward: string | null; remarks: string | null; askedOfMe: boolean } | null;
}

export type ErVitalsRow = Omit<VitalsRow, 'weightKg'>;
export const ER_NOTE_TYPES = ['Emergency', 'Normal', 'Normal Revisit', 'Tele-Consultation'] as const;
export type ErNoteType = (typeof ER_NOTE_TYPES)[number];

export interface ErCaseDetail extends ErCase {
  triagedAt: string | null;
  /** Newest first. */
  vitals: ErVitalsRow[];
  doctorNotes: { id: string; code: string; type: string; text: string | null; by: string | null; at: string }[];
  nurseNotes: { id: string; number: string; text: string; by: string | null; at: string; important: boolean }[];
  consults: ConsultRequest[];
  outcome: string | null;
}

export interface ErCases {
  asOf: string;
  cases: ErCase[];
}

export type OtItem = 'CONSENT' | 'PRE_OP_TESTS' | 'BLOOD' | 'ANAESTHESIA';
export interface OtCheck {
  key: OtItem;
  label: string;
  state: 'DONE' | 'NOT_NEEDED' | 'MISSING';
  done: boolean;
  /** Ticked by hand, so it can be taken back. */
  ticked: boolean;
  /** Who ticked it, or the record that shows it. */
  source: string | null;
  at: string | null;
  note: string | null;
}

/** An operation where I operate, give the anaesthetic or treat the patient. */
export interface OtBooking {
  id: string;
  bookingNumber: string;
  at: string;
  endsAt: string;
  durationMinutes: number;
  /** The hospital's date, YYYY-MM-DD. */
  date: string;
  today: boolean;
  procedure: string;
  theatre: string;
  location: string | null;
  ward: string | null;
  /** Patient bed when the case is an in-patient. */
  bed: string | null;
  myRole: 'surgeon' | 'anaesthetist' | 'treating' | null;
  /** I am the operating surgeon (or treating doctor when no surgeon is set). */
  mine: boolean;
  /** Primary surgeon name. */
  surgeon: string | null;
  anesthetist: string | null;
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
  equipmentRequired: string | null;
  remarks: string | null;
  /** past: the time is over and nothing was recorded. */
  stage: 'booked' | 'sent' | 'in_theatre' | 'in_operation' | 'done' | 'past';
  checks: OtCheck[];
  /** Labels still to do before the operation. */
  missing: string[];
  sentAt: string | null;
  sentBy: string | null;
  inTheatreAt: string | null;
  sendBy: string;
  lateToSend: boolean;
  hasNotes: boolean;
  team: { role: string; name: string }[];
}

export interface OperationNotes {
  operationNumber: string;
  from: string | null;
  to: string | null;
  postOperativeDiagnosis: string | null;
  sections: { title: string; text: string }[];
  bloodLost: string | null;
  anesthesiaType: string | null;
  mopCount: string | null;
  planChanged: string | null;
  writtenBy: string | null;
  updatedAt: string;
  approvedAt: string | null;
  approvedBy: string | null;
  files: OtFile[];
}
export interface OtFile { id: string; kind: string; name: string; mimeType: string }
export interface OtBookingDetail extends OtBooking { operationNotes: OperationNotes | null }

export interface OtList {
  asOf: string;
  businessDate: string;
  bookings: OtBooking[];
}

export interface OpdCounts {
  waiting: number;
  withDoctor: number;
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
  status: 'booked' | 'waiting' | 'with_doctor' | 'seen' | 'no_show';
  /** Booked as a review, or back within 30 days. */
  visitKind: 'NEW' | 'FOLLOW_UP';
  mode: 'IN_PERSON' | 'TELE';
  /** Null until the patient has arrived. */
  queue: OpdQueueInfo | null;
  /** Until the doctor saw them, or until now. */
  waitingMinutes: number | null;
  visitId: string | null;
}

export interface OpdQueueInfo {
  token: number;
  state: 'waiting' | 'called' | 'with_doctor' | 'done';
  calledAt: string | null;
  callCount: number;
  /** Was called and did not come. */
  noAnswer: boolean;
  startedAt: string | null;
  doneAt: string | null;
  vitalsDone: boolean;
  reports: { ready: number; total: number };
}
export type QueueAction = 'CALL' | 'IN' | 'NOT_HERE' | 'FINISH';
export interface RunningLateResult {
  minutes: number;
  told: number;
  noPhone: string[];
  /** Why nothing could be sent, when the hospital has no message service. */
  notSent: string | null;
}

export type HoursKind = 'OPD' | 'TELE' | 'ROUND';
export interface DoctorHour {
  kind: HoursKind;
  /** 0 is Sunday. */
  weekday: number;
  from: string;
  to: string;
  slotMinutes: number;
}
export interface TimeOff {
  id: string;
  kind: 'LEAVE' | 'BLOCK';
  startAt: string;
  endAt: string;
  from: string;
  to: string;
  reason: string | null;
}
export interface AffectedBooking {
  id: string;
  at: string;
  patientName: string;
  phone: string | null;
}
export interface Availability {
  hours: DoctorHour[];
  timeOff: TimeOff[];
  /** Appointments already booked that no longer fit. */
  affected?: AffectedBooking[];
}
export type NewTimeOff = { kind: 'LEAVE'; from: string; to: string; reason?: string } | { kind: 'BLOCK'; from: string; fromTime: string; toTime: string; reason?: string };

export interface OpdToday {
  asOf: string;
  businessDate: string;
  delay: { minutes: number; at: string; told: number; note: string | null } | null;
  counts: OpdCounts;
  patients: OpdPatient[];
}

export interface PendingOrder {
  id: string;
  kind?: 'LAB' | 'RADIOLOGY';
  orderedAt: string;
  sampleTakenAt: string | null;
  status: string;
  stage: string;
  tests: string[];
  name: string;
  mrn: string;
  visitId: string | null;
  ward?: string | null;
  bed: string | null;
  afterDischarge: boolean;
  waitingMinutes: number;
  /** Whole days since it was ordered. */
  daysPending?: number;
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

export type DischargeStepKey = 'DRAFT' | 'SIGN' | 'TPA_SENT' | 'TPA_APPROVAL' | 'PHARMACY' | 'BILL' | 'LEFT';
export interface DischargePlan {
  visitId: string;
  name: string;
  mrn: string;
  ward: string | null;
  bed: string | null;
  doctorId: string;
  doctor: string;
  payer: string;
  insured: boolean;
  plannedAt: string;
  left: boolean;
  /** `since` is null while a step waits for the one before it. */
  steps: { key: DischargeStepKey; state: 'done' | 'waiting' | 'blocked'; reason: string | null; detail: string | null; since: string | null; doneAt: string | null; minutes: number | null }[];
  current: DischargeStepKey | null;
  flags: string[];
  /** The ward's discharge request is approved. */
  approved: boolean;
}
export interface TeleRow {
  id: string;
  at: string;
  kind: 'VIDEO' | 'CHAT';
  patient: string;
  mrn: string;
  age: number | null;
  gender: Gender | null;
  phone: string | null;
  state: 'booked' | 'ready' | 'with_doctor' | 'ended' | 'no_show' | 'cancelled';
  /** The patient has the page open now. */
  here: boolean;
  joinedAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
  /** Null until the patient has answered the questions and agreed. */
  triage: { level: 'URGENT' | 'SOON' | 'ROUTINE'; reasons: string[]; problem: string | null; since: string | null } | null;
  fee: number;
  payment: 'NOT_NEEDED' | 'WAITING' | 'PAID' | 'REFUND_DUE' | 'REFUNDED';
  visitId: string | null;
  prescription: 'signed' | 'draft' | null;
}
export interface Teleconsult extends TeleRow {
  messages: { id: string; from: 'DOCTOR' | 'PATIENT'; text: string; documentId: string | null; at: string }[];
}

export interface DischargePlans {
  asOf: string;
  patients: DischargePlan[];
}
export type SummarySection = 'diagnosis' | 'course' | 'treatment' | 'condition' | 'medicines' | 'advice' | 'review';
export interface DischargeSummary {
  visitId: string;
  patient: string;
  mrn: string;
  ward: string | null;
  bed: string | null;
  treatingDoctor: string;
  discharged: boolean;
  /** SELF: I am the treating consultant. DELEGATE: they named me. null: I may edit but not sign. */
  canSign: 'SELF' | 'DELEGATE' | null;
  saved: boolean;
  version: number;
  aiDrafted: boolean;
  sections: Record<SummarySection, string>;
  updatedAt: string | null;
  updatedBy: string | null;
  signedAt: string | null;
  documentId: string | null;
  pendingTests: string[];
  signatures: { version: number; by: string; forDoctor: string | null; at: string }[];
}
export interface Delegates {
  mine: { id: string; doctorId: string; name: string; since: string }[];
  iSignFor: string[];
  doctors: { id: string; name: string; department: string | null }[];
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
  hours: { kind: HoursKind; startAt: string; endAt: string }[];
  timeOff: TimeOff[];
  /** On-call and other shifts from the hospital's roster. */
  duty: { department: string; slot: string; startAt: string; endAt: string }[];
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
  /** Times, outcomes and money the summary tables do not have (DA-PERF-01, 03). */
  extra?: {
    now: PerformanceExtra;
    before: PerformanceExtra | null;
    waitingInsurance: { amount: number; bills: number };
    readmitDays: number;
  } | null;
}

export interface PerformanceExtra {
  consultMinutes: number | null;
  waitMinutes: number | null;
  timedConsults: number;
  tele: number;
  erConsults: number;
  discharged: number;
  readmitted: number;
  readmissionPercent: number | null;
  feedback: { count: number; overall: number | null; doctor: number | null };
  /** Rupees. */
  collected: number;
}

// ---------------------------------------------------------------- my payout

export type PayoutCategory = 'OPD_CONSULTATION' | 'TELE' | 'IP_VISIT' | 'PROCEDURE' | 'OTHER';
export interface PayoutStatement {
  /** YYYY-MM. */
  month: string;
  tdsPercent: number;
  /** Fees count in the month the patient's bill is fully paid. Otherwise in the month it was raised. */
  onPaidOnly: boolean;
  feesPaise: number;
  tdsPaise: number;
  netPaise: number;
  paidPaise: number;
  duePaise: number;
  byCategory: { category: PayoutCategory; lines: number; netPaise: number; feePaise: number }[];
  noRule: number;
  rows: { lineId: string; billNumber: string; date: string; patient: string; mrn: string; description: string; category: PayoutCategory; netPaise: number; refundedPaise: number; rule: string | null; feePaise: number }[];
  payments: { id: string; paidPaise: number; paidAt: string; reference: string | null }[];
}

// ---------------------------------------------------------------- on call, handover, inbox

export interface OnCall {
  asOf: string;
  doctors: { id: string; name: string; mobile: string | null; department: string; status: DoctorStatus }[];
}

export type HandoverSeverity = 'UNSTABLE' | 'WATCHER' | 'STABLE';
export interface HandoverDraft {
  acceptWithinMinutes: number;
  receivers: { id: string; name: string; department: string | null; onRoster: boolean; status: DoctorStatus }[];
  patients: { visitId: string; name: string; mrn: string; ward: string | null; bed: string | null; newsScore: number | null; severity: HandoverSeverity; summary: string; contingency: string; tasks: { text: string; dueAt: string | null }[] }[];
}
export interface HandoverInput {
  toId: string;
  note?: string;
  patients: { visitId: string; severity: HandoverSeverity; summary: string; contingency?: string; tasks: { text: string; dueAt?: string | null }[] }[];
}
export interface Handover {
  id: string;
  status: 'SENT' | 'ACCEPTED' | 'CANCELLED';
  mine: boolean;
  canAccept: boolean;
  from: string;
  to: string;
  acceptedBy: string | null;
  escalatedTo: string | null;
  note: string | null;
  sentAt: string | null;
  acceptedAt: string | null;
  escalatesAt: string | null;
  /** I accepted it: the tasks are mine to tick off. */
  checklist: boolean;
  patients: { visitId: string; name: string; mrn: string; ward: string | null; bed: string | null; left: boolean; severity: HandoverSeverity; summary: string; contingency: string | null; tasks: { id: string; text: string; dueAt: string | null; doneAt: string | null; doneBy: string | null }[] }[];
  events: { kind: string; by: string | null; note: string | null; at: string }[];
}
export interface Handovers {
  asOf: string;
  handovers: Handover[];
}

export type NoticeCategory = 'critical' | 'news' | 'consult' | 'er' | 'chat' | 'insurance' | 'follow_up' | 'ot' | 'handover' | 'discharge' | 'medicine' | 'tele' | 'other';
export interface InboxItem {
  id: string;
  category: NoticeCategory;
  urgent: boolean;
  body: string;
  patient: string | null;
  data: Record<string, string>;
  /** Whether a phone got it: SENT, FAILED, HELD (quiet hours) or MUTED (switched off). */
  push: 'SENT' | 'FAILED' | 'HELD' | 'MUTED';
  at: string;
  readAt: string | null;
}
export interface Inbox {
  items: InboxItem[];
  unread: Partial<Record<NoticeCategory, number>>;
  nextBefore: string | null;
}
export interface AlertPreferences {
  categories: NoticeCategory[];
  muted: NoticeCategory[];
  /** HH:MM, hospital time. */
  quietStart: string | null;
  quietEnd: string | null;
}

export type ChangeKind = 'lab' | 'radiology' | 'vitals' | 'admission' | 'progress_note' | 'medicine' | 'nurse_note' | 'completed_order';

export type DoctorStatus = 'AVAILABLE' | 'IN_OT' | 'IN_OPD' | 'OFF_DUTY';

export interface DoctorStatusState {
  status: DoctorStatus;
  source: 'MANUAL' | 'SCHEDULE';
  scheduledStatus: DoctorStatus | null;
  updatedAt: string | null;
}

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
  respiratoryRate?: number | null;
  oxygenSupplemental?: boolean | null;
  consciousness?: string | null;
  weightKg: number | null;
  recordedAt: string;
}

export interface CaseSheet {
  presentingComplaints: string | null;
  historyOfPresentIllness: string | null;
  pastHistory: string | null;
  examinationFindings: string | null;
  diagnosis: string | null;
  treatmentPlan: string | null;
  /** Sections the hospital added to its own format, by section key. */
  extra: Record<string, string>;
}
/** The case sheet sections with their own field; every other section key is kept in `extra`. */
export type CaseSheetColumn = Exclude<keyof CaseSheet, 'extra'>;
export type CaseSheetInput = Partial<Record<CaseSheetColumn, string>> & { extra?: Record<string, string> };

/** DA-PT-09: one section of a note or case sheet format. */
export interface TemplateSection {
  key: string;
  label: string;
  placeholder?: string;
  /** Text the box starts with. */
  text?: string;
  /** Expected in a complete sheet; saving without it is allowed. */
  required?: boolean;
}
export interface NoteTemplate { id: string; name: string; sections: TemplateSection[] }
export interface CarePlanTemplate { id: string; name: string; sections: { problem: string; goal: string; interventions: string }[] }
export interface ClinicalTemplates { soap: NoteTemplate[]; caseSheet: NoteTemplate; carePlans: CarePlanTemplate[] }

export interface CarePlanItem { problem: string; goal: string; interventions: string; status: 'ACTIVE' | 'MET' | 'STOPPED' }
export interface CarePlan { id: string; title: string; items: CarePlanItem[]; updatedAt: string; updatedBy: string }

/** DA-PT-11: the server describes each specialty's form, so new fields need no app update. */
export interface SpecialtyField {
  key: string;
  label: string;
  type: 'number' | 'text' | 'long' | 'date' | 'select';
  unit?: string;
  min?: number;
  max?: number;
  options?: string[];
  required?: boolean;
  chart?: boolean;
}
export interface SpecialtyEntry {
  id: string;
  thisVisit: boolean;
  data: Record<string, string | number>;
  recordedAt: string;
  by: string;
  voided: { at: string; by: string; reason: string } | null;
}
export interface Specialty {
  key: string;
  name: string;
  entryName: string;
  fields: SpecialtyField[];
  suggested: boolean;
  figures: { label: string; value: string; warn?: boolean }[];
  schedule: { name: string; age: string; dueOn: string; givenOn: string | null; state: 'GIVEN' | 'DUE' | 'LATER' }[];
  /** Records written in the operation theatre module (anaesthesia). */
  theatre: { id: string; title: string; at: string; lines: { label: string; value: string }[] }[];
  /** Newest first. */
  records: SpecialtyEntry[];
}

/** DA-PT-06 / DA-PT-12: an order as the ward sees it. */
export interface WardOrder {
  kind: 'INVESTIGATION' | 'MEDICINE' | 'MONITORING' | 'RADIOLOGY';
  id: string;
  number: string | null;
  stat: boolean;
  lines: string[];
  remarks: string | null;
  doctorName: string | null;
  orderedAt: string;
  status: 'NEW' | 'ACKNOWLEDGED' | 'DONE';
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
  doneBy: string | null;
  doneAt: string | null;
}
export interface MedicineOrder { drugName: string; dosage: string; frequency: string; durationDays: number; instructions?: string }
export type OrderSection = 'investigations' | 'medicines' | 'monitoring';
export interface OrdersInput {
  investigations?: { remarks?: string; items: { id: string; isStat: boolean; isSampleNeeded: boolean }[] };
  medicines?: MedicineOrder[];
  monitoring?: string;
}
export interface OrderResult { section: OrderSection; ok: boolean; error: string | null }

// ---------- Prescribing (4.16) ----------

export interface RxInput { genericName: string; brandName?: string; dosage: string; frequency: string; durationDays: number; route?: string; instructions?: string; storeItemId?: string }
/** A medicine read from a photo or a conversation. Every one is checked by the doctor before it is prescribed. */
export interface DraftMedicine { genericName: string; brandName: string | null; dosage: string; frequency: string; durationDays: number | null; instructions: string; storeItemId: string | null; readAs: string; known: boolean; uncertain: boolean }
export interface AiFeatures { freeQuestions: boolean; voiceNotes: boolean; drafts: boolean; documentReading: boolean; scribe: boolean; limitReached: boolean }
export type RecordingEvidence = 'PATIENT_SAID_YES' | 'RELATIVE_SAID_YES' | 'SIGNED_FORM';
export interface ScribeDraft { subjective: string; objective: string; assessment: string; plan: string; medicines: DraftMedicine[]; tests: string[]; unclear: string[] }
export interface PrescriptionPhoto { medicines: DraftMedicine[]; advice: string; unreadable: string[] }
export interface ReadyQuestions { ready: { key: string; text: string }[]; examples: string[] }
export type AnswerLink = { to: 'patient'; visitId: string; tab: 'summary' | 'vitals' | 'results' | 'medicines' } | { to: 'critical' | 'consult' | 'insurance' | 'follow_up' | 'ot'; id: string } | { to: 'discharge'; visitId: string } | { to: 'antibiotics' };
export interface AnswerItem { title: string; detail: string | null; at: string | null; tone: 'red' | 'amber' | null; visitId: string | null; link: AnswerLink | null }
export interface QuestionReply { understood: boolean; note: string | null; usedAi: boolean; answers: { key: string; title: string; empty: string; items: AnswerItem[]; choose: { visitId: string; label: string }[] | null }[] }
export interface DocumentReading { id: string; documentId: string; kind: string; title: string; reportDate: string | null; summary: string; values: { name: string; value: string; unit: string; range: string; flag: 'LOW' | 'NORMAL' | 'HIGH' | 'UNKNOWN' }[]; status: 'DRAFT' | 'CONFIRMED'; confirmedBy: string | null; confirmedAt: string | null }
export interface PatientOverview {
  visitId: string; name: string; mrn: string; dob: string | null; gender: Gender | null; allergies: string | null; longTermConditions: string | null;
  now: { type: string; startedAt: string; complaint: string | null; diagnosis: string | null; plan: string | null };
  visits: { visitId: string; type: string; startedAt: string; endedAt: string | null; doctorName: string; diagnosis: string | null; complaint: string | null; treatment: string | null }[];
  operations: { id: string; name: string; at: string }[];
  medicinesNow: { name: string; dosage: string; frequency: string }[]; medicinesBefore: string[];
  results: { name: string; value: string | null; unit: string | null; flag: string | null; at: string; before: string | null }[];
  scans: { id: string; name: string; at: string | null; impression: string | null }[]; outside: DocumentReading[];
}
export interface DiagnosisCode { id: string; system: 'ICD-11' | 'SNOMED'; code: string; display: string; primary: boolean }
export interface CodeHit { code: string; display: string; from: 'hospital' | 'common' | 'service' }
export interface DrugFlags { highRisk: boolean; narcotic: boolean; antibiotic: boolean; lookAlike: string[]; tallMan: string | null }
/** BLOCK cannot be ordered; REASON needs the doctor's reason; WARN is for information. */
export interface SafetyAlert { kind: string; level: 'BLOCK' | 'REASON' | 'WARN'; severity: string; medicine: string; title: string; text: string; instead: string | null }
/** Which medicines the checks know. `complete` is false until a licensed database is connected. */
export interface DrugKnowledge { name: string; complete: boolean; count: number }
export interface MedicineHit { key: string; generic: string; brand: string | null; strength: string | null; route: string | null; storeItemId: string | null; stock: { state: 'IN' | 'LOW' | 'OUT'; quantity: number } | null; flags: DrugFlags; instead: { storeItemId: string; name: string; quantity: number } | null }
export interface MedicineCheck { knowledge: DrugKnowledge; medicines: { flags: DrugFlags; alerts: SafetyAlert[] }[] }
export interface RxItem {
  id: string; genericName: string; brandName: string | null; dosage: string; frequency: string; durationDays: number; route: string | null; instructions: string | null; storeItemId: string | null;
  startedAt: string; stoppedAt: string | null; stopReason: string | null; dispensedAt: string | null; flags: DrugFlags;
  antibioticReview: { dueAt: string; reviewedAt: string | null; outcome: string | null } | null;
}
export interface Prescription {
  visitId: string; type: string; editable: boolean; allergies: string | null; phone: string | null; language: string; languages: { key: string; name: string }[]; instructionChoices: string[];
  knowledge: DrugKnowledge; registrationNumber: string | null; advice: string | null; signedAt: string | null; signedBy: string | null; items: RxItem[];
  last: { at: string; doctorName: string; items: RxItem[] } | null;
}
export type FavouriteMedicine = { id: string; genericName: string; brandName: string | null; dosage: string; frequency: string; durationDays: number; route: string | null; instructions: string | null; storeItemId: string | null };
export interface OrderSetInput { name: string; medicines: RxInput[]; tests: { id: string; name: string }[] }
export interface Favourites { medicines: FavouriteMedicine[]; sets: (OrderSetInput & { id: string; mine: boolean })[] }
export interface AntibioticReviews {
  asOf: string;
  reviews: { id: string; visitId: string; name: string; mrn: string; ward: string | null; bed: string | null; medicine: string; dosage: string; frequency: string; startedAt: string; dueAt: string; state: 'later' | 'due' | 'overdue'; cultures: { test: string; orderedAt: string; ready: boolean; result: string | null }[] }[];
}
export interface NotFilled { asOf: string; days: number; prescriptions: number; notFilled: number; partly: number; medicines: number; filled: number; rows: { visitId: string; at: string; name: string; mrn: string; phone: string | null; filled: number; total: number; missing: string[] }[] }

/** DA-PT-13: a study's images, from uploaded files and the hospital's PACS. */
export interface StudyImage {
  id: string;
  label: string;
  frames: number;
  canWindow: boolean;
  windowCenter: number | null;
  windowWidth: number | null;
  /** Why it cannot be shown here, if so. */
  problem: string | null;
}
export interface StudySeries { id: string; source: 'upload' | 'pacs'; description: string; modality: string | null; instances: StudyImage[] }
export interface StudyViewer {
  orderId: string;
  studyNumber: string;
  title: string;
  modality: string;
  orderedAt: string;
  pacs: 'not_linked' | 'ok' | 'no_study' | 'unavailable';
  series: StudySeries[];
  otherPatientIds: string[];
}
export interface StudyFrame { source: 'upload' | 'pacs'; instance: string; frame: number; window?: { center: number; width: number } }

export interface RecordSummary extends PatientRow {
  chiefComplaint: string | null;
  chronicConditions: string | null;
  bloodGroup: string | null;
  careTeam: { name: string; role: string }[];
  caseSheet: (CaseSheet & { updatedAt: string; doctorName: string }) | null;
  latestVitals: VitalsRow | null;
  /** False once the visit is closed: notes and the case sheet are read-only. */
  editable: boolean;
  /** Admitted patients only. */
  news?: NewsSummary | null;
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
  /** Lab tests and scans ordered and not reported. */
  pending: { orderId: string; test: string; kind?: 'LAB' | 'RADIOLOGY'; stage?: string; orderedAt: string; daysPending: number }[];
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
  images?: RadiologyImage[];
  /** False: ordered on an earlier visit. */
  thisVisit?: boolean;
}

export interface RadiologyImage {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface MedicineDose {
  date: string;
  slot: 'MORNING' | 'AFTERNOON' | 'EVENING' | 'NIGHT';
  /** DUE: its time has come; NOT_CHARTED: over two hours ago with no record. */
  status: 'GIVEN' | 'MISSED' | 'HELD' | 'DUE' | 'NOT_CHARTED';
  note: string | null;
  recordedAt: string | null;
  by: string | null;
  /** The nurse scanned the patient's wristband (DA-RX-08). */
  scanned: boolean;
}

export interface Medicine {
  id: string;
  drugName: string;
  dosage: string;
  frequency: string;
  durationDays: number;
  instructions: string | null;
  startedAt: string;
  stoppedAt: string | null;
  stopReason: string | null;
  given: number;
  missed: number;
  held: number;
  notCharted: number;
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
  kind: 'doctor' | 'nurse';
  visitType: string;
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
  /** DA-AI-04: whether what it says was read into the record. */
  reading?: 'DRAFT' | 'CONFIRMED' | null;
}

/** Someone I can start a chat with. */
export interface ChatRecipient { id: string; name: string; role: string; department: string | null; category: string; onDuty: boolean; careRole: string | null; recommended: boolean }
export interface ChatPatient { visitId: string; patientName: string; mrn: string; ward: string | null; bed: string | null; doctorName: string }
export interface ChatAttachment { id: string; title: string; fileName: string; mimeType: string; sizeBytes: number }
export interface ChatMessage {
  id: string;
  conversationId: string;
  /** SYSTEM: "Dr. X joined the chat". */
  kind: 'USER' | 'SYSTEM';
  senderId: string;
  senderName: string;
  /** Given by the phone that sent it, so a message sent twice is stored once. */
  clientMessageId: string | null;
  text: string;
  createdAt: string;
  attachments: ChatAttachment[];
  readBy: { userId: string; name: string }[];
  readersTotal: number;
}
export interface ChatPage { messages: ChatMessage[]; hasMore: boolean }
export interface ChatConversation {
  id: string;
  kind: 'DIRECT' | 'GROUP';
  title: string | null;
  patientId: string | null;
  visitId: string | null;
  patientName: string | null;
  mrn: string | null;
  createdAt: string;
  updatedAt: string;
  members: { id: string; name: string; role: string; department: string | null }[];
  member: boolean;
  /** A chat about my patient that I am not part of yet. */
  canJoin: boolean;
  /** Null when there is no message, or when I am not in the chat. */
  lastMessage: { id: string; text: string; hasAttachment: boolean; senderId: string; senderName: string; createdAt: string } | null;
  unreadCount: number;
}

export interface NurseOrderCatalogItem {
  id: string;
  name: string;
  code: string;
  departmentName: string | null;
  serviceGroupName: string | null;
  specimenType: string | null;
  specimenContainer: string | null;
  isSampleNeeded: boolean;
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
  getDoctorStatus(): Promise<DoctorStatusState>;
  /** Sets my status by hand; null goes back to following the schedule. */
  setDoctorStatus(status: DoctorStatus | null): Promise<DoctorStatusState>;
  getUnreadNotificationCount(): Promise<number>;
  markNotificationsRead(keys?: string[], all?: boolean): Promise<number>;
  getPatientSeenTimes(): Promise<Record<string, string>>;
  markPatientSeen(visitId: string): Promise<void>;
  setNewsSettings(visitId: string, input: NewsSettingsInput): Promise<void>;
  setErNewsSettings(caseId: string, input: NewsSettingsInput): Promise<void>;
  /** Opening it is logged. */
  getNewsAlert(alertId: string): Promise<NewsAlertDetail>;
  /** Stops an early-warning alert escalating. */
  acknowledgeNewsAlert(alertId: string, note?: string): Promise<void>;
  /** This phone received the alert. */
  reportNewsDelivered(alertId: string, push: { level?: number; receivedAt: string }): Promise<void>;
  /** Stops a critical result escalating. A note is required when it is known or expected. */
  acknowledgeCriticalResult(alertId: string, kind: 'acting' | 'known_expected', note?: string): Promise<void>;
  /** Opening it is logged. */
  listCriticalResults(): Promise<CriticalResultList>;
  getCriticalResult(alertId: string): Promise<CriticalResultDetail>;
  /** "Not my patient": passes it on and restarts the clock. */
  reassignCriticalResult(alertId: string, toDoctorId: string, reason: string): Promise<void>;
  listDoctorsForReassign(): Promise<ReassignDoctor[]>;
  /** This phone received the alert. */
  reportCriticalDelivered(alertId: string, push: { level?: number; receivedAt: string }): Promise<void>;
  /** This phone's push token, for urgent alerts. */
  registerPushDevice(device: { deviceId: string; platform: 'android' | 'ios'; token: string }): Promise<void>;
  /** All my chats; with a visit, every chat about that patient. */
  listChats(visitId?: string): Promise<ChatConversation[]>;
  /** With a visit of the patient, also a chat you are not in yet. */
  getChat(id: string, visitId?: string): Promise<ChatConversation>;
  listChatRecipients(visitId?: string): Promise<ChatRecipient[]>;
  findChatPatients(q: string): Promise<ChatPatient[]>;
  createChat(input: { visitId?: string; recipientIds: string[]; title?: string }): Promise<ChatConversation>;
  joinChat(id: string, visitId: string): Promise<ChatConversation>;
  getChatMessages(id: string, before?: string): Promise<ChatPage>;
  /** Safe to repeat with the same clientMessageId. */
  sendChatMessage(id: string, message: { text: string; attachmentIds: string[]; clientMessageId: string }): Promise<ChatMessage>;
  markChatRead(id: string, messageId?: string): Promise<void>;
  getChatUnreadCount(): Promise<number>;
  chatFilePath(chatId: string, documentId: string): string;
  /** Every open and recent consult to me or by me; with a visit, all of that patient. */
  listConsultRequests(visitId?: string): Promise<ConsultRequest[]>;
  getConsultRequest(id: string): Promise<ConsultDetail>;
  getConsultTargets(): Promise<ConsultTargets>;
  createConsultRequest(input: NewConsult): Promise<ConsultRequest>;
  /** Seen; for a request sent to several doctors this takes it. */
  markConsultSeen(id: string): Promise<void>;
  /** ER consults: I have seen the patient. The first time counts. */
  markConsultPatientSeen(id: string): Promise<void>;
  addConsultOpinion(id: string, opinion: string): Promise<void>;
  acceptConsultTransfer(id: string): Promise<void>;
  declineConsultTransfer(id: string, reason: string): Promise<void>;
  closeConsultRequest(id: string): Promise<void>;
  getConsultMetrics(days: number): Promise<ConsultMetrics>;
  getReferralSource(visitId: string): Promise<ReferralSource[]>;
  getReferrerLinks(visitId: string): Promise<ReferrerLinks>;
  createReferrerLink(visitId: string, input: NewReferrerLink): Promise<void>;
  revokeReferrerLink(id: string): Promise<void>;
  approveReferrerFullRecord(id: string): Promise<void>;
  resendReferrerUpdate(messageId: string): Promise<void>;
  /** Overdue first. */
  listInsuranceQueries(status: 'OPEN' | 'ANSWERED'): Promise<InsuranceQuery[]>;
  /** Opening a query tells the insurance desk that the doctor has seen it. */
  getInsuranceQuery(id: string): Promise<InsuranceQueryDetail>;
  answerInsuranceQuery(id: string, answer: string, attachments: { kind: InsuranceReportKind; id: string }[]): Promise<void>;
  listFollowUps(): Promise<FollowUpItem[]>;
  /** Results that came in after discharge, until each is marked reviewed. */
  listDischargeResults(): Promise<ResultAfterDischarge[]>;
  reviewDischargeResult(id: string, note?: string): Promise<void>;
  getFollowUp(id: string): Promise<FollowUpDetail>;
  updateFollowUp(id: string, change: FollowUpChange): Promise<FollowUpDetail>;
  /** My free times on one day (YYYY-MM-DD, hospital time). */
  getReviewSlots(date: string): Promise<ReviewSlots>;
  getVisitFollowUp(visitId: string): Promise<VisitFollowUp>;
  /** Books or moves my review of this visit; null messages stop them, undefined leaves them as they are. */
  saveVisitFollowUp(visitId: string, input: { reviewAt: string; messages?: FollowUpMessages | null }): Promise<VisitFollowUp>;
  /** What is new on my open patients since this time (the backend caps how far back). */
  getChanges(since: string): Promise<Changes>;
  listMyInpatients(): Promise<PatientRow[]>;
  /** My own figures for a period, compared with the previous one. */
  getPerformance(period: PerformancePeriod): Promise<Performance>;
  /** DA-PERF-02: `month` is YYYY-MM. */
  getPayout(month: string): Promise<PayoutStatement>;
  getOnCall(): Promise<OnCall>;
  getHandoverDraft(): Promise<HandoverDraft>;
  listHandovers(): Promise<Handovers>;
  sendHandover(input: HandoverInput): Promise<{ id: string }>;
  acceptHandover(id: string): Promise<Handovers>;
  cancelHandover(id: string): Promise<Handovers>;
  setHandoverTask(taskId: string, done: boolean): Promise<Handovers>;
  getInbox(q: { category?: NoticeCategory; before?: string }): Promise<Inbox>;
  readInbox(what: { ids?: string[]; category?: NoticeCategory; all?: boolean }): Promise<void>;
  getAlertPreferences(): Promise<AlertPreferences>;
  setAlertPreferences(p: Pick<AlertPreferences, 'muted' | 'quietStart' | 'quietEnd'>): Promise<AlertPreferences>;
  /** ER cases of me and my department (open, and closed today). */
  listMyErCases(): Promise<ErCases>;
  attendErCase(caseId: string): Promise<void>;
  getErCase(caseId: string): Promise<ErCaseDetail>;
  /** The patient is admitted under me. */
  admitErCase(caseId: string): Promise<void>;
  /** Asks a doctor to admit the patient. */
  requestErAdmission(caseId: string, input: { doctorId: string; remarks?: string }): Promise<void>;
  addErDoctorNote(caseId: string, note: { type: ErNoteType; text: string }): Promise<void>;
  /** My operations, the last 7 days to the next 7. */
  listMyOtBookings(): Promise<OtList>;
  getOtBooking(id: string): Promise<OtBookingDetail>;
  /** null takes a tick back. */
  setOtCheck(id: string, item: OtItem, state: 'DONE' | 'NOT_NEEDED' | null, note?: string): Promise<OtBookingDetail>;
  /** Operations of one stay, newest first, with their notes. */
  getOperations(visitId: string): Promise<OtBookingDetail[]>;
  otFilePath(fileId: string): string;
  /** Today's OPD queue: appointments and walk-ins. */
  getOpdToday(): Promise<OpdToday>;
  /** Calls the patient who has waited longest; null when nobody is waiting. */
  callNextOpd(): Promise<{ called: { visitId: string; token: number } | null }>;
  opdAction(visitId: string, action: QueueAction): Promise<void>;
  sendRunningLate(input: { minutes: number; channel: 'SMS' | 'WHATSAPP' }): Promise<RunningLateResult>;
  clearRunningLate(): Promise<void>;
  getAvailability(): Promise<Availability>;
  /** Replaces the whole week. */
  setAvailabilityHours(hours: DoctorHour[]): Promise<Availability>;
  addTimeOff(input: NewTimeOff): Promise<Availability>;
  cancelTimeOff(id: string): Promise<Availability>;
  /** Days with leave between two dates, for the month calendar. */
  getLeaveDays(from: string, to: string): Promise<string[]>;
  /** Lab orders not yet reported on my patients. */
  listPendingResults(): Promise<PendingResults>;
  /** My in-patients discharged today. */
  listDischargesToday(): Promise<DischargesToday>;
  /** DA-DIS-01, 02: my planned discharges, and those I may sign for a colleague. */
  listDischargePlans(): Promise<DischargePlans>;
  getDischargePlan(visitId: string): Promise<DischargePlan | null>;
  planDischarge(visitId: string): Promise<void>;
  cancelDischargePlan(visitId: string): Promise<void>;
  getDischargeSummary(visitId: string): Promise<DischargeSummary>;
  /** Refused with SUMMARY_CHANGED when someone saved after `version`. */
  saveDischargeSummary(visitId: string, version: number, sections: DischargeSummary['sections'], aiDrafted?: boolean): Promise<DischargeSummary>;
  signDischargeSummary(visitId: string, version: number): Promise<DischargeSummary>;
  getDelegates(): Promise<Delegates>;
  addDelegate(doctorId: string): Promise<Delegates>;
  removeDelegate(id: string): Promise<Delegates>;
  /** DA-OPD-04, 05: my teleconsultations on a day (today without one), urgent first. */
  listTeleconsults(date?: string): Promise<{ asOf: string; consults: TeleRow[] }>;
  getTeleconsult(id: string): Promise<Teleconsult>;
  /** Opens the visit and its bill. Refused while the fee is not paid, unless `withoutPayment`. */
  startTeleconsult(id: string, withoutPayment?: boolean): Promise<Teleconsult>;
  /** The page with the call and the patient's history, for the phone's browser. */
  getTeleVideoLink(id: string): Promise<string>;
  sendTeleMessage(id: string, text: string): Promise<Teleconsult>;
  /** Ends it and sends the signed prescription. `leaveUnsigned`: end although a written one is not signed. */
  endTeleconsult(id: string, leaveUnsigned?: boolean): Promise<Teleconsult & { prescriptionSent: 'sent' | 'none' | string }>;
  teleNoShow(id: string): Promise<void>;

  /** 4.21: which AI features work now (the hospital switches them on). */
  getAi(): Promise<AiFeatures>;
  getReadyQuestions(): Promise<ReadyQuestions>;
  askQuestion(q: { question: string; key?: string; visitId?: string }): Promise<QuestionReply>;
  /** DA-AI-06: the whole patient on one screen, from the record. */
  getOverview(visitId: string): Promise<PatientOverview>;
  /** Everything named draft… is written by AI for the doctor to check. Nothing is saved by it. */
  draftBrief(visitId: string): Promise<{ lines: string[] }>;
  draftCaseSheet(visitId: string): Promise<{ historyOfPresentIllness: string; examinationFindings: string; diagnosis: string; treatmentPlan: string; missing: string[] }>;
  draftDischargeSummary(visitId: string): Promise<{ sections: DischargeSummary['sections']; missing: string[] }>;
  draftVoiceNote(visitId: string, spoken: string): Promise<{ note: string; unclear: string[] }>;
  giveRecordingConsent(visitId: string, evidence: RecordingEvidence): Promise<void>;
  draftFromConversation(visitId: string, spoken: string): Promise<ScribeDraft>;
  /** DA-AI-04: null when the document was not read, or the reading was discarded. */
  getDocumentReading(documentId: string): Promise<DocumentReading | null>;
  readDocument(documentId: string): Promise<DocumentReading>;
  confirmDocumentReading(documentId: string, input: Pick<DocumentReading, 'title' | 'reportDate' | 'summary' | 'values'>): Promise<DocumentReading>;
  rejectDocumentReading(documentId: string): Promise<void>;
  /** DA-STD-02. */
  searchDiagnosisCodes(system: DiagnosisCode['system'], q: string): Promise<{ results: CodeHit[]; serviceDown: boolean }>;
  getDiagnosisCodes(visitId: string): Promise<DiagnosisCode[]>;
  addDiagnosisCode(visitId: string, code: Omit<DiagnosisCode, 'id'>): Promise<DiagnosisCode[]>;
  removeDiagnosisCode(visitId: string, id: string): Promise<DiagnosisCode[]>;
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
  getNurseOrderCatalog(): Promise<NurseOrderCatalogItem[]>;
  /** Each section is saved on its own; the result says which ones were. */
  placeOrders(visitId: string, orders: OrdersInput): Promise<OrderResult[]>;
  searchMedicines(q: string): Promise<{ knowledge: DrugKnowledge; results: MedicineHit[] }>;
  getPrescription(visitId: string): Promise<Prescription>;
  /** While typing: nothing is saved. */
  checkMedicines(visitId: string, medicines: RxInput[]): Promise<MedicineCheck>;
  /** Refused with code DRUG_SAFETY when an alert needs a reason or blocks. */
  addMedicines(visitId: string, medicines: RxInput[], safetyReason?: string): Promise<Prescription>;
  stopMedicine(visitId: string, itemId: string, reason?: string): Promise<Prescription>;
  signPrescription(visitId: string, input: { advice?: string; registrationNumber?: string; language?: string }): Promise<Prescription>;
  sendPrescription(visitId: string, channel: 'SMS' | 'WHATSAPP'): Promise<void>;
  /** The page to print, as HTML: English plus the language. */
  getPrescriptionPage(visitId: string, lang: string): Promise<string>;
  getFavourites(): Promise<Favourites>;
  addFavourite(m: RxInput): Promise<Favourites>;
  removeFavourite(id: string): Promise<Favourites>;
  saveOrderSet(id: string | null, input: OrderSetInput): Promise<Favourites>;
  removeOrderSet(id: string): Promise<Favourites>;
  getAntibioticReviews(): Promise<AntibioticReviews>;
  reviewAntibiotic(id: string, outcome: 'CONTINUE' | 'CHANGE' | 'STOP', note?: string): Promise<AntibioticReviews>;
  /** Out-patient prescriptions of the last two weeks not (fully) sold at our pharmacy. */
  getNotFilled(): Promise<NotFilled>;
  listOrders(visitId: string): Promise<WardOrder[]>;
  getTemplates(): Promise<ClinicalTemplates>;
  listCarePlans(visitId: string): Promise<CarePlan[]>;
  /** Without `plan`: a new one. */
  saveCarePlan(visitId: string, input: { title: string; items: CarePlanItem[] }, plan?: Pick<CarePlan, 'id' | 'updatedAt'>): Promise<void>;
  getSpecialties(visitId: string): Promise<Specialty[]>;
  addSpecialtyEntry(visitId: string, specialty: string, data: Record<string, string>): Promise<void>;
  voidSpecialtyEntry(visitId: string, id: string, reason: string): Promise<void>;
  getStudyViewer(visitId: string, orderId: string): Promise<StudyViewer>;
  /** Address of one drawn frame (the caller adds the access token). */
  studyFramePath(visitId: string, orderId: string, frame: StudyFrame): string;
  getPreviousVisits(visitId: string): Promise<PreviousVisit[]>;
  /** Address and headers to open a document file (the caller adds the access token). */
  /** DA-FILE-01: an address that opens this one file for a few minutes. `path` comes from the ...FilePath calls. */
  getFileLink(path: string): Promise<{ url: string; expiresAt: string }>;
  documentFilePath(documentId: string): string;
  radiologyImageFilePath(orderId: string, imageId: string): string;

  saveCaseSheet(visitId: string, sheet: CaseSheetInput): Promise<void>;
  addProgressNote(visitId: string, note: string, kind: 'quick' | 'progress'): Promise<void>;
  /** Admitted patients outside my care, minimal details only, to open with emergency access. Logged. */
  emergencySearch(query: string): Promise<EmergencyMatch[]>;
  /** Emergency access to a patient not under this doctor: reason required, time-limited, logged. */
  openBreakGlass(visitId: string, reason: string): Promise<{ expiresAt: string }>;
}

// ---------------------------------------------------------------- follow-ups (4.11)

export type FollowUpBucket = 'flagged' | 'missed' | 'dueToday' | 'noResponse' | 'upcoming' | 'done';
export type CheckInState = 'flagged' | 'no_response' | 'not_sent' | 'fine' | 'due' | 'stopped';
export interface FollowUpItem {
  id: string;
  visitId: string | null;
  patientName: string;
  doctorId: string;
  doctorName: string;
  dueDate: string;
  status: 'DUE' | 'MISSED' | 'FLAGGED' | 'ATTENDED' | 'SEEN_FINE';
  bucket: FollowUpBucket;
  flagReason: string | null;
  flaggedAt: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  channel: ReferrerChannel;
  language: string;
  conditionTemplate: string | null;
  consentAt: string | null;
  consentEvidence: string | null;
  consentWithdrawnAt: string | null;
  /** The hospital can send a message; otherwise only my own phone can. */
  canMessage: boolean;
  /** null: no check-ins were agreed. */
  checkInState: CheckInState | null;
  checkInDays: number[];
  medicines: { name: string; dosage: string; slots: string[]; until: string }[];
  nextCheckInAt: string | null;
  reviewedAt: string | null;
}

export interface PatientCheckIn {
  id: string;
  /** Days after going home. */
  day: number;
  status: 'DUE' | 'SENT' | 'FINE' | 'FLAGGED' | 'NO_RESPONSE' | 'NOT_SENT' | 'CANCELLED';
  scheduledAt: string;
  sentAt: string | null;
  submittedAt: string | null;
  answers: { question: string; answer: string; flagged: boolean }[];
  flags: string[];
  note: string | null;
  photoDocumentId: string | null;
}

export interface FollowUpDetail extends FollowUpItem {
  templateName: string | null;
  checkIns: PatientCheckIn[];
  events: { id: string; kind: string; at: string; by: string | null; note: string | null }[];
  messages: { id: string; kind: string; status: string; text: string; at: string; error: string | null }[];
}

export type FollowUpChange =
  | { action: 'CALL' }
  /** With text the hospital sends it; without, it is only noted that I wrote from my own phone. */
  | { action: 'MESSAGE'; text?: string }
  | { action: 'MOVE'; reviewAt: string }
  /** `close` also ends one whose review is still ahead, and cancels the appointment. */
  | { action: 'SEEN_FINE'; note?: string; close?: boolean };

export interface ReviewSlots {
  date: string;
  booked: number;
  slots: { at: string; time: string; free: boolean }[];
}

/** What the patient measured at home. */
export interface HomeReading {
  id: string;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  pulse: number | null;
  spo2: number | null;
  temperatureC: number | null;
  weightKg: number | null;
  glucoseMgDl: number | null;
  recordedAt: string;
}

export interface VisitFollowUp {
  followUp: FollowUpDetail | null;
  /** The review date asked for with the discharge, YYYY-MM-DD. */
  reviewDate: string | null;
  patientPhone: string | null;
  doctorId: string;
  doctorName: string;
  /** null while the patient is still in the ward. */
  wentHomeAt: string | null;
  templates: { key: string; name: string; checkInDays: number[]; questions: string[] }[];
  languages: { key: string; name: string }[];
  channels: { channel: ReferrerChannel; missing: string | null }[];
  medicines: { id: string; name: string; dosage: string; frequency: string; days: number; slots: string[]; until: string }[];
  /** Oldest first. */
  readings: HomeReading[];
}

export interface FollowUpMessages {
  channel: ReferrerChannel;
  phone?: string;
  email?: string;
  language: string;
  consentGiven: true;
  consentEvidence: string;
  template: string | null;
  checkInDays: number[];
  medicineIds: string[];
}
