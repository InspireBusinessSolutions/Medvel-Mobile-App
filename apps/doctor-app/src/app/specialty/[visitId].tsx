import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { RecordSummary, Specialty, SpecialtyEntry, SpecialtyField } from '@/backend/types';
import { KeyboardForm } from '@/components/KeyboardForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TopBar } from '@/components/TopBar';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { Button, Card, EmptyState, LightChip, ListRow, LoadError, Notice, SectionTitle } from '@/components/ui';
import { TrendChart } from '@/components/ui/Chart';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { day, when } from '@/lib/clinical';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

const shown = (f: SpecialtyField, v: string | number) => `${f.type === 'date' ? day(`${v}T00:00:00`) : v}${f.unit ? ` ${f.unit}` : ''}`;
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** DA-PT-11: specialty records. The server describes each form; this screen draws any of them. */
export default function SpecialtyScreen() {
  const { visitId } = useLocalSearchParams<{ visitId: string }>();
  const { backend } = useSession();
  const record = useCachedLoad<RecordSummary>(`p:${visitId}:summary`, () => backend.getRecord(visitId));
  const load = useCachedLoad<Specialty[]>(`p:${visitId}:specialties`, () => backend.getSpecialties(visitId));
  const [key, setKey] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const leave = useLeaveGuard(writing);
  const all = load.data ?? [];
  const open = all.find((x) => x.key === key);
  const editable = !!record.data?.editable;
  const used = (x: Specialty) => x.records.length + x.theatre.length > 0;
  const first = all.filter((x) => x.suggested || used(x));
  const rest = all.filter((x) => !first.includes(x));
  const row = (x: Specialty, i: number) => <ListRow key={x.key} first={i === 0} icon="clip" title={x.name} body={x.records[0] ? `Last entry ${when(x.records[0].recordedAt)}` : x.theatre[0] ? 'From the operation theatre' : 'No entries'} onPress={() => setKey(x.key)} chevron />;

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <TopBar />
      <ScreenHeader title={open?.name ?? 'Specialty records'} subtitle={record.data?.name} onBack={leave} right={open && !writing ? <Text style={s.close} onPress={() => setKey(null)} accessibilityRole="button">All</Text> : undefined} />
      <View style={s.body}>
        <KeyboardForm contentContainerStyle={s.form}>
          {load.loading && !load.data ? <Skeleton variant="details" label="Loading specialty records" /> : null}
          {load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData={!!load.data} /> : null}
          {open ? (
            <Detail key={open.key} visitId={visitId} sp={open} editable={editable} onWriting={setWriting} />
          ) : (
            <>
              {first.length ? <Card style={{ paddingBottom: 6 }}><SectionTitle inCard>For this patient</SectionTitle>{first.map(row)}</Card> : null}
              {rest.length ? <Card style={{ paddingBottom: 6 }}><SectionTitle inCard>{first.length ? 'Other specialties' : 'Specialties'}</SectionTitle>{rest.map(row)}</Card> : null}
            </>
          )}
        </KeyboardForm>
      </View>
    </SafeAreaView>
  );
}

