import { router } from 'expo-router';

import type { NotFilled } from '@/backend/types';
import { Hint } from '@/components/ui';
import { Empty, Kq, ListCard, QRow, WorkScreen } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';

/** DA-RX-09: my out-patient prescriptions that the hospital pharmacy did not fill. */
export default function NotFilledScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<NotFilled>('not-filled', () => backend.getNotFilled());
  return (
    <WorkScreen title="Not filled here" subtitle="My OPD prescriptions, last 14 days" load={load} label="prescriptions">
      {(d) => (
        <>
          <Kq cols={3} items={[{ label: 'Prescriptions', value: String(d.prescriptions) }, { label: 'Not filled', value: String(d.notFilled) }, { label: 'Partly', value: String(d.partly) }]} />
          {!d.rows.length ? <Empty>Every prescription was filled at our pharmacy.</Empty> : (
            <ListCard>
              {d.rows.map((r, i) => <QRow key={r.visitId} icon="pill" title={r.name} meta={`${r.mrn} · ${when(r.at)}`} line={`Not bought here: ${r.missing.join(', ')}`} right={`${r.filled} of ${r.total}`} last={i === d.rows.length - 1} onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId: r.visitId } })} />)}
            </ListCard>
          )}
          <Hint>The patient may have bought the medicines elsewhere. Prescriptions of the last two hours are not counted yet.</Hint>
        </>
      )}
    </WorkScreen>
  );
}
