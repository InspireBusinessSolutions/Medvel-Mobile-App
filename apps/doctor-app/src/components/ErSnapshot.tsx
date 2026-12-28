import { StyleSheet, View } from 'react-native';

import type { ErCaseDetail } from '@/backend/types';
import { when } from '@/lib/clinical';
import { TRIAGE, mins } from '@/lib/work';
import { colors } from '@/theme';

import { PILL } from './ConsultRow';
import { NewsChips } from './News';
import { VitalChips } from './RecordTabs';
import { Card, Pill, SectionTitle } from './ui';
import { Text } from './ui/Text';

/** Triage, latest vitals and the score of an ER patient, at a glance (DA-ER-01). */
export function ErSnapshot({ c }: { c: ErCaseDetail }) {
  const tri = c.triage ? TRIAGE[c.triage] : null;
  const latest = c.vitals[0];
  return (
    <Card style={{ gap: 8 }}>
      <View style={s.pills}>
        <Pill tone={tri ? PILL[tri.tone] : 'neutral'}>{tri ? tri.label : 'Not triaged yet'}</Pill>
        {c.open ? <NewsChips n={c} /> : null}
      </View>
      <Text style={s.complaint}>{c.complaint}</Text>
      <Text style={s.line}>{[c.bay ? `Bay ${c.bay.replace(/^bay\s*/i, '')}` : null, `${c.open ? 'in the ER for' : 'was in the ER for'} ${mins(c.minutesInEr)}`, `arrived ${when(c.arrivedAt)}`].filter(Boolean).join(' · ')}</Text>
      <SectionTitle inCard right={latest ? when(latest.recordedAt) : undefined}>
        Latest ER vitals
      </SectionTitle>
      {latest ? <VitalChips v={latest} /> : <Text style={s.line}>No vitals recorded in the ER yet.</Text>}
    </Card>
  );
}

/** What the ER doctors and nurses wrote, newest first. */
export function ErNotes({ c, limit }: { c: ErCaseDetail; limit?: number }) {
  const rows = [
    ...c.doctorNotes.map((n) => ({ id: n.id, head: `${n.type} · ${n.by ?? 'Doctor'}`, text: n.text || 'Visit recorded, no note.', at: n.at, important: false })),
    ...c.nurseNotes.map((n) => ({ id: n.id, head: `Nurse note · ${n.by ?? 'Nurse'}`, text: n.text, at: n.at, important: n.important })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const shown = limit ? rows.slice(0, limit) : rows;
  return (
    <Card style={{ gap: 12 }}>
      <SectionTitle inCard right={limit && rows.length > limit ? `Latest ${limit} of ${rows.length}` : undefined}>
        ER notes
      </SectionTitle>
      {shown.length ? (
        shown.map((n) => (
          <View key={n.id} style={{ gap: 2 }}>
            <Text style={s.line}>{`${when(n.at)} · ${n.head}`}</Text>
            <Text style={[s.text, n.important && { color: colors.danger, fontWeight: '600' }]} selectable>
              {n.text}
            </Text>
          </View>
        ))
      ) : (
        <Text style={s.line}>Nothing written yet.</Text>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  complaint: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  line: { fontSize: 13, lineHeight: 19, color: colors.muted },
  text: { fontSize: 14, lineHeight: 20, color: colors.text },
});
