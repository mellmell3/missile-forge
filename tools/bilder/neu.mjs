// erster Start als neuer Spieler: Bilder der ersten Schritte
import { chromium } from 'playwright-core';
const teil = process.argv[2] ?? 'a';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 27000);
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
p.on('pageerror', (e) => console.log('FEHLER', e.message));
const shot = (n) => p.screenshot({ path: `.shots/z/neu-${teil}${n}.png` });
await p.goto(process.env.MF + '?base&career'); await p.waitForSelector('#loading', { state: 'detached' }); await p.waitForTimeout(1200);
if (teil === 'a') {
  await shot(0);
  await p.click('[data-place=hangar] strong'); await p.waitForTimeout(900); await shot(1);
  await p.click('[data-door=bench]'); await p.waitForTimeout(1500); await shot(2);
  await p.click('.workshop:not([hidden]) .onward'); await p.waitForTimeout(1200); await shot(3);
} else if (teil === 'b') {
  await p.click('[data-place=hangar] strong'); await p.click('[data-door=bench]'); await p.waitForTimeout(700);
  await p.click('.workshop:not([hidden]) .onward'); await p.waitForTimeout(600); await p.click('.workshop:not([hidden]) .go');
  await p.waitForTimeout(3500); await shot(0); await p.waitForTimeout(6000); await shot(1); await p.waitForTimeout(7000); await shot(2);
} else {
  for (const [i, place] of ['harbor', 'hq', 'lab', 'pad'].entries()) {
    const el = p.locator(`[data-place=${place}] strong`); if (!(await el.count())) { console.log('kein', place); continue; }
    await el.click({ force: true }).catch((e) => console.log(place, e.message.slice(0, 80))); await p.waitForTimeout(900); await shot(i);
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  }
  console.log(await p.evaluate(() => [...document.querySelectorAll('[data-place]')].map((e) => e.dataset.place + (e.disabled ? ' (zu)' : '')).join(', ')));
}
clearTimeout(stop); await b.close();
