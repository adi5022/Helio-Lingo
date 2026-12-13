/** Browser file adapter. Everything stays on this machine. */
import { cleanUtf8 } from './decode';
import type { PickedFile } from './types';

export function pickTextFile(accept: string): Promise<PickedFile | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      file.text().then((t) => resolve({ name: file.name, text: cleanUtf8(t) })).catch(reject);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export async function saveTextFile(name: string, text: string): Promise<void> {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
