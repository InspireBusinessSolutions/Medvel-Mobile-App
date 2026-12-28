import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import type { DraftMedicine, Favourites, Prescription, PrescriptionPhoto, RecordSummary, RxInput, RxItem, SafetyAlert } from '@/backend/types';
import { KeyboardForm } from '@/components/KeyboardForm';
import { AlertList, FlagPills, MedicineForm } from '@/components/MedicineForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { AllergyPill, Button, Card, EmptyState, Hint, LightChip, LoadError, Notice, page, SectionTitle } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { useAction } from '@/components/useAction';
import { useLeaveGuard } from '@/components/useLeaveGuard';
import { Sheet, SmallButton } from '@/components/work';
import { pickPhoto } from '@/data/chatAttachments';
import { printPage, sharePage } from '@/data/printPage';
import { clearRxDraft, peekRxDraft } from '@/data/rxDraft';
import { deleteTemporary, sendFile } from '@/data/upload';
import { useAi } from '@/data/useAi';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { day, when } from '@/lib/clinical';
import { asInput, frequencyText, knownFrequency, lineText, worst } from '@/lib/prescribing';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

/** 4.16: write, repeat, sign, print and send a prescription, for out-patients and in-patients. */
export default function PrescribeScreen() {
  const { visitId } = useLocalSearchParams<{ visitId: string }>();
  const { backend, status } = useSession();
  const record = useCachedLoad<RecordSummary>(`p:${visitId}:summary`, () => backend.getRecord(visitId));
  const load = useCachedLoad<Prescription>(`p:${visitId}:prescription`, () => backend.getPrescription(visitId));
  const [dirty, setDirty] = useState(false);
  const leave = useLeaveGuard(dirty);
  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <ScreenHeader title="Prescription" subtitle={record.data ? [record.data.name, record.data.bed].filter(Boolean).join(' · ') : undefined} onBack={leave} />
      <View style={page.body}>
        <KeyboardForm contentContainerStyle={s.content}>
          {status === 'offline' ? <Notice tone="a" icon="wifi" title="Connect to prescribe">The safety checks need the hospital system.</Notice> : null}
          {load.data ? <Body visitId={visitId} rx={load.data} onDirty={setDirty} reload={load.reload} /> : load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData={false} /> : <Skeleton variant="details" label="Loading the prescription" />}
        </KeyboardForm>
      </View>
    </SafeAreaView>
  );
}

