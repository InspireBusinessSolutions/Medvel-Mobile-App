import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

/** The prototype's five tabs, in its order. */
const TABS: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Home', icon: 'home' },
  patients: { label: 'Patients', icon: 'bed' },
  opd: { label: 'OPD', icon: 'stet' },
  calendar: { label: 'Calendar', icon: 'cal' },
  me: { label: 'Me', icon: 'user' },
};

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, animation: 'none' }} tabBar={(p) => <TabBar {...p} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="patients" />
      <Tabs.Screen name="opd" />
      <Tabs.Screen name="calendar" />
      <Tabs.Screen name="me" />
    </Tabs>
  );
}

/** Prototype `.tab`: 70px white bar; the active tab is teal with its icon in a soft pill. */
function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[st.bar, { height: 70 + insets.bottom, paddingBottom: 6 + insets.bottom }]} accessibilityRole="tablist">
      {state.routes.map((route, i) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const on = state.index === i;
        const press = () => {
          const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!on && !e.defaultPrevented) navigateToTab(route.key);
        };
        return (
          <Pressable key={route.key} onPress={press} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={tab.label} style={st.item}>
            {on ? (
              <View style={st.iconOn}>
                <Icon name={tab.icon} color={colors.brand} />
              </View>
            ) : (
              <Icon name={tab.icon} color={colors.muted} />
            )}
            <Text style={[st.label, on && st.labelOn]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  iconOn: { backgroundColor: colors.brandSoft, borderRadius: 15, paddingVertical: 5, paddingHorizontal: 16 },
  label: { fontSize: 11, color: colors.muted },
  labelOn: { color: colors.brand, fontWeight: '700' },
});
