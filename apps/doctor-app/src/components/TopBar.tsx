import { router } from 'expo-router';
import { HOME } from '@/lib/work';
import { Pressable, StyleSheet, View } from 'react-native';

import { useInboxCount } from '@/data/inboxCount';
import { colors, font } from '@/theme';

import { Logo } from './Logo';
import { CountBadge, RoundButton } from './ui';
import { Text } from './ui/Text';

/**
 * DA-HOME-01 / prototype `.abar`: the 60px bar on every screen after sign-in.
 * The logo returns Home, the magnifier finds a patient, the bell opens
 * notifications with the number of things waiting.
 */
export function TopBar() {
  const n = useInboxCount();
  return (
    <View style={st.bar}>
      <Pressable onPress={() => router.dismissTo(HOME)} accessibilityRole="button" accessibilityLabel="MedVel, go to Home" style={st.brand} hitSlop={6}>
        <Logo size={28} />
        <Text style={st.brandText}>MedVel</Text>
      </Pressable>
      <View style={st.right}>
        <RoundButton icon="search" label="Find a patient" onPress={() => router.push('/search')} />
        <RoundButton icon="bell" label={`Notifications${n ? `, ${n} waiting` : ''}`} onPress={() => router.push('/notifications')}>
          {n ? (
            <View style={st.badge}>
              <CountBadge n={n} ring={colors.brandDark} />
            </View>
          ) : null}
        </RoundButton>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  bar: { height: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, backgroundColor: colors.brandDark },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  brandText: { fontFamily: font.display, color: '#fff', fontSize: 18, fontWeight: '700' },
  right: { flexDirection: 'row', gap: 8 },
  badge: { position: 'absolute', top: 0, right: -2 },
});
