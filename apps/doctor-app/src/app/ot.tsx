import { useState } from 'react';
import { StyleSheet } from 'react-native';

import type { OtBooking, OtList } from '@/backend/types';
import { OtRow, OtSheet, ready } from '@/components/ot';
import { Hint } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { Amt, CardSec, Empty, ListCard, PCard, Sec, WorkScreen } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { clockOf, dayName } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

const EVERY_2_MIN = 2 * 60 * 1000;

/** Prototype Operation theatre (otl()): my cases today, coming up, and done today. */
export default function OtScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<OtList>('ot', () => backend.listMyOtBookings(), { everyMs: EVERY_2_MIN });
  const [open, setOpen] = useState<OtBooking | null>(null);
  return (
    <>
      <WorkScreen title="Operation theatre" subtitle="Your cases in theatre" load={load} label="OT list">
        {(d) => {
          const today = d.bookings.filter((b) => b.today && b.stage !== 'past');
          const done = d.bookings.filter((b) => b.today && b.stage === 'past');
          const later = d.bookings.filter((b) => !b.today);
          const wait = today.filter((b) => b.stage === 'booked');
          return (
            <>
              <Sec>{`TODAY · ${dayName(d.businessDate).toUpperCase()}`}</Sec>
              <ListCard>{today.length ? today.map((b, i) => <OtRow key={b.id} b={b} last={i === today.length - 1} onPress={() => setOpen(b)} />) : <Empty>No more cases in theatre today.</Empty>}</ListCard>
              <Sec>COMING UP</Sec>
              <ListCard>{later.length ? later.map((b, i) => <OtRow key={b.id} b={b} showDay last={i === later.length - 1} onPress={() => setOpen(b)} />) : <Empty>Nothing booked for the next 7 days.</Empty>}</ListCard>
              {done.length ? (
                <>
                  <Sec>DONE</Sec>
                  <ListCard>
                    {done.map((b, i) => (
                      <OtRow key={b.id} b={b} last={i === done.length - 1} onPress={() => setOpen(b)} />
                    ))}
                  </ListCard>
                </>
              ) : null}
              {wait.length ? (
                <PCard>
                  <CardSec>STILL TO DO BEFORE THEATRE</CardSec>
                  {wait.flatMap((b) => b.checks.filter((c) => !c.done).map((c) => <Amt key={`${b.id}-${c.key}`} label={`${b.name} · ${c.label}`} value={clockOf(b.at)} color={colors.warnDeep} />))}
                  {wait.every((b) => ready(b) === b.checks.length) ? <Text style={s.note}>Every case today has its checks done.</Text> : null}
                </PCard>
              ) : null}
              <Hint>Cases where you are the treating doctor or a surgeon. The theatre team updates the checks and the status: in theatre, operation on, done.</Hint>
            </>
          );
        }}
      </WorkScreen>
      <OtSheet b={open} onClose={() => setOpen(null)} />
    </>
  );
}

const s = StyleSheet.create({
  note: { fontSize: 13, lineHeight: 19, color: colors.muted, marginBottom: 4 },
});
