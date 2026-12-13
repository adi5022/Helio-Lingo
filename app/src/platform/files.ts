/** Native (Android/iOS) file adapter. Web uses files.web.ts. */
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { cleanUtf8 } from './decode';
import type { PickedFile } from './types';

export async function pickTextFile(_accept: string): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
  if (result.canceled) return null;
  const asset = result.assets[0];
  return { name: asset.name, text: cleanUtf8(await new File(asset.uri).text()) };
}

export async function saveTextFile(name: string, text: string): Promise<void> {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json' });
}
