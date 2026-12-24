import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { OpdPatient, OpdToday, QueueAction, RunningLateResult } from '@/backend/types';
import { Button, Hint, LightChip, Notice, RoundButton } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { useAction } from '@/components/useAction';
import { Empty, Kq, ListCard, PCard, QRow, Sec, Sheet, SheetLabel, WorkScreen, type ChipTone } from '@/components/work';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { ageSex } from '@/lib/clinical';
import { useNow } from '@/lib/useNow';
import { clockOf, dayName, mins } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { colors, font } from '@/theme';

const EVERY_30_S = 30 * 1000;
const LATE = [10, 15, 20, 30, 45, 60, 90];

const waited = (p: OpdPatient, now: number) => (p.arrivedAt ? Math.max(0, Math.round((now - Date.parse(p.arrivedAt)) / 60000)) : 0);

function right(p: OpdPatient, now: number): { text: string; color?: string; strong?: boolean } {
  if (p.status === 'seen') return { text: p.waitingMinutes == null ? 'Seen' : `Waited ${mins(p.waitingMinutes)}` };
  if (p.status === 'no_show') return { text: 'No-show', color: colors.danger };
  if (p.status === 'with_doctor') return { text: 'With you', color: colors.brand, strong: true };
  if (p.status === 'waiting') return p.queue?.state === 'called' ? { text: 'Called', color: colors.warnDeep, strong: true } : { text: p.arrivedAt ? `Waiting ${mins(waited(p, now))}` : 'Arrived' };
  return { text: clockOf(p.at), strong: true };
}

function chips(p: OpdPatient): { text: string; tone: ChipTone }[] {
  const out: { text: string; tone: ChipTone }[] = [{ text: p.visitKind === 'FOLLOW_UP' ? 'Follow-up' : 'New', tone: p.visitKind === 'FOLLOW_UP' ? 'v' : '' }];
  if (p.mode === 'TELE') out.push({ text: 'Teleconsult', tone: 'b' });
  if (p.status === 'booked') out.push({ text: 'Not arrived yet', tone: 'b' });
  if (p.status === 'no_show') out.push({ text: 'Did not come', tone: 'r' });
  if (p.queue && p.status !== 'seen') {
    if (p.queue.noAnswer) out.push({ text: 'Called, not here', tone: 'a' });
    out.push(p.queue.vitalsDone ? { text: 'Vitals done', tone: 'g' } : { text: 'No vitals yet', tone: 'a' });
    const r = p.queue.reports;
    if (r.total) out.push(r.ready === r.total ? { text: r.total === 1 ? 'Report ready' : `${r.total} reports ready`, tone: 'g' } : { text: `${r.ready} of ${r.total} reports ready`, tone: 'a' });
  }
  return out;
}

