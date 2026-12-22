import { createContext, forwardRef, useContext, type ComponentRef } from 'react';
import { Text as RNText, TextInput as RNTextInput, StyleSheet, type TextInputProps, type TextProps } from 'react-native';

import { fontFile } from '@/theme';

/** True inside another Text, where unstyled spans inherit the parent's face. */
const Nested = createContext(false);

/**
 * Text in the prototype's fonts. Custom fonts ship one file per weight, so the
 * face is chosen from fontWeight here (Inter by default, Space Grotesk with
 * fontFamily: font.display) and the synthetic weight is cleared.
 */
export const Text = forwardRef<ComponentRef<typeof RNText>, TextProps>(function Text({ style, ...props }, ref) {
  const nested = useContext(Nested);
  const flat = StyleSheet.flatten(style) ?? {};
  const inherit = nested && flat.fontFamily == null && flat.fontWeight == null;
  const face = inherit ? null : { fontFamily: fontFile(flat.fontFamily, flat.fontWeight), fontWeight: 'normal' as const };
  return (
    <Nested.Provider value>
      <RNText ref={ref} {...props} style={face ? [style, face] : style} />
    </Nested.Provider>
  );
});

export const TextInput = forwardRef<ComponentRef<typeof RNTextInput>, TextInputProps>(function TextInput({ style, ...props }, ref) {
  const flat = StyleSheet.flatten(style) ?? {};
  return <RNTextInput ref={ref} {...props} style={[style, { fontFamily: fontFile(flat.fontFamily, flat.fontWeight), fontWeight: 'normal' }]} />;
});
