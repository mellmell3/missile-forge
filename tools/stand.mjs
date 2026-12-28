/** Bild für die Tabelle im README: node tools/stand.mjs 1.1 → docs/screenshots/stand-1.1.jpg (Werkstatt, Jet, Flug, Treffer) */
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
const stand = process.argv[2];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 27000);
try {
  await mkdir('docs/screenshots', { recursive: true });
  const p = await b.newPage({ viewport: { width: 1120, height: 630 } });
  p.on('pageerror', (e) => console.log(`[SEITENFEHLER] ${e.stack}`));
  await p.goto('http://localhost:5183/');
  await p.waitForFunction('window.game');
  await p.waitForSelector('#loading', { state: 'detached' });
  const shots = [];
  const snap = async () => shots.push((await p.screenshot({ type: 'png' })).toString('base64'));
  await snap();
  await p.evaluate("game.save.sunk.dinghy = 1; game.pilot.on = true; game.go('trawler'); game.battle.mission.hp = 50; game.run(() => game.battle.carry < 1.95)");
  await snap();
  await p.evaluate("game.run(() => game.battle.carry === 0); game.run(() => false, 2.6)");
  await snap();
  await p.evaluate("game.run(() => game.battle.phase === 'impact'); game.run(() => false, 2.3)");
  await p.waitForTimeout(600);
  await snap();
  await p.setViewportSize({ width: 1280, height: 724 });
  await p.setContent(`<body style="margin:0;background:#0c1013;display:grid;grid-template-columns:1fr 1fr;gap:4px">${shots.map((s) => `<img style="width:100%;display:block" src="data:image/png;base64,${s}">`).join('')}</body>`);
  await p.waitForTimeout(200);
  await p.screenshot({ path: `docs/screenshots/stand-${stand}.jpg`, type: 'jpeg', quality: 88 });
} finally { clearTimeout(stop); await b.close(); }
