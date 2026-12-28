import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/theme';

/**
 * Skeleton loaders: grey shapes in the layout of what is coming, gently
 * pulsing, instead of a spinner and "Loading…". Still (no pulse) when the
 * phone asks for reduced motion. One pulse drives every bone on the screen.
 */

const Pulse = createContext<Animated.Value | number>(1);

function SkeletonGroup({ children, label, style }: { children: ReactNode; label: string; style?: StyleProp<ViewStyle> }) {
  const [value] = useState(() => new Animated.Value(1));
  const [still, setStill] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => active && setStill(on))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: 0.45, duration: 750, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(value, { toValue: 1, duration: 750, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [still, value]);

  return (
    <View style={style} accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite">
      <Pulse.Provider value={still ? 1 : value}>{children}</Pulse.Provider>
    </View>
  );
}

/** One grey shape. */
export function Bone({ w = '100%', h = 12, r = 6, style }: { w?: DimensionValue; h?: number; r?: number; style?: StyleProp<ViewStyle> }) {
  const opacity = useContext(Pulse);
  return <Animated.View style={[{ width: w, height: h, borderRadius: r, backgroundColor: colors.border, opacity }, style]} />;
}

function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[st.card, style]}>{children}</View>;
}

/** A list of rows: label on the left, value on the right. */
function Rows({ n = 5, avatar = false }: { n?: number; avatar?: boolean }) {
  return (
    <Card style={{ gap: 0, paddingVertical: 6 }}>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={[st.row, i > 0 && st.divider]}>
          {avatar ? <Bone w={36} h={36} r={18} /> : null}
          <View style={{ flex: 1, gap: 7 }}>
            <Bone w={`${55 + ((i * 17) % 30)}%`} h={12} />
            <Bone w="35%" h={10} />
          </View>
          <Bone w={56} h={14} />
        </View>
      ))}
    </Card>
  );
}

export type SkeletonVariant = 'home' | 'figure' | 'report' | 'list' | 'people' | 'settings' | 'details' | 'tile';

/** The skeleton for a kind of screen. `label` is read out by screen readers. */
export function Skeleton({ variant = 'report', label = 'Loading' }: { variant?: SkeletonVariant; label?: string }) {
  return (
    <SkeletonGroup label={label} style={{ gap: 12 }}>
      {variant === 'home' ? (
        <>
          <Card style={{ gap: 12, paddingVertical: 20 }}>
            <Bone w="30%" h={10} />
            <Bone w="55%" h={30} r={8} />
            <Bone w="100%" h={8} r={4} />
          </Card>
          <View style={st.grid}>
            {Array.from({ length: 4 }, (_, i) => (
              <Card key={i} style={st.tile}>
                <Bone w={32} h={32} r={10} />
                <Bone w="60%" h={10} />
                <Bone w="45%" h={20} r={6} />
              </Card>
            ))}
          </View>
          <Card style={{ gap: 10 }}>
            <Bone w="40%" h={12} />
            <Bone w="100%" h={10} />
            <Bone w="80%" h={10} />
          </Card>
        </>
      ) : variant === 'figure' || variant === 'report' ? (
        <>
          <Card style={{ gap: 10 }}>
            <Bone w="35%" h={10} />
            <Bone w="50%" h={28} r={8} />
            <Bone w="25%" h={16} r={8} />
          </Card>
          <Card style={{ gap: 8 }}>
            <Bone w="40%" h={12} />
            <View style={st.chart}>
              {[45, 70, 55, 85, 60, 95, 75].map((h, i) => (
                <Bone key={i} w={18} h={h} r={5} />
              ))}
            </View>
          </Card>
          <Rows n={4} />
        </>
      ) : variant === 'people' ? (
        <Rows n={6} avatar />
      ) : variant === 'settings' ? (
        <>
          <Rows n={3} />
          <Rows n={4} />
        </>
      ) : variant === 'details' ? (
        <>
          <Card style={{ gap: 10 }}>
            <Bone w="30%" h={10} />
            <Bone w="45%" h={28} r={8} />
            <Bone w="60%" h={12} />
          </Card>
          <Rows n={4} />
          <Rows n={5} />
        </>
      ) : variant === 'tile' ? (
        <View style={{ gap: 8 }}>
          <Bone w="45%" h={12} />
          <Bone w="100%" h={8} r={4} />
          <Bone w="70%" h={10} />
        </View>
      ) : (
        <Rows n={6} />
      )}
    </SkeletonGroup>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexBasis: '47%', flexGrow: 1, gap: 10 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 100, paddingTop: 6 },
});
