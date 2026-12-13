// Tiny static server for checking the browser build.
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, extname } from 'node:path';
const root = fileURLToPath(new URL('../dist-web', import.meta.url));
const types = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' };
createServer((q, r) => {
  const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };
  const path = decodeURIComponent(q.url.split('?')[0]);
  if (path === '/') return r.writeHead(200, { ...headers, 'Content-Type': 'text/html' }).end('<!doctype html><title>engine test</title>');
  try {
    const file = join(root, path);
    if (!file.startsWith(root)) throw 0;
    const size = statSync(file).size;
    r.writeHead(200, { ...headers, 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': size });
    createReadStream(file).pipe(r);
  } catch { r.writeHead(404, headers).end(); }
}).listen(8791, '127.0.0.1', () => console.log('http://127.0.0.1:8791'));