/** DA-OPD-01, 03: today's queue in token order, "call next", and "running late". */
export default function OpdScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<OpdToday>('opd', () => backend.getOpdToday(), { everyMs: EVERY_30_S });
  const c = load.data?.counts;
  const now = useNow();
  const { busy, error, run } = useAction();
  const [late, setLate] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const refresh = () => {
    invalidate('home');
    void load.reload();
  };
  const next = async () => {
    setNote(null);
    let called = true;
    await run('next', async () => { called = !!(await backend.callNextOpd()).called; });
    if (!called) setNote('Nobody else is waiting.');
    refresh();
  };
  const act = async (p: OpdPatient, action: QueueAction) => {
    setNote(null);
    await run(`${action}:${p.id}`, () => backend.opdAction(p.visitId!, action));
    refresh();
  };
  const open = (p: OpdPatient) => router.push({ pathname: '/patient/[visitId]', params: { visitId: p.visitId!, tab: 'summary' } });

  return (
    <>
      <WorkScreen tab title="OPD" subtitle={c && load.data ? `${dayName(load.data.businessDate)} · ${c.waiting} waiting · ${c.booked} booked · ${c.seen} seen` : 'Today’s clinic'} right={<RoundButton icon="cal" label="Calendar" onPress={() => router.navigate('/calendar')} />} load={load} label="OPD queue">
        {(d) => {
          const withMe = d.patients.filter((p) => p.status === 'with_doctor');
          const called = d.patients.find((p) => p.status === 'waiting' && p.queue?.state === 'called');
          const current = called ? [...withMe, called] : withMe;
          const byToken = (a: OpdPatient, b: OpdPatient) => (a.queue?.token ?? 999) - (b.queue?.token ?? 999);
          const waiting = d.patients.filter((p) => p.status === 'waiting' && p !== called).sort(byToken);
          const booked = d.patients.filter((p) => p.status === 'booked');
          const done = d.patients.filter((p) => p.status === 'seen' || p.status === 'no_show').sort(byToken);
          const row = (p: OpdPatient, i: number, list: OpdPatient[]) => {
            const r = right(p, now);
            return (
              <QRow
                key={p.id}
                tok={p.queue ? String(p.queue.token) : '–'}
                title={p.name}
                meta={ageSex(p.age, p.gender)}
                line={[p.kind === 'walk_in' ? 'Walk-in' : `Appointment ${clockOf(p.at)}`, p.complaint].filter(Boolean).join(' · ')}
                chips={chips(p)}
                right={r.text}
                rightColor={r.color}
                rightStrong={r.strong}
                dim={p.status === 'seen' || p.status === 'no_show'}
                last={i === list.length - 1}
                onPress={p.mode === 'TELE' && p.status !== 'seen' ? () => router.push('/teleconsults') : p.visitId ? () => open(p) : undefined}
              />
            );
          };
          return (
            <>
              {current.map((p) => {
                const isCalled = p === called;
                return (
                  <PCard key={p.id} style={s.now}>
                    <Text style={s.nowLabel}>{isCalled ? 'CALLED, NOT IN YET' : 'WITH YOU NOW'}</Text>
                    <Text style={s.nowName}>{`${p.queue!.token} · ${p.name}`}</Text>
                    <Text style={s.nowLine}>{[ageSex(p.age, p.gender), p.complaint].filter(Boolean).join(' · ')}</Text>
                    <View style={s.btns}>
                      {isCalled ? (
                        <>
                          <Button size="small" label="Patient is in" onPress={() => void act(p, 'IN')} busy={busy === `IN:${p.id}`} disabled={!!busy} />
                          <Button size="small" kind="secondary" label="Call again" onPress={() => void act(p, 'CALL')} busy={busy === `CALL:${p.id}`} disabled={!!busy} />
                          <Button size="small" kind="secondary" label="Not here" onPress={() => void act(p, 'NOT_HERE')} busy={busy === `NOT_HERE:${p.id}`} disabled={!!busy} />
                        </>
                      ) : (
                        <>
                          <Button size="small" label="Open record" onPress={() => open(p)} />
                          <Button size="small" kind="secondary" label="Consultation done" onPress={() => void act(p, 'FINISH')} busy={busy === `FINISH:${p.id}`} disabled={!!busy} />
                        </>
                      )}
                    </View>
                  </PCard>
                );
              })}
              {d.delay ? (
                <Notice tone="a" icon="clock" title={`Running about ${d.delay.minutes} minutes late`}>{d.delay.told ? `${d.delay.told} patient${d.delay.told === 1 ? '' : 's'} told at ${clockOf(d.delay.at)}. The front desk sees it too.` : `Shown at the front desk since ${clockOf(d.delay.at)}. No message was sent.`}</Notice>
              ) : null}
              {error ? <Notice tone="r">{error}</Notice> : null}
              {note ? <Notice tone="b">{note}</Notice> : null}
              <View style={s.btns}>
                <View style={{ flex: 1 }}>
                  <Button label={waiting.length ? `Call next (${waiting.length} waiting)` : 'Call next'} onPress={() => void next()} busy={busy === 'next'} disabled={!!busy || !!called || (!waiting.length && !withMe.length)} />
                </View>
                <Button kind="secondary" label="Running late" onPress={() => setLate(true)} />
              </View>
              {d.patients.some((p) => p.mode === 'TELE') ? <Button kind="secondary" label={`Teleconsults (${d.patients.filter((p) => p.mode === 'TELE').length} today)`} onPress={() => router.push('/teleconsults')} /> : null}
              <Sec>WAITING</Sec>
              <ListCard>{waiting.length ? waiting.map(row) : <Empty>Nobody is waiting.</Empty>}</ListCard>
              {booked.length ? (
                <>
                  <Sec>BOOKED, NOT ARRIVED</Sec>
                  <ListCard>{booked.map(row)}</ListCard>
                </>
              ) : null}
              {done.length ? (
                <>
                  <Sec>SEEN TODAY</Sec>
                  <ListCard>{done.map(row)}</ListCard>
                </>
              ) : null}
              <Kq
                items={[
                  { label: 'Seen today', value: String(d.counts.seen) },
                  { label: 'Still to come', value: String(d.counts.waiting + d.counts.booked) },
                  { label: 'New today', value: String(d.patients.filter((p) => p.visitKind === 'NEW').length) },
                  { label: 'Follow-ups today', value: String(d.patients.filter((p) => p.visitKind === 'FOLLOW_UP').length) },
                ]}
              />
              <Hint>Tokens follow the order of arrival. “Call next” takes the patient who has waited longest and marks the last one as seen; someone who was not here goes behind those already waiting. Reports are those ordered in the last 60 days.</Hint>
            </>
          );
        }}
      </WorkScreen>
      <LateSheet visible={late} onClose={() => setLate(false)} running={!!load.data?.delay} onDone={(m) => { setLate(false); setNote(m); refresh(); }} />
    </>
  );
}

