import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const types = new Map([['.html','text/html; charset=utf-8'],['.js','text/javascript; charset=utf-8'],['.css','text/css; charset=utf-8'],['.svg','image/svg+xml'],['.webp','image/webp'],['.txt','text/plain; charset=utf-8'],['.woff2','font/woff2'],['.png','image/png'],['.xml','application/xml; charset=utf-8']]);

/** Serve built files for QA, emulating the project's universal Cloudflare rules. `api` answers POST /api/quote, as the Worker would. */
export async function serveStatic({ port = 0, folder = 'dist', api = null } = {}) {
  const dist = resolve(root, folder);
  const headerFile = await readFile(join(dist, '_headers'), 'utf8');
  const headers = Object.fromEntries(headerFile.split(/\r?\n/).flatMap(line => {
    const match = line.match(/^\s+([^:]+):\s*(.+)$/);
    return match ? [[match[1], match[2]]] : [];
  }));
  const server = createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (api && pathname === '/api/quote') {
        const chunks = []; for await (const chunk of req) chunks.push(chunk);
        const answer = await api(new Request('http://' + req.headers.host + req.url, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }));
        res.writeHead(answer.status, Object.fromEntries(answer.headers)); res.end(Buffer.from(await answer.arrayBuffer())); return;
      }
      const path = resolve(dist, '.' + pathname);
      const file = pathname.endsWith('/') ? join(path, 'index.html') : path;
      if (!['GET','HEAD'].includes(req.method)) {
        res.writeHead(405, { ...headers, Allow:'GET, HEAD' }); res.end(); return;
      }
      let data, status = 200, contentType = types.get(extname(file));
      try {
        if (!file.startsWith(dist + sep) || !contentType || basenameIsPrivate(file)) throw new Error('Not found');
        data = await readFile(file);
      } catch {
        status = 404; contentType = types.get('.html'); data = await readFile(join(dist, '404.html'));
      }
      res.writeHead(status, { ...headers, 'Content-Type': contentType, 'Content-Length': data.length });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
      res.writeHead(400, headers); res.end();
    }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  // Locally, the one address the page may contact is this server's own quote route.
  const url = `http://127.0.0.1:${server.address().port}`;
  headers['Content-Security-Policy'] = headers['Content-Security-Policy'].replace(/https:\/\/[^ ;]+\/api\/quote/, url + '/api/quote');
  return { url, close: () => new Promise(resolve => server.close(resolve)) };
}

const basenameIsPrivate = file => file.split(sep).at(-1).startsWith('_headers');
