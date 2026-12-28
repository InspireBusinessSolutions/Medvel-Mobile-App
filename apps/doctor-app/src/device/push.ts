import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidAudioContentType, AndroidAudioUsage, AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { Linking, Platform } from 'react-native';

/**
 * Urgent alerts on the lock screen (DA-CRIT-03, DBE-02). This phone gives the
 * server its own push token: Firebase on Android, Apple on iPhone. The text
 * never names a patient or a value; the app shows them after unlock.
 */
export type PushPlatform = 'android' | 'ios';
export const pushPlatform = (): PushPlatform | null => (Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : null);

export type PushStatus =
  | { state: 'idle' }
  /** `quiet`: alerts stay silent while the phone is on Do Not Disturb or a Focus. null = cannot tell. */
  | { state: 'on'; quiet: boolean | null }
  | { state: 'denied'; canAskAgain: boolean }
  | { state: 'unavailable'; reason: string }
  | { state: 'error'; reason: string };

/** The server sends to these Android channels (doctorPush.service.ts). */
const URGENT_CHANNEL = 'urgent';
const UPDATES_CHANNEL = 'updates';
/** Expo Go has no remote push. */
export const remotePushSupported = !isRunningInExpoGo();
/** Only a build with Apple's critical alerts entitlement may ask for them (app.config.js). */
const criticalAlerts = Constants.expoConfig?.extra?.criticalAlerts === true;

let status: PushStatus = { state: 'idle' };
const listeners = new Set<() => void>();
function set(next: PushStatus) {
  status = next;
  listeners.forEach((l) => l());
}
export const pushStatus = {
  get: () => status,
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  reset: () => set({ state: 'idle' }),
};

/** Shown while the app is open too. */
export function configureForegroundAlerts() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

/** Notifications.IosAuthorizationStatus: AUTHORIZED = 2, PROVISIONAL = 3. */
function allowed(p: Notifications.NotificationPermissionsStatus): boolean {
  if (Platform.OS === 'ios' && p.ios) return p.ios.status === 2 || p.ios.status === 3;
  return p.granted;
}

/**
 * Urgent alerts get the loudest channel Android allows: heads-up, alarm sound and vibration.
 * Passing Do Not Disturb needs the doctor's permission (openQuietSettings);
 * setting the channel again afterwards turns it on.
 */
async function alertChannels(): Promise<boolean> {
  // Needs a look, but does not break through Do Not Disturb.
  await Notifications.setNotificationChannelAsync(UPDATES_CHANNEL, {
    name: 'Patient updates',
    description: 'Early-warning scores of 5 or 6, results after discharge, check-ins from patients at home, consults, chat messages and insurance queries',
    importance: AndroidImportance.HIGH,
    sound: 'default',
    enableVibrate: true,
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
  });
  await Notifications.setNotificationChannelAsync(URGENT_CHANNEL, {
    name: 'Critical alerts',
    description: 'Critical results, urgent early-warning scores urgent consults and ER admissions that need you now',
    importance: AndroidImportance.MAX,
    bypassDnd: true,
    sound: 'default',
    audioAttributes: { usage: AndroidAudioUsage.ALARM, contentType: AndroidAudioContentType.SONIFICATION },
    enableVibrate: true,
    vibrationPattern: [0, 500, 250, 500, 250, 500],
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
  });
  return (await Notifications.getNotificationChannelAsync(URGENT_CHANNEL))?.bypassDnd === true;
}

function unavailableReason(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/aps-environment|entitlement|APNs|remote notifications/i.test(m)) return 'This build of the app is not set up for Apple push.';
  if (/firebase|google-services|FirebaseApp/i.test(m)) return 'This build of the app has no Firebase set-up.';
  return 'This phone could not be set up for alerts.';
}

