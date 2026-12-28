/**
 * App-wide settings. Expo inlines EXPO_PUBLIC_* variables at build time,
 * so never put secrets in them (see .env.example).
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');

/** IANA timezone used for hospital business dates. The API remains authoritative for the home screen's date. */
export const HOSPITAL_TIME_ZONE = (process.env.EXPO_PUBLIC_HOSPITAL_TIME_ZONE ?? '').trim() || 'Asia/Kolkata';

/**
 * Release builds block plain http. app.config.js allows it only for
 * non-production builds pointed at a test server (extra.allowHttp).
 */
export function insecureApiUrlProblem(url: string, opts: { isDev: boolean; allowHttp: boolean }): string | null {
  if (!/^http:\/\//i.test(url) || opts.isDev || opts.allowHttp) return null;
  return `The server address (${url}) must start with https://. Phones block plain http in release builds.`;
}

/**
 * Where "Update the app" sends the user when the server refuses this
 * version. Opened only when the user taps it (no silent update). Android defaults to
 * the Play Store page of the app's package; iOS needs EXPO_PUBLIC_UPDATE_URL_IOS
 * (the App Store link). null = no link: the screen tells the user to update instead.
 */
export function updateUrl(platform: string, env: { android?: string; ios?: string }, androidPackage?: string | null): string | null {
  const pick = (v?: string) => {
    const t = (v ?? '').trim();
    return /^(https:\/\/|market:\/\/|itms-apps:\/\/)/i.test(t) ? t : null;
  };
  if (platform === 'android') return pick(env.android) ?? (androidPackage ? `https://play.google.com/store/apps/details?id=${encodeURIComponent(androidPackage)}` : null);
  if (platform === 'ios') return pick(env.ios);
  return null;
}

export const UPDATE_URL_ENV = { android: process.env.EXPO_PUBLIC_UPDATE_URL_ANDROID, ios: process.env.EXPO_PUBLIC_UPDATE_URL_IOS };

/** Which hospital-system adapter to use (src/backend/index.ts). */
export const BACKEND_ID = (process.env.EXPO_PUBLIC_BACKEND ?? 'medvel').trim() || 'medvel';

/**
 * Optional override of the roles allowed into the app (comma-separated).
 * Empty = the adapter's default. The API still authorizes every request.
 */
export const APP_ACCESS_ROLES: string[] | undefined = (() => {
  const raw = String(process.env.EXPO_PUBLIC_APP_ACCESS_ROLES ?? '').trim();
  if (!raw) return undefined;
  return raw.split(',').map((r) => r.trim()).filter(Boolean);
})();

/** DA-AUTH-03: lock after this long in the background. */
export const LOCK_AFTER_BACKGROUND_MS = 5 * 60 * 1000;

export const PIN_LENGTH = 6;

/** Network timeout for every API request. */
export const REQUEST_TIMEOUT_MS = 15_000;
