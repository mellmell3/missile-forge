// ORDNER=dist, braucht .shots/log/staende.json aus Gruppe 9 der Runde. Echter Bau mit einem Spielstand aus der Zeit vor dem Aufstieg (ohne era, missions, volume), dazu ?test und ?career
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const s = JSON.parse(readFileSync('.shots/log/staende.json'))['Flat Top'];
for (const k of ['era', 'missions', 'volume']) delete s[k];
const teil = process.argv[2] ?? 'alt';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 27000);
const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
await c.addInitScript((v) => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', '1'); localStorage.setItem('missile-forge', v); } }, JSON.stringify(s));
const p = await c.newPage(); const bad = [];
p.on('pageerror', (e) => bad.push(e.stack)); p.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
const open = async (q) => { await p.goto(process.env.MF + q); await p.waitForSelector('#loading', { state: 'detached' }); await p.waitForTimeout(500); };
const own = () => p.evaluate(() => localStorage.getItem('missile-forge'));
const bench = async () => { await p.click('[data-place=hangar] strong'); await p.click('[data-door=bench]'); await p.waitForTimeout(700); };
const flight = async (label) => {
  await p.locator(`.workshop:not([hidden]) button:text-is("${label}"):visible`).first().click(); await p.waitForTimeout(2600);
  await p.screenshot({ path: `.shots/z/alt80-${teil}-${label.split(' ')[0]}.png` });
  return p.evaluate(() => [document.querySelector('.hud')?.dataset.flying === '' ? 'fliegt' : 'fliegt nicht', document.querySelector('.workshop')?.hidden ? 'Werkbank zu' : 'Werkbank offen'].join(', '));
};
if (teil === 'alt') {
  await open(''); console.log('Kopf:', (await p.textContent('.baseview')).replace(/\s+/g, ' ').slice(0, 130)); await p.screenshot({ path: '.shots/z/alt80-alt-0.png' });
  await bench(); console.log('Test flight:', await flight('Test flight'));
  const now = JSON.parse(await own() ?? 'null'); console.log('Coins', s.coins, now.coins, '· Punkte', s.science, now.science, '· Technik', s.tech.length, now.tech.length, '· Rakete gleich', JSON.stringify(s.design) === JSON.stringify(now.design), '· Zeit', now.era);
} else {
  await open(''); await bench(); const before = await own();
  await open('?career'); console.log('Kopf:', (await p.textContent('.baseview')).replace(/\s+/g, ' ').slice(0, 130));
  await bench(); console.log('Practice shot:', await flight('Practice shot'));
  await open('?career'); await bench(); await p.dblclick('.workshop:not([hidden]) [data-part=nose-0], .workshop:not([hidden]) [data-part]:nth-of-type(2)'); await p.waitForTimeout(500); await p.click('.workshop:not([hidden]) .onward'); await p.click('.workshop:not([hidden]) .go'); await p.waitForTimeout(5000);
  console.log('Fächer:', await p.evaluate(() => Object.entries(localStorage).map(([k, v]) => k + '=' + v.length).join(' ')));
  await open(''); console.log('eigener Stand unverändert:', (await own()) === before, '·', (await p.textContent('.baseview')).replace(/\s+/g, ' ').slice(0, 60));
}
console.log('Fehler', bad.length, bad.slice(0, 2).join(' '));
clearTimeout(stop); await b.close();
