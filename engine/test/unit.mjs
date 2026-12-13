import assert from 'node:assert/strict';
import { splitSentences, postprocess, preprocess } from '../src/text.js';
import { extract, verify } from '../src/speclock.js';
assert.equal(splitSentences('Use approx. 4 A. Then stop.\nDone').length, 3);
assert.equal(postprocess('निर्यात < ID1 Â Â kWh', 'en', ['125.4']).text, 'निर्यात 125.4 kWh');
assert.equal(postprocess('<ID1kWh', 'hi', ['125.4']).text, '125.4 kWh');
assert.equal(preprocess('Grid export was 125.4 kWh.', 'en').text, 'Grid export was <ID1> kWh .');
const bad = verify(extract('Do not exceed 230 V on MC4.', 'en'), 'Do not exceed 230 V on MC4.', '320 A MC5', 'hi');
assert.ok(bad.every((c) => !c.ok));
for (const id of ['SITE-KL-204', 'INV-07', 'TVM-A/17', '32ABCDE1234F1Z5']) {
  assert.deepEqual(preprocess(`Ref ${id} is open.`, 'en').ids, [id]);
  assert.ok(extract(`Ref ${id} is open.`, 'en').some((i) => i.type === 'code' && i.span === id));
}
assert.deepEqual(preprocess('A 3-phase half-yearly check.', 'en').ids, []);
assert.equal(postprocess('<ID1> ^ 2 x', 'hi', ['A-1']).text, 'A-1 x');
assert.equal(postprocess('<ID1> x1', 'hi', ['A-1']).text, 'A-1');
assert.equal(postprocess("Don 't stop.", 'en', []).text, "Don't stop.");
assert.equal(postprocess('कुल\u0903 5', 'hi', [], 'Total: 5').text, 'कुल: 5');
console.log('unit ok');
