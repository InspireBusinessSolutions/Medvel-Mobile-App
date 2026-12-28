import { Pressable, StyleSheet, View } from 'react-native';

import { colors } from '@/theme';

import { Icon, Pill } from './ui';
import { Text } from './ui/Text';

/** One row to pick: a radio (one of several) or a checkbox (`multi`). */
export function Choice({ label, detail, tag, on, onPress, multi, disabled }: { label: string; detail?: string | null; tag?: string | null; on: boolean; onPress: () => void; multi?: boolean; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole={multi ? 'checkbox' : 'radio'} accessibilityState={{ checked: on, disabled }} style={({ pressed }) => [s.row, on && s.on, pressed && { opacity: 0.85 }, disabled && { opacity: 0.5 }]}>
      <View style={[s.mark, !multi && { borderRadius: 11 }, on && s.markOn]}>{on ? <Icon name="check" color="#fff" size={14} /> : null}</View>
      <View style={{ flex: 1 }}>
        <Text style={s.label}>{label}</Text>
        {detail ? <Text style={s.detail}>{detail}</Text> : null}
      </View>
      {tag ? <Pill tone="good">{tag}</Pill> : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  on: { borderColor: colors.brand, backgroundColor: colors.brandPale },
  mark: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.inputBorder, alignItems: 'center', justifyContent: 'center' },
  markOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  label: { fontSize: 14, fontWeight: '600', color: colors.text },
  detail: { fontSize: 12.5, lineHeight: 17, color: colors.muted },
});
