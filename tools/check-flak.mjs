/** Sonderfälle von Flak und Ton: TEIL=abschuss,pause,sinken,speicher tools/ohne tools/check-flak.mjs */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { frist, ruhe } from './warten.mjs';
const errors = [];
const open = async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1000, height: 625 } });
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto((process.env.MF ?? 'http://localhost:5183/'));
  await p.waitForFunction('window.game', null, { timeout: frist(25000) });
  await p.waitForSelector('#loading', { state: 'detached', timeout: frist(25000) });
  return { p, close: () => b.close() };
};
const run = (p, until, max = 40) => p.evaluate(`game.run(() => ${until}, ${max})`);
const banner = (p) => p.textContent('.banner');
/** Geschütze, die immer treffen (oder nie) */
const guns = (p, damage, radius) => p.evaluate(`for (const g of Object.values(game.guns)) Object.assign(g, { damage: ${damage}, radius: ${radius} })`);
const parts = (p) => p.evaluate("game.build('4322'); game.pilot.on = true;");
const under = 'game.battle.carry === 0 && game.battle.readout.distance < 1200';

async function shotDown() {
  const { p, close } = await open();
  await parts(p); await guns(p, 200, 90);
  await p.evaluate("game.go('frigate')");
  for (let shot = 1; shot <= 4; shot++) {
    await run(p, "game.battle.phase === 'impact'");
    assert.equal(await banner(p), 'Shot down');
    assert.equal(await p.evaluate('game.battle.mission.left'), 4 - shot);
    await run(p, 'false', 1.5);
    if (shot < 4) {
      await p.waitForSelector('.sheet .go');
      assert.equal(await p.textContent('.sheet .go'), shot === 3 ? 'Last missile' : 'Next missile');
      await p.click('.sheet .go');
      await run(p, 'false', 0.2);
      assert.equal(await p.evaluate('game.battle.readout.hull'), 1, 'neue Rakete ist heil');
    }
  }
  await p.waitForSelector('.sheet.card');
  assert.match(await p.textContent('.sheet h2'), /escaped/);
  assert.equal(await p.evaluate('game.save.coins'), 0);
  await close();
  return 'viermal abgeschossen, Karte kommt';
}

async function quitAndPause() {
  const { p, close } = await open();
  await parts(p); await guns(p, 12, 30);
  await p.click('.tabs button:nth-child(2)');
  await p.waitForFunction('game.sound.state().ready >= 34', null, { timeout: frist(9000) });
  await p.evaluate("game.go('corvette')");
  await run(p, `${under} && game.battle.readout.hull < 0.9`);
  // Seite weg: Spiel und Ton halten an
  await p.evaluate("game.draw(performance.now(), 0); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); game.draw(performance.now(), 0);");
  await p.waitForFunction("game.sound.state().context === 'suspended'", null, { timeout: frist(3000) });
  await p.evaluate("Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); game.draw(performance.now(), 0);");
  await p.waitForTimeout(150);
  assert.equal(await p.evaluate('game.sound.state().context'), 'suspended', 'bleibt bis «Weiter» still');
  await p.click('.sheet .go');
  await p.waitForFunction("game.sound.state().context === 'running'", null, { timeout: frist(3000) });
  // X mitten im Feuer: nichts getroffen, also gleich zurück in die Werkstatt
  await p.click('[aria-label="End mission"]');
  assert.ok(await p.isVisible('.purse'));
  await p.evaluate("window.t = setInterval(() => game.draw(performance.now(), 0.016), 30)");
  await p.waitForFunction("Object.entries(game.sound.state().loops).every(([n, g]) => (n === 'music' ? g > 0.1 : g < 0.01))", null, { timeout: frist(6000) }).catch(() => {});
  const loops = await p.evaluate('game.sound.state().loops');
  for (const [name, gain] of Object.entries(loops)) assert.ok(name === 'music' ? gain > 0.1 : gain < 0.01, `${name} ${gain}`);
  // Sound off mit M und mit dem Knopf wieder an
  await p.keyboard.press('KeyM');
  await p.waitForFunction("game.sound.state().context === 'suspended'", null, { timeout: frist(3000) });
  assert.equal(await p.evaluate("JSON.parse(localStorage.getItem('missile-forge')).sound"), false);
  await p.click('[aria-label="Sound on"]:visible');
  await p.waitForFunction("game.sound.state().context === 'running'", null, { timeout: frist(3000) });
  assert.ok(await p.isVisible('[aria-label="Sound off"]:visible'));
  await close();
  return 'Pause, X und Sound on/aus';
}

async function sinkUnderFire() {
  const { p, close } = await open();
  await p.click('.tabs button:nth-child(2)');
  await p.waitForFunction('game.sound.state().ready >= 34', null, { timeout: frist(9000) });
  await parts(p); await guns(p, 0, 1);
  // Geschütze feuern bis zuletzt, damit beim Treffer noch Granaten unterwegs sind
  await p.evaluate("Object.assign(game.flakStop, { time: 0.2, gap: 40 })");
  await p.evaluate("game.go('frigate'); game.battle.mission.hp = 100;");
  await run(p, "game.battle.phase === 'impact'");
  assert.equal(await banner(p), 'Target sunk');
  await p.evaluate('window.shots = 0; const n = game.battle.onNoise; game.battle.onNoise = (k, ...r) => { if (/gun/i.test(k)) shots++; n(k, ...r); };');
  await run(p, 'false', 14);
  assert.equal(await p.evaluate('shots'), 0, 'sinkendes Schiff schiesst nicht');
  await p.screenshot({ path: '.shots/flak/sinkt.png' });
  // das lange Ächzen darf nicht in der Werkstatt weiterlaufen
  assert.ok(await p.evaluate('game.sound.state().voices') > 0, 'Sinken ist zu hören');
  await p.evaluate('game.toWorkshop()');
  await p.waitForFunction('game.sound.state().voices === 0', null, { timeout: frist(1500) });
  await close();
  return 'Sinken unter Feuer';
}

async function memoryHolds() {
  const { p, close } = await open();
  await parts(p); await guns(p, 0, 1);
  const memory = [];
  for (let i = 0; i < 6; i++) {
    await p.evaluate("game.toWorkshop(); game.go('frigate')");
    await run(p, 'game.battle.readout.distance < 2500');
    memory.push(await p.evaluate('game.renderer.info.memory.geometries'));
  }
  // Zug um Zug wechselt der Wert; ab dem vierten Anflug ist alles einmal geladen
  assert.ok(memory[5] <= memory[3], `Speicher wächst: ${memory}`);
  await close();
  return `Speicher ${memory}`;
}

const stop = setTimeout(() => { console.log('Zeit um'); process.exit(1); }, 28000);
const PARTS = { abschuss: shotDown, pause: quitAndPause, sinken: sinkUnderFire, speicher: memoryHolds };
const done = await Promise.allSettled((process.env.TEIL ?? Object.keys(PARTS).join()).split(',').map((n) => PARTS[n]()));
clearTimeout(stop);
for (const d of done) console.log(d.status === 'fulfilled' ? `ok: ${d.value}` : `FEHLER ${d.reason.stack}`);
console.log(errors.length ? `Seitenfehler:\n${errors.join('\n')}` : 'keine Seitenfehler');
process.exit(errors.length || done.some((d) => d.status === 'rejected') ? 1 : 0);
