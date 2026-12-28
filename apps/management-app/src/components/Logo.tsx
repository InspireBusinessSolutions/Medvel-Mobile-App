import { Image } from 'expo-image';

/** The MedVel DNA mark, centred in a size × size box. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <Image
      source={require('../../assets/images/logo-dna.png')}
      style={{ width: size, height: size }}
      contentFit="contain"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
