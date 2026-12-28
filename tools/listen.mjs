/**
 * Misst den Ton in einem echten Einsatz (in Echtzeit): node tools/listen.mjs schiff parts dodge
 * Gibt jede halbe Sekunde Spitze, laufende Schleifen und gespielte Klänge aus.
 */
import { chromium } from 'playwright-core';
const [id = 'frigate', parts = '4322', dodge = '0.6'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 28000);
try {
  const p = await b.newPage({ viewport: { width: 1000, height: 625 } });
  p.on('pageerror', (e) => console.log(`[SEITENFEHLER] ${e.stack}`));
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`[${m.type()}] ${m.text()}`));
  await p.goto((process.env.MF ?? 'http://localhost:5183/'));
  await p.waitForFunction('window.game', null, { timeout: 20000 });
  console.log('vor dem ersten Tippen:', await p.evaluate('game.sound.state().context'));
  await p.click('.tabs button:nth-child(2)');
  await p.waitForFunction('game.sound.state().ready === 20', null, { timeout: 9000 });
  await p.waitForTimeout(900);
  console.log('Werkstatt:', await p.evaluate('JSON.stringify(game.sound.state())'));
  await p.evaluate(`(() => {
    const [a, c, d, e] = '${parts}'; game.save.loadout = { nose: 'nose-' + a, body: 'body-' + c, wings: 'wings-' + d, engine: 'engine-' + e };
    game.pilot.on = true; game.pilot.dodge = ${dodge}; game.go('${id}');
    window.rows = []; let peak = 0, seen = []; const noise = game.battle.onNoise;
    game.battle.onNoise = (k, ...r) => { seen.push(k); noise(k, ...r); };
    setInterval(() => { peak = Math.max(peak, game.sound.state().peak); }, 20);
    setInterval(() => { const s = game.sound.state(); rows.push([peak.toFixed(2), s.voices, Object.entries(s.loops).filter(([, g]) => g > 0.004).map(([n, g]) => n + ' ' + g).join(' '), [...new Set(seen)].join(',')].join(' | ')); peak = 0; seen = []; }, 500);
  })()`);
  await p.waitForFunction("game.battle.phase === 'impact'", null, { timeout: 24000 }).catch(() => {});
  await p.waitForTimeout(1600);
  console.log((await p.evaluate('rows')).join('\n'));
} finally { clearTimeout(stop); await b.close(); }
