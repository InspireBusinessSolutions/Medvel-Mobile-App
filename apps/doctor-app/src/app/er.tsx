import { router } from 'expo-router';
import { Alert } from 'react-native';

import type { ErCase, ErCases } from '@/backend/types';
import { Hint } from '@/components/ui';
import { Empty, Kq, ListCard, QRow, Sec, WorkScreen, type ChipTone } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { ageSex } from '@/lib/clinical';
import { TRIAGE, clockOf, mins } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { sev } from '@/theme';

const EVERY_MIN = 60 * 1000;
const STATUS: Record<ErCase['status'], string> = {
  WAITING: 'Waiting to be seen',
  IN_TREATMENT: 'Being treated',
  ADMITTED: 'Admitted',
  DISCHARGED: 'Sent home',
  LEFT_WITHOUT_TREATMENT: 'Left without treatment',
};

/** `erRow()`: siren token in the triage colour, complaint, triage and status chips, arrival time. */
function ErRow({ c, last }: { c: ErCase; last?: boolean }) {
  const tri = c.triage ? TRIAGE[c.triage] : null;
  const [bg, col] = sev[tri?.tone ?? 'n'];
  const waiting = c.waitingMinutes != null;
  const chips: { text: string; tone?: ChipTone }[] = [
    ...(tri ? [{ text: tri.label, tone: tri.tone }] : [{ text: 'Not triaged yet' }]),
    { text: waiting ? `Waiting ${mins(c.waitingMinutes!)}` : STATUS[c.status], tone: waiting && c.waitingMinutes! >= 15 ? ('r' as const) : c.status === 'ADMITTED' ? ('g' as const) : '' },
    ...(c.bay ? [{ text: `Bay ${c.bay}` }] : []),
  ];
  const open = () => {
    if (c.visitId) router.push({ pathname: '/patient/[visitId]', params: { visitId: c.visitId, tab: 'summary' } });
    else Alert.alert(c.name, `ER case ${c.caseNumber}. The ER record opens in the hospital system; once the patient is admitted, their ward record opens here.`);
  };
  return (
    <QRow
      icon="siren"
      tokBg={bg}
      tokColor={col}
      title={c.name}
      meta={ageSex(c.age, c.gender)}
      line={c.complaint}
      chips={chips}
      right={clockOf(c.arrivedAt)}
      onPress={open}
      last={last}
      label={`${c.name}, ${c.complaint}. ${chips.map((x) => x.text).join(', ')}. Arrived ${clockOf(c.arrivedAt)}`}
    />
  );
}

/** Prototype Emergency (ER): patients the ER has put under me, waiting first, then the rest of today. */
export default function ErScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<ErCases>('er', () => backend.listMyErCases(), { everyMs: EVERY_MIN });
  return (
    <WorkScreen title="Emergency (ER)" subtitle="Patients in the ER under your name" load={load} label="ER patients">
      {(d) => {
        const waiting = d.cases.filter((c) => c.status === 'WAITING');
        const treating = d.cases.filter((c) => c.status === 'IN_TREATMENT');
        const earlier = d.cases.filter((c) => !c.open);
        const longest = Math.max(0, ...waiting.map((c) => c.waitingMinutes ?? 0));
        return (
          <>
            <Sec>WAITING FOR YOU</Sec>
            <ListCard>{waiting.length ? waiting.map((c, i) => <ErRow key={c.id} c={c} last={i === waiting.length - 1} />) : <Empty>No ER patients waiting for you.</Empty>}</ListCard>
            <Sec>IN ER UNDER YOU</Sec>
            <ListCard>{treating.length ? treating.map((c, i) => <ErRow key={c.id} c={c} last={i === treating.length - 1} />) : <Empty>Nobody being treated in the ER under you.</Empty>}</ListCard>
            {earlier.length ? (
              <>
                <Sec>EARLIER TODAY</Sec>
                <ListCard>
                  {earlier.map((c, i) => (
                    <ErRow key={c.id} c={c} last={i === earlier.length - 1} />
                  ))}
                </ListCard>
              </>
            ) : null}
            <Kq
              items={[
                { label: 'ER patients today', value: String(d.cases.length) },
                { label: 'Longest wait now', value: waiting.length ? mins(longest) : '—' },
              ]}
            />
            <Hint>The ER assigns a doctor when it registers or triages a patient. Red triage is the most urgent. Once the patient is admitted, tap them to open the ward record.</Hint>
          </>
        );
      }}
    </WorkScreen>
  );
}
