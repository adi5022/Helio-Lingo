// Node loader (tests). Same onnxruntime-web WASM backend as the browser.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Tokenizer } from '@huggingface/tokenizers';
import * as ort from 'onnxruntime-web';
import { loadModel } from './model.js';
import { createEngine } from './engine.js';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));

export function createNodeEngine({ modelsDir = at('../../models/'), threads = 4 } = {}) {
  ort.env.wasm.numThreads = threads;
  const models = {};
  const load = (dir) => (models[dir] ??= loadModel({ ort, Tokenizer, readFile: async (n) => new Uint8Array(await readFile(`${modelsDir}/${dir}/${n}`)) }));
  const translate = createEngine({
    getModel: load,
    getGlossary: async (d) => JSON.parse(await readFile(at(`../glossary/${d}.json`), 'utf8')),
  });
  return { translate, load };
}
