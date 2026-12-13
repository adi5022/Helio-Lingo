// Main-thread wrapper. Copy into the app; it has no imports.
export function createTranslator(workerUrl = '/engine/src/worker.js') {
  const worker = new Worker(workerUrl, { type: 'module' });
  const pending = new Map();
  let next = 0;
  worker.onmessage = ({ data }) => {
    const p = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) p?.reject(new Error(data.error)); else p?.resolve(data.result);
  };
  worker.onerror = (e) => {
    for (const p of pending.values()) p.reject(new Error(e.message || 'Translation worker failed to load'));
    pending.clear();
  };
  const call = (type, payload) => new Promise((resolve, reject) => {
    pending.set(++next, { resolve, reject });
    worker.postMessage({ id: next, type, payload });
  });
  return {
    translate: (request) => call('translate', request),
    preload: (direction = 'en-indic') => call('load', direction),
    dispose: () => worker.terminate(),
  };
}
