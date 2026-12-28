/** Prüft den fertigen Build (dist/) in einem Unterordner, wie er später auf einem Server liegt: npm run build && node tools/check-build.mjs */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname.replace(/^\/spiel\//, '') || 'index.html';
  try {
    if (path.includes('..')) throw new Error();
    const data = await readFile(new URL(`../dist/${path}`, import.meta.url));
    res.writeHead(200, { 'content-type': TYPES[path.split('.').pop()] ?? 'application/octet-stream' }).end(data);
  } catch { res.writeHead(404).end(); }
});
server.listen(0, '127.0.0.1', () => {
  spawn(process.execPath, ['tools/check.mjs', `http://127.0.0.1:${server.address().port}/spiel/`], { stdio: 'inherit' }).on('exit', (code) => { server.close(); process.exit(code); });
});
