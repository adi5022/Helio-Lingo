import assert from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { checkPreserved } from '../src/engine/checks.ts';
import { calculate, round2 } from '../src/proposal/calc.ts';
import { formatDate, formatMoney } from '../src/proposal/format.ts';
import { render, templateEntries } from '../src/proposal/render.ts';
import { parseCustomer, parseTemplate } from '../src/proposal/schema.ts';
import * as S from '../src/proposal/store.ts';

const read = (p) => JSON.parse(readFileSync(new URL(`../src/data/${p}`, import.meta.url), 'utf8'));
const all = (dir) => readdirSync(new URL(`../src/data/${dir}`, import.meta.url)).map((f) => read(`${dir}/${f}`));
const templates = all('templates').map(parseTemplate);
const customers = all('customers').map(parseCustomer);
const english = S.readCategories(read('dictionaries/categories.json'), 'en');
assert.equal(templates.length, 5);
assert.equal(customers.length, 10);

assert.equal(round2(1.005), 1.01);
assert.equal(formatMoney(12345678.5, 'INR'), '₹1,23,45,678.50');
assert.equal(formatMoney(1234567.5, 'AUD'), 'A$1,234,567.50');
assert.equal(formatDate('2027-01-11'), '11/01/2027');
assert.deepEqual(checkPreserved('ID AB-12, 1,500 W {{name}}', '{{name}} AB-12 १५००'), []);

let pairs = 0;
for (const t of templates) for (const c of customers) {
  const out = render(t, c, english, english, english);
  const json = JSON.stringify(out);
  const id = `${t.templateId} / ${c.customerName}`;
  assert.ok(!json.includes('{{'), `${id}: unresolved placeholder`);
  assert.ok(!/undefined|NaN|half_yearly|ground_mounted|panel_cleaning/.test(out.blocks.map((b) => JSON.stringify({ ...b, id: '' })).join()), `${id}: raw value`);
  assert.deepEqual(out.missing, []);
  const conditional = t.blocks.filter((b) => b.type === 'conditionalText');
  for (const b of conditional) assert.equal(out.blocks.some((x) => x.id === b.id), c.hasBattery, `${id}: battery block`);
  const table = out.blocks.find((b) => b.type === 'table');
  const expected = c.services.filter((s) => c.hasBattery || s.serviceId !== 'battery_inspection');
  assert.equal(table.rows.length, expected.length, `${id}: service rows`);
  // Independent recomputation in integer cents.
  const cents = expected.reduce((n, s) => n + Math.round(s.quantity * s.unitPrice * 100), 0);
  const discount = Math.round((cents * c.discountPercent) / 100);
  const tax = Math.round(((cents - discount) * c.taxPercent) / 100);
  const calc = calculate(c);
  assert.deepEqual([calc.subtotal, calc.discount, calc.tax, calc.total], [cents, discount, tax, cents - discount + tax].map((n) => n / 100), id);
  assert.equal(out.blocks.find((b) => b.type === 'totals').rows.at(-1).value, formatMoney(calc.total, c.currency));
  pairs++;
}
assert.equal(pairs, 50);

// Variants: manual edits win, placeholders gate approval, round trip works. Test strings are not translations.
const t = templates[0];
const marked = Object.fromEntries(templateEntries(t).map((e) => [e.key, { text: `[x] ${e.source}`, origin: 'manual' }]));
assert.deepEqual(S.approvalProblems(t, marked), []);
assert.ok(S.approvalProblems(t, { ...marked, recipient: { text: 'lost', origin: 'manual' } }).length > 0);
assert.equal(S.merge(marked, { title: { text: 'machine', origin: 'machine' } }).title.text, marked.title.text);
assert.equal(S.merge(marked, { title: { text: 'other', origin: 'manual' } }).title.text, marked.title.text);
const variant = { ...S.getVariant(S.emptyStore(), t, 'ml'), approved: true, texts: marked };
const saved = S.parseSaved(JSON.parse(S.serializeVariant(t, variant)));
assert.deepEqual(saved.variant, variant);
assert.ok(S.openVariant(S.emptyStore(), saved.template, saved.variant).variants[S.variantKey(t, 'ml')].approved);
assert.notEqual(S.variantKey(t, 'ml'), S.variantKey({ ...t, title: 'Changed' }, 'ml'));
assert.equal(S.parseSaved(JSON.parse(S.serializeDictionary('hi', english))).locale, 'hi');
// Switching customers reuses one approved variant.
for (const c of customers) assert.ok(render(t, c, saved.variant.texts, english, english).title.startsWith('[x] '));
console.log(`checks passed (${pairs} template/customer pairs)`);
