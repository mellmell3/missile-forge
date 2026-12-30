// Rundgang mit allem offen: rund.mjs <tür…>  (basis, bench, line, pad, jet, cic, yard, orders, chart, lab, protos, rockets)
import { chromium } from 'playwright-core';
const want = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 26000);
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
p.setDefaultTimeout(8000);
p.on('pageerror', (e) => console.log('FEHLER', e.stack));
await p.goto(process.env.MF + '?base&test'); await p.waitForFunction('window.game'); await p.waitForSelector('#loading', { state: 'detached' });
for (const w of want) {
  if (w !== 'basis') await p.evaluate((d) => { game.toBase(); game.enterDoor(d); }, w).catch((e) => console.log(w, e.message.slice(0, 200)));
  await p.waitForTimeout(1600);
  await p.screenshot({ path: `.shots/z/ru-${w}.png` });
}
clearTimeout(stop); await b.close();
