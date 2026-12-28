/**
 * MedVel adapter: the doctor app's backend contract on top of the MedVel API.
 *
 * Verified routes (apps/api/src/modules/auth and modules/doctorApp, branch doctor-app):
 *   POST /auth/login, /auth/refresh, /auth/logout, GET|DELETE /auth/devices   (mobile sessions)
 *   POST /auth/totp/setup, /auth/totp/verify                                  (authenticator setup)
 *   GET  /doctor/me, /doctor/home, /doctor/changes?since=, /doctor/patients, /doctor/search?q=
 *   GET  /doctor/patients/:visitId                 record summary (logged as a view)
 *   GET  /doctor/patients/:visitId/{vitals|labs|radiology|medicines|notes|documents|visits}
 *   PUT  /doctor/patients/:visitId/case-sheet,  POST /doctor/patients/:visitId/notes
 *   GET|POST /doctor/patients/:visitId/{orders|care-plans}, GET /doctor/templates
 *   GET  /doctor/patients/:visitId/specialties,  POST .../specialties/:key, .../specialty-records/:id/void
 *   GET  /doctor/patients/:visitId/radiology/:orderId/{viewer|frame}
 *   GET  /doctor/critical-results, /doctor/critical-results/:alertId,  POST .../{acknowledge|reassign|delivered},  GET /doctor/doctors
 *   GET  /doctor/news-alerts/:alertId,  PATCH .../acknowledge,  POST .../delivered;  PATCH /doctor/{patients|er}/:id/news-settings
 *   GET  /doctor/pending-results;  GET /doctor/discharge-results,  POST .../:id/review
 *   GET|POST /doctor/consult-requests, GET .../:id,  PATCH .../:id/seen,  POST .../:id/{opinion|accept-transfer|decline-transfer|close}
 *   GET  /doctor/{consult-targets|consult-metrics},  GET /doctor/patients/:visitId/referral-source
 *   GET|POST /chats, /chats/:id/messages,  POST .../:id/{join|attachments},  PUT .../:id/read,  GET /chats/{recipients|patients|unread-count}
 *   GET  /insurance-queries, /insurance-queries/:id,  POST .../:id/answer
 *   GET|POST /external-referral-updates/doctor/patients/:visitId/links,  POST .../doctor/links/:id/{revoke|approve-full-record}, .../doctor/messages/:id/resend
 *   PUT  /doctor/push-device
 *   GET  /doctor/emergency-search?q=,  POST /doctor/patients/:visitId/break-glass
 *   GET  /doctor/documents/:id/file
 * Every /doctor route checks that the patient is under this doctor (treating,
 * care team, or an open break-glass window). Every /auth route shares one rate
 * limit (15 requests per 15 minutes per IP), so the app refreshes only when it must.
 */
import type { ApiClient } from '../../api/client';
import type {
  AppUser,
  AuthenticatorEnrollment,
  Backend,
  CarePlan,
  Changes,
  ClinicalTemplates,
  CriticalResultDetail,
  CriticalResultList,
  ReassignDoctor,
  ChatConversation,
  ChatMessage,
  ChatPage,
  ChatPatient,
  ChatRecipient,
  Credentials,
  DeviceIdentity,
  DoctorHome,
  ConsultDetail,
  ConsultMetrics,
  ConsultRequest,
  ConsultTargets,
  InsuranceQuery,
  InsuranceQueryDetail,
  ReferralSource,
  ReferrerLinks,
  FollowUpItem,
  DoctorStatusState,
  Availability,
  RunningLateResult,
  DayView,
  DischargesToday,
  DoctorProfile,
  EmergencyMatch,
  ErCaseDetail,
  ErCases,
  FollowUpDetail,
  OtBookingDetail,
  ReviewSlots,
  VisitFollowUp,
  Labs,
  Medicines,
  AntibioticReviews,
  DrugKnowledge,
  Favourites,
  MedicineCheck,
  MedicineHit,
  NotFilled,
  Prescription,
  OpdToday,
  OrderResult,
  OtList,
  PatientDocument,
  PatientRow,
  NewsAlertDetail,
  PendingResults,
  ResultAfterDischarge,
  AlertPreferences,
  Delegates,
  DischargePlan,
  DischargePlans,
  AiFeatures,
  CodeHit,
  DiagnosisCode,
  DocumentReading,
  PatientOverview,
  QuestionReply,
  ReadyQuestions,
  Teleconsult,
  TeleRow,
  DischargeSummary,
  HandoverDraft,
  Handovers,
  Inbox,
  OnCall,
  PayoutStatement,
  Performance,
  PreviousVisit,
  ProgressNote,
  RadiologyStudy,
  RecordSummary,
  Specialty,
  StudyViewer,
  VitalsRow,
  WardOrder,
} from '../types';
import type { MedvelDeviceSessionDto, MedvelMobileAuthResponse, MedvelTotpSetupResponse } from './dto';
import { mapLoginError, mapRefreshError, mapTotpError, toAppUser, toDeviceSession, toSessionGrant } from './mappers';

