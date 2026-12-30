// kurzer Blick auf localhost:5183 im eigenen, leeren Browser: lädt, startet eine Wache, keine Fehler
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('zu lang'); b.close(); }, 25000);
const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await p.goto('http://localhost:5183/'); await p.waitForFunction('window.game'); await p.waitForSelector('#loading', { state: 'detached' });
await p.evaluate("game.build('nose-6 body-2 body-3 engine-4 | fin-2@5.7 wing-5@2.72'); game.battle.peace = true; game.watch('word'); document.querySelector('.central [data-primary]').click(); game.tick(() => game.central.watch.contacts.length > 0, 60); Object.assign(game.central.watch.contacts[0], { x: 500, z: -2300 }); game.shootAt(game.central.watch.contacts[0])");
await p.waitForTimeout(200);
await p.evaluate("1");
console.log(await p.evaluate("game.run(() => game.battle.carry === 0 && game.battle.state().flight.time > 0.3, 8); JSON.stringify({ schiff: !!game.battle.scene.getObjectByName('own-ship')?.visible, flug: game.battle.state().flight.time })"), 'Fehler:', errors.length, errors.slice(0, 3));
clearTimeout(stop); await b.close();
