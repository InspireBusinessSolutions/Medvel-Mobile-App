import { useRef, type ComponentRef } from 'react';
import { StyleSheet, View, type KeyboardTypeOptions } from 'react-native';
import { Text, TextInput } from '@/components/ui/Text';

import { useKeepVisible } from '@/components/KeyboardForm';
import { colors, radius } from '@/theme';

/** A labelled multi-line field inside a KeyboardForm (stays above the keyboard while typing). */
export function TextArea({ label, value, onChange, placeholder, minHeight = 96, maxLength = 4000, editable = true, keyboardType }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; minHeight?: number; maxLength?: number; editable?: boolean; keyboardType?: KeyboardTypeOptions }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const keep = useKeepVisible(ref);
  return (
    <View ref={ref} style={s.wrap}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.faint}
        multiline
        editable={editable}
        keyboardType={keyboardType}
        maxLength={maxLength}
        style={[s.input, { minHeight }]}
        accessibilityLabel={label}
        {...keep}
      />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontSize: 13, fontWeight: '700', color: colors.label },
  input: { borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, padding: 12, fontSize: 15, color: colors.text, backgroundColor: colors.card, textAlignVertical: 'top' },
});
