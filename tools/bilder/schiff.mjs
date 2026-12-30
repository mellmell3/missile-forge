// Schiffsbilder: tools/ohne tools/bilder/schiff.mjs name '<Feldliste als JS>' [WxH] [spalten] [real]
import { chromium } from 'playwright-core';
const [name, shots, size = '1500x900', cols = '2', real = ''] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 26000);
try {
  const p = await b.newPage({ viewport: { width, height } });
  p.on('pageerror', (e) => console.log(`[SEITENFEHLER] ${e.stack}`));
  p.on('console', (m) => console.log(m.text().slice(0, 240)));
  await p.goto(`${process.env.MF}dev/ships.html`); await p.waitForFunction('window.ships');
  if (real) await p.evaluate('ships.real()');
  await p.evaluate(`ships.show(${shots}, ${cols})`);
  await p.waitForTimeout(120);
  await p.screenshot({ path: `.shots/z/s-${name}.png` });
} finally { clearTimeout(stop); await b.close(); }
