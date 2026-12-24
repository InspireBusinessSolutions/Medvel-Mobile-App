import { router } from 'expo-router';

import type { ChatConversation } from '@/backend/types';
import { ListRow, Pill } from '@/components/ui';
import { when } from '@/lib/clinical';

/** What a chat is called: its title, or the other people in it. */
export const chatTitle = (c: ChatConversation, me: string | undefined) => c.title || c.members.filter((m) => m.id !== me).map((m) => m.name).join(', ') || 'Chat';

export function ChatRow({ chat, me, first, visitId, showPatient }: { chat: ChatConversation; me: string | undefined; first?: boolean; visitId?: string; showPatient?: boolean }) {
  const last = chat.lastMessage;
  const text = last ? `${last.senderId === me ? 'You: ' : chat.kind === 'GROUP' ? `${last.senderName}: ` : ''}${last.text || (last.hasAttachment ? 'Attachment' : '')}` : null;
  const body = [showPatient && chat.patientName ? `About ${chat.patientName}` : null, !chat.member ? `${chat.members.length} people. You are not in this chat.` : (text ?? 'No messages yet')].filter(Boolean).join('\n');
  const visit = visitId ?? chat.visitId;
  return (
    <ListRow
      first={first}
      icon={chat.kind === 'GROUP' ? 'ppl' : 'msg'}
      tone={chat.unreadCount ? 'g' : 'n'}
      title={chatTitle(chat, me)}
      time={when(last?.createdAt ?? chat.updatedAt)}
      body={body}
      tags={chat.unreadCount ? <Pill tone="good">{`${chat.unreadCount} unread`}</Pill> : !chat.member && chat.canJoin ? <Pill tone="info">Join</Pill> : undefined}
      unread={chat.unreadCount > 0}
      onPress={chat.member || chat.canJoin ? () => router.push({ pathname: '/chat/[conversationId]', params: { conversationId: chat.id, ...(visit ? { visitId: visit } : {}) } }) : undefined}
    />
  );
}
