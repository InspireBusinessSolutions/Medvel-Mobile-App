import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { OtBooking } from '@/backend/types';
import { Text } from '@/components/ui/Text';
import { Amt, CheckRow, QRow, Sheet, SheetLabel, SmallButton } from '@/components/work';
import { HOSPITAL_TIME_ZONE } from '@/config';
import { ageSex } from '@/lib/clinical';
import { clockOf, dateKeyOf, dayName, mins } from '@/lib/work';
import { colors, sev } from '@/theme';

const STAGE: Record<OtBooking['stage'], string> = { booked: 'Scheduled', in_theatre: 'In theatre', in_operation: 'Operation on', past: 'Done' };

export const ready = (b: OtBooking) => b.checks.filter((c) => c.done).length;

/** `otRow()`: OT token, procedure, patient and theatre, chips for who and readiness, time. */
export function OtRow({ b, last, onPress, showDay }: { b: OtBooking; last?: boolean; onPress: () => void; showDay?: boolean }) {
  const ok = ready(b);
  const all = b.checks.length;
  return (
    <QRow
      icon="ot"
      tokBg={sev.v[0]}
      tokColor={sev.v[1]}
      title={b.procedure}
      line={[b.name, b.bed, b.theatre].filter(Boolean).join(' · ')}
      chips={[
        ...(b.emergency ? [{ text: 'Emergency', tone: 'r' as const }] : []),
        ...(b.mine ? [{ text: 'Your case', tone: 'v' as const }] : b.surgeon ? [{ text: b.surgeon, tone: '' as const }] : []),
        b.stage === 'booked' ? { text: `Ready ${ok} of ${all}`, tone: ok === all ? ('g' as const) : ('a' as const) } : { text: STAGE[b.stage], tone: b.stage === 'past' ? ('g' as const) : ('v' as const) },
        ...(b.infective ? [{ text: 'Infective', tone: 'r' as const }] : []),
      ]}
      right={`${showDay ? `${dayName(dateKeyOf(b.at, HOSPITAL_TIME_ZONE)).slice(0, 3)} ` : ''}${clockOf(b.at)}`}
      rightStrong
      onPress={onPress}
      last={last}
      label={`${b.procedure} for ${b.name} at ${clockOf(b.at)}, ${b.theatre}. Ready ${ok} of ${all}.`}
    />
  );
}

/** `otSheet()`: the case, readiness checks and the team. */
export function OtSheet({ b, onClose }: { b: OtBooking | null; onClose: () => void }) {
  return (
    <Sheet visible={!!b} title={b?.procedure ?? ''} onClose={onClose}>
      {b ? (
        <>
          <Text style={s.note}>
            {[`${b.name}${b.age != null || b.gender ? ` · ${ageSex(b.age, b.gender)}` : ''}`, b.theatre, `${dayName(dateKeyOf(b.at, HOSPITAL_TIME_ZONE))} ${clockOf(b.at)}`, mins(b.durationMinutes)].join(' · ')}
            {b.anesthesiaType ? `\nAnaesthesia: ${b.anesthesiaType}` : ''}
            {b.diagnosis ? `\nDiagnosis: ${b.diagnosis}` : ''}
          </Text>
          <SheetLabel>{`READY · ${ready(b)} OF ${b.checks.length}`}</SheetLabel>
          {b.checks.map((c, i) => (
            <CheckRow key={c.key} state={c.done ? 'ok' : 'wait'} title={c.label} sub={c.done ? 'Done' : 'Not done yet'} last={i === b.checks.length - 1} />
          ))}
          {b.team.length ? (
            <>
              <SheetLabel>TEAM</SheetLabel>
              {b.team.map((t) => (
                <Amt key={`${t.role}-${t.name}`} label={t.role} value={t.name} />
              ))}
            </>
          ) : null}
          {b.bloodGroup || b.remarks || b.standby ? (
            <>
              <SheetLabel>NOTES</SheetLabel>
              {b.bloodGroup ? <Amt label="Blood group" value={b.bloodGroup.replace('_POS', '+').replace('_NEG', '−')} /> : null}
              {b.standby ? <Amt label="Standby case" value="Yes" /> : null}
              {b.remarks ? <Text style={s.remarks}>{b.remarks}</Text> : null}
            </>
          ) : null}
          <View style={s.btns}>
            {b.visitId ? (
              <SmallButton
                label="Open patient"
                primary
                onPress={() => {
                  onClose();
                  router.push({ pathname: '/patient/[visitId]', params: { visitId: b.visitId!, tab: 'summary' } });
                }}
              />
            ) : null}
          </View>
        </>
      ) : null}
    </Sheet>
  );
}

const s = StyleSheet.create({
  note: { fontSize: 13, lineHeight: 19, color: colors.muted, marginBottom: 4 },
  remarks: { fontSize: 13.5, color: colors.text, paddingVertical: 8 },
  btns: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 14 },
});
