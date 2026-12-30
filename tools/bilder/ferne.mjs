// Küsten in der Ferne: ferne.mjs home|reef|ash
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 27000);
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
p.on('pageerror', (e) => console.log('FEHLER', e.stack));
await p.goto(process.env.MF + '?base&test'); await p.waitForFunction('window.game'); await p.waitForSelector('#loading', { state: 'detached' });
await p.evaluate(`game.pilot.on = true; game.battle.peace = true; game.go('${{ home: 'trawler', reef: 'carrier', ash: 'battleship' }[process.argv[2]]}', true)`); await p.waitForFunction('game.battle.mission'); await p.evaluate('game.renderer.setAnimationLoop(null)');
for (const r of process.argv.slice(2)) {
  await p.evaluate(`game.battle.stage.light('day', '${r}')`); await p.evaluate('game.run(() => false, 0.3)');
  const [c, l] = { home: [[600, 90, -2600], [500, 60, -5000]], reef: [[-300, 60, -1500], [700, 30, -2900]], ash: [[-420, 160, -1500], [-420, 330, -4700]] }[r];
  await p.evaluate(`{ const g = game.battle.mission.pos ?? { x: 0, z: 0 }; game.look([${c}], [${l}], 42); }`); await p.waitForTimeout(400); await p.screenshot({ path: `.shots/z/fe-${r}.png` });
  await p.evaluate(`game.look([0, 40, 300], [${l[0] * 0.3}, 60, -3000], 45)`); await p.waitForTimeout(300); await p.screenshot({ path: `.shots/z/fe-${r}-2.png` });
}
clearTimeout(stop); await b.close();
