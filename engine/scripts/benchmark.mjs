// Usage (from repo root): node engine/scripts/benchmark.mjs [repeats=3] [threads=1]
// Writes docs/benchmark-results.json and docs/BENCHMARKS.md. Every number is measured by this run.
import { readFileSync, writeFileSync, statSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { createNodeEngine } from '../src/node.js';
import { TAGS, preprocess, postprocess, splitSentences } from '../src/text.js';
import { extract, verify } from '../src/speclock.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => readFileSync(root + p, 'utf8').replace(/^﻿/, '').trim();
const now = () => performance.now();
const MB = (b) => +(b / 1e6).toFixed(1);
const peakMB = () => MB(process.resourceUsage().maxRSS * 1024);
const DIRS = [['en', 'ml'], ['ml', 'en'], ['en', 'hi'], ['hi', 'en']];

// Cold start: one fresh process per model direction.
if (process.argv[2] === '--cold') {
  const [, , , src, tgt, threads] = process.argv;
  const startRss = MB(process.memoryUsage().rss);
  const { translate, load } = createNodeEngine({ threads: +threads });
  let t = now();
  await load(src === 'en' ? 'en-indic' : 'indic-en');
  const loadMs = now() - t;
  const loadedRss = MB(process.memoryUsage().rss);
  t = now();
  await translate({ text: splitSentences(read(`starter/evaluation/texts/T01_${src}.txt`))[0].text, sourceLanguage: src, targetLanguage: tgt });
  console.log(JSON.stringify({ src, tgt, loadMs, firstMs: now() - t, startRss, loadedRss, peakRss: peakMB() }));
  process.exit(0);
}

const repeats = +(process.argv[2] ?? 3);
const threads = +(process.argv[3] ?? 1);
const cold = [['en', 'ml'], ['ml', 'en']].map(([s, t]) => {
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--cold', s, t, threads], { encoding: 'utf8' });
  if (r.status) throw new Error(r.stderr);
  console.error('cold', r.stdout.trim());
  return JSON.parse(r.stdout.trim().split('\n').pop());
});

const { translate, load } = createNodeEngine({ threads });
const startRss = MB(process.memoryUsage().rss);
await load('en-indic');
await load('indic-en');
const bothLoadedRss = MB(process.memoryUsage().rss);

// Baseline: same model, sentence split and the script/tokenisation steps IndicTrans2 requires,
// with no placeholders, glossary, Spec Lock or retry.
async function baseline(text, src, tgt) {
  const model = await load(src === 'en' ? 'en-indic' : 'indic-en');
  let out = '';
  for (const { text: sentence, sep } of splitSentences(text)) {
    const p = preprocess(sentence, src);
    let input = p.text;
    for (let i = p.ids.length; i > 0; i--) input = input.replace(`<ID${i}>`, () => p.ids[i - 1]);
    const g = await model.generate(`${TAGS[src]} ${TAGS[tgt]} ${input}`);
    out += postprocess(g.text, tgt, []).text + sep;
  }
  return out.trim();
}

const DOMAINS = { T01: 'solar', T02: 'battery', T03: 'billing', T04: 'solar', T05: 'general' };
// Short message = one sentence of each set (same index in every language file); passage = whole file.
const PICK = { T01: 0, T02: 3, T03: 0, T04: 0, T05: 1 };
const fails = (source, out, src, tgt) => {
  const c = verify(extract(source, src), source, out, tgt);
  return { total: c.length, failed: c.filter((x) => !x.ok).length };
};
const items = [];
for (const [src, tgt] of DIRS) {
  await translate({ text: 'Check the cable.', sourceLanguage: 'en', targetLanguage: tgt });
  if (src !== 'en') await translate({ text: splitSentences(read(`starter/evaluation/texts/T05_${src}.txt`))[0].text, sourceLanguage: src, targetLanguage: tgt });
  for (const kind of ['short', 'passage']) for (const id of Object.keys(DOMAINS)) {
    const file = read(`starter/evaluation/texts/${id}_${src}.txt`);
    const text = kind === 'short' ? splitSentences(file)[PICK[id]].text : file;
    const req = { text, sourceLanguage: src, targetLanguage: tgt, context: { domain: DOMAINS[id], useContext: true } };
    const it = { id, kind, src, tgt, domain: DOMAINS[id], source: text, baselineMs: [], customMs: [] };
    for (let n = 0; n < (kind === 'short' ? repeats : 1); n++) {
      let t = now(); it.baseline = await baseline(text, src, tgt); it.baselineMs.push(now() - t);
      t = now(); const r = await translate(req); it.customMs.push(now() - t);
      Object.assign(it, { custom: r.text, warnings: r.warnings, retries: r.metrics.retries, terms: r.alternative?.terms ?? [] });
    }
    it.baselineChecks = fails(text, it.baseline, src, tgt);
    it.customChecks = fails(text, it.custom, src, tgt);
    items.push(it);
    console.error(src, tgt, kind, id, Math.round(it.baselineMs.at(-1)), Math.round(it.customMs.at(-1)));
  }
}

// T04 context contrast on identical English text.
const contrast = [];
for (const tgt of ['ml', 'hi']) for (const [label, context] of [['solar', { domain: 'solar', useContext: true }], ['general', { domain: 'general', useContext: true }], ['context off', { domain: 'solar', useContext: false }]]) {
  const r = await translate({ text: read('starter/evaluation/texts/T04_en.txt'), sourceLanguage: 'en', targetLanguage: tgt, context });
  contrast.push({ tgt, label, text: r.text });
}

const size = (p) => statSync(root + p).size;
const sizes = Object.fromEntries(['en-indic', 'indic-en'].map((d) => {
  const files = JSON.parse(read(`models/${d}.manifest.json`)).files;
  const run = files.filter((f) => /\.onnx(\.data)?$|^tokenizer_(src|tgt|meta)\.json$/.test(f.name));
  const sum = (l) => l.reduce((n, f) => n + size(`models/${d}/${f.name}`), 0);
  return [d, { runtimeFiles: MB(sum(run)), allDownloaded: MB(sum(files)) }];
}));
const runtime = ['onnxruntime-web/dist/ort.wasm.min.mjs', 'onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', 'onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', '@huggingface/tokenizers/dist/tokenizers.mjs']
  .map((f) => [f, MB(size(`engine/node_modules/${f}`))]);
const env = {
  date: new Date().toISOString(), cpu: os.cpus()[0].model.trim(), logicalCores: os.cpus().length, ramGB: +(os.totalmem() / 2 ** 30).toFixed(1),
  os: `${os.version()} ${os.release()}`, node: process.version, ort: JSON.parse(read('engine/node_modules/onnxruntime-web/package.json')).version, threads, repeats,
};
const data = { env, cold, memory: { startRss, bothLoadedRss, peakRss: peakMB() }, sizes, runtime, items, contrast };
mkdirSync(root + 'docs', { recursive: true });
writeFileSync(root + 'docs/benchmark-results.json', JSON.stringify(data, null, 1));

const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return Math.round(s[Math.max(0, Math.ceil((p / 100) * s.length) - 1)]); };
const median = (a) => { const s = [...a].sort((x, y) => x - y); return Math.round((s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2); };
const table = (head, rows) => [head, head.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n');
const cell = (s) => s.replace(/\n/g, ' ').replace(/\|/g, '\\|');
const latency = [];
for (const [s, t] of DIRS) for (const kind of ['short', 'passage']) {
  const g = items.filter((i) => i.src === s && i.tgt === t && i.kind === kind);
  const b = g.flatMap((i) => i.baselineMs), c = g.flatMap((i) => i.customMs);
  const sum = (k, f) => g.reduce((n, i) => n + i[k][f], 0);
  latency.push([`${s} -> ${t}`, kind, `${g.length} x ${kind === 'short' ? repeats : 1}`, median(b), pct(b, 95), median(c), pct(c, 95),
    `${sum('baselineChecks', 'failed')}/${sum('baselineChecks', 'total')}`, `${sum('customChecks', 'failed')}/${sum('customChecks', 'total')}`]);
}
const md = `# Helio Lingo benchmarks

Generated by \`node engine/scripts/benchmark.mjs ${repeats} ${threads}\`. Raw data, including every timing and output: \`docs/benchmark-results.json\`.

## Hardware and method

- ${env.cpu}, ${env.logicalCores} logical cores, ${env.ramGB} GB RAM, ${env.os}
- Node ${env.node}, onnxruntime-web ${env.ort} WASM (CPU) backend, ${threads} thread(s); the app's browser worker uses 1 thread.
- **These are desktop Node measurements. They are not browser or mobile measurements.** Other development processes may have been running on the machine.
- Inputs: \`starter/evaluation/texts\`. Short message = one sentence from each of T01-T05; passage = each whole T01-T05 file.
- Baseline: same INT8 model and decoding, sentence split and required IndicTrans2 script/tokenisation steps only; no placeholders, glossary, checks or retry.
- Customized: the engine's \`translate()\` with domain context on (glossary rewrite applies to English sources only), placeholders, Spec Lock and retry. When a glossary rule fires it also computes the no-context alternative, which is included in the time.
- Latency is wall-clock, end to end, after one warm-up per direction. No output cache. Short rows have ${5 * repeats} samples; passage rows have only 5 (one run each, to fit the time available). P95 is nearest-rank, so it is at or near the maximum.

## Warm latency (ms) and automated checks

"Failed checks" counts numbers, units, codes, negation and danger words that the engine's own heuristic (\`speclock.js\`) did not find in the output. The customized engine uses the same heuristic to trigger retries, so this favours it. **It is not a translation accuracy score.** No native-speaker or reference-based quality evaluation was done.

${table(['Direction', 'Kind', 'Samples', 'Base median', 'Base P95', 'Custom median', 'Custom P95', 'Base failed checks', 'Custom failed checks'], latency)}

Compare these with the stretch targets in the brief (<200 ms short, <500 ms paragraph, <500 MB models, <1 GB incremental memory). Sentence chunking is used internally, but time to first segment was not measured because results are not streamed.

## Cold start and memory (fresh process per direction)

"Load" reads the files and creates three ONNX sessions; the OS file cache was not flushed. Memory is process resident set size in MB, including Node itself.

${table(['Model', 'Load ms', 'First translation ms', 'RSS before', 'RSS after load', 'Peak RSS'], cold.map((c) => [c.src === 'en' ? 'en-indic' : 'indic-en', Math.round(c.loadMs), Math.round(c.firstMs), c.startRss, c.loadedRss, c.peakRss]))}

Both directions in one process (the warm run): RSS before load ${startRss} MB, after loading both ${bothLoadedRss} MB, peak over the whole run ${data.memory.peakRss} MB. Peak incremental is about ${Math.round(data.memory.peakRss - startRss)} MB.

## Size (MB = 10^6 bytes)

${table(['Model', 'Files needed at runtime', 'All downloaded files'], Object.entries(sizes).map(([d, s]) => [d, s.runtimeFiles, s.allDownloaded]))}

Both directions at runtime: ${(sizes['en-indic'].runtimeFiles + sizes['indic-en'].runtimeFiles).toFixed(1)} MB. Malayalam and Hindi share these weights. Stretch target: under 500 MB.

${table(['Web runtime file', 'MB'], runtime)}

## T04 context contrast (same English input)

${table(['Target', 'Context', 'Output'], contrast.map((c) => [c.tgt, c.label, cell(c.text)]))}

The glossary has no sewing domain; a sewing request is served by the general domain.

## Example outputs (unedited, not verified by a native speaker)

${items.map((i) => `### ${i.id} ${i.kind}, ${i.src} -> ${i.tgt} (${i.domain})

- Source: ${cell(i.source)}
- Baseline: ${cell(i.baseline)}
- Customized: ${cell(i.custom)}${i.warnings.length ? `\n- Warnings: ${cell(i.warnings.join(' ; '))}` : ''}`).join('\n\n')}
`;
writeFileSync(root + 'docs/BENCHMARKS.md', md);
console.error('done');
