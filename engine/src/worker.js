// Module web worker. All URLs are relative to this file, so no network beyond the app's own origin.
import * as ort from '../vendor/ort.wasm.min.mjs';
import { Tokenizer } from '../vendor/tokenizers.mjs';
import { loadModel } from './model.js';
import { createEngine } from './engine.js';

const at = (p) => new URL(p, import.meta.url).href;
ort.env.wasm.wasmPaths = at('../vendor/');
ort.env.wasm.numThreads = 1; // multi-threaded WASM hung inside this worker in testing

const get = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Missing local asset: ${url} (${r.status})`);
  return r;
};
const models = {};
const getModel = (dir) => (models[dir] ??= loadModel({
  ort, Tokenizer,
  readFile: async (n) => new Uint8Array(await (await get(at(`../models/${dir}/${n}`))).arrayBuffer()),
}).catch((e) => { delete models[dir]; throw e; }));
const translate = createEngine({ getModel, getGlossary: async (d) => (await get(at(`../glossary/${d}.json`))).json() });

let queue = Promise.resolve();
self.onmessage = ({ data: { id, type, payload } }) => {
  queue = queue.then(async () => {
    try {
      const result = type === 'load' ? void (await getModel(payload)) : await translate(payload);
      self.postMessage({ id, result });
    } catch (e) {
      self.postMessage({ id, error: String(e?.message ?? e) });
    }
  });
};
