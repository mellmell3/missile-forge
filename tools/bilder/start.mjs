// Ladezeit vom Aufruf bis zum ersten Bild
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 25000);
for (const q of ['', '?base', '?base&test']) {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const t = Date.now(); await p.goto(process.env.MF + q); const a = Date.now() - t; await p.waitForSelector('#loading', { state: 'detached' }); console.log(JSON.stringify(q), 'goto', a, 'bereit', Date.now() - t);
  await p.close();
}
clearTimeout(stop); await b.close();
