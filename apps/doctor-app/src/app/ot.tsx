import { useState } from 'react';

import type { OtBooking, OtList } from '@/backend/types';
import { OtRow, isBefore } from '@/components/ot';
import { Hint } from '@/components/ui';
import { Empty, Kq, ListCard, Sec, Seg, WorkScreen } from '@/components/work';
import { useCachedLoad } from '@/data/useCachedLoad';
import { addDaysKey, dayName } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';

const EVERY_2_MIN = 2 * 60 * 1000;
type View = 'day' | 'week' | 'earlier';

/** DA-OT-01, DA-OT-03: my operations today, in the next 7 days and in the last 7, with what is still missing. */
export default function OtScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<OtList>('ot', () => backend.listMyOtBookings(), { everyMs: EVERY_2_MIN });
  const [view, setView] = useState<View>('day');
  return (
    <WorkScreen
      title="Operation theatre"
      subtitle="Where you operate, give anaesthesia or treat the patient"
      load={load}
      label="OT list"
      extra={
        <Seg
          label="Which days"
          value={view}
          onChange={setView}
          options={[
            ['day', 'Today'],
            ['week', 'Next 7 days'],
            ['earlier', 'Last 7 days'],
          ]}
        />
      }>
      {(d) => {
        const today = d.businessDate;
        const missing = (rows: OtBooking[]) => rows.filter((b) => isBefore(b) && b.missing.length).length;
        if (view === 'day') {
          const rows = d.bookings.filter((b) => b.date === today);
          return (
            <>
              <Sec right={rows.length ? String(rows.length) : undefined}>{`TODAY · ${dayName(today).toUpperCase()}`}</Sec>
              <Rows rows={rows} empty="You have no operations today." />
              {rows.length ? (
                <Kq
                  items={[
                    { label: 'Still to do', value: String(rows.filter(isBefore).length) },
                    { label: 'Not ready yet', value: String(missing(rows)) },
                  ]}
                />
              ) : null}
              <Hint>Tap a case to see who ticked what, tick a check yourself, or read the operation notes.</Hint>
            </>
          );
        }
        const rows = d.bookings.filter((b) => (view === 'week' ? b.date >= today : b.date < today));
        // Every day of the coming week, so a free day shows as free; earlier days only when there was a case.
        const days = view === 'week' ? Array.from({ length: 7 }, (_, i) => addDaysKey(today, i)) : [...new Set(rows.map((b) => b.date))].reverse();
        return (
          <>
            {view === 'week' ? (
              <Kq
                items={[
                  { label: 'Operations', value: String(rows.length) },
                  { label: 'Not ready yet', value: String(missing(rows)) },
                ]}
              />
            ) : null}
            {days.map((day) => {
              const list = rows.filter((b) => b.date === day);
              return (
                <Day key={day} title={`${day === today ? 'TODAY · ' : ''}${dayName(day).toUpperCase()}`} rows={list} />
              );
            })}
            {!days.length ? <Rows rows={[]} empty="No operations in the last 7 days." /> : null}
          </>
        );
      }}
    </WorkScreen>
  );
}

function Day({ title, rows }: { title: string; rows: OtBooking[] }) {
  return (
    <>
      <Sec right={rows.length ? String(rows.length) : 'free'}>{title}</Sec>
      {rows.length ? <Rows rows={rows} empty="" /> : null}
    </>
  );
}

function Rows({ rows, empty }: { rows: OtBooking[]; empty: string }) {
  return <ListCard>{rows.length ? rows.map((b, i) => <OtRow key={b.id} b={b} last={i === rows.length - 1} />) : <Empty>{empty}</Empty>}</ListCard>;
}
