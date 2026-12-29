/** Verbindungen zwischen den Teilen des Spiels: TEIL=weltraum,gemischt,knapp,wellenpause,zentrale node --import ./tools/ohne-server.mjs tools/check-rest.mjs */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const parts = (process.env.TEIL ?? 'weltraum').split(',');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); process.exitCode = 1; void b.close(); }, 27000);
const errors = [];
const open = async () => {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await c.newPage();
  p.setDefaultTimeout(7000);
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(process.env.MF ?? 'http://localhost:5183/');
  await p.waitForFunction('window.game');
  await p.waitForSelector('#loading', { state: 'detached' });
  return p;
};
const seeded = (p, seed) => p.evaluate((s) => { Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }, seed);
/** aufhören, bis die Ergebniskarte steht; merkt sich das Konto davor */
const quit = async (p) => {
  await p.evaluate("window.had = game.save.coins; game.hud.root.querySelector('.tools button:last-child').click()");
  await p.waitForSelector('.sheet.card', { timeout: 7000 });
};
/** genau so viel, wie auf der Karte steht, ist aufs Konto gegangen (Beförderung kommt extra) */
const account = async (p) => {
  const text = await p.locator('.sheet.card').innerText();
  const sum = Number(/\n\$([\d,]+)K/.exec(text)[1].replace(',', ''));
  const more = await p.evaluate("[...document.querySelectorAll('.sheet.card .news em, .sheet.card .honor em, .sheet.card .promo em')].reduce((n, e) => n + (Number(e.textContent.replace(/[^0-9]/g, '')) || 0), 0)");
  const plus = await p.evaluate('game.save.coins - had');
  assert.equal(plus, sum + more, text);
  return sum;
};
const tests = {
  /** Befehl «Satellit hinauf»: vom Brett an die Raketenbank, Start, Befehl erfüllt und bezahlt */
  async weltraum() {
    const p = await open();
    await p.evaluate("game.save.tech = game.everything(); game.save.orders = ['space:sat-2', '', '']; game.save.coins = 5000; game.renderer.setAnimationLoop(null); game.ready.show()");
    await p.locator('.go-to[title="Go to the rocket bench"]').click();
    assert.ok(!(await p.evaluate('game.ready.open')));
    assert.equal(await p.locator('.goal:visible').count(), 1);
    await p.evaluate("game.rocket('sat-2 comp-1 tank-1[s-2] bell-4 ring-1 tank-1[s2] bell-1 | strap-1@2.7', 'Test'); game.startLaunch()");
    await p.keyboard.press('Space');
    const until = (test) => p.evaluate((test) => { const f = new Function('r', `return ${test}`); let t = 0; while (t < 900 && !f(game.launcher.readout)) { game.launcher.update(1 / 30); t += 1 / 30; } return t; }, test);
    await until("r.phase === 'orbit'");
    const before = await p.evaluate('game.save.coins');
    await p.keyboard.press('Space');
    await until("r.phase === 'over'");
    const s = await p.evaluate('({ coins: game.save.coins, orders: game.save.orders, done: game.save.ordersDone })');
    assert.equal(s.orders[0], '');
    assert.equal(s.done, 1);
    assert.ok(s.coins > before);
    assert.match(await p.locator('.ascent .sheet').innerText(), /Order/);
    return `+${s.coins - before} Coins`;
  },
  /** erst die Radarjägerin, dann die Panzerbrechende: zweite Rakete aus dem Regal, Radar tot, Konto stimmt auf den Dollar */
  async gemischt() {
    const p = await open();
    await seeded(p, 5);
    await p.evaluate(`game.build('nose-9 charge-1 body-4 body-3 engine-3 | fin-2@4.6'); const moth = game.save.design;
      game.build('nose-6 body-1 body-4 body-4 engine-4 | fin-2@4.6'); const pierce = game.save.design; game.save.tech = game.everything();
      game.save.design = moth; game.save.craft = 'Moth'; game.save.crafts = [{ name: 'Moth', design: moth }, { name: 'Chisel', design: pierce }]; game.battle.peace = false; game.pilot.on = false; game.go('frigate')`);
    await p.waitForFunction("game.battle.phase === 'fly'");
    await p.evaluate("game.run(() => game.battle.phase !== 'fly', 90)");
    const look = () => p.evaluate('({ dark: game.battle.mission.damage.dark, hp: game.battle.mission.hp, max: game.battle.mission.ship.hp, shots: game.battle.mission.shots.length })');
    const first = await look();
    assert.equal(first.dark, true, JSON.stringify(first));
    await p.waitForSelector('.sheet.racked');
    await p.getByRole('button', { name: /Chisel/ }).click();
    await p.evaluate('game.battle.peace = true; game.pilot.on = true');
    await p.locator('.sheet [data-primary]').click();
    await p.waitForFunction("game.battle.phase === 'fly'");
    await p.evaluate("game.run(() => game.battle.phase !== 'fly', 90)");
    const second = await look();
    assert.ok(second.dark && second.shots === 2 && second.hp > 0 && second.hp < first.hp, JSON.stringify([first, second]));
    await quit(p);
    const paid = await account(p);
    return `${first.max} → ${first.hp} → ${second.hp}, Karte und Konto ${paid}K`;
  },
  /** Beinahetreffer: gibt auch dann Coins, wenn man danach aufhört */
  async knapp() {
    const p = await open();
    await seeded(p, 5);
    await p.evaluate("game.build('nose-7 body-1 body-4 body-4 engine-4 | fin-2@4.6'); game.save.tech = game.everything(); game.battle.peace = true; Object.assign(game.pilot, { on: true, missX: 0, missY: 24 }); game.go('frigate')");
    await p.waitForFunction("game.battle.phase === 'fly'");
    await p.evaluate("game.run(() => game.battle.phase !== 'fly', 90)");
    const shot = await p.evaluate('game.battle.mission.shots[0]');
    assert.ok(shot.outcome === 'miss' && shot.near < 60, JSON.stringify(shot));
    await quit(p);
    assert.match(await p.locator('.sheet.card').innerText(), /Near miss/);
    return `${shot.near.toFixed(0)} m daneben, ${await account(p)}K`;
  },
  /** Endlosfahrt: Wechselt man zwischen zwei Wellen das Fenster, wartet die nächste mit «Resume» */
  async wellenpause() {
    const p = await open();
    await p.evaluate("game.build('nose-7 body-1 body-4 body-4 engine-4 | fin-2@4.6'); game.save.tech = game.everything(); game.save.sunk = { dinghy: 9, speedboat: 9, trawler: 9, patrol: 9, corvette: 9 }; game.battle.peace = true; game.pilot.on = true; game.startPatrol()");
    await p.waitForFunction("game.battle.phase === 'fly'");
    await p.evaluate("game.battle.mission.hp = 1; game.run(() => game.battle.phase !== 'fly', 90)");
    const hide = (on) => p.evaluate((on) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => on }); document.dispatchEvent(new Event('visibilitychange')); }, on);
    await hide(true);
    await p.waitForFunction("game.battle.phase === 'fly'", null, { timeout: 6000 });
    await hide(false);
    const at = () => p.evaluate('game.battle.readout.distance');
    const d = await at();
    assert.ok(await p.getByRole('button', { name: 'Resume' }).isVisible(), 'kein Knopf «Resume»');
    await p.evaluate('game.draw(5000, 0.1); game.draw(5100, 0.1)');
    assert.equal(await at(), d);
    await p.getByRole('button', { name: 'Resume' }).click();
    await p.evaluate("window.at0 = performance.now(); game.run(() => performance.now() - at0 > 400 || game.battle.phase !== 'fly', 8)");
    assert.notEqual(await at(), d, 'fliegt nach «Resume» nicht weiter');
    return 'wartet und fliegt weiter';
  },
  /** Zentrale viermal auf und zu: Grafikspeicher bleibt gleich */
  async zentrale() {
    const p = await open();
    await p.evaluate("game.save.tech = game.everything()");
    const seen = [];
    for (let i = 0; i < 4; i++) {
      seen.push(await p.evaluate("(() => { game.toCentral(); for (let k = 0; k < 4; k++) game.draw(k * 16, 0.016); const m = game.renderer.info.memory; const at = `${m.geometries} ${m.textures}`; game.toWorkshop(); game.draw(99, 0.016); return `${at} → ${game.renderer.info.memory.geometries} ${game.renderer.info.memory.textures}`; })()"));
    }
    assert.equal(new Set(seen.slice(1)).size, 1, seen.join(' | '));
    return seen.at(-1);
  }
};
for (const part of parts) {
  try {
    console.log(`✔ ${part}: ${await tests[part]()}`);
  } catch (e) {
    console.log(`✖ ${part}: ${e.stack}`);
    process.exitCode = 1;
  }
}
if (errors.length) {
  console.log('SEITENFEHLER', errors.slice(0, 5));
  process.exitCode = 1;
}
clearTimeout(stop);
await b.close();
