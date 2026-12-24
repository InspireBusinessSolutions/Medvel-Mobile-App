import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';

import type { OnCallDoctor, OnCallNow } from '@/backend/types';
import { statusColor } from '@/components/StatusPicker';
import { Hint, Icon } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { Empty, ListCard, Sec, WorkScreen } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors, palette } from '@/theme';

const SLOT = { MORNING: 'Morning shift', EVENING: 'Evening shift', NIGHT: 'Night shift' } as const;

function DoctorRow({ d, last }: { d: OnCallDoctor; last: boolean }) {
  const call = () => {
    if (!d.mobile) return;
    Linking.openURL(`tel:${d.mobile.replace(/[^\d+]/g, '')}`).catch(() => Alert.alert('Could not start the call', d.mobile ?? ''));
  };
  return (
    <View style={[s.row, last && { borderBottomWidth: 0 }]}>
      <View style={[s.dot, { backgroundColor: statusColor(d.status) }]} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.name}>{d.name}</Text>
        <Text style={s.sub}>{[d.statusLabel, `${SLOT[d.slot]} till ${when(d.until)}`].filter(Boolean).join(' · ')}</Text>
      </View>
      {d.mobile ? (
        <Pressable onPress={call} accessibilityRole="button" accessibilityLabel={`Call ${d.name}`} style={({ pressed }) => [s.call, pressed && { backgroundColor: palette.ink50 }]} hitSlop={6}>
          <Icon name="call" color={colors.brand} size={17} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Prototype "On call now" (4.17): doctors on a rostered shift now, by department. */
export default function OnCallScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<OnCallNow>('on-call', () => backend.getOnCallNow(), { everyMs: 5 * 60 * 1000 });
  return (
    <WorkScreen title="On call now" subtitle="From the hospital roster" load={load} label="on-call doctors">
      {(d) => (
        <>
          {d.departments.length ? (
            d.departments.map((dep) => (
              <View key={dep.department} style={{ gap: 6 }}>
                <Sec>{dep.department.toUpperCase()}</Sec>
                <ListCard>
                  {dep.doctors.map((doc, i) => (
                    <DoctorRow key={doc.id} d={doc} last={i === dep.doctors.length - 1} />
                  ))}
                </ListCard>
              </View>
            ))
          ) : (
            <ListCard>
              <Empty>No doctor is on the roster for this shift.</Empty>
            </ListCard>
          )}
          <Hint>Shift times are the hospital’s usual ones (morning 8–2, evening 2–8, night 8–8) until the roster has its own hours. The coloured dot is the status each doctor has set in the app.</Hint>
        </>
      )}
    </WorkScreen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  dot: { width: 10, height: 10, borderRadius: 5 },
  name: { fontSize: 14.5, fontWeight: '600', color: colors.text },
  sub: { fontSize: 12.5, color: colors.muted },
  call: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
});
