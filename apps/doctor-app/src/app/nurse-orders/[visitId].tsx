import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { NurseOrderCatalogItem, OrdersInput, OrderSection, RecordSummary, WardOrder } from '@/backend/types';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TopBar } from '@/components/TopBar';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { AllergyPill, Button, Card, EmptyState, LightChip, LoadError, Notice, SectionTitle } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { timesOf, when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

const SECTION: Record<OrderSection, string> = { investigations: 'Investigations', medicines: 'Medicines', monitoring: 'Monitoring' };
const STATUS: Record<WardOrder['status'], { label: string; color: string }> = {
  NEW: { label: 'Not yet seen by the nurses', color: colors.warn },
  ACKNOWLEDGED: { label: 'Seen', color: colors.info },
  DONE: { label: 'Done', color: colors.brandText },
};
const SHOWN = 30;

/** DA-PT-06, DA-OPD-02: tests and monitoring, and what became of earlier orders. Medicines have their own screen. */
export default function NurseOrdersScreen() {
  const { visitId } = useLocalSearchParams<{ visitId: string }>();
  const { backend, status } = useSession();
  const record = useCachedLoad<RecordSummary>(`p:${visitId}:summary`, () => backend.getRecord(visitId));
  const catalog = useCachedLoad<NurseOrderCatalogItem[]>('nurse-order-catalog', () => backend.getNurseOrderCatalog());
  const sent = useCachedLoad<WardOrder[]>(`p:${visitId}:orders`, () => backend.listOrders(visitId), { everyMs: 20_000 });
  const [find, setFind] = useState('');
  const [picked, setPicked] = useState<Record<string, { stat: boolean }>>({});
  const [remarks, setRemarks] = useState('');
  const [monitoring, setMonitoring] = useState('');
  const [saving, setSaving] = useState(false);

  const items = catalog.data ?? [];
  const chosen = items.filter((i) => picked[i.id]);
  const q = find.trim().toLowerCase();
  const matches = items.filter((i) => !picked[i.id] && (!q || `${i.name} ${i.code} ${i.departmentName ?? ''}`.toLowerCase().includes(q)));

  const inPatient = record.data?.type === 'IPD';
  const count = chosen.length + (monitoring.trim() ? 1 : 0);

  const leave = useLeaveGuard(!!count);
  const send = async () => {
    const orders: OrdersInput = {
      ...(chosen.length ? { investigations: { remarks: remarks.trim() || undefined, items: chosen.map((i) => ({ id: i.id, isStat: picked[i.id].stat, isSampleNeeded: i.isSampleNeeded })) } } : {}),
      ...(monitoring.trim() ? { monitoring: monitoring.trim() } : {}),
    };
    setSaving(true);
    try {
      const results = await backend.placeOrders(visitId, orders);
      // What was saved leaves the form, so sending again cannot order it twice.
      const ok = new Set(results.filter((r) => r.ok).map((r) => r.section));
      if (ok.has('investigations')) { setPicked({}); setRemarks(''); setFind(''); }
      if (ok.has('monitoring')) setMonitoring('');
      const failed = results.filter((r) => !r.ok);
      if (ok.size) invalidate(`p:${visitId}:`);
      if (failed.length) Alert.alert(ok.size ? 'Some orders were not sent' : 'Orders not sent', failed.map((f) => `${SECTION[f.section]}: ${f.error ?? 'Try again.'}`).join('\n'));
      else Alert.alert('Orders sent', 'They are with the nurses and the department now.');
    } catch (e) {
      // The answer was lost, not necessarily the order: look at the list before sending again.
      void sent.reload();
      Alert.alert('Orders may not have been sent', `${e instanceof Error ? e.message : 'No answer from the hospital system.'} Check the list of sent orders below before sending again.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <TopBar />
      <ScreenHeader title={inPatient ? 'Orders to nurses' : 'Tests and orders'} onBack={leave} subtitle={record.data ? [record.data.name, record.data.bed].filter(Boolean).join(' · ') : undefined} />
      <View style={s.body}>
        <KeyboardForm contentContainerStyle={s.content}>
          {record.data?.allergies ? <View style={{ alignItems: 'flex-start' }}><AllergyPill>{record.data.allergies}</AllergyPill></View> : null}
          {status === 'offline' ? <Notice tone="a" icon="wifi" title="Connect to send orders">Orders are sent to the hospital system and cannot wait on the phone.</Notice> : null}
          {record.data && !record.data.editable ? <Notice tone="b">This visit is closed. Orders cannot be added.</Notice> : null}

          <Card style={{ gap: 10 }}>
            <SectionTitle inCard right={chosen.length ? `${chosen.length} chosen` : undefined}>Investigations</SectionTitle>
            {chosen.map((i) => (
              <View key={i.id} style={s.item}>
                <View style={{ flex: 1 }}><Text style={s.name}>{i.name}</Text></View>
                <LightChip label="STAT" on={picked[i.id].stat} onPress={() => setPicked({ ...picked, [i.id]: { stat: !picked[i.id].stat } })} />
                <Text style={s.link} accessibilityRole="button" accessibilityLabel={`Remove ${i.name}`} onPress={() => setPicked(Object.fromEntries(Object.entries(picked).filter(([k]) => k !== i.id)))}>Remove</Text>
              </View>
            ))}
            {catalog.error && !catalog.data ? <LoadError error={catalog.error} onRetry={() => void catalog.reload()} hasData={false} /> : null}
            {catalog.loading && !catalog.data ? <Skeleton variant="details" label="Loading tests" /> : null}
            {catalog.data && !items.length ? <EmptyState icon="flask" title="No tests to order" message="Ask your hospital administrator to set up the service catalogue." /> : null}
            {items.length ? (
              <>
                <TextArea label="Find a test" value={find} onChange={setFind} placeholder="Name or code" minHeight={48} maxLength={80} />
                {(q ? matches.slice(0, SHOWN) : matches.length <= 8 ? matches : []).map((i) => (
                  <Pressable key={i.id} onPress={() => setPicked({ ...picked, [i.id]: { stat: false } })} accessibilityRole="button" accessibilityLabel={`Add ${i.name}`} style={s.item}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.name}>{i.name}</Text>
                      <Text style={s.meta}>{[i.code, i.departmentName, i.specimenType].filter(Boolean).join(' · ')}</Text>
                    </View>
                    <Text style={s.link}>Add</Text>
                  </Pressable>
                ))}
                {q && !matches.length ? <Text style={s.meta}>No test matches.</Text> : null}
                {q && matches.length > SHOWN ? <Text style={s.meta}>{`${matches.length - SHOWN} more. Type more of the name.`}</Text> : null}
              </>
            ) : null}
            {chosen.length ? <TextArea label="Instructions" value={remarks} onChange={setRemarks} placeholder="Collection or clinical instructions" minHeight={60} maxLength={2000} /> : null}
          </Card>

          <Button kind="secondary" label="Prescribe medicines" icon="pill" onPress={() => router.push({ pathname: '/prescribe/[visitId]', params: { visitId } })} />

          {inPatient ? <Card>
            <TextArea label="Monitoring" value={monitoring} onChange={setMonitoring} placeholder="For example: vitals every 4 hours; call me if SpO₂ falls below 92%" minHeight={72} maxLength={2000} />
          </Card> : null}
          <Button label={count > 1 ? `Send ${count} orders` : 'Send order'} icon="check" onPress={() => void send()} busy={saving} disabled={!count || status === 'offline' || !record.data?.editable} />

          <Card style={{ paddingBottom: 6 }}>
            <SectionTitle inCard>Sent orders</SectionTitle>
            {sent.error && !sent.data ? <LoadError error={sent.error} onRetry={() => void sent.reload()} hasData={false} /> : null}
            {sent.data?.length === 0 ? <EmptyState icon="clip" title="No orders yet" /> : null}
            {sent.data?.map((o) => (
              <View key={`${o.kind}:${o.id}`} style={s.sent}>
                <Text style={s.name}>{`${o.stat && !o.lines.some((l) => l.includes('STAT')) ? 'STAT · ' : ''}${o.lines.map(timesOf).join(', ')}`}</Text>
                {o.remarks ? <Text style={s.meta}>{o.remarks}</Text> : null}
                <Text style={s.meta}>{[o.doctorName, when(o.orderedAt)].filter(Boolean).join(' · ')}</Text>
                <Text style={[s.meta, { color: STATUS[o.status].color, fontWeight: '700' }]}>{o.status === 'DONE' ? `Done · ${o.doneBy ?? 'nurse'}, ${when(o.doneAt!)}` : o.status === 'ACKNOWLEDGED' ? `Seen · ${o.acknowledgedBy ?? 'nurse'}, ${when(o.acknowledgedAt!)}` : STATUS.NEW.label}</Text>
              </View>
            ))}
          </Card>
        </KeyboardForm>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brandDark },
  body: { flex: 1, backgroundColor: colors.bg, marginTop: -22, zIndex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 36, paddingBottom: 48, gap: 14 },
  item: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: colors.divider, paddingVertical: 6 },
  sent: { paddingVertical: 10, gap: 2, borderTopWidth: 1, borderTopColor: colors.divider },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  label: { fontSize: 13, fontWeight: '700', color: colors.label },
  name: { color: colors.text, fontSize: 14, fontWeight: '700' },
  meta: { color: colors.muted, fontSize: 12.5 },
  link: { fontSize: 13.5, fontWeight: '600', color: colors.brandText, padding: 6 },
});
