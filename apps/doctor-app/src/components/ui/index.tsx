import { router } from 'expo-router';
import { HOME } from '@/lib/work';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ApiError } from '@/api/client';
import { colors, floatShadow, font, palette, radius, sev, type Sev } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export { Icon, Tri, type IconName } from './Icon';
export { Text, TextInput } from './Text';

// ---------- Surfaces ----------

/** `.card`: white, 1px #e5eaf0 border, radius 18, padding 16. `tone` adds the coloured left edge. */
export function Card({ children, style, onPress, accessibilityLabel, tone }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string; tone?: 'critical' | 'warn' }) {
  const toneStyle = tone === 'critical' ? st.critical : tone === 'warn' ? st.warn : null;
  if (!onPress) return <View style={[st.card, toneStyle, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => [st.card, toneStyle, style, pressed && st.pressed]}>
      {children}
    </Pressable>
  );
}

/** `.sec`: the small uppercase label at the top of a card, or above one. */
export function SectionTitle({ children, right, inCard }: { children: ReactNode; right?: ReactNode; inCard?: boolean }) {
  return (
    <View style={[st.sectionRow, inCard ? st.sectionInCard : st.sectionOutside]}>
      <Text style={st.section} accessibilityRole="header">
        {children}
      </Text>
      {typeof right === 'string' ? <Text style={st.sectionRight}>{right}</Text> : right}
    </View>
  );
}

/** `.grp`: a white rounded group of rows (settings, notifications). */
export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[st.group, style]}>{children}</View>;
}

/** `.sl`: label above a Group. */
export function GroupLabel({ children }: { children: string }) {
  return (
    <Text style={st.groupLabel} accessibilityRole="header">
      {children.toUpperCase()}
    </Text>
  );
}

// ---------- Pills, tags, badges ----------

type PillTone = 'neutral' | 'critical' | 'warn' | 'info' | 'good' | 'brand' | 'violet';
const TONE_SEV: Record<PillTone, Sev> = { neutral: 'n', critical: 'r', warn: 'a', info: 'b', good: 'g', brand: 'g', violet: 'v' };

/** `.pc2`: 11px bold rounded chip. */
export function Pill({ children, tone = 'neutral', onDark }: { children: ReactNode; tone?: PillTone; onDark?: 'muted' | 'accent' }) {
  const [bg, fg] = onDark ? [colors.brandDarkRaised, onDark === 'accent' ? colors.accent : colors.onDarkSoft] : sev[TONE_SEV[tone]];
  const fgFinal = tone === 'warn' && !onDark ? colors.warnDeep : fg;
  return (
    <View style={[st.pill, { backgroundColor: bg }]}>
      <Text style={[st.pillText, { color: fgFinal }]} numberOfLines={1}>
        {children}
      </Text>
    </View>
  );
}

/** `.algy`: the red allergy pill in patient headers. */
export function AllergyPill({ children }: { children: string }) {
  return (
    <View style={st.allergy} accessibilityRole="alert">
      <Icon name="warn" color={colors.danger} size={13} />
      <Text style={st.allergyText} numberOfLines={2}>
        {children}
      </Text>
    </View>
  );
}

/** `.nws`: a 42px round score badge with a tiny label (NEWS, DAY…). */
export function ScoreBadge({ value, label, tone }: { value: string | number; label: string; tone: 'g' | 'a' | 'r' | 'v' }) {
  const [bg, fg] = tone === 'a' ? [colors.warnSoft, colors.warnDeep] : sev[tone];
  return (
    <View style={[st.score, { backgroundColor: bg }]} accessible accessibilityLabel={`${label} ${value}`}>
      <Text style={[st.scoreValue, { color: fg }]}>{value}</Text>
      <Text style={[st.scoreLabel, { color: fg }]}>{label}</Text>
    </View>
  );
}

