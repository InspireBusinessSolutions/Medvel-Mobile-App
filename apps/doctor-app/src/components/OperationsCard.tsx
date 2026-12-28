import { useState } from 'react';

import type { OtBookingDetail } from '@/backend/types';
import { useCachedLoad } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';

import { OperationNotes } from './OperationNotes';
import { STAGE } from './ot';
import { Card, ListRow, SectionTitle } from './ui';

/** Operations of this stay on the patient record; tap one that has notes to read them (DA-OT-04). */
export function OperationsCard({ visitId }: { visitId: string }) {
  const { backend } = useSession();
  const load = useCachedLoad<OtBookingDetail[]>(`p:${visitId}:operations`, () => backend.getOperations(visitId));
  const [open, setOpen] = useState<string | null>(null);
  const rows = load.data ?? [];
  if (!rows.length) return null;
  const notes = rows.find((b) => b.id === open)?.operationNotes;
  return (
    <>
      <Card style={{ paddingBottom: 6 }}>
        <SectionTitle inCard>Operations</SectionTitle>
        {rows.map((b, i) => (
          <ListRow
            key={b.id}
            first={i === 0}
            icon="ot"
            tone="v"
            title={b.procedure}
            time={when(b.at)}
            body={[STAGE[b.stage].label, b.surgeon, b.theatre].filter(Boolean).join(' · ')}
            action={b.operationNotes ? { label: open === b.id ? 'Hide operation notes' : 'Read operation notes', onPress: () => setOpen(open === b.id ? null : b.id) } : undefined}
          />
        ))}
      </Card>
      {notes ? <OperationNotes notes={notes} /> : null}
    </>
  );
}
