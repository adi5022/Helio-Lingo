import type { TranslateRequest, TranslateResult } from './types';

export function createTranslator(workerUrl?: string): {
  translate(request: TranslateRequest): Promise<TranslateResult>;
  preload(direction?: 'en-indic' | 'indic-en'): Promise<void>;
  dispose(): void;
};
