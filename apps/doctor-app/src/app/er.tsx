import { router } from 'expo-router';
import { useState } from 'react';

import type { ErCase, ErCases } from '@/backend/types';
import { Chip, ChipRow, Hint } from '@/components/ui';
import { Empty, Kq, ListCard, QRow, Sec, WorkScreen, type ChipTone } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { ageSex } from '@/lib/clinical';
import { PHASE, needsMe, whyText } from '@/lib/er';
import { newsBadge, overdueText } from '@/lib/news';
import { TRIAGE, clockOf, mins } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { colors, sev } from '@/theme';

const EVERY_MIN = 60 * 1000;
type Filter = 'all' | 'mine' | 'department';
const FILTERS: [Filter, string][] = [
  ['all', 'All'],
  ['mine', 'For me'],
  ['department', 'My department'],
];
const forMe = (c: ErCase) => c.why === 'mine' || c.why === 'consult' || c.why === 'admission';

/** `erRow()`: siren token in the triage colour, complaint, where the patient stands, and the time in the ER. */
function ErRow({ c, last }: { c: ErCase; last?: boolean }) {
  const tri = c.triage ? TRIAGE[c.triage] : null;
  const [bg, col] = sev[tri?.tone ?? 'n'];
  const badge = newsBadge(c);
  const late = overdueText(c);
  const phase = PHASE[c.phase];
  const chips: { text: string; tone?: ChipTone }[] = [
    { text: phase.label, tone: c.phase === 'waiting' && c.minutesInEr >= 15 ? 'r' : phase.tone },
    ...(c.consultWaiting ? [{ text: 'Consult waiting', tone: 'r' as const }] : []),
    ...(c.admission?.askedOfMe ? [{ text: 'Accept admission?', tone: 'r' as const }] : []),
    { text: tri?.label ?? 'Not triaged yet', tone: tri?.tone },
    ...(c.open ? [{ text: badge.text, tone: badge.tone }, ...(late ? [{ text: late, tone: 'r' as const }] : [])] : []),
  ];
  return (
    <QRow
      icon="siren"
      tokBg={bg}
      tokColor={col}
      title={c.name}
      meta={ageSex(c.age, c.gender)}
      line={[c.complaint, [c.bay ? `Bay ${c.bay.replace(/^bay\s*/i, '')}` : null, whyText(c)].filter(Boolean).join(' · ')].join('\n')}
      chips={chips}
      right={mins(c.minutesInEr)}
      rightStrong={c.open}
      rightColor={c.phase === 'waiting' && c.minutesInEr >= 15 ? colors.danger : undefined}
      onPress={() => router.push({ pathname: '/er-case/[caseId]', params: { caseId: c.id } })}
      last={last}
      label={`${c.name}, ${c.complaint}. ${chips.map((x) => (x.text === badge.text ? badge.say : x.text)).join(', ')}. ${whyText(c)}. In the ER ${mins(c.minutesInEr)}, since ${clockOf(c.arrivedAt)}`}
    />
  );
}

/** DA-ER-02: ER patients for me or my department, sickest first. */
export default function ErScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<ErCases>('er', () => backend.listMyErCases(), { everyMs: EVERY_MIN });
  const [filter, setFilter] = useState<Filter>('all');
  const all = load.data?.cases ?? [];
  const fits = (c: ErCase) => filter === 'all' || (filter === 'mine') === forMe(c);
  const count = (f: Filter) => all.filter((c) => c.open && (f === 'all' || (f === 'mine') === forMe(c))).length;
  return (
    <WorkScreen
      title="Emergency (ER)"
      subtitle={load.data ? `${count('all')} in the ER for you or your department` : 'Patients for you and your department'}
      load={load}
      label="ER patients"
      extra={
        <ChipRow>
          {FILTERS.map(([key, label]) => (
            <Chip key={key} label={label} on={filter === key} count={count(key)} onPress={() => setFilter(key)} />
          ))}
        </ChipRow>
      }>
      {(d) => {
        const cases = d.cases.filter(fits);
        const first = cases.filter(needsMe);
        const rest = cases.filter((c) => c.open && !needsMe(c));
        const closed = cases.filter((c) => !c.open);
        const waits = cases.filter((c) => c.phase === 'waiting').map((c) => c.minutesInEr);
        return (
          <>
            {first.length ? (
              <>
                <Sec right={String(first.length)}>WAITING FOR YOU</Sec>
                <List rows={first} />
              </>
            ) : null}
            <Sec right={rest.length ? String(rest.length) : undefined}>IN THE ER NOW</Sec>
            {rest.length ? <List rows={rest} /> : <ListCard><Empty>{first.length ? 'Nobody else.' : 'No ER patients for you now.'}</Empty></ListCard>}
            {closed.length ? (
              <>
                <Sec right={String(closed.length)}>LEFT THE ER TODAY</Sec>
                <List rows={closed} />
              </>
            ) : null}
            <Kq
              items={[
                { label: 'Waiting to be seen', value: String(waits.length) },
                { label: 'Longest wait now', value: waits.length ? mins(Math.max(...waits)) : '—' },
              ]}
            />
            <Hint>The time on the right is the time in the ER. Sickest patients come first.</Hint>
          </>
        );
      }}
    </WorkScreen>
  );
}

function List({ rows }: { rows: ErCase[] }) {
  return (
    <ListCard>
      {rows.map((c, i) => (
        <ErRow key={c.id} c={c} last={i === rows.length - 1} />
      ))}
    </ListCard>
  );
}
