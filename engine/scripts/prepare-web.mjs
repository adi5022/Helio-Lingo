// Usage: node scripts/prepare-web.mjs <outDir>   e.g. ../app/public/engine
import { cp, mkdir, link, copyFile, readdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = resolve(process.argv[2] ?? join(root, 'dist-web'));
await mkdir(join(out, 'vendor'), { recursive: true });
await cp(join(root, 'src'), join(out, 'src'), { recursive: true });
await cp(join(root, 'glossary'), join(out, 'glossary'), { recursive: true });
const ort = join(root, 'node_modules/onnxruntime-web/dist');
for (const f of ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) await copyFile(join(ort, f), join(out, 'vendor', f));
await copyFile(join(root, 'node_modules/@huggingface/tokenizers/dist/tokenizers.mjs'), join(out, 'vendor/tokenizers.mjs'));
const wanted = /\.onnx(\.data)?$|^tokenizer_(src|tgt|meta)\.json$/;
for (const dir of ['en-indic', 'indic-en']) {
  const from = join(root, '../models', dir);
  await mkdir(join(out, 'models', dir), { recursive: true });
  for (const f of (await readdir(from)).filter((n) => wanted.test(n))) {
    const to = join(out, 'models', dir, f);
    await rm(to, { force: true });
    await link(join(from, f), to).catch(() => copyFile(join(from, f), to)); // hard link: no extra disk space
  }
}
console.log('Web assets ready in', out);
