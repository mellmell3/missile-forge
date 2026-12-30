// Bildschärfe, Dreiecke und Bildzeit ohne Bremse: schaerfe.mjs <ziel>
import { chromium } from 'playwright-core';
const id = process.argv[2];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 27000);
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage();
await p.goto(process.env.MF + '?base&test'); await p.waitForFunction('window.game'); await p.waitForSelector('#loading', { state: 'detached' });
await p.evaluate(() => { const i = game.renderer.info; i.autoReset = false; window.zahl = []; const f = () => { zahl.push([i.render.triangles, i.render.calls, performance.now()]); i.reset(); requestAnimationFrame(f); }; f(); });
await p.evaluate(`game.pilot.on = true; game.battle.peace = true; game.go('${id}', true)`); await p.waitForFunction('game.battle.mission');
await p.waitForTimeout(2500); await p.evaluate("game.battle.phase === 'recon' && game.battle.drone.finish()"); await p.waitForTimeout(1000);
await p.waitForTimeout(9000);
console.log(id, await p.evaluate(() => { const z = zahl.slice(-200); const ms = z.slice(1).map((x, i) => x[2] - z[i][2]).sort((a, b) => a - b); const t = z.map((x) => x[0]).sort((a, b) => a - b); return ['Schärfe', game.renderer.getPixelRatio(), 'Dreiecke Mitte/max', t[100], t[199], 'Aufrufe', z[100][1], 'ms Mitte/langsam', ms[100].toFixed(1), ms[180].toFixed(1), 'Phase', game.battle.phase].join(' '); }));
clearTimeout(stop); await b.close();
