import { router } from 'expo-router';
import { useState } from 'react';

import type { ConsultRequest } from '@/backend/types';
import { ConsultRow } from '@/components/ConsultRow';
import { Chip, ChipRow, EmptyState, Group, Hint, ListRow } from '@/components/ui';
import { WorkScreen } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { useSession } from '@/session/SessionProvider';

type Filter = 'to_me' | 'by_me' | 'closed';
const RANK = { EMERGENCY: 0, URGENT: 1, ROUTINE: 2 } as const;

/** DA-REF-01, DA-REF-02: consults asked of me and by me. */
export default function ConsultsScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<ConsultRequest[]>('consults', () => backend.listConsultRequests(), { everyMs: 30_000 });
  const [filter, setFilter] = useState<Filter>('to_me');
  const all = load.data ?? [];
  const open = all.filter((q) => q.status !== 'CLOSED');
  const groups: Record<Filter, ConsultRequest[]> = {
    // Not seen first, most urgent first; then the ones I still have to answer.
    to_me: open.filter((q) => q.direction === 'to_me').sort((a, b) => Number(a.status !== 'REQUESTED') - Number(b.status !== 'REQUESTED') || Number(a.status === 'OPINION_ADDED') - Number(b.status === 'OPINION_ADDED') || RANK[a.urgency] - RANK[b.urgency] || a.requestedAt.localeCompare(b.requestedAt)),
    by_me: open.filter((q) => q.direction === 'by_me'),
    closed: all.filter((q) => q.status === 'CLOSED'),
  };
  const shown = groups[filter];
  return (
    <WorkScreen
      title="Consults"
      subtitle="Opinions and transfers of care"
      load={load}
      label="consults"
      extra={
        <ChipRow>
          <Chip label="For me" count={groups.to_me.length} on={filter === 'to_me'} onPress={() => setFilter('to_me')} />
          <Chip label="I asked" count={groups.by_me.length} on={filter === 'by_me'} onPress={() => setFilter('by_me')} />
          <Chip label="Closed" count={groups.closed.length} on={filter === 'closed'} onPress={() => setFilter('closed')} />
        </ChipRow>
      }>
      {() => (
        <>
          <Group>
            {shown.length ? (
              shown.map((q, i) => <ConsultRow key={q.id} q={q} first={i === 0} patient />)
            ) : (
              <EmptyState icon="stet" title={filter === 'to_me' ? 'No consults for you' : filter === 'by_me' ? 'You have no open consults' : 'No closed consults'} message={filter === 'by_me' ? 'Ask for one from a patient’s Consults tab.' : undefined} />
            )}
          </Group>
          <Group>
            <ListRow first icon="clock" tone="b" title="My response times" body="How fast you see and answer consults" chevron onPress={() => router.push('/consult-times')} />
          </Group>
          <Hint>An urgent request that nobody sees in time goes to the department’s doctor on duty, then to its head.</Hint>
        </>
      )}
    </WorkScreen>
  );
}
