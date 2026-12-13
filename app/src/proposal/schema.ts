/** All knowledge of the input JSON shape (starter kit schemaVersion 1) lives here. */
export interface Variable { type: 'literal' | 'number' | 'enum' | 'date'; source: string; dictionary?: string }
export interface Column { id: string; sourceText: string; type: 'enum' | 'number' | 'currency'; dictionary?: string }
export type Block =
  | { id: string; type: 'text'; sourceText: string }
  | { id: string; type: 'conditionalText'; sourceText: string; visibleWhen: { field: string; equals: unknown } }
  | { id: string; type: 'serviceTable'; sourceText: string; repeatFrom: string; columns: Column[] }
  | { id: string; type: 'totals'; labels: Record<string, string> };

export interface Template {
  schemaVersion: number;
  templateId: string;
  sourceLocale: string;
  title: string;
  variables: Record<string, Variable>;
  blocks: Block[];
}

export interface Service { serviceId: string; quantity: number; unitPrice: number }
export interface Customer {
  [field: string]: unknown;
  customerName: string;
  currency: 'INR' | 'AUD';
  hasBattery: boolean;
  discountPercent: number;
  taxPercent: number;
  services: Service[];
}

type Obj = Record<string, unknown>;

function obj(v: unknown, path: string): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error(`${path} must be an object`);
  return v as Obj;
}
function arr(v: unknown, path: string): unknown[] {
  if (!Array.isArray(v)) throw new Error(`${path} must be an array`);
  return v;
}
function str(v: unknown, path: string): string {
  if (typeof v !== 'string') throw new Error(`${path} must be a string`);
  return v;
}
function num(v: unknown, path: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new Error(`${path} must be a non-negative number`);
  return v;
}
function oneOf<T extends string>(v: unknown, allowed: T[], path: string): T {
  if (!allowed.includes(v as T)) throw new Error(`${path} must be one of: ${allowed.join(', ')}`);
  return v as T;
}

export function parseTemplate(raw: unknown): Template {
  const t = obj(raw, 'template');
  if (t.schemaVersion !== 1) throw new Error('Unsupported template schemaVersion');
  const variables: Record<string, Variable> = {};
  for (const [name, v] of Object.entries(obj(t.variables, 'variables'))) {
    const o = obj(v, name);
    const type = oneOf(o.type, ['literal', 'number', 'enum', 'date'], `${name}.type`);
    variables[name] = {
      type,
      source: str(o.source, `${name}.source`),
      ...(type === 'enum' ? { dictionary: str(o.dictionary, `${name}.dictionary`) } : {}),
    };
  }
  const blocks = arr(t.blocks, 'blocks').map((b, i): Block => {
    const o = obj(b, `blocks[${i}]`);
    const id = str(o.id, `blocks[${i}].id`);
    const type = oneOf(o.type, ['text', 'conditionalText', 'serviceTable', 'totals'], `${id}.type`);
    if (type === 'totals') {
      const labels: Record<string, string> = {};
      for (const [k, v] of Object.entries(obj(o.labels, `${id}.labels`))) labels[oneOf(k, ['subtotal', 'discount', 'tax', 'total'], `${id}.labels key "${k}"`)] = str(v, `${id}.labels.${k}`);
      return { id, type, labels };
    }
    const sourceText = str(o.sourceText, `${id}.sourceText`);
    if (type === 'text') return { id, type, sourceText };
    if (type === 'conditionalText') {
      const when = obj(o.visibleWhen, `${id}.visibleWhen`);
      return { id, type, sourceText, visibleWhen: { field: str(when.field, `${id}.field`), equals: when.equals } };
    }
    return {
      id, type, sourceText,
      repeatFrom: str(o.repeatFrom, `${id}.repeatFrom`),
      columns: arr(o.columns, `${id}.columns`).map((c) => {
        const col = obj(c, `${id} column`);
        return {
          id: str(col.id, 'column.id'),
          sourceText: str(col.sourceText, 'column.sourceText'),
          type: oneOf(col.type, ['enum', 'number', 'currency'], 'column.type'),
          dictionary: col.dictionary === undefined ? undefined : str(col.dictionary, 'column.dictionary'),
        };
      }),
    };
  });
  return {
    schemaVersion: 1,
    templateId: str(t.templateId, 'templateId'),
    sourceLocale: str(t.sourceLocale, 'sourceLocale'),
    title: str(t.title, 'title'),
    variables,
    blocks,
  };
}

export function parseCustomer(raw: unknown): Customer {
  const c = obj(raw, 'customer');
  if (typeof c.hasBattery !== 'boolean') throw new Error('hasBattery must be true or false');
  return {
    ...c,
    customerName: str(c.customerName, 'customerName'),
    currency: oneOf(c.currency, ['INR', 'AUD'], 'currency'),
    hasBattery: c.hasBattery,
    discountPercent: num(c.discountPercent, 'discountPercent'),
    taxPercent: num(c.taxPercent, 'taxPercent'),
    services: arr(c.services, 'services').map((s, i) => {
      const o = obj(s, `services[${i}]`);
      return {
        serviceId: str(o.serviceId, `services[${i}].serviceId`),
        quantity: num(o.quantity, `services[${i}].quantity`),
        unitPrice: num(o.unitPrice, `services[${i}].unitPrice`),
      };
    }),
  };
}