/** Asks for permission, gets this phone's token and hands it to `register`. Never throws: see pushStatus. */
export async function enablePush(register: (token: string, platform: PushPlatform) => Promise<void>): Promise<PushStatus> {
  const platform = pushPlatform();
  if (!platform) {
    set({ state: 'unavailable', reason: 'Alerts need the Android or iPhone app.' });
    return status;
  }
  if (!remotePushSupported) {
    set({ state: 'unavailable', reason: 'Alerts need the installed app, not Expo Go.' });
    return status;
  }
  let quiet: boolean | null = null;
  let token: string;
  try {
    // Android 13+ asks for permission only once a channel exists.
    if (platform === 'android') quiet = !(await alertChannels());
    let perm = await Notifications.getPermissionsAsync();
    if (!allowed(perm) && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: false, allowSound: true, allowCriticalAlerts: criticalAlerts } });
    if (!allowed(perm)) {
      set({ state: 'denied', canAskAgain: perm.canAskAgain });
      return status;
    }
    if (platform === 'ios') quiet = perm.ios?.allowsCriticalAlerts !== true;
    token = String((await Notifications.getDevicePushTokenAsync()).data ?? '');
    if (!token) throw new Error('No push token');
  } catch (e) {
    set({ state: 'unavailable', reason: unavailableReason(e) });
    return status;
  }
  try {
    await register(token, platform);
    set({ state: 'on', quiet });
  } catch {
    set({ state: 'error', reason: 'The server could not be told about this phone. Tap to try again.' });
  }
  return status;
}

/** After coming back from the phone's settings: is Do Not Disturb still in the way? */
export async function refreshQuiet() {
  if (Platform.OS !== 'android' || status.state !== 'on') return;
  const quiet = !(await alertChannels().catch(() => false));
  if (status.state === 'on' && status.quiet !== quiet) set({ state: 'on', quiet });
}

/** The phone's own page for letting this app through Do Not Disturb (Android), or its settings. */
export async function openQuietSettings() {
  if (Platform.OS === 'android') {
    try {
      await Linking.sendIntent('android.settings.NOTIFICATION_POLICY_ACCESS_SETTINGS');
      return;
    } catch {
      // Not on every phone: the app's own settings page instead.
    }
  }
  await Linking.openSettings();
}

export interface AlertPush {
  kind: 'critical' | 'news' | 'discharge' | 'consult' | 'chat' | 'insurance' | 'followUp' | 'er' | 'handover' | 'ot' | 'medicine' | 'inbox' | 'plan' | 'tele';
  /** What it is about: the alert, consult, chat, insurance query, follow-up or ER case. */
  alertId: string;
  /** Escalation step this alert was sent for. */
  level: number | undefined;
  receivedAt: string;
}

/** The server's name for each kind, and where it puts the id. */
const KINDS: Record<string, { kind: AlertPush['kind']; id: string } | undefined> = {
  critical_result: { kind: 'critical', id: 'alertId' },
  news_alert: { kind: 'news', id: 'alertId' },
  discharge_result: { kind: 'discharge', id: 'alertId' },
  consult: { kind: 'consult', id: 'consultId' },
  chat: { kind: 'chat', id: 'conversationId' },
  insurance_query: { kind: 'insurance', id: 'queryId' },
  follow_up: { kind: 'followUp', id: 'followUpId' },
  er_case: { kind: 'er', id: 'erCaseId' },
  handover: { kind: 'handover', id: 'handoverId' },
  ot_case: { kind: 'ot', id: 'bookingId' },
  'antibiotic-review': { kind: 'medicine', id: 'visitId' },
  inbox: { kind: 'inbox', id: 'inbox' },
  discharge: { kind: 'plan', id: 'visitId' },
  tele: { kind: 'tele', id: 'teleId' },
};

/** What an alert from the server carries, or null for anything else. */
export function alertPush(n: Notifications.Notification): AlertPush | null {
  const data = n.request.content.data as Record<string, unknown> | undefined;
  const known = typeof data?.type === 'string' ? KINDS[data.type] : undefined;
  const id = known ? data?.[known.id] : undefined;
  if (!data || !known || typeof id !== 'string' || !id) return null;
  const level = Number(data.level);
  // Seconds on iPhone, milliseconds on Android.
  const at = n.date < 1e12 ? n.date * 1000 : n.date;
  return { kind: known.kind, alertId: id, level: data.level != null && Number.isInteger(level) ? level : undefined, receivedAt: new Date(at > 0 ? at : Date.now()).toISOString() };
}

/** Alerts still showing on this phone. */
export async function shownAlertPushes(): Promise<AlertPush[]> {
  if (!pushPlatform()) return [];
  const shown = await Notifications.getPresentedNotificationsAsync().catch(() => []);
  return shown.map(alertPush).filter((x): x is AlertPush => x !== null);
}

/** Takes an alert that has been dealt with off the lock screen. */
export async function clearAlertPush(alertId: string) {
  if (!pushPlatform()) return;
  const shown = await Notifications.getPresentedNotificationsAsync().catch(() => []);
  await Promise.all(shown.filter((n) => alertPush(n)?.alertId === alertId).map((n) => Notifications.dismissNotificationAsync(n.request.identifier).catch(() => undefined)));
}
