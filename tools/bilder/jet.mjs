// Flugzeugbilder: jet.mjs name '[[tier,"view"],…]' [WxH] [spalten]
import { chromium } from 'playwright-core';
const [name, list, size = '1600x1000'] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 26000);
try {
  const p = await b.newPage({ viewport: { width, height } });
  p.on('pageerror', (e) => console.log(`[SEITENFEHLER] ${e.stack}`));
  p.on('console', (m) => console.log(m.text().slice(0, 240)));
  await p.goto(`${process.env.MF}dev/jets.html`); await p.waitForFunction('window.api');
  await p.evaluate(`(${process.env.CALL ?? '(l) => window.api.sheet(l)'})(${list})`);
  await p.waitForTimeout(150);
  await p.screenshot({ path: `.shots/z/j-${name}.png` });
} finally { clearTimeout(stop); await b.close(); }
