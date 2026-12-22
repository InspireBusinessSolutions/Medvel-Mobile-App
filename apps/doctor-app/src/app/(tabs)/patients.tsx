import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ChangeEvent, PatientRow } from '@/backend/types';
import { PatientCard } from '@/components/PatientCard';
import { TopBar } from '@/components/TopBar';
import { Card, Chip, ChipRow, DarkHeader, EmptyState, Hint, LoadError, SectionTitle, clock, page } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { MY_PATIENTS_KEY, loadMyPatients, unseenEvents } from '@/data/myPatients';
import { seenSnapshot, useSeenVersion } from '@/data/seen';
import { useCachedLoad } from '@/data/useCachedLoad';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

type Filter = { ward: string | null; gender: 'MALE' | 'FEMALE' | null; payer: 'self' | 'insured' | null; onlyNew: boolean };
const NONE: Filter = { ward: null, gender: null, payer: null, onlyNew: false };

/** Critical news first, then any news, then the longest stay. */
const rank = (p: PatientRow, news: Map<string, ChangeEvent[]>) => {
  const n = news.get(p.visitId);
  return (n?.some((e) => e.severity === 'critical') ? 2000 : n?.length ? 1000 : 0) + p.dayOfStay;
};

/** DA-PT-01 / DA-PT-02 (prototype "My inpatients"): my admitted patients with filters. */
export default function PatientsScreen() {
  const { backend, cacheOwner, status } = useSession();
  const mine = useCachedLoad(MY_PATIENTS_KEY, () => loadMyPatients(backend, cacheOwner), { everyMs: 2 * 60 * 1000 });
  const seenVersion = useSeenVersion();
  const [f, setF] = useState<Filter>(NONE);

  const news = useMemo(() => {
    void seenVersion;
    return mine.data ? unseenEvents(mine.data.events, seenSnapshot(cacheOwner)) : new Map<string, ChangeEvent[]>();
  }, [mine.data, cacheOwner, seenVersion]);

  const all = useMemo(() => mine.data?.patients ?? [], [mine.data]);
  const wards = useMemo(() => [...new Set(all.map((p) => p.ward).filter((w): w is string => !!w))].sort(), [all]);
  const list = useMemo(
    () =>
      all
        .filter((p) => (!f.ward || p.ward === f.ward) && (!f.gender || p.gender === f.gender) && (!f.payer || (f.payer === 'self' ? p.payer === 'Self pay' : p.payer !== 'Self pay')) && (!f.onlyNew || news.has(p.visitId)))
        .sort((a, b) => rank(b, news) - rank(a, news)),
    [all, f, news],
  );
  const mineOnly = list.filter((p) => p.relation !== 'care_team');
  const team = list.filter((p) => p.relation === 'care_team');
  const filtered = !!(f.ward || f.gender || f.payer || f.onlyNew);
  const toggle = <K extends keyof Filter>(k: K, v: Filter[K]) => setF({ ...f, [k]: f[k] === v ? NONE[k] : v });

  const sub = mine.updatedAt ? `New news first · ${mine.fromCache && status === 'offline' ? 'saved' : 'updated'} ${clock(mine.updatedAt)}` : 'New news first';

  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <TopBar />
      <DarkHeader
        title="My inpatients"
        subtitle={sub}
        extra={
          <ChipRow>
            <Chip label={`All${all.length ? ` ${all.length}` : ''}`} on={!filtered} onPress={() => setF(NONE)} />
            <Chip label="New since I looked" count={news.size} on={f.onlyNew} onPress={() => setF({ ...f, onlyNew: !f.onlyNew })} />
            {wards.length > 1 ? wards.map((w) => <Chip key={w} label={w} on={f.ward === w} onPress={() => toggle('ward', w)} />) : null}
            <Chip label="Insured" on={f.payer === 'insured'} onPress={() => toggle('payer', 'insured')} />
            <Chip label="Self pay" on={f.payer === 'self'} onPress={() => toggle('payer', 'self')} />
            <Chip label="Male" on={f.gender === 'MALE'} onPress={() => toggle('gender', 'MALE')} />
            <Chip label="Female" on={f.gender === 'FEMALE'} onPress={() => toggle('gender', 'FEMALE')} />
          </ChipRow>
        }
      />
      <View style={page.body}>
      <ScrollView style={page.fill} contentContainerStyle={[page.content, { gap: 10 }]} refreshControl={<RefreshControl refreshing={mine.pulling} onRefresh={() => mine.reload(true)} tintColor={colors.brand} />}>
        {mine.loading && !mine.data ? (
          <Skeleton variant="list" label="Loading your patients" />
        ) : !mine.data && mine.error ? (
          <LoadError error={mine.error} onRetry={() => void mine.reload()} hasData={false} />
        ) : (
          <>
            {mine.error ? <LoadError error={mine.error} onRetry={() => void mine.reload()} hasData /> : null}
            {list.length === 0 ? (
              <Card>
                <EmptyState icon="bed" title={filtered ? 'No patients match these filters' : 'No admitted patients under you'} message={filtered ? undefined : 'Patients admitted under you, or where you are on the care team, show here.'} />
              </Card>
            ) : (
              <>
                {mineOnly.length ? (
                  <Card style={s.list}>
                    {mineOnly.map((p, i) => (
                      <PatientCard key={p.visitId} p={p} news={news.get(p.visitId)} last={i === mineOnly.length - 1} />
                    ))}
                  </Card>
                ) : null}
                {team.length ? (
                  <>
                    <SectionTitle>On the care team</SectionTitle>
                    <Card style={s.list}>
                      {team.map((p, i) => (
                        <PatientCard key={p.visitId} p={p} news={news.get(p.visitId)} last={i === team.length - 1} />
                      ))}
                    </Card>
                  </>
                ) : null}
              </>
            )}
            <Hint>The round badge is the day of stay: red when something critical is new, orange when anything else is new since you last opened the patient.</Hint>
          </>
        )}
      </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  list: { paddingVertical: 4, paddingHorizontal: 6 },
});
