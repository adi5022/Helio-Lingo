// Spec Lock: what must survive translation, and hand-written accepted forms per language.
import { asciiDigits, normalizeChillu, ID_CODE } from './text.js';

// [source spellings, accepted forms in any output language]
const UNITS = [
  ['%', ['%', 'शतमान', 'प्रतिशत', 'फीसदी', 'ശതമാനം', 'percent']],
  ['kWh|KWh|kwh', ['kWh', 'किलोवाट घंटे', 'किलोवाट-घंटे', 'किलोवाट आवर', 'കിലോവാട്ട്', 'കിലോ വാട്ട്']],
  ['kWp', ['kWp', 'किलोवाट पीक', 'കിലോവാട്ട് പീക്ക്']],
  ['MWh', ['MWh', 'मेगावाट घंटे', 'മെഗാവാട്ട്']],
  ['kW|KW', ['kW', 'किलोवाट', 'കിലോവാട്ട്', 'കിലോ വാട്ട്']],
  ['MW', ['MW', 'मेगावाट', 'മെഗാവാട്ട്']],
  ['Ah', ['Ah', 'एम्पीयर घंटे', 'एएच', 'ആമ്പിയർ', 'എഎച്ച്']],
  ['V|volts?', ['V', 'वोल्ट', 'वी', 'വോൾട്ട്', 'വി']],
  ['A|amps?|amperes?', ['A', 'एम्पीयर', 'एंपियर', 'ആമ്പിയർ', 'ആംപിയർ', 'ആംപ']],
  ['W|watts?', ['W', 'वाट', 'വാട്ട്']],
  ['Hz', ['Hz', 'हर्ट्ज', 'ഹെർട്സ്', 'ഹെർട്ട്സ്']],
  ['°C', ['°C', 'डिग्री', 'ഡിഗ്രി']],
  ['mm2|mm²|sq\\.? ?mm', ['mm2', 'mm²', 'वर्ग मिमी', 'वर्ग मिलीमीटर', 'ചതുരശ്ര മില്ലിമീറ്റർ']],
  ['mm', ['mm', 'मिमी', 'मिलीमीटर', 'മില്ലിമീറ്റർ']],
  ['km', ['km', 'किलोमीटर', 'किमी', 'കിലോമീറ്റർ']],
  ['m|met(?:er|re)s?', ['m', 'मीटर', 'മീറ്റർ']],
  ['kg', ['kg', 'किलो', 'കിലോ']],
  ['hours?|hrs?', ['hour', 'hr', 'घंट', 'മണിക്കൂർ']],
  ['minutes?|mins?', ['minute', 'min', 'मिनट', 'മിനിറ്റ്']],
  ['days?', ['day', 'दिन', 'ദിവസ']],
  ['Rs\\.?|INR|₹', ['Rs', 'INR', '₹', 'रुपय', 'रुपए', 'രൂപ']],
];
const NUM = '\\d+(?:,\\d+)*(?:\\.\\d+)?';
const UNIT_ALT = UNITS.map((u) => u[0]).join('|');
const UNIT_RE = new RegExp(`(?<![A-Za-z0-9])(${NUM})\\s?(${UNIT_ALT})(?![A-Za-z0-9])`, 'g');
const CURRENCY_RE = new RegExp(`(Rs\\.?|INR|₹)\\s?(${NUM})`, 'g');
const CODE_RE = new RegExp(`\\{\\{\\s*[^{}]+?\\s*\\}\\}|${ID_CODE}|(?<![A-Za-z0-9])(?:[A-Z]{1,6}[-_/]?\\d+[A-Z0-9]*(?:[-_/.][A-Z0-9]+)*|\\d+[A-Z]{2,}\\d*|mm2|mm²)(?![A-Za-z0-9])`, 'g');
const NUMBER_RE = new RegExp(`\\d+(?:[.,:/-]\\d+)*`, 'g');