function Body({ visitId, rx, onDirty, reload }: { visitId: string; rx: Prescription; onDirty: (v: boolean) => void; reload: () => Promise<unknown> }) {
  const { backend } = useSession();
  const act = useAction();
  const favourites = useCachedLoad<Favourites>('favourites', () => backend.getFavourites());
  const [draft, setDraft] = useState<RxInput[]>([]);
  const [alerts, setAlerts] = useState<SafetyAlert[][] | null>(null);
  const [reason, setReason] = useState('');
  const [form, setForm] = useState<{ n: number; start: RxInput | null }>({ n: 0, start: null });
  const [stopping, setStopping] = useState<RxItem | null>(null);
  const [saveAs, setSaveAs] = useState<string | null>(null);
  const ai = useAi();
  // DA-AI-05, 07: lines read by AI. Each one opens in the form and is checked there; none goes in by itself.
  const [read, setRead] = useState<{ from: string; lines: DraftMedicine[]; note: string | null } | null>(() => { const w = peekRxDraft(visitId); return w ? { from: w.from, lines: w.medicines, note: null } : null; });
  const [checking, setChecking] = useState<DraftMedicine | null>(null);
  const dropLine = (line: DraftMedicine) => { const lines = (read?.lines ?? []).filter((l) => l !== line); if (!lines.length) clearRxDraft(visitId); setRead(read && lines.length ? { ...read, lines } : null); };
  const photo = (from: 'camera' | 'photos') => void act.run('photo', async () => {
    const file = await pickPhoto(from);
    if (!file) return;
    try {
      const r = await sendFile<PrescriptionPhoto>(`/doctor/patients/${encodeURIComponent(visitId)}/ai/prescription-photo`, 'photo', file, {}, 160_000);
      setRead({ from: 'the photo', lines: r.medicines, note: [r.unreadable.length ? `Could not be read: ${r.unreadable.join('; ')}.` : null, r.advice ? `Also written: ${r.advice}` : null, r.medicines.length ? null : 'No medicine was found.'].filter(Boolean).join(' ') || null });
    } finally {
      deleteTemporary(file.uri);
    }
  });
  const inPatient = rx.type === 'IPD';
  const running = rx.items.filter((i) => !i.stoppedAt);
  const stopped = rx.items.filter((i) => i.stoppedAt);

  const change = (next: RxInput[]) => {
    setDraft(next);
    setAlerts(null);
    onDirty(next.length > 0);
  };
  /** Medicines whose times are known go straight in; the rest open in the form to be completed. */
  const take = (list: RxInput[]) => {
    const ok = list.filter((m) => knownFrequency(m.frequency, inPatient) && !draft.some((d) => d.genericName === m.genericName));
    const open = list.find((m) => !knownFrequency(m.frequency, inPatient));
    if (ok.length) change([...draft, ...ok]);
    if (open) setForm({ n: form.n + 1, start: open });
  };
  const done = async () => {
    invalidate(`p:${visitId}:`);
    await reload();
  };
  const save = () =>
    void act.run('save', async () => {
      try {
        await backend.addMedicines(visitId, draft, reason.trim() || undefined);
      } catch (e) {
        if (e instanceof ApiError && e.code === 'DRUG_SAFETY' && Array.isArray(e.details?.alerts)) setAlerts(e.details.alerts as SafetyAlert[][]);
        throw e;
      }
      change([]);
      setReason('');
      await done();
    });
  const needsReason = worst((alerts ?? []).flat()) === 'REASON';
  const blocked = worst((alerts ?? []).flat()) === 'BLOCK';
  const sets = favourites.data?.sets ?? [];
  const fillFromSet = (set: Favourites['sets'][number]) => {
    take(set.medicines);
    if (set.tests.length) void act.run('tests', async () => {
      const [r] = await backend.placeOrders(visitId, { investigations: { items: set.tests.map((t) => ({ id: t.id, isStat: false, isSampleNeeded: true })) } });
      if (!r.ok) throw new Error(r.error ?? 'The tests of the set were not ordered.');
      await done();
    });
  };

  return (
    <>
      {rx.allergies ? <View style={{ alignItems: 'flex-start' }}><AllergyPill>{rx.allergies}</AllergyPill></View> : null}
      {!rx.editable ? <Notice tone="b">This visit is closed. The prescription is read-only.</Notice> : null}
      {act.error ? <Notice tone="r" title="Not done">{act.error}</Notice> : null}

      <Card style={{ gap: 4 }}>
        <SectionTitle inCard right={rx.signedAt ? `Signed ${when(rx.signedAt)}` : running.length ? 'Not signed' : undefined}>Prescribed now</SectionTitle>
        {!running.length ? <EmptyState icon="pill" title="Nothing prescribed yet" /> : null}
        {running.map((i) => (
          <View key={i.id} style={s.item}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.name}>{`${i.genericName} ${i.dosage}`}</Text>
              {i.brandName ? <Text style={s.meta}>{i.brandName}</Text> : null}
              <Text style={s.meta}>{lineText(i)}</Text>
              {i.antibioticReview && !i.antibioticReview.reviewedAt ? <Text style={[s.meta, { color: colors.warn }]}>{`Antibiotic review due ${when(i.antibioticReview.dueAt)}`}</Text> : null}
              <FlagPills flags={i.flags} />
            </View>
            {rx.editable ? <SmallButton label="Stop" accessibilityLabel={`Stop ${i.genericName}`} onPress={() => setStopping(i)} /> : null}
          </View>
        ))}
        {stopped.map((i) => <Text key={i.id} style={s.meta}>{`Stopped: ${i.genericName} ${i.dosage}, ${when(i.stoppedAt!)}${i.stopReason ? ` (${i.stopReason})` : ''}`}</Text>)}
      </Card>

      {rx.editable ? (
        <>
          {rx.last?.items.length || favourites.data?.medicines.length || sets.length ? (
            <Card style={{ gap: 10 }}>
              <SectionTitle inCard>Quick start</SectionTitle>
              {rx.last?.items.length ? <Button size="small" kind="secondary" icon="rep" label={`Repeat the last prescription (${day(rx.last.at)}, ${rx.last.items.length})`} onPress={() => take(rx.last!.items.map(asInput))} /> : null}
              {favourites.data?.medicines.length ? <View style={s.wrap}>{favourites.data.medicines.map((f) => <LightChip key={f.id} label={`${f.genericName} ${f.dosage}`} on={draft.some((d) => d.genericName === f.genericName)} onPress={() => take([asInput(f)])} />)}</View> : null}
              {sets.map((x) => (
                <View key={x.id} style={s.row}>
                  <Text style={[s.name, { flex: 1 }]}>{`${x.name} (${[x.medicines.length ? `${x.medicines.length} medicines` : null, x.tests.length ? `${x.tests.length} tests` : null].filter(Boolean).join(', ')})`}</Text>
                  <SmallButton label={x.tests.length ? 'Use, and order tests' : 'Use'} accessibilityLabel={`Use ${x.name}`} onPress={() => fillFromSet(x)} />
                </View>
              ))}
            </Card>
          ) : null}

          {ai.documentReading ? (
            <View style={s.wrap}>
              <SmallButton label={act.busy === 'photo' ? 'Reading the photo…' : 'Photo of a paper prescription'} onPress={() => photo('camera')} />
              <SmallButton label="Choose a photo" onPress={() => photo('photos')} />
            </View>
          ) : null}
          {read ? (
            <Card style={{ gap: 6 }}>
              <SectionTitle inCard right={<Text style={s.link} accessibilityRole="button" onPress={() => { clearRxDraft(visitId); setRead(null); }}>Discard</Text>}>{`Read from ${read.from}`}</SectionTitle>
              <Notice tone="a" icon="warn">Read by AI. Open each line, compare it with the original, and add it.</Notice>
              {read.note ? <Text style={s.meta}>{read.note}</Text> : null}
              {read.lines.map((l, i) => (
                <View key={i} style={s.item}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.name}>{`${l.genericName} ${l.dosage}`}</Text>
                    <Text style={s.meta}>{[`Read as “${l.readAs}”`, l.frequency ? frequencyText(l.frequency) : 'times not clear', l.durationDays ? `${l.durationDays} days` : 'days not clear'].join(' · ')}</Text>
                    {l.uncertain ? <Text style={[s.meta, { color: colors.warn }]}>{l.known ? 'Not certain' : 'Not in the medicine list. Check the name.'}</Text> : null}
                  </View>
                  <SmallButton label={checking === l ? 'Open below' : 'Check'} accessibilityLabel={`Check ${l.genericName}`} onPress={() => { setChecking(l); setForm({ n: form.n + 1, start: { genericName: l.genericName, brandName: l.brandName ?? undefined, dosage: l.dosage, frequency: l.frequency, durationDays: l.durationDays ?? 0, instructions: l.instructions || undefined, storeItemId: l.storeItemId ?? undefined } }); }} />
                </View>
              ))}
            </Card>
          ) : null}

          {draft.length ? (
            <Card style={{ gap: 8 }}>
              <SectionTitle inCard right="Not saved yet">New medicines</SectionTitle>
              {draft.map((m, i) => (
                <View key={i} style={{ gap: 6 }}>
                  <View style={s.item}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.name}>{`${m.genericName.toUpperCase()} ${m.dosage}`}</Text>
                      <Text style={s.meta}>{lineText(m)}</Text>
                    </View>
                    <Text style={s.link} accessibilityRole="button" accessibilityLabel={`Keep ${m.genericName} as a favourite`} onPress={() => void act.run('fav', async () => { await backend.addFavourite(m); invalidate('favourites'); await favourites.reload(); })}>{favourites.data?.medicines.some((f) => f.genericName === m.genericName.toUpperCase() && f.dosage === m.dosage) ? 'Favourite ✓' : 'Favourite'}</Text>
                    <Text style={s.link} accessibilityRole="button" accessibilityLabel={`Remove ${m.genericName}`} onPress={() => change(draft.filter((_, k) => k !== i))}>Remove</Text>
                  </View>
                  {alerts?.[i] ? <AlertList alerts={alerts[i].filter((a) => a.level !== 'WARN')} /> : null}
                </View>
              ))}
              {needsReason ? <TextArea label="Reason for ordering it anyway" value={reason} onChange={setReason} placeholder="Recorded with the prescription" minHeight={60} maxLength={500} /> : null}
              <Button label={needsReason ? 'Save with this reason' : `Save ${draft.length} medicine${draft.length === 1 ? '' : 's'}`} icon="check" busy={act.busy === 'save'} disabled={blocked || (needsReason && reason.trim().length < 5)} onPress={save} />
              <SmallButton label="Keep these as an order set" onPress={() => setSaveAs('')} />
            </Card>
          ) : null}

          <MedicineForm key={form.n} visitId={visitId} inPatient={inPatient} choices={rx.instructionChoices} others={draft} start={form.start} onDirty={(d) => onDirty(d || draft.length > 0)} onAdd={(m) => { change([...draft, m]); if (checking) { dropLine(checking); setChecking(null); } setForm({ n: form.n + 1, start: null }); }} />
          {!rx.knowledge.complete ? <Hint>{`Safety checks use a starter list of ${rx.knowledge.count} common medicines, not a licensed drug database. No alert does not mean a medicine is safe.`}</Hint> : null}
        </>
      ) : null}

      {running.length ? <Finish key={rx.signedAt ?? 'open'} visitId={visitId} rx={rx} pending={draft.length > 0} done={done} /> : null}

      {stopping ? <StopSheet item={stopping} onClose={() => setStopping(null)} onStop={async (why) => { const ok = await act.run('stop', async () => { await backend.stopMedicine(visitId, stopping.id, why); await done(); }); setStopping(null); return ok; }} /> : null}
      <Sheet visible={saveAs !== null} title="Order set" onClose={() => setSaveAs(null)}>
        <View style={{ gap: 12 }}>
          <TextArea label="Name" value={saveAs ?? ''} onChange={setSaveAs} placeholder="For example: Viral fever" minHeight={48} maxLength={80} />
          <Button label="Keep the set" disabled={!saveAs?.trim()} busy={act.busy === 'set'} onPress={() => void act.run('set', async () => { await backend.saveOrderSet(null, { name: saveAs!.trim(), medicines: draft, tests: [] }); invalidate('favourites'); await favourites.reload(); }).then((ok) => ok && setSaveAs(null))} />
          {sets.filter((x) => x.mine).map((x) => (
            <View key={x.id} style={s.row}><Text style={[s.name, { flex: 1 }]}>{x.name}</Text><Text style={s.link} accessibilityRole="button" accessibilityLabel={`Delete the set ${x.name}`} onPress={() => void act.run('set', async () => { await backend.removeOrderSet(x.id); invalidate('favourites'); await favourites.reload(); })}>Delete</Text></View>
          ))}
        </View>
      </Sheet>
    </>
  );
}

