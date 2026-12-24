import { router } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StatusPill } from '@/components/StatusPicker';
import { TopBar } from '@/components/TopBar';
import { Group, GroupLabel, Icon, SettingRow } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { appVersion } from '@/device/identity';
import { initials } from '@/lib/format';
import { useSecurity } from '@/security/SecurityProvider';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** Prototype "Me": who is signed in, signed-in devices (DA-AUTH-02), app lock (DA-AUTH-03) and sign out. */
export default function MeScreen() {
  const { user, organization, backend, signOut } = useSession();
  const { biometric } = useSecurity();

  const confirmSignOut = () =>
    Alert.alert('Sign out?', 'Your saved patient data is deleted from this phone. Your PIN stays for the next sign-in.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <TopBar />
      <ScrollView style={s.scroll} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={s.hd}>
          <View style={s.prof}>
            <View style={s.av}>
              <Text style={s.avText}>{initials(user?.name ?? '?')}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.name} accessibilityRole="header">
                {user?.name}
              </Text>
              <Text style={s.small}>{[user?.roleLabel, user?.departmentName].filter(Boolean).join(' · ')}</Text>
            </View>
          </View>
        </View>
        <View style={s.set}>
          {backend.capabilities.statusAndAlerts ? (
            <>
              <GroupLabel>Status and alerts</GroupLabel>
              <View style={{ paddingBottom: 6 }}>
                <StatusPill onDark={false} />
              </View>
              <Group>
                <SettingRow icon="bell" tone="a" label="What reaches me, and how" detail="Urgent, FYI or off for each type · quiet hours" onPress={() => router.push('/alert-settings')} />
                <SettingRow icon="call" tone="b" label="On call now" detail="Doctors on the roster this shift, by department" onPress={() => router.push('/on-call')} last />
              </Group>
            </>
          ) : null}

          <GroupLabel>My work</GroupLabel>
          <Group>
            <SettingRow icon="trend" tone="g" label="My performance" detail="OP, IP, procedures and billing: today to this year" onPress={() => router.push('/performance')} />
            <SettingRow icon="cal" tone="b" label="Calendar" detail="Any day: OPD, admissions, discharges, theatre" onPress={() => router.navigate('/calendar')} />
            <SettingRow icon="ot" tone="v" label="Operation theatre" detail="Your cases today and the next 7 days" onPress={() => router.push('/ot')} last />
          </Group>

          <GroupLabel>Hospital</GroupLabel>
          <Group>
            <SettingRow icon="home" tone="g" label={organization?.name ?? backend.displayName} detail={user?.branchName ?? null} last />
          </Group>

          <GroupLabel>Privacy and security</GroupLabel>
          <Group>
            <SettingRow icon="fp" tone="g" label={biometric.available ? `PIN and ${biometric.label}` : 'PIN'} detail="Locks after 5 minutes away" last={!backend.capabilities.deviceList} />
            {backend.capabilities.deviceList ? <SettingRow icon="phone" label="Signed-in devices" detail="See where you are signed in · sign one out" onPress={() => router.push('/devices')} last /> : null}
          </Group>

          <GroupLabel>Patient data on this phone</GroupLabel>
          <Group>
            <SettingRow icon="wifi" tone="g" label="Saved for offline use" detail="Encrypted. Opens without signal. Deleted after 24 hours and on sign-out." last />
          </Group>

          <Pressable onPress={confirmSignOut} accessibilityRole="button" accessibilityLabel="Sign out and wipe this phone" style={({ pressed }) => [s.out, pressed && { backgroundColor: colors.dangerSoft }]}>
            <Icon name="out" color={colors.danger} size={18} />
            <Text style={s.outText}>Sign out and wipe this phone</Text>
          </Pressable>
          <Text style={s.asof}>{`MedVel Doctor ${appVersion()}`}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brandDark },
  scroll: { flex: 1, backgroundColor: colors.bg },
  hd: { backgroundColor: colors.brandDark, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 18, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  prof: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.brandDarkRaised, borderRadius: 16, padding: 12 },
  av: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#cce7e3', alignItems: 'center', justifyContent: 'center' },
  avText: { color: colors.brandDark, fontSize: 15, fontWeight: '700' },
  name: { color: '#fff', fontSize: 15, fontWeight: '700' },
  small: { color: colors.onDarkMuted, fontSize: 12.5 },
  set: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 40, gap: 6 },
  out: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.dangerBorder, marginTop: 14 },
  outText: { color: colors.danger, fontWeight: '700', fontSize: 15 },
  asof: { fontSize: 12, color: colors.muted, textAlign: 'center', marginTop: 10 },
});
