import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import { ApiError, kindForStatus } from '@/api/client';
import { connectivity } from '@/api/connectivity';
import { apiBaseUrl, requestHeaders, tokens } from '@/session/runtime';

/** Sends one file from the phone to the hospital's server. */
export async function sendFile<T>(path: string, field: string, file: { uri: string; name: string }, extra: Record<string, string> = {}, timeoutMs = 90_000): Promise<T> {
  const token = await tokens.getAccessToken();
  if (!token) throw new ApiError('unauthorized', 'Your sign-in has ended. Please sign in again.', 401);
  const form = new FormData();
  // Text first: the server reads it before the file arrives.
  for (const [k, v] of Object.entries(extra)) form.append(k, v);
  // Expo's fetch sends a File from the file system; React Native's { uri } parts are not supported by it.
  if (Platform.OS === 'web') form.append(field, await (await fetch(file.uri)).blob(), file.name);
  else form.append(field, new File(file.uri) as unknown as Blob);
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${apiBaseUrl}${path}`, { method: 'POST', headers: { ...requestHeaders(), Authorization: `Bearer ${token}` }, body: form, signal: stop.signal });
  } catch {
    if (stop.signal.aborted) throw new ApiError('timeout', 'The hospital’s server took too long to answer. Try again.');
    connectivity.report(false);
    throw new ApiError('network', 'The file was not sent: no connection to the hospital. Try again when you are back online.');
  } finally {
    clearTimeout(timer);
  }
  connectivity.report(true);
  const body = (await res.json().catch(() => null)) as (T & { error?: string; code?: string }) | null;
  if (!res.ok || !body) throw new ApiError(kindForStatus(res.status), body?.error ?? 'The file could not be used. Try again.', res.status, body?.code);
  return body;
}

export function deleteTemporary(uri: string) {
  if (Platform.OS === 'web') return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Already gone; the system also clears the app's cache.
  }
}
