import { router } from 'expo-router';

import type { DischargesToday } from '@/backend/types';
import { PatientCard } from '@/components/PatientCard';
import { Hint } from '@/components/ui';
import { Empty, ListCard, WorkScreen } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { useSession } from '@/session/SessionProvider';

/** Prototype "Discharges today": my in-patients who went home today. */
export default function DischargesScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<DischargesToday>('discharges', () => backend.listDischargesToday(), { everyMs: 2 * 60 * 1000 });
  return (
    <WorkScreen title="Discharges today" subtitle={load.data ? `${load.data.patients.length} patient${load.data.patients.length === 1 ? '' : 's'} discharged` : 'Your patients who went home today'} load={load} label="discharges">
      {(d) => (
        <>
          <ListCard>
            {d.patients.length ? (
              d.patients.map((p, i) => <PatientCard key={p.visitId} p={p} last={i === d.patients.length - 1} onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId: p.visitId, tab: 'summary' } })} />)
            ) : (
              <Empty>None of your patients has been discharged today.</Empty>
            )}
          </ListCard>
          <Hint>Results that arrive after a patient goes home still reach you under “Needs you now”.</Hint>
        </>
      )}
    </WorkScreen>
  );
}
