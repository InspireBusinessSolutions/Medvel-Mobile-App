import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AffectedBooking, Availability, DoctorHour, HoursKind } from '@/backend/types';
import { Button, Hint, LightChip, Notice } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { useAction } from '@/components/useAction';
import { CardSec, DarkPill, Empty, PCard, Sheet, SheetLabel, SmallButton, WorkScreen } from '@/components/work';
import { HOSPITAL_TIME_ZONE } from '@/config';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { dateKeyIn } from '@/lib/format';
import { addDaysKey, clockOf, dayName } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const KIND: Record<HoursKind, string> = { OPD: 'OPD', TELE: 'Teleconsult', ROUND: 'Ward round' };
/** Half-hour choices across the day, moved with − and +. */
const step = (t: string, by: number) => {
  const m = Math.min(24 * 60, Math.max(0, Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) + by));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** DA-DAY-03: my OPD days and hours, blocked times and leave. Bookings follow them. */
export default function AvailabilityScreen() {
  const { backend } = useSession();
  const load = useCachedLoad<Availability>('availability', () => backend.getAvailability());
  const [edit, setEdit] = useState<number | null>(null);
  const [off, setOff] = useState(false);
  const [affected, setAffected] = useState<AffectedBooking[]>([]);
  const { busy, error, run } = useAction();

  const saved = (a: Availability) => {
    setAffected(a.affected ?? []);
    for (const key of ['day:', 'slots:', 'leave:', 'availability']) invalidate(key);
    void load.reload();
  };
  const remove = (id: string) => void run(id, async () => saved(await backend.cancelTimeOff(id)));

  return (
    <>
      <WorkScreen title="My availability" subtitle="Bookings follow these hours" right={<DarkPill label="Add leave" onPress={() => setOff(true)} />} load={load} label="your hours">
        {(d) => (
          <>
            {error ? <Notice tone="r">{error}</Notice> : null}
            {affected.length ? (
              <Notice tone="a" icon="warn" title={`${affected.length} appointment${affected.length === 1 ? ' is' : 's are'} now outside your hours`}>
                {`They have not been cancelled. Ask the front desk to move them: ${affected.map((a) => `${a.patientName}, ${dayName(dateKeyIn(new Date(a.at), HOSPITAL_TIME_ZONE))} ${clockOf(a.at)}`).join('; ')}.`}
              </Notice>
            ) : null}
            <PCard style={s.list}>
              <CardSec>WEEKLY HOURS</CardSec>
              {!d.hours.length ? <Text style={s.none}>No hours set. You can be booked at any time except leave.</Text> : null}
              {WEEK.map((wd) => {
                const rows = d.hours.filter((h) => h.weekday === wd);
                return (
                  <View key={wd} style={s.day}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.dayName}>{DAYS[wd]}</Text>
                      {rows.map((h, i) => (
                        <Text key={i} style={s.line}>{`${KIND[h.kind]}, ${h.from} to ${h.to}${h.kind === 'ROUND' ? '' : `, every ${h.slotMinutes} min`}`}</Text>
                      ))}
                      {!rows.length && d.hours.length ? <Text style={s.line}>No hours</Text> : null}
                    </View>
                    <SmallButton label={rows.length ? 'Change' : 'Set'} accessibilityLabel={`${rows.length ? 'Change' : 'Set'} ${DAYS[wd]}`} onPress={() => setEdit(wd)} />
                  </View>
                );
              })}
            </PCard>
            <PCard style={s.list}>
              <CardSec>LEAVE AND BLOCKED TIMES</CardSec>
              {d.timeOff.length ? (
                d.timeOff.map((t) => (
                  <View key={t.id} style={s.day}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.dayName}>{t.kind === 'LEAVE' ? `Leave, ${dayName(t.from)}${t.to !== t.from ? ` to ${dayName(t.to)}` : ''}` : `Blocked, ${dayName(t.from)}, ${clockOf(t.startAt)} to ${clockOf(t.endAt)}`}</Text>
                      {t.reason ? <Text style={s.line}>{t.reason}</Text> : null}
                    </View>
                    <Button size="small" kind="secondary" label="Remove" onPress={() => remove(t.id)} busy={busy === t.id} disabled={!!busy} />
                  </View>
                ))
              ) : (
                <Empty>None planned.</Empty>
              )}
            </PCard>
            <Hint>The front desk cannot book you outside these hours, in a blocked time or on leave. On a leave day your status shows as off duty.</Hint>
          </>
        )}
      </WorkScreen>
      {edit != null && load.data ? <DaySheet key={edit} weekday={edit} hours={load.data.hours} onClose={() => setEdit(null)} onSaved={(a) => { setEdit(null); saved(a); }} /> : null}
      {off ? <TimeOffSheet onClose={() => setOff(false)} onSaved={(a) => { setOff(false); saved(a); }} /> : null}
    </>
  );
}

