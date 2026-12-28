/** Mehrere Bilder nebeneinander: node tools/sheet.mjs out.png spalten breite a.png b.png … */
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const [out, cols, width, ...files] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await b.newPage({ viewport: { width: cols * width, height: 100 } });
await p.setContent(`<style>body{margin:0;background:#000;display:grid;grid-template-columns:repeat(${cols},${width}px);gap:0}figure{margin:0;position:relative}img{width:100%;display:block}figcaption{position:absolute;left:4px;bottom:3px;font:12px sans-serif;color:#0f0}</style>` +
  files.map((f) => `<figure><img src="data:image/png;base64,${readFileSync(f).toString('base64')}"><figcaption>${f.split('/').pop()}</figcaption></figure>`).join(''));
await p.waitForTimeout(200);
await p.screenshot({ path: out, fullPage: true });
await b.close();
