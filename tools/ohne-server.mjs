/**
 * Prüfungen ohne Server und ohne offenen Port: Der Testbrowser bekommt die Dateien direkt aus dem Bau.
 *   node --import ./tools/ohne-server.mjs tools/check.mjs
 * ORDNER = gebauter Ordner (sonst .shots/test)
 */
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
const root = new URL(`../${process.env.ORDNER ?? '.shots/test'}/`, import.meta.url);
const base = (process.env.MF ??= 'http://localhost:5199/');
const wire = (context) => context.route(`${base}**`, async (route) => {
  const path = route.request().url().slice(base.length).split(/[?#]/)[0] || 'index.html';
  try {
    if (path.includes('..')) throw new Error();
    await route.fulfill({ body: await readFile(new URL(path, root)), contentType: TYPES[path.split('.').pop()] ?? 'application/octet-stream' });
  } catch { await route.fulfill({ status: 404, body: '' }); }
});
const launch = chromium.launch.bind(chromium);
chromium.launch = async (options) => {
  const browser = await launch(options);
  const make = browser.newContext.bind(browser);
  browser.newContext = async (o) => { const c = await make(o); await wire(c); return c; };
  browser.newPage = async (o) => { const c = await browser.newContext(o); const p = await c.newPage(); p.once('close', () => void c.close().catch(() => {})); return p; };
  return browser;
};
