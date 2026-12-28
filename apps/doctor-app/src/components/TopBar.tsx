import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { HOME } from '@/lib/work';
import { Pressable, StyleSheet, View } from 'react-native';

import { setInboxCount, useInboxCount } from '@/data/inboxCount';
import { useCachedLoad } from '@/data/useCachedLoad';
import { useSession } from '@/session/SessionProvider';
import { colors, font } from '@/theme';

import { Logo } from './Logo';
import { CountBadge, RoundButton } from './ui';
import { Text } from './ui/Text';

/**
 * DA-HOME-01 / prototype `.abar`: the 60px bar on every screen after sign-in.
 * The logo returns Home, the magnifier finds a patient, the bell opens
 * notifications with the number of things waiting, the speech bubble opens chats
 * with the number of unread messages (DA-CHAT-04).
 */
export function TopBar() {
  const n = useInboxCount();
  const { backend, status } = useSession();
  // Reloads with the chat lists ('chats' prefix), so it drops as soon as a chat is read.
  const chats = useCachedLoad<number>('chats:unread', () => backend.getChatUnreadCount(), { everyMs: 30_000 }).data ?? 0;
  // The bar on the screen in front keeps the number current.
  useFocusEffect(
    useCallback(() => {
      if (status !== 'signed-in') return;
      let live = true;
      const refresh = () =>
        void backend
          .getUnreadNotificationCount()
          .then((count) => live && setInboxCount(count))
          .catch(() => undefined);
      refresh();
      const timer = setInterval(refresh, 60_000);
      return () => {
        live = false;
        clearInterval(timer);
      };
    }, [backend, status]),
  );
  return (
    <View style={st.bar}>
      <Pressable onPress={() => router.dismissTo(HOME)} accessibilityRole="button" accessibilityLabel="MedVel, go to Home" style={st.brand} hitSlop={6}>
        <Logo size={28} />
        <Text style={st.brandText}>MedVel</Text>
      </Pressable>
      <View style={st.right}>
        <RoundButton icon="bot" label="Quick questions" onPress={() => router.push('/ask')} />
        <RoundButton icon="search" label="Find a patient" onPress={() => router.push('/search')} />
        <RoundButton icon="msg" label={`Chats${chats ? `, ${chats} unread` : ''}`} onPress={() => router.push('/chats')}>
          {chats ? (
            <View style={st.badge}>
              <CountBadge n={chats} ring={colors.brandDark} />
            </View>
          ) : null}
        </RoundButton>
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
