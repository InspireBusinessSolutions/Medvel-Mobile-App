import { View } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';

import { colors, font } from '@/theme';

/**
 * The prototype's `chart()`: a line with labelled points, an optional shaded
 * normal band and an optional dashed red threshold. Drawn in a 320-wide box
 * and scaled to the card's width.
 */
export function TrendChart({ values, labels, color = colors.brand, band, threshold, thresholdLabel, height = 130, label, format }: { values: number[]; labels: string[]; color?: string; band?: [number, number] | null; threshold?: number; thresholdLabel?: string; height?: number; label: string; format?: (v: number) => string }) {
  if (!values.length) return null;
  const W = 320;
  const H = height;
  const pl = 28;
  const pr = 24;
  const pt = 22;
  const pb = 22;
  const all = values.concat(band ?? [], threshold != null ? [threshold] : []);
  let mn = Math.min(...all);
  let mx = Math.max(...all);
  if (mn === mx) {
    mn -= 1;
    mx += 1;
  }
  const pad = (mx - mn) * 0.15;
  mn -= pad;
  mx += pad;
  const x = (i: number) => pl + (values.length === 1 ? (W - pl - pr) / 2 : (i * (W - pl - pr)) / (values.length - 1));
  const y = (v: number) => pt + (H - pt - pb) * (1 - (v - mn) / (mx - mn));
  const fmt = format ?? ((v: number) => (Math.abs(v) >= 100 ? String(Math.round(v)) : String(Number(v.toFixed(2)))));
  // Many points (a month by day): label only the highest and the last value, thin the axis to about 6 labels, smaller dots.
  const many = values.length > 12;
  const peak = values.indexOf(Math.max(...values));
  const showValue = (i: number) => !many || i === values.length - 1 || i === peak;
  const step = many ? Math.ceil(values.length / 6) : 1;
  const showLabel = (i: number) => !many || i % step === 0 || i === values.length - 1;
  return (
    <View style={{ width: '100%', aspectRatio: W / H }} accessible accessibilityLabel={`${label}: ${values.map(fmt).join(', ')}`}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
        {band ? <Rect x={pl} y={y(band[1])} width={W - pl - pr} height={Math.max(0, y(band[0]) - y(band[1]))} fill={colors.brandSoft} opacity={0.7} /> : null}
        {threshold != null ? (
          <>
            <Line x1={pl} x2={W - pr} y1={y(threshold)} y2={y(threshold)} stroke="#ef4444" strokeDasharray="4 4" />
            {thresholdLabel ? (
              <SvgText x={pl + 2} y={y(threshold) - 4} fontSize={10} fill={colors.danger} fontFamily={font.inter[500]}>
                {thresholdLabel}
              </SvgText>
            ) : null}
          </>
        ) : null}
        {values.length > 1 ? <Polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" /> : null}
        {values.map((v, i) => !showValue(i) ? null : (
          <SvgText key={`v${i}`} x={x(i)} y={y(v) - 9} fontSize={11} textAnchor="middle" fill={colors.text} fontFamily={font.inter[700]}>
            {fmt(v)}
          </SvgText>
        ))}
        {values.map((v, i) => (
          <Circle key={`c${i}`} cx={x(i)} cy={y(v)} r={many ? 2.5 : 4} fill="#fff" stroke={color} strokeWidth={many ? 2 : 2.5} />
        ))}
        {labels.map((l, i) =>
          i < values.length && showLabel(i) ? (
            <SvgText key={`l${i}`} x={x(i)} y={H - 5} fontSize={10} textAnchor="middle" fill={colors.muted} fontFamily={font.inter[400]}>
              {l}
            </SvgText>
          ) : null,
        )}
      </Svg>
    </View>
  );
}

/** "3.5–5.1", "3.5 - 5.1 mmol/L", "70 to 100" → [low, high]; anything else → null. */
export function parseRange(range: string | null | undefined): [number, number] | null {
  const m = range?.match(/(-?\d+(?:\.\d+)?)\s*(?:-|–|—|to)\s*(-?\d+(?:\.\d+)?)/i);
  if (!m) return null;
  const lo = Number(m[1]);
  const hi = Number(m[2]);
  return Number.isFinite(lo) && Number.isFinite(hi) && hi > lo ? [lo, hi] : null;
}
