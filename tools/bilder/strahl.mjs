// Strahl in verschiedenen Höhen: strahl.mjs name sekunden…
import { chromium } from 'playwright-core';
const [name, ...at] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 26000);
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
p.on('pageerror', (e) => console.log('FEHLER', e.stack));
await p.goto(process.env.MF + '?base&test'); await p.waitForFunction('window.game'); await p.waitForSelector('#loading', { state: 'detached' });
await p.evaluate("game.rocket('sat-2 comp-1 tank-1[s-2] bell-4 ring-1 tank-1[s2] bell-1 | strap-1@2.7', 'Magpie'); game.startLaunch()");
await p.waitForTimeout(900); await p.keyboard.press('Space');
let n = 0;
for (const t of at) {
  console.log(t, await p.evaluate((t) => { const l = game.launcher; let i = 0; while ((l.readout?.t ?? 0) < t && i++ < 9000) l.update(1 / 30); return [i, l.readout.phase, Math.round(l.readout.height / 1000) + ' km', l.readout.burning].join(' '); }, +t));
  await p.waitForTimeout(1200); await p.screenshot({ path: `.shots/z/st-${name}${n++}.png` });
}
clearTimeout(stop); await b.close();
