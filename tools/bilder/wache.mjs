// erste Wache im CIC: wache.mjs career|test
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 27000);
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
p.on('pageerror', (e) => console.log('FEHLER', e.message));
await p.goto(process.env.MF + '?base&' + (process.argv[2] ?? 'test')); await p.waitForSelector('#loading', { state: 'detached' }); await p.waitForTimeout(800);
await p.click('[data-place=harbor] strong'); await p.click('[data-door=cic]'); await p.waitForTimeout(2500);
await p.screenshot({ path: '.shots/z/wa-0.png' });
await p.locator('button:text-is("Take the watch"):visible').click(); await p.waitForTimeout(5000); await p.screenshot({ path: '.shots/z/wa-1.png' });
await p.keyboard.press('KeyR'); await p.waitForTimeout(3500); await p.screenshot({ path: '.shots/z/wa-2.png' });
await p.keyboard.press('KeyW'); await p.waitForTimeout(2500); await p.screenshot({ path: '.shots/z/wa-3.png' });
clearTimeout(stop); await b.close();
