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
 *   GET  /doctor/emergency-search?q=,  POST /doctor/patients/:visitId/break-glass
 *   GET  /doctor/documents/:id/file
 *   GET  /doctor/critical-results, /doctor/critical-results/:alertId, /doctor/doctors?q=
 *   POST /doctor/critical-results/:alertId/acknowledge, /doctor/critical-results/:alertId/reassign
 *   PUT  /doctor/push-device,  DELETE /doctor/push-device/:deviceId
 *   GET|PUT /doctor/status, GET|PUT /doctor/alert-settings, GET /doctor/alerts, GET /doctor/on-call
 * Every /doctor route checks that the patient is under this doctor (treating,
 * care team, sent a critical result on it, or an open break-glass window). Every /auth route shares one rate
 * limit (15 requests per 15 minutes per IP), so the app refreshes only when it must.
 */
import type { ApiClient } from '../../api/client';
import type {
  AppUser,
  AuthenticatorEnrollment,
  Backend,
  Changes,
  AlertSettings,
  CriticalAlertDetail,
  CriticalAlerts,
  Credentials,
  DeviceIdentity,
  DoctorOption,
  MyStatus,
  OnCallNow,
  SentAlert,
  DoctorHome,
  DayView,
  DischargesToday,
  DoctorProfile,
  EmergencyMatch,
  ErCases,
  Labs,
  Medicines,
  OpdToday,
  OtList,
  PatientDocument,
  PatientRow,
  PendingResults,
  Performance,
  PreviousVisit,
  ProgressNote,
  RadiologyStudy,
  RecordSummary,
  VitalsRow,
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

  return {
    id: 'medvel',
    displayName: 'MedVel',
    organizationLabel: 'Hospital code',
    capabilities: { deviceList: true, authenticatorEnrollment: true, criticalWorkflow: true, pushAlerts: true, statusAndAlerts: true },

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
    getChanges: (since) => http.request<Changes>('/doctor/changes', { query: { since } }),
    listMyInpatients: () => http.request<PatientRow[]>('/doctor/patients'),
    getPerformance: (period) => http.request<Performance>('/doctor/performance', { query: { period } }),
    listMyErCases: () => http.request<ErCases>('/doctor/er'),
    listMyOtBookings: () => http.request<OtList>('/doctor/ot'),
    getOpdToday: () => http.request<OpdToday>('/doctor/opd'),
    listPendingResults: () => http.request<PendingResults>('/doctor/pending-results'),
    listDischargesToday: () => http.request<DischargesToday>('/doctor/discharges'),
    getDay: (date) => http.request<DayView>('/doctor/day', { query: { date } }),
    searchPatients: (q) => http.request<PatientRow[]>('/doctor/search', { query: { q } }),

    getRecord: (visitId) => http.request<RecordSummary>(`/doctor/patients/${enc(visitId)}`),
    getVitals: (visitId) => section<VitalsRow[]>(visitId, 'vitals'),
    getLabs: (visitId) => section<Labs>(visitId, 'labs'),
    getRadiology: (visitId) => section<RadiologyStudy[]>(visitId, 'radiology'),
    getMedicines: (visitId) => section<Medicines>(visitId, 'medicines'),
    getProgressNotes: (visitId) => section<ProgressNote[]>(visitId, 'notes'),
    getDocuments: (visitId) => section<PatientDocument[]>(visitId, 'documents'),
    getPreviousVisits: (visitId) => section<PreviousVisit[]>(visitId, 'visits'),
    documentFilePath: (documentId) => `/doctor/documents/${enc(documentId)}/file`,

    async saveCaseSheet(visitId, sheet) {
      await http.request(`/doctor/patients/${enc(visitId)}/case-sheet`, { method: 'PUT', body: sheet });
    },
    async addProgressNote(visitId, note) {
      await http.request(`/doctor/patients/${enc(visitId)}/notes`, { method: 'POST', body: { note } });
    },
    emergencySearch: (q) => http.request<EmergencyMatch[]>('/doctor/emergency-search', { query: { q } }),
    async openBreakGlass(visitId, reason) {
      return http.request<{ expiresAt: string }>(`/doctor/patients/${enc(visitId)}/break-glass`, { method: 'POST', body: { reason } });
    },

    listCriticalResults: () => http.request<CriticalAlerts>('/doctor/critical-results'),
    getCriticalResult: (alertId) => http.request<CriticalAlertDetail>(`/doctor/critical-results/${enc(alertId)}`),
    acknowledgeCriticalResult: (alertId, kind, note) =>
      http.request<CriticalAlertDetail>(`/doctor/critical-results/${enc(alertId)}/acknowledge`, {
        method: 'POST',
        body: { kind: kind === 'ACTING' ? 'acting' : 'known_expected', ...(note?.trim() ? { note: note.trim() } : {}) },
      }),
    reassignCriticalResult: (alertId, toDoctorId, reason) =>
      http.request<CriticalAlertDetail>(`/doctor/critical-results/${enc(alertId)}/reassign`, { method: 'POST', body: { toDoctorId, reason } }),
    listDoctors: (q) => http.request<DoctorOption[]>('/doctor/doctors', { query: { q } }),
    async registerPushDevice(deviceId, platform, token) {
      await http.request('/doctor/push-device', { method: 'PUT', body: { deviceId, platform, token } });
    },
    async unregisterPushDevice(deviceId) {
      await http.request<void>(`/doctor/push-device/${enc(deviceId)}`, { method: 'DELETE' });
    },

    getMyStatus: () => http.request<MyStatus>('/doctor/status'),
    setMyStatus: (status, note) => http.request<MyStatus>('/doctor/status', { method: 'PUT', body: { status, ...(note !== undefined ? { note } : {}) } }),
    getOnCallNow: () => http.request<OnCallNow>('/doctor/on-call'),
    getAlertSettings: () => http.request<AlertSettings>('/doctor/alert-settings'),
    saveAlertSettings: (change) => http.request<AlertSettings>('/doctor/alert-settings', { method: 'PUT', body: change }),
    listMyAlerts: () => http.request<SentAlert[]>('/doctor/alerts'),
  };
}
