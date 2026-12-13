import { createNodeEngine } from '../src/node.js';
const { translate } = createNodeEngine();
const C = {
  solar: ['Check the ground connection.', 'The system is not grounded.', 'One string is producing less power.', 'Clean the panels every month.', 'The plant stopped operating.', 'Do not touch the live wire.', 'The load is high today.', 'The current is above the limit.'],
  battery: ['One cell is overheating.', 'The charge level is low.', 'The current exceeds the limit.', 'Disconnect the load first.'],
  service: ['The plant stopped operating.', 'Do not touch live parts.', 'Inspect the grounding cable.'],
  billing: ['There is an extra charge this month.', 'Your current bill is Rs 2,450.'],
};
for (const tl of ['ml', 'hi']) for (const [domain, list] of Object.entries(C)) for (const text of list) {
  const r = await translate({ text, sourceLanguage: 'en', targetLanguage: tl, context: { domain, useContext: true } });
  console.log(`[${tl} ${domain}] ${text}\n   with: ${r.text}\n   without: ${r.alternative?.text ?? '(no rule)'}  {${r.alternative?.rewrittenSource ?? ''}} ${r.warnings.length ? 'W:' + r.warnings.length : ''}`);
}
