/** Abwurf in Bildern: node tools/drop.mjs stufe teile breitexhöhe präfix [schiff]   z. B. 1 1111 844x390 .shots/drop/a */
import { chromium } from 'playwright-core';
const [tier, code, size, prefix, ship = 'patrol'] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 27000);
try {
  const p = await b.newPage({ viewport: { width, height } });
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`[${m.type()}] ${m.text()}`));
  p.on('pageerror', (e) => console.log(`[SEITENFEHLER] ${e.stack}`));
  await p.goto((process.env.MF ?? 'http://localhost:5183/'));
  await p.waitForFunction('window.game', null, { timeout: 25000 });
  await p.evaluate(`(() => {
    document.querySelector('#loading')?.remove();
    const need = { 1: [], 2: ['nose-2'], 3: ['nose-3'], 4: ['nose-4'] }[${tier}];
    const c = '${code}';
    const parts = { nose: 'nose-' + c[0], body: 'body-' + c[1], wings: 'wings-' + c[2], engine: 'engine-' + c[3] };
    for (const id of [...need, ...Object.values(parts)]) if (!game.save.owned.includes(id)) game.save.owned.push(id);
    Object.assign(game.save.loadout, parts);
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
  console.log(tier, code, size, shots.join('  '));
} finally { clearTimeout(stop); await b.close(); }
