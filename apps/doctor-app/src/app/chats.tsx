import { router } from 'expo-router';
import { useState } from 'react';

import type { ChatConversation } from '@/backend/types';
import { ChatRow, chatTitle } from '@/components/ChatRow';
import { Chip, ChipRow, EmptyState, Group, Hint, Notice, RoundButton } from '@/components/ui';
import { WorkScreen } from '@/components/work';
import { useOutbox } from '@/data/chatOutbox';
import { useCachedLoad } from '@/data/useCachedLoad';
import { useSession } from '@/session/SessionProvider';

type Filter = 'all' | 'unread' | 'patients';

/** DA-CHAT-01, DA-CHAT-04: all my chats, newest first, with unread counts. */
export default function ChatsScreen() {
  const { backend, user } = useSession();
  const load = useCachedLoad<ChatConversation[]>('chats', () => backend.listChats(), { everyMs: 20_000 });
  const waiting = useOutbox();
  const [filter, setFilter] = useState<Filter>('all');
  const all = load.data ?? [];
  const unread = all.filter((c) => c.unreadCount > 0);
  const about = all.filter((c) => c.patientId);
  const shown = filter === 'unread' ? unread : filter === 'patients' ? about : all;
  const failed = waiting.filter((m) => m.failed);
  const failedIn = all.find((c) => c.id === failed[0]?.conversationId);
  return (
    <WorkScreen
      title="Chats"
      subtitle="Doctors, nurses, pharmacy, billing and the TPA desk"
      load={load}
      label="chats"
      right={<RoundButton icon="plus" label="Start a new chat" onPress={() => router.push('/new-chat')} />}
      extra={
        <ChipRow>
          <Chip label="All" count={all.length} on={filter === 'all'} onPress={() => setFilter('all')} />
          <Chip label="Unread" count={unread.length} on={filter === 'unread'} onPress={() => setFilter('unread')} />
          <Chip label="About a patient" count={about.length} on={filter === 'patients'} onPress={() => setFilter('patients')} />
        </ChipRow>
      }>
      {() => (
        <>
          {failed.length ? (
            <Notice tone="r" title={`${failed.length} message${failed.length === 1 ? '' : 's'} not sent`} onPress={failedIn ? () => router.push({ pathname: '/chat/[conversationId]', params: { conversationId: failedIn.id } }) : undefined}>
              {failedIn ? `To ${chatTitle(failedIn, user?.id)}. Open the chat to send again or delete.` : 'Open the chat to send again or delete.'}
            </Notice>
          ) : waiting.length ? (
            <Notice tone="a">{`${waiting.length} message${waiting.length === 1 ? ' is' : 's are'} waiting for a connection and will be sent then.`}</Notice>
          ) : null}
          <Group>
            {shown.length ? (
              shown.map((c, i) => <ChatRow key={c.id} chat={c} me={user?.id} first={i === 0} showPatient />)
            ) : (
              <EmptyState icon="msg" title={filter === 'unread' ? 'Nothing unread' : filter === 'patients' ? 'No chats about a patient' : 'No chats yet'} message={filter === 'unread' ? undefined : 'Start one with the plus button, or from a patient’s Chats tab.'} />
            )}
          </Group>
          <Hint>A new message alerts you with the sender’s name only. The text shows after you unlock the app.</Hint>
        </>
      )}
    </WorkScreen>
  );
}