const NEG_SRC = { en: /\b(?:not|no|never|none|without|cannot|neither|nor)\b|n't\b/i, hi: /(?<![\p{L}\p{M}])(?:नहीं|न|मत|बिना|ना)(?![\p{L}\p{M}])/u, ml: /ഇല്ല|അല്ല|അരുത്|രുത്[‌\s.!]|ാതെ|വേണ്ട|ില്ല/ };
const NEG_OUT = { ...NEG_SRC, ml: /ഇല്ല|അല്ല|രുത്|ാതെ|ാത്ത|വേണ്ട|ല്ല(?:\s|\.|$)|ില്ല|യില്ല|വയ്യ|പാടില്ല|ഒഴിവാക്ക/ };
NEG_OUT.en = /\b(?:not|no|never|none|without|cannot|neither|nor|unable)\b|n't\b/i;

const DANGER = [
  [/\bdanger(?:ous)?\b|\bhazard/i, { hi: ['खतर', 'ख़तर', 'जोखिम'], ml: ['അപകട'] }],
  [/\bwarning\b|\bcaution\b/i, { hi: ['चेतावनी', 'सावधान'], ml: ['മുന്നറിയിപ്പ്', 'ജാഗ്രത', 'ശ്രദ്ധ'] }],
  [/\bfire\b/i, { hi: ['आग', 'अग्नि'], ml: ['തീ', 'അഗ്നി'] }],
  [/\b(?:electric )?shock\b|\belectrocution\b/i, { hi: ['झटक', 'शॉक', 'करंट'], ml: ['ഷോക്ക്', 'ആഘാത'] }],
  [/\bhigh voltage\b/i, { hi: ['उच्च वोल्टेज', 'हाई वोल्टेज'], ml: ['ഉയർന്ന വോൾട്ട', 'ഹൈ വോൾട്ട'] }],
  [/\bdeath\b|\bfatal/i, { hi: ['मृत्यु', 'मौत', 'घातक', 'जानलेवा'], ml: ['മരണ', 'മാരക'] }],
];

const norm = (s) => normalizeChillu(asciiDigits(s)).replace(/(\d),(?=\d{2,3})/g, '$1');

export function extract(source, lang) {
  const s = asciiDigits(source);
  const items = [];
  for (const m of s.matchAll(CODE_RE)) items.push({ type: m[0].startsWith('{{') ? 'placeholder' : 'code', span: m[0] });
  const noCodes = s.replace(CODE_RE, ' ');
  for (const m of noCodes.matchAll(UNIT_RE)) items.push({ type: 'quantity', span: m[0], number: m[1], unit: m[2] });
  for (const m of noCodes.matchAll(CURRENCY_RE)) items.push({ type: 'quantity', span: m[0], number: m[2], unit: m[1] });
  const rest = noCodes.replace(UNIT_RE, ' ').replace(CURRENCY_RE, ' ');
  for (const m of rest.matchAll(NUMBER_RE)) items.push({ type: 'number', span: m[0], number: m[0] });
  const neg = source.match(NEG_SRC[lang]);
  if (neg) items.push({ type: 'negation', span: neg[0].trim() });
  if (lang === 'en') for (const [re] of DANGER) { const m = source.match(re); if (m) items.push({ type: 'danger', span: m[0] }); }
  return items;
}

const count = (hay, needle, re) => (hay.match(re ?? new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) ?? []).length;
const numberRe = (n) => new RegExp(`(?<!\\d|\\d[.,])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\d|[.,]\\d)`, 'g');

/** Marks each extracted item ok / not ok against the output. */
export function verify(items, source, output, tgt) {
  const out = norm(output);
  const src = norm(source);
  return items.map((it) => {
    let ok = true;
    if (it.type === 'placeholder' || it.type === 'code') ok = count(out, it.span) >= count(src, it.span);
    else if (it.number !== undefined) {
      const n = norm(it.number);
      ok = count(out, n, numberRe(n)) >= count(src, n, numberRe(n));
      if (ok && it.unit) {
        const forms = UNITS.find(([p]) => new RegExp(`^(?:${p})$`).test(it.unit))[1];
        // Short Latin/letter symbols must stand alone right after the number.
        ok = forms.some((f) => (f.length <= 2 && f !== '%' && f !== '₹'
          ? new RegExp(`(?:\\d\\s?)${f}(?![\\p{L}\\p{M}])`, 'u').test(out)
          : out.includes(normalizeChillu(f))));
      }
    } else if (it.type === 'negation') ok = NEG_OUT[tgt].test(out);
    else if (it.type === 'danger' && tgt !== 'en') {
      const forms = DANGER.find(([re]) => re.test(it.span))[1][tgt];
      ok = forms.some((f) => out.includes(normalizeChillu(f)));
    }
    return { ...it, ok };
  });
}
