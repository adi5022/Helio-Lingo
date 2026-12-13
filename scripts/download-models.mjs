// Usage: node scripts/download-models.mjs [--verify]
// Fetches the exact revisions in models/*.manifest.json and checks SHA-256. --verify makes no network request.
import { createReadStream, createWriteStream, existsSync, readFileSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../models/', import.meta.url));
const verifyOnly = process.argv.includes('--verify');
const sha256 = async (path) => {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
};
let bad = 0;
for (const dir of ['en-indic', 'indic-en']) {
  const m = JSON.parse(readFileSync(`${root}${dir}.manifest.json`, 'utf8').replace(/^﻿/, ''));
  await mkdir(root + dir, { recursive: true });
  for (const f of m.files) {
    const path = `${root}${dir}/${f.name}`;
    if (existsSync(path) && (await sha256(path)) === f.sha256) { console.log('ok      ', `${dir}/${f.name}`); continue; }
    if (verifyOnly) { console.log('BAD     ', `${dir}/${f.name}`); bad++; continue; }
    console.log('download', `${dir}/${f.name}`, f.size);
    const res = await fetch(`https://huggingface.co/${m.repo}/resolve/${m.revision}/${f.name}`);
    if (!res.ok) throw new Error(`${res.status} for ${f.name}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(`${path}.part`));
    if ((await sha256(`${path}.part`)) !== f.sha256) { await rm(`${path}.part`); throw new Error(`SHA-256 mismatch: ${dir}/${f.name}`); }
    await rename(`${path}.part`, path);
  }
}
if (bad) { console.error(`${bad} file(s) missing or altered`); process.exit(1); }
console.log('All model files verified.');
