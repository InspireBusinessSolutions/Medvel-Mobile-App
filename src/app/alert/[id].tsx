import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import type { AlertBill, AlertDetails, AlertRefund } from '@/backend/types';
import { ScreenHeader } from '@/components/ScreenHeader';
import { formatWhen } from '@/lib/format';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';
import { Skeleton } from '@/components/insights/Skeleton';

/**
 * One alert's details: the bill or refund behind a discount, cancellation,
 * large-bill or refund alert, looked up when opened. Patients by UHID only.
 *   /alert/<id>?title=..&figure=..&date=..
 */

type Load = { state: 'loading' } | { state: 'ok'; details: AlertDetails } | { state: 'error'; message: string };

/** Exact rupees, e.g. "₹40,000" or "₹1,234.50". */
const rs = (v: number) => `${v < 0 ? '−' : ''}₹${Math.abs(v).toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(v) ? 0 : 2 })}`;

const VISIT: Record<string, string> = { OPD: 'Outpatient', IPD: 'Inpatient', ER: 'Emergency', EMERGENCY: 'Emergency' };
const STATUS: Record<string, string> = { DRAFT: 'Draft', ISSUED: 'Issued, not fully paid', PAID: 'Paid', VOID: 'Cancelled' };
const METHOD: Record<string, string> = { CASH: 'Cash', CARD: 'Card', UPI: 'UPI', INSURANCE: 'Insurance', CHEQUE: 'Cheque', ADVANCE: 'Advance', OTHER: 'Other' };

