import { createNodeEngine } from '../src/node.js';
const { translate, load } = createNodeEngine();
const mem = () => Math.round(process.memoryUsage().rss / 1e6) + ' MB';
let t = Date.now();
await load('en-indic');
console.log('load en-indic', Date.now() - t, 'ms; rss', mem());
const show = async (text, s, d, domain = 'general') => {
  const r = await translate({ text, sourceLanguage: s, targetLanguage: d, context: { domain, useContext: true } });
  console.log(`\n[${s}>${d} ${domain}] ${text}\n  => ${r.text}\n  raw: ${r.raw.map((x) => x.modelInput + ' -> ' + x.modelOutput).join(' | ')}\n  ${r.metrics.latencyMs} ms, retries ${r.metrics.retries}; warnings: ${JSON.stringify(r.warnings)}`);
  if (r.alternative) console.log(`  alt: ${r.alternative.text} (differs ${r.alternative.differs}; rewritten: ${r.alternative.rewrittenSource})`);
  return r;
};
const S = ['The plant stopped operating.', 'Grid export was 125.4 kWh.', 'Do not restart until the fault is resolved.',
  'Danger: high voltage. Disconnect the MC4 connector before servicing.', 'The inverter reported alarm code E-031 at 85% load on 12/12/2026. Use 4 mm2 cable rated IP65, ticket {{ticket_id}}.'];
const back = {};
for (const tl of ['ml', 'hi']) { back[tl] = []; for (const s of S) back[tl].push((await show(s, 'en', tl)).text); }
console.log('\nrss after en-indic', mem());
for (const tl of ['ml', 'hi']) for (const s of back[tl].slice(0, 4)) await show(s, tl, 'en');
console.log('\nrss after both', mem());
