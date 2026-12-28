/**
 * Bilder vom Flakfeuer: node tools/flak.mjs schiff 1280x800 präfix [--best | --parts 2222] [--dodge 0…1] [--touch] [--seed n]
 * Der Autopilot fliegt; ohne --dodge geradeaus (wird meist abgeschossen).
 */
import { chromium } from 'playwright-core';
const [id, size, prefix, ...flags] = process.argv.slice(2);
const value = (f, d) => (flags.includes(f) ? Number(flags[flags.indexOf(f) + 1]) : d);
const [width, height] = size.split('x').map(Number);
const code = String(value('--parts', ''));
const parts = code ? `game.save.loadout = { nose: 'nose-${code[0]}', body: 'body-${code[1]}', wings: 'wings-${code[2]}', engine: 'engine-${code[3]}' };` : '';
const touch = flags.includes('--touch');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 27000);
try {
  const p = await b.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  p.on('pageerror', (e) => console.log(`[SEITENFEHLER] ${e.stack}`));
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`[${m.type()}] ${m.text()}`));
  await p.goto((process.env.MF ?? 'http://localhost:5183/'));
  await p.waitForFunction('window.game', null, { timeout: 25000 });
  await p.evaluate(`document.querySelector('#loading')?.remove();
    let s = ${value('--seed', 7)}; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    game.pilot.on = true; game.pilot.dodge = ${value('--dodge', 0)};
    ${parts} game.go('${id}', ${flags.includes('--best')});
    window.log = []; const noise = game.battle.onNoise; game.battle.onNoise = (k, ...more) => { log.push(k); noise(k, ...more); };`);
  const run = (until, max = 40) => p.evaluate(`game.run(() => ${until}, ${max})`);
  for (const d of [1500, 1150, 850, 600, 380]) {
    await run(`game.battle.phase === 'impact' || (game.battle.carry === 0 && game.battle.readout.distance < ${d})`);
    if (await p.evaluate("game.battle.phase === 'impact'")) break;
    await p.waitForTimeout(60);
    await p.screenshot({ path: `${prefix}-${d}.png` });
  }
  await run("game.battle.phase === 'impact'");
  for (const [name, s] of [['a', 0.15], ['b', 0.9], ['c', 1.6]]) {
    await run('false', s);
    await p.waitForTimeout(60);
    await p.screenshot({ path: `${prefix}-ende-${name}.png` });
  }
  console.log(id, await p.evaluate(`JSON.stringify({ ende: document.querySelector('.banner').textContent, laute: log.reduce((o, k) => ({ ...o, [k]: (o[k] ?? 0) + 1 }), {}) })`));
} finally { clearTimeout(stop); await b.close(); }
