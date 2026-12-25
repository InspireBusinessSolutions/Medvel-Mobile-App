import { Image } from 'expo-image';
import { Platform } from 'react-native';

/** Decorative: hidden from screen readers (native props on phones; on web expo-image would pass them to the DOM). */
const HIDDEN = (Platform.OS === 'web' ? { 'aria-hidden': true } : { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' }) as object;

/** The MedVel DNA mark, centred in a size × size box. */
export function Logo({ size = 28 }: { size?: number }) {
  return <Image source={require('../../assets/images/logo-dna.png')} style={{ width: size, height: size }} contentFit="contain" {...HIDDEN} />;
}
