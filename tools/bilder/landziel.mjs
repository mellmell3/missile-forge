// Landziele im Tageslicht: landziel.mjs station|bunker|base
import { chromium } from 'playwright-core';
const [id, light = 'day', region = 'reef'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 27000);
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
p.on('pageerror', (e) => console.log('FEHLER', e.stack));
await p.goto(process.env.MF + '?base&test'); await p.waitForFunction('window.game'); await p.waitForSelector('#loading', { state: 'detached' });
await p.evaluate(`game.pilot.on = true; game.battle.peace = true; game.go('${id}', true)`); await p.waitForFunction('game.battle.mission'); await p.evaluate('game.renderer.setAnimationLoop(null)');
await p.waitForTimeout(800);
await p.evaluate(`game.battle.stage.light('${light}', '${region}')`);
await p.evaluate('game.run(() => false, 1.2)'); await p.waitForTimeout(500); await p.screenshot({ path: `.shots/z/lz-${id}-0.png` });
const L = { station: 62, bunker: 60, base: 250 }[id];
const G = { station: 14, bunker: 20, base: 3.4 }[id];
let n = 1;
await p.evaluate("document.querySelectorAll('.photo, .recon').forEach((e) => (e.style.display = 'none'))");
for (const [c, l, f] of [...(id === 'base' ? [] : [[[40, 60, 130], [0, 0, 0], 40]]), [[L * 0.5, L * 0.25, L * 0.9], [0, L * 0.04, 0], 40], [[-L * 0.55, L * 0.12, L * 0.42], [0, L * 0.06, 0], 44], [[L * 0.1, L * 0.7, L * 0.5], [0, 0, 0], 48]]) {
  await p.evaluate(`game.look([${[c[0], c[1] + G, c[2]]}], [${[l[0], l[1] + G, l[2]]}], ${f})`); await p.waitForTimeout(400); await p.screenshot({ path: `.shots/z/lz-${id}-${n++}.png` });
}
clearTimeout(stop); await b.close();
