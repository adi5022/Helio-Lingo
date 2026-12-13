// Regenerates packs/{ml,hi}/manifest.json and packs/catalog.json from the files on disk.
import { readFileSync, writeFileSync, statSync, mkdirSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const json = (p) => JSON.parse(readFileSync(root + p, 'utf8').replace(/^﻿/, ''));
const file = (path) => ({ path, bytes: statSync(root + path).size, sha256: createHash('sha256').update(readFileSync(root + path)).digest('hex') });
const runtime = /\.onnx(\.data)?$|^tokenizer_(src|tgt|meta)\.json$/;
const dependencies = ['en-indic', 'indic-en'].map((id) => {
  const m = json(`models/${id}.manifest.json`);
  const files = m.files.filter((f) => runtime.test(f.name)).map((f) => {
    const got = file(`models/${id}/${f.name}`);
    if (got.sha256 !== f.sha256) throw new Error(`Hash mismatch ${got.path}`);
    return { role: f.name.startsWith('tokenizer') ? 'tokenizer' : 'model', ...got };
  });
  return { id, shared: true, repo: m.repo, revision: m.revision, license: m.license, totalBytes: files.reduce((n, f) => n + f.bytes, 0), files };
});
const packs = [['ml', 'Malayalam'], ['hi', 'Hindi']].map(([locale, name]) => {
  mkdirSync(`${root}packs/${locale}`, { recursive: true });
  const resources = ['categories', 'glossary'].map((n) => {
    copyFileSync(`${root}starter/packs/${locale}/${n}.json`, `${root}packs/${locale}/${n}.json`);
    return { role: n, ...file(`packs/${locale}/${n}.json`), source: 'unmodified organizer starter-kit seed' };
  });
  const manifest = {
    product: 'Helio Lingo', locale, name, version: '1.0.0', directions: [`en-${locale}`, `${locale}-en`],
    independentInstallRemove: false,
    status: 'Descriptive manifest only. The app does not read it; install, activate and remove of individual packs is not implemented.',
    runtime: { 'onnxruntime-web': json('engine/node_modules/onnxruntime-web/package.json').version, '@huggingface/tokenizers': json('engine/node_modules/@huggingface/tokenizers/package.json').version },
    engineGlossaries: ['general', 'solar', 'battery', 'service', 'billing'].map((d) => file(`engine/glossary/${d}.json`)),
    engineGlossaryNote: 'English-side source rewrites, shared by both packs.',
    resources, dependencies,
  };
  writeFileSync(`${root}packs/${locale}/manifest.json`, JSON.stringify(manifest, null, 2));
  return { locale, version: manifest.version, directions: manifest.directions, manifest: `${locale}/manifest.json`, dependencies: ['en-indic', 'indic-en'] };
});
writeFileSync(`${root}packs/catalog.json`, JSON.stringify({ schemaVersion: 1, product: 'Helio Lingo', independentInstallRemove: false, packs }, null, 2));
console.log('packs written');
