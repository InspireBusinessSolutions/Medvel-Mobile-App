import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

import { invalidate } from '@/data/useCachedLoad';
import { deviceId } from '@/device/identity';
import { configureForegroundAlerts, enablePushAlerts, pushPlatform, pushStatus, remotePushSupported, routeOf, type PushPlatform, type PushTarget } from '@/device/push';
import { useSession } from '@/session/SessionProvider';

configureForegroundAlerts();

/**
 * Connects push to the app: registers this phone after sign-in (and when its
 * token changes), refreshes Home when an alert arrives, and opens the critical
 * result when one is tapped, only once the app is unlocked (the alert itself
 * carries no patient data). Renders nothing.
 */
export function PushBridge({ ready }: { ready: boolean }) {
  const { backend, status, cacheOwner } = useSession();
  const ownerKey = cacheOwner ? `${cacheOwner.userId}@${cacheOwner.organizationId}` : '';
  const registeredFor = useRef('');
  const pending = useRef<PushTarget | null>(null);
  const enabled = backend.capabilities.pushAlerts;
  const readyRef = useRef(ready);

  const openNow = useCallback(() => {
    const target = pending.current;
    pending.current = null;
    invalidate('home');
    invalidate('crit:');
    invalidate('alerts:');
    if (!target) return;
    if (target.kind === 'critical') router.push({ pathname: '/critical/[alertId]', params: { alertId: target.alertId } });
    else if (target.kind === 'patient') router.push({ pathname: '/patient/[visitId]', params: { visitId: target.visitId, tab: target.tab } });
    else router.push('/notifications');
  }, []);
  const openSoon = useRef(openNow);

  useEffect(() => {
    readyRef.current = ready;
    openSoon.current = openNow;
    if (ready && pending.current) openNow();
  }, [ready, openNow]);

  // Register once per signed-in doctor on this phone (online only).
  useEffect(() => {
    if (!enabled) return;
    if (!ownerKey) {
      registeredFor.current = '';
      pushStatus.reset();
      return;
    }
    if (status !== 'signed-in' || registeredFor.current === ownerKey) return;
    registeredFor.current = ownerKey;
    const register = async (token: string, platform: PushPlatform) => backend.registerPushDevice(await deviceId(), platform, token);
    void enablePushAlerts(register).then((s) => {
      if (s.state === 'error') registeredFor.current = '';
    });
  }, [backend, enabled, ownerKey, status]);

  // Firebase rotates tokens: tell the server.
  useEffect(() => {
    if (!enabled || !ownerKey || !remotePushSupported) return;
    const sub = Notifications.addPushTokenListener((t) => {
      const platform = pushPlatform();
      if (platform && typeof t.data === 'string' && t.data && pushStatus.get().state === 'on') {
        void deviceId().then((id) => backend.registerPushDevice(id, platform, t.data as string).catch(() => undefined));
      }
    });
    return () => sub.remove();
  }, [backend, enabled, ownerKey]);

  // An alert arrived while the app is open: refresh Home and the critical list.
  useEffect(() => {
    if (!enabled || !ownerKey) return;
    const sub = Notifications.addNotificationReceivedListener(() => {
      invalidate('home');
      invalidate('crit:');
      invalidate('alerts:');
    });
    return () => sub.remove();
  }, [enabled, ownerKey]);

  // A tapped alert opens the critical result, after unlock if the app was locked.
  useEffect(() => {
    if (!enabled) return;
    const tapped = (r: Notifications.NotificationResponse) => {
      pending.current = routeOf(r);
      if (readyRef.current) openSoon.current();
    };
    const sub = Notifications.addNotificationResponseReceivedListener(tapped);
    Notifications.getLastNotificationResponseAsync()
      .then((r) => {
        if (!r) return;
        void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
        tapped(r);
      })
      .catch(() => undefined);
    return () => sub.remove();
  }, [enabled]);

  return null;
}
