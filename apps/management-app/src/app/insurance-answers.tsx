import { Text } from 'react-native';

import type { InsuranceAnswersReport } from '@/backend/types';
import { ReportFrame, type FrameState } from '@/components/insights/ReportFrame';
import { Cell, CompareSwitch, Headline, Stat, StatGrid, Table, minutesLabel, pctLabel, rs } from '@/components/insights/reportUi';
import { Card, CardLabel } from '@/components/insights/ui';
import { compareLabel, formatValue, partialNote } from '@/insights/periods';
import type { PdfSection } from '@/lib/pdfReport';
import { useSession } from '@/session/SessionProvider';

/** DA-INS-03: how fast each doctor answers the questions of insurers and TPAs. */
export default function InsuranceAnswersScreen() {
  const { backend } = useSession();
  return (
    <ReportFrame<InsuranceAnswersReport> title="Insurance queries" screen="insurance-answers" load={(q) => backend.getInsuranceAnswers(q)} pdf={pdf}>
      {(d, f) => <Body d={d} f={f} />}
    </ReportFrame>
  );
}

const HEAD = ['Doctor', 'Queries', 'On time', 'Median', 'Overdue'];
const RULE = 'Counted from the time the insurance desk sent the query to the doctor until the doctor answered. A query that is past its time and still open counts as late.';
const rows = (d: InsuranceAnswersReport) => d.doctors.map((x) => [x.department ? `${x.name}, ${x.department}` : x.name, formatValue('count', x.received), pctLabel(x.onTimePercent), minutesLabel(x.medianMinutes), x.overdue ? formatValue('count', x.overdue) : '–']);

function Body({ d, f }: { d: InsuranceAnswersReport; f: FrameState }) {
  const suffix = compareLabel(f.compare, f.period, f.offset, d.from, !!d.upTo);
  return (
    <>
      <Cell wide={f.wide}>
        <Headline label="Answered on time" unit="percent" v={{ value: d.onTimePercent, compare: d.compare?.onTimePercent ?? null }} suffix={suffix} right={<CompareSwitch value={f.compare} onChange={f.setCompare} />} />
      </Cell>
      {d.upTo ? <Text style={[rs.note, { width: '100%' }]}>{partialNote(f.period, f.compare, d.from, d.to, d.upTo)}</Text> : null}
      <Cell wide={f.wide}>
        <Card>
          <CardLabel>Response</CardLabel>
          <StatGrid>
            <Stat label="Median time" unit="count" v={{ value: d.medianMinutes }} text={minutesLabel(d.medianMinutes)} sub={d.compare?.medianMinutes != null ? `${minutesLabel(d.compare.medianMinutes)} ${f.compare === 'last_year' ? 'last year' : 'before'}` : undefined} />
            <Stat label="Queries" unit="count" v={{ value: d.received, compare: d.compare?.received ?? null }} upIsGood={false} />
            <Stat label="Late" unit="count" v={{ value: d.late, compare: d.compare?.late ?? null }} upIsGood={false} />
            <Stat label="Still open" unit="count" v={{ value: d.open }} sub={d.overdue ? `${formatValue('count', d.overdue)} overdue` : undefined} />
          </StatGrid>
          <Text style={rs.note}>{RULE}</Text>
        </Card>
      </Cell>
      <Cell wide={f.wide}>
        <Card>
          <CardLabel>By doctor</CardLabel>
          {d.doctors.length ? <Table head={HEAD} flex={[1.9, 0.8, 0.8, 0.9, 0.9]} rows={rows(d)} /> : <Text style={rs.note}>{`No insurance queries ${f.words}.`}</Text>}
        </Card>
      </Cell>
    </>
  );
}

function pdf(d: InsuranceAnswersReport, f: FrameState): PdfSection[] {
  return [
    {
      heading: 'Insurance queries',
      rows: [
        ['Answered on time', pctLabel(d.onTimePercent)],
        ['Median time to answer', minutesLabel(d.medianMinutes)],
        ['Queries', formatValue('count', d.received)],
        ['Late', formatValue('count', d.late)],
        ['Still open', formatValue('count', d.open)],
        ['Overdue now', formatValue('count', d.overdue)],
      ],
      note: [RULE, d.upTo ? partialNote(f.period, f.compare, d.from, d.to, d.upTo) : ''].filter(Boolean).join(' '),
    },
    { heading: 'By doctor', table: { head: HEAD, rows: rows(d) } },
  ];
}
