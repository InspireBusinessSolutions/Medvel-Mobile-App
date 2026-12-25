import type { ReactNode } from 'react';
import { Modal, Pressable, RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TopBar } from '@/components/TopBar';
import { DarkHeader, Icon, LoadError, Updated, page, type IconName } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import type { CachedLoad } from '@/data/useCachedLoad';
import { useSession } from '@/session/SessionProvider';
import { colors, font, palette, sev, type Sev } from '@/theme';

/**
 * Building blocks of the prototype's working-day screens (ER, OT, OPD,
 * discharges, results, performance, calendar). Class names in comments are
 * the prototype's.
 */

/** A pushed screen: app bar, dark header, then the light body with a saved copy, pull to reload and errors. */
export function WorkScreen<T>({ title, subtitle, extra, right, load, label, tab, children }: { title: string; subtitle?: string | null; extra?: ReactNode; right?: ReactNode; load: CachedLoad<T>; label: string; tab?: boolean; children: (data: T) => ReactNode }) {
  const { status } = useSession();
  return (
    <SafeAreaView style={page.screen} edges={['top']}>
      <TopBar />
      <DarkHeader back={!tab} title={title} subtitle={subtitle} extra={extra} right={right} />
      <View style={page.body}>
      <ScrollView style={page.fill} contentContainerStyle={[page.content, { gap: 10 }]} refreshControl={<RefreshControl refreshing={load.pulling} onRefresh={() => load.reload(true)} tintColor={colors.brand} />}>
        {load.loading && load.data == null ? (
          <Skeleton variant="list" label={`Loading ${label}`} />
        ) : load.data != null ? (
          <>
            {load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData /> : null}
            {children(load.data)}
            <View style={{ alignItems: 'center', marginTop: 4 }}>
              <Updated at={load.updatedAt} offline={load.fromCache && status === 'offline'} />
            </View>
          </>
        ) : load.error ? (
          <LoadError error={load.error} onRetry={() => void load.reload()} hasData={false} />
        ) : null}
      </ScrollView>
      </View>
    </SafeAreaView>
  );
}

/** `.sec` outside a card (margin 6px 2px 0). */
export function Sec({ children, right, style }: { children: string; right?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[w.secRow, style]}>
      <Text style={w.sec} accessibilityRole="header">
        {children}
      </Text>
      {right ? <Text style={w.secRight}>{right}</Text> : null}
    </View>
  );
}

/** `.sec` inside a card. */
export function CardSec({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View style={w.cardSecRow}>
      <Text style={w.sec} accessibilityRole="header">
        {children}
      </Text>
      {typeof right === 'string' ? <Text style={w.secRight}>{right}</Text> : right}
    </View>
  );
}

/** `.card` with `padding:4px 6px`, for lists of rows. */
export function ListCard({ children }: { children: ReactNode }) {
  return <View style={w.listCard}>{children}</View>;
}

/** `.card` */
export function PCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[w.card, style]}>{children}</View>;
}

/** `.empty` */
export function Empty({ children }: { children: string }) {
  return <Text style={w.empty}>{children}</Text>;
}

export type ChipTone = Sev | '';

/** `.pc2`: small status chip. */
export function Pc2({ children, tone = '' }: { children: string; tone?: ChipTone }) {
  const [bg, fg] = tone ? (tone === 'a' ? [sev.a[0], '#b45309'] : sev[tone]) : [colors.subtle, '#475569'];
  return (
    <View style={[w.pc2, { backgroundColor: bg }]}>
      <Text style={[w.pc2Text, { color: fg }]} numberOfLines={1}>
        {children}
      </Text>
    </View>
  );
}

