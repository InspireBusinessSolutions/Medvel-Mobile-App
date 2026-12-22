import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import type { DayView, OpdPatient, OtBooking, PatientRow } from '@/backend/types';
import { OtRow, OtSheet } from '@/components/ot';
import { Hint, Icon, RoundButton, type IconName } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { Amt, CardSec, DarkPill, Empty, Kq, PCard, Sheet, WorkScreen } from '@/components/work';
import { HOSPITAL_TIME_ZONE } from '@/config';
import { useCachedLoad } from '@/data/useCachedLoad';
import { ageSex, bedLabel } from '@/lib/clinical';
import { dateKeyIn, formatInr, formatInrShort } from '@/lib/format';
import { addDaysKey, clockOf, dayName, dayOfMonth, weekdayShort } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { colors, font, palette } from '@/theme';

const LINE_NAME: Record<string, string> = { OPD_CONSULTATION: 'OP consultations', IP: 'Inpatient care', OT: 'Operation theatre', PACKAGES: 'Packages', LAB: 'Lab tests', RADIOLOGY: 'Radiology', PHARMACY: 'Pharmacy', ER: 'Emergency' };
const lineName = (k: string) => LINE_NAME[k] ?? k.charAt(0) + k.slice(1).toLowerCase().replace(/_/g, ' ');
const openRecord = (visitId: string) => router.push({ pathname: '/patient/[visitId]', params: { visitId, tab: 'summary' } });

