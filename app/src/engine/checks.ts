/** Detects numbers, IDs and {{placeholders}} that were lost or altered between source and output. */
const TOKEN = /\{\{\s*[\w.]+\s*\}\}|\b[A-Z]+(?:[-_/]?[A-Z0-9])*|\d+(?:[.,]\d+)*/g;

// Malayalam (U+0D66) and Devanagari (U+0966) digits count as the same value as ASCII digits.
const toAsciiDigits = (s: string) =>
  s.replace(/[०-९൦-൯]/g, (c) => {
    const code = c.charCodeAt(0);
    return String(code - (code >= 0x0d66 ? 0x0d66 : 0x0966));
  });

function tokens(text: string): string[] {
  return (toAsciiDigits(text).match(TOKEN) ?? [])
    .filter((t) => t.startsWith('{{') || /\d/.test(t))
    .map((t) => (t.startsWith('{{') ? t.replace(/\s/g, '') : t.replace(/,/g, '')));
}

export function checkPreserved(source: string, output: string): string[] {
  const remaining = tokens(output);
  const warnings: string[] = [];
  for (const token of tokens(source)) {
    const i = remaining.indexOf(token);
    if (i >= 0) remaining.splice(i, 1);
    else warnings.push(`Missing or altered in output: ${token}`);
  }
  for (const token of remaining) warnings.push(`Not in source: ${token}`);
  return warnings;
}
