import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import type { PendingOrder, PendingResults } from '@/backend/types';
import { Chip, ChipRow, Hint } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { Empty, Kq, ListCard, QRow, Sec, WorkScreen } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { mins } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { colors, sev } from '@/theme';

type Filter = 'all' | 'late' | 'lab' | 'scan' | 'gone';
/** From here a test counts as late: most are reported within a day. */
const LATE_DAYS = 2;

const days = (o: PendingOrder) => o.daysPending ?? Math.floor(o.waitingMinutes / 1440);
const shows: Record<Filter, (o: PendingOrder) => boolean> = {
  all: () => true,
  late: (o) => days(o) >= LATE_DAYS,
  lab: (o) => o.kind !== 'RADIOLOGY',
  scan: (o) => o.kind === 'RADIOLOGY',
  gone: (o) => o.afterDischarge,
};

function OrderRow({ o, last }: { o: PendingOrder; last?: boolean }) {
  const n = days(o);
  const waiting = n ? `${n} day${n === 1 ? '' : 's'} pending` : `Pending ${mins(o.waitingMinutes)}`;
  const where = [o.ward, o.bed ? `Bed ${o.bed}` : null].filter(Boolean).join(' · ');
  return (
    <QRow
      icon={o.kind === 'RADIOLOGY' ? 'img' : 'flask'}
      tokBg={o.afterDischarge ? sev.a[0] : sev.b[0]}
      tokColor={o.afterDischarge ? sev.a[1] : sev.b[1]}
      title={o.tests.join(', ') || (o.kind === 'RADIOLOGY' ? 'Scan' : 'Lab tests')}
      line={[o.name, where].filter(Boolean).join(' · ')}
      chips={[{ text: waiting, tone: n >= LATE_DAYS ? 'r' : n ? 'a' : '' }, { text: o.stage, tone: 'b' }, ...(o.afterDischarge ? [{ text: 'After discharge', tone: 'a' as const }] : [])]}
      right={when(o.orderedAt)}
      onPress={o.visitId ? () => router.push({ pathname: '/patient/[visitId]', params: { visitId: o.visitId!, tab: o.kind === 'RADIOLOGY' ? 'radiology' : 'labs' } }) : undefined}
      last={last}
      label={`${o.tests.join(', ')} for ${o.name}: ${waiting}. ${o.stage}. Ordered ${when(o.orderedAt)}${o.afterDischarge ? '. Patient has gone home' : ''}`}
    />
  );
}

function Section({ title, rows, empty }: { title: string; rows: PendingOrder[]; empty?: string }) {
  if (!rows.length && !empty) return null;
  return (
    <>
      <Sec right={rows.length ? String(rows.length) : undefined}>{title}</Sec>
      <ListCard>{rows.length ? rows.map((o, i) => <OrderRow key={`${o.kind}-${o.id}`} o={o} last={i === rows.length - 1} />) : <Empty>{empty!}</Empty>}</ListCard>
    </>
  );
}

/** DA-PEND-01: tests and scans ordered for my patients and not reported yet, longest waiting first. */
export default function PendingScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<PendingResults>('pending-results', () => backend.listPendingResults(), { everyMs: 2 * 60 * 1000 });
  const [f, setF] = useState<Filter>('all');
  const all = load.data?.orders ?? [];
  const count = (k: Filter) => all.filter(shows[k]).length;
  const pick = (k: Filter) => setF(f === k ? 'all' : k);
  return (
    <WorkScreen
      title="Pending results"
      subtitle="Ordered for your patients, not reported yet"
      load={load}
      label="pending results"
      extra={
        <ChipRow>
          <Chip label="All" count={all.length} on={f === 'all'} onPress={() => setF('all')} />
          <Chip label={`${LATE_DAYS} days or more`} count={count('late')} on={f === 'late'} onPress={() => pick('late')} />
          <Chip label="Lab" on={f === 'lab'} onPress={() => pick('lab')} />
          <Chip label="Scans" on={f === 'scan'} onPress={() => pick('scan')} />
          <Chip label="After discharge" count={count('gone')} on={f === 'gone'} onPress={() => pick('gone')} />
        </ChipRow>
      }>
      {(d) => {
        const rows = d.orders.filter(shows[f]);
        const longest = Math.max(0, ...d.orders.map(days));
        return (
          <>
            <Kq
              items={[
                { label: 'Waiting for results', value: String(d.orders.length) },
                { label: 'Longest wait', value: longest ? `${longest} day${longest === 1 ? '' : 's'}` : d.orders.length ? 'Under a day' : '—' },
              ]}
            />
            <Section title="WARD, OPD AND EMERGENCY" rows={rows.filter((o) => !o.afterDischarge)} empty={f === 'gone' ? undefined : f === 'all' ? 'No results pending.' : 'None match this filter.'} />
            <Section title="AFTER DISCHARGE" rows={rows.filter((o) => o.afterDischarge)} empty={f === 'gone' ? 'No results pending for patients who went home.' : undefined} />
            <Pressable onPress={() => router.push('/follow-ups')} accessibilityRole="link" style={s.linkBox}>
              <Text style={s.link}>Results that arrived after discharge</Text>
            </Pressable>
            <Hint>The longest waiting tests come first. A reported result moves to the patient’s record; if the patient has gone home, it also waits in Follow-ups until you mark it reviewed.</Hint>
          </>
        );
      }}
    </WorkScreen>
  );
}

const s = StyleSheet.create({
  linkBox: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  link: { fontSize: 13.5, fontWeight: '700', color: colors.brandText },
});
