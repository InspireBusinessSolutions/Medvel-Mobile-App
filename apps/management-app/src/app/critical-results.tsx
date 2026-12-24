import { Text } from 'react-native';

import type { CriticalResultsReport, CriticalSummary } from '@/backend/types';
import { ReportFrame, type FrameState } from '@/components/insights/ReportFrame';
import { Cell, CompareSwitch, Headline, Stat, StatGrid, Table, minutesLabel, pctLabel, rs } from '@/components/insights/reportUi';
import { Card, CardLabel } from '@/components/insights/ui';
import { compareLabel, formatValue, partialNote } from '@/insights/periods';
import type { PdfSection } from '@/lib/pdfReport';
import { useSession } from '@/session/SessionProvider';

/** NABH report on critical lab results (DA-CRIT-05): acknowledged within 30 minutes, and the median time. */
export default function CriticalResultsScreen() {
  const { backend } = useSession();
  return (
    <ReportFrame<CriticalResultsReport> title="Critical results" screen="critical-results" load={(q) => backend.getCriticalResults(q)} pdf={pdf}>
      {(d, f) => <Body d={d} f={f} />}
    </ReportFrame>
  );
}

const HEAD = ['Results', 'In 30 min', 'Median'];
const row = (x: CriticalSummary & { name: string }) => [x.name, formatValue('count', x.total), pctLabel(x.sharePercent), minutesLabel(x.medianMinutes)];
const RULE = 'Counted from the time the lab released the result until a doctor acknowledged it. A result still open after 30 minutes counts as late.';
const repeats = (d: CriticalResultsReport) => (d.knownRepeats ? ` ${formatValue('count', d.knownRepeats)} repeats of results a doctor had already marked known or expected are left out.` : '');

function Body({ d, f }: { d: CriticalResultsReport; f: FrameState }) {
  const suffix = compareLabel(f.compare, f.period, f.offset, d.from, !!d.upTo);
  return (
    <>
      <Cell wide={f.wide}>
        <Headline label="Acknowledged within 30 minutes" unit="percent" v={{ value: d.sharePercent, compare: d.compare?.sharePercent ?? null }} suffix={suffix} right={<CompareSwitch value={f.compare} onChange={f.setCompare} />} />
      </Cell>
      {d.upTo ? <Text style={[rs.note, { width: '100%' }]}>{partialNote(f.period, f.compare, d.from, d.to, d.upTo)}</Text> : null}
      <Cell wide={f.wide}>
        <Card>
          <CardLabel>Response</CardLabel>
          <StatGrid>
            <Stat label="Median time" unit="count" v={{ value: d.medianMinutes }} text={minutesLabel(d.medianMinutes)} sub={d.compare?.medianMinutes != null ? `${minutesLabel(d.compare.medianMinutes)} ${f.compare === 'last_year' ? 'last year' : 'before'}` : undefined} />
            <Stat label="Critical results" unit="count" v={{ value: d.total, compare: d.compare?.total ?? null }} upIsGood={false} />
            <Stat label="Escalated to seniors" unit="count" v={{ value: d.escalated, compare: d.compare?.escalated ?? null }} upIsGood={false} />
            <Stat label="Still open" unit="count" v={{ value: d.stillOpen }} sub={d.openLongerThan30 ? `${formatValue('count', d.openLongerThan30)} for more than 30 min` : undefined} />
          </StatGrid>
          <Text style={rs.note}>{`${RULE}${repeats(d)}`}</Text>
        </Card>
      </Cell>
      {d.total ? (
        <>
          <Cell wide={f.wide} half>
            <Card>
              <CardLabel>By department</CardLabel>
              <Table head={['Department', ...HEAD]} flex={[1.6, 0.8, 0.9, 0.9]} rows={d.departments.map(row)} />
            </Card>
          </Cell>
          <Cell wide={f.wide} half>
            <Card>
              <CardLabel>By test</CardLabel>
              <Table head={['Test', ...HEAD]} flex={[1.6, 0.8, 0.9, 0.9]} rows={d.tests.map(row)} />
            </Card>
          </Cell>
        </>
      ) : (
        <Cell wide={f.wide}>
          <Card>
            <Text style={rs.note}>{`No critical lab results ${f.words}.`}</Text>
          </Card>
        </Cell>
      )}
    </>
  );
}

function pdf(d: CriticalResultsReport, f: FrameState): PdfSection[] {
  return [
    {
      heading: 'Critical results (NABH)',
      rows: [
        ['Acknowledged within 30 minutes', `${pctLabel(d.sharePercent)} (${d.acknowledgedWithin30} of ${d.decided})`],
        ['Median time to acknowledge', minutesLabel(d.medianMinutes)],
        ['Critical results', formatValue('count', d.total)],
        ['Escalated to seniors', formatValue('count', d.escalated)],
        ['Still open', formatValue('count', d.stillOpen)],
      ],
      note: [RULE + repeats(d), d.upTo ? partialNote(f.period, f.compare, d.from, d.to, d.upTo) : ''].filter(Boolean).join(' '),
    },
    { heading: 'By department', table: { head: ['Department', ...HEAD], rows: d.departments.map(row) } },
    { heading: 'By test', table: { head: ['Test', ...HEAD], rows: d.tests.map(row) } },
  ];
}
