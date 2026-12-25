/**
 * Web build of secureStorage, used only to look at the app in a desktop
 * browser during development (design checks against the prototype). The
 * doctor app ships for Android and iOS only; a browser has no Keychain or
 * Keystore, so values live in this tab's sessionStorage and vanish when the
 * tab closes.
 */
export const KEYS = {
  refreshToken: 'medvel.session.refresh',
  profile: 'medvel.session.profile',
  lastOrganization: 'medvel.session.lastTenantSlug',
  deviceId: 'medvel.device.id',
  cacheKey: 'medvel.cache.key',
  pinRecord: 'medvel.pin.record',
  pinAttempts: 'medvel.pin.attempts',
} as const;

type Key = (typeof KEYS)[keyof typeof KEYS];
const store = () => (typeof sessionStorage === 'undefined' ? null : sessionStorage);

export async function getSecure(key: Key): Promise<string | null> {
  return store()?.getItem(key) ?? null;
}

export async function setSecure(key: Key, value: string): Promise<void> {
  store()?.setItem(key, value);
}

export async function deleteSecure(...keys: Key[]): Promise<void> {
  for (const k of keys) store()?.removeItem(k);
}

export async function deleteLegacySecrets(): Promise<void> {
  store()?.removeItem('medvel.session.token');
}

export async function wipeSecretsIfFreshInstall(): Promise<boolean> {
  return false;
}
