import { router } from 'expo-router';

import type { ConsultRequest, RecordSummary } from '@/backend/types';
import { ConsultRow } from '@/components/ConsultRow';
import { TabBody } from '@/components/TabBody';
import { Button, EmptyState, Group, GroupLabel, Hint } from '@/components/ui';
import { useCachedLoad } from '@/data/useCachedLoad';
import { useSession } from '@/session/SessionProvider';

/** 4.8: consults and transfers for this patient, and asking for one. */
export function ConsultsTab({ record }: { record: RecordSummary }) {
  const { backend } = useSession();
  const load = useCachedLoad<ConsultRequest[]>(`consults:visit:${record.visitId}`, () => backend.listConsultRequests(record.visitId), { everyMs: 30_000 });
  return (
    <TabBody load={load} label="consults">
      {(all) => {
        const open = all.filter((q) => q.status !== 'CLOSED');
        const closed = all.filter((q) => q.status === 'CLOSED');
        return (
          <>
            {record.editable ? <Button label="Ask for a consult" icon="plus" onPress={() => router.push({ pathname: '/consult-request/[visitId]', params: { visitId: record.visitId } })} /> : null}
            <Group>
              {open.length ? open.map((q, i) => <ConsultRow key={q.id} q={q} first={i === 0} />) : <EmptyState icon="stet" title="No open consults" message="Ask another doctor or a department for an opinion, or hand over the care of this patient." />}
            </Group>
            {closed.length ? (
              <>
                <GroupLabel>Closed</GroupLabel>
                <Group>{closed.map((q, i) => <ConsultRow key={q.id} q={q} first={i === 0} />)}</Group>
              </>
            ) : null}
            <Hint>The consultant can open this record while the consult is open. The opinion is saved in the progress notes and as a consult visit for billing.</Hint>
          </>
        );
      }}
    </TabBody>
  );
}
