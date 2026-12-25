import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/theme';

/** Screens with the bottom tab bar: the button sits above it. */
const TAB_SCREENS = new Set(['/', '/staff', '/ai-summary', '/leaderboard', '/settings']);
const TAB_BAR_HEIGHT = 62;

/**
 * The bot button on every signed-in screen: opens Ask (plain-language
 * questions about the figures). Hidden on Ask itself and while typing.
 */
export function AskButton() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  if (pathname === '/ask' || typing) return null;
  const bottom = (TAB_SCREENS.has(pathname) ? TAB_BAR_HEIGHT + Math.max(insets.bottom, 6) : insets.bottom) + 14;
  return (
    <Pressable
      onPress={() => router.push('/ask')}
      accessibilityRole="button"
      accessibilityLabel="Ask a question about the figures"
      hitSlop={6}
      style={({ pressed }) => [styles.fab, { bottom }, pressed && { backgroundColor: colors.brandPressed }]}>
      <MaterialCommunityIcons name="robot-happy-outline" size={28} color="#fff" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 16,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
});
