import { router } from 'expo-router';

import type { ChatConversation, RecordSummary } from '@/backend/types';
import { ChatRow } from '@/components/ChatRow';
import { TabBody } from '@/components/TabBody';
import { Button, EmptyState, Group, Hint } from '@/components/ui';
import { useCachedLoad } from '@/data/useCachedLoad';
import { useSession } from '@/session/SessionProvider';

/** DA-CHAT-02: every chat about this patient, and starting a new one with the care team. */
export function ChatsTab({ record }: { record: RecordSummary }) {
  const { backend, user } = useSession();
  const load = useCachedLoad<ChatConversation[]>(`chats:visit:${record.visitId}`, () => backend.listChats(record.visitId), { everyMs: 20_000 });
  return (
    <TabBody load={load} label="chats">
      {(chats) => (
        <>
          <Button label="Start a new chat" icon="plus" onPress={() => router.push({ pathname: '/new-chat', params: { visitId: record.visitId, patientName: record.name } })} />
          <Group>
            {chats.length ? (
              chats.map((c, i) => <ChatRow key={c.id} chat={c} me={user?.id} first={i === 0} visitId={record.visitId} />)
            ) : (
              <EmptyState icon="msg" title="No chats about this patient" message="Start one with the nurse, duty doctor, another consultant, pharmacy, physio, dietitian or billing." />
            )}
          </Group>
          <Hint>Photos and documents sent here are saved in this patient’s hospital record, not on your phone.</Hint>
        </>
      )}
    </TabBody>
  );
}