function Stepper({ label, value, onChange, by, min, max, unit }: { label: string; value: string; onChange: (by: number) => void; by: number; min?: boolean; max?: boolean; unit?: string }) {
  return (
    <View style={s.stepper} accessible={false}>
      <Text style={s.stepLabel}>{label}</Text>
      <Button size="small" kind="secondary" label="−" accessibilityLabel={`${label} earlier or less`} onPress={() => onChange(-by)} disabled={min} />
      <Text style={s.stepValue}>{`${value}${unit ?? ''}`}</Text>
      <Button size="small" kind="secondary" label="+" accessibilityLabel={`${label} later or more`} onPress={() => onChange(by)} disabled={max} />
    </View>
  );
}

function DaySheet({ weekday, hours, onClose, onSaved }: { weekday: number; hours: DoctorHour[]; onClose: () => void; onSaved: (a: Availability) => void }) {
  const { backend } = useSession();
  const [rows, setRows] = useState<DoctorHour[]>(() => hours.filter((h) => h.weekday === weekday));
  const [days, setDays] = useState<number[]>([weekday]);
  const { busy, error, run } = useAction();
  const patch = (i: number, p: Partial<DoctorHour>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const add = () => setRows((r) => { const from = r.length ? step(r[r.length - 1].to, 60) : '09:00'; return [...r, { kind: 'OPD', weekday, from, to: step(from, 180), slotMinutes: 15 }]; });
  const save = async () => {
    const all = [...hours.filter((h) => !days.includes(h.weekday)), ...days.flatMap((d) => rows.map((r) => ({ ...r, weekday: d })))];
    await run('save', async () => onSaved(await backend.setAvailabilityHours(all)));
  };
  return (
    <Sheet visible title={DAYS[weekday]} onClose={onClose}>
      <View style={{ gap: 12 }}>
        {rows.map((h, i) => (
          <View key={i} style={s.block}>
            <View style={s.wrap}>
              {(Object.keys(KIND) as HoursKind[]).map((k) => (
                <LightChip key={k} label={KIND[k]} on={h.kind === k} onPress={() => patch(i, { kind: k })} />
              ))}
            </View>
            <Stepper label="From" value={h.from} by={30} onChange={(b) => patch(i, { from: step(h.from, b) })} max={step(h.from, 30) >= h.to} min={h.from === '00:00'} />
            <Stepper label="To" value={h.to} by={30} onChange={(b) => patch(i, { to: step(h.to, b) })} min={step(h.to, -30) <= h.from} max={h.to === '24:00'} />
            {h.kind !== 'ROUND' ? <Stepper label="One patient every" value={String(h.slotMinutes)} unit=" min" by={5} onChange={(b) => patch(i, { slotMinutes: h.slotMinutes + b })} min={h.slotMinutes <= 5} max={h.slotMinutes >= 60} /> : null}
            <Button size="small" kind="secondary" label="Remove these hours" onPress={() => setRows((r) => r.filter((_, j) => j !== i))} />
          </View>
        ))}
        {!rows.length ? <Hint>No hours on this day. Patients cannot be booked with you once any other day has hours.</Hint> : null}
        <Button size="small" kind="secondary" label="Add hours" onPress={add} />
        <SheetLabel>SAME ON THESE DAYS</SheetLabel>
        <View style={s.wrap}>
          {WEEK.map((d) => (
            <LightChip key={d} label={DAYS[d].slice(0, 3)} on={days.includes(d)} onPress={() => setDays((x) => (d === weekday ? x : x.includes(d) ? x.filter((y) => y !== d) : [...x, d]))} />
          ))}
        </View>
        {error ? <Notice tone="r">{error}</Notice> : null}
        <Button label="Save hours" onPress={() => void save()} busy={busy === 'save'} disabled={!!busy} />
      </View>
    </Sheet>
  );
}

function TimeOffSheet({ onClose, onSaved }: { onClose: () => void; onSaved: (a: Availability) => void }) {
  const { backend } = useSession();
  const today = dateKeyIn(new Date(), HOSPITAL_TIME_ZONE);
  const [kind, setKind] = useState<'LEAVE' | 'BLOCK'>('LEAVE');
  const [from, setFrom] = useState(addDaysKey(today, 1));
  const [days, setDays] = useState(1);
  const [fromTime, setFromTime] = useState('10:00');
  const [toTime, setToTime] = useState('11:00');
  const [reason, setReason] = useState('');
  const { busy, error, run } = useAction();
  const save = () => run('save', async () => onSaved(await backend.addTimeOff(kind === 'LEAVE' ? { kind, from, to: addDaysKey(from, days - 1), reason: reason.trim() || undefined } : { kind, from, fromTime, toTime, reason: reason.trim() || undefined })));
  return (
    <Sheet visible title="Leave or blocked time" onClose={onClose}>
      <View style={{ gap: 12 }}>
        <View style={s.wrap}>
          <LightChip label="Leave" on={kind === 'LEAVE'} onPress={() => setKind('LEAVE')} />
          <LightChip label="Block a time" on={kind === 'BLOCK'} onPress={() => setKind('BLOCK')} />
        </View>
        <Stepper label={kind === 'LEAVE' ? 'First day' : 'Day'} value={dayName(from)} by={1} onChange={(b) => setFrom(addDaysKey(from, b))} min={from <= today} />
        {kind === 'LEAVE' ? (
          <>
            <Stepper label="Number of days" value={String(days)} by={1} onChange={(b) => setDays(days + b)} min={days <= 1} max={days >= 90} />
            <Text style={s.line}>{`Back on ${dayName(addDaysKey(from, days))}`}</Text>
          </>
        ) : (
          <>
            <Stepper label="From" value={fromTime} by={15} onChange={(b) => setFromTime(step(fromTime, b))} max={step(fromTime, 15) >= toTime} min={fromTime === '00:00'} />
            <Stepper label="To" value={toTime} by={15} onChange={(b) => setToTime(step(toTime, b))} min={step(toTime, -15) <= fromTime} max={toTime >= '23:45'} />
          </>
        )}
        <TextField label="Reason (optional)" value={reason} onChange={setReason} maxLength={200} />
        {error ? <Notice tone="r">{error}</Notice> : null}
        <Button label={kind === 'LEAVE' ? 'Mark leave' : 'Block this time'} onPress={() => void save()} busy={busy === 'save'} disabled={!!busy} />
        <Hint>Appointments already booked in this time are not cancelled. You will see them, so that the front desk can move them.</Hint>
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  list: { paddingVertical: 12, paddingHorizontal: 12 },
  none: { fontSize: 13, color: colors.muted, marginBottom: 6 },
  day: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.divider },
  dayName: { fontSize: 14, fontWeight: '700', color: colors.text },
  line: { fontSize: 12.5, color: colors.muted },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  block: { gap: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 12 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepLabel: { flex: 1, fontSize: 13.5, color: colors.text },
  stepValue: { minWidth: 84, textAlign: 'center', fontSize: 14, fontWeight: '700', color: colors.text },
});
