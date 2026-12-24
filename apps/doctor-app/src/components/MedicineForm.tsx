import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { DrugFlags, MedicineCheck, MedicineHit, RxInput, SafetyAlert } from '@/backend/types';
import { DAY_TIMES, flagTags, ONCE, ROUTES, worst } from '@/lib/prescribing';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

import { Button, Card, LightChip, Notice, Pill, SectionTitle } from './ui';
import { Text } from './ui/Text';
import { TextArea } from './ui/TextArea';

/** DA-RX-07: colours for narcotic, high-risk and look-alike medicines. */
export function FlagPills({ flags }: { flags: DrugFlags }) {
  const tags = flagTags(flags);
  if (!tags.length) return null;
  return <View style={s.wrap}>{tags.map((t) => <View key={t.text} style={[s.flag, { backgroundColor: FLAG[t.tone] }]}><Text style={s.flagText}>{t.text}</Text></View>)}</View>;
}
const FLAG = { r: colors.danger, a: '#b45309', v: '#6d28d9' };

export function AlertList({ alerts }: { alerts: SafetyAlert[] }) {
  return (
    <>
      {alerts.map((a, i) => (
        <Notice key={i} tone={a.level === 'BLOCK' ? 'r' : a.level === 'REASON' ? 'a' : 'b'} title={`${a.level === 'BLOCK' ? 'Not allowed: ' : ''}${a.title}`}>
          {`${a.text}${a.instead ? ` Consider: ${a.instead}.` : ''}`}
        </Notice>
      ))}
    </>
  );
}

const STOCK = { IN: ['In stock', 'good'], LOW: ['Low stock', 'warn'], OUT: ['Out of stock', 'critical'] } as const;
const EMPTY = { generic: '', brand: '', dosage: '', frequency: '', days: '5', route: '', instructions: [] as string[], other: '', storeItemId: undefined as string | undefined, typed: false };

const said = (m: RxInput) => (m.instructions ?? '').split(';').map((x) => x.trim()).filter(Boolean);

