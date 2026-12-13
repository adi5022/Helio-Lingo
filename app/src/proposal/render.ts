/** One generic renderer model for every template. Pure: never calls the translation engine. */
import { calculate } from './calc.ts';
import { formatDate, formatMoney } from './format.ts';
import type { Customer, Template } from './schema';
import type { Texts } from './store';

export interface Entry { key: string; source: string; kind: 'template' | 'dictionary' }

export function templateEntries(t: Template): Entry[] {
  const out: Entry[] = [];
  const add = (key: string, source: string) => out.push({ key, source, kind: 'template' });
  add('title', t.title);
  for (const b of t.blocks) {
    if (b.type === 'totals') {
      for (const [k, v] of Object.entries(b.labels)) add(`${b.id}.label.${k}`, v);
      continue;
    }
    add(b.id, b.sourceText);
    if (b.type === 'serviceTable') for (const c of b.columns) add(`${b.id}.column.${c.id}`, c.sourceText);
  }
  return out;
}

/** Identifies the English source so a changed template never reuses an old approval. */
export function sourceVersion(t: Template): string {
  let hash = 0x811c9dc5;
  for (const ch of JSON.stringify(templateEntries(t))) hash = Math.imul(hash ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return `${t.schemaVersion}-${hash.toString(16).padStart(8, '0')}`;
}

export type RenderedBlock =
  | { id: string; type: 'text'; text: string }
  | { id: string; type: 'table'; heading: string; columns: { id: string; label: string; numeric: boolean }[]; rows: string[][] }
  | { id: string; type: 'totals'; rows: { id: string; label: string; value: string }[] };

export function render(t: Template, customer: Customer, texts: Texts, terms: Texts, english: Texts) {
  const missing = new Set<string>();
  const pick = (map: Texts, key: string, fallback: string) => {
    const value = map === english ? '' : map[key]?.text.trim();
    if (value) return value;
    if (map !== english) missing.add(key);
    return fallback;
  };
  const isEnglish = texts === english;
  const text = (key: string, source: string) => (isEnglish ? source : pick(texts, key, source));
  const enumLabel = (dictionary: string, id: string) => {
    const key = `${dictionary}.${id}`;
    const source = english[key]?.text ?? id;
    return isEnglish ? source : pick(terms, key, source);
  };

  const value = (name: string): string | undefined => {
    const spec = t.variables[name];
    const raw = spec ? customer[spec.source] : undefined;
    if (!spec || raw === undefined || raw === null) return undefined;
    if (spec.type === 'enum') return enumLabel(spec.dictionary!, String(raw));
    return spec.type === 'date' ? formatDate(String(raw)) : String(raw);
  };
  // Unknown placeholders stay visible so they cannot silently disappear.
  const fill = (s: string) => s.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (match, name: string) => value(name) ?? match);

  const calc = calculate(customer);
  const money = (n: number) => formatMoney(n, customer.currency);
  const blocks: RenderedBlock[] = [];
  for (const b of t.blocks) {
    if (b.type === 'conditionalText' && customer[b.visibleWhen.field] !== b.visibleWhen.equals) continue;
    if (b.type === 'text' || b.type === 'conditionalText') {
      blocks.push({ id: b.id, type: 'text', text: fill(text(b.id, b.sourceText)) });
    } else if (b.type === 'serviceTable') {
      if (b.repeatFrom !== 'services') throw new Error(`Unsupported table source: ${b.repeatFrom}`);
      blocks.push({
        id: b.id,
        type: 'table',
        heading: fill(text(b.id, b.sourceText)),
        columns: b.columns.map((c) => ({ id: c.id, label: text(`${b.id}.column.${c.id}`, c.sourceText), numeric: c.type !== 'enum' })),
        rows: calc.lines.map((line) => b.columns.map((c) => {
          const cell = (line as unknown as Record<string, unknown>)[c.id];
          if (c.type === 'enum') return enumLabel(c.dictionary!, String(cell));
          return c.type === 'currency' ? money(Number(cell)) : String(cell);
        })),
      });
    } else {
      blocks.push({
        id: b.id,
        type: 'totals',
        rows: Object.entries(b.labels).map(([k, label]) => ({
          id: k,
          label: text(`${b.id}.label.${k}`, label),
          value: money(calc[k as 'subtotal' | 'discount' | 'tax' | 'total']),
        })),
      });
    }
  }
  return { title: fill(text('title', t.title)), blocks, missing: [...missing] };
}
