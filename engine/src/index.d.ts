export type Language = 'en' | 'ml' | 'hi';
export type Domain = 'general' | 'solar' | 'battery' | 'service' | 'billing';
export interface TranslateRequest { text: string; sourceLanguage: Language; targetLanguage: Language; context?: { domain: Domain; useContext: boolean } }
export interface SpecCheck { type: 'quantity' | 'number' | 'code' | 'placeholder' | 'negation' | 'danger'; span: string; ok: boolean; number?: string; unit?: string }
export interface TranslateResult {
  text: string;
  warnings: string[];
  metrics: { latencyMs: number; sentences?: number; inputTokens?: number; outputTokens?: number; retries?: number };
  specLock: { checks: SpecCheck[]; retried: boolean };
  alternative?: { label: string; text: string; domain: Domain; terms: string[]; rewrittenSource: string; differs: boolean };
  raw: { modelInput: string; modelOutput: string }[];
}
