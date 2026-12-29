/** Pannen im Spiel: jede Ursache einmal geflogen, Blindgänger, verlorener Einsatz, Zentrale: TEIL=pannen,blind,einsatz,zentrale node tools/check-fails.mjs */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const only = process.env.TEIL?.split(',');
const errors = [];
const open = async (width = 1280, height = 720) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width, height } });
  p.setDefaultTimeout(9000);
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(process.env.MF ?? 'http://localhost:5183/');
  await p.waitForFunction('window.game', null, { timeout: 25000 });
  await p.waitForSelector('#loading', { state: 'detached', timeout: 25000 });
  // von Hand weiterdrehen, ohne zu zeichnen
  await p.evaluate(() => {
    window.fly = (max = 40) => {
      const { battle } = game;
      let [t, down] = [0, 0];
      while (t < max && battle.phase !== 'impact') { battle.update(1 / 60); t += 1 / 60; const flight = battle.state()?.flight; if (flight?.loose) down = Math.max(down, flight.loose.since); }
      return { t, phase: battle.phase, loose: down, last: battle.mission.shots.at(-1) };
    };
  });
  return { p, close: () => b.close() };
};
const BAD = {
  burn: ['nose-3 body-2 engine-2 body-2 engine-2 | fin-2@2.1 wing-2@4', 'Blew up'],
  none: ['nose-1 body-1 body-1 | fin-1@2.2', 'No motor'],
  dry: ['nose-1 body-1 split-1 engine-1 | fin-1@1', 'No ignition'],
  tumble: ['nose-1 body-2 body-2 engine-2', 'Flipped over'],
  spin: ['nose-1 body-1 body-1 body-1 engine-1 | boost-2[n1]@1.8 fin-1@3', 'Spun out'],
  scorch: ['nose-1 body-2 body-2 engine-1 | boost-1@1.4 fin-1[t45]@3.3', 'Lost its fins']
};
const PARTS = {
  async pannen() {
    const { p, close } = await open();
    const times = [];
    await p.evaluate('game.renderer.setAnimationLoop(null)');
    for (const [cause, [text, title]] of Object.entries(BAD)) {
      const r = await p.evaluate(([t]) => {
        game.build(t);
        game.startTest(game.save.design, game.ship('patrol'));
        for (let i = 0; i < 90; i++) game.battle.update(1 / 60);
        game.battle.dropNow();
        return fly();
      }, [text]);
      assert.equal(r.phase, 'impact', cause);
      assert.equal(r.last.outcome, 'fail', `${cause}: ${r.last.outcome}`);
      assert.equal(r.last.fail.title, title);
      if (['tumble', 'spin', 'scorch'].includes(cause)) assert.ok(r.loose > 0.5, `${cause} taumelt nicht sichtbar: ${r.loose}`);
      times.push(`${cause} ${r.t.toFixed(1)} s`);
      // Bericht nennt die Ursache
      await p.evaluate('for (let i = 0; i < 260; i++) game.battle.update(1 / 60); game.draw(90000, 0)');
      await p.waitForSelector('.hud .sheet .why:visible');
      assert.equal(await p.locator('.hud .sheet .why:visible').first().textContent(), r.last.fail.why);
      assert.match(await p.locator('.hud .sheet.on').innerText(), new RegExp(title, 'i'));
      await p.evaluate('game.toWorkshop()');
    }
    // nach allem bleibt nichts liegen
    const left = () => p.evaluate(() => { let n = 0; game.battle.scene.traverse((o) => { if (o.name === 'shed') n++; }); return n; });
    await p.evaluate("game.build('1111'); game.startTest(game.save.design, game.ship('patrol')); for (let i = 0; i < 60; i++) game.battle.update(1 / 60)");
    assert.equal(await left(), 0, 'alte Trümmer');
    await close();
    return times.join(', ');
  },
  /** ohne Sprengkopf: trifft, prallt ab, Schiff bleibt heil */
  async blind() {
    const { p, close } = await open();
    const r = await p.evaluate(() => {
      game.renderer.setAnimationLoop(null);
      game.build('ballast-1 brain-1 body-2 body-2 engine-2 | fin-2@3.9');
      game.pilot.on = true;
      game.battle.peace = true;
      game.startTest(game.save.design, game.ship('patrol'));
      for (let i = 0; i < 90; i++) game.battle.update(1 / 60);
      game.battle.dropNow();
      return { ...fly(), hp: game.battle.mission.hp, full: game.battle.mission.ship.hp };
    });
    assert.deepEqual(r.last.fail, { title: 'Dud', why: 'No warhead. It bounced off.' });
    assert.equal(r.hp, r.full);
    await close();
    return `prallt nach ${r.t.toFixed(1)} s ab, Schiff heil`;
  },
  /** echter Einsatz: alle Raketen explodieren, danach steht da, warum */
  async einsatz() {
    const { p, close } = await open();
    await p.evaluate(([t]) => { game.renderer.setAnimationLoop(null); game.go('dinghy'); game.toWorkshop(); game.build(t); game.go('dinghy'); }, BAD.burn);
    let n = 0;
    for (; n < 6; n++) {
      const r = await p.evaluate(() => { for (let i = 0; i < 90; i++) game.battle.update(1 / 60); game.battle.dropNow(); const r = fly(); for (let i = 0; i < 300; i++) game.battle.update(1 / 60); game.draw(90000, 0); return r; });
      assert.equal(r.last.outcome, 'fail');
      await p.waitForSelector('.hud .sheet.on');
      if (await p.locator('.hud .sheet.card.on').count()) break;
      await p.locator('.hud .sheet.on .go').click();
    }
    const text = await p.locator('.hud .sheet.on').innerText();
    assert.match(text, /missiles failed: Gale fired straight into the Tank M\./);
    await close();
    return `${n + 1} verloren, Karte nennt den Grund`;
  },
  /** in der Zentrale meldet die Wache die Panne, das Ziel bleibt heil */
  async zentrale() {
    const { p, close } = await open();
    await p.evaluate(() => { let s = 4711; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; game.build('nose-2 body-4 body-4 engine-2 body-1 | fin-2@3.5'); game.watch('vampire'); });
    assert.ok(await p.locator('.central [data-primary]').isEnabled(), 'Wache mit schlechter Rakete geht');
    await p.click('.central [data-primary]');
    await p.waitForFunction(() => game.central.mode === 'radar');
    const boat = "game.central.watch.contacts.find((e) => e.act === 'boat' && !e.fate && e.mark)";
    await p.evaluate(`game.tick(() => { const c = ${boat}; return c && Math.hypot(c.mark.x, c.mark.z) < 2800; }, 400)`);
    await p.evaluate(`game.central.select(${boat}.id)`);
    await p.keyboard.press('h'); await p.keyboard.press('g');
    assert.equal(await p.textContent('.fire'), 'Fire');
    const hp = await p.evaluate(`${boat}.hp`);
    await p.keyboard.press('f');
    const r = await p.evaluate(`(() => { const s = game.central.watch; const c = ${boat}; const n = s.birds.length; game.tick(() => !s.birds.length, 20); return { n, birds: s.birds.length, now: c.hp, line: s.lines.find((l) => l.code === 'lost')?.text }; })()`);
    assert.ok(r.n, 'Rakete ist weg');
    assert.equal(r.line, 'Missile lost! Gale fired straight into the Tank S.');
    assert.deepEqual([r.birds, r.now], [0, hp]);
    await close();
    return r.line;
  }
};
const run = Object.keys(PARTS).filter((k) => !only || only.includes(k));
for (const name of run) {
  try {
    console.log(`✔ ${name}: ${await PARTS[name]()}`);
  } catch (e) {
    console.log(`✖ ${name}: ${e.stack}`);
    process.exitCode = 1;
  }
}
if (errors.length) {
  console.log(errors.slice(0, 5).join('\n'));
  process.exitCode = 1;
}
process.exit();
