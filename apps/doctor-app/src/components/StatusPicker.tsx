import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import type { DoctorStatusKind, MyStatus } from '@/backend/types';
import { Icon } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { Sheet } from '@/components/work';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** The prototype's status dots. */
export const STATUS_COLOR: Record<DoctorStatusKind, string> = {
  IN_OPD: '#14b8a6',
  AVAILABLE: '#22c55e',
  IN_PROCEDURE: '#a78bfa',
  DND: '#f59e0b',
  OFF_DUTY: '#94a3b8',
};
export const statusColor = (s: DoctorStatusKind | null | undefined) => (s ? STATUS_COLOR[s] : '#94a3b8');

export const STATUS_KEY = 'status';

/**
 * My status (4.2): a pill on the dark header and the sheet to change it.
 * Colleagues see it; it decides how alerts reach me. Renders nothing on
 * servers without it.
 */
export function StatusPill({ onDark = true }: { onDark?: boolean }) {
  const { backend, status } = useSession();
  const enabled = backend.capabilities.statusAndAlerts;
  const load = useCachedLoad<MyStatus>(enabled ? STATUS_KEY : null, () => backend.getMyStatus());
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState<DoctorStatusKind | null>(null);
  const [fresh, setFresh] = useState<{ s: MyStatus; loadedAt: number | null } | null>(null);
  if (!enabled) return null;
  // What I just chose, until the next load from the server.
  const s = fresh && load.updatedAt === fresh.loadedAt ? fresh.s : load.data;

  const choose = async (k: DoctorStatusKind) => {
    if (status === 'offline') return Alert.alert('You are offline', 'Changing your status needs a connection.');
    setSaving(k);
    try {
      setFresh({ s: await backend.setMyStatus(k), loadedAt: load.updatedAt });
      invalidate(STATUS_KEY);
      setOpen(false);
    } catch (e) {
      Alert.alert('Not saved', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSaving(null);
    }
  };

  const label = s ? [s.label, s.note].filter(Boolean).join(' · ') : 'Status';
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`My status: ${label}. Change`} style={({ pressed }) => [onDark ? st.pill : st.pillLight, pressed && { opacity: 0.85 }]} hitSlop={4}>
        <View style={[st.dot, { backgroundColor: statusColor(s?.status) }]} />
        <Text style={onDark ? st.pillText : st.pillTextLight} numberOfLines={1}>
          {label}
        </Text>
        <Icon name="chev" color={onDark ? '#fff' : colors.muted} size={14} />
      </Pressable>
      <Sheet visible={open} title="My status" onClose={() => setOpen(false)}>
        {(s?.options ?? []).map((o) => {
          const on = s?.status === o.key;
          return (
            <Pressable key={o.key} onPress={() => void choose(o.key)} disabled={!!saving} accessibilityRole="radio" accessibilityState={{ selected: on, busy: saving === o.key }} style={({ pressed }) => [st.opt, on && st.optOn, pressed && { opacity: 0.85 }]}>
              <View style={[st.dotBig, { backgroundColor: STATUS_COLOR[o.key] }]} />
              <View style={{ flex: 1 }}>
                <Text style={st.optLabel}>{o.label}</Text>
                <Text style={st.optDetail}>{o.detail}</Text>
              </View>
              {on ? <Icon name="check" color={colors.brand} size={18} /> : null}
            </Pressable>
          );
        })}
        <Text style={st.note}>Nurses and colleagues see this before they call you. Critical results always reach a doctor: when you are off duty they go to the doctor on duty.</Text>
      </Sheet>
    </>
  );
}

const st = StyleSheet.create({
  pill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, height: 32, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.brandBorder, backgroundColor: colors.brandDarkRaised, maxWidth: '100%' },
  pillLight: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, height: 32, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  pillText: { color: '#fff', fontSize: 13, fontWeight: '600', flexShrink: 1 },
  pillTextLight: { color: colors.text, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  dotBig: { width: 12, height: 12, borderRadius: 6 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: 'transparent' },
  optOn: { borderColor: colors.brand, backgroundColor: colors.brandPale },
  optLabel: { fontSize: 15, fontWeight: '600', color: colors.text },
  optDetail: { fontSize: 12.5, color: colors.muted },
  note: { fontSize: 12.5, color: colors.muted, marginTop: 10, lineHeight: 18 },
});
