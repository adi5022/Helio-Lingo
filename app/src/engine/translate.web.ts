/**
 * Web translation boundary: the on-device engine in a module worker.
 * All assets are served by this app from /engine; there are no external requests.
 */
import { checkPreserved } from './checks';
import { createTranslator } from './client';
import type { Language, TranslateRequest, TranslateResult } from './types';

let translator: ReturnType<typeof createTranslator> | null = null;
const ready = new Set<string>();
const directionFor = (source: Language) => (source === 'en' ? 'en-indic' : 'indic-en');
const engine = () => (translator ??= createTranslator('/engine/src/worker.js'));

// A failed worker is discarded so the next attempt starts cleanly.
function discard(error: unknown): never {
  translator?.dispose();
  translator = null;
  ready.clear();
  throw error;
}

export const isModelReady = (source: Language) => ready.has(directionFor(source));

export async function prepare(source: Language): Promise<void> {
  if (isModelReady(source)) return;
  await engine().preload(directionFor(source)).catch(discard);
  ready.add(directionFor(source));
}

export async function translate(request: TranslateRequest): Promise<TranslateResult> {
  await prepare(request.sourceLanguage);
  const result = await engine().translate(request);
  return result.warnings.length ? result : { ...result, warnings: checkPreserved(request.text, result.text) };
}
