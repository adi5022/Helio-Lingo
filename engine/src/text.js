// Pure text processing (no DOM, Node or ONNX APIs) so it ports to React Native.
// Follows VarunGumma/IndicTransToolkit processor.pyx and anoopkunchukuttan/indic_nlp_library.
export const TAGS = { en: 'eng_Latn', hi: 'hin_Deva', ml: 'mal_Mlym' };

const INDIC_ZERO = [0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0c66, 0x0ce6, 0x0d66, 0x0660, 0x06f0, 0x1c50, 0xabf0];
export const asciiDigits = (s) => s.replace(/\p{Nd}/gu, (c) => {
  const z = INDIC_ZERO.find((b) => c.charCodeAt(0) >= b && c.charCodeAt(0) <= b + 9);
  return z === undefined ? c : String(c.charCodeAt(0) - z);
});

// Old-style chillu (consonant + virama + ZWJ) to atomic chillu, as in MalayalamNormalizer.
const CHILLU = { '\u0d23': '\u0d7a', '\u0d28': '\u0d7b', '\u0d30': '\u0d7c', '\u0d32': '\u0d7d', '\u0d33': '\u0d7e', '\u0d15': '\u0d7f' };
export const normalizeChillu = (s) => s.replace(/([\u0d23\u0d28\u0d30\u0d32\u0d33\u0d15])\u0d4d\u200d/g, (_, c) => CHILLU[c]);

function normalizeIndic(s, lang) {
  if (lang === 'ml') s = normalizeChillu(s);
  s = s.replace(/[\ufeff\ufffe\u2060\u00ad\u200c\u200d]/g, '').replace(/[\u200b\u00a0]/g, ' ');
  if (lang === 'hi') {
    const nukta = { '\u0929': '\u0928', '\u0931': '\u0930', '\u0934': '\u0933', '\u0958': '\u0915', '\u0959': '\u0916', '\u095a': '\u0917', '\u095b': '\u091c', '\u095c': '\u0921', '\u095d': '\u0922', '\u095e': '\u092b', '\u095f': '\u092f' };
    return s.replace(/\u0972/g, '\u090f').replace(/[\u0929\u0931\u0934\u0958-\u095f]/g, (c) => nukta[c] + '\u093c')
      .replace(/\|/g, '\u0964').replace(/([\u0900-\u097f]):/g, '$1\u0903');
  }
  return s.replace(/\u0d64/g, '\u0964').replace(/\u0d65/g, '\u0965').replace(/\u0d46\u0d3e/g, '\u0d4a')
    .replace(/\u0d47\u0d3e/g, '\u0d4b').replace(/\u0d46\u0d57/g, '\u0d4c').replace(/\u0d57/g, '\u0d4c')
    .replace(/([\u0d00-\u0d7f]):/g, '$1\u0d03');
}

// Coordinated-offset transliteration (offsets 0x00-0x6F only, so atomic chillus stay); danda is kept.
function shift(s, from, to) {
  return s.replace(new RegExp(`[\\u${from.toString(16).padStart(4, '0')}-\\u${(from + 0x6f).toString(16).padStart(4, '0')}]`, 'g'),
    (c) => (c === '\u0964' || c === '\u0965' ? c : String.fromCharCode(c.charCodeAt(0) - from + to)));
}

