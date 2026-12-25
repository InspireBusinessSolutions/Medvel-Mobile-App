import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { invalidate } from '@/data/useCachedLoad';
import { deviceId } from '@/device/identity';
import { alertPush, configureForegroundAlerts, enablePush, pushPlatform, pushStatus, refreshQuiet, remotePushSupported, shownAlertPushes, type AlertPush, type PushPlatform } from '@/device/push';
import { useSession } from '@/session/SessionProvider';

if (Platform.OS !== 'web') configureForegroundAlerts();

/**
 * Connects push to the app (DA-CRIT-03, DA-CRIT-05, DA-EWS-02, DA-PEND-02, DA-CHAT-04, DA-REF-01, DA-INS-02, DA-FU-04, DA-ER-03):
 * registers this phone after sign-in, tells the server which alerts arrived,
 * and opens what a tapped alert is about, once the app is unlocked and signed in.
 * Renders nothing.
 */
export function PushBridge({ ready }: { ready: boolean }) {
  const { backend, status, cacheOwner } = useSession();
  const ownerKey = cacheOwner ? `${cacheOwner.userId}@${cacheOwner.organizationId}` : '';
  const registeredFor = useRef('');
  const readyRef = useRef(false);
  const toOpen = useRef<AlertPush | null>(null);
  const reported = useRef(new Set<string>());

  const report = useCallback(
    (push: AlertPush) => {
      // Only critical results and early-warning alerts keep a record of when they reached the phone.
      if (push.kind !== 'news' && push.kind !== 'critical') return;
      const key = `${push.alertId}:${push.level ?? ''}:${push.receivedAt}`;
      if (reported.current.has(key)) return;
      reported.current.add(key);
      const arrival = { level: push.level, receivedAt: push.receivedAt };
      (push.kind === 'news' ? backend.reportNewsDelivered(push.alertId, arrival) : backend.reportCriticalDelivered(push.alertId, arrival)).catch(() => reported.current.delete(key));
    },
    [backend],
  );
  const openWaiting = useCallback(() => {
    const push = toOpen.current;
    toOpen.current = null;
    if (!push) return;
    switch (push.kind) {
      case 'discharge':
        return router.push('/follow-ups');
      case 'news':
        return router.push({ pathname: '/news/[alertId]', params: { alertId: push.alertId } });
      case 'critical':
        return router.push({ pathname: '/critical/[alertId]', params: { alertId: push.alertId } });
      case 'consult':
        return router.push({ pathname: '/consult/[consultId]', params: { consultId: push.alertId } });
      case 'insurance':
        return router.push({ pathname: '/insurance-query/[queryId]', params: { queryId: push.alertId } });
      case 'chat':
        return router.push({ pathname: '/chat/[conversationId]', params: { conversationId: push.alertId } });
      case 'followUp':
        return router.push({ pathname: '/follow-up/[followUpId]', params: { followUpId: push.alertId } });
      case 'er':
        return router.push({ pathname: '/er-case/[caseId]', params: { caseId: push.alertId } });
      case 'handover':
        return router.push('/handover');
      case 'ot':
        return router.push({ pathname: '/ot-case/[bookingId]', params: { bookingId: push.alertId } });
      case 'medicine':
        return router.push('/antibiotic-reviews');
      case 'plan':
        return router.push('/discharges');
      case 'tele':
        return router.push({ pathname: '/teleconsult/[teleId]', params: { teleId: push.alertId } });
      case 'inbox':
        return router.push({ pathname: '/notifications', params: { tab: 'inbox' } });
    }
  }, []);
  /** Alerts that arrived while the app was closed or locked are reported now, with the time they arrived. */
  const catchUp = useCallback(async () => {
    (await shownAlertPushes()).forEach(report);
  }, [report]);

  useEffect(() => {
    readyRef.current = ready;
    if (!ready) return;
    openWaiting();
    void catchUp();
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' || !readyRef.current) return;
      void catchUp();
      void refreshQuiet();
    });
    return () => sub.remove();
  }, [ready, openWaiting, catchUp]);

  const register = useCallback(async (token: string, platform: PushPlatform) => backend.registerPushDevice({ deviceId: await deviceId(), platform, token }), [backend]);
  useEffect(() => {
    if (!ownerKey) {
      registeredFor.current = '';
      pushStatus.reset();
      return;
    }
    if (status !== 'signed-in' || !ready || registeredFor.current === ownerKey) return;
    registeredFor.current = ownerKey;
    void enablePush(register).then((s) => {
      // Try again at the next sign-in check if the server could not be told.
      if (s.state === 'error') registeredFor.current = '';
    });
  }, [ownerKey, status, ready, register]);

  useEffect(() => {
    if (!pushPlatform() || !remotePushSupported || !ownerKey) return;
    // Firebase and Apple change tokens now and then.
    const token = Notifications.addPushTokenListener((t) => {
      const platform = pushPlatform();
      if (platform && typeof t.data === 'string' && t.data && pushStatus.get().state === 'on') void register(t.data, platform).catch(() => undefined);
    });
    const arrived = Notifications.addNotificationReceivedListener((n) => {
      const push = alertPush(n);
      if (!push || !readyRef.current) return;
      report(push);
      if (push.kind !== 'chat') invalidate('home');
      invalidate('inbox');
      if (push.kind === 'critical') invalidate('critical:list');
      if (push.kind === 'handover') invalidate('handovers');
      if (push.kind === 'ot') invalidate('ot');
      if (push.kind === 'plan') invalidate('discharge-plans');
      if (push.kind === 'tele') invalidate('teleconsults');
      if (push.kind === 'medicine') invalidate('antibiotic-reviews');
      if (push.kind === 'chat') invalidate('chats');
      if (push.kind === 'consult') invalidate('consults');
      if (push.kind === 'insurance') invalidate('insurance');
      if (push.kind === 'followUp') invalidate('follow-up');
      if (push.kind === 'er' || push.kind === 'consult') invalidate('er');
      invalidate(push.kind === 'discharge' ? 'discharge-results' : `${push.kind}:${push.alertId}`);
    });
    return () => {
      token.remove();
      arrived.remove();
    };
  }, [ownerKey, register, report]);

  useEffect(() => {
    if (!pushPlatform()) return;
    const tapped = (r: Notifications.NotificationResponse) => {
      const push = alertPush(r.notification);
      if (!push) return;
      toOpen.current = push;
      if (readyRef.current) {
        report(push);
        openWaiting();
      }
    };
    const sub = Notifications.addNotificationResponseReceivedListener(tapped);
    // The app was started by tapping an alert.
    Notifications.getLastNotificationResponseAsync()
      .then((r) => {
        if (!r) return;
        void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
        tapped(r);
      })
      .catch(() => undefined);
    return () => sub.remove();
  }, [openWaiting, report]);

  return null;
}