/** One medicine: find it, see the stock, enter the dose; the safety checks run while typing. */
export function MedicineForm({ visitId, inPatient, choices, others, onAdd, onDirty, start }: { visitId: string; inPatient: boolean; choices: string[]; others: RxInput[]; onAdd: (m: RxInput) => void; onDirty: (dirty: boolean) => void; start?: RxInput | null }) {
  const { backend, status } = useSession();
  const [m, setM] = useState(() => (start ? { ...EMPTY, generic: start.genericName, brand: start.brandName ?? '', dosage: start.dosage, frequency: /^\d(-\d){3}$/.test(start.frequency) || (!inPatient && start.frequency in ONCE) ? start.frequency : '', days: start.durationDays ? String(start.durationDays) : '', route: start.route ?? '', instructions: said(start).filter((x) => choices.includes(x)), other: said(start).filter((x) => !choices.includes(x)).join('; '), storeItemId: start.storeItemId } : EMPTY));
  const [found, setFound] = useState<{ q: string; hits: MedicineHit[]; error?: string } | null>(null);
  const [check, setCheck] = useState<{ key: string; result: MedicineCheck['medicines'][number] | null } | null>(null);
  const set = (patch: Partial<typeof EMPTY>) => {
    setM((old) => ({ ...old, ...patch }));
    onDirty(true);
  };

  const q = m.typed ? m.generic.trim() : '';
  useEffect(() => {
    if (q.length < 2 || status === 'offline') return;
    let live = true;
    const t = setTimeout(() => {
      backend.searchMedicines(q).then((r) => live && setFound({ q, hits: r.results }), (e: unknown) => live && setFound({ q, hits: [], error: e instanceof Error ? e.message : 'The list could not be loaded.' }));
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [q, backend, status]);

  const days = Number(m.days);
  const input: RxInput = { genericName: m.generic.trim(), brandName: m.brand.trim() || undefined, dosage: m.dosage.trim(), frequency: m.frequency, durationDays: Number.isInteger(days) && days > 0 && days <= 365 ? days : 1, route: m.route || undefined, instructions: [...m.instructions, m.other.trim()].filter(Boolean).join('; ') || undefined, storeItemId: m.storeItemId };
  const key = input.genericName.length > 2 ? JSON.stringify([input, others]) : '';
  useEffect(() => {
    if (!key || status === 'offline') return;
    let live = true;
    const t = setTimeout(() => {
      const [mine, rest] = JSON.parse(key) as [RxInput, RxInput[]];
      // The medicines chosen before it count too: two new ones can clash.
      backend.checkMedicines(visitId, [mine, ...rest]).then((r) => live && setCheck({ key, result: r.medicines[0] }), () => live && setCheck({ key, result: null }));
    }, 450);
    return () => { live = false; clearTimeout(t); };
  }, [key, backend, visitId, status]);

  const checked = check?.key === key ? check.result : undefined;
  const alerts = checked?.alerts ?? [];
  const times = /^\d(-\d){3}$/.test(m.frequency) ? m.frequency.split('-').map(Number) : [0, 0, 0, 0];
  const setTime = (i: number) => {
    const next = times.map((n, k) => (k === i ? (n ? 0 : 1) : n));
    set({ frequency: next.some(Boolean) ? next.join('-') : '' });
  };
  const daysOk = m.frequency === 'STAT' || (Number.isInteger(days) && days >= 1 && days <= 365);
  const ready = !!input.genericName && !!input.dosage && !!m.frequency && daysOk && worst(alerts) !== 'BLOCK';
  const pick = (h: MedicineHit, instead?: MedicineHit['instead']) => {
    set({ generic: h.generic, brand: instead?.name ?? h.brand ?? '', dosage: m.dosage || (h.strength ?? ''), route: h.route ? (ROUTES.find((r) => r.toLowerCase() === h.route!.toLowerCase()) ?? h.route) : m.route, storeItemId: instead?.storeItemId ?? h.storeItemId ?? undefined, typed: false });
    setFound(null);
  };

  return (
    <Card style={{ gap: 10 }}>
      <SectionTitle inCard>Add a medicine</SectionTitle>
      <TextArea label="Generic name" value={m.generic} onChange={(generic) => set({ generic: generic.replace(/\n/g, ''), typed: true, storeItemId: undefined })} placeholder="Generic or brand name" minHeight={48} maxLength={200} />
      {q.length >= 2 && found?.q === q ? (
        <View>
          {found.error ? <Text style={s.meta}>{found.error}</Text> : null}
          {!found.error && !found.hits.length ? <Text style={s.meta}>Not in the list. You can still prescribe it, but it cannot be checked.</Text> : null}
          {found.hits.slice(0, 8).map((h) => (
            <View key={h.key} style={s.hit}>
              <Pressable onPress={() => pick(h)} accessibilityRole="button" accessibilityLabel={`Choose ${h.brand ?? h.generic}`} style={{ gap: 3 }}>
                <View style={s.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.name}>{h.flags.tallMan ?? h.generic}</Text>
                    {h.brand ? <Text style={s.meta}>{h.brand}</Text> : null}
                  </View>
                  {h.stock ? <Pill tone={STOCK[h.stock.state][1]}>{STOCK[h.stock.state][0]}</Pill> : <Text style={s.meta}>Not kept here</Text>}
                </View>
                <FlagPills flags={h.flags} />
              </Pressable>
              {h.instead ? <Text style={s.link} accessibilityRole="button" onPress={() => pick(h, h.instead)}>{`In stock instead: ${h.instead.name}`}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
      <TextArea label="Brand (optional)" value={m.brand} onChange={(brand) => set({ brand })} minHeight={48} maxLength={200} />
      <TextArea label="Dose" value={m.dosage} onChange={(dosage) => set({ dosage })} placeholder="For example: 500 mg" minHeight={48} maxLength={100} />
      <Text style={s.label}>When</Text>
      <View style={s.wrap}>
        {DAY_TIMES.map((t, i) => <LightChip key={t} label={t} on={!!times[i]} onPress={() => setTime(i)} />)}
        {inPatient ? null : Object.entries(ONCE).map(([k, label]) => <LightChip key={k} label={label} on={m.frequency === k} onPress={() => set({ frequency: m.frequency === k ? '' : k })} />)}
      </View>
      {m.frequency === 'STAT' ? null : <TextArea label="Number of days" value={m.days} onChange={(d) => set({ days: d.replace(/\D/g, '') })} minHeight={48} maxLength={3} keyboardType="number-pad" />}
      <Text style={s.label}>Route</Text>
      <View style={s.wrap}>{[...ROUTES, ...(m.route && !ROUTES.includes(m.route) ? [m.route] : [])].map((r) => <LightChip key={r} label={r} on={m.route === r} onPress={() => set({ route: m.route === r ? '' : r })} />)}</View>
      <Text style={s.label}>Instructions, printed in the patient’s language</Text>
      <View style={s.wrap}>{choices.map((c) => <LightChip key={c} label={c} on={m.instructions.includes(c)} onPress={() => set({ instructions: m.instructions.includes(c) ? m.instructions.filter((x) => x !== c) : [...m.instructions, c] })} />)}</View>
      <TextArea label="Other instructions (printed as written)" value={m.other} onChange={(other) => set({ other })} minHeight={48} maxLength={300} />
      {checked ? <FlagPills flags={checked.flags} /> : null}
      <AlertList alerts={alerts} />
      {key && check?.key === key && check.result === null ? <Text style={s.meta}>The safety check could not run now. It runs again when you save.</Text> : null}
      <Button size="small" label="Add to the prescription" icon="plus" disabled={!ready} onPress={() => { onAdd({ ...input, durationDays: m.frequency === 'STAT' ? 1 : days }); setM(EMPTY); setFound(null); onDirty(false); }} />
    </Card>
  );
}

const s = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hit: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.divider, gap: 3 },
  name: { fontSize: 14, fontWeight: '700', color: colors.text },
  meta: { fontSize: 12.5, color: colors.muted },
  label: { fontSize: 13, fontWeight: '700', color: colors.label },
  link: { fontSize: 13.5, fontWeight: '600', color: colors.brandText, paddingVertical: 6 },
  flag: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  flagText: { fontSize: 11.5, fontWeight: '700', color: '#fff' },
});