function puncNorm(s) {
  return s.replace(/\r/g, '').replace(/\(\s*/g, '(').replace(/\s*\)/g, ')').replace(/\s:\s?/g, ':').replace(/\s;\s?/g, ';')
    .replace(/[`´‘‚’]/g, "'").replace(/[„“”«»]/g, '"').replace(/[–—]/g, '-').replace(/ %/g, '%').replace(/ ([?!;])/g, '$1')
    .replace(/ {2,}/g, ' ').replace(/\) ([.!:?;,])/g, ')$1').replace(/(\d) %/g, '$1%').replace(/"([,.]+)/g, '$1"')
    .replace(/(\d)\u00a0(\d)/g, '$1.$2').trim();
}

// Subset of the Moses English tokenizer: split punctuation, keep decimals, hyphens and contractions.
function tokenizeEnglish(s) {
  return s.replace(/(<ID\d+>)|([^\p{L}\p{N}\p{M}\s.',\-])/gu, (m, id) => ` ${m} `)
    .replace(/(?<!\d),|,(?!\d)/g, ' , ')
    .replace(/n't\b/g, " n't").replace(/(\p{L})'(s|re|ve|ll|d|m)\b/giu, "$1 '$2")
    .replace(/(?<!\b(?:e\.g|i\.e|Mr|Mrs|Dr|No|approx|vs))\.(?=\s*["')\]]*\s*$)/, ' . ')
    .replace(/\s+/g, ' ').trim();
}

function tokenizeIndic(s) {
  return s.replace(/(<ID\d+>)|([!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~\u0964\u0965])/g, (m) => ` ${m} `)
    .replace(/(\d) ([.,:/]) (?=\d)/g, '$1$2').replace(/\s+/g, ' ').trim();
}

// Identifiers: upper-case hyphen/slash codes with a digit (SITE-KL-204, TVM-A/17) and long letter-digit codes (GSTIN).
export const ID_CODE = '(?<![A-Za-z0-9_/-])(?:(?=[A-Z0-9/-]*\\d)[A-Z][A-Z0-9]+(?:[-/][A-Z0-9]+)+|(?=\\d*[A-Z])(?=[A-Z]*\\d)[A-Z0-9]{8,})(?![A-Za-z0-9])';
const NUMERIC = /(~?\d+\.?\d*\s?%?\s?-?\s?~?\d+\.?\d*\s?%|~?\d+%|\d+[-/.,:']\d+[-/.,:'+]\d+(?:\.\d+)?|\d+[-/.:'+]\d+(?:\.\d+)?)/g;

// IndicTransToolkit placeholder patterns (URL pattern simplified; {{...}} added by us).
const TOOLKIT = [
  /\{\{\s*[^{}]+?\s*\}\}/g,
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
  /\b(?:(?:https?|ftp):\/\/|www\.)[\w\-./?#&=%]+[\w/]/g,
  new RegExp(ID_CODE, 'g'),
  NUMERIC,
  /[A-Za-z0-9]*[#|@]\w+/g,
];

/** Returns { text, ids } where text is the model input after the language tags. */
export function preprocess(sentence, src, extraSpans = []) {
  let s = asciiDigits(puncNorm(sentence));
  const ids = [];
  const wrap = (match) => { ids.push(match); return `<ID${ids.length}>`; };
  // Forced spans first (longest first), never inside an existing tag.
  for (const span of [...extraSpans].sort((a, b) => b.length - a.length)) {
    const parts = s.split(/(<ID\d+>)/);
    const i = parts.findIndex((p, n) => n % 2 === 0 && p.includes(span));
    if (i >= 0) { parts[i] = parts[i].replace(span, () => wrap(span)); s = parts.join(''); }
  }
  TOOLKIT.forEach((re) => {
    s = s.replace(re, (m) => (re === NUMERIC && m.replace(/[ .:]/g, '').length < 4 ? m : wrap(m)));
  });
  s = s.replace(/\s+/g, ' ');
  if (src === 'en') return { text: tokenizeEnglish(s), ids };
  let t = tokenizeIndic(normalizeIndic(s.trim(), src));
  if (src === 'ml') t = shift(t, 0x0d00, 0x0900).replace(/ \u094d /g, '\u094d');
  return { text: t, ids };
}

const ID_TAG = /[<[]\s*(?:ID|id|आईडी|आई\s?\.\s?डी\s?\.?|आय\s?डी|आय\.\s?डी\.|आइ\s?डी|ऐडि|ऐटि|आइडि)\s*(\d+)(?:[sxy](?![A-Za-z0-9])|\s*\\)?(?:\s*(?:[\]>′]|\^\s*\d\b|x1\b|\u0302|Â))*/g;

export function postprocess(raw, tgt, ids, source = '') {
  const returned = new Set();
  let s = raw.replace(ID_TAG, (m, n) => {
    if (ids[n - 1] === undefined) return m;
    returned.add(+n);
    return `\u0000${n}\u0000`;
  });
  if (tgt === 'ml') s = normalizeChillu(shift(s, 0x0900, 0x0d00));
  s = tgt === 'en'
    ? s.replace(/ (n't|'(?:s|re|ve|ll|d|m))\b/gi, '$1').replace(/ ([.,!?;:%)\]}])/g, '$1').replace(/([([{]) /g, '$1')
    : s.replace(/ ([!%)\]},.:;>?\u0964\u0965])/g, '$1').replace(/([#$([{<@]) /g, '$1').replace(/ ([-/\\]) /g, '$1')
      .replace(/(\d[,.:/]) (?=\d)/g, '$1');
  if (tgt === 'en') s = s.replace(/(n) 't\b/gi, "$1't");
  // The model sometimes writes a label's colon as a visarga.
  else if (source.includes(':')) s = s.replace(/([\p{L}\p{M}\u0000])[\u0903\u0d03](?=\s|$)/gu, '$1:');
  // Restore after script conversion so protected spans keep their original characters.
  s = s.replace(/\u0000(\d+)\u0000(?=([A-Za-z])?)/g, (_, n, next) => ids[n - 1] + (next ? ' ' : ''));
  return { text: s.trim(), lostSpans: ids.filter((_, i) => !returned.has(i + 1)) };
}

/** Splits into sentences, keeping the whitespace that followed each one. */
export function splitSentences(text, maxChars = 300) {
  const out = [];
  const re = /[\s\S]*?(?:(?<!\b(?:e\.g|i\.e|Mr|Mrs|Dr|No|approx|vs|Rs))[.!?\u0964](?=\s|$)|\n|$)(\s*)/g;
  for (const m of text.matchAll(re)) {
    let body = m[0].trim();
    if (!body) continue;
    const sep = /\n/.test(m[0].slice(m[0].indexOf(body) + body.length)) || m[0].endsWith('\n') ? '\n' : ' ';
    while (body.length > maxChars) {
      let cut = Math.max(body.lastIndexOf(', ', maxChars), body.lastIndexOf('; ', maxChars));
      if (cut < maxChars / 3) cut = body.lastIndexOf(' ', maxChars);
      if (cut <= 0) cut = maxChars;
      out.push({ text: body.slice(0, cut + 1).trim(), sep: ' ' });
      body = body.slice(cut + 1).trim();
    }
    out.push({ text: body, sep });
  }
  return out;
}
