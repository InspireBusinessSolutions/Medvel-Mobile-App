import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ChatAttachment, ChatConversation, ChatMessage, ChatPage } from '@/backend/types';
import { chatTitle } from '@/components/ChatRow';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, EmptyState, Hint, Icon, ListRow, LoadError, Notice, Pill, RoundButton, page } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text, TextInput } from '@/components/ui/Text';
import { Sheet } from '@/components/work';
import { attachToChat, type PickSource } from '@/data/chatAttachments';
import { discardMessage, onMessageSent, queueMessage, retryMessage, useOutbox, type OutboxMessage } from '@/data/chatOutbox';
import { openChatFile, storedImage } from '@/data/openDocument';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { clearAlertPush } from '@/device/push';
import { fileSize } from '@/lib/clinical';
import { clockOf, dateKeyOf, dayName } from '@/lib/work';
import { HOSPITAL_TIME_ZONE } from '@/config';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

type Row = { key: string; day: string; m: ChatMessage } | { key: string; day: string; waiting: OutboxMessage };

/** Newer copies win: they carry the latest read receipts. */
function merge(a: ChatMessage[], b: ChatMessage[]): ChatMessage[] {
  const all = new Map(a.map((m) => [m.id, m]));
  b.forEach((m) => all.set(m.id, m));
  return [...all.values()].sort((x, y) => (x.createdAt === y.createdAt ? 0 : x.createdAt < y.createdAt ? -1 : 1));
}

/** What was typed but not sent, until the app closes. */
const drafts = new Map<string, string>();

