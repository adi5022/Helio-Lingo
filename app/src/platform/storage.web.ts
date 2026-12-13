/** Browser persistence adapter. */
const KEY = 'solar-translate.store.v2';

export async function loadState(): Promise<string | null> {
  return localStorage.getItem(KEY);
}
export async function saveState(value: string): Promise<void> {
  localStorage.setItem(KEY, value);
}