/** Orange count bubble (bell badge, "Needs you now" count). */
export function CountBadge({ n, ring }: { n: number; ring?: string }) {
  if (!n) return null;
  return (
    <View style={[st.badge, ring ? { borderWidth: 2, borderColor: ring } : null]}>
      <Text style={st.badgeText}>{n > 99 ? '99+' : n}</Text>
    </View>
  );
}

// ---------- Headers and chips ----------

/**
 * `.dhd`: the dark rounded header under the app bar. With `back` it shows the
 * round back button; `extra` goes below the title row (pills, chips, tabs).
 */
export function DarkHeader({ title, subtitle, back, onBack, right, extra }: { title: string; subtitle?: string | null; back?: boolean; onBack?: () => void; right?: ReactNode; extra?: ReactNode }) {
  return (
    <View style={st.dhd}>
      <View style={st.dhdRow}>
        {back ? (
          <Pressable onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace(HOME)))} accessibilityRole="button" accessibilityLabel="Back" style={st.roundBtn} hitSlop={6}>
            <Icon name="left" color="#fff" />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={st.dtitle} accessibilityRole="header" numberOfLines={2}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={st.dsub} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
      {extra}
    </View>
  );
}

/** `.ib`: 40px round button on dark. */
export function RoundButton({ icon, label, onPress, children }: { icon: IconName; label: string; onPress: () => void; children?: ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [st.roundBtn, pressed && { backgroundColor: colors.brandDarkHover }]} hitSlop={4}>
      <Icon name={icon} color="#fff" size={19} />
      {children}
    </Pressable>
  );
}

/** `.chip`: filter chip on a dark header. */
export function Chip({ label, on, onPress, count }: { label: string; on: boolean; onPress: () => void; count?: number }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[st.chip, on && st.chipOn]}>
      <Text style={[st.chipText, on && st.chipTextOn]} numberOfLines={1}>
        {label}
      </Text>
      {count ? (
        <View style={[st.chipCount, { backgroundColor: on ? colors.brand : colors.badge }]}>
          <Text style={st.chipCountText}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** A horizontal strip of chips (`.hs`), bleeding to the header's edges. */
export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -14 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 14 }}>
      {children}
    </ScrollView>
  );
}

/** `.ch2`: chip on a light background. */
export function LightChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[st.ch2, on && st.ch2On]}>
      <Text style={[st.ch2Text, on && st.ch2TextOn]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

// ---------- Rows ----------

/** `.nf` / `.ar`: icon tile, bold title, small line, optional tags; unread rows are tinted. */
export function ListRow({ icon, tone = 'n', title, time, body, tags, unread, onPress, action, chevron, first }: { icon: IconName; tone?: Sev; title: string; time?: string; body?: string | null; tags?: ReactNode; unread?: boolean; onPress?: () => void; action?: { label: string; onPress: () => void }; chevron?: boolean; first?: boolean }) {
  const [bg, fg] = sev[tone];
  const inner = (
    <>
      <View style={[st.rowIcon, { backgroundColor: bg }]}>
        <Icon name={icon} color={fg} size={18} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={st.rowTop}>
          <Text style={st.rowTitle} numberOfLines={2}>
            {title}
          </Text>
          {time ? <Text style={st.rowTime}>{time}</Text> : null}
        </View>
        {body ? <Text style={st.rowBody}>{body}</Text> : null}
        {tags ? <View style={st.rowTags}>{tags}</View> : null}
        {action ? <Pressable onPress={action.onPress} accessibilityRole="button" accessibilityLabel={action.label} style={({ pressed }) => [st.rowAction, pressed && { opacity: 0.65 }]}><Text style={st.rowActionText}>{action.label}</Text></Pressable> : null}
      </View>
      {chevron ? <Icon name="right" color={colors.faint} size={16} /> : null}
      {unread ? <View style={st.dot} /> : null}
    </>
  );
  const style = [st.row, first && { borderTopWidth: 0 }, unread && st.rowUnread, unread && { paddingRight: 30 }];
  if (!onPress) return <View style={style}>{inner}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={[title, body].filter(Boolean).join('. ')} style={({ pressed }) => [...style, pressed && { backgroundColor: colors.hover }]}>
      {inner}
    </Pressable>
  );
}