/** `.qrow`: token, name with age/sex, a line, chips, and a time on the right. */
export function QRow({ tok, tokBg, tokColor, icon, title, meta, line, chips, right, rightStrong, rightColor, onPress, dim, last, label }: {
  tok?: string;
  tokBg?: string;
  tokColor?: string;
  icon?: IconName;
  title: string;
  meta?: string | null;
  line?: string | null;
  chips?: { text: string; tone?: ChipTone }[];
  right?: string | null;
  rightStrong?: boolean;
  rightColor?: string;
  onPress?: () => void;
  dim?: boolean;
  last?: boolean;
  label?: string;
}) {
  const body = (
    <>
      <View style={[w.tok, tokBg ? { backgroundColor: tokBg } : null]}>
        {icon ? <Icon name={icon} color={tokColor ?? colors.brand} size={18} /> : <Text style={[w.tokText, tokColor ? { color: tokColor } : null]}>{tok ?? ''}</Text>}
      </View>
      <View style={w.qm}>
        <Text style={w.qmTitle} numberOfLines={2}>
          {title}
          {meta ? <Text style={w.qmMeta}>{`  ${meta}`}</Text> : null}
        </Text>
        {line ? (
          <Text style={w.qmLine} numberOfLines={2}>
            {line}
          </Text>
        ) : null}
        {chips?.length ? (
          <View style={w.pchips}>
            {chips.map((c, i) => (
              <Pc2 key={`${c.text}-${i}`} tone={c.tone}>
                {c.text}
              </Pc2>
            ))}
          </View>
        ) : null}
      </View>
      {right ? <Text style={[w.trn, rightStrong && w.trnStrong, rightColor ? { color: rightColor } : null]}>{right}</Text> : null}
    </>
  );
  const style = [w.qrow, last && { borderBottomWidth: 0 }, dim && { opacity: 0.5 }];
  if (!onPress) return <View style={style}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [...style, pressed && { backgroundColor: palette.ink50 }]}>
      {body}
    </Pressable>
  );
}

/** `.kq` (2 columns, grey) or `.kq3` (3 columns, white with border). */
export function Kq({ items, cols = 2 }: { items: { label: string; value: string; em?: string | null; emColor?: string }[]; cols?: 2 | 3 }) {
  return (
    <View style={w.kq}>
      {items.map((it) => (
        <View key={it.label} style={[cols === 3 ? w.kq3Cell : w.kqCell, { width: cols === 3 ? '31.8%' : '48.5%' }]} accessible accessibilityLabel={`${it.label}: ${it.value}${it.em ? `, ${it.em}` : ''}`}>
          <Text style={cols === 3 ? w.kq3Label : w.kqLabel}>{it.label}</Text>
          <Text style={cols === 3 ? w.kq3Value : w.kqValue} numberOfLines={1} adjustsFontSizeToFit>
            {it.value}
            {it.em && cols === 2 ? <Text style={[w.kqEm, { color: it.emColor ?? colors.muted }]}>{`  ${it.em}`}</Text> : null}
          </Text>
        </View>
      ))}
    </View>
  );
}

export type CheckState = 'ok' | 'wait' | 'blk' | 'na';
const CI: Record<CheckState, [string, string, string]> = {
  ok: [palette.tealSoft, colors.brand, '✓'],
  wait: [colors.infoSoft, colors.info, '…'],
  blk: [colors.dangerSoft, colors.danger, '!'],
  na: [colors.subtle, colors.faint, '–'],
};

/** `.ck2`: one step with a round state mark. */
export function CheckRow({ state, title, sub, last }: { state: CheckState; title: string; sub?: string | null; last?: boolean }) {
  const [bg, fg, mark] = CI[state];
  return (
    <View style={[w.ck2, last && { borderBottomWidth: 0 }]} accessible accessibilityLabel={`${title}: ${state === 'ok' ? 'done' : state === 'blk' ? 'blocked' : 'not done'}`}>
      <View style={[w.ci, { backgroundColor: bg }]}>
        <Text style={[w.ciText, { color: fg }]}>{mark}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={w.cx}>{title}</Text>
        {sub ? <Text style={w.cxSub}>{sub}</Text> : null}
      </View>
    </View>
  );
}

/** `.stepz`: one bar per step. */
export function Stepz({ states }: { states: CheckState[] }) {
  const c: Record<CheckState, string> = { ok: colors.brandBright, wait: '#60a5fa', blk: '#ef4444', na: colors.border };
  return (
    <View style={w.stepz}>
      {states.map((s, i) => (
        <View key={i} style={[w.stepzBar, { backgroundColor: c[s] }]} />
      ))}
    </View>
  );
}

