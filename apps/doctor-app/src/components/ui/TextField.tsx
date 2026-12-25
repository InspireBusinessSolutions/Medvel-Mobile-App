import { useRef, type ComponentRef } from 'react';
import { StyleSheet, View, type TextInputProps } from 'react-native';

import { useKeepVisible } from '@/components/KeyboardForm';
import { colors, radius } from '@/theme';

import { Text, TextInput } from './Text';

/** A one-line field; inside a KeyboardForm it stays above the keyboard. `label` is always read out; `hideLabel` only hides it on screen. */
export function TextField({ label, value, onChange, hideLabel, ...rest }: { label: string; value: string; onChange: (v: string) => void; hideLabel?: boolean } & Pick<TextInputProps, 'placeholder' | 'keyboardType' | 'autoCapitalize' | 'maxLength' | 'editable' | 'autoCorrect'>) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const keep = useKeepVisible(ref);
  return (
    <View ref={ref} style={s.wrap}>
      {hideLabel ? null : <Text style={s.label}>{label}</Text>}
      <TextInput value={value} onChangeText={onChange} placeholderTextColor={colors.faint} style={s.input} accessibilityLabel={label} {...rest} {...keep} />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontSize: 13, fontWeight: '700', color: colors.label },
  input: { minHeight: 46, borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, paddingHorizontal: 12, fontSize: 15, color: colors.text, backgroundColor: colors.card },
});
