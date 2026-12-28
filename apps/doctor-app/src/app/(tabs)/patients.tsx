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
import { NEWS_ALERT } from '@/lib/news';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

type Filter = { ward: string | null; gender: 'MALE' | 'FEMALE' | null; payer: string | null; onlyNew: boolean; news5Plus: boolean };
const NONE: Filter = { ward: null, gender: null, payer: null, onlyNew: false, news5Plus: false };

const SELF = '#self';
const INSURED = '#insured';
/** Older saved copies have no `insured`. */
const insured = (p: PatientRow) => p.insured ?? p.payer !== 'Self pay';

/** The ward round starts in physical bed order; NEWS stays visible on each row. */
const bedSortKey = (value: string | null) => (value ?? '').toLocaleLowerCase().match(/\d+|\D+/g) ?? [''];
const compareBed = (a: string | null, b: string | null) => {
  const aa = bedSortKey(a);
  const bb = bedSortKey(b);
  for (let i = 0; i < Math.max(aa.length, bb.length); i += 1) {
    const x = aa[i] ?? '';
    const y = bb[i] ?? '';
    const nx = /^\d+$/.test(x) ? Number(x) : null;
    const ny = /^\d+$/.test(y) ? Number(y) : null;
    const order = nx != null && ny != null ? nx - ny : x.localeCompare(y);
    if (order) return order;
  }
  return 0;
};

/**
 * DA-PT-01 (prototype "My inpatients"): own, care team, consult and handed-over
 * patients in one ward and bed order; the tag on a row says why it is listed.
 */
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
        .filter((p) => (!f.ward || p.ward === f.ward) && (!f.gender || p.gender === f.gender) && (!f.payer || (f.payer === SELF ? !insured(p) : f.payer === INSURED ? insured(p) : p.payer === f.payer)) && (!f.onlyNew || news.has(p.visitId)) && (!f.news5Plus || (p.newsScore ?? 0) >= NEWS_ALERT))
        .sort((a, b) => Number(!a.ward) - Number(!b.ward) || compareBed(a.ward, b.ward) || Number(!a.bed) - Number(!b.bed) || compareBed(a.bed, b.bed) || a.name.localeCompare(b.name)),
    [all, f, news],
  );
  const groups = [...new Set(list.map((p) => p.ward))].map((ward) => ({ ward, rows: list.filter((p) => p.ward === ward) }));
  const payers = [...new Set(all.filter(insured).map((p) => p.payer))].sort();
  const high = all.filter((p) => (p.newsScore ?? 0) >= NEWS_ALERT).length;
  const filtered = !!(f.ward || f.gender || f.payer || f.onlyNew || f.news5Plus);
  const toggle = <K extends keyof Filter>(k: K, v: Filter[K]) => setF({ ...f, [k]: f[k] === v ? NONE[k] : v });

  const sub = mine.updatedAt ? `Ward and bed · ${mine.fromCache && status === 'offline' ? 'saved' : 'updated'} ${clock(mine.updatedAt)}` : 'Ward and bed';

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
            <Chip label="NEWS 5+" count={high} on={f.news5Plus} onPress={() => setF({ ...f, news5Plus: !f.news5Plus })} />
            {wards.length > 1 ? wards.map((w) => <Chip key={w} label={w} on={f.ward === w} onPress={() => toggle('ward', w)} />) : null}
            <Chip label="Insured" on={f.payer === INSURED} onPress={() => toggle('payer', INSURED)} />
            <Chip label="Self pay" on={f.payer === SELF} onPress={() => toggle('payer', SELF)} />
            <Chip label="Male" on={f.gender === 'MALE'} onPress={() => toggle('gender', 'MALE')} />
            <Chip label="Female" on={f.gender === 'FEMALE'} onPress={() => toggle('gender', 'FEMALE')} />
            {payers.length > 1 ? payers.map((x) => <Chip key={x} label={x} on={f.payer === x} onPress={() => toggle('payer', x)} />) : null}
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
                <EmptyState icon="bed" title={filtered ? 'No patients match these filters' : 'No admitted patients under you'} message={filtered ? undefined : 'Patients admitted under you, or where you are on the care team, consulted or taking a handover, show here.'} />
              </Card>
            ) : (
              <>
                {groups.map((g) => (
                  <View key={g.ward ?? '-'} style={{ gap: 8 }}>
                    <SectionTitle right={String(g.rows.length)}>{g.ward ?? 'No ward yet'}</SectionTitle>
                    <Card style={s.list}>
                      {g.rows.map((p, i) => (
                        <PatientCard key={p.visitId} p={p} news={news.get(p.visitId)} last={i === g.rows.length - 1} />
                      ))}
                    </Card>
                  </View>
                ))}
              </>
            )}
            <Hint>The round badge is the day of stay: red when something critical is new, orange when anything else is new since you last opened the patient. NEWS is the early-warning score: 5 or more needs review, 7 or more is urgent. The list stays in bed order.</Hint>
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
