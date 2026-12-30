// Aufklärung und Leuchttisch: leuchttisch.mjs station|bunker [ms zwischen den Fotos]
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 27000);
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
p.on('pageerror', (e) => console.log('FEHLER', e.stack));
await p.goto(process.env.MF + '?base&test'); await p.waitForFunction('window.game'); await p.waitForSelector('#loading', { state: 'detached' });
await p.evaluate(`game.go('${process.argv[2]}', true)`); await p.waitForFunction('game.battle.mission'); await p.waitForTimeout(600);
if (process.argv[3]) for (let i = 0; i < 5; i++) { await p.waitForTimeout(+process.argv[3]); await p.keyboard.press('Space'); }
await p.waitForTimeout(500); if (!process.argv[3]) await p.locator('.dronebar button.quiet').click();
await p.waitForTimeout(1500); await p.screenshot({ path: `.shots/z/licht-${process.argv[2]}${process.argv[3] ? '-f' : ''}.png` });
clearTimeout(stop); await b.close();
