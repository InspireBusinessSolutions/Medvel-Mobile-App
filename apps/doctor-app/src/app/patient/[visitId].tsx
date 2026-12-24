import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { NewsSettingsInput, RecordSummary } from '@/backend/types';
import { type RecordTab, DocumentsTab, LabsTab, MedicinesTab, NotesTab, RadiologyTab, SummaryTab, VisitsTab, VitalsTab } from '@/components/RecordTabs';
import { NewsChips } from '@/components/News';
import { TopBar } from '@/components/TopBar';
import { AllergyPill, DarkHeader, Notice, Pill, RoundButton, page } from '@/components/ui';
import { Bone } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { MY_PATIENTS_KEY, loadMyPatients, unseenEvents } from '@/data/myPatients';
import { ChatsTab } from '@/components/ChatsTab';
import { ConsultsTab } from '@/components/ConsultsTab';
import { FollowUpTab } from '@/components/FollowUpTab';
import { ExternalReferralUpdatesTab } from '@/components/ExternalReferralUpdatesTab';
import { markSeen, seenSnapshot } from '@/data/seen';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { ageSex, bedLabel } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

const RECORD_TABS: { key: RecordTab; label: string }[] = [
  { key: 'summary', label: 'Summary' },
  { key: 'labs', label: 'Results' },
  { key: 'vitals', label: 'Vitals' },
  { key: 'medicines', label: 'Medicines' },
  { key: 'notes', label: 'Notes' },
  { key: 'radiology', label: 'Radiology' },
  { key: 'documents', label: 'Documents' },
  { key: 'visits', label: 'Past visits' },
  { key: 'chats', label: 'Chats' },
  { key: 'consults', label: 'Consults' },
  { key: 'followUp', label: 'Follow-up' },
  { key: 'externalUpdates', label: 'Referrer updates' },
];

/**
 * 4.3 / prototype patient record. Opening it marks the patient as seen
 * (DA-HOME-04), so "What changed" counts from now. Access is checked and
 * logged by the server on every open.
 */
export default function PatientScreen() {
  const { visitId, tab } = useLocalSearchParams<{ visitId: string; tab?: string }>();
  const { backend, cacheOwner } = useSession();
  const [active, setActive] = useState<RecordTab>(RECORD_TABS.some((t) => t.key === tab) ? (tab as RecordTab) : 'summary');
  const record = useCachedLoad<RecordSummary>(`p:${visitId}:summary`, () => backend.getRecord(visitId));
  const r = record.data;
  // What is new on this patient since I last looked, kept as it was when the record opened (opening marks it seen).
  const mine = useCachedLoad(MY_PATIENTS_KEY, () => loadMyPatients(backend, cacheOwner));
  const [seenAtOpen] = useState(() => seenSnapshot(cacheOwner));
  const news = useMemo(() => (mine.data ? (unseenEvents(mine.data.events, seenAtOpen).get(visitId) ?? []) : []), [mine.data, seenAtOpen, visitId]);
  const lastLooked = seenAtOpen[visitId] ?? null;

  // Seen = the server's latest record was on screen.
  const loadedLive = !!r && !record.fromCache;
  useEffect(() => {
    if (loadedLive && cacheOwner) {
      void markSeen(cacheOwner, visitId);
      void backend.markPatientSeen(visitId).catch(() => undefined);
    }
    // cacheOwner is a new object each render; visitId and loadedLive decide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedLive, visitId, backend]);

  const changeNews = async (input: NewsSettingsInput) => {
    await backend.setNewsSettings(visitId, input);
    invalidate('home');
    await Promise.all([record.reload(), mine.reload()]);
  };

  const subtitle = r
    ? [ageSex(r.age, r.gender).replace(' ', ''), r.bed ?? (bedLabel(r) || (r.type === 'OPD' ? 'Out-patient' : null)), r.type === 'IPD' && r.status === 'ACTIVE' ? `day ${r.dayOfStay}` : null, r.diagnosis].filter(Boolean).join(' · ')
    : null;

  const extra = (
    <>
      {r ? (
        <View style={s.pills}>
          {r.allergies ? <AllergyPill>{r.allergies}</AllergyPill> : <Pill tone="good">No known allergies</Pill>}
          <Pill onDark="muted">{r.mrn}</Pill>
          {r.ipNumber ? <Pill onDark="muted">{/^IP/i.test(r.ipNumber) ? r.ipNumber : `IP ${r.ipNumber}`}</Pill> : null}
          <Pill onDark="accent">{r.payer}</Pill>
          {r.status === 'CLOSED' ? <Pill tone="info">Discharged</Pill> : null}
          {r.relation !== 'treating' && r.relation !== 'handed_over' ? <Pill tone="violet">{`Under ${r.treatingDoctor}`}</Pill> : null}
          {r.type === 'IPD' && r.status === 'ACTIVE' ? <NewsChips n={r} /> : null}
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <Bone w="70%" h={12} />
          <Bone w="45%" h={12} />
        </View>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.tabsScroll} contentContainerStyle={s.tabs} accessibilityRole="tablist">
        {RECORD_TABS.map((t) => (
          <Pressable key={t.key} onPress={() => setActive(t.key)} accessibilityRole="tab" accessibilityState={{ selected: active === t.key }} style={[s.tab, active === t.key && s.tabOn]}>
            <Text style={[s.tabText, active === t.key && s.tabTextOn]}>{t.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </>
  );

  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <TopBar />
      <DarkHeader
        back
        title={r?.name ?? (record.error ? 'Patient' : 'Loading…')}
        subtitle={subtitle}
        extra={extra}
        right={r?.editable ? <RoundButton icon="clip" label="Case sheet" onPress={() => router.push({ pathname: '/case-sheet/[visitId]', params: { visitId } })} /> : undefined}
      />
      <View style={page.body}>
        {r?.relation === 'break_glass' ? (
          <View style={s.glass}>
            <Notice tone="a" icon="lock" title="Emergency access">
              This patient is not under your care; your opening is recorded.
            </Notice>
          </View>
        ) : null}
        {active === 'summary' ? <SummaryTab record={record} onTab={setActive} news={news} lastLooked={lastLooked} /> : null}
        {active === 'vitals' ? <VitalsTab visitId={visitId} record={r} onNews={r?.type === 'IPD' && r.editable ? changeNews : undefined} /> : null}
        {active === 'labs' ? <LabsTab visitId={visitId} /> : null}
        {active === 'radiology' ? <RadiologyTab visitId={visitId} /> : null}
        {active === 'medicines' ? <MedicinesTab visitId={visitId} /> : null}
        {active === 'notes' ? <NotesTab visitId={visitId} editable={!!r?.editable} /> : null}
        {active === 'documents' ? <DocumentsTab visitId={visitId} /> : null}
        {active === 'visits' ? <VisitsTab visitId={visitId} /> : null}
        {active === 'chats' && r ? <ChatsTab record={r} /> : null}
        {active === 'consults' && r ? <ConsultsTab record={r} /> : null}
        {active === 'followUp' && r ? <FollowUpTab record={r} /> : null}
        {active === 'externalUpdates' && r ? <ExternalReferralUpdatesTab record={r} /> : null}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  tabsScroll: { flexGrow: 0, marginHorizontal: -14, marginBottom: -6 },
  tabs: { gap: 2, paddingHorizontal: 10 },
  tab: { height: 38, paddingHorizontal: 8, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: colors.accent },
  tabText: { fontSize: 13, fontWeight: '600', color: colors.onDarkMuted },
  tabTextOn: { color: '#fff' },
  glass: { paddingTop: 36, paddingHorizontal: 16, marginBottom: -22 },
});
