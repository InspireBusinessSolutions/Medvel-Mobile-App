import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ReviewSlots } from '@/backend/types';
import { HOSPITAL_TIME_ZONE } from '@/config';
import { useCachedLoad } from '@/data/useCachedLoad';
import { dateKeyIn } from '@/lib/format';
import { addDaysKey, dateKeyOf, dayName } from '@/lib/work';
import { useSession } from '@/session/SessionProvider';
import { colors, radius } from '@/theme';

import { Hint, Icon, LightChip, LoadError } from './ui';
import { Bone } from './ui/Skeleton';
import { Text } from './ui/Text';

const JUMPS = [
  { label: 'Tomorrow', days: 1 },
  { label: '3 days', days: 3 },
  { label: '1 week', days: 7 },
  { label: '2 weeks', days: 14 },
  { label: '1 month', days: 28 },
  { label: '3 months', days: 84 },
];
const LAST_DAY = 365;

/** Choosing the day and a free time for a review (DA-FU-01). `booked` is the time it has now. */
export function ReviewTime({ firstDate, value, booked, onChange }: { firstDate?: string | null; value: string | null; booked?: string | null; onChange: (at: string | null) => void }) {
  const { backend } = useSession();
  const today = dateKeyIn(new Date(), HOSPITAL_TIME_ZONE);
  const last = addDaysKey(today, LAST_DAY);
  const [date, setDate] = useState(() => (value ? dateKeyOf(value, HOSPITAL_TIME_ZONE) : firstDate && firstDate >= today && firstDate <= last ? firstDate : addDaysKey(today, 7)));
  const load = useCachedLoad<ReviewSlots>(`slots:${date}`, () => backend.getReviewSlots(date));
  const go = (to: string) => {
    if (to < today || to > last || to === date) return;
    setDate(to);
    onChange(null);
  };
  const slots = load.data?.slots ?? [];
  return (
    <View style={{ gap: 10 }}>
      <View style={s.chips}>
        {JUMPS.map((j) => (
          <LightChip key={j.days} label={j.label} on={date === addDaysKey(today, j.days)} onPress={() => go(addDaysKey(today, j.days))} />
        ))}
      </View>
      <View style={s.day}>
        <Step icon="left" label="Day before" disabled={date <= today} onPress={() => go(addDaysKey(date, -1))} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={s.date}>{date === today ? `Today, ${dayName(date)}` : dayName(date)}</Text>
          {load.data ? <Text style={s.small}>{load.data.booked ? `${load.data.booked} already booked with you` : 'Nobody booked with you yet'}</Text> : null}
        </View>
        <Step icon="right" label="Next day" disabled={date >= last} onPress={() => go(addDaysKey(date, 1))} />
      </View>
      {load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData={!!load.data} /> : null}
      {load.loading && !load.data ? <Bone w="100%" h={44} /> : null}
      <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel="Time">
        {slots.map((x) => {
          const on = value === x.at;
          const off = !x.free && x.at !== booked;
          return (
            <Pressable key={x.at} disabled={off} onPress={() => onChange(x.at)} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: off }} accessibilityLabel={`${x.time}${off ? ', taken' : ''}`} style={[s.slot, on && s.on, off && s.off]}>
              <Text style={[s.slotText, on && { color: '#fff' }, off && s.offText]}>{x.time}</Text>
            </Pressable>
          );
        })}
      </View>
      {load.data && !slots.length ? <Hint>No times left on this day.</Hint> : null}
    </View>
  );
}

function Step({ icon, label, disabled, onPress }: { icon: 'left' | 'right'; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} style={[s.step, disabled && { opacity: 0.35 }]}>
      <Icon name={icon} color={colors.brand} size={20} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  day: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  date: { fontSize: 15.5, fontWeight: '700', color: colors.text },
  small: { fontSize: 12, color: colors.muted },
  step: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  slot: { minWidth: 62, height: 40, paddingHorizontal: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.inputBorder, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: colors.brand, borderColor: colors.brand },
  off: { backgroundColor: colors.subtle, borderColor: colors.border },
  slotText: { fontSize: 13.5, fontWeight: '600', color: colors.text },
  offText: { color: colors.faint, textDecorationLine: 'line-through' },
});