/** Roles that get the doctor app. Override with EXPO_PUBLIC_APP_ACCESS_ROLES. */
export const DEFAULT_APP_ACCESS_ROLES = ['DOCTOR'];

export interface MedvelOptions {
  http: ApiClient;
  appAccessRoles?: string[];
  now?: () => number;
}

interface EnrollmentHandle {
  /** The short-lived web token used only to call the setup routes; memory only. */
  token: string;
}

const enc = encodeURIComponent;
/** AI answers take longer than the rest. */
const AI_TIMEOUT_MS = 160_000;
const rxPath = (visitId: string, tail = '') => `/doctor/patients/${enc(visitId)}/prescription${tail}`;

export function createMedvelBackend({ http, appAccessRoles = DEFAULT_APP_ACCESS_ROLES, now = () => Date.now() }: MedvelOptions): Backend {
  const allowed = new Set(appAccessRoles);

  const mobileLoginBody = (c: Credentials, d: DeviceIdentity, code?: string) => ({
    tenantSlug: c.organization,
    login: c.login,
    password: c.password,
    deviceId: d.deviceId,
    deviceName: d.deviceName,
    appPlatform: d.platform,
    appVersion: d.appVersion,
    ...(code ? { totpCode: code } : {}),
  });

  const section = <T,>(visitId: string, name: string) => http.request<T>(`/doctor/patients/${enc(visitId)}/${name}`);
  const aiCall = <T,>(visitId: string, what: string, body: object = {}) => http.request<T>(`/doctor/patients/${enc(visitId)}/ai/${what}`, { method: 'POST', body, timeoutMs: AI_TIMEOUT_MS });

  return {
    id: 'medvel',
    displayName: 'MedVel',
    organizationLabel: 'Hospital code',
    capabilities: { deviceList: true, authenticatorEnrollment: true },

    async signIn(credentials, device, oneTimeCode) {
      try {
        const res = await http.request<MedvelMobileAuthResponse>('/auth/login', { method: 'POST', auth: false, body: mobileLoginBody(credentials, device, oneTimeCode) });
        return toSessionGrant(res, now());
      } catch (e) {
        throw mapLoginError(e);
      }
    },

    async refresh(refreshToken, device) {
      try {
        const res = await http.request<MedvelMobileAuthResponse>('/auth/refresh', { method: 'POST', auth: false, body: { refreshToken, appVersion: device.appVersion } });
        return toSessionGrant(res, now());
      } catch (e) {
        throw mapRefreshError(e);
      }
    },

    async signOut(refreshToken) {
      await http.request<void>('/auth/logout', { method: 'POST', auth: false, body: { refreshToken } });
    },

    async beginAuthenticatorEnrollment(credentials, assertAccess) {
      // A phone cannot get a mobile session before it has an authenticator. The API's
      // documented path is a normal (non-mobile) sign-in for setup; that token stays in
      // memory and is dropped after.
      let res: MedvelMobileAuthResponse;
      try {
        res = await http.request<MedvelMobileAuthResponse>('/auth/login', {
          method: 'POST',
          auth: false,
          body: { tenantSlug: credentials.organization, login: credentials.login, password: credentials.password },
        });
      } catch (e) {
        throw mapLoginError(e);
      }
      assertAccess(toAppUser(res.user));
      try {
        const setup = await http.request<MedvelTotpSetupResponse>('/auth/totp/setup', { method: 'POST', token: res.token });
        const handle: EnrollmentHandle = { token: res.token };
        return { secret: setup.secret, otpauthUri: setup.otpauthUri, handle };
      } catch (e) {
        throw mapTotpError(e);
      }
    },

    async confirmAuthenticatorEnrollment(enrollment: AuthenticatorEnrollment, code: string) {
      const handle = enrollment.handle as EnrollmentHandle;
      try {
        await http.request('/auth/totp/verify', { method: 'POST', token: handle.token, body: { code } });
      } catch (e) {
        throw mapTotpError(e);
      }
    },

    hasAppAccess: (user: AppUser) => allowed.has(user.role),

    async listMyDevices() {
      return (await http.request<MedvelDeviceSessionDto[]>('/auth/devices')).map(toDeviceSession);
    },
    async revokeMyDevice(sessionId) {
      await http.request<void>(`/auth/devices/${enc(sessionId)}`, { method: 'DELETE' });
    },

    getProfile: () => http.request<DoctorProfile>('/doctor/me'),
    getHome: () => http.request<DoctorHome>('/doctor/home'),
    getDoctorStatus: () => http.request<DoctorStatusState>('/doctor/status'),
    setDoctorStatus: (status) => http.request<DoctorStatusState>('/doctor/status', { method: 'PUT', body: { status } }),
    async getUnreadNotificationCount() {
      return (await http.request<{ count: number }>('/doctor/notifications/unread')).count;
    },
    async markNotificationsRead(keys, all) {
      return (await http.request<{ markedRead: number }>('/doctor/notifications/read', { method: 'POST', body: { keys, all } })).markedRead;
    },
    async getPatientSeenTimes() {
      return (await http.request<{ seen: Record<string, string> }>('/doctor/patients/seen')).seen;
    },
    async markPatientSeen(visitId) {
      await http.request(`/doctor/patients/${enc(visitId)}/seen`, { method: 'PUT' });
    },
    async setNewsSettings(visitId, input) {
      await http.request(`/doctor/patients/${enc(visitId)}/news-settings`, { method: 'PATCH', body: input });
    },
    async setErNewsSettings(caseId, input) {
      await http.request(`/doctor/er/${enc(caseId)}/news-settings`, { method: 'PATCH', body: input });
    },
    getNewsAlert: (alertId) => http.request<NewsAlertDetail>(`/doctor/news-alerts/${enc(alertId)}`),
    async acknowledgeNewsAlert(alertId, note) {
      await http.request(`/doctor/news-alerts/${enc(alertId)}/acknowledge`, { method: 'PATCH', body: { note } });
    },
    async reportNewsDelivered(alertId, push) {
      await http.request(`/doctor/news-alerts/${enc(alertId)}/delivered`, { method: 'POST', body: push });
    },
    async acknowledgeCriticalResult(alertId, kind, note) {
      await http.request(`/doctor/critical-results/${enc(alertId)}/acknowledge`, { method: 'POST', body: { kind, note } });
    },
    listCriticalResults: () => http.request<CriticalResultList>('/doctor/critical-results'),
    getCriticalResult: (alertId) => http.request<CriticalResultDetail>(`/doctor/critical-results/${enc(alertId)}`),
    async reassignCriticalResult(alertId, toDoctorId, reason) {
      await http.request(`/doctor/critical-results/${enc(alertId)}/reassign`, { method: 'POST', body: { toDoctorId, reason } });
    },
    listDoctorsForReassign: () => http.request<ReassignDoctor[]>('/doctor/doctors'),
    async reportCriticalDelivered(alertId, push) {
      await http.request(`/doctor/critical-results/${enc(alertId)}/delivered`, { method: 'POST', body: push });
    },
    async registerPushDevice(device) {
      await http.request('/doctor/push-device', { method: 'PUT', body: device });
    },
    listChats: (visitId) => http.request<ChatConversation[]>('/chats', { query: visitId ? { visitId } : undefined }),
    getChat: (id, visitId) => http.request<ChatConversation>(`/chats/${enc(id)}`, { query: visitId ? { visitId } : undefined }),
    listChatRecipients: (visitId) => http.request<ChatRecipient[]>('/chats/recipients', { query: visitId ? { visitId } : undefined }),
    findChatPatients: (q) => http.request<ChatPatient[]>('/chats/patients', { query: { q } }),
    createChat: (input) => http.request<ChatConversation>('/chats', { method: 'POST', body: input }),
    joinChat: (id, visitId) => http.request<ChatConversation>(`/chats/${enc(id)}/join`, { method: 'POST', body: { visitId } }),
    getChatMessages: (id, before) => http.request<ChatPage>(`/chats/${enc(id)}/messages`, { query: before ? { before } : undefined }),
    sendChatMessage: (id, message) => http.request<ChatMessage>(`/chats/${enc(id)}/messages`, { method: 'POST', body: message }),
    async markChatRead(id, messageId) { await http.request(`/chats/${enc(id)}/read`, { method: 'PUT', body: messageId ? { messageId } : {} }); },
    async getChatUnreadCount() { return (await http.request<{ count: number }>('/chats/unread-count')).count; },
    chatFilePath: (chatId, documentId) => `/chats/${enc(chatId)}/attachments/${enc(documentId)}/file`,
    listConsultRequests: (visitId) => http.request<ConsultRequest[]>('/doctor/consult-requests', { query: visitId ? { visitId } : undefined }),
    getConsultRequest: (id) => http.request<ConsultDetail>(`/doctor/consult-requests/${enc(id)}`),
    getConsultTargets: () => http.request<ConsultTargets>('/doctor/consult-targets'),
    createConsultRequest: (input) => http.request<ConsultRequest>('/doctor/consult-requests', { method: 'POST', body: input }),
    async markConsultSeen(id) { await http.request(`/doctor/consult-requests/${enc(id)}/seen`, { method: 'PATCH', body: {} }); },
    async markConsultPatientSeen(id) { await http.request(`/doctor/consult-requests/${enc(id)}/patient-seen`, { method: 'PATCH', body: {} }); },
    async addConsultOpinion(id, opinion) { await http.request(`/doctor/consult-requests/${enc(id)}/opinion`, { method: 'POST', body: { opinion } }); },
    async acceptConsultTransfer(id) { await http.request(`/doctor/consult-requests/${enc(id)}/accept-transfer`, { method: 'POST', body: {} }); },
    async declineConsultTransfer(id, reason) { await http.request(`/doctor/consult-requests/${enc(id)}/decline-transfer`, { method: 'POST', body: { reason } }); },
    async closeConsultRequest(id) { await http.request(`/doctor/consult-requests/${enc(id)}/close`, { method: 'POST', body: {} }); },
    getConsultMetrics: (days) => http.request<ConsultMetrics>('/doctor/consult-metrics', { query: { days: String(days) } }),
    getReferralSource: (visitId) => section<ReferralSource[]>(visitId, 'referral-source'),
    getReferrerLinks: (visitId) => http.request<ReferrerLinks>(`/external-referral-updates/doctor/patients/${enc(visitId)}/links`),
    async createReferrerLink(visitId, input) { await http.request(`/external-referral-updates/doctor/patients/${enc(visitId)}/links`, { method: 'POST', body: input }); },
    async revokeReferrerLink(id) { await http.request(`/external-referral-updates/doctor/links/${enc(id)}/revoke`, { method: 'POST', body: {} }); },
    async approveReferrerFullRecord(id) { await http.request(`/external-referral-updates/doctor/links/${enc(id)}/approve-full-record`, { method: 'POST', body: {} }); },
    async resendReferrerUpdate(messageId) { await http.request(`/external-referral-updates/doctor/messages/${enc(messageId)}/resend`, { method: 'POST', body: {} }); },
    listInsuranceQueries: (status) => http.request<InsuranceQuery[]>('/insurance-queries', { query: { status } }),
    getInsuranceQuery: (id) => http.request<InsuranceQueryDetail>(`/insurance-queries/${enc(id)}`),
    async answerInsuranceQuery(id, answer, attachments) { await http.request(`/insurance-queries/${enc(id)}/answer`, { method: 'POST', body: { answer, attachments } }); },
    listFollowUps: () => http.request<FollowUpItem[]>('/doctor/follow-ups'),
    listDischargeResults: () => http.request<ResultAfterDischarge[]>('/doctor/discharge-results'),
    async reviewDischargeResult(id, note) {
      await http.request(`/doctor/discharge-results/${enc(id)}/review`, { method: 'POST', body: { note } });
    },
    getFollowUp: (id) => http.request<FollowUpDetail>(`/doctor/follow-ups/${enc(id)}`),
    updateFollowUp: (id, change) => http.request<FollowUpDetail>(`/doctor/follow-ups/${enc(id)}`, { method: 'PATCH', body: change }),
    getReviewSlots: (date) => http.request<ReviewSlots>('/doctor/follow-ups/slots', { query: { date } }),
    getVisitFollowUp: (visitId) => section<VisitFollowUp>(visitId, 'follow-up'),
    saveVisitFollowUp: (visitId, input) => http.request<VisitFollowUp>(`/doctor/patients/${enc(visitId)}/follow-up`, { method: 'PUT', body: input }),
    getChanges: (since) => http.request<Changes>('/doctor/changes', { query: { since } }),
    listMyInpatients: () => http.request<PatientRow[]>('/doctor/patients'),
    getPerformance: (period) => http.request<Performance>('/doctor/performance', { query: { period } }),
    getPayout: (month) => http.request<PayoutStatement>('/doctor/payout', { query: { month } }),
    getOnCall: () => http.request<OnCall>('/doctor/on-call'),
    getHandoverDraft: () => http.request<HandoverDraft>('/doctor/handovers/draft'),
    listHandovers: () => http.request<Handovers>('/doctor/handovers'),
    sendHandover: (input) => http.request<{ id: string }>('/doctor/handovers', { method: 'POST', body: input }),
    acceptHandover: (id) => http.request<Handovers>(`/doctor/handovers/${enc(id)}/accept`, { method: 'POST', body: {} }),
    cancelHandover: (id) => http.request<Handovers>(`/doctor/handovers/${enc(id)}/cancel`, { method: 'POST', body: {} }),
    setHandoverTask: (id, done) => http.request<Handovers>(`/doctor/handover-tasks/${enc(id)}`, { method: 'POST', body: { done } }),
    getInbox: (q) => http.request<Inbox>('/doctor/inbox', { query: { ...(q.category ? { category: q.category } : {}), ...(q.before ? { before: q.before } : {}) } }),
    async readInbox(what) { await http.request('/doctor/inbox/read', { method: 'POST', body: what }); },
    getAlertPreferences: () => http.request<AlertPreferences>('/doctor/alert-preferences'),
    setAlertPreferences: (p) => http.request<AlertPreferences>('/doctor/alert-preferences', { method: 'PUT', body: p }),
    listMyErCases: () => http.request<ErCases>('/doctor/er'),
    async attendErCase(caseId) { await http.request(`/doctor/er/${enc(caseId)}/attend`, { method: 'POST', body: {} }); },
    async admitErCase(caseId) { await http.request(`/doctor/er/${enc(caseId)}/admit`, { method: 'POST', body: {} }); },
    getErCase: (caseId) => http.request<ErCaseDetail>(`/doctor/er/${enc(caseId)}`),
    async requestErAdmission(caseId, input) { await http.request(`/doctor/er/${enc(caseId)}/admission-request`, { method: 'POST', body: input }); },
    async addErDoctorNote(caseId, note) { await http.request(`/doctor/er/${enc(caseId)}/notes`, { method: 'POST', body: note }); },
    listMyOtBookings: () => http.request<OtList>('/doctor/ot'),
    getOtBooking: (id) => http.request<OtBookingDetail>(`/doctor/ot/${enc(id)}`),
    setOtCheck: (id, item, state, note) => http.request<OtBookingDetail>(`/doctor/ot/${enc(id)}/checks/${enc(item)}`, state ? { method: 'PUT', body: { state, note } } : { method: 'DELETE' }),
    getOperations: (visitId) => section<OtBookingDetail[]>(visitId, 'operations'),
    otFilePath: (fileId) => `/doctor/ot-files/${enc(fileId)}`,
    getOpdToday: () => http.request<OpdToday>('/doctor/opd'),
    callNextOpd: () => http.request<{ called: { visitId: string; token: number } | null }>('/doctor/opd/next', { method: 'POST', body: {} }),
    async opdAction(visitId, action) { await http.request(`/doctor/opd/${enc(visitId)}/state`, { method: 'POST', body: { action } }); },
    sendRunningLate: (input) => http.request<RunningLateResult>('/doctor/opd/late', { method: 'POST', body: input }),
    async clearRunningLate() { await http.request('/doctor/opd/late', { method: 'DELETE' }); },
    getAvailability: () => http.request<Availability>('/doctor/availability'),
    setAvailabilityHours: (hours) => http.request<Availability>('/doctor/availability/hours', { method: 'PUT', body: { hours } }),
    addTimeOff: (input) => http.request<Availability>('/doctor/availability/time-off', { method: 'POST', body: input }),
    cancelTimeOff: (id) => http.request<Availability>(`/doctor/availability/time-off/${enc(id)}`, { method: 'DELETE' }),
    getLeaveDays: async (from, to) => (await http.request<{ days: string[] }>('/doctor/leave-days', { query: { from, to } })).days,
    listPendingResults: () => http.request<PendingResults>('/doctor/pending-results'),
    listDischargesToday: () => http.request<DischargesToday>('/doctor/discharges'),
    listTeleconsults: (date) => http.request<{ asOf: string; consults: TeleRow[] }>('/doctor/teleconsults', { query: date ? { date } : {} }),
    getTeleconsult: (id) => http.request<Teleconsult>(`/doctor/teleconsults/${enc(id)}`),
    startTeleconsult: (id, withoutPayment) => http.request<Teleconsult>(`/doctor/teleconsults/${enc(id)}/start`, { method: 'POST', body: { withoutPayment } }),
    getTeleVideoLink: async (id) => (await http.request<{ url: string }>(`/doctor/teleconsults/${enc(id)}/video`, { method: 'POST', body: {} })).url,
    sendTeleMessage: (id, text) => http.request<Teleconsult>(`/doctor/teleconsults/${enc(id)}/messages`, { method: 'POST', body: { text } }),
    endTeleconsult: (id, leaveUnsigned) => http.request<Teleconsult & { prescriptionSent: string }>(`/doctor/teleconsults/${enc(id)}/end`, { method: 'POST', body: { leaveUnsigned } }),
    getAi: () => http.request<AiFeatures>('/doctor/ai'),
    getReadyQuestions: () => http.request<ReadyQuestions>('/doctor/questions'),
    askQuestion: (q) => http.request<QuestionReply>('/doctor/questions', { method: 'POST', body: q, timeoutMs: AI_TIMEOUT_MS }),
    getOverview: (visitId) => http.request<PatientOverview>(`/doctor/patients/${enc(visitId)}/overview`),
    draftBrief: (visitId) => aiCall(visitId, 'brief'),
    draftCaseSheet: (visitId) => aiCall(visitId, 'case-sheet'),
    draftDischargeSummary: (visitId) => aiCall(visitId, 'discharge-summary'),
    draftVoiceNote: (visitId, text) => aiCall(visitId, 'voice-note', { text }),
    async giveRecordingConsent(visitId, evidence) { await aiCall(visitId, 'consent', { evidence }); },
    draftFromConversation: (visitId, text) => aiCall(visitId, 'scribe', { text }),
    getDocumentReading: (id) => http.request<DocumentReading | null>(`/doctor/documents/${enc(id)}/reading`),
    readDocument: (id) => http.request<DocumentReading>(`/doctor/documents/${enc(id)}/reading`, { method: 'POST', body: {}, timeoutMs: AI_TIMEOUT_MS }),
    confirmDocumentReading: (id, input) => http.request<DocumentReading>(`/doctor/documents/${enc(id)}/reading`, { method: 'PUT', body: input }),
    async rejectDocumentReading(id) { await http.request(`/doctor/documents/${enc(id)}/reading`, { method: 'DELETE' }); },
    searchDiagnosisCodes: (system, q) => http.request<{ results: CodeHit[]; serviceDown: boolean }>('/doctor/diagnosis-codes/search', { query: { system, q } }),
    getDiagnosisCodes: (visitId) => http.request<DiagnosisCode[]>(`/doctor/patients/${enc(visitId)}/diagnosis-codes`),
    addDiagnosisCode: (visitId, code) => http.request<DiagnosisCode[]>(`/doctor/patients/${enc(visitId)}/diagnosis-codes`, { method: 'POST', body: code }),
    removeDiagnosisCode: (visitId, id) => http.request<DiagnosisCode[]>(`/doctor/patients/${enc(visitId)}/diagnosis-codes/${enc(id)}`, { method: 'DELETE' }),
    async teleNoShow(id) { await http.request(`/doctor/teleconsults/${enc(id)}/no-show`, { method: 'POST', body: {} }); },
    listDischargePlans: () => http.request<DischargePlans>('/doctor/discharge-plans'),
    getDischargePlan: async (visitId) => (await section<{ plan: DischargePlan | null }>(visitId, 'discharge-plan')).plan,
    async planDischarge(visitId) { await http.request(`/doctor/patients/${enc(visitId)}/discharge-plan`, { method: 'POST', body: {} }); },
    async cancelDischargePlan(visitId) { await http.request(`/doctor/patients/${enc(visitId)}/discharge-plan`, { method: 'DELETE' }); },
    getDischargeSummary: (visitId) => section<DischargeSummary>(visitId, 'discharge-summary'),
    saveDischargeSummary: (visitId, version, sections, aiDrafted) => http.request<DischargeSummary>(`/doctor/patients/${enc(visitId)}/discharge-summary`, { method: 'PUT', body: { version, sections, aiDrafted } }),
    signDischargeSummary: (visitId, version) => http.request<DischargeSummary>(`/doctor/patients/${enc(visitId)}/discharge-summary/sign`, { method: 'POST', body: { version } }),
    getDelegates: () => http.request<Delegates>('/doctor/delegates'),
    addDelegate: (doctorId) => http.request<Delegates>('/doctor/delegates', { method: 'POST', body: { doctorId } }),
    removeDelegate: (id) => http.request<Delegates>(`/doctor/delegates/${enc(id)}`, { method: 'DELETE' }),
    getDay: (date) => http.request<DayView>('/doctor/day', { query: { date } }),
    searchPatients: (q) => http.request<PatientRow[]>('/doctor/search', { query: { q } }),

    getRecord: (visitId) => http.request<RecordSummary>(`/doctor/patients/${enc(visitId)}`),
    getVitals: (visitId) => section<VitalsRow[]>(visitId, 'vitals'),
    getLabs: (visitId) => section<Labs>(visitId, 'labs'),
    getRadiology: (visitId) => section<RadiologyStudy[]>(visitId, 'radiology'),
    getMedicines: (visitId) => section<Medicines>(visitId, 'medicines'),
    getProgressNotes: (visitId) => section<ProgressNote[]>(visitId, 'notes'),
    getDocuments: (visitId) => section<PatientDocument[]>(visitId, 'documents'),
    getNurseOrderCatalog: () => http.request('/nurse-orders/catalog'),
    searchMedicines: (q) => http.request<{ knowledge: DrugKnowledge; results: MedicineHit[] }>('/doctor/medicines/search', { query: { q } }),
    getPrescription: (visitId) => http.request<Prescription>(rxPath(visitId)),
    checkMedicines: (visitId, medicines) => http.request<MedicineCheck>(rxPath(visitId, '/check'), { method: 'POST', body: { medicines } }),
    addMedicines: (visitId, medicines, safetyReason) => http.request<Prescription>(rxPath(visitId, '/medicines'), { method: 'POST', body: { medicines, safetyReason } }),
    stopMedicine: (visitId, itemId, reason) => http.request<Prescription>(rxPath(visitId, `/medicines/${enc(itemId)}/stop`), { method: 'POST', body: { reason } }),
    signPrescription: (visitId, input) => http.request<Prescription>(rxPath(visitId, '/sign'), { method: 'POST', body: input }),
    async sendPrescription(visitId, channel) { await http.request(rxPath(visitId, '/send'), { method: 'POST', body: { channel } }); },
    async getPrescriptionPage(visitId, lang) { return (await http.request<{ html: string }>(rxPath(visitId, '/print'), { query: { lang } })).html; },
    getFavourites: () => http.request<Favourites>('/doctor/favourites'),
    addFavourite: (m) => http.request<Favourites>('/doctor/favourites', { method: 'POST', body: m }),
    removeFavourite: (id) => http.request<Favourites>(`/doctor/favourites/${enc(id)}`, { method: 'DELETE' }),
    saveOrderSet: (id, input) => http.request<Favourites>(id ? `/doctor/order-sets/${enc(id)}` : '/doctor/order-sets', { method: id ? 'PUT' : 'POST', body: input }),
    removeOrderSet: (id) => http.request<Favourites>(`/doctor/order-sets/${enc(id)}`, { method: 'DELETE' }),
    getAntibioticReviews: () => http.request<AntibioticReviews>('/doctor/antibiotic-reviews'),
    reviewAntibiotic: (id, outcome, note) => http.request<AntibioticReviews>(`/doctor/antibiotic-reviews/${enc(id)}`, { method: 'POST', body: { outcome, note } }),
    getNotFilled: () => http.request<NotFilled>('/doctor/prescriptions/not-filled'),
    async placeOrders(visitId, orders) {
      return (await http.request<{ results: OrderResult[] }>(`/doctor/patients/${enc(visitId)}/orders`, { method: 'POST', body: orders })).results;
    },
    listOrders: (visitId) => section<WardOrder[]>(visitId, 'orders'),
    getTemplates: () => http.request<ClinicalTemplates>('/doctor/templates'),
    listCarePlans: (visitId) => section<CarePlan[]>(visitId, 'care-plans'),
    async saveCarePlan(visitId, input, plan) {
      const path = `/doctor/patients/${enc(visitId)}/care-plans`;
      if (plan) await http.request(`${path}/${enc(plan.id)}`, { method: 'PUT', body: { ...input, updatedAt: plan.updatedAt } });
      else await http.request(path, { method: 'POST', body: input });
    },
    async getSpecialties(visitId) {
      return (await section<{ specialties: Specialty[] }>(visitId, 'specialties')).specialties;
    },
    async addSpecialtyEntry(visitId, specialty, data) {
      await http.request(`/doctor/patients/${enc(visitId)}/specialties/${enc(specialty)}`, { method: 'POST', body: { data } });
    },
    async voidSpecialtyEntry(visitId, id, reason) {
      await http.request(`/doctor/patients/${enc(visitId)}/specialty-records/${enc(id)}/void`, { method: 'POST', body: { reason } });
    },
    getStudyViewer: (visitId, orderId) => section<StudyViewer>(visitId, `radiology/${enc(orderId)}/viewer`),
    studyFramePath: (visitId, orderId, f) =>
      `/doctor/patients/${enc(visitId)}/radiology/${enc(orderId)}/frame?source=${f.source}&instance=${enc(f.instance)}&frame=${f.frame}${f.window ? `&center=${f.window.center}&width=${f.window.width}` : ''}`,
    getPreviousVisits: (visitId) => section<PreviousVisit[]>(visitId, 'visits'),
    getFileLink: (path) => http.request<{ url: string; expiresAt: string }>('/doctor/file-links', { method: 'POST', body: { path } }),
    documentFilePath: (documentId) => `/doctor/documents/${enc(documentId)}/file`,
    radiologyImageFilePath: (orderId, imageId) => `/doctor/radiology/orders/${enc(orderId)}/images/${enc(imageId)}/file`,

    async saveCaseSheet(visitId, sheet) {
      await http.request(`/doctor/patients/${enc(visitId)}/case-sheet`, { method: 'PUT', body: sheet });
    },
    async addProgressNote(visitId, note, kind) {
      await http.request(`/doctor/patients/${enc(visitId)}/notes`, { method: 'POST', body: { note, kind } });
    },
    emergencySearch: (q) => http.request<EmergencyMatch[]>('/doctor/emergency-search', { query: { q } }),
    async openBreakGlass(visitId, reason) {
      return http.request<{ expiresAt: string }>(`/doctor/patients/${enc(visitId)}/break-glass`, { method: 'POST', body: { reason } });
    },
  };
}
