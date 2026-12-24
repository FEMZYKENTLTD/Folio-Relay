import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build, files, site } from './build.mjs';

const types = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.xml': 'application/xml; charset=utf-8', '.xsd': 'application/xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.nojekyll': 'text/plain',
}));
const publicFiles = new Set(files);

export function createPreviewServer(base = '/') {
  if (!/^\/(?:[A-Za-z0-9._-]+\/)*$/.test(base)) throw new TypeError('BASE_PATH must end in /');
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }); res.end(); return;
    }
    const urlPath = req.url?.split('?')[0] ?? '';
    if (base !== '/' && urlPath === base.slice(0, -1)) {
      res.writeHead(308, { Location: base }); res.end(); return;
    }
    const asset = urlPath.startsWith(base) ? urlPath.slice(base.length) || 'index.html' : '';
    if (!publicFiles.has(asset)) { res.writeHead(404); res.end('Not found'); return; }
    try {
      const data = await readFile(new URL(asset, site));
      res.writeHead(200, { 'Content-Type': types.get(extname(asset)) ?? 'text/plain', 'Content-Length': data.length });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
      res.writeHead(503); res.end('Run npm run build before serving.');
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await build();
  const host = process.env.HOST ?? '127.0.0.1';
  const port = Number(process.env.PORT ?? '4173');
  const base = process.env.BASE_PATH ?? '/';
  const server = createPreviewServer(base);
  server.listen(port, host, () => console.log(`Folio Relay: http://${host}:${server.address().port}${base}`));
}
