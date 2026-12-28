/** Vier Bilder für die Tabelle im README zusammensetzen: node tools/stand.mjs 2.0 a.png b.png c.png d.png → docs/screenshots/stand-2.0.jpg */
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const [stand, ...files] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await b.newPage({ viewport: { width: 1280, height: 724 } });
await p.setContent(`<body style="margin:0;background:#0c1013;display:grid;grid-template-columns:1fr 1fr;gap:4px">${files.map((f) => `<img style="width:100%;display:block" src="data:image/png;base64,${readFileSync(f).toString('base64')}">`).join('')}</body>`);
await p.waitForTimeout(200);
await p.screenshot({ path: `docs/screenshots/stand-${stand}.jpg`, type: 'jpeg', quality: 88 });
await b.close();
