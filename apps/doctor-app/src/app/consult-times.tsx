import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ConsultMetrics } from '@/backend/types';
import { Card, Chip, ChipRow, EmptyState, Hint, SectionTitle } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { Kq, WorkScreen } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { URGENCY } from '@/lib/consults';
import { mins } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

const PERIODS = [30, 90, 365] as const;
const time = (m: number | null) => (m == null ? '—' : mins(Math.round(m)));

/** DA-REF-06: how fast this doctor sees and answers consults. */
export default function ConsultTimesScreen() {
  const { backend } = useSession();
  const [days, setDays] = useState<number>(90);
  const load = useCachedLoad<ConsultMetrics>(`consult-metrics:${days}`, () => backend.getConsultMetrics(days));
  return (
    <WorkScreen title="My response times" subtitle="Consults sent to you" load={load} label="response times" extra={<ChipRow>{PERIODS.map((d) => <Chip key={d} label={d === 365 ? 'Last year' : `Last ${d} days`} on={days === d} onPress={() => setDays(d)} />)}</ChipRow>}>
      {(m) =>
        m.received ? (
          <>
            <Kq
              items={[
                { label: 'Usual time to see', value: time(m.medianMinutes) },
                { label: 'Seen in time', value: m.inTimePercent == null ? '—' : `${m.inTimePercent}%` },
                { label: 'Usual time to opinion', value: time(m.medianOpinionMinutes) },
                { label: 'Received', value: String(m.received) },
              ]}
            />
            <Card style={{ gap: 4 }}>
              <SectionTitle inCard>By urgency</SectionTitle>
              {m.byUrgency.map((u) => (
                <View key={u.urgency} style={s.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.name}>{URGENCY[u.urgency].label}</Text>
                    <Text style={s.line}>{u.limitMinutes == null ? 'No time limit' : `To be seen within ${mins(u.limitMinutes)}`}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={s.name}>{u.count ? time(u.medianMinutes) : '—'}</Text>
                    <Text style={s.line}>{u.count ? `${u.inTime ?? 0} of ${u.count} in time` : 'None seen'}</Text>
                  </View>
                </View>
              ))}
            </Card>
            <Hint>{`Counted from the request until you opened or took it. ${[m.waiting ? `${m.waiting} still waiting for you` : null, m.takenByOthers ? `${m.takenByOthers} taken by a colleague, not counted` : null].filter(Boolean).join('. ')}${m.waiting || m.takenByOthers ? '. ' : ''}“Usual” is the median: half were faster, half slower.`}</Hint>
          </>
        ) : (
          <Card>
            <EmptyState icon="clock" title="No consults in this period" message="Your times show here once you are asked for an opinion." />
          </Card>
        )
      }
    </WorkScreen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.divider },
  name: { fontSize: 14, fontWeight: '700', color: colors.text },
  line: { fontSize: 12.5, lineHeight: 18, color: colors.muted },
});