export default function AlertDetailsScreen() {
  const { backend, status } = useSession();
  const params = useLocalSearchParams<{ id: string; title?: string; figure?: string; date?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const title = typeof params.title === 'string' && params.title ? params.title : 'Alert';
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [refreshing, setRefreshing] = useState(false);

  const errorText = useCallback(
    (e: unknown) =>
      e instanceof ApiError && e.kind === 'not_found'
        ? 'This alert is no longer available.'
        : status === 'offline'
          ? 'You are offline, so the details cannot be loaded.'
          : e instanceof Error
            ? e.message
            : 'Could not load the details.',
    [status],
  );

  const fetchIt = useCallback(async () => {
    try {
      setLoad({ state: 'ok', details: await backend.getAlertDetails(id) });
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'unauthorized') return;
      setLoad({ state: 'error', message: errorText(e) });
    }
  }, [backend, id, errorText]);

  useEffect(() => {
    let active = true;
    backend
      .getAlertDetails(id)
      .then((details) => active && setLoad({ state: 'ok', details }))
      .catch((e: unknown) => {
        if (!active || (e instanceof ApiError && e.kind === 'unauthorized')) return;
        setLoad({ state: 'error', message: errorText(e) });
      });
    return () => {
      active = false;
    };
  }, [backend, id, errorText]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchIt();
    setRefreshing(false);
  };

  const figure = typeof params.figure === 'string' ? params.figure : null;
  const date = typeof params.date === 'string' ? params.date : undefined;

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <ScreenHeader title="Alert details" subtitle={title} />
      <ScrollView
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={st.body}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}>
        {load.state === 'loading' ? (
          <Skeleton variant="details" label="Loading details" />
        ) : load.state === 'error' ? (
          <View style={[st.card, st.inline]}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
            <Text style={[st.muted, { flex: 1, color: colors.danger }]}>{load.message}</Text>
            <Pressable onPress={onRefresh} accessibilityRole="button" style={st.retry}>
              <Text style={st.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : load.details.bill ? (
          <BillCard type={load.details.type} amount={load.details.amount} bill={load.details.bill} />
        ) : load.details.refund ? (
          <RefundCard refund={load.details.refund} />
        ) : (
          <View style={[st.card, st.inline]}>
            <Ionicons name="information-circle-outline" size={18} color={colors.muted} />
            <Text style={[st.muted, { flex: 1 }]}>The bill behind this alert could not be found.</Text>
          </View>
        )}

        {figure ? (
          <Pressable
            onPress={() => router.push({ pathname: '/figure/[key]', params: { key: figure, ...(date ? { date } : {}) } })}
            accessibilityRole="button"
            style={st.link}>
            <Text style={st.linkText}>See the day&apos;s {figure === 'collected' ? 'collections' : 'revenue'}</Text>
            <Ionicons name="chevron-forward" size={14} color={colors.brand} />
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ label, value, strong, danger }: { label: string; value: string | null | undefined; strong?: boolean; danger?: boolean }) {
  return (
    <View style={st.row} accessible accessibilityLabel={`${label}: ${value ?? 'not recorded'}`}>
      <Text style={st.label}>{label}</Text>
      <Text style={[st.value, strong && st.strong, danger && { color: colors.danger }, !value && st.faint]} numberOfLines={3}>
        {value ?? 'Not recorded'}
      </Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={st.card}>
      <Text style={st.section}>{title}</Text>
      {children}
    </View>
  );
}

function BillCard({ type, amount, bill }: { type: string; amount: number | null; bill: AlertBill }) {
  const isDiscount = type === 'LARGE_DISCOUNT';
  const isCancel = type === 'LARGE_BILL_CANCELLATION';
  const headline = isDiscount ? 'Discount given' : isCancel ? 'Bill amount cancelled' : 'Bill amount';
  const schemes = bill.discountSchemes;
  // OT bills give discounts through an approved scheme: whoever approved the scheme authorised it.
  const authorised = bill.discountAuthorizedBy ?? ([...new Set(schemes.flatMap((x) => (x.approvedBy ? [x.approvedBy] : [])))].join(', ') || null);
  return (
    <>
      <View style={[st.card, st.hero]}>
        <Text style={st.heroLabel}>{headline.toUpperCase()}</Text>
        <Text style={st.heroValue}>{rs(amount ?? (isDiscount ? bill.discount : bill.net))}</Text>
        <Text style={st.heroSub}>
          Bill {bill.invoiceNumber} · {formatWhen(bill.billDate)}
        </Text>
      </View>

      {isDiscount || bill.discount > 0 ? (
        <Section title="Discount">
          <Row label="Authorised by" value={authorised} strong />
          {schemes.map((x, i) => (
            <View key={`${x.name}-${i}`}>
              <Row label="Approved scheme" value={`${x.name}${x.discountPercent != null ? ` (${x.discountPercent}%)` : ''}`} />
              <Row label="Scheme approved by" value={x.approvedBy ? `${x.approvedBy}${x.approvedAt ? `, ${formatWhen(x.approvedAt)}` : ''}` : null} />
            </View>
          ))}
          <Row label="Bill made by" value={bill.createdBy} />
          {bill.discountLines.map((l, i) => (
            <Row key={`${l.description}-${i}`} label={l.description} value={rs(l.discount)} />
          ))}
        </Section>
      ) : null}

      {bill.status === 'VOID' ? (
        <Section title="Cancellation">
          <Row label="Cancelled by" value={bill.cancelledBy} strong />
          <Row label="Cancelled at" value={bill.cancelledAt ? formatWhen(bill.cancelledAt) : null} />
          {bill.cancelReason ? <Row label="Reason" value={bill.cancelReason} /> : null}
        </Section>
      ) : null}

      <Section title="Bill">
        <Row label="Bill number" value={bill.invoiceNumber} strong />
        <Row label="Patient UHID" value={bill.uhid} strong />
        <Row label="Visit" value={bill.visitType ? (VISIT[bill.visitType] ?? bill.visitType) : null} />
        <Row label="Doctor" value={bill.doctor} />
        <Row label="Department" value={bill.department} />
        {bill.branch ? <Row label="Branch" value={bill.branch} /> : null}
        <Row label="Status" value={STATUS[bill.status] ?? bill.status} danger={bill.status === 'VOID'} />
        {!isDiscount ? <Row label="Bill made by" value={bill.createdBy} /> : null}
      </Section>

      <Section title="Amounts">
        <Row label="Gross" value={rs(bill.gross)} />
        <Row label="Discount" value={rs(bill.discount)} />
        <Row label="Net" value={rs(bill.net)} strong />
        <Row label="Paid" value={rs(bill.paid)} />
        {bill.refunded ? <Row label="Refunded" value={rs(bill.refunded)} /> : null}
        {bill.status !== 'VOID' ? <Row label="Still due" value={rs(bill.due)} strong /> : null}
      </Section>
    </>
  );
}

function RefundCard({ refund }: { refund: AlertRefund }) {
  return (
    <>
      <View style={[st.card, st.hero]}>
        <Text style={st.heroLabel}>REFUND</Text>
        <Text style={st.heroValue}>{rs(refund.amount)}</Text>
        <Text style={st.heroSub}>{formatWhen(refund.refundedAt)}</Text>
      </View>
      <Section title="Refund">
        <Row label="Refunded by" value={refund.refundedBy} strong />
        <Row label="Reason" value={refund.reason} />
        <Row label="Paid back by" value={METHOD[refund.method] ?? refund.method} />
        <Row label="Bill number" value={refund.invoiceNumber ?? 'Advance refund'} />
        <Row label="Patient UHID" value={refund.uhid} strong />
      </Section>
    </>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brandDark },
  body: { padding: 16, gap: 12, paddingBottom: 40 },
  card: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 2 },
  center: { alignItems: 'center', gap: 10, paddingVertical: 24 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  muted: { fontSize: 13, color: colors.muted },
  retry: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.dangerSoft },
  retryText: { color: colors.danger, fontWeight: '700', fontSize: 13 },
  hero: { gap: 4 },
  heroLabel: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.6, color: colors.muted },
  heroValue: { fontSize: 28, fontWeight: '800', color: colors.text },
  heroSub: { fontSize: 13, color: colors.muted },
  section: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5, color: colors.muted, textTransform: 'uppercase', marginBottom: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  label: { fontSize: 14, color: colors.muted, flexShrink: 1 },
  value: { fontSize: 14, color: colors.text, textAlign: 'right', flexShrink: 1 },
  strong: { fontWeight: '700' },
  faint: { color: colors.faint },
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 10 },
  linkText: { color: colors.brand, fontWeight: '700', fontSize: 14 },
});
