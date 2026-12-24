import { isRunningInExpoGo } from 'expo';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { Platform } from 'react-native';

/**
 * Critical result alerts on the lock screen (DA-CRIT-01). This phone registers
 * its native push token (Android: Firebase, iPhone: Apple); the server sends
 * through the matching service. The lock screen shows only "Critical result –
 * open app": never a patient or a value (DA-AUTH-05). Without push, critical
 * results still show on Home and in Notifications.
 */
export type PushPlatform = 'android' | 'ios';
export const pushPlatform = (): PushPlatform | null => (Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : null);

export type PushStatus =
  | { state: 'idle' }
  | { state: 'on' }
  | { state: 'denied'; canAskAgain: boolean }
  | { state: 'unavailable'; reason: string }
  | { state: 'error'; reason: string };

/** The server sends critical results on this Android channel (doctorPush.service DOCTOR_URGENT_CHANNEL). */
export const URGENT_CHANNEL = 'urgent';
/** Quiet alerts the doctor set to FYI (doctorPush.service DOCTOR_FYI_CHANNEL). */
export const FYI_CHANNEL = 'fyi';

/** Expo Go has no remote push: needs a development or store build. */
export const remotePushSupported = !isRunningInExpoGo();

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
const IOS_AUTHORIZED = 2;
const IOS_PROVISIONAL = 3;
function allowed(p: Notifications.NotificationPermissionsStatus): boolean {
  if (Platform.OS === 'ios' && p.ios) return p.ios.status === IOS_AUTHORIZED || p.ios.status === IOS_PROVISIONAL;
  return p.granted;
}

function unavailableReason(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/aps-environment|entitlement|APNs|remote notifications/i.test(m)) return 'This build of the app is not set up for Apple push, so critical results cannot reach the lock screen.';
  if (/firebase|google-services|FirebaseApp/i.test(m)) return 'This build of the app has no Firebase set-up, so critical results cannot reach the lock screen.';
  if (/expo go|not supported|unavailable/i.test(m)) return 'Lock-screen alerts need the installed app, not Expo Go.';
  return 'This phone could not be set up for lock-screen alerts.';
}

/** Asks for permission (once), gets this phone's push token and hands it to `register`. Never throws. */
export async function enablePushAlerts(register: (token: string, platform: PushPlatform) => Promise<void>, opts: { ask: boolean } = { ask: true }): Promise<PushStatus> {
  const platform = pushPlatform();
  if (!platform) {
    set({ state: 'unavailable', reason: 'Lock-screen alerts need the Android or iPhone app.' });
    return status;
  }
  if (!remotePushSupported) {
    set({ state: 'unavailable', reason: 'Lock-screen alerts need the installed app, not Expo Go. Critical results still show on Home.' });
    return status;
  }
  try {
    if (platform === 'android') {
      await Notifications.setNotificationChannelAsync(URGENT_CHANNEL, {
        name: 'Critical results',
        description: 'Critical lab results that need you now',
        importance: AndroidImportance.MAX,
        // The lock screen shows the notification text, which never names the patient.
        lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
        vibrationPattern: [0, 400, 200, 400],
        // Honoured only if the doctor lets MedVel override Do Not Disturb.
        bypassDnd: true,
      });
      await Notifications.setNotificationChannelAsync(FYI_CHANNEL, {
        name: 'FYI',
        description: 'Alerts you set to FYI: no sound',
        importance: AndroidImportance.LOW,
        lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
        sound: null,
      });
    }
    let perm = await Notifications.getPermissionsAsync();
    if (!allowed(perm) && perm.canAskAgain && opts.ask) perm = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: false, allowSound: true } });
    if (!allowed(perm)) {
      set({ state: 'denied', canAskAgain: perm.canAskAgain });
      return status;
    }
  } catch (e) {
    set({ state: 'unavailable', reason: unavailableReason(e) });
    return status;
  }
  let token: string;
  try {
    token = (await Notifications.getDevicePushTokenAsync()).data as string;
    if (typeof token !== 'string' || !token) throw new Error('No push token');
  } catch (e) {
    set({ state: 'unavailable', reason: unavailableReason(e) });
    return status;
  }
  try {
    await register(token, platform);
    set({ state: 'on' });
  } catch {
    set({ state: 'error', reason: "Couldn't turn on lock-screen alerts. Tap to try again." });
  }
  return status;
}

const UUID = /^[0-9a-f-]{36}$/i;
const TABS = new Set(['summary', 'vitals', 'labs', 'radiology', 'medicines', 'notes', 'documents', 'visits']);

export type PushTarget = { kind: 'critical'; alertId: string } | { kind: 'patient'; visitId: string; tab: string } | { kind: 'inbox' };

/** The screen a tapped alert opens: a critical result, a patient's record, else Notifications. */
export function routeOf(r: Notifications.NotificationResponse | null): PushTarget {
  const data = r?.notification.request.content.data as Record<string, unknown> | undefined;
  if (data?.type === 'critical_result' && typeof data.alertId === 'string' && UUID.test(data.alertId)) return { kind: 'critical', alertId: data.alertId };
  if (data?.type === 'patient' && typeof data.visitId === 'string' && UUID.test(data.visitId)) {
    return { kind: 'patient', visitId: data.visitId, tab: typeof data.tab === 'string' && TABS.has(data.tab) ? data.tab : 'summary' };
  }
  return { kind: 'inbox' };
}
