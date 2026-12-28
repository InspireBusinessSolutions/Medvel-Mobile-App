import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { DoctorHome, Inbox, NoticeCategory } from '@/backend/types';
import { InboxFilters, InboxTab } from '@/components/InboxTab';
import { TopBar } from '@/components/TopBar';
import { Chip, ChipRow, DarkHeader, EmptyState, Group, GroupLabel, Hint, ListRow, LoadError, Notice, Pill, page } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { CHANGE_KIND, attentionItems, changeTone, openAttention, type AttentionItem, flatChanges } from '@/data/attention';
import { setInboxCount } from '@/data/inboxCount';
import { MY_PATIENTS_KEY, loadMyPatients, unseenEvents } from '@/data/myPatients';
import { seenSnapshot, useSeenVersion } from '@/data/seen';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

type Tab = 'alerts' | 'inbox' | 'changes';
const openRecord = (visitId: string, tab: string) => router.push({ pathname: '/patient/[visitId]', params: { visitId, tab } });

/** Prototype Notifications (the bell): what needs the doctor, and what changed on their patients. */
export default function NotificationsScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(params.tab === 'changes' || params.tab === 'inbox' ? params.tab : 'alerts');
  const [category, setCategory] = useState<NoticeCategory | null>(null);
  const { backend, cacheOwner, status } = useSession();
  const home = useCachedLoad<DoctorHome>('home', () => backend.getHome());
  const mine = useCachedLoad(MY_PATIENTS_KEY, () => loadMyPatients(backend, cacheOwner));
  const inbox = useCachedLoad<Inbox>(`inbox:${category ?? 'all'}`, () => backend.getInbox({ category: category ?? undefined }), { everyMs: 60_000 });
  const unread = Object.values(inbox.data?.unread ?? {}).reduce((a, b) => a + b, 0);
  const seenVersion = useSeenVersion();

  const items = useMemo(() => attentionItems(home.data), [home.data]);
  // Results after discharge stay unread until each is marked reviewed.
  const nonDischargeReadKeys = useMemo(() => items.filter((item) => !item.dischargeResultId).map((item) => item.readKey), [items]);
  const changes = useMemo(() => {
    void seenVersion;
    if (!mine.data) return [];
    return flatChanges(mine.data.patients, unseenEvents(mine.data.events, seenSnapshot(cacheOwner)));
  }, [mine.data, cacheOwner, seenVersion]);
  useEffect(() => {
    if (status === 'signed-in' && nonDischargeReadKeys.length) {
      void backend.markNotificationsRead(nonDischargeReadKeys).then(() => backend.getUnreadNotificationCount()).then(setInboxCount).catch(() => undefined);
    }
  }, [backend, nonDischargeReadKeys, status]);

  const markResultReviewed = async (id: string) => {
    setError(null);
    try {
      await backend.reviewDischargeResult(id);
      invalidate('discharge-results');
      await home.reload();
      setInboxCount(await backend.getUnreadNotificationCount());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
    }
  };
  const actionFor = (it: AttentionItem) => {
    if (it.criticalAlertId || it.newsAlertId) return { label: 'Answer', onPress: () => openAttention(it) };
    if (it.dischargeResultId) return { label: 'Mark reviewed', onPress: () => void markResultReviewed(it.dischargeResultId!) };
    if (it.insuranceQueryId) return { label: 'Reply', onPress: () => openAttention(it) };
    return undefined;
  };

  const load = tab === 'alerts' ? home : tab === 'inbox' ? inbox : mine;
  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <TopBar />
      <DarkHeader
        back
        title="Notifications"
        subtitle="Everything waiting for you, in one place"
        extra={
          <View style={{ gap: 8 }}>
          <ChipRow>
            <Chip label="Needs you" count={items.length} on={tab === 'alerts'} onPress={() => setTab('alerts')} />
            <Chip label="All alerts" count={unread} on={tab === 'inbox'} onPress={() => setTab('inbox')} />
            <Chip label="What changed" count={changes.length} on={tab === 'changes'} onPress={() => setTab('changes')} />
          </ChipRow>
          {tab === 'inbox' ? <InboxFilters unread={inbox.data?.unread ?? {}} value={category} onChange={setCategory} /> : null}
          </View>
        }
      />
      <View style={page.body}>
      <ScrollView style={page.fill} contentContainerStyle={[page.content, { gap: 6 }]} refreshControl={<RefreshControl refreshing={load.pulling} onRefresh={() => load.reload(true)} tintColor={colors.brand} />}>
        {load.loading && !load.data ? (
          <Skeleton variant="list" label="Loading notifications" />
        ) : !load.data && load.error ? (
          <LoadError error={load.error} onRetry={() => void load.reload()} hasData={false} />
        ) : tab === 'inbox' ? (
          <InboxTab key={category ?? 'all'} load={inbox} category={category} />
        ) : tab === 'alerts' ? (
          <>
            {error ? <Notice tone="r">{error}</Notice> : null}
            <Group>
              {items.length ? (
                items.map((it, i) => (
                  <ListRow
                    key={it.id}
                    first={i === 0}
                    icon={it.tone === 'r' ? 'warn' : 'flask'}
                    tone={it.tone}
                    title={it.title}
                    time={when(it.at)}
                    body={`${it.label.charAt(0)}${it.label.slice(1).toLowerCase()} · ${it.detail}`}
                    tags={it.tone === 'r' ? <Pill tone="critical">Urgent</Pill> : it.dischargeResultId ? <Pill tone="warn">After discharge</Pill> : undefined}
                    unread
                    action={actionFor(it)}
                    onPress={it.visitId || it.screen || it.criticalAlertId || it.newsAlertId || it.consultId || it.insuranceQueryId || it.followUpId ? () => openAttention(it) : undefined}
                  />
                ))
              ) : (
                <EmptyState title="Nothing waiting" message="Critical results, early-warning alerts, consult requests, insurance queries, follow-ups and results after discharge show here." />
              )}
            </Group>
            <Hint style={{ marginTop: 6 }}>Results after discharge stay here until you mark them reviewed. Critical results and urgent early-warning alerts stay until acknowledged, and go to other doctors if nobody does.</Hint>
          </>
        ) : (
          <>
            <GroupLabel>My patients</GroupLabel>
            <Group>
              {changes.length ? (
                changes.map(({ p, e }, i) => (
                  <ListRow
                    key={`${e.visitId}-${e.kind}-${e.at}-${i}`}
                    first={i === 0}
                    icon={CHANGE_KIND[e.kind].icon}
                    tone={changeTone(e)}
                    title={e.title}
                    time={when(e.at)}
                    body={e.detail}
                    tags={<Pill>{[p.name, p.bed ? `Bed ${p.bed}` : null].filter(Boolean).join(' · ')}</Pill>}
                    unread={e.severity !== 'info'}
                    onPress={() => openRecord(p.visitId, CHANGE_KIND[e.kind].tab)}
                  />
                ))
              ) : (
                <EmptyState title="Nothing new" message="New results, vitals, notes and missed medicines show here until you open the patient." />
              )}
            </Group>
            <Hint style={{ marginTop: 6 }}>Opening a patient marks their changes as seen.</Hint>
          </>
        )}
      </ScrollView>
      </View>
    </SafeAreaView>
  );
}
