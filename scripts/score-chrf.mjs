// chrF (char n-grams 1-6, beta 2) of the passage outputs in docs/benchmark-results.json
// against starter/evaluation/texts. Usage: node scripts/score-chrf.mjs
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const chars = (s) => [...s.normalize('NFC').replace(/\s+/gu, '')];

function count(c, n) {
  const m = new Map();
  for (let i = 0; i + n <= c.length; i++) {
    const g = c.slice(i, i + n).join('');
    m.set(g, (m.get(g) ?? 0) + 1);
  }
  return m;
}

// Corpus-level: n-gram counts are summed over segments, then F is averaged over n.
function chrf(pairs) {
  let sum = 0, orders = 0;
  for (let n = 1; n <= 6; n++) {
    let match = 0, hyp = 0, ref = 0;
    for (const [h, r] of pairs) {
      const H = count(chars(h), n), R = count(chars(r), n);
      for (const [g, k] of H) { hyp += k; match += Math.min(k, R.get(g) ?? 0); }
      for (const k of R.values()) ref += k;
    }
    if (!hyp || !ref) continue;
    const p = match / hyp, r = match / ref;
    sum += p + r ? (5 * p * r) / (4 * p + r) : 0;
    orders++;
  }
  return (100 * sum) / orders;
}

const { items } = JSON.parse(read('docs/benchmark-results.json'));
for (const [src, tgt] of [['en', 'ml'], ['en', 'hi'], ['ml', 'en'], ['hi', 'en']]) {
  const set = items.filter((x) => x.kind === 'passage' && x.src === src && x.tgt === tgt);
  if (set.length !== 5) throw new Error(`${src}->${tgt}: expected 5 passages, got ${set.length}`);
  const ref = (x) => read(`starter/evaluation/texts/${x.id}_${tgt}.txt`);
  for (const x of set) {
    const s = read(`starter/evaluation/texts/${x.id}_${src}.txt`);
    if (chars(s).join('') !== chars(x.source).join('')) console.log(`source differs: ${x.id} ${src}->${tgt}`);
  }
  const score = (key) => chrf(set.map((x) => [x[key], ref(x)])).toFixed(1);
  console.log(`${src}->${tgt}  baseline ${score('baseline')}  customized ${score('custom')}`);
}
