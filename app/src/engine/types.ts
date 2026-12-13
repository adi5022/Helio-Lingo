export type Language = 'en' | 'ml' | 'hi';
export type Domain = 'general' | 'solar' | 'battery' | 'service' | 'billing';

export const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'ml', label: 'Malayalam' },
  { value: 'hi', label: 'Hindi' },
];

export const DOMAINS: { value: Domain; label: string }[] = [
  { value: 'general', label: 'General' },
  { value: 'solar', label: 'Solar/Electrical' },
  { value: 'battery', label: 'Battery' },
  { value: 'service', label: 'Service' },
  { value: 'billing', label: 'Billing' },
];

export interface TranslationContext {
  domain: Domain;
  useContext: boolean;
}

export interface TranslateRequest {
  text: string;
  sourceLanguage: Language;
  targetLanguage: Language;
  context: TranslationContext;
}

export interface TranslateResult {
  text: string;
  warnings: string[];
  metrics: { latencyMs: number };
  specLock?: { checks: { type: string; span: string; ok: boolean }[]; retried: boolean };
  alternative?: { label: string; text: string; differs: boolean };
}
