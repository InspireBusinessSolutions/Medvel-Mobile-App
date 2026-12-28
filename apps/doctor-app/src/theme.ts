/**
 * Design tokens from the doctor-app prototype (doctor-prototype.html).
 * Dark surfaces are deep teal (#0b3b38) with raised #134944; actions are
 * teal-700 (#0f766e); text is slate. Key names are kept from the first build
 * so every screen picks the new look up from here.
 */
export const palette = {
  dark: '#0b3b38',
  darkRaised: '#134944',
  darkHover: '#1a5650',
  darkBorder: '#2d6560',
  onDarkMuted: '#a9ccc7',
  onDarkSoft: '#cfe5e1',
  accent: '#5eead4',
  teal700: '#0f766e',
  teal800: '#115e59',
  teal500: '#14b8a6',
  teal100: '#ccfbf1',
  tealSoft: '#ddf3ef',
  teal50: '#f0fdfa',
  ink900: '#0f172a',
  ink700: '#334155',
  ink600: '#475569',
  muted: '#5b6577',
  ink400: '#94a3b8',
  ink300: '#cbd5e1',
  ink100: '#f1f5f9',
  ink50: '#f8fafc',
};

export const colors = {
  /** Dark surfaces: headers, the app bar, the lock screen. */
  brandDark: palette.dark,
  brandDarkRaised: palette.darkRaised,
  brandDarkHover: palette.darkHover,
  brandBorder: palette.darkBorder,
  /** Primary actions and links. */
  brand: palette.teal700,
  brandPressed: palette.teal800,
  brandText: palette.teal700,
  brandBright: palette.teal500,
  brandSoft: palette.tealSoft,
  brandPale: palette.teal50,
  accent: palette.accent,
  onDark: '#ffffff',
  onDarkMuted: palette.onDarkMuted,
  onDarkSoft: palette.onDarkSoft,

  bg: '#f3f5f7',
  card: '#ffffff',
  border: '#e5eaf0',
  divider: '#eef2f6',
  inputBorder: '#d5dce4',
  subtle: palette.ink100,
  hover: palette.ink50,
  text: palette.ink900,
  label: palette.ink700,
  muted: palette.muted,
  faint: palette.ink400,

  danger: '#b91c1c',
  dangerSoft: '#fee2e2',
  dangerBorder: '#fecaca',
  warn: '#c2410c',
  warnDeep: '#b45309',
  warnSoft: '#ffedd5',
  warnBorder: '#fed7aa',
  warnText: '#7c2d12',
  warnOnDark: '#fdba74',
  badge: '#f97316',
  amberSoft: '#fef3c7',
  amberText: '#78350f',
  info: '#1d4ed8',
  infoSoft: '#e0eaff',
  infoText: '#1e3a8a',
  violet: '#6d28d9',
  violetSoft: '#ede9fe',
  violetText: '#4c1d95',
  good: palette.teal700,
  goodSoft: palette.tealSoft,
};

/** Severity colours, as the prototype's `sev` map: [background, foreground]. */
export type Sev = 'r' | 'a' | 'b' | 'g' | 'v' | 'n';
export const sev: Record<Sev, readonly [string, string]> = {
  r: [colors.dangerSoft, colors.danger],
  a: [colors.warnSoft, colors.warn],
  b: [colors.infoSoft, colors.info],
  g: [colors.goodSoft, colors.good],
  v: [colors.violetSoft, colors.violet],
  n: [colors.subtle, palette.ink600],
};

/** Sign-in background: linear-gradient(170deg, #0b3b38, #0f766e 55%, #14b8a6). */
export const authGradient = [palette.dark, palette.teal700, palette.teal500] as const;
export const authGradientStops = [0, 0.55, 1] as const;

/** Prototype radii: chips 10–12, cards 18, sheets 24. */
export const radius = { sm: 10, md: 12, lg: 18, xl: 24 };

/** Cards in the prototype are flat (border only); raised surfaces use these. */
export const cardShadow = {} as const;
export const floatShadow = { boxShadow: '0 10px 24px rgba(15, 23, 42, 0.12)' } as const;

/**
 * Font families. Text picks the face from fontWeight (see components/ui/Text);
 * set fontFamily: font.display for Space Grotesk headings and figures.
 */
export const font = {
  display: 'display',
  inter: {
    400: 'Inter_400Regular',
    500: 'Inter_500Medium',
    600: 'Inter_600SemiBold',
    700: 'Inter_700Bold',
  },
  grotesk: {
    500: 'SpaceGrotesk_500Medium',
    600: 'SpaceGrotesk_600SemiBold',
    700: 'SpaceGrotesk_700Bold',
  },
} as const;

/** Picks the font file for a family token and weight (unknown families pass through). */
export function fontFile(family: string | undefined, weight: string | number | undefined): string | undefined {
  const w = weight === 'bold' ? 700 : weight == null || weight === 'normal' ? 400 : Number(weight);
  if (family === font.display) return w >= 700 ? font.grotesk[700] : w >= 600 ? font.grotesk[600] : font.grotesk[500];
  if (family && family !== 'inter') return family;
  return w >= 700 ? font.inter[700] : w >= 600 ? font.inter[600] : w >= 500 ? font.inter[500] : font.inter[400];
}
