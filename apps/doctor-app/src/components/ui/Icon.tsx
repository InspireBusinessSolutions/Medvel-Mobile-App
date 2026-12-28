import { Platform } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';

import { ICON_PATHS, type IconName } from './iconPaths';

export type { IconName };

/** Hidden from screen readers: native accessibility props on phones, aria-hidden on web (where the native ones are not DOM attributes). */
const HIDDEN = (Platform.OS === 'web' ? { 'aria-hidden': true } : { accessible: false, importantForAccessibility: 'no-hide-descendants' }) as object;

/** A prototype icon: 24×24 outline, stroke 2, round caps. Decorative (hidden from screen readers). */
export function Icon({ name, color, size = 20, strokeWidth = 2 }: { name: IconName; color: string; size?: number; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" {...HIDDEN}>
      <Path d={ICON_PATHS[name]} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** The small filled triangle used for up/down changes. */
export function Tri({ up, color, size = 10 }: { up: boolean; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 12 12" {...HIDDEN}>
      <Polygon points={up ? '6,2 11,10 1,10' : '6,10 11,2 1,2'} fill={color} />
    </Svg>
  );
}