/** DA-CHAT-01, DA-CHAT-03, DA-CHAT-04: one chat. */
export default function ChatScreen() {
  const { conversationId, visitId } = useLocalSearchParams<{ conversationId: string; visitId?: string }>();
  const { backend, user, status } = useSession();
  const chat = useCachedLoad<ChatConversation>(`chat:${conversationId}`, () => backend.getChat(conversationId, visitId), { everyMs: 60_000 });
  const c = chat.data;
  // Messages loaded so far; the saved copy holds only the latest page.
  const [history, setHistory] = useState<{ rows: ChatMessage[]; more: boolean | null }>({ rows: [], more: null });
  const latest = useCachedLoad<ChatPage>(
    c?.member ? `chat:${conversationId}:messages` : null,
    async () => {
      const next = await backend.getChatMessages(conversationId);
      setHistory((h) => {
        // More new messages than one page: what was loaded before no longer joins up.
        const gap = h.rows.length > 0 && next.hasMore && !h.rows.some((m) => m.id === next.messages[0]?.id);
        return gap ? { rows: next.messages, more: null } : { ...h, rows: merge(h.rows, next.messages) };
      });
      return next;
    },
    { everyMs: 8_000 },
  );
  useEffect(() => onMessageSent((m) => m.conversationId === conversationId && setHistory((h) => ({ ...h, rows: merge(h.rows, [m]) }))), [conversationId]);

  const outbox = useOutbox();
  const messages = useMemo(() => merge(latest.data?.messages ?? [], history.rows), [latest.data, history.rows]);
  const rows = useMemo<Row[]>(() => {
    const day = (iso: string) => dateKeyOf(iso, HOSPITAL_TIME_ZONE);
    const stored = new Set(messages.map((m) => m.clientMessageId));
    return [
      ...messages.map((m) => ({ key: m.id, day: day(m.createdAt), m })),
      ...outbox.filter((w) => w.conversationId === conversationId && !stored.has(w.clientMessageId)).map((w) => ({ key: w.clientMessageId, day: day(w.createdAt), waiting: w })),
    ].reverse();
  }, [messages, outbox, conversationId]);
  const hasMore = history.more ?? latest.data?.hasMore ?? false;

  const [earlier, setEarlier] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [people, setPeople] = useState(false);
  const [readers, setReaders] = useState<ChatMessage | null>(null);
  const [photo, setPhoto] = useState<ChatAttachment | null>(null);
  const [joining, setJoining] = useState(false);

  const loadEarlier = async () => {
    if (!messages.length || earlier) return;
    setEarlier(true);
    try {
      const older = await backend.getChatMessages(conversationId, messages[0].id);
      setHistory((h) => ({ rows: merge(older.messages, merge(messages, h.rows)), more: older.hasMore }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load earlier messages.');
    } finally {
      setEarlier(false);
    }
  };

  // Read once it has been on screen: the newest message of someone else, from the server and not a saved copy.
  const newest = latest.fromCache ? undefined : messages.findLast((m) => m.senderId !== user?.id)?.id;
  useFocusEffect(
    useCallback(() => {
      if (!newest) return;
      void clearAlertPush(conversationId);
      backend
        .markChatRead(conversationId, newest)
        .then(() => invalidate('chats'))
        .catch(() => undefined);
    }, [backend, conversationId, newest]),
  );

  const join = async () => {
    const visit = visitId ?? c?.visitId;
    if (!visit) return;
    setJoining(true);
    setError(null);
    try {
      await backend.joinChat(conversationId, visit);
      invalidate('chats');
      await chat.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not join this chat.');
    } finally {
      setJoining(false);
    }
  };
  const openFile = async (a: ChatAttachment) => {
    if (a.mimeType.startsWith('image/')) return setPhoto(a);
    setError(null);
    try {
      await openChatFile(conversationId, a);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open the file.');
    }
  };

  const others = c ? c.members.filter((m) => m.id !== user?.id) : [];
  const subtitle = c ? [c.patientName ? `About ${c.patientName}` : null, c.kind === 'GROUP' ? `${c.members.length} people` : [others[0]?.department].filter(Boolean).join('')].filter(Boolean).join(' · ') : undefined;
  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <ScreenHeader title={c ? chatTitle(c, user?.id) : 'Chat'} subtitle={subtitle} right={c ? <RoundButton icon="ppl" label="People in this chat" onPress={() => setPeople(true)} /> : undefined} />
      <View style={page.body}>
        {!c ? (
          <View style={s.pad}>{chat.error ? <LoadError error={chat.error} onRetry={() => void chat.reload()} hasData={false} /> : <Skeleton variant="list" label="Loading the chat" />}</View>
        ) : !c.member ? (
          <View style={s.pad}>
            {error ? <Notice tone="r">{error}</Notice> : null}
            <Card style={{ gap: 10 }}>
              <Text style={s.title}>You are not in this chat</Text>
              <Text style={s.muted}>{`${c.members.map((m) => m.name).join(', ')}${c.patientName ? ` are talking about ${c.patientName}` : ''}. When you join, they see that you did, and you can read all messages.`}</Text>
              {c.canJoin && (visitId ?? c.visitId) ? <Button label="Join this chat" onPress={() => void join()} busy={joining} disabled={joining} /> : <Text style={s.muted}>Ask someone in the chat to include you.</Text>}
            </Card>
          </View>
        ) : (
          <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
            {error || (latest.error && !messages.length) ? (
              <View style={s.pad}>{error ? <Notice tone="r" onPress={() => setError(null)}>{error}</Notice> : <LoadError error={latest.error!} onRetry={() => void latest.reload()} hasData={false} />}</View>
            ) : null}
            {latest.loading && !rows.length ? (
              <View style={s.pad}>
                <Skeleton variant="list" label="Loading messages" />
              </View>
            ) : rows.length ? (
              <FlatList
                data={rows}
                inverted
                keyExtractor={(r) => r.key}
                style={{ flex: 1 }}
                contentContainerStyle={s.list}
                keyboardShouldPersistTaps="handled"
                onEndReachedThreshold={0.4}
                onEndReached={() => hasMore && void loadEarlier()}
                // Inverted: the footer is at the top.
                ListFooterComponent={
                  hasMore ? (
                    <Pressable onPress={() => void loadEarlier()} accessibilityRole="button" style={s.earlier}>
                      {earlier ? <ActivityIndicator color={colors.brand} /> : <Text style={s.link}>Earlier messages</Text>}
                    </Pressable>
                  ) : undefined
                }
                renderItem={({ item, index }) => (
                  <View>
                    {rows[index + 1]?.day !== item.day ? <Text style={s.day}>{dayName(item.day)}</Text> : null}
                    {'m' in item ? (
                      item.m.kind === 'SYSTEM' ? (
                        <Text style={s.system}>{item.m.text}</Text>
                      ) : (
                        <Bubble chatId={conversationId} text={item.m.text} attachments={item.m.attachments} mine={item.m.senderId === user?.id} sender={c.kind === 'GROUP' ? item.m.senderName : null} at={item.m.createdAt} onFile={(a) => void openFile(a)} receipt={item.m.senderId === user?.id ? receipt(item.m) : null} onReceipt={c.kind === 'GROUP' ? () => setReaders(item.m as ChatMessage) : undefined} />
                      )
                    ) : (
                      <Bubble chatId={conversationId} text={item.waiting.text} attachments={item.waiting.attachments} mine sender={null} at={item.waiting.createdAt} onFile={(a) => void openFile(a)} receipt={item.waiting.failed ? null : status === 'offline' ? 'Waiting for a connection' : 'Sending'} failed={item.waiting.failed} onRetry={() => void retryMessage(item.waiting.clientMessageId)} onDiscard={() => void discardMessage(item.waiting.clientMessageId)} />
                    )}
                  </View>
                )}
              />
            ) : (
              <View style={{ flex: 1, justifyContent: 'center' }}>
                <EmptyState icon="msg" title="No messages yet" message="Only the people in this chat can read it." />
              </View>
            )}
            <Composer key={`${user?.id}:${conversationId}`} draftKey={`${user?.id}:${conversationId}`} chatId={conversationId} canAttach={!!c.patientId} />
          </KeyboardAvoidingView>
        )}
      </View>

      <Sheet visible={people} title="People in this chat" onClose={() => setPeople(false)}>
        {c?.members.map((m, i) => <ListRow key={m.id} first={i === 0} icon="user" title={m.id === user?.id ? `${m.name} (you)` : m.name} body={m.department} />)}
        {c?.visitId && c.patientName ? (
          <View style={{ marginTop: 12 }}>
            <Button
              label={`Open ${c.patientName}’s record`}
              kind="secondary"
              onPress={() => {
                setPeople(false);
                router.push({ pathname: '/patient/[visitId]', params: { visitId: c.visitId! } });
              }}
            />
          </View>
        ) : null}
      </Sheet>
      <Sheet visible={!!readers} title={readers ? receipt(readers) : ''} onClose={() => setReaders(null)}>
        {others.map((m, i) => (
          <ListRow key={m.id} first={i === 0} icon={readers?.readBy.some((r) => r.userId === m.id) ? 'check' : 'clock'} tone={readers?.readBy.some((r) => r.userId === m.id) ? 'g' : 'n'} title={m.name} body={readers?.readBy.some((r) => r.userId === m.id) ? 'Read' : 'Not read yet'} />
        ))}
      </Sheet>
      {photo ? <PhotoView chatId={conversationId} file={photo} onClose={() => setPhoto(null)} /> : null}
    </SafeAreaView>
  );
}

function receipt(m: ChatMessage): string {
  if (!m.readBy.length) return 'Sent';
  if (m.readBy.length >= m.readersTotal) return m.readersTotal > 1 ? 'Read by all' : 'Read';
  return `Read by ${m.readBy.length} of ${m.readersTotal}`;
}

function Bubble({ chatId, text, attachments, mine, sender, at, receipt: state, onReceipt, onFile, failed, onRetry, onDiscard }: { chatId: string; text: string; attachments: ChatAttachment[]; mine: boolean; sender: string | null; at: string; receipt: string | null; onReceipt?: () => void; onFile: (a: ChatAttachment) => void; failed?: string | null; onRetry?: () => void; onDiscard?: () => void }) {
  return (
    <View style={[s.bubble, mine ? s.mine : s.theirs, failed ? s.failed : null]}>
      {sender && !mine ? <Text style={s.sender}>{sender}</Text> : null}
      {attachments.map((a) => (a.mimeType.startsWith('image/') ? <Photo key={a.id} chatId={chatId} file={a} onPress={() => onFile(a)} /> : <FileRow key={a.id} file={a} onPress={() => onFile(a)} />))}
      {text ? (
        <Text style={s.text} selectable>
          {text}
        </Text>
      ) : null}
      <View style={s.meta}>
        <Text style={s.time}>{clockOf(at)}</Text>
        {state ? (
          <Text style={[s.time, state.startsWith('Read') && { color: colors.brand, fontWeight: '600' }]} onPress={onReceipt} accessibilityRole={onReceipt ? 'button' : undefined}>
            {`· ${state}`}
          </Text>
        ) : null}
      </View>
      {failed ? (
        <View style={{ gap: 6 }}>
          <Text style={s.failedText}>{`Not sent. ${failed}`}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label="Send again" size="small" onPress={() => onRetry?.()} />
            <Button label="Delete" size="small" kind="secondary" onPress={() => onDiscard?.()} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** The short-lived address of a photo; the photo is kept in memory only, never in the gallery or on disk. */
function useSigned(chatId: string, fileId: string) {
  const { backend } = useSession();
  const [source, setSource] = useState<{ uri: string } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    storedImage(backend.chatFilePath(chatId, fileId))
      .then((r) => live && setSource(r))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [backend, chatId, fileId]);
  return { source, failed, setFailed };
}

function Photo({ chatId, file, onPress }: { chatId: string; file: ChatAttachment; onPress: () => void }) {
  const { source, failed, setFailed } = useSigned(chatId, file.id);
  return (
    <Pressable onPress={onPress} accessibilityRole="imagebutton" accessibilityLabel={`Photo: ${file.title}`} style={s.photo}>
      {failed ? <Text style={s.muted}>Photo not loaded. Tap to try again.</Text> : source ? <Image source={source} cachePolicy="memory" contentFit="cover" style={StyleSheet.absoluteFill} onError={() => setFailed(true)} /> : <ActivityIndicator color={colors.brand} />}
    </Pressable>
  );
}

function PhotoView({ chatId, file, onClose }: { chatId: string; file: ChatAttachment; onClose: () => void }) {
  const { source, failed, setFailed } = useSigned(chatId, file.id);
  const insets = useSafeAreaInsets();
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[s.viewer, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={s.viewerHead}>
          <Text style={s.viewerTitle} numberOfLines={1}>
            {file.title}
          </Text>
          <RoundButton icon="x" label="Close photo" onPress={onClose} />
        </View>
        {failed ? <Text style={s.viewerText}>The photo could not be loaded.</Text> : source ? <Image source={source} cachePolicy="memory" contentFit="contain" style={{ flex: 1 }} accessibilityLabel={file.title} onError={() => setFailed(true)} /> : <ActivityIndicator color="#fff" style={{ flex: 1 }} />}
        <Text style={s.viewerText}>Stored in the patient’s hospital record. Not saved on this phone.</Text>
      </View>
    </Modal>
  );
}

function FileRow({ file, onPress }: { file: ChatAttachment; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Open ${file.title}`} style={({ pressed }) => [s.file, pressed && { opacity: 0.8 }]}>
      <Icon name="doc" color={colors.brand} size={18} />
      <View style={{ flex: 1 }}>
        <Text style={s.fileName} numberOfLines={2}>
          {file.title}
        </Text>
        <Text style={s.time}>{fileSize(file.sizeBytes)}</Text>
      </View>
    </Pressable>
  );
}

const SOURCES: { from: PickSource; label: string; icon: 'cam' | 'img' | 'doc' }[] = [
  { from: 'camera', label: 'Take a photo', icon: 'cam' },
  { from: 'photos', label: 'Choose a photo', icon: 'img' },
  { from: 'files', label: 'Choose a PDF or picture file', icon: 'doc' },
];

function Composer({ draftKey, chatId, canAttach }: { draftKey: string; chatId: string; canAttach: boolean }) {
  const { status } = useSession();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState(() => drafts.get(draftKey) ?? '');
  const [files, setFiles] = useState<ChatAttachment[]>([]);
  const [picking, setPicking] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const type = (v: string) => {
    setText(v);
    drafts.set(draftKey, v);
  };
  const send = () => {
    const words = text.trim();
    if (!words && !files.length) return;
    void queueMessage(chatId, words, files);
    type('');
    setFiles([]);
    setError(null);
  };
  const attach = async (from: PickSource) => {
    setPicking(false);
    if (status === 'offline') return setError('Photos and documents need a connection. Text you type now is sent later by itself.');
    setError(null);
    setUploading(true);
    try {
      const file = await attachToChat(chatId, from);
      if (file) setFiles((f) => [...f, file]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The file could not be stored. Try again.');
    } finally {
      setUploading(false);
    }
  };
  const ready = (!!text.trim() || files.length > 0) && !uploading;
  return (
    <View style={[s.composer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {error ? <Notice tone="a" onPress={() => setError(null)}>{error}</Notice> : null}
      {files.length || uploading ? (
        <View style={s.files}>
          {files.map((f) => (
            <Pressable key={f.id} onPress={() => setFiles((all) => all.filter((x) => x.id !== f.id))} accessibilityRole="button" accessibilityLabel={`Do not send ${f.title}`}>
              <Pill tone="good">{`${f.title}  ✕`}</Pill>
            </Pressable>
          ))}
          {uploading ? <Text style={s.time}>Saving in the patient’s record…</Text> : null}
        </View>
      ) : null}
      <View style={s.bar}>
        {canAttach ? (
          <Pressable onPress={() => setPicking(true)} disabled={uploading} accessibilityRole="button" accessibilityLabel="Add a photo or document" style={s.attach}>
            {uploading ? <ActivityIndicator color={colors.brand} /> : <Icon name="cam" color={colors.brand} size={22} />}
          </Pressable>
        ) : null}
        <TextInput value={text} onChangeText={type} placeholder="Message" placeholderTextColor={colors.faint} multiline maxLength={4000} style={s.input} accessibilityLabel="Message" />
        <Pressable onPress={send} disabled={!ready} accessibilityRole="button" accessibilityLabel="Send" accessibilityState={{ disabled: !ready }} style={[s.send, !ready && { opacity: 0.4 }]}>
          <Icon name="send" color="#fff" size={19} />
        </Pressable>
      </View>
      <Sheet visible={picking} title="Add to the patient’s record" onClose={() => setPicking(false)}>
        {SOURCES.map((x, i) => (
          <ListRow key={x.from} first={i === 0} icon={x.icon} title={x.label} onPress={() => void attach(x.from)} />
        ))}
        <Hint style={{ marginTop: 10 }}>The file is stored in the patient’s hospital record at once, also if you do not send the message. A photo taken here never goes into the phone’s gallery.</Hint>
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  pad: { padding: 16, paddingTop: 36, gap: 12 },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13.5, lineHeight: 20, color: colors.muted },
  link: { fontSize: 13.5, fontWeight: '600', color: colors.brand },
  list: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 36, gap: 6 },
  earlier: { alignItems: 'center', paddingVertical: 12 },
  day: { alignSelf: 'center', fontSize: 12, fontWeight: '600', color: colors.muted, marginTop: 12, marginBottom: 8 },
  system: { alignSelf: 'center', textAlign: 'center', fontSize: 12.5, lineHeight: 18, color: colors.muted, paddingVertical: 4 },
  bubble: { maxWidth: '84%', borderRadius: 16, paddingVertical: 8, paddingHorizontal: 12, gap: 4, borderWidth: 1 },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.brandPale, borderColor: '#cdeee8', borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.card, borderColor: colors.border, borderBottomLeftRadius: 4 },
  failed: { borderColor: colors.dangerBorder, backgroundColor: '#fff' },
  failedText: { fontSize: 12.5, lineHeight: 18, color: colors.danger },
  sender: { fontSize: 12.5, fontWeight: '700', color: colors.brandText },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  meta: { flexDirection: 'row', alignSelf: 'flex-end', gap: 4 },
  time: { fontSize: 11.5, lineHeight: 16, color: colors.muted },
  photo: { width: 220, height: 165, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.subtle, alignItems: 'center', justifyContent: 'center' },
  file: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 200, padding: 10, borderRadius: 10, backgroundColor: colors.subtle },
  fileName: { fontSize: 13.5, fontWeight: '600', color: colors.text },
  viewer: { flex: 1, backgroundColor: '#000' },
  viewerHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  viewerTitle: { flex: 1, color: '#fff', fontSize: 15, fontWeight: '600' },
  viewerText: { color: '#fff', textAlign: 'center', fontSize: 12.5, padding: 14 },
  composer: { backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border, paddingHorizontal: 12, paddingTop: 10, gap: 8 },
  files: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  bar: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  attach: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderWidth: 1, borderColor: colors.inputBorder, borderRadius: 16, paddingHorizontal: 14, paddingTop: 11, paddingBottom: 11, fontSize: 15, color: colors.text },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
});
