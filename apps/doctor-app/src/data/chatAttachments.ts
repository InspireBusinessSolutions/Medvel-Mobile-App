import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

import type { ChatAttachment } from '@/backend/types';

import { deleteTemporary, sendFile } from './upload';

/** The server's limit for one file. */
const MAX_BYTES = 20 * 1024 * 1024;

export type PickSource = 'camera' | 'photos' | 'files';
interface Picked { uri: string; name: string; mimeType: string; size?: number }

/**
 * DA-CHAT-03: a photo or paper for the patient's record. The camera writes to
 * the app's own cache, not to the gallery, and the file is deleted from the
 * phone as soon as the hospital has it (or the upload failed).
 */
export async function attachToChat(chatId: string, from: PickSource): Promise<ChatAttachment | null> {
  const file = from === 'files' ? await pickFile() : await pickPhoto(from);
  if (!file) return null;
  try {
    if (file.size && file.size > MAX_BYTES) throw new Error('This file is larger than 20 MB.');
    return await sendFile<ChatAttachment>(`/chats/${encodeURIComponent(chatId)}/attachments`, 'file', file, { title: file.name });
  } finally {
    deleteTemporary(file.uri);
  }
}

export async function pickPhoto(from: 'camera' | 'photos'): Promise<Picked | null> {
  if (from === 'camera') {
    const allowed = await ImagePicker.requestCameraPermissionsAsync();
    if (!allowed.granted) throw new Error('MedVel Doctor may not use the camera. Allow it in the phone’s settings.');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, exif: false, preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible };
  const r = await (from === 'camera' ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options));
  const a = r.canceled ? null : r.assets[0];
  if (!a) return null;
  return { uri: a.uri, name: from === 'camera' ? 'Photo' : (a.fileName ?? 'Photo'), mimeType: a.mimeType ?? 'image/jpeg', size: a.fileSize };
}

async function pickFile(): Promise<Picked | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png'], copyToCacheDirectory: true });
  const a = r.canceled ? null : r.assets[0];
  return a ? { uri: a.uri, name: a.name, mimeType: a.mimeType ?? 'application/pdf', size: a.size } : null;
}
