import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { FollowUpItem } from '@/backend/types';
import { DischargeResults } from '@/components/DischargeResults';
import { callPatient, type FollowUpAction } from '@/components/FollowUpActions';
import { PILL } from '@/components/ConsultRow';
import { Card, Hint, Pill } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { Empty, ListCard, Sec, SmallButton, WorkScreen } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { BUCKETS, CHECK_IN_STATE, isAhead, isOpen, statusOf } from '@/lib/followUps';
import { useSession } from '@/session/SessionProvider';
import { colors, sev } from '@/theme';

const open = (f: FollowUpItem, action?: FollowUpAction) => router.push({ pathname: '/follow-up/[followUpId]', params: { followUpId: f.id, ...(action ? { action } : {}) } });

/** DA-FU-02: patients who went home: who needs a look, missed or due reviews, and results that came in after discharge. */
export default function FollowUpsScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<FollowUpItem[]>('follow-ups', () => backend.listFollowUps(), { everyMs: 60_000 });
  const count = (key: FollowUpItem['bucket']) => (load.data ?? []).filter((f) => f.bucket === key).length;
  return (
    <WorkScreen title="Follow-ups" subtitle={load.data ? `${count('flagged')} need a look · ${count('missed')} missed · ${count('dueToday')} due today` : 'Your patients after they went home'} load={load} label="follow-ups">
      {(rows) => (
        <>
          {BUCKETS.slice(0, 3).map((b) => (
            <Bucket key={b.key} title={b.title} rows={rows.filter((f) => f.bucket === b.key)} />
          ))}
          <DischargeResults />
          {BUCKETS.slice(3).map((b) => (
            <Bucket key={b.key} title={b.title} rows={rows.filter((f) => f.bucket === b.key)} />
          ))}
          {!rows.length ? (
            <ListCard>
              <Empty>No reviews booked. Set one from the patient’s record, under “Set a review”.</Empty>
            </ListCard>
          ) : null}
          <Hint>Check-ins and reminders go only to patients who agreed. Every message says it is not for emergencies.</Hint>
        </>
      )}
    </WorkScreen>
  );
}

function Bucket({ title, rows }: { title: string; rows: FollowUpItem[] }) {
  if (!rows.length) return null;
  return (
    <>
      <Sec right={String(rows.length)}>{title}</Sec>
      {rows.map((f) => (
        <Row key={f.id} f={f} />
      ))}
    </>
  );
}

function Row({ f }: { f: FollowUpItem }) {
  const { backend } = useSession();
  const state = f.checkInState && f.checkInState !== 'flagged' ? CHECK_IN_STATE[f.checkInState] : null;
  const tone = BUCKETS.find((b) => b.key === f.bucket)!.tone;
  return (
    <Card style={[s.card, { borderLeftColor: sev[tone][1] }]}>
      {/* Only the upper part opens the follow-up: a button inside a button cannot be reached with a screen reader. */}
      <Pressable onPress={() => open(f)} accessibilityRole="button" accessibilityLabel={`${f.patientName}, ${statusOf(f).label}, review ${when(f.dueDate)}`} style={({ pressed }) => [{ gap: 6 }, pressed && { opacity: 0.7 }]}>
      <Text style={s.name}>{f.patientName}</Text>
      {f.flagReason ? <Text style={s.reason}>{f.flagReason}</Text> : null}
      <Text style={s.line}>{`Review ${f.bucket === 'missed' ? 'was ' : ''}${when(f.dueDate)}`}</Text>
      <View style={s.wrap}>
        {f.bucket === 'done' ? <Pill tone={PILL[statusOf(f).tone]}>{statusOf(f).label}</Pill> : null}
        {state ? <Pill tone={PILL[state.tone]}>{state.label}</Pill> : null}
        {f.medicines.length ? <Pill tone="neutral">Medicine reminders on</Pill> : null}
      </View>
      </Pressable>
      {isOpen(f) ? (
        <View style={s.wrap}>
          {f.contactPhone ? <SmallButton icon="call" label="Call" onPress={() => void callPatient(backend, f)} /> : null}
          <SmallButton label="Message" onPress={() => open(f, 'message')} />
          <SmallButton label={isAhead(f) ? 'Bring forward' : 'New time'} onPress={() => open(f, 'move')} />
          {!isAhead(f) || f.status === 'FLAGGED' ? <SmallButton label="Seen, fine" primary onPress={() => open(f, 'fine')} /> : null}
        </View>
      ) : null}
    </Card>
  );
}

const s = StyleSheet.create({
  card: { gap: 6, borderLeftWidth: 4 },
  name: { fontSize: 15, fontWeight: '700', color: colors.text },
  reason: { fontSize: 13.5, lineHeight: 19, fontWeight: '600', color: colors.danger },
  line: { fontSize: 13, lineHeight: 19, color: colors.muted },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
