// Startorte: pads.mjs plan|wache|pult|karte|radar|kueste|luft
import { chromium } from 'playwright-core';
const what = process.argv[2] ?? 'plan';
const [width, height] = (process.argv[3] ?? '1440x900').split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('zu lang'); b.close(); }, 26000);
const p = await (await b.newContext({ viewport: { width, height } })).newPage();
p.on('pageerror', (e) => console.log('FEHLER', e.stack));
p.on('console', (m) => { if (m.type() === 'error' || m.text().includes('THREE')) console.log('KONSOLE', m.text().slice(0, 600)); });
await p.goto(process.env.MF); await p.waitForFunction('window.game'); await p.waitForSelector('#loading', { state: 'detached' });
let n = 0;
const settle = () => what === 'kueste' || what === 'luft' ? 0 : p.evaluate(`(() => { let t = performance.now(); for (let i = 0; i < 24; i++) game.draw(t += 40, 0.04); })()`);
const shot = async () => { await settle(); await p.screenshot({ path: `.shots/z/pad-${what}-${++n}.png` }); };
const run = (code) => p.evaluate(code);
await run(`(() => { let s = 4711; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })()`);
await run(`game.build('${process.env.BAU ?? 'nose-6 body-2 body-3 engine-4 | fin-2@5.7 wing-5@2.72'}'); game.watch('${process.env.WACHE ?? 'first'}')`);
await p.waitForTimeout(500);
const pad = (id) => p.click(`.pads [data-pad=${id}]`);
if (what === 'klein') {
  await run(`document.querySelector('.central [data-primary]').click(); game.tick(() => game.central.watch.contacts.filter((c) => c.mark).length > 1, 60); { const c = game.central.watch.contacts.find((e) => e.mark); c.esm = 'fire'; game.central.select(c.id); }`);
  for (const [w, h] of [[1024, 640], [1200, 800], [1280, 720], [1366, 768]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150); await run(`game.central.go('scope', true)`); await shot(); }
} else if (what === 'breite') {
  await run(`document.querySelector('.central [data-primary]').click(); game.tick(() => game.central.watch.contacts.filter((c) => c.mark).length > 1, 60); { const c = game.central.watch.contacts.find((e) => e.mark); c.esm = 'fire'; game.central.select(c.id); }`);
  for (const id of ['ship', 'hangar']) { await pad(id); for (const w of [1090, 1180, 1280, 1366, 1440, 1512, 1530, 1600, 1728, 1920]) {
    await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(60);
    console.log(id, w, await run(`(() => { const s = document.querySelector('.strip'), t = s.querySelector('.track'), d = t.querySelector('dl'), f = s.querySelector('.fire'); return [s.offsetHeight, 'Karte', t.clientWidth, 'braucht', d.scrollWidth, 'rechts', Math.round(f.getBoundingClientRect().right), 'Taste', f.scrollWidth - f.clientWidth, f.textContent].join(' '); })()`));
  } }
} else if (what === 'plan') {
  await shot(); await pad('hangar'); await p.waitForTimeout(200); await shot(); await pad('coast'); await p.waitForTimeout(200); await shot();
} else if (what === 'karte') {
  for (const id of ['ship', 'hangar', 'coast']) { if (id !== 'ship') await pad(id); await run(`game.central.go('chart', true)`); await p.waitForTimeout(500); await shot(); }
  await run(`game.central.go('order', true)`); await p.waitForTimeout(500); await shot();
} else {
  await run(`document.querySelector('.central [data-primary]').click(); game.tick(() => game.central.watch.contacts.filter((c) => c.mark).length > 1, 60)`);
  const pick = () => run(`{ const w = game.central.watch; const c = w.contacts.find((e) => e.mark && !e.fate); game.central.select(c.id); }`);
  await pick();
  if (what === 'wache') {
    await p.waitForTimeout(400); await shot(); await pad('hangar'); await p.waitForTimeout(200); await shot();
    await p.keyboard.press('f'); await p.waitForTimeout(1500); await shot(); await pad('coast'); await p.waitForTimeout(200); await shot();
  } else if (what === 'pult' || what === 'radar') {
    const at = what === 'pult' ? 'weapons' : 'scope';
    await run(`game.central.go('${at}', true)`); await p.waitForTimeout(600); await shot();
    await pad('coast'); await p.waitForTimeout(500); await shot();
    await pad('hangar'); await p.waitForTimeout(500); await shot();
    await p.keyboard.press('f'); await p.waitForTimeout(1800); await shot();
    await run(`game.tick(() => game.central.watch.hangar.jet?.state === 'ready', 30)`); await p.waitForTimeout(400); await shot();
  } else {
    await run(`game.renderer.setAnimationLoop(null); game.battle.peace = true`);
    await run(`{ const w = game.central.watch; const c = w.contacts.find((e) => e.mark && !e.fate); Object.assign(c, { x: ${what === 'kueste' ? 'w.coast.at.x + 500' : '1800'}, z: ${what === 'kueste' ? 'w.coast.at.z - 2300' : '-2000'} }); }`);
    await pad(what === 'kueste' ? 'coast' : 'hangar');
    if (what === 'luft') console.log(await run(`(() => { const w = game.central.watch; const c = w.contacts.find((e) => e.mark && !e.fate); Object.assign(w.hangar, { left: 2, jet: { x: 900, z: -900, id: c.id, state: 'ready', until: 999, armed: true, auto: false } }); return JSON.stringify(w.hangar); })()`));
    console.log('ms', await run(`(() => { const t = performance.now(); game.shootAt(game.central.watch.contacts.find((e) => e.mark && !e.fate)); return Math.round(performance.now() - t); })()`));
    await p.waitForFunction(() => game.battle.phase === 'fly', null, { timeout: 12000 }); await p.waitForTimeout(300);
    for (const t of ['a', 'b', 0.25, 0.7, 2]) {
      await run(t === 'a' ? 'game.run(() => false, 0.1)' : t === 'b' ? 'game.run(() => game.battle.carry < 0.1, 8)' : `game.run(() => game.battle.carry === 0 && game.battle.state().flight.time > ${t}, 8)`);
      await shot();
    }
    if (what === 'kueste') {
      for (const [ang, far, up, aim] of [[140, 30, 9, 6], [250, 60, 30, 4], [20, 90, 26, 6], [170, 260, 90, 4]]) {
        await run(`{ const c = game.battle.camera; c.clearViewOffset(); const a = ${ang} * Math.PI / 180; c.position.set(Math.sin(a) * ${far}, ${up}, Math.cos(a) * ${far}); c.lookAt(0, ${aim}, 0); c.updateMatrixWorld(); game.renderer.render(game.battle.scene, c); }`);
        await shot();
      }
    }
  }
}
clearTimeout(stop); await b.close();
