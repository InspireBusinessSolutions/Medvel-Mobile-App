import type { ApiClient } from '@/api/client';
import { createMedvelBackend } from './medvel/adapter';
import type { Backend } from './types';

/**
 * Available hospital-system backends. Pick one with EXPO_PUBLIC_BACKEND
 * (default "medvel"). To support another product, add an adapter under
 * src/backend/<name>/ implementing `Backend` and register it here.
 */
export interface BackendOptions {
  appAccessRoles?: string[];
}

export interface BackendDefinition {
  id: string;
  displayName: string;
  /** Headers every request must carry for this backend. */
  requestHeaders: (appVersion: string) => Record<string, string>;
  /** Path prefix of the API version this app speaks, e.g. "/v1"; added after EXPO_PUBLIC_API_URL. */
  apiVersionPath?: string;
  create: (http: ApiClient, options: BackendOptions) => Backend;
}

const REGISTRY: Record<string, BackendDefinition> = {
  medvel: {
    id: 'medvel',
    displayName: 'MedVel',
    // The Medvel API checks the app version on every mobile-session request (426 without it).
    requestHeaders: (appVersion) => ({ 'X-App-Version': appVersion }),
    // The app calls the versioned API, so a later /v2 cannot break phones on this version.
    apiVersionPath: '/v1',
    create: (http, { appAccessRoles }) => createMedvelBackend({ http, appAccessRoles }),
  },
};

// Development only: made-up data for checking screens against the design prototype
// (EXPO_PUBLIC_BACKEND=preview). __DEV__ is false in release builds, so this is left out of them.
if (__DEV__) {
  REGISTRY.preview = {
    id: 'preview',
    displayName: 'MedVel (preview data)',
    requestHeaders: () => ({}),
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    create: () => (require('./preview/adapter') as typeof import('./preview/adapter')).createPreviewBackend(),
  };
}

export function backendDefinition(id: string): BackendDefinition {
  const def = REGISTRY[id];
  if (!def) throw new Error(`Unknown backend "${id}". Known: ${Object.keys(REGISTRY).join(', ')}`);
  return def;
}

/**
 * The API address with the backend's version path added ("https://x/api" →
 * "https://x/api/v1"). Left alone when the address already ends with a
 * version, so an older setting that includes it still works.
 */
export function versionedApiUrl(apiUrl: string, versionPath: string | undefined): string {
  const base = apiUrl.replace(/\/+$/, '');
  if (!base || !versionPath || /\/v\d+$/.test(base)) return base;
  return `${base}${versionPath}`;
}
