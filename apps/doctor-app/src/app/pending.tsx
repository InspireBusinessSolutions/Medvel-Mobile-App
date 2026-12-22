import { router } from 'expo-router';

import type { PendingOrder, PendingResults } from '@/backend/types';
import { Hint } from '@/components/ui';
import { Empty, Kq, ListCard, QRow, Sec, WorkScreen } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { mins } from '@/lib/work';
import { sev } from '@/theme';

import { useSession } from '@/session/SessionProvider';

function OrderRow({ o, last }: { o: PendingOrder; last?: boolean }) {
  const late = o.waitingMinutes >= 24 * 60;
  return (
    <QRow
      icon="flask"
      tokBg={o.afterDischarge ? sev.a[0] : sev.b[0]}
      tokColor={o.afterDischarge ? sev.a[1] : sev.b[1]}
      title={o.tests.join(', ') || 'Lab tests'}
      line={[o.name, o.bed ? `Bed ${o.bed}` : null].filter(Boolean).join(' · ')}
      chips={[{ text: o.stage, tone: 'b' }, ...(o.afterDischarge ? [{ text: 'After discharge', tone: 'a' as const }] : []), ...(late ? [{ text: `Waiting ${mins(Math.round(o.waitingMinutes / 60) * 60)}`, tone: 'r' as const }] : [])]}
      right={when(o.orderedAt)}
      onPress={o.visitId ? () => router.push({ pathname: '/patient/[visitId]', params: { visitId: o.visitId!, tab: 'labs' } }) : undefined}
      last={last}
      label={`${o.tests.join(', ')} for ${o.name}: ${o.stage}. Ordered ${when(o.orderedAt)}`}
    />
  );
}

/** Prototype inbox "Pending results": lab orders not yet reported, on my patients. */
export default function PendingScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<PendingResults>('pending-results', () => backend.listPendingResults(), { everyMs: 2 * 60 * 1000 });
  return (
    <WorkScreen title="Pending results" subtitle="Ordered for your patients, not reported yet" load={load} label="pending results">
      {(d) => {
        const ward = d.orders.filter((o) => !o.afterDischarge);
        const gone = d.orders.filter((o) => o.afterDischarge);
        return (
          <>
            <Kq
              items={[
                { label: 'Waiting for results', value: String(d.orders.length) },
                { label: 'Patients gone home', value: String(gone.length) },
              ]}
            />
            <Sec>ON THE WARD AND IN OPD</Sec>
            <ListCard>{ward.length ? ward.map((o, i) => <OrderRow key={o.id} o={o} last={i === ward.length - 1} />) : <Empty>No results pending.</Empty>}</ListCard>
            {gone.length ? (
              <>
                <Sec>AFTER DISCHARGE</Sec>
                <ListCard>
                  {gone.map((o, i) => (
                    <OrderRow key={o.id} o={o} last={i === gone.length - 1} />
                  ))}
                </ListCard>
              </>
            ) : null}
            <Hint>Oldest first, from the last 14 days. When a result is reported it moves to the patient’s Results tab and shows under “Since you last looked”.</Hint>
          </>
        );
      }}
    </WorkScreen>
  );
}
