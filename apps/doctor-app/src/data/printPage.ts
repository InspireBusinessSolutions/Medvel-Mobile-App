import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

/** Prints a page the server wrote. The phone draws it, so Telugu and Hindi letters come out right. */
export async function printPage(html: string): Promise<void> {
  if (Platform.OS === 'web') {
    const page = window.open('', '_blank');
    page?.document.write(html);
    page?.document.close();
    return;
  }
  await Print.printAsync({ html });
}

/** Makes a PDF of it and opens the phone's share sheet; the copy is deleted afterwards. */
export async function sharePage(html: string, title: string): Promise<void> {
  if (Platform.OS === 'web') return printPage(html);
  const { uri } = await Print.printToFileAsync({ html });
  try {
    if (!(await Sharing.isAvailableAsync())) throw new Error('This phone cannot share files.');
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: title });
  } finally {
    const { File } = await import('expo-file-system');
    try {
      new File(uri).delete();
    } catch {
      // Already gone.
    }
  }
}
