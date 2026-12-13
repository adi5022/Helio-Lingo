/**
 * The only translation boundary in the app. Wire the on-device model in here.
 * It must never return fake, simulated or hardcoded translations.
 * A real implementation should put checkPreserved(source, output) into `warnings`.
 */
import type { TranslateRequest, TranslateResult } from './types';

export class ModelNotLoadedError extends Error {
  constructor() {
    super('Translation model not loaded. No on-device model is wired into this build yet.');
    this.name = 'ModelNotLoadedError';
  }
}

/** Native has no model yet; these mirror translate.web.ts. */
export const isModelReady = (_source: string) => false;
export async function prepare(_source: string): Promise<void> {}

export async function translate(_request: TranslateRequest): Promise<TranslateResult> {
  throw new ModelNotLoadedError();
}