function StopSheet({ item, onClose, onStop }: { item: RxItem; onClose: () => void; onStop: (reason: string) => Promise<boolean> }) {
  const [why, setWhy] = useState('');
  return (
    <Sheet visible title={`Stop ${item.genericName}?`} onClose={onClose}>
      <View style={{ gap: 12 }}>
        <Text style={s.meta}>The nurses’ chart stops asking for it at once. The doses already given stay on record.</Text>
        <TextArea label="Reason" value={why} onChange={setWhy} placeholder="For example: rash after the second dose" minHeight={60} maxLength={500} />
        <Button kind="danger" label="Stop this medicine" disabled={!why.trim()} onPress={() => void onStop(why.trim())} />
      </View>
    </Sheet>
  );
}

/** Advice, the patient's language, signature, then print or send. */
function Finish({ visitId, rx, pending, done }: { visitId: string; rx: Prescription; pending: boolean; done: () => Promise<void> }) {
  const { backend } = useSession();
  const act = useAction();
  const [advice, setAdvice] = useState(rx.advice ?? '');
  const [language, setLanguage] = useState(rx.language);
  const [reg, setReg] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const open = (how: 'print' | 'share') => void act.run(how, async () => { const html = await backend.getPrescriptionPage(visitId, language); await (how === 'print' ? printPage(html) : sharePage(html, 'Prescription')); });
  const send = (channel: 'SMS' | 'WHATSAPP') => void act.run(channel, async () => { await backend.sendPrescription(visitId, channel); setSent(`Sent by ${channel === 'SMS' ? 'SMS' : 'WhatsApp'} to ${rx.phone}. The link works for 7 days.`); });
  return (
    <Card style={{ gap: 10 }}>
      <SectionTitle inCard>{rx.signedAt ? 'Print or send' : 'Sign'}</SectionTitle>
      <Text style={s.label}>Printed in English and</Text>
      <View style={s.wrap}>{rx.languages.map((l) => <LightChip key={l.key} label={l.key === 'en' ? 'English only' : l.name} on={language === l.key} onPress={() => setLanguage(l.key)} />)}</View>
      {rx.signedAt ? (
        <>
          {rx.advice ? <Text style={s.meta}>{`Advice: ${rx.advice}`}</Text> : null}
          <Text style={s.meta}>{`Signed by ${rx.signedBy}. Changing a medicine removes the signature.`}</Text>
          <Button size="small" label="Print" icon="doc" busy={act.busy === 'print'} onPress={() => open('print')} />
          <Button size="small" kind="secondary" label="Share as PDF" icon="send" busy={act.busy === 'share'} onPress={() => open('share')} />
          {rx.phone ? (
            <View style={s.wrap}>
              <SmallButton label="Send by SMS" onPress={() => send('SMS')} />
              <SmallButton label="Send by WhatsApp" onPress={() => send('WHATSAPP')} />
            </View>
          ) : <Text style={s.meta}>There is no phone number for this patient.</Text>}
          {sent ? <Notice tone="g">{sent}</Notice> : null}
        </>
      ) : rx.editable ? (
        <>
          <TextArea label="Advice (optional)" value={advice} onChange={setAdvice} placeholder="Rest, fluids, when to come back" minHeight={72} maxLength={2000} />
          {!rx.registrationNumber ? <TextArea label="Your medical council registration number" value={reg} onChange={setReg} placeholder="Asked once, printed on every prescription" minHeight={48} maxLength={60} /> : null}
          {pending ? <Text style={s.meta}>Save the new medicines first.</Text> : null}
          <Button label="Sign the prescription" icon="check" busy={act.busy === 'sign'} disabled={pending || (!rx.registrationNumber && reg.trim().length < 3)} onPress={() => void act.run('sign', async () => { await backend.signPrescription(visitId, { advice: advice.trim() || undefined, registrationNumber: reg.trim() || undefined, language }); await done(); })} />
        </>
      ) : <Text style={s.meta}>It was never signed.</Text>}
      {act.error ? <Notice tone="r">{act.error}</Notice> : null}
    </Card>
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 36, paddingBottom: 48, gap: 14 },
  item: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: colors.divider, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  name: { color: colors.text, fontSize: 14, fontWeight: '700' },
  meta: { color: colors.muted, fontSize: 12.5 },
  label: { fontSize: 13, fontWeight: '700', color: colors.label },
  link: { fontSize: 13.5, fontWeight: '600', color: colors.brandText, padding: 6 },
});
