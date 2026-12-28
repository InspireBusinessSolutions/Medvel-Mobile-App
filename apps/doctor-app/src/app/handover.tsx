import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Handover, HandoverSeverity, Handovers } from '@/backend/types';
import { Choice } from '@/components/Choice';
import { Button, Hint, Notice } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { useAction } from '@/components/useAction';
import { CardSec, DarkPill, Empty, PCard, Pc2, Sec, SmallButton, WorkScreen, type ChipTone } from '@/components/work';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { bedLabel, when } from '@/lib/clinical';
import { useNow } from '@/lib/useNow';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

export const SEVERITY: Record<HandoverSeverity, [string, ChipTone]> = { UNSTABLE: ['Unstable', 'r'], WATCHER: ['Watch', 'a'], STABLE: ['Stable', 'g'] };
const EVENT: Record<string, string> = { SENT: 'Sent', ACCEPTED: 'Accepted', CANCELLED: 'Taken back', ESCALATED: 'Not accepted in time', PUSH_FAILED: 'The alert did not reach the phone', TASK_DONE: 'Done', TASK_REOPENED: 'Opened again' };

/** DA-HO-02: handovers to me and from me. The receiving doctor accepts; the tasks become their checklist. */
export default function HandoverScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<Handovers>('handovers', () => backend.listHandovers(), { everyMs: 60_000 });
  const act = useAction();
  const run = (key: string, fn: () => Promise<unknown>) => void act.run(key, fn).then(() => { invalidate('home'); void load.reload(); });
  const card = (h: Handover) => <HandoverCard key={h.id} h={h} busy={act.busy} onAccept={() => run(h.id, () => backend.acceptHandover(h.id))} onCancel={() => run(h.id, () => backend.cancelHandover(h.id))} onTask={(id, done) => run(id, () => backend.setHandoverTask(id, done))} />;
  return (
    <WorkScreen title="Handover" subtitle="Pass your patients on at the end of a shift" right={<DarkPill label="New" onPress={() => router.push('/handover-new')} />} load={load} label="handovers">
      {(d) => {
        const waiting = d.handovers.filter((h) => h.canAccept);
        const mineNow = d.handovers.filter((h) => h.checklist);
        const rest = d.handovers.filter((h) => !h.canAccept && !h.checklist);
        return (
          <>
            {act.error ? <Notice tone="r">{act.error}</Notice> : null}
            {!d.handovers.length ? <Empty>No handovers in the last 3 days.</Empty> : null}
            {waiting.length ? <Sec>WAITING FOR YOU TO ACCEPT</Sec> : null}
            {waiting.map(card)}
            {mineNow.length ? <Sec>MY CHECKLIST</Sec> : null}
            {mineNow.map(card)}
            {rest.length ? <Sec>SENT AND EARLIER</Sec> : null}
            {rest.map(card)}
            <Hint>After you accept, you can open these patients for 24 hours. A handover nobody accepts in 30 minutes goes to the unit head.</Hint>
          </>
        );
      }}
    </WorkScreen>
  );
}

function HandoverCard({ h, busy, onAccept, onCancel, onTask }: { h: Handover; busy: string | null; onAccept: () => void; onCancel: () => void; onTask: (id: string, done: boolean) => void }) {
  const now = useNow(30_000);
  const [open, setOpen] = useState(h.canAccept || h.checklist);
  const [log, setLog] = useState(false);
  const left = h.escalatesAt ? Math.max(0, Math.ceil((Date.parse(h.escalatesAt) - now) / 60_000)) : null;
  const tasks = h.patients.flatMap((p) => p.tasks);
  const done = tasks.filter((t) => t.doneAt).length;
  const state: [string, ChipTone] = h.status === 'ACCEPTED' ? [h.acceptedBy ? `Accepted by ${h.acceptedBy}` : 'Accepted', 'g'] : h.status === 'CANCELLED' ? ['Taken back', ''] : h.escalatedTo ? [`Unit head told: ${h.escalatedTo}`, 'r'] : ['Not accepted yet', 'a'];
  return (
    <PCard style={{ gap: 10 }}>
      <View style={{ gap: 4 }}>
        <Text style={s.title}>{h.mine ? `To ${h.to}` : `From ${h.from}`}</Text>
        <Text style={s.small}>{[`${h.patients.length} patient${h.patients.length === 1 ? '' : 's'}`, tasks.length ? `${done} of ${tasks.length} tasks done` : null, h.sentAt ? when(h.sentAt) : null].filter(Boolean).join(' · ')}</Text>
        <View style={s.chips}><Pc2 tone={state[1]}>{state[0]}</Pc2></View>
      </View>
      {left != null ? <Notice tone={left > 10 ? 'b' : 'a'}>{left ? `The unit head is told in ${left} min if nobody accepts.` : 'The unit head is being told.'}</Notice> : null}
      {h.note ? <Text style={s.text}>{h.note}</Text> : null}
      {open ? h.patients.map((p) => (
        <View key={p.visitId} style={s.patient}>
          <View style={s.between}>
            <Text style={[s.title, { flex: 1 }]}>{`${p.name} · ${bedLabel(p)}`}</Text>
            <Pc2 tone={SEVERITY[p.severity][1]}>{SEVERITY[p.severity][0]}</Pc2>
          </View>
          {p.left ? <Text style={[s.small, { color: colors.warn }]}>No longer admitted</Text> : null}
          <Text style={s.text}>{p.summary}</Text>
          {p.contingency ? <Text style={s.text}><Text style={{ fontWeight: '700' }}>If this happens: </Text>{p.contingency}</Text> : null}
          {p.tasks.map((t) => h.checklist ? (
            <Choice key={t.id} multi label={t.text} detail={t.doneAt ? `Done ${when(t.doneAt)}` : t.dueAt ? `Due ${when(t.dueAt)}` : null} on={!!t.doneAt} disabled={!!busy} onPress={() => onTask(t.id, !t.doneAt)} />
          ) : (
            <Text key={t.id} style={s.small}>{`${t.doneAt ? '✓' : '•'} ${t.text}${t.dueAt && !t.doneAt ? `, due ${when(t.dueAt)}` : ''}${t.doneAt ? `, done ${when(t.doneAt)}` : ''}`}</Text>
          ))}
          <SmallButton label="Open patient" accessibilityLabel={`Open ${p.name}`} onPress={() => router.push({ pathname: '/patient/[visitId]', params: { visitId: p.visitId } })} />
        </View>
      )) : null}
      {log ? (
        <View>
          <CardSec>LOG</CardSec>
          {h.events.map((e, i) => <Text key={i} style={s.small}>{`${when(e.at)} · ${[EVENT[e.kind] ?? e.kind, e.note, e.by].filter(Boolean).join(' · ')}`}</Text>)}
        </View>
      ) : null}
      {h.canAccept ? <Button label="I have read it and accept" busy={busy === h.id} disabled={!!busy} onPress={onAccept} /> : null}
      <View style={s.chips}>
        {!h.canAccept ? <SmallButton label={open ? 'Hide patients' : 'Show patients'} onPress={() => setOpen(!open)} /> : null}
        <SmallButton label={log ? 'Hide log' : 'Log'} onPress={() => setLog(!log)} />
        {h.mine && h.status === 'SENT' ? <SmallButton label="Take it back" onPress={onCancel} /> : null}
      </View>
    </PCard>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 14.5, fontWeight: '700', color: colors.text },
  small: { fontSize: 12.5, lineHeight: 18, color: colors.muted },
  text: { fontSize: 13.5, lineHeight: 19, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  patient: { gap: 6, borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 10, alignItems: 'stretch' },
});
