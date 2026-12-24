import { router } from 'expo-router';
import { useState, useSyncExternalStore } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Switch, View } from 'react-native';

import type { AlertLevel, AlertSettings, AlertSettingsChange, SentAlert } from '@/backend/types';
import { Hint, Notice } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { CardSec, MChip, PCard, Sec, WorkScreen } from '@/components/work';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { pushStatus } from '@/device/push';
import { when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

const LEVELS: [AlertLevel, string][] = [
  ['URGENT', 'Urgent'],
  ['FYI', 'FYI'],
  ['OFF', 'Off'],
];
const STARTS = ['20:00', '21:00', '22:00', '23:00'];
const ENDS = ['05:00', '06:00', '07:00', '08:00'];

const DELIVERY: Record<SentAlert['delivery'], string> = {
  URGENT: 'Rang your phone',
  FYI: 'Arrived silently',
  HELD: 'Waiting',
  INBOX: 'In the app only',
  FAILED: 'Not delivered',
};

/** Prototype "Alert settings" (4.20): what rings my phone, quiet hours, on call. */
export default function AlertSettingsScreen() {
  const { backend, status } = useSession();
  const load = useCachedLoad<AlertSettings>('alerts:settings', () => backend.getAlertSettings());
  const sent = useCachedLoad<SentAlert[]>('alerts:sent', () => backend.listMyAlerts());
  const push = useSyncExternalStore(pushStatus.subscribe, pushStatus.get);
  const [fresh, setFresh] = useState<{ d: AlertSettings; loadedAt: number | null } | null>(null);
  const [saving, setSaving] = useState(false);
  // What was just saved, until the next load from the server.
  const data = fresh && load.updatedAt === fresh.loadedAt ? fresh.d : load.data;
  const offline = status === 'offline';

  const save = async (change: AlertSettingsChange) => {
    if (offline) return Alert.alert('You are offline', 'Changing alert settings needs a connection.');
    setSaving(true);
    try {
      setFresh({ d: await backend.saveAlertSettings(change), loadedAt: load.updatedAt });
      invalidate('alerts:');
    } catch (e) {
      Alert.alert('Not saved', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <WorkScreen title="Alerts" subtitle="Choose what rings your phone" load={{ ...load, data }} label="alert settings">
      {(d) => (
        <>
          {push.state === 'denied' ? (
            <Notice tone="r" title="Notifications are off for MedVel" onPress={() => void Linking.openSettings()}>
              Critical results cannot reach your lock screen. Tap to open the phone’s settings.
            </Notice>
          ) : push.state === 'unavailable' || push.state === 'error' ? (
            <Notice tone="a" title="Lock-screen alerts are not working on this phone">
              {push.reason}
            </Notice>
          ) : null}
          {d.held ? <Notice tone="b">{`${d.held} alert${d.held === 1 ? ' is' : 's are'} waiting for quiet hours or your procedure to end.`}</Notice> : null}

          <Hint>
            Urgent rings. FYI arrives silently. Off stays in the app only (Home and Notifications).
          </Hint>
          <PCard>
            {d.categories.map((c, i) => (
              <View key={c.key} style={[s.row, i === d.categories.length - 1 && { borderBottomWidth: 0 }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.label}>{c.label}</Text>
                  {c.detail ? <Text style={s.detail}>{c.detail}</Text> : null}
                </View>
                <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel={c.label}>
                  {LEVELS.map(([v, t]) => {
                    const on = c.level === v;
                    const disabled = c.locked || saving;
                    return (
                      <Pressable
                        key={v}
                        onPress={() => void save({ levels: { [c.key]: v } })}
                        disabled={disabled || on}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on, disabled: c.locked }}
                        accessibilityLabel={`${c.label}: ${t}`}
                        style={[s.segBtn, on && (v === 'URGENT' ? s.segUrgent : s.segOn), c.locked && !on && { opacity: 0.35 }]}>
                        <Text style={[s.segText, on && { color: '#fff' }]}>{t}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
          </PCard>

          <Sec>QUIET HOURS</Sec>
          <PCard style={{ gap: 10 }}>
            <View style={s.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>{`Quiet hours ${d.quietHours.start} – ${d.quietHours.end}`}</Text>
                <Text style={s.detail}>{d.quietHours.activeNow ? 'On now. ' : ''}Alerts wait until the morning, in one summary. Critical results still come through.</Text>
              </View>
              <Switch value={d.quietHours.enabled} disabled={saving} onValueChange={(v) => void save({ quietHours: { ...d.quietHours, enabled: v } })} trackColor={{ true: colors.brand }} accessibilityLabel="Quiet hours" />
            </View>
            {d.quietHours.enabled ? (
              <>
                <CardSec>FROM</CardSec>
                <View style={s.chips}>
                  {STARTS.map((t) => (
                    <MChip key={t} label={t} on={d.quietHours.start === t} onPress={() => void save({ quietHours: { ...d.quietHours, start: t } })} />
                  ))}
                </View>
                <CardSec>UNTIL</CardSec>
                <View style={s.chips}>
                  {ENDS.map((t) => (
                    <MChip key={t} label={t} on={d.quietHours.end === t} onPress={() => void save({ quietHours: { ...d.quietHours, end: t } })} />
                  ))}
                </View>
              </>
            ) : null}
            <View style={[s.switchRow, s.topLine]}>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>Ring when I’m on call</Text>
                <Text style={s.detail}>{`During a rostered shift, Urgent alerts ring in quiet hours too.${d.onCallNow ? ' You are on a shift now.' : ''}`}</Text>
              </View>
              <Switch value={d.onCallRings} disabled={saving} onValueChange={(v) => void save({ onCallRings: v })} trackColor={{ true: colors.brand }} accessibilityLabel="Ring when I'm on call" />
            </View>
          </PCard>
          <Hint>{`Times are hospital time (${d.timeZone}). Your status also counts: Do not disturb and Off duty let only critical results through.`}</Hint>

          <Sec>SENT TO YOU RECENTLY</Sec>
          <PCard>
            {sent.data?.length ? (
              sent.data.slice(0, 15).map((a, i, all) => (
                <Pressable
                  key={a.id}
                  disabled={!a.visitId}
                  onPress={() => a.visitId && router.push({ pathname: '/patient/[visitId]', params: { visitId: a.visitId, tab: a.tab ?? 'summary' } })}
                  accessibilityRole="button"
                  style={[s.row, i === all.length - 1 && { borderBottomWidth: 0 }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.label}>{[a.label, a.patientName].filter(Boolean).join(' · ')}</Text>
                    <Text style={[s.detail, a.delivery === 'FAILED' && { color: colors.danger }]}>
                      {[when(a.at), a.delivery === 'HELD' && a.heldUntil ? `Waiting until ${when(a.heldUntil)}` : DELIVERY[a.delivery], a.delivery === 'FAILED' ? a.error : null].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                </Pressable>
              ))
            ) : (
              <Text style={s.detail}>{sent.loading ? 'Loading…' : 'Nothing sent yet.'}</Text>
            )}
          </PCard>
        </>
      )}
    </WorkScreen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border },
  label: { fontSize: 14.5, fontWeight: '600', color: colors.text },
  detail: { fontSize: 12.5, color: colors.muted, lineHeight: 17 },
  seg: { flexDirection: 'row', borderRadius: 10, borderWidth: 1, borderColor: colors.inputBorder, overflow: 'hidden' },
  segBtn: { paddingHorizontal: 10, paddingVertical: 7, backgroundColor: colors.card },
  segOn: { backgroundColor: colors.brand },
  segUrgent: { backgroundColor: colors.danger },
  segText: { fontSize: 12.5, fontWeight: '600', color: colors.label },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  topLine: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
