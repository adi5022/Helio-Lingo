/** Variants (per template ID, source version, locale) and per-locale dictionaries. Holds no customer data. */
import { checkPreserved } from '../engine/checks.ts';
import type { Language } from '../engine/types';
import { sourceVersion, templateEntries } from './render.ts';
import { parseTemplate, type Template } from './schema.ts';

export type Origin = 'seed' | 'machine' | 'manual';
export type Texts = Record<string, { text: string; origin: Origin }>;
export interface Variant { templateId: string; sourceVersion: string; locale: Language; approved: boolean; texts: Texts }
export interface Store { variants: Record<string, Variant>; dictionaries: Partial<Record<Language, Texts>> }

export const emptyStore = (): Store => ({ variants: {}, dictionaries: {} });
export const variantKey = (t: Template, locale: Language) => `${t.templateId}|${sourceVersion(t)}|${locale}`;
export const getVariant = (s: Store, t: Template, locale: Language): Variant =>
  s.variants[variantKey(t, locale)] ??
  { templateId: t.templateId, sourceVersion: sourceVersion(t), locale, approved: false, texts: {} };

/** Incoming text never replaces a manual edit, and only a manual or empty slot takes over existing text. */
export function merge(current: Texts, incoming: Texts): Texts {
  const out = { ...current };
  for (const [key, next] of Object.entries(incoming)) {
    const old = out[key];
    if (old?.origin === 'manual') continue;
    if (!next.text.trim()) continue;
    if (!old?.text.trim() || next.origin === 'manual') out[key] = next;
  }
  return out;
}

export function putVariant(s: Store, t: Template, v: Variant): Store {
  return { ...s, variants: { ...s.variants, [variantKey(t, v.locale)]: v } };
}

/** Reasons a variant cannot be approved: missing text or altered placeholders, numbers or IDs. */
export function approvalProblems(t: Template, texts: Texts): string[] {
  return templateEntries(t).flatMap((e) => {
    const text = texts[e.key]?.text.trim();
    return text ? checkPreserved(e.source, text).map((w) => `${e.key}: ${w}`) : [`${e.key}: not translated`];
  });
}

/** Reads the starter dictionary and pack formats into "dictionary.id" keys. */
export function readCategories(raw: unknown, locale: string): Texts {
  const file = raw as { locale?: string; translations?: Record<string, any> };
  const groups = file.locale ? (file.locale === locale ? file.translations : undefined) : file.translations?.[locale];
  const out: Texts = {};
  for (const [dictionary, values] of Object.entries(groups ?? {})) {
    for (const [id, text] of Object.entries(values as Record<string, unknown>)) {
      if (typeof text === 'string' && text) out[`${dictionary}.${id}`] = { text, origin: 'seed' };
    }
  }
  return out;
}

export const serializeVariant = (template: Template, variant: Variant) =>
  JSON.stringify({ type: 'proposal-variant', version: 2, template, variant }, null, 2);
export const serializeDictionary = (locale: Language, terms: Texts) =>
  JSON.stringify({ type: 'proposal-dictionary', version: 2, locale, terms }, null, 2);

function readLocale(v: unknown): Language {
  if (v === 'ml' || v === 'hi') return v;
  throw new Error('Saved file must be for Malayalam (ml) or Hindi (hi)');
}

function readTexts(v: unknown): Texts {
  if (typeof v !== 'object' || v === null) throw new Error('Saved file has no texts');
  const out: Texts = {};
  for (const [key, e] of Object.entries(v as Record<string, any>)) {
    if (typeof e?.text !== 'string' || !['seed', 'machine', 'manual'].includes(e.origin)) throw new Error(`Invalid entry: ${key}`);
    out[key] = { text: e.text, origin: e.origin };
  }
  return out;
}

export function parseSaved(raw: unknown) {
  const s = (raw ?? {}) as Record<string, any>;
  if (s.type === 'proposal-variant' && s.version === 2) {
    const template = parseTemplate(s.template);
    const locale = readLocale(s.variant?.locale);
    if (s.variant.sourceVersion !== sourceVersion(template)) throw new Error('Variant does not match its template source version');
    const texts = readTexts(s.variant.texts);
    const variant: Variant = {
      templateId: template.templateId,
      sourceVersion: sourceVersion(template),
      locale,
      approved: s.variant.approved === true && approvalProblems(template, texts).length === 0,
      texts,
    };
    return { type: 'variant' as const, template, variant };
  }
  if (s.type === 'proposal-dictionary' && s.version === 2) {
    return { type: 'dictionary' as const, locale: readLocale(s.locale), terms: readTexts(s.terms) };
  }
  throw new Error('Not a saved variant or dictionary file');
}

/** Opening a file keeps local manual edits; approval survives only if the result equals the file. */
export function openVariant(s: Store, t: Template, incoming: Variant): Store {
  const texts = merge(getVariant(s, t, incoming.locale).texts, incoming.texts);
  const same = templateEntries(t).every((e) => texts[e.key]?.text === incoming.texts[e.key]?.text);
  return putVariant(s, t, { ...incoming, texts, approved: incoming.approved && same });
}
