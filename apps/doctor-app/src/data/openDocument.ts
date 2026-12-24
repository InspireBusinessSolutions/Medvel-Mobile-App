import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { ChatAttachment, OtFile, PatientDocument, QueryFile, RadiologyImage } from '@/backend/types';
import { apiBaseUrl, backend, requestHeaders, tokens } from '@/session/runtime';

/**
 * DA-PT-08, DA-FILE-01: open a scanned report or other document. The server
 * checks access and gives a link that opens this one file for a few minutes; the
 * file goes into the app's cache, to the phone's viewer (share sheet), and is
 * deleted again when the viewer returns.
 */
export async function openDocument(doc: PatientDocument): Promise<void> {
  await openFile(backend.documentFilePath(doc.id), doc.fileName, doc.mimeType, doc.title);
}

export async function openRadiologyImage(orderId: string, image: RadiologyImage): Promise<void> {
  await openFile(backend.radiologyImageFilePath(orderId, image.id), image.fileName, image.mimeType, image.fileName);
}

/** A PDF from a chat. Photos are shown inside the app instead, so they never reach the gallery (DA-CHAT-03). */
export async function openChatFile(chatId: string, file: ChatAttachment): Promise<void> {
  await openFile(backend.chatFilePath(chatId, file.id), file.fileName, file.mimeType, file.title);
}

/** A paper the insurance desk attached, or a report sent with an answer. */
export async function openQueryFile(file: QueryFile): Promise<void> {
  await openFile(backend.documentFilePath(file.id), file.fileName, file.mimeType, file.title);
}

/** A paper or picture filed with the operation notes. */
export async function openOtFile(file: OtFile): Promise<void> {
  const ext = file.mimeType === 'application/pdf' ? '.pdf' : file.mimeType === 'image/png' ? '.png' : file.mimeType === 'image/jpeg' ? '.jpg' : '';
  await openFile(backend.otFilePath(file.id), /\.\w{2,4}$/.test(file.name) ? file.name : `${file.name}${ext}`, file.mimeType, file.name);
}

/** A stored photo's short-lived address, for showing it inside the app. It needs no sign-in header and ends after a few minutes. */
export async function storedImage(path: string): Promise<{ uri: string }> {
  return { uri: path.startsWith('data:') ? path : await fileAddress(path) };
}

/** The link is a path on the hospital's server, or an address in its file storage. */
async function fileAddress(path: string): Promise<string> {
  const { url } = await backend.getFileLink(path);
  return url.startsWith('/') ? `${apiBaseUrl}${url}` : url;
}

/** An image address with the sign-in header, for scan frames the server draws. */
export async function signedImage(path: string): Promise<{ uri: string; headers?: Record<string, string> }> {
  if (path.startsWith('data:')) return { uri: path };
  const token = await tokens.getAccessToken();
  if (!token) throw new Error('Your sign-in has ended. Please sign in again.');
  return { uri: `${apiBaseUrl}${path}`, headers: { ...requestHeaders(), Authorization: `Bearer ${token}` } };
}

async function openFile(path: string, fileName: string, mimeType: string, title: string): Promise<void> {
  const address = await fileAddress(path);
  const dir = new Directory(Paths.cache, 'documents');
  if (!dir.exists) dir.create({ intermediates: true });
  const safeName = fileName.replace(/[^\w.-]+/g, '_').slice(-80) || 'document';
  const target = new File(dir, `${Date.now()}-${safeName}`);
  const file = await File.downloadFileAsync(address, target, { idempotent: true });
  try {
    if (!(await Sharing.isAvailableAsync())) throw new Error('This phone cannot open the file.');
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: title });
  } finally {
    try {
      file.delete();
    } catch {
      // Already gone; the cache folder is cleared by the system anyway.
    }
  }
}
