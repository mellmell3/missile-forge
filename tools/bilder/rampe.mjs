// Start von der Rampe, vier Bilder
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 26000);
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
p.on('pageerror', (e) => console.log('FEHLER', e.stack));
await p.goto(process.env.MF + '?base&test'); await p.waitForFunction('window.game'); await p.waitForSelector('#loading', { state: 'detached' });
await p.evaluate("game.rocket('sat-2 comp-1 tank-1[s-2] bell-4 ring-1 tank-1[s2] bell-1 | strap-1@2.7', 'Magpie'); game.startLaunch()");
await p.waitForTimeout(1500); await p.screenshot({ path: '.shots/z/ra-0.png' });
await p.keyboard.press('Space'); await p.waitForTimeout(1800); await p.screenshot({ path: '.shots/z/ra-1.png' });
await p.waitForTimeout(3500); await p.screenshot({ path: '.shots/z/ra-2.png' });
await p.evaluate("for (let i = 0; i < 1800; i++) game.launcher.update(1 / 30)"); await p.waitForTimeout(600); await p.screenshot({ path: '.shots/z/ra-3.png' });
clearTimeout(stop); await b.close();
