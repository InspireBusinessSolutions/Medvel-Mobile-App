import { router } from 'expo-router';

import { PatientCard } from '@/components/PatientCard';
import { Hint } from '@/components/ui';
import { Empty, Kq, ListCard, Sec, WorkScreen } from '@/components/work';
import { MY_PATIENTS_KEY, loadMyPatients } from '@/data/myPatients';
import { useCachedLoad } from '@/data/useCachedLoad';
import { isInsured } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';


/** Prototype "Insured patients" (ins()): my in-patients paid by an insurer, TPA or company, grouped by payer. */
export default function InsuredScreen() {
  const { backend, cacheOwner } = useSession();
  const load = useCachedLoad(MY_PATIENTS_KEY, () => loadMyPatients(backend, cacheOwner), { everyMs: 2 * 60 * 1000 });
  return (
    <WorkScreen title="Insured patients" subtitle="Your in-patients paid by an insurer or company" load={load} label="insured patients">
      {(d) => {
        const insured = d.patients.filter((p) => isInsured(p.payer));
        const groups = [...new Set(insured.map((p) => p.payer))].sort();
        return (
          <>
            <Kq
              items={[
                { label: 'Insured or company', value: String(insured.length) },
                { label: 'Self pay', value: String(d.patients.length - insured.length) },
              ]}
            />
            {groups.length ? (
              groups.map((g) => {
                const rows = insured.filter((p) => p.payer === g);
                return (
                  <ListCardGroup key={g} title={g.toUpperCase()} count={rows.length}>
                    {rows.map((p, i) => (
                      <PatientCard key={p.visitId} p={p} last={i === rows.length - 1} onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId: p.visitId, tab: 'summary' } })} />
                    ))}
                  </ListCardGroup>
                );
              })
            ) : (
              <ListCard>
                <Empty>None of your in-patients is insured.</Empty>
              </ListCard>
            )}
            <Hint>Pre-authorisation and insurer queries are handled by the insurance desk in the hospital system.</Hint>
          </>
        );
      }}
    </WorkScreen>
  );
}

function ListCardGroup({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <>
      <Sec right={String(count)}>{title}</Sec>
      <ListCard>{children}</ListCard>
    </>
  );
}
