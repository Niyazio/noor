import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { BackupError } from './backup';

const MAX_BYTES = 30 * 1024 * 1024;

/** Writes the file to the cache folder and opens the share sheet, so the user chooses where to keep it. */
export async function saveTextFile(name: string, contents: string): Promise<void> {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(contents);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json' });
}

/** Lets the user choose a file. Resolves to null when they cancel. */
export async function pickTextFile(): Promise<string | null> {
  // Some file apps report JSON as text or as a generic file, so any type can be chosen; the content is checked.
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (r.canceled) return null;
  const asset = r.assets[0];
  if ((asset.size ?? 0) > MAX_BYTES) throw new BackupError('not-a-backup');
  return new File(asset.uri).text();
}
