/** Native persistence adapter. Web uses storage.web.ts. */
import { File, Paths } from 'expo-file-system';

const file = () => new File(Paths.document, 'solar-translate-store-v2.json');

export async function loadState(): Promise<string | null> {
  const f = file();
  return f.exists ? f.text() : null;
}
export async function saveState(value: string): Promise<void> {
  const f = file();
  f.create({ overwrite: true });
  f.write(value);
}
