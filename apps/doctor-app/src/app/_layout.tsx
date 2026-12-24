import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import Constants from 'expo-constants';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useSyncExternalStore } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { connectivity } from '@/api/connectivity';
import { LockScreen } from '@/components/LockScreen';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PrivacyCover } from '@/components/PrivacyCover';
import { PushBridge } from '@/components/PushBridge';
import { StatusScreen } from '@/components/StatusScreen';
import { API_URL, UPDATE_URL_ENV, insecureApiUrlProblem, updateUrl } from '@/config';
import { SecurityProvider, useSecurity } from '@/security/SecurityProvider';
import { SessionProvider, useSession } from '@/session/SessionProvider';
import { http } from '@/session/runtime';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** A tiny request that needs no sign-in: any answer proves the server can be reached again. */
const pingServer = () => http.request('/health', { auth: false, timeoutMs: 5000 });

const slide = { animation: 'slide_from_right' } as const;
const sheet = { animation: 'slide_from_bottom' } as const;

export default function RootLayout() {
  // The prototype's fonts; the splash stays up until they are ready (or failed: system font).
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold });
  if (!fontsLoaded && !fontError) return null;
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <SessionProvider>
          <SecurityProvider>
            <StatusBar style="light" />
            <Gate />
          </SecurityProvider>
        </SessionProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/**
 * Order of checks: app lock first, then the account session.
 *   no PIN yet  -> create PIN
 *   locked      -> unlock (biometrics or PIN): this only opens the app on this phone
 *   unlocked    -> the server confirms the session (refresh) -> home, or sign-in
 *                  server unreachable with saved patient data -> home, read-only, marked offline
 * The navigator stays mounted underneath, so re-locking after 5 minutes in the
 * background returns the doctor to the patient they were looking at.
 */
function Gate() {
  const security = useSecurity();
  const session = useSession();
  const { backend, status } = session;
  const signedIn = status === 'signed-in' || status === 'offline';

  useEffect(() => {
    if (security.status !== 'loading') SplashScreen.hideAsync().catch(() => undefined);
  }, [security.status]);

  useEffect(() => {
    if (security.status === 'unlocked' && status === 'idle') void session.checkSession();
  }, [security.status, status, session]);

  const insecureUrl = insecureApiUrlProblem(API_URL, {
    isDev: __DEV__,
    allowHttp: Constants.expoConfig?.extra?.allowHttp === true,
  });

  let overlay: React.ReactNode = null;
  if (insecureUrl) {
    overlay = <StatusScreen title="Secure server address needed" message={insecureUrl} />;
  } else if (!API_URL) {
    overlay = <StatusScreen title="Server address missing" message="Set EXPO_PUBLIC_API_URL in .env to your server's API address, then restart the app." />;
  } else if (security.status !== 'unlocked') {
    overlay = <LockScreen />;
  } else if (status === 'idle' || status === 'checking') {
    overlay = <StatusScreen title="Checking your sign-in" busy />;
  } else if (status === 'blocked') {
    // Nothing installs by itself; the store opens only when the doctor taps.
    const storeUrl = updateUrl(Platform.OS, UPDATE_URL_ENV, Constants.expoConfig?.android?.package);
    overlay = (
      <StatusScreen
        title="Update needed"
        message={`${session.checkError ?? 'This version of the app is no longer supported.'}${storeUrl ? '' : ' Install the latest version from your app store or your IT team.'}`}
        actions={[
          ...(storeUrl ? [{ label: 'Update the app', onPress: () => void Linking.openURL(storeUrl).catch(() => undefined) }] : []),
          { label: 'Try again', kind: 'secondary' as const, onPress: () => void session.checkSession() },
          { label: 'Sign out', kind: 'secondary' as const, onPress: () => void session.signOut() },
        ]}
      />
    );
  } else if (status === 'unreachable') {
    overlay = (
      <StatusScreen
        title={`Can't reach ${backend.displayName}`}
        message={session.checkError ?? undefined}
        actions={[
          { label: 'Try again', onPress: () => void session.checkSession() },
          { label: 'Sign out', kind: 'secondary', onPress: () => void session.signOut() },
        ]}
      />
    );
  }

  const covered = overlay !== null || !security.appActive;
  // Offline at launch (saved patient data), or a request just failed to reach the server.
  const online = useSyncExternalStore(connectivity.subscribe, connectivity.get);
  const showOffline = signedIn && overlay === null && (status === 'offline' || !online);
  // Opened offline: only a signed-in request proves the session is live again (it then
  // switches to signed-in by itself). Otherwise any answer from the server is enough.
  const check = status === 'offline' ? () => backend.getProfile() : pingServer;

  return (
    <View style={styles.root}>
      {showOffline ? <OfflineBanner serverName={backend.displayName} onRetry={check} onPing={check} /> : null}
      <View style={styles.root} accessibilityElementsHidden={covered} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}>
        <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
          <Stack.Protected guard={signedIn}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="search" options={slide} />
            <Stack.Screen name="notifications" options={slide} />
            <Stack.Screen name="critical/index" options={slide} />
            <Stack.Screen name="critical/[alertId]" options={slide} />
            <Stack.Screen name="alert-settings" options={slide} />
            <Stack.Screen name="on-call" options={slide} />
            <Stack.Screen name="patient/[visitId]" options={slide} />
            <Stack.Screen name="case-sheet/[visitId]" options={sheet} />
            <Stack.Screen name="note/[visitId]" options={sheet} />
            <Stack.Screen name="compare/[visitId]" options={slide} />
            <Stack.Screen name="devices" options={slide} />
            <Stack.Screen name="performance" options={slide} />
            <Stack.Screen name="er" options={slide} />
            <Stack.Screen name="ot" options={slide} />
            <Stack.Screen name="discharges" options={slide} />
            <Stack.Screen name="pending" options={slide} />
            <Stack.Screen name="insured" options={slide} />
          </Stack.Protected>
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="login" />
          </Stack.Protected>
        </Stack>
      </View>
      {overlay ? <View style={StyleSheet.absoluteFill}>{overlay}</View> : null}
      {!security.appActive ? <PrivacyCover /> : null}
      {/* Critical result alerts: a tap opens the result once the app is unlocked. */}
      <PushBridge ready={signedIn && !covered} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
