import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { PatientDocument } from '@/backend/types';
import { apiBaseUrl, backend, requestHeaders, tokens } from '@/session/runtime';

/**
 * DA-PT-08: open a scanned report or other document. The file is downloaded
 * with the doctor's access token into the app's cache, handed to the phone's
 * viewer (share sheet), and deleted again when the viewer returns.
 */
export async function openDocument(doc: PatientDocument): Promise<void> {
  const token = await tokens.getAccessToken();
  if (!token) throw new Error('Your sign-in has ended. Please sign in again.');
  const dir = new Directory(Paths.cache, 'documents');
  if (!dir.exists) dir.create({ intermediates: true });
  const safeName = doc.fileName.replace(/[^\w.-]+/g, '_').slice(-80) || 'document';
  const target = new File(dir, `${doc.id}-${safeName}`);
  const file = await File.downloadFileAsync(`${apiBaseUrl}${backend.documentFilePath(doc.id)}`, target, {
    headers: { ...requestHeaders(), Authorization: `Bearer ${token}` },
    idempotent: true,
  });
  try {
    if (!(await Sharing.isAvailableAsync())) throw new Error('This phone cannot open the file.');
    await Sharing.shareAsync(file.uri, { mimeType: doc.mimeType, dialogTitle: doc.title });
  } finally {
    try {
      file.delete();
    } catch {
      // Already gone; the cache folder is cleared by the system anyway.
    }
  }
}
