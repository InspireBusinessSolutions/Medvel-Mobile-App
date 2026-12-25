import { router } from 'expo-router';
import { Linking, View } from 'react-native';

import type { DoctorStatus, OnCall } from '@/backend/types';
import { Hint, Notice } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { useAction } from '@/components/useAction';
import { Empty, PCard, Pc2, Sec, SmallButton, WorkScreen, type ChipTone } from '@/components/work';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

export const DOCTOR_STATUS: Record<DoctorStatus, [string, ChipTone]> = { AVAILABLE: ['Available', 'g'], IN_OT: ['In theatre', 'a'], IN_OPD: ['In OPD', 'b'], OFF_DUTY: ['Off duty', ''] };

/** DA-HO-01: who is on call now, by department. Critical results, consults and ER requests use the same list. */
export default function OnCallScreen() {
  const { backend, user } = useSession();
  const load = useCachedLoad<OnCall>('on-call', () => backend.getOnCall(), { everyMs: 60_000 });
  const act = useAction();
  const chat = (id: string) => void act.run(id, async () => {
    const c = await backend.createChat({ recipientIds: [id] });
    invalidate('chats');
    router.push({ pathname: '/chat/[conversationId]', params: { conversationId: c.id } });
  });
  return (
    <WorkScreen title="On call now" subtitle="From the duty roster" load={load} label="the on-call list">
      {(d) => (
        <>
          {act.error ? <Notice tone="r">{act.error}</Notice> : null}
          {!d.doctors.length ? <Empty>No doctor is on the roster for this hour. Ask the hospital office to fill the duty roster.</Empty> : null}
          {[...new Set(d.doctors.map((x) => x.department))].map((dep) => (
            <View key={dep} style={{ gap: 8 }}>
              <Sec>{dep.toUpperCase()}</Sec>
              {d.doctors.filter((x) => x.department === dep).map((x) => (
                <PCard key={x.id}>
                  <View style={{ gap: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: colors.text }}>{x.name}</Text>
                      <Pc2 tone={DOCTOR_STATUS[x.status][1]}>{DOCTOR_STATUS[x.status][0]}</Pc2>
                    </View>
                    {x.id === user?.id ? (
                      <Text style={{ fontSize: 13, color: colors.muted }}>This is you.</Text>
                    ) : (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        {x.mobile ? <SmallButton primary icon="phone" label="Call" accessibilityLabel={`Call ${x.name}`} onPress={() => void Linking.openURL(`tel:${x.mobile!.replace(/[^\d+]/g, '')}`)} /> : <Text style={{ fontSize: 13, color: colors.muted }}>No phone number saved</Text>}
                        <SmallButton icon="msg" label="Chat" accessibilityLabel={`Chat with ${x.name}`} onPress={() => chat(x.id)} />
                      </View>
                    )}
                  </View>
                </PCard>
              ))}
            </View>
          ))}
          <Hint>Critical results, consults and ER requests go to the doctors on this list.</Hint>
        </>
      )}
    </WorkScreen>
  );
}
