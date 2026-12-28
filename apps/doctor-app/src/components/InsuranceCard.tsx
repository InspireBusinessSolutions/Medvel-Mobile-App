import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { InsuranceQuery, PatientRow } from '@/backend/types';
import { useCachedLoad } from '@/data/useCachedLoad';
import { cover, preAuth, rupees } from '@/lib/insurance';
import { when } from '@/lib/clinical';
import { isInsured } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { colors, sev } from '@/theme';

import { Card, ListRow, SectionTitle } from './ui';
import { Text } from './ui/Text';
import { Pc2 } from './work';

/** DA-INS-01: who pays, the pre-authorisation, and the approved amount against the running bill. */
export function InsuranceCard({ r }: { r: PatientRow }) {
  const { backend } = useSession();
  const insured = r.insured ?? isInsured(r.payer);
  const open = useCachedLoad<InsuranceQuery[]>(insured ? 'insurance:OPEN' : null, () => backend.listInsuranceQueries('OPEN'));
  const queries = (open.data ?? []).filter((q) => q.visitId === r.visitId);
  const c = insured ? cover(r) : null;
  const auth = preAuth(r.preAuthorizationStatus);
  const rows: [string, string | null][] = [
    ['Payer', r.payer],
    ...(insured
      ? ([
          ['Insurer or TPA', r.insurer === r.payer ? null : (r.insurer ?? 'Not recorded')],
          ['Reference', r.preAuthorizationReference ?? null],
          ['Approved amount', r.preAuthorizedAmount == null ? 'Not recorded' : rupees(r.preAuthorizedAmount)],
        ] as [string, string | null][])
      : []),
    ['Running bill', r.runningBill == null ? null : rupees(r.runningBill)],
  ];
  return (
    <Card style={{ gap: 8 }}>
      <SectionTitle inCard right={insured ? <Pc2 tone={auth.tone}>{`Pre-auth: ${auth.label.toLowerCase()}`}</Pc2> : undefined}>
        {insured ? 'Insurance' : 'Payment'}
      </SectionTitle>
      {rows.map(([k, v]) =>
        v ? (
          <View key={k} style={s.kv}>
            <Text style={s.k}>{k}</Text>
            <Text style={s.v}>{v}</Text>
          </View>
        ) : null,
      )}
      {c ? (
        <View style={{ gap: 5 }}>
          <View style={s.track}>
            <View style={[s.bar, { width: `${Math.min(100, c.percent ?? 100)}%`, backgroundColor: sev[c.tone][1] }]} />
          </View>
          <Text style={[s.line, { color: sev[c.tone][1] }]}>{`${c.percent != null ? `${c.percent}% used. ` : ''}${c.text}`}</Text>
        </View>
      ) : null}
      {queries.map((q) => (
        <ListRow key={q.id} icon="shield" tone={q.overdue ? 'r' : 'a'} title={`TPA query${q.subject ? `: ${q.subject}` : ''}`} body={q.overdue ? `Overdue, was due ${when(q.dueAt)}` : `Due ${when(q.dueAt)}`} onPress={() => router.push({ pathname: '/insurance-query/[queryId]', params: { queryId: q.id } })} />
      ))}
    </Card>
  );
}

const s = StyleSheet.create({
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  k: { fontSize: 13, lineHeight: 20, color: colors.muted },
  v: { flex: 1, textAlign: 'right', fontSize: 14, lineHeight: 20, fontWeight: '600', color: colors.text },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.subtle, overflow: 'hidden' },
  bar: { height: 6, borderRadius: 3 },
  line: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
});
