import { router } from 'expo-router';
import { useState } from 'react';

import type { InsuranceQuery } from '@/backend/types';
import { Chip, ChipRow, EmptyState, Group, Hint, ListRow, Pill } from '@/components/ui';
import { WorkScreen } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { mins } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';

/** DA-INS-02, DA-INS-03: questions from the TPA desk, overdue ones first. */
export default function InsuranceQueriesScreen() {
  const { backend } = useSession();
  const [status, setStatus] = useState<'OPEN' | 'ANSWERED'>('OPEN');
  const open = useCachedLoad<InsuranceQuery[]>('insurance:OPEN', () => backend.listInsuranceQueries('OPEN'), { everyMs: 60_000 });
  const answered = useCachedLoad<InsuranceQuery[]>(status === 'ANSWERED' ? 'insurance:ANSWERED' : null, () => backend.listInsuranceQueries('ANSWERED'));
  const late = (open.data ?? []).filter((q) => q.overdue).length;
  return (
    <WorkScreen
      title="Insurance queries"
      subtitle={late ? `${late} overdue` : 'Questions from the TPA desk'}
      load={status === 'OPEN' ? open : answered}
      label="insurance queries"
      extra={
        <ChipRow>
          <Chip label="To answer" count={open.data?.length} on={status === 'OPEN'} onPress={() => setStatus('OPEN')} />
          <Chip label="Answered" on={status === 'ANSWERED'} onPress={() => setStatus('ANSWERED')} />
        </ChipRow>
      }>
      {(rows) => (
        <>
          <Group>
            {rows.length ? (
              rows.map((q, i) => (
                <ListRow
                  key={q.id}
                  first={i === 0}
                  icon="shield"
                  tone={q.overdue ? 'r' : q.status === 'OPEN' ? 'a' : 'g'}
                  title={[q.bed ? `Bed ${q.bed}` : q.ward, q.patientName].filter(Boolean).join(' · ')}
                  time={when(q.status === 'OPEN' ? q.receivedAt : (q.answeredAt ?? q.receivedAt))}
                  body={[q.subject || q.question || 'See the attached photo', [q.insurer, q.status === 'OPEN' ? `due ${when(q.dueAt)}` : q.responseMinutes != null ? `answered after ${mins(q.responseMinutes)}` : null].filter(Boolean).join(' · ')].join('\n')}
                  tags={q.overdue ? <Pill tone="critical">Overdue</Pill> : q.discharged ? <Pill tone="info">Discharged</Pill> : undefined}
                  unread={q.status === 'OPEN' && !q.seenAt}
                  onPress={() => router.push({ pathname: '/insurance-query/[queryId]', params: { queryId: q.id } })}
                />
              ))
            ) : (
              <EmptyState icon="shield" title={status === 'OPEN' ? 'No queries to answer' : 'No answered queries'} />
            )}
          </Group>
          <Hint>Hospital management sees how fast each doctor answers.</Hint>
        </>
      )}
    </WorkScreen>
  );
}
