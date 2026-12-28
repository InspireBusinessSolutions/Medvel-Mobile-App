import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { PayoutCategory, PayoutStatement } from '@/backend/types';
import { Button, Hint, Notice } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { Amt, CardSec, Empty, PCard, WorkScreen } from '@/components/work';
import { HOSPITAL_TIME_ZONE } from '@/config';
import { useCachedLoad } from '@/data/useCachedLoad';
import { dateKeyIn, formatInr } from '@/lib/format';
import { dayName } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

const NAME: Record<PayoutCategory, string> = { OPD_CONSULTATION: 'OP consultations', TELE: 'Teleconsultations', IP_VISIT: 'Inpatient care', PROCEDURE: 'Procedures', OTHER: 'Other work' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const money = (paise: number) => formatInr(Math.round(paise) / 100);
const move = (m: string, by: number) => { const n = Number(m.slice(0, 4)) * 12 + Number(m.slice(5)) - 1 + by; return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`; };
const SHOWN = 30;

/** DA-PERF-02: fees earned per bill and the rule applied, tax, paid and due. */
export default function PayoutScreen() {
  const { backend } = useSession();
  const now = dateKeyIn(new Date(), HOSPITAL_TIME_ZONE).slice(0, 7);
  const [month, setMonth] = useState(now);
  const [all, setAll] = useState(false);
  const load = useCachedLoad<PayoutStatement>(`payout:${month}`, () => backend.getPayout(month));
  const go = (by: number) => { setMonth(move(month, by)); setAll(false); };
  return (
    <WorkScreen title="My payout" subtitle="Only you and the accounts office see this" load={load} label="your payout">
      {(p) => (
        <>
          <View style={s.month}>
            <Button size="small" kind="secondary" label="‹" accessibilityLabel="Month before" onPress={() => go(-1)} />
            <Text style={s.monthName}>{`${MONTHS[Number(p.month.slice(5)) - 1]} ${p.month.slice(0, 4)}`}</Text>
            <Button size="small" kind="secondary" label="›" accessibilityLabel="Next month" disabled={month >= now} onPress={() => go(1)} />
          </View>
          <PCard>
            {p.byCategory.map((c) => <Amt key={c.category} label={`${NAME[c.category]} (${c.lines})`} value={money(c.feePaise)} />)}
            <Amt label="Fees earned" value={money(p.feesPaise)} total />
            <Amt label={`Tax deducted (TDS ${p.tdsPercent}%)`} value={`${p.tdsPaise ? '− ' : ''}${money(p.tdsPaise)}`} />
            <Amt label="Paid to you" value={`${p.paidPaise ? '− ' : ''}${money(p.paidPaise)}`} />
            <Amt label={p.duePaise < 0 ? 'Paid more than due' : 'Due to you'} value={money(Math.abs(p.duePaise))} total color={colors.brand} />
          </PCard>
          {p.noRule ? <Notice tone="a" icon="warn">{`${p.noRule} bill line${p.noRule === 1 ? ' has' : 's have'} no payout rule, so no fee is counted. Ask the accounts office.`}</Notice> : null}
          {p.payments.length ? (
            <PCard>
              <CardSec>PAYMENTS</CardSec>
              {p.payments.map((x) => <Amt key={x.id} label={[dayName(x.paidAt.slice(0, 10)), x.reference].filter(Boolean).join(' · ')} value={money(x.paidPaise)} />)}
            </PCard>
          ) : null}
          <PCard>
            <CardSec>BILL BY BILL</CardSec>
            {p.rows.length ? (all ? p.rows : p.rows.slice(0, SHOWN)).map((r) => (
              <View key={r.lineId} style={s.row}>
                <View style={{ flex: 1 }}>
                  <Text style={s.title}>{r.description}</Text>
                  <Text style={s.small}>{`${r.patient} · ${r.billNumber} · ${dayName(r.date)}`}</Text>
                  <Text style={[s.small, !r.rule && { color: colors.warn }]}>{`${money(r.netPaise)} billed${r.refundedPaise ? ` after ${money(r.refundedPaise)} refunded` : ''} · ${r.rule ?? 'no rule'}`}</Text>
                </View>
                <Text style={s.fee}>{money(r.feePaise)}</Text>
              </View>
            )) : <Empty>{p.onPaidOnly ? 'No bills of yours were fully paid in this month.' : 'Nothing was billed under you in this month.'}</Empty>}
            {!all && p.rows.length > SHOWN ? <Button size="small" kind="secondary" label={`Show all ${p.rows.length}`} onPress={() => setAll(true)} /> : null}
          </PCard>
          <Hint>{p.onPaidOnly ? 'A fee counts in the month the patient’s bill is fully paid.' : 'A fee counts in the month the bill was raised.'}</Hint>
        </>
      )}
    </WorkScreen>
  );
}

const s = StyleSheet.create({
  month: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  monthName: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700', color: colors.text },
  row: { flexDirection: 'row', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.divider },
  title: { fontSize: 13.5, fontWeight: '700', color: colors.text },
  small: { fontSize: 12, color: colors.muted },
  fee: { fontSize: 14, fontWeight: '700', color: colors.text },
});