/** Prototype Calendar (day()): a week strip, then one day of my work — OPD, admissions, discharges, procedures and billing. */
export default function CalendarScreen() {
  const { backend } = useSession();
  const todayKey = dateKeyIn(new Date(), HOSPITAL_TIME_ZONE);
  const [day, setDay] = useState(todayKey);
  const [ot, setOt] = useState<OtBooking | null>(null);
  const [picking, setPicking] = useState(false);
  const load = useCachedLoad<DayView>(`day:${day}`, () => backend.getDay(day), { everyMs: day === todayKey ? 2 * 60 * 1000 : undefined });
  const diff = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${todayKey}T00:00:00Z`)) / 86400000);
  const rel = diff === 0 ? 'Today' : diff === -1 ? 'Yesterday' : diff === 1 ? 'Tomorrow' : '';

  const strip = (
    <View style={s.dstrip} accessibilityRole="tablist" accessibilityLabel="Pick a day">
      {[-3, -2, -1, 0, 1, 2, 3].map((i) => {
        const k = addDaysKey(day, i);
        const on = k === day;
        return (
          <Pressable key={k} onPress={() => setDay(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={dayName(k)} style={[s.dchip, on && s.dchipOn, weekdayShort(k) === 'Sun' && !on && { opacity: 0.55 }]}>
            <Text style={[s.dchipWd, on && { color: colors.brandDark }]}>{weekdayShort(k)}</Text>
            <Text style={[s.dchipD, on && { color: colors.brandDark }]}>{dayOfMonth(k)}</Text>
            {k === todayKey ? <View style={[s.td, on && { backgroundColor: colors.brand }]} /> : null}
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <>
      <WorkScreen
        tab
        title="Calendar"
        subtitle={`${rel ? `${rel} · ` : ''}${dayName(day)} ${day.slice(0, 4)}`}
        right={
          <View style={s.hdRight}>
            {diff ? <DarkPill label="Today" onPress={() => setDay(todayKey)} /> : null}
            <RoundButton icon="cal" label="Pick a date" onPress={() => setPicking(true)} />
          </View>
        }
        extra={strip}
        load={load}
        label="the day">
        {(d) => <DayBody d={d} onOt={setOt} />}
      </WorkScreen>
      <OtSheet b={ot} onClose={() => setOt(null)} />
      <MonthSheet visible={picking} day={day} todayKey={todayKey} onPick={(k) => { setDay(k); setPicking(false); }} onClose={() => setPicking(false)} />
    </>
  );
}

function DayBody({ d, onOt }: { d: DayView; onOt: (b: OtBooking) => void }) {
  const sunday = weekdayShort(d.date) === 'Sun';
  const empty = !d.opd.patients.length && !d.admissions.length && !d.discharges.length && !d.ot.length;
  const ban: [keyof typeof BAN, IconName, string, string] =
    d.kind === 'today' ? ['now', 'clock', 'Today, live.', ' This updates as you see patients.'] : d.kind === 'past' ? ['past', 'check', 'Finished day.', ' What happened and what was billed.'] : sunday && empty ? ['offd', 'cal', 'Sunday.', ' Nothing booked.'] : ['fut', 'cal', 'Booked so far.', ` ${d.opd.patients.length} OPD appointment${d.opd.patients.length === 1 ? '' : 's'}.`];
  const [bg, fg] = BAN[ban[0]];
  const billed = d.billed;
  return (
    <>
      <View style={[s.dban, { backgroundColor: bg }]}>
        <Icon name={ban[1]} color={fg} size={18} />
        <Text style={[s.dbanText, { color: fg }]}>
          <Text style={{ fontWeight: '700', color: fg }}>{ban[2]}</Text>
          {ban[3]}
        </Text>
      </View>
      <Kq
        cols={3}
        items={[
          { label: d.kind === 'future' ? 'OPD booked' : 'OP seen', value: String(d.kind === 'future' ? d.opd.patients.length : d.opd.counts.seen) },
          { label: d.kind === 'future' ? 'Not arrived' : 'Still to see', value: String(d.opd.counts.waiting + d.opd.counts.booked) },
          { label: 'Admissions', value: String(d.admissions.length) },
          { label: 'Discharges', value: String(d.discharges.length) },
          { label: 'Procedures', value: String(d.ot.length) },
          { label: 'Billed', value: billed?.total == null ? '—' : formatInrShort(billed.total) },
        ]}
      />
      <PCard style={s.listCard}>
        <CardSec right={String(d.opd.patients.length)}>OPD CONSULTATIONS</CardSec>
        {d.opd.patients.length ? d.opd.patients.map((p, i) => <VisitRow key={p.id} p={p} last={i === d.opd.patients.length - 1} />) : <Empty>{d.kind === 'future' ? 'No appointments booked yet.' : 'No OPD patients on this day.'}</Empty>}
      </PCard>
      {d.admissions.length || d.discharges.length ? (
        <PCard style={s.listCard}>
          {d.admissions.length ? (
            <>
              <CardSec>ADMISSIONS</CardSec>
              {d.admissions.map((p) => (
                <LinkRow key={p.visitId} t={clockOf(p.admittedAt)} p={p} />
              ))}
            </>
          ) : null}
          {d.discharges.length ? (
            <View style={d.admissions.length ? { marginTop: 12 } : null}>
              <CardSec>DISCHARGES</CardSec>
              {d.discharges.map((p) => (
                <LinkRow key={p.visitId} t={p.dischargedAt ? clockOf(p.dischargedAt) : ''} p={p} />
              ))}
            </View>
          ) : null}
        </PCard>
      ) : null}
      {d.ot.length ? (
        <PCard style={s.listCard}>
          <CardSec>PROCEDURES</CardSec>
          {d.ot.map((b, i) => (
            <OtRow key={b.id} b={b} last={i === d.ot.length - 1} onPress={() => onOt(b)} />
          ))}
        </PCard>
      ) : null}
      {billed && (billed.total ?? 0) > 0 ? (
        <PCard>
          <CardSec right={d.kind === 'today' ? <Text style={s.secNote}>so far</Text> : undefined}>BILLING</CardSec>
          {billed.breakdown
            .filter((b) => (b.value ?? 0) !== 0)
            .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
            .map((b) => (
              <Amt key={b.key} label={lineName(b.key)} value={formatInr(b.value ?? 0)} />
            ))}
          <Amt label="Total" value={formatInr(billed.total ?? 0)} total />
        </PCard>
      ) : null}
      <Hint>Tap a day in the strip, or the calendar button for any date. Tap a patient to open the visit.</Hint>
    </>
  );
}

const BAN = { past: [palette.ink100, palette.ink700], fut: [colors.infoSoft, '#1e3a8a'], now: [colors.brandSoft, colors.brandDark], offd: ['#fef3c7', '#78350f'] } as const;
const STATUS_COLOR: Record<OpdPatient['status'], string> = { seen: colors.brand, no_show: colors.danger, waiting: colors.warnDeep, booked: colors.info };
const STATUS_TEXT: Record<OpdPatient['status'], string> = { seen: 'Seen', no_show: 'No-show', waiting: 'Waiting', booked: 'Booked' };

/** `.vrow`: time, patient, and status on the right. */
function VisitRow({ p, last }: { p: OpdPatient; last?: boolean }) {
  return (
    <Pressable
      onPress={() => (p.visitId ? openRecord(p.visitId) : Alert.alert(p.name, 'No visit yet: the patient has not been checked in.'))}
      accessibilityRole="button"
      accessibilityLabel={`${clockOf(p.at)}, ${p.name}, ${STATUS_TEXT[p.status]}`}
      style={({ pressed }) => [s.vrow, last && { borderBottomWidth: 0 }, pressed && { backgroundColor: palette.ink50 }]}>
      <Text style={s.vt}>{clockOf(p.at).replace(' am', '').replace(' pm', '')}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.vmB} numberOfLines={1}>
          {p.name}
          <Text style={s.vmMeta}>{`  ${ageSex(p.age, p.gender)}`}</Text>
        </Text>
        <Text style={s.vmS} numberOfLines={1}>
          {[p.kind === 'walk_in' ? 'Walk-in' : 'Appointment', p.complaint].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <Text style={[s.va, { color: STATUS_COLOR[p.status] }]}>{STATUS_TEXT[p.status]}</Text>
    </Pressable>
  );
}

function LinkRow({ t, p }: { t: string; p: PatientRow }) {
  return (
    <Pressable onPress={() => openRecord(p.visitId)} accessibilityRole="button" accessibilityLabel={`${t}, ${p.name}`} style={({ pressed }) => [s.vrow, pressed && { backgroundColor: palette.ink50 }]}>
      <Text style={s.vt}>{t.replace(' am', '').replace(' pm', '')}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.vmB} numberOfLines={1}>
          {p.name}
        </Text>
        <Text style={s.vmS} numberOfLines={1}>
          {[bedLabel(p), p.diagnosis].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <Icon name="right" color={colors.faint} size={16} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  dstrip: { flexDirection: 'row', gap: 6 },
  dchip: { flex: 1, height: 60, borderRadius: 14, borderWidth: 1, borderColor: colors.brandBorder, backgroundColor: colors.brandDarkRaised, alignItems: 'center', justifyContent: 'center', gap: 1 },
  dchipOn: { backgroundColor: palette.teal100, borderColor: palette.teal100 },
  dchipWd: { fontSize: 11, color: colors.onDarkSoft },
  dchipD: { fontFamily: font.display, fontSize: 18, lineHeight: 20, fontWeight: '700', color: '#fff' },
  td: { position: 'absolute', bottom: 5, width: 5, height: 5, borderRadius: 3, backgroundColor: colors.accent },
  hdRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  calh: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  calhText: { fontFamily: font.display, fontWeight: '600', fontSize: 16, color: colors.text },
  ri: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.ink50 },
  calg: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 4 },
  cell: { width: `${100 / 7}%`, height: 42, alignItems: 'center', justifyContent: 'center' },
  cellIn: { width: '92%', height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  wd: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  cellText: { fontSize: 14, fontWeight: '600', color: colors.text },
  dban: { borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', gap: 10, alignItems: 'center' },
  dbanText: { flex: 1, fontSize: 13 },
  listCard: { paddingVertical: 12, paddingHorizontal: 10 },
  secNote: { fontSize: 12, fontWeight: '500', color: colors.muted },
  vrow: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: colors.divider },
  vt: { width: 44, fontSize: 12, fontWeight: '700', color: colors.label },
  vmB: { fontSize: 14, fontWeight: '700', color: colors.text },
  vmMeta: { fontSize: 12.5, fontWeight: '500', color: colors.muted },
  vmS: { fontSize: 12, color: colors.muted },
  va: { fontSize: 12, fontWeight: '700', textAlign: 'right' },
});

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Prototype calSheet(): a month grid to jump to any date. */
function MonthSheet({ visible, day, todayKey, onPick, onClose }: { visible: boolean; day: string; todayKey: string; onPick: (k: string) => void; onClose: () => void }) {
  const [shown, setShown] = useState<string | null>(null);
  const month = shown ?? day.slice(0, 7);
  const y = Number(month.slice(0, 4));
  const mo = Number(month.slice(5, 7)) - 1;
  const first = new Date(Date.UTC(y, mo, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  const step = (n: number) => {
    const d = new Date(Date.UTC(y, mo + n, 1));
    setShown(d.toISOString().slice(0, 7));
  };
  const close = () => {
    setShown(null);
    onClose();
  };
  return (
    <Sheet visible={visible} title="Pick a date" onClose={close}>
      <View style={s.calh}>
        <Pressable onPress={() => step(-1)} accessibilityRole="button" accessibilityLabel="Previous month" style={s.ri}>
          <Icon name="left" color={colors.brand} size={17} />
        </Pressable>
        <Text style={s.calhText}>{`${MONTH_NAMES[mo]} ${y}`}</Text>
        <Pressable onPress={() => step(1)} accessibilityRole="button" accessibilityLabel="Next month" style={s.ri}>
          <Icon name="right" color={colors.brand} size={17} />
        </Pressable>
      </View>
      <View style={s.calg}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w, i) => (
          <View key={`w${i}`} style={[s.cell, { height: 24 }]}>
            <Text style={s.wd}>{w}</Text>
          </View>
        ))}
        {Array.from({ length: first }, (_, i) => (
          <View key={`b${i}`} style={s.cell} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const k = `${month}-${String(i + 1).padStart(2, '0')}`;
          const on = k === day;
          const sun = (first + i) % 7 === 0;
          return (
            <View key={k} style={s.cell}>
              <Pressable
                onPress={() => {
                  setShown(null);
                  onPick(k);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={dayName(k)}
                style={({ pressed }) => [s.cellIn, k === todayKey && { borderWidth: 2, borderColor: colors.brand }, on && { backgroundColor: colors.brand }, pressed && !on && { backgroundColor: palette.ink50 }]}>
                <Text style={[s.cellText, sun && { color: '#94a3b8' }, on && { color: '#fff' }]}>{i + 1}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </Sheet>
  );
}
