import { router } from 'expo-router';

import { PatientCard } from '@/components/PatientCard';
import { Button, Hint } from '@/components/ui';
import { Empty, Kq, ListCard, Sec, WorkScreen } from '@/components/work';
import { MY_PATIENTS_KEY, loadMyPatients } from '@/data/myPatients';
import { useCachedLoad } from '@/data/useCachedLoad';
import { cover } from '@/lib/insurance';
import { isInsured } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';


/** Prototype "Insured patients" (ins()): my in-patients paid by an insurer, TPA or company, grouped by payer. */
export default function InsuredScreen() {
  const { backend, cacheOwner } = useSession();
  const load = useCachedLoad(MY_PATIENTS_KEY, () => loadMyPatients(backend, cacheOwner), { everyMs: 2 * 60 * 1000 });
  return (
    <WorkScreen title="Insured patients" subtitle="Your in-patients paid by an insurer or company" load={load} label="insured patients">
      {(d) => {
        const insured = d.patients.filter((p) => p.insured ?? isInsured(p.payer));
        const waiting = insured.reduce((n, p) => n + (p.openInsuranceQueries ?? 0), 0);
        const over = insured.filter((p) => (cover(p)?.over ?? 0) > 0).length;
        const groups = [...new Set(insured.map((p) => p.payer))].sort();
        return (
          <>
            <Button label={waiting ? `Answer ${waiting} insurance quer${waiting === 1 ? 'y' : 'ies'}` : 'Insurance queries'} icon="shield" onPress={() => router.push('/insurance-queries')} />
            <Kq
              items={[
                { label: 'Insured or company', value: String(insured.length) },
                { label: 'Bill over approval', value: String(over) },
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
            <Hint>The insurance desk records the pre-authorisation in the hospital system. The bill is what has been charged so far.</Hint>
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
