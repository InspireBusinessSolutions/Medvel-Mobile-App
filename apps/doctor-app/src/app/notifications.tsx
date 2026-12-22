import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { DoctorHome } from '@/backend/types';
import { TopBar } from '@/components/TopBar';
import { Chip, ChipRow, DarkHeader, EmptyState, Group, GroupLabel, Hint, ListRow, LoadError, Pill, page } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { CHANGE_KIND, attentionItems, changeTone, flatChanges } from '@/data/attention';
import { setInboxCount } from '@/data/inboxCount';
import { MY_PATIENTS_KEY, loadMyPatients, unseenEvents } from '@/data/myPatients';
import { seenSnapshot, useSeenVersion } from '@/data/seen';
import { useCachedLoad } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

type Tab = 'alerts' | 'changes';
const openRecord = (visitId: string, tab: string) => router.push({ pathname: '/patient/[visitId]', params: { visitId, tab } });

/** Prototype Notifications (the bell): what needs the doctor, and what changed on their patients. */
export default function NotificationsScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'changes' ? 'changes' : 'alerts');
  const { backend, cacheOwner } = useSession();
  const home = useCachedLoad<DoctorHome>('home', () => backend.getHome());
  const mine = useCachedLoad(MY_PATIENTS_KEY, () => loadMyPatients(backend, cacheOwner));
  const seenVersion = useSeenVersion();

  const items = useMemo(() => attentionItems(home.data), [home.data]);
  const changes = useMemo(() => {
    void seenVersion;
    if (!mine.data) return [];
    return flatChanges(mine.data.patients, unseenEvents(mine.data.events, seenSnapshot(cacheOwner)));
  }, [mine.data, cacheOwner, seenVersion]);
  useEffect(() => {
    if (home.data) setInboxCount(items.length);
  }, [home.data, items.length]);

  const load = tab === 'alerts' ? home : mine;
  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <TopBar />
      <DarkHeader
        back
        title="Notifications"
        subtitle="Everything waiting for you, in one place"
        extra={
          <ChipRow>
            <Chip label="Needs you" count={items.length} on={tab === 'alerts'} onPress={() => setTab('alerts')} />
            <Chip label="What changed" count={changes.length} on={tab === 'changes'} onPress={() => setTab('changes')} />
          </ChipRow>
        }
      />
      <View style={page.body}>
      <ScrollView style={page.fill} contentContainerStyle={[page.content, { gap: 6 }]} refreshControl={<RefreshControl refreshing={load.pulling} onRefresh={() => load.reload(true)} tintColor={colors.brand} />}>
        {load.loading && !load.data ? (
          <Skeleton variant="list" label="Loading notifications" />
        ) : !load.data && load.error ? (
          <LoadError error={load.error} onRetry={() => void load.reload()} hasData={false} />
        ) : tab === 'alerts' ? (
          <>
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
                    tags={it.tone === 'r' ? <Pill tone="critical">Urgent</Pill> : <Pill tone="warn">After discharge</Pill>}
                    unread
                    onPress={it.visitId ? () => openRecord(it.visitId!, it.tab) : undefined}
                  />
                ))
              ) : (
                <EmptyState title="Nothing waiting" message="Critical results and results that arrive after discharge show here." />
              )}
            </Group>
            <Hint style={{ marginTop: 6 }}>Critical results stay here until the result is acted on in the hospital system.</Hint>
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
