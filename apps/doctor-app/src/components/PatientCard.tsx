import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ChangeEvent, PatientRow } from '@/backend/types';
import { ageSex, bedLabel, when } from '@/lib/clinical';
import { cover, preAuth, rupees } from '@/lib/insurance';
import { newsBadge, overdueText } from '@/lib/news';
import { isInsured } from '@/lib/work';
import { colors, sev } from '@/theme';

import { NewsChips } from './News';
import { Icon, ScoreBadge } from './ui';
import { Pc2 } from './work';
import { Text } from './ui/Text';

/**
 * Prototype `.prow`: a patient in a list. The round badge shows the day of stay,
 * coloured by what is new since the doctor last looked (red: critical, orange:
 * other news). Rows sit inside a Card with padding 4/6.
 */
export function PatientCard({ p, news, last, onPress }: { p: PatientRow; news?: ChangeEvent[]; last?: boolean; onPress?: () => void }) {
  const critical = news?.some((e) => e.severity === 'critical');
  const latest = news?.[0];
  const ews = p.type === 'IPD' && p.status === 'ACTIVE';
  const tone = critical ? 'r' : news?.length ? 'a' : 'g';
  const where = bedLabel(p) || (p.type === 'OPD' ? 'Out-patient' : null);
  // Prototype ptRow(): "71F · ICU-4 · day 5"
  const line = [p.ward, p.bed ?? where, p.ipNumber, ageSex(p.age, p.gender).replace(' ', ''), p.type === 'IPD' && p.status === 'ACTIVE' ? `day ${p.dayOfStay}` : null].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={onPress ?? (() => router.push({ pathname: '/patient/[visitId]', params: { visitId: p.visitId } }))}
      accessibilityRole="button"
      accessibilityLabel={`${p.name}, ${[ageSex(p.age, p.gender), where, p.diagnosis, ews ? newsBadge(p).say : null, ews ? overdueText(p) : null].filter(Boolean).join(', ')}${news?.length ? `, ${news.length} new` : ''}`}
      style={({ pressed }) => [s.row, last && { borderBottomWidth: 0 }, pressed && { backgroundColor: colors.hover }]}>
      {p.type === 'IPD' && p.status === 'ACTIVE' ? <ScoreBadge value={p.dayOfStay} label="DAY" tone={tone} /> : <ScoreBadge value={p.type === 'OPD' ? 'OP' : '✓'} label={p.status === 'CLOSED' ? 'DONE' : 'VISIT'} tone={p.status === 'CLOSED' ? 'v' : tone} />}
      <View style={s.main}>
        <Text style={s.name} numberOfLines={1}>
          {p.name}
        </Text>
        <Text style={s.small} numberOfLines={2}>
          {line}
        </Text>
        {p.diagnosis ? (
          <Text style={s.small} numberOfLines={2}>
            {p.diagnosis}
          </Text>
        ) : null}
        <Text style={s.small} numberOfLines={1}>{p.payer}</Text>
        {p.insured ?? isInsured(p.payer) ? <Insurance p={p} /> : null}
        <View style={s.chips}>
          {critical ? <Pc2 tone="r">Critical</Pc2> : news?.length ? <Pc2 tone="a">{`${news.length} new`}</Pc2> : null}
          {p.type === 'IPD' && p.status === 'ACTIVE' && p.dayOfStay === 1 ? <Pc2 tone="b">New today</Pc2> : null}
          {p.status === 'CLOSED' ? <Pc2 tone="g">Discharged</Pc2> : null}
          {p.openInsuranceQueries ? <Pc2 tone="a">{p.openInsuranceQueries === 1 ? 'TPA query' : `${p.openInsuranceQueries} TPA queries`}</Pc2> : null}
          {p.allergies ? <Pc2 tone="r">Allergy</Pc2> : null}
          {p.relation === 'care_team' ? <Pc2 tone="v">Care team</Pc2> : null}
          {p.relation === 'consultation' ? <Pc2 tone="v">Consultation</Pc2> : null}
          {p.relation === 'handed_over' ? <Pc2 tone="v">Handed over</Pc2> : null}
          {ews ? <NewsChips n={p} /> : null}
          {p.relation === 'break_glass' ? <Pc2 tone="r">Emergency access</Pc2> : null}
        </View>
        {latest ? (
          <Text style={[s.news, { color: critical ? colors.danger : colors.warnText }]} numberOfLines={2}>
            {`${latest.title}${latest.detail ? `: ${latest.detail}` : ''} · ${when(latest.at)}`}
          </Text>
        ) : null}
      </View>
      <Icon name="right" color={colors.faint} size={16} />
    </Pressable>
  );
}

/** DA-INS-01 on the IP list: insurer, pre-authorisation, approved amount against the bill so far. */
function Insurance({ p }: { p: PatientRow }) {
  const auth = preAuth(p.preAuthorizationStatus);
  const c = cover(p);
  return (
    <>
      <Text style={s.small} numberOfLines={2}>
        {[p.insurer !== p.payer ? p.insurer : null, `Pre-auth ${auth.label.toLowerCase()}`, p.preAuthorizedAmount != null ? `approved ${rupees(p.preAuthorizedAmount)}` : null, p.runningBill != null ? `bill ${rupees(p.runningBill)}` : null].filter(Boolean).join(' · ')}
      </Text>
      {c && c.tone !== 'g' ? <Text style={[s.small, { color: sev[c.tone][1], fontWeight: '600' }]}>{c.over > 0 ? c.text : `${c.percent}% of the approval used`}</Text> : null}
    </>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: colors.divider, borderRadius: 12 },
  main: { flex: 1, minWidth: 0 },
  name: { fontSize: 14, fontWeight: '700', color: colors.text },
  small: { fontSize: 12.5, lineHeight: 17, color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 },
  news: { fontSize: 12.5, lineHeight: 17, marginTop: 6 },
});
