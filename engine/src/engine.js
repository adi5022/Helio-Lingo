// Orchestration: sentence split, pre/post-processing, Spec Lock retry, domain rewrite (Sense Flip).
import { TAGS, preprocess, postprocess, splitSentences } from './text.js';
import { extract, verify } from './speclock.js';

export function applyGlossary(sentence, rules) {
  let text = sentence;
  const applied = [];
  for (const r of rules) {
    if (r.requires && !new RegExp(r.requires, 'i').test(sentence)) continue;
    if (r.unless && new RegExp(r.unless, 'i').test(sentence)) continue;
    const next = text.replace(new RegExp(r.match, 'gi'), r.replace);
    if (next !== text) { applied.push(r.term); text = next; }
  }
  return { text, applied };
}

/**
 * getModel(direction) resolves a model adapter for 'en-indic' | 'indic-en'.
 * getGlossary(domain) resolves { rules: [...] } or null.
 */
export function createEngine({ getModel, getGlossary = async () => null }) {
  async function once(model, sentence, src, tgt, forced, stats) {
    const { text, ids } = preprocess(sentence, src, forced);
    const g = await model.generate(`${TAGS[src]} ${TAGS[tgt]} ${text}`);
    stats.inputTokens += g.inputTokens;
    stats.outputTokens += g.outputTokens;
    const p = postprocess(g.text, tgt, ids, sentence);
    return { ...p, raw: g.text, modelInput: text, truncated: g.truncated };
  }

  // Translate one sentence; `original` is what Spec Lock compares against.
  async function locked(model, input, original, src, tgt, stats) {
    const items = extract(original, src);
    const run = async (forced) => {
      const r = await once(model, input, src, tgt, forced, stats);
      r.checks = verify(items, original, r.text, tgt);
      r.failures = r.checks.filter((c) => !c.ok).length + r.lostSpans.length;
      return r;
    };
    let best = await run([]);
    if (best.failures) {
      // Negation and danger words cannot be frozen as placeholders; only literal spans can.
      const forced = best.checks.filter((c) => !c.ok && c.type !== 'negation' && c.type !== 'danger').map((c) => c.span);
      if (forced.length) {
        stats.retries++;
        const retry = await run(forced);
        if (retry.failures < best.failures) best = retry;
      }
    }
    return best;
  }

  return async function translate({ text, sourceLanguage: src, targetLanguage: tgt, context }) {
    const started = Date.now();
    if (!TAGS[src] || !TAGS[tgt]) throw new Error(`Unsupported language: ${src} -> ${tgt}`);
    if (src !== 'en' && tgt !== 'en') throw new Error('Only English <-> Malayalam/Hindi is supported.');
    if (src === tgt) return { text, warnings: [], metrics: { latencyMs: 0 }, specLock: { checks: [], retried: false }, raw: [] };
    const model = await getModel(src === 'en' ? 'en-indic' : 'indic-en');
    const domain = context?.useContext === false ? 'general' : context?.domain ?? 'general';
    const rules = src === 'en' && domain !== 'general' ? (await getGlossary(domain))?.rules ?? [] : [];
    const stats = { inputTokens: 0, outputTokens: 0, retries: 0 };
    const warnings = [];
    const checks = [];
    const raw = [];
    const applied = new Set();
    let out = '';
    let plain = '';
    let rewritten = '';
    for (const { text: sentence, sep } of splitSentences(text ?? '')) {
      const g = applyGlossary(sentence, rules);
      const r = await locked(model, g.text, sentence, src, tgt, stats);
      let base = r;
      if (g.applied.length) {
        g.applied.forEach((t) => applied.add(t));
        base = await locked(model, sentence, sentence, src, tgt, stats);
      }
      out += r.text + sep;
      plain += base.text + sep;
      rewritten += g.text + sep;
      raw.push({ modelInput: r.modelInput, modelOutput: r.raw });
      checks.push(...r.checks);
      for (const c of r.checks) if (!c.ok) warnings.push(`Check ${c.type} "${c.span}": not found as expected in the translation of "${sentence}"`);
      for (const span of r.lostSpans) warnings.push(`Protected span "${span}" was dropped or mangled in: "${sentence}"`);
      if (r.truncated) warnings.push(`Output was cut off at the length limit for: "${sentence}"`);
    }
    const result = {
      text: out.trim(),
      warnings,
      metrics: { latencyMs: Date.now() - started, sentences: raw.length, ...stats },
      specLock: { checks, retried: stats.retries > 0 },
      raw,
    };
    if (applied.size) {
      result.alternative = {
        label: 'without domain context', text: plain.trim(), domain, terms: [...applied],
        rewrittenSource: rewritten.trim(), differs: plain.trim() !== out.trim(),
      };
    }
    return result;
  };
}
