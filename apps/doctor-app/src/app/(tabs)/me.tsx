import { router } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TopBar } from '@/components/TopBar';
import { Group, GroupLabel, Icon, SettingRow } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { outboxCount } from '@/data/chatOutbox';
import { appVersion, deviceId } from '@/device/identity';
import { enablePush, openQuietSettings, pushStatus, type PushStatus } from '@/device/push';
import { initials } from '@/lib/format';
import { useSecurity } from '@/security/SecurityProvider';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** Prototype "Me": who is signed in, signed-in devices (DA-AUTH-02), app lock (DA-AUTH-03) and sign out. */
export default function MeScreen() {
  const { user, organization, backend, signOut } = useSession();
  const { biometric } = useSecurity();

  const confirmSignOut = () => {
    const unsent = outboxCount();
    Alert.alert('Sign out?', `${unsent ? `${unsent} chat message${unsent === 1 ? ' has' : 's have'} not been sent and will be lost. ` : ''}Your saved patient data is deleted from this phone. Your PIN stays for the next sign-in.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);
  };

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
          <GroupLabel>My work</GroupLabel>
          <Group>
            <SettingRow icon="trend" tone="g" label="My performance" detail="OP, IP, procedures and billing: today to this year" onPress={() => router.push('/performance')} />
            <SettingRow icon="doc" tone="b" label="My payout" detail="Fees per bill, the rule used, tax, paid and due" onPress={() => router.push('/payout')} />
            <SettingRow icon="phone" tone="r" label="Who is on call" detail="By department: call or chat" onPress={() => router.push('/on-call')} />
            <SettingRow icon="video" tone="b" label="Teleconsults" detail="Video and chat consultations today" onPress={() => router.push('/teleconsults')} />
            <SettingRow icon="bed" tone="g" label="Discharges" detail="Planned today, and what each one waits for" onPress={() => router.push('/discharges')} />
            <SettingRow icon="edit" tone="a" label="Who signs for me" detail="Doctors who may sign my discharge summaries" onPress={() => router.push('/delegates')} />
            <SettingRow icon="user" tone="v" label="Handover" detail="Pass your patients on, or accept a handover" onPress={() => router.push('/handover')} />
            <SettingRow icon="cal" tone="b" label="Calendar" detail="Any day: OPD, admissions, discharges, theatre" onPress={() => router.navigate('/calendar')} />
            <SettingRow icon="clock" tone="g" label="My availability" detail="OPD days and hours, blocked times and leave" onPress={() => router.push('/availability')} />
            <SettingRow icon="pill" tone="a" label="Antibiotic reviews" detail="After 48 to 72 hours, with the culture" onPress={() => router.push('/antibiotic-reviews')} />
            <SettingRow icon="pill" tone="b" label="Not filled here" detail="Prescriptions our pharmacy did not sell" onPress={() => router.push('/not-filled')} />
            <SettingRow icon="cal" tone="b" label="Follow-ups" detail="Reviews due, missed, and flagged results" onPress={() => router.push('/follow-ups')} />
            <SettingRow icon="msg" tone="g" label="Chats" detail="Doctors, nurses, pharmacy, billing and the TPA desk" onPress={() => router.push('/chats')} />
            <SettingRow icon="stet" tone="v" label="Consults" detail="Opinions, transfers of care, and your response times" onPress={() => router.push('/consults')} />
            <SettingRow icon="shield" tone="a" label="Insurance queries" detail="Questions from the TPA desk" onPress={() => router.push('/insurance-queries')} />
            <SettingRow icon="ot" tone="v" label="Operation theatre" detail="Your cases today and the next 7 days" onPress={() => router.push('/ot')} last />
          </Group>

          <GroupLabel>Urgent alerts</GroupLabel>
          <Group>
            <AlertsRow />
            <SettingRow icon="flask" tone="r" label="Critical results" detail="Waiting for an answer, and the last 48 hours" onPress={() => router.push('/critical')} />
            <SettingRow icon="bell" tone="b" label="Quiet hours and other alerts" detail="Choose what rings, and when. Urgent alerts always ring." onPress={() => router.push('/alert-settings')} last />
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

/** DA-CRIT-03: are critical results and early-warning alerts able to reach this phone, also on Do Not Disturb? */
function AlertsRow() {
  const { backend } = useSession();
  const push = useSyncExternalStore(pushStatus.subscribe, pushStatus.get);
  const retry = () => void enablePush(async (token, platform) => backend.registerPushDevice({ deviceId: await deviceId(), platform, token }));
  const row = alertsRow(push);
  const onPress = push.state === 'error' || (push.state === 'denied' && push.canAskAgain) ? retry : push.state === 'denied' ? () => void Linking.openSettings() : push.state === 'on' && push.quiet ? () => void openQuietSettings() : undefined;
  return <SettingRow icon="warn" tone={row.ok ? 'g' : 'r'} label={row.label} detail={row.detail} onPress={onPress} />;
}

function alertsRow(p: PushStatus): { ok: boolean; label: string; detail: string } {
  switch (p.state) {
    case 'on':
      if (!p.quiet) return { ok: true, label: 'Critical alerts: on', detail: 'They sound on the lock screen, also on Do Not Disturb' };
      return { ok: false, label: 'Critical alerts: silent on Do Not Disturb', detail: 'Tap to let MedVel Doctor through in the phone settings' };
    case 'denied':
      return { ok: false, label: 'Critical alerts: off', detail: 'This phone does not allow alerts from MedVel Doctor. Tap to allow them.' };
    case 'unavailable':
      return { ok: false, label: 'Critical alerts: only inside the app', detail: p.reason };
    case 'error':
      return { ok: false, label: 'Critical alerts: not set up', detail: p.reason };
    default:
      return { ok: true, label: 'Critical alerts', detail: 'Setting up alerts on this phone' };
  }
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