function Detail({ visitId, sp, editable, onWriting }: { visitId: string; sp: Specialty; editable: boolean; onWriting: (on: boolean) => void }) {
  const { backend, status } = useSession();
  const [form, setFormState] = useState<Record<string, string> | null>(null);
  const setForm = (next: Record<string, string> | null) => {
    setFormState(next);
    onWriting(!!next && Object.values(next).some((v) => v.trim()));
  };
  const [wrong, setWrong] = useState<{ id: string; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<void>, done: () => void) => {
    setBusy(true);
    try {
      await work();
      done();
      invalidate(`p:${visitId}:specialties`);
    } catch (e) {
      Alert.alert('Not saved', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };
  const live = sp.records.filter((r) => !r.voided);
  // Chemotherapy doses of different drugs must not share a line.
  const drugs = [...new Set(live.map((r) => String(r.data.drug ?? '').trim().toLowerCase()))];
  const charts = sp.fields.filter((f) => f.chart).flatMap((f) => drugs.map((drug) => {
    const points = live.filter((r) => String(r.data.drug ?? '').trim().toLowerCase() === drug && typeof r.data[f.key] === 'number').slice(0, 10).reverse();
    return { id: `${f.key}:${drug}`, label: [f.label, drug].filter(Boolean).join(' · '), unit: f.unit, points: points.map((r) => ({ v: r.data[f.key] as number, at: r.recordedAt })) };
  })).filter((c) => c.points.length > 1);
  const due = sp.schedule.filter((x) => x.state === 'DUE');
  const missing = form ? sp.fields.filter((f) => f.required && !form[f.key]?.trim()) : [];

  if (form) return (
    <>
      <SectionTitle>{sp.entryName}</SectionTitle>
      {sp.fields.map((f) => <FieldInput key={f.key} f={f} value={form[f.key] ?? ''} onChange={(v) => setForm({ ...form, [f.key]: v })} />)}
      <Button label="Save" icon="check" busy={busy} disabled={!!missing.length || sp.fields.some((f) => fieldProblem(f, form[f.key] ?? '')) || !Object.values(form).some((v) => v.trim()) || status === 'offline'} onPress={() => void run(() => backend.addSpecialtyEntry(visitId, sp.key, Object.fromEntries(Object.entries(form).filter(([, v]) => v.trim()))), () => setForm(null))} />
      {missing.length ? <Text style={s.small}>{`Needed: ${missing.map((m) => m.label).join(', ')}`}</Text> : null}
      <Button label="Cancel" kind="secondary" onPress={() => setForm(null)} />
    </>
  );

  return (
    <>
      {editable ? <Button label={`Add ${/^[A-Z][a-z]/.test(sp.entryName) ? sp.entryName[0].toLowerCase() + sp.entryName.slice(1) : sp.entryName}`} icon="plus" onPress={() => setForm({})} /> : <Notice tone="b">This visit is closed. The records are read-only.</Notice>}
      {sp.figures.length ? (
        <Card style={{ gap: 8 }}>
          {sp.figures.map((f) => (
            <View key={f.label} style={s.pair}>
              <Text style={s.small}>{f.label}</Text>
              <Text style={[s.figure, f.warn && { color: colors.danger }]}>{f.value}</Text>
            </View>
          ))}
        </Card>
      ) : null}
      {sp.schedule.length ? (
        <Card style={{ paddingBottom: 6 }}>
          <SectionTitle inCard right={due.length ? `${due.length} due` : 'Up to date'}>Vaccine schedule</SectionTitle>
          {sp.schedule.map((v) => (
            <View key={v.name} style={s.line}>
              <View style={{ flex: 1 }}>
                <Text style={s.text}>{v.name}</Text>
                <Text style={s.small}>{v.age}</Text>
              </View>
              <Text style={[s.small, v.state === 'DUE' && { color: colors.danger, fontWeight: '700' }, v.state === 'GIVEN' && { color: colors.brandText }]}>{v.state === 'GIVEN' ? `Given ${day(`${v.givenOn}T00:00:00`)}` : v.state === 'DUE' ? `Due since ${day(`${v.dueOn}T00:00:00`)}` : `Due ${day(`${v.dueOn}T00:00:00`)}`}</Text>
            </View>
          ))}
        </Card>
      ) : null}
      {charts.map((c) => (
        <Card key={c.id}>
          <SectionTitle inCard right={c.unit}>{c.label}</SectionTitle>
          <TrendChart values={c.points.map((p) => p.v)} labels={c.points.map((p) => day(p.at).replace(/ \d{4}$/, ''))} label={c.label} />
        </Card>
      ))}
      {sp.theatre.map((t) => (
        <Card key={t.id} style={{ gap: 6 }}>
          <SectionTitle inCard right={when(t.at)}>{t.title}</SectionTitle>
          <Text style={s.small}>From the operation theatre</Text>
          {t.lines.map((l, i) => <View key={i}><Text style={s.small}>{l.label}</Text><Text style={s.text}>{l.value}</Text></View>)}
        </Card>
      ))}
      <Card style={{ paddingBottom: 6 }}>
        <SectionTitle inCard>Entries</SectionTitle>
        {sp.records.length ? sp.records.map((r) => <Entry key={r.id} r={r} fields={sp.fields} onWrong={wrong ? undefined : () => setWrong({ id: r.id, reason: '' })}>
          {wrong?.id === r.id ? (
            <View style={{ gap: 8, marginTop: 6 }}>
              <TextArea label="Why is this entry wrong?" value={wrong.reason} onChange={(reason) => setWrong({ id: r.id, reason })} minHeight={48} maxLength={300} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button size="small" kind="danger" label="Mark as wrong" busy={busy} disabled={wrong.reason.trim().length < 3} onPress={() => void run(() => backend.voidSpecialtyEntry(visitId, r.id, wrong.reason.trim()), () => setWrong(null))} />
                <Button size="small" kind="secondary" label="Cancel" onPress={() => setWrong(null)} />
              </View>
            </View>
          ) : null}
        </Entry>) : <EmptyState icon="clip" title="No entries yet" />}
      </Card>
    </>
  );
}

function Entry({ r, fields, onWrong, children }: { r: SpecialtyEntry; fields: SpecialtyField[]; onWrong?: () => void; children?: React.ReactNode }) {
  const parts = fields.filter((f) => r.data[f.key] !== undefined);
  return (
    <View style={s.entry}>
      <View style={s.pair}>
        <Text style={s.small}>{`${when(r.recordedAt)} · ${r.by}${r.thisVisit ? '' : ' · earlier visit'}`}</Text>
        {!r.voided && onWrong ? <Text style={s.link} onPress={onWrong} accessibilityRole="button">Wrong entry</Text> : null}
      </View>
      {r.voided ? <Text style={[s.small, { color: colors.danger }]}>{`Marked as wrong by ${r.voided.by}: ${r.voided.reason}`}</Text> : null}
      {parts.map((f) => <Text key={f.key} style={[s.text, r.voided && s.struck]}>{`${f.label}: ${shown(f, r.data[f.key])}`}</Text>)}
      {children}
    </View>
  );
}

/** The same limits as the server, so a slip is caught before sending. */
function fieldProblem(f: SpecialtyField, value: string): string | null {
  if (!value.trim()) return null;
  if (f.type === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(value.trim()) ? null : 'Write the date as YYYY-MM-DD';
  if (f.type !== 'number') return null;
  const n = Number(value);
  if (Number.isNaN(n)) return 'Enter a number';
  if (f.min != null && n < f.min) return `Check the value: it cannot be below ${f.min}`;
  if (f.max != null && n > f.max) return `Check the value: it cannot be above ${f.max}`;
  return null;
}

function FieldInput({ f, value, onChange }: { f: SpecialtyField; value: string; onChange: (v: string) => void }) {
  const label = `${f.label}${f.unit ? ` (${f.unit})` : ''}${f.required ? ' *' : ''}`;
  if (f.type === 'select') return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <View style={s.chips}>{f.options?.map((o) => <LightChip key={o} label={o} on={value === o} onPress={() => onChange(value === o ? '' : o)} />)}</View>
    </View>
  );
  const problem = fieldProblem(f, value);
  return (
    <View style={{ gap: 6 }}>
      <TextArea label={label} value={value} onChange={onChange} placeholder={f.type === 'date' ? 'YYYY-MM-DD' : undefined} minHeight={f.type === 'long' ? 84 : 48} maxLength={f.type === 'long' ? 4000 : f.type === 'text' ? 300 : 12} keyboardType={f.type === 'number' ? 'numbers-and-punctuation' : undefined} />
      {f.type === 'date' ? <View style={s.chips}><LightChip label="Today" on={value === isoDay(new Date())} onPress={() => onChange(isoDay(new Date()))} /></View> : null}
      {problem ? <Text style={[s.small, { color: colors.danger }]}>{problem}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brandDark },
  body: { flex: 1, backgroundColor: colors.bg, marginTop: -22, zIndex: 1 },
  form: { paddingHorizontal: 16, paddingTop: 36, gap: 14, paddingBottom: 48 },
  close: { color: '#fff', fontSize: 15, fontWeight: '600', padding: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  label: { fontSize: 13, fontWeight: '700', color: colors.label },
  pair: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  figure: { fontSize: 15, fontWeight: '700', color: colors.text, flexShrink: 1, textAlign: 'right' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.divider },
  entry: { paddingVertical: 10, gap: 3, borderTopWidth: 1, borderTopColor: colors.divider },
  text: { fontSize: 13.5, lineHeight: 20, color: colors.text },
  small: { fontSize: 12.5, color: colors.muted },
  struck: { textDecorationLine: 'line-through', color: colors.faint },
  link: { fontSize: 12.5, fontWeight: '600', color: colors.brandText },
});
