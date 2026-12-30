/** Abwurf in Bildern: node tools/drop.mjs teile breitexhöhe präfix [schiff]   z. B. 1111 844x390 .shots/drop/a */
import { chromium } from 'playwright-core';
const [code, size, prefix, ship = 'patrol'] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 27000);
try {
  const p = await b.newPage({ viewport: { width, height } });
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`[${m.type()}] ${m.text()}`));
  p.on('pageerror', (e) => console.log(`[SEITENFEHLER] ${e.stack}`));
  await p.goto((process.env.MF ?? 'http://localhost:5183/'));
  await p.waitForFunction('window.game', null, { timeout: 25000 });
  await p.evaluate(`(() => {
    document.querySelector('#loading')?.remove();
    game.build('${code}');
    game.pilot.on = game.battle.peace = true;
    game.go('${ship}');
  })()`);
  const shots = [];
  // Zeit seit dem Start des Einsatzes; Abwurf nach 2,8 s
  let at = 0;
  for (const s of [0.05, 0.9, 1.7, 2.6, 3.4, 3.8, 4.2, 4.8]) {
    const info = await p.evaluate(`(game.run(() => false, ${s - at}), (() => {
      const j = game.battle.scene.children.find((o) => /^jet-/.test(o.name));
      const d = j && j.visible ? j.position.distanceTo(game.battle.camera.position) : -1;
      return [game.battle.carry.toFixed(2), d.toFixed(1), game.renderer.info.render.calls, game.renderer.info.render.triangles];
    })())`);
    at = s;
    await p.screenshot({ path: `${prefix}-${String(Math.round(s * 100)).padStart(3, '0')}.png` });
    shots.push(info.join('/'));
  }
  console.log(code, size, shots.join('  '));
} finally { clearTimeout(stop); await b.close(); }
