// crop.mjs ein.png aus.png x y w h zoom
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const [a, out, x, y, w, h, z = '3'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await b.newPage({ viewport: { width: Math.round(w * z), height: Math.round(h * z) } });
await p.setContent(`<body style="margin:0;overflow:hidden"><img style="image-rendering:pixelated;position:absolute;left:${-x * z}px;top:${-y * z}px;transform-origin:0 0;transform:scale(${z})" src="data:image/png;base64,${readFileSync(a).toString('base64')}">`);
await p.waitForTimeout(200); await p.screenshot({ path: out }); await b.close();