/** `.it`: settings row with a coloured icon tile. */
export function SettingRow({ icon, tone = 'n', label, detail, value, onPress, danger, last }: { icon: IconName; tone?: Sev; label: string; detail?: string | null; value?: string; onPress?: () => void; danger?: boolean; last?: boolean }) {
  const [bg, fg] = sev[tone];
  const inner = (
    <>
      <View style={[st.setIcon, { backgroundColor: bg }]}>
        <Icon name={icon} color={fg} size={18} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[st.setLabel, danger && { color: colors.danger }]}>{label}</Text>
        {detail ? <Text style={st.setDetail}>{detail}</Text> : null}
      </View>
      {value ? <Text style={st.setValue}>{value}</Text> : null}
      {onPress ? <Icon name="right" color={colors.faint} size={16} /> : null}
    </>
  );
  const style = [st.setRow, last && { borderBottomWidth: 0 }];
  if (!onPress) return <View style={style}>{inner}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [...style, pressed && { backgroundColor: colors.hover }]}>
      {inner}
    </Pressable>
  );
}

/** `.warnb`: tinted message box with an icon. */
export function Notice({ tone, icon, title, children, onPress }: { tone: 'r' | 'a' | 'b' | 'g'; icon?: IconName; title?: string; children?: ReactNode; onPress?: () => void }) {
  const box = NOTICE[tone];
  const content = (
    <>
      <Icon name={icon ?? (tone === 'g' ? 'check' : tone === 'b' ? 'info' : 'warn')} color={box.icon} size={19} />
      <View style={{ flex: 1, gap: 1 }}>
        {title ? <Text style={[st.noticeTitle, { color: box.fg }]}>{title}</Text> : null}
        {typeof children === 'string' ? <Text style={[st.noticeText, { color: box.fg }]}>{children}</Text> : children}
      </View>
    </>
  );
  const style = [st.notice, { backgroundColor: box.bg, borderColor: box.border ?? box.bg }];
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [...style, pressed && st.pressed]}>
      {content}
    </Pressable>
  );
}
const NOTICE = {
  r: { bg: colors.dangerSoft, fg: '#7f1d1d', icon: colors.danger, border: undefined },
  a: { bg: '#fff7ed', fg: colors.warnText, icon: colors.warn, border: colors.warnBorder },
  b: { bg: '#eff6ff', fg: colors.infoText, icon: colors.info, border: undefined },
  g: { bg: colors.brandPale, fg: '#134e4a', icon: colors.brand, border: '#99f6e4' },
} as const;

/** `.hint`: small grey explanation text. */
export function Hint({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <Text style={st.hint}>{children}</Text>
    </View>
  );
}

// ---------- States ----------

export function EmptyState({ icon = 'check', title, message }: { icon?: IconName; title: string; message?: string }) {
  return (
    <View style={st.empty}>
      <Icon name={icon} size={28} color={colors.faint} />
      <Text style={st.emptyTitle}>{title}</Text>
      {message ? <Text style={st.emptyText}>{message}</Text> : null}
    </View>
  );
}

/** A load that failed. With data already on screen this is a quiet line, otherwise a card with Try again. */
export function LoadError({ error, onRetry, hasData }: { error: Error; onRetry: () => void; hasData: boolean }) {
  const offline = error instanceof ApiError && (error.kind === 'network' || error.kind === 'timeout');
  const denied = error instanceof ApiError && error.kind === 'forbidden';
  const message = offline ? 'No connection. Showing what was last loaded on this phone.' : error.message;
  if (hasData) return offline ? null : <Text style={st.quietError}>{message}</Text>;
  return (
    <Card style={{ gap: 10 }}>
      <Text style={st.errorTitle}>{denied ? 'Not available to you' : offline ? 'No connection' : 'Could not load'}</Text>
      <Text style={st.errorText}>{offline ? 'Nothing saved on this phone yet. Try again when you are connected.' : message}</Text>
      {denied ? null : <Button label="Try again" size="small" onPress={onRetry} />}
    </Card>
  );
}