/** `.amt`: label and amount; `total` draws the heavy top rule. */
export function Amt({ label, value, total, color }: { label: string; value: string; total?: boolean; color?: string }) {
  return (
    <View style={[w.amt, total && w.amtTot]}>
      <Text style={[w.amtLabel, total && w.amtTotText]}>{label}</Text>
      <Text style={[w.amtValue, total && w.amtTotText, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

/** Change against the comparison, as the prototype's dlt(): small numbers as ±n, larger as ±%. `low` means lower is better. */
export function delta(c: number | null, p: number | null, low?: boolean): { text: string; tone: 'up' | 'dn' | 'fl' } | null {
  if (c == null || p == null) return null;
  const d = c - p;
  if (Math.abs(d) < 1e-9) return { text: 'same', tone: 'fl' };
  const good = d > 0 !== Boolean(low);
  const round = (n: number) => (Number.isInteger(n) ? n.toLocaleString('en-IN') : String(Number(n.toFixed(1))));
  const text = Math.abs(p) < 20 || p === 0 ? `${d > 0 ? '+' : '−'}${round(Math.abs(d))}` : `${d > 0 ? '+' : '−'}${Math.abs(Math.round((d / p) * 100))}%`;
  return { text, tone: good ? 'up' : 'dn' };
}
export const DELTA_COLOR = { up: colors.brand, dn: colors.danger, fl: colors.muted } as const;

/** `.mrow`: a figure with its change underneath. */
export function MRow({ name, sub, value, d }: { name: string; sub?: string; value: string; d: ReturnType<typeof delta> }) {
  return (
    <View style={w.mrow} accessible accessibilityLabel={`${name}: ${value}${d ? `, ${d.text}` : ''}`}>
      <View style={{ flex: 1 }}>
        <Text style={w.mrowName}>{name}</Text>
        {sub ? <Text style={w.mrowSub}>{sub}</Text> : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={w.mvB}>{value}</Text>
        {d ? <Text style={[w.mvEm, { color: DELTA_COLOR[d.tone] }]}>{d.text}</Text> : null}
      </View>
    </View>
  );
}

/** `.seg5`: segmented control on the dark header. */
export function Seg<K extends string>({ options, value, onChange, label }: { options: [K, string][]; value: K; onChange: (k: K) => void; label: string }) {
  return (
    <View style={w.seg} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map(([k, l]) => (
        <Pressable key={k} onPress={() => onChange(k)} accessibilityRole="radio" accessibilityState={{ selected: k === value }} style={[w.segBtn, k === value && w.segOn]}>
          <Text style={[w.segText, k === value && w.segTextOn]}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** `.mchip` */
export function MChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[w.mchip, on && w.mchipOn]}>
      <Text style={[w.mchipText, on && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

/** `.pill` on the dark header (status, Today…). */
export function DarkPill({ label, icon, onPress, light, style }: { label: string; icon?: IconName; onPress: () => void; light?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [w.pill, light && w.pillLight, style, pressed && { opacity: 0.85 }]}>
      {icon ? <Icon name={icon} color={light ? colors.brandDark : '#fff'} size={16} /> : null}
      <Text style={[w.pillText, light && { color: colors.brandDark }]}>{label}</Text>
    </Pressable>
  );
}

export const w = StyleSheet.create({
  secRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6, marginHorizontal: 2 },
  cardSecRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  sec: { fontSize: 12, fontWeight: '600', letterSpacing: 0.72, color: colors.muted },
  secRight: { fontSize: 12, fontWeight: '500', color: colors.muted },
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 14 },
  listCard: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 18, paddingVertical: 4, paddingHorizontal: 6 },
  empty: { padding: 24, textAlign: 'center', color: colors.muted, fontSize: 14 },
  pc2: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  pc2Text: { fontSize: 11, fontWeight: '700' },
  pchips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 },
  qrow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: colors.divider, borderRadius: 0 },
  tok: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  tokText: { fontFamily: font.display, fontSize: 15, fontWeight: '700', color: colors.brand },
  qm: { flex: 1, minWidth: 0 },
  qmTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  qmMeta: { fontSize: 12.5, fontWeight: '500', color: colors.muted },
  qmLine: { fontSize: 12, color: colors.muted, marginTop: 1 },
  trn: { fontSize: 12, color: colors.muted, textAlign: 'right' },
  trnStrong: { fontWeight: '700', color: colors.text },
  kq: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  kqCell: { backgroundColor: colors.subtle, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  kqLabel: { fontSize: 11.5, color: colors.muted },
  kqValue: { fontFamily: font.display, fontSize: 20, lineHeight: 26, fontWeight: '700', color: colors.text },
  kqEm: { fontFamily: 'inter', fontSize: 11.5, fontWeight: '700' },
  kq3Cell: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 10 },
  kq3Label: { fontSize: 11, lineHeight: 14, color: colors.muted },
  kq3Value: { fontFamily: font.display, fontSize: 19, lineHeight: 24, fontWeight: '700', color: colors.text },
  ck2: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 10, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: colors.divider },
  ci: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  ciText: { fontSize: 13, fontWeight: '700' },
  cx: { fontSize: 13.5, color: colors.text },
  cxSub: { fontSize: 12, color: colors.muted, marginTop: 1 },
  stepz: { flexDirection: 'row', gap: 4, marginTop: 4, marginBottom: 2 },
  stepzBar: { flex: 1, height: 6, borderRadius: 3 },
  amt: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 9, paddingHorizontal: 2, borderBottomWidth: 1, borderBottomColor: colors.divider },
  amtTot: { borderBottomWidth: 0, borderTopWidth: 2, borderTopColor: colors.text, marginTop: 4 },
  amtLabel: { flex: 1, fontSize: 13.5, color: colors.text },
  amtValue: { fontSize: 13.5, fontWeight: '700', color: colors.text },
  amtTotText: { fontSize: 15, fontWeight: '700' },
  mrow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40, paddingVertical: 6, paddingHorizontal: 4 },
  mrowName: { fontSize: 13.5, color: colors.text },
  mrowSub: { fontSize: 12, color: colors.muted },
  mvB: { fontSize: 14, fontWeight: '700', color: colors.text },
  mvEm: { fontSize: 11.5, fontWeight: '700' },
  seg: { flexDirection: 'row', backgroundColor: colors.brandDarkRaised, borderRadius: 12, padding: 3, gap: 2 },
  segBtn: { flex: 1, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#fff' },
  segText: { fontSize: 12.5, fontWeight: '600', color: colors.onDarkSoft },
  segTextOn: { color: colors.text },
  mchip: { height: 32, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.inputBorder, backgroundColor: '#fff', justifyContent: 'center' },
  mchipOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  mchipText: { fontSize: 12.5, fontWeight: '600', color: colors.label },
  pill: { height: 36, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: colors.brandBorder, backgroundColor: colors.brandDarkRaised, borderRadius: 999 },
  pillLight: { backgroundColor: '#fff', borderColor: '#fff', justifyContent: 'center' },
  pillText: { fontSize: 13, fontWeight: '600', color: '#fff' },
});

/** `ovw()`: bottom sheet with a grab bar, a Space Grotesk title and "Done". */
export function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {/* The dimmed backdrop closes the sheet; it sits behind the sheet, not around it, so buttons are not nested in a button. */}
      <View style={sh.ov}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        <View style={sh.sheet} accessibilityViewIsModal>
          <View style={sh.grab} />
          <View style={sh.head}>
            <Text style={sh.title} accessibilityRole="header" numberOfLines={2}>
              {title}
            </Text>
            <Pressable onPress={onClose} accessibilityRole="button" hitSlop={8} style={{ padding: 8 }}>
              <Text style={sh.done}>Done</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={sh.body}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** `.pl`: small caps label inside a sheet. */
export function SheetLabel({ children }: { children: string }) {
  return <Text style={sh.pl}>{children}</Text>;
}

/** `.sbtn` (and `.sbtn.pri`) */
export function SmallButton({ label, accessibilityLabel, onPress, primary, icon }: { label: string; accessibilityLabel?: string; onPress: () => void; primary?: boolean; icon?: IconName }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => [sh.sbtn, primary && sh.sbtnPri, pressed && { opacity: 0.85 }]}>
      {icon ? <Icon name={icon} size={16} color={primary ? '#fff' : colors.text} /> : null}
      <Text style={[sh.sbtnText, primary && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

const sh = StyleSheet.create({
  ov: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.45)' },
  sheet: { maxHeight: '88%', backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  grab: { width: 40, height: 5, borderRadius: 3, backgroundColor: palette.ink300, alignSelf: 'center', marginTop: 8, marginBottom: 4 },
  head: { paddingTop: 6, paddingHorizontal: 16, paddingBottom: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontFamily: font.display, fontSize: 17, fontWeight: '700', color: colors.text },
  done: { color: colors.brand, fontWeight: '600', fontSize: 14 },
  body: { paddingHorizontal: 16, paddingBottom: 32 },
  pl: { fontSize: 11.5, fontWeight: '600', letterSpacing: 0.69, color: colors.muted, marginTop: 14, marginBottom: 8 },
  sbtn: { height: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.inputBorder, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 6 },
  sbtnPri: { backgroundColor: colors.brand, borderColor: colors.brand },
  sbtnText: { fontSize: 13, fontWeight: '600', color: colors.text },
});
