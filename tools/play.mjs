/**
 * Ein Einsatz mit dem Autopiloten: node tools/play.mjs schiff 1280x800 präfix [--best] [--hp 100] [--touch]
 * Ab 4,5 s liegt die Ergebniskarte darüber. --hp setzt die Reststärke, damit schon die erste Rakete versenkt.
 */
import { chromium } from 'playwright-core';
const [id, size, prefix, ...flags] = process.argv.slice(2);
const has = (f) => flags.includes(f);
const hp = has('--hp') ? Number(flags[flags.indexOf('--hp') + 1]) : 0;
const [width, height] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 60000);
try {
  const p = await b.newPage({ viewport: { width, height }, hasTouch: has('--touch'), isMobile: has('--touch') });
  p.on('console', (m) => m.type() !== 'debug' && console.log(`[${m.type()}] ${m.text()}`));
  p.on('pageerror', (e) => console.log(`[SEITENFEHLER] ${e.stack}`));
  p.on('crash', () => console.log('[ABSTURZ]'));
  await p.goto((process.env.MF ?? 'http://localhost:5183/'));
  await p.waitForFunction('window.game', null, { timeout: 30000 });
  await p.evaluate(`document.querySelector('#loading')?.remove(); game.pilot.on = game.battle.peace = true; game.go('${id}', ${has('--best')}); ${hp ? `game.battle.mission.hp = ${hp}` : ''}`);
  const snap = (name) => p.screenshot({ path: `${prefix}-${name}.png` });
  const run = (until, max) => p.evaluate(`game.run(() => ${until}, ${max ?? 60})`);
  await run('game.battle.phase === "fly" && game.battle.readout.distance < 450');
  await snap('0-anflug');
  await run('game.battle.readout.distance < 110');
  await snap('1-nase');
  await run('game.battle.phase === "impact"');
  let at = 0;
  for (const s of [0.05, 0.25, 0.7, 1.4, 2.6, 4.5, 7, 10, 13]) {
    if (s === 4.5) await p.evaluate('game.finish()');
    await run('false', s - at);
    at = s;
    await snap('t' + String(s * 100).padStart(4, '0'));
  }
  console.log(id, await p.evaluate('JSON.stringify({hp: game.battle.mission.hp, coins: game.save.coins, info: game.renderer.info.render, mem: game.renderer.info.memory})'));
} finally { clearTimeout(stop); await b.close(); }