/** "10:45" from epoch ms (today), else "12/12 10:45". */
export function clock(at: number): string {
  const d = new Date(at);
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return new Date().toDateString() === d.toDateString() ? time : `${d.getDate()}/${d.getMonth() + 1} ${time}`;
}

/** "Updated 10:45" (DA-4: every list shows when it was last updated). */
export function Updated({ at, offline, onDark }: { at: number | null; offline?: boolean; onDark?: boolean }) {
  if (!at) return null;
  return <Text style={[st.updated, onDark && { color: colors.onDarkMuted }]}>{offline ? `Saved on this phone · ${clock(at)}` : `Updated ${clock(at)}`}</Text>;
}

// ---------- Buttons ----------

/**
 * `.cta` (primary, 50px), `.cta.ghost` (secondary) and `.sbtn` (size small).
 */
export function Button({ label, accessibilityLabel, onPress, kind = 'primary', size = 'large', disabled, busy, icon }: { label: string; accessibilityLabel?: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'danger'; size?: 'large' | 'small'; disabled?: boolean; busy?: boolean; icon?: IconName }) {
  const small = size === 'small';
  const bg = kind === 'primary' ? colors.brand : kind === 'danger' ? colors.danger : colors.card;
  const fg = kind === 'secondary' ? (small ? colors.text : colors.brandText) : '#fff';
  const border = kind === 'secondary' ? (small ? colors.inputBorder : '#99d5cc') : bg;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      style={({ pressed }) => [small ? st.sbtn : st.cta, { backgroundColor: bg, borderColor: border }, disabled && !busy && { backgroundColor: kind === 'secondary' ? colors.card : colors.faint, borderColor: kind === 'secondary' ? border : colors.faint }, pressed && { opacity: 0.85 }]}>
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={small ? 15 : 18} color={fg} /> : null}
          <Text style={[small ? st.sbtnText : st.ctaText, { color: fg }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export const st = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, borderWidth: 1, borderColor: colors.border },
  pressed: { opacity: 0.85 },
  critical: { borderLeftWidth: 4, borderLeftColor: colors.danger },
  warn: { borderLeftWidth: 4, borderLeftColor: colors.warn },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionInCard: { marginBottom: 10 },
  sectionOutside: { marginTop: 6, marginHorizontal: 2 },
  section: { fontSize: 12, fontWeight: '600', color: colors.muted, letterSpacing: 0.72, textTransform: 'uppercase', flexShrink: 1 },
  sectionRight: { fontSize: 12, fontWeight: '500', color: colors.muted },
  group: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden' },
  groupLabel: { fontSize: 11.5, fontWeight: '600', letterSpacing: 0.8, color: colors.muted, marginTop: 12, marginHorizontal: 4, marginBottom: 4 },
  pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, alignSelf: 'flex-start' },
  pillText: { fontSize: 11, fontWeight: '700' },
  allergy: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.dangerSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, flexShrink: 1 },
  allergyText: { fontSize: 12, fontWeight: '700', color: colors.danger, flexShrink: 1 },
  score: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  scoreValue: { fontFamily: font.display, fontSize: 17, lineHeight: 18, fontWeight: '700' },
  scoreLabel: { fontSize: 8.5, fontWeight: '700', letterSpacing: 0.34, marginTop: 1 },
  badge: { minWidth: 19, height: 19, paddingHorizontal: 5, borderRadius: 10, backgroundColor: colors.badge, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700', lineHeight: 14 },
  dhd: { backgroundColor: colors.brandDark, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14, gap: 12, borderBottomLeftRadius: 22, borderBottomRightRadius: 22, boxShadow: '0 6px 16px rgba(11, 59, 56, 0.18)', zIndex: 2 },
  dhdRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dtitle: { fontFamily: font.display, fontSize: 19, lineHeight: 23, fontWeight: '700', color: '#fff' },
  dsub: { fontSize: 12.5, fontWeight: '500', color: colors.onDarkMuted, marginTop: 1 },
  roundBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandDarkRaised, alignItems: 'center', justifyContent: 'center' },
  chip: { height: 34, paddingLeft: 12, paddingRight: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.brandBorder, backgroundColor: colors.brandDarkRaised, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipOn: { backgroundColor: palette.teal100, borderColor: palette.teal100 },
  chipText: { fontSize: 12.5, fontWeight: '600', color: '#fff' },
  chipTextOn: { color: colors.brandDark },
  chipCount: { borderRadius: 9, paddingHorizontal: 6, minWidth: 18, alignItems: 'center' },
  chipCountText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  ch2: { height: 36, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.inputBorder, backgroundColor: colors.card, justifyContent: 'center' },
  ch2On: { backgroundColor: colors.brand, borderColor: colors.brand },
  ch2Text: { fontSize: 13, fontWeight: '500', color: colors.text },
  ch2TextOn: { color: '#fff', fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12, paddingLeft: 14, paddingRight: 14, borderTopWidth: 1, borderTopColor: colors.divider },
  rowUnread: { backgroundColor: colors.brandPale },
  rowIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  rowTitle: { flex: 1, fontSize: 14, lineHeight: 18, fontWeight: '700', color: colors.text },
  rowTime: { fontSize: 11.5, color: colors.muted },
  rowBody: { fontSize: 12.5, lineHeight: 17.5, color: colors.muted },
  rowTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  rowAction: { alignSelf: 'flex-start', marginTop: 7, minHeight: 32, paddingHorizontal: 10, justifyContent: 'center', borderRadius: 9, borderWidth: 1, borderColor: colors.brandBorder, backgroundColor: colors.brandPale },
  rowActionText: { fontSize: 12, fontWeight: '700', color: colors.brandText },
  dot: { position: 'absolute', right: 13, top: 18, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.brand },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 14, minHeight: 56, borderBottomWidth: 1, borderBottomColor: colors.divider },
  setIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  setLabel: { fontSize: 14.5, fontWeight: '500', color: colors.text },
  setDetail: { fontSize: 12.5, color: colors.muted, marginTop: 1 },
  setValue: { fontSize: 13.5, fontWeight: '600', color: colors.brandText },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 14, padding: 12, borderWidth: 1 },
  noticeTitle: { fontSize: 13.5, fontWeight: '700', lineHeight: 19 },
  noticeText: { fontSize: 13, lineHeight: 19 },
  hint: { fontSize: 12.5, lineHeight: 18, color: colors.muted, paddingHorizontal: 6 },
  empty: { alignItems: 'center', padding: 24, gap: 6 },
  emptyTitle: { fontSize: 14.5, fontWeight: '600', color: colors.label, textAlign: 'center' },
  emptyText: { fontSize: 13, color: colors.muted, textAlign: 'center', lineHeight: 18 },
  quietError: { fontSize: 12, color: colors.danger },
  errorTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  errorText: { fontSize: 13.5, color: colors.muted, lineHeight: 19 },
  updated: { fontSize: 12, color: colors.muted },
  cta: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', height: 50, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1 },
  ctaText: { fontSize: 15.5, fontWeight: '700' },
  sbtn: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', height: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, alignSelf: 'flex-start' },
  sbtnText: { fontSize: 13, fontWeight: '600' },
  floating: floatShadow,
});


/**
 * Page body under a DarkHeader: it slides 22px under the header's rounded
 * bottom so the light background shows at the corners (prototype `.dbd`).
 */
export const page = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brandDark },
  // The light body slides 22px under the dark header's rounded corners. Wrap a ScrollView in a View with this
  // style (ScrollView itself: page.fill): with pull-to-refresh, react-native-web applies a ScrollView's margin twice.
  body: { flex: 1, backgroundColor: colors.bg, marginTop: -22, zIndex: 1 },
  fill: { flex: 1 },
  content: { paddingTop: 36, paddingHorizontal: 16, paddingBottom: 40, gap: 14 },
});