function LateSheet({ visible, onClose, onDone, running }: { visible: boolean; onClose: () => void; onDone: (message: string) => void; running: boolean }) {
  const { backend } = useSession();
  const [minutes, setMinutes] = useState(20);
  const [channel, setChannel] = useState<'SMS' | 'WHATSAPP'>('SMS');
  const { busy, error, run } = useAction();
  const send = async () => {
    let r: RunningLateResult | null = null;
    if (await run('send', async () => { r = await backend.sendRunningLate({ minutes, channel }); })) onDone(resultText(r!));
  };
  const clear = async () => {
    if (await run('clear', () => backend.clearRunningLate())) onDone('The delay is no longer shown at the front desk. Patients already told are not told again.');
  };
  return (
    <Sheet visible={visible} title="Running late" onClose={onClose}>
      <SheetLabel>BY ABOUT</SheetLabel>
      <View style={s.wrap}>
        {LATE.map((m) => (
          <LightChip key={m} label={`${m} min`} on={m === minutes} onPress={() => setMinutes(m)} />
        ))}
      </View>
      <SheetLabel>TELL PATIENTS BY</SheetLabel>
      <View style={s.wrap}>
        <LightChip label="SMS" on={channel === 'SMS'} onPress={() => setChannel('SMS')} />
        <LightChip label="WhatsApp" on={channel === 'WHATSAPP'} onPress={() => setChannel('WHATSAPP')} />
      </View>
      <View style={{ gap: 10, marginTop: 16 }}>
        {error ? <Notice tone="r">{error}</Notice> : null}
        <Button label="Tell patients" onPress={() => void send()} busy={busy === 'send'} disabled={!!busy} />
        {running ? <Button kind="secondary" label="No longer late" onPress={() => void clear()} busy={busy === 'clear'} disabled={!!busy} /> : null}
        <Hint>Sent to everyone waiting and everyone still booked with you today, in their language. The front desk and the waiting-room screen show the delay too.</Hint>
      </View>
    </Sheet>
  );
}

function resultText(r: RunningLateResult): string {
  if (r.notSent) return `No message was sent: ${r.notSent} The front desk sees the delay and can tell patients.`;
  const without = r.noPhone.length ? ` No phone number for ${r.noPhone.join(', ')}: ask the front desk to tell them.` : '';
  return `${r.told ? `${r.told} patient${r.told === 1 ? '' : 's'} will get a message.` : 'Nobody to message right now.'}${without}`;
}

const s = StyleSheet.create({
  now: { borderColor: colors.brand, borderWidth: 1.5, gap: 4 },
  nowLabel: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.7, color: colors.brand },
  nowName: { fontFamily: font.display, fontSize: 19, fontWeight: '700', color: colors.text },
  nowLine: { fontSize: 13, color: colors.muted },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6, alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
