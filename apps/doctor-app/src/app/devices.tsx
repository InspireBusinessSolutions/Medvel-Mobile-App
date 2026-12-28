import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import type { DeviceSession } from '@/backend/types';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TopBar } from '@/components/TopBar';
import { page } from '@/components/ui';
import { deviceId } from '@/device/identity';
import { formatWhen } from '@/lib/format';
import { THIS_PHONE_SIGNED_OUT, useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';
import { Skeleton } from '@/components/ui/Skeleton';

/**
 * DA-AUTH-02: signed-in devices, with remote sign-out.
 * Signing out a device revokes its session on the server at once; that phone
 * deletes its saved patient data and sign-in the next time it opens the app.
 */

type Load = { state: 'loading' } | { state: 'ok'; devices: DeviceSession[] } | { state: 'error'; message: string; denied: boolean };

function errorText(e: unknown): { message: string; denied: boolean } {
  if (e instanceof ApiError && e.kind === 'forbidden') return { message: 'Your account is not allowed to manage these devices.', denied: true };
  if (e instanceof ApiError && e.kind === 'not_found') return { message: 'That user was not found.', denied: false };
  return { message: e instanceof Error ? e.message : 'Could not load the devices.', denied: false };
}

export default function DevicesScreen() {
  const { backend, status, endLocalSession } = useSession();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [myDeviceId, setMyDeviceId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fetchDevices = useCallback(() => backend.listMyDevices(), [backend]);

  const reload = useCallback(async () => {
    try {
      const devices = await fetchDevices();
      setLoad({ state: 'ok', devices });
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'unauthorized') return; // session ending
      setLoad({ state: 'error', ...errorText(e) });
    }
  }, [fetchDevices]);

  useEffect(() => {
    let active = true;
    deviceId()
      .then((id) => active && setMyDeviceId(id))
      .catch(() => undefined);
    fetchDevices()
      .then((devices) => active && setLoad({ state: 'ok', devices }))
      .catch((e: unknown) => {
        if (!active || (e instanceof ApiError && e.kind === 'unauthorized')) return;
        setLoad({ state: 'error', ...errorText(e) });
      });
    return () => {
      active = false;
    };
  }, [fetchDevices]);

  const onRefresh = async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };

  const revoke = async (d: DeviceSession, isThisPhone: boolean) => {
    setPending(d.id);
    setNotice(null);
    try {
      await backend.revokeMyDevice(d.id);
      if (isThisPhone) {
        await endLocalSession(THIS_PHONE_SIGNED_OUT);
        return;
      }
      setNotice(`${d.name ?? 'The device'} was signed out.`);
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'unauthorized') return;
      if (e instanceof ApiError && e.kind === 'not_found') setNotice('That device was already signed out.');
      else Alert.alert('Could not sign out the device', errorText(e).message);
    } finally {
      setPending(null);
    }
    await reload();
  };

  const confirmRevoke = (d: DeviceSession, isThisPhone: boolean) => {
    const name = d.name ?? 'this device';
    Alert.alert(
      isThisPhone ? 'Sign out this phone?' : `Sign out ${name}?`,
      isThisPhone
        ? 'You will need your password, and a code from your authenticator app, to sign in on this phone again.'
        : 'It is signed out at once. It will need a password and an authenticator code to sign in again, and its saved patient data is deleted the next time it opens the app.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: () => void revoke(d, isThisPhone) },
      ],
    );
  };

  const offline = status === 'offline';
  const title = 'Signed-in devices';
  const subtitle = 'Phones signed in to your account';

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TopBar />
      <ScreenHeader title={title} subtitle={subtitle} />
      <View style={page.body}>
      <ScrollView
        style={page.fill}
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}>
        {notice ? (
          <View style={styles.notice} accessibilityLiveRegion="polite">
            <Ionicons name="checkmark-circle-outline" size={18} color={colors.brand} />
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}

        {load.state === 'loading' ? (
          <Skeleton variant="list" label="Loading devices" />
        ) : load.state === 'error' ? (
          <View style={[styles.card, styles.inline]}>
            <Ionicons name={load.denied ? 'lock-closed-outline' : 'alert-circle-outline'} size={18} color={load.denied ? colors.muted : colors.danger} />
            <Text style={[styles.muted, { flex: 1 }, !load.denied && { color: colors.danger }]}>
              {offline && !load.denied ? 'You are offline, so the device list cannot be loaded.' : load.message}
            </Text>
            {!load.denied ? (
              <Pressable onPress={onRefresh} accessibilityRole="button" style={styles.retry}>
                <Text style={styles.retryText}>Retry</Text>
              </Pressable>
            ) : null}
          </View>
        ) : load.devices.length === 0 ? (
          <View style={[styles.card, styles.inline]}>
            <Ionicons name="phone-portrait-outline" size={18} color={colors.muted} />
            <Text style={[styles.muted, { flex: 1 }]}>No phones are signed in.</Text>
          </View>
        ) : (
          load.devices.map((d) => {
            const isThisPhone = myDeviceId !== null && d.deviceId === myDeviceId;
            const label = d.name ?? 'Unnamed device';
            return (
              <View key={d.id} style={styles.card} accessible={false}>
                <View style={styles.inline}>
                  <Ionicons name={d.platform === 'ios' ? 'logo-apple' : 'logo-android'} size={20} color={colors.brand} />
                  <Text style={styles.deviceName} numberOfLines={1}>
                    {label}
                  </Text>
                  {isThisPhone ? (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>This phone</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.muted}>
                  {[d.platform === 'ios' ? 'iOS' : d.platform === 'android' ? 'Android' : d.platform, d.appVersion ? `app ${d.appVersion}` : null]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
                <Text style={styles.muted}>Signed in {formatWhen(d.signedInAt)}</Text>
                <Text style={styles.muted}>Last active {formatWhen(d.lastActiveAt)}</Text>
                <Pressable
                  onPress={() => confirmRevoke(d, isThisPhone)}
                  disabled={pending !== null}
                  accessibilityRole="button"
                  accessibilityLabel={`Sign out ${isThisPhone ? 'this phone' : label}`}
                  style={({ pressed }) => [styles.revoke, (pressed || pending === d.id) && { opacity: 0.6 }]}>
                  {pending === d.id ? <ActivityIndicator color={colors.danger} /> : <Text style={styles.revokeText}>Sign out</Text>}
                </Pressable>
              </View>
            );
          })
        )}

        <Text style={styles.fine}>
          Lost a phone? Sign it out here. It is signed out on the server at once, and anything it saved is deleted the next time the app opens
          on it.
        </Text>
      </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brandDark },
  body: { paddingHorizontal: 16, paddingTop: 36, gap: 12, paddingBottom: 40 },
  card: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 4 },
  center: { alignItems: 'center', gap: 10, paddingVertical: 24 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  deviceName: { fontSize: 16, fontWeight: '600', color: colors.text, flexShrink: 1 },
  muted: { fontSize: 13, color: colors.muted },
  badge: { backgroundColor: colors.brandSoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { color: colors.brandText, fontSize: 12, fontWeight: '700' },
  revoke: { marginTop: 10, height: 42, borderRadius: 12, borderWidth: 1, borderColor: colors.dangerBorder, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center' },
  revokeText: { color: colors.danger, fontWeight: '700', fontSize: 14 },
  retry: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.dangerSoft },
  retryText: { color: colors.danger, fontWeight: '700', fontSize: 13 },
  notice: { flexDirection: 'row', gap: 8, backgroundColor: colors.brandSoft, borderRadius: 12, padding: 12, alignItems: 'center' },
  noticeText: { flex: 1, color: colors.brandText, fontSize: 13.5, fontWeight: '600' },
  fine: { fontSize: 11.5, color: colors.faint, textAlign: 'center', lineHeight: 16, marginTop: 4 },
});
