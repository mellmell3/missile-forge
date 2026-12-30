/** Pannen im Spiel: jede Ursache einmal geflogen, Blindgänger, verlorener Einsatz, Zentrale: TEIL=pannen,haken,blind,einsatz,zentrale,bus,busse,bussink node tools/check-fails.mjs */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { frist } from './warten.mjs';
const only = process.env.TEIL?.split(',');
const errors = [];
const open = async (width = 1280, height = 720) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width, height } });
  p.setDefaultTimeout(frist(9000));
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(process.env.MF ?? 'http://localhost:5183/');
  await p.waitForFunction('window.game', null, { timeout: frist(25000) });
  await p.waitForSelector('#loading', { state: 'detached', timeout: frist(25000) });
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
/** Teile mit einem Haken: gleiche Titel, andere Gründe */
const HOOKS = {
  rush: ['nose-2 body-2 engine-11 | fin-2@2.3', 'No ignition', /needs a 160 kn push/],
  cook: ['nose-2 body-7 engine-2 | fin-2@2.3', 'Blew up', /Hot Mix cooked off/],
  rip: ['nose-2 body-2 engine-2 | fin-6@2.3', 'Lost its fins', /Plywood Fins tore off/]
};
const PARTS = {
  async pannen(list = BAD) {
    const { p, close } = await open();
    const times = [];
    await p.evaluate('game.renderer.setAnimationLoop(null)');
    for (const [cause, [text, title, why]] of Object.entries(list)) {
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
      if (why) assert.match(r.last.fail.why, why);
      if (['tumble', 'spin', 'scorch', 'rip'].includes(cause)) assert.ok(r.loose > 0.5, `${cause} taumelt nicht sichtbar: ${r.loose}`);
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
  /** neue Teile falsch gebaut, dann richtig: Anlauf mit Seitenstapeln, Drall gegen den schiefen Schub */
  async haken() {
    const bad = await PARTS.pannen(HOOKS);
    const { p, close } = await open();
    const good = [];
    for (const [name, text] of [['Staurohr', 'nose-2 body-2 engine-11 | fin-2@2.3 arm-2(nose-14+engine-10)@1.6'], ['Drall', 'nose-2 body-2 engine-2 | fin-2@2.3 arm-2[n1](nose-14+engine-10)@1.6 spin-1@0.9']]) {
      const r = await p.evaluate(([t]) => {
        game.renderer.setAnimationLoop(null);
        game.build(t);
        game.pilot.on = true;
        game.battle.peace = true;
        game.startTest(game.save.design, game.ship('patrol'));
        for (let i = 0; i < 90; i++) game.battle.update(1 / 60);
        game.battle.dropNow();
        return { ...fly(), top: Math.round(game.battle.telemetry.speed) };
      }, [text]);
      assert.notEqual(r.last.outcome, 'fail', `${name}: ${JSON.stringify(r.last.fail)}`);
      good.push(`${name} ${r.t.toFixed(1)} s ${r.last.outcome} ${r.top} m/s`);
      await p.evaluate('game.toWorkshop()');
    }
    await close();
    return `${bad}; ${good.join(', ')}`;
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
PARTS.deck = async () => {
  const { p, close } = await open();
  await p.evaluate(() => { let s = 4711; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; game.build('nose-1 body-1 engine-1 body-1 body-1 engine-1 | fin-1@2.8'); game.battle.peace = true; game.watch('first'); });
  await p.click('.central [data-primary]');
  await p.waitForFunction(() => game.central.mode === 'radar');
  const near = "game.central.watch.contacts.filter((e) => !e.fate && e.mark).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]";
  await p.evaluate(`game.tick(() => { const c = ${near}; return c && Math.hypot(c.mark.x, c.mark.z) < 1200; }, 300)`);
  await p.evaluate(`game.central.select(${near}.id)`);
  const [hp, stock] = await p.evaluate(`[${near}.hp, game.central.watch.missiles]`);
  await p.click('.fire');
  await p.waitForFunction(() => game.battle.phase === 'fly');
  await p.evaluate(() => { game.renderer.setAnimationLoop(null); fly(); for (let i = 0; i < 300; i++) game.battle.update(1 / 60); game.draw(90000, 0); });
  await p.waitForSelector('.sheet .go:visible');
  await p.click('.sheet .go:visible');
  await p.waitForFunction(() => game.central.root.hidden === false);
  const r = await p.evaluate(`({ left: game.central.watch.missiles, hp: ${near}.hp, line: game.central.watch.lines.filter((l) => l.code === 'lost').map((l) => l.text) })`);
  assert.deepEqual(r, { left: stock - 1, hp, line: ['Missile lost! Spark fired straight into the Tank S.'] });
  await close();
  return `${r.line[0]} Noch ${r.left} an Bord`;
};
/** Doppelsalve: Die zweite geht mit hoch, keine bleibt in der Luft stehen */
PARTS.salve = async () => {
  const { p, close } = await open();
  await p.evaluate(([t]) => { game.renderer.setAnimationLoop(null); game.build(t); game.save.tech = game.everything(); game.save.salvo = 2; delete game.save.plane; game.go('patrol'); }, BAD.burn);
  await p.waitForFunction(() => game.battle.phase === 'fly');
  const r = await p.evaluate(() => {
    for (let i = 0; i < 90; i++) game.battle.update(1 / 60);
    game.battle.dropNow();
    const wing = game.battle.wing;
    const { t } = fly();
    const seen = () => { let n = 0; game.battle.scene.traverseVisible((o) => { if (o.name === 'missile' && o.parent === game.battle.scene) n++; }); return n; };
    for (let i = 0; i < 60; i++) game.battle.update(1 / 60);
    return { t, wing, seen: seen(), shots: game.battle.mission.shots.length };
  });
  assert.deepEqual([r.wing, r.shots], [1, 1], JSON.stringify(r));
  assert.ok(r.seen <= 1, `${r.seen} Raketen stehen noch in der Luft`);
  await close();
  return `beide nach ${r.t.toFixed(1)} s weg`;
};
/** Mehrfachträger: Köpfe treffen einzeln, alles zählt als eine Rakete */
const BUS = 'nose-2 bus-2 body-2 body-2 engine-2 | fin-2@4.3';
const bus = async (p) => {
  await p.evaluate(() => {
    game.renderer.setAnimationLoop(null);
    game.pilot.on = true;
    window.bodies = () => { let n = 0; game.battle.scene.traverse((o) => { if (o.name === 'missile' && o.parent === game.battle.scene) n++; }); return n; };
    window.shoot = (text) => {
      game.build(text);
      game.battle.peace = true;
      game.startTest(game.save.design, game.ship('patrol'));
      for (let i = 0; i < 90; i++) game.battle.update(1 / 60);
      game.battle.dropNow();
    };
    // bis die Köpfe frei sind
    window.away = () => { for (let i = 0; i < 2400 && game.battle.phase === 'fly' && !game.battle.readout.heads; i++) game.battle.update(1 / 60); return { heads: game.battle.readout.heads, phase: game.battle.phase, bodies: bodies() }; };
  });
};
PARTS.bus = async () => {
  const { p, close } = await open();
  await bus(p);
  const hit = await p.evaluate((t) => { shoot(t); const free = away(); const end = fly(); return { free, ...end, dealt: game.battle.mission.dealt, bodies: bodies(), left: game.battle.mission.left, shots: game.battle.mission.shots.length, marks: game.battle.mission.damage.hits.length }; }, BUS);
  assert.deepEqual(hit.free, { heads: 3, phase: 'fly', bodies: 3 });
  assert.equal(hit.last.outcome, 'hit'); assert.equal(hit.last.heads.of, 3); assert.ok(hit.last.heads.hit >= 2, JSON.stringify(hit.last.heads));
  assert.equal(hit.marks, hit.last.heads.hit); assert.equal(hit.shots, 1); assert.equal(hit.bodies, 0);
  // empfindliche Stellen zählen mehr
  assert.ok(hit.dealt > 30 * hit.last.heads.hit && hit.dealt < 85 * hit.last.heads.hit, String(hit.dealt));
  // Text dazu
  await p.evaluate(() => game.draw(90000, 0));
  const text = await p.evaluate(() => document.querySelector('.banner')?.innerText ?? '');
  assert.match(text, /of 3 warheads hit/);
  // zwei Stufen: Ring und Tank fallen vorher weg
  const staged = await p.evaluate((t) => { shoot(t); const free = away(); return { free, ...fly() }; }, 'nose-2 bus-1 body-2 engine-2 split-1 body-2 engine-2 | fin-2@2.6 fin-2@4.6');
  assert.equal(staged.free.heads, 2, JSON.stringify(staged)); assert.equal(staged.last.heads.of, 2);
  await close();
  return `${hit.last.heads.hit} von 3 treffen, ${Math.round(hit.dealt)} Schaden; mit Stufe ${staged.last.heads.hit} von 2`;
};
PARTS.busse = async () => {
  const { p, close } = await open();
  await bus(p);
  // abbrechen, solange sie fliegen
  const stop = await p.evaluate((t) => { shoot(t); away(); game.battle.abort(); return { phase: game.battle.phase, bodies: bodies(), last: game.battle.mission.shots.at(-1).outcome }; }, BUS);
  assert.deepEqual(stop, { phase: 'impact', bodies: 0, last: 'abort' });
  // danach ist wieder eine ganze Rakete dran
  const again = await p.evaluate((t) => { shoot(t); return { bodies: bodies(), heads: game.battle.readout.heads, ...away() }; }, BUS);
  assert.equal(again.heads, 3);
  // Salve: Die zweite trägt ihre Köpfe noch
  await p.evaluate((t) => { game.battle.abort(); game.toWorkshop(); game.build(t); game.everything(); game.save.salvo = 2; game.go('frigate'); }, 'nose-2 bus-2 body-3 body-2 engine-2 | fin-2@4.8');
  await p.waitForFunction(() => game.battle.phase === 'fly');
  const two = await p.evaluate(() => {
    game.battle.peace = true;
    for (let i = 0; i < 90; i++) game.battle.update(1 / 60);
    game.battle.dropNow();
    const rows = [];
    for (let k = 0; k < 2; k++) { const wing = game.battle.wing; const free = away(); for (let i = 0; i < 1500 && game.battle.phase === 'fly' && game.battle.wing === wing; i++) game.battle.update(1 / 60); rows.push({ wing, heads: free.heads, last: game.battle.mission.shots.at(-1) }); }
    return rows;
  });
  assert.deepEqual(two.map((r) => [r.wing, r.heads, r.last.heads?.of]), [[1, 3, 3], [0, 3, 3]], JSON.stringify(two));
  // der gelenkte Kopf geht verloren: der nächste übernimmt
  await p.evaluate(() => { game.battle.abort(); game.toWorkshop(); game.save.salvo = 1; game.go('frigate'); });
  await p.waitForFunction(() => game.battle.phase === 'fly');
  const over = await p.evaluate(() => {
    game.battle.peace = true;
    for (let i = 0; i < 90; i++) game.battle.update(1 / 60);
    game.battle.dropNow();
    const free = away();
    for (let i = 0; i < 20; i++) game.battle.update(1 / 60);
    const s = game.battle.state();
    const [x, z] = [s.flight.pos.x, s.flight.pos.z];
    // die Geschütze schweigen, nur die Hülle ist hin
    s.flak.guns.forEach((g) => (g.dead = true));
    s.flak.hull = 0;
    game.battle.peace = false;
    game.battle.update(1 / 60);
    game.battle.peace = true;
    const now = game.battle.state()?.flight;
    const jump = now && Math.hypot(now.pos.x - x, now.pos.z - z);
    return { free, jump, hull: s.flak.hull, bodies: bodies(), heads: game.battle.readout.heads, ...fly(), ends: game.battle.mission.shots.length };
  });
  assert.ok(over.jump > 3 && over.jump < 40, JSON.stringify(over)); assert.deepEqual([over.bodies, over.hull, over.ends, over.last.heads.of], [2, 100, 1, 3], JSON.stringify(over));
  assert.ok(over.last.heads.hit <= 2);
  await close();
  return `Übernahme ${over.last.heads.hit} von 3, Abbruch, Salve ${two.map((r) => r.last.heads.hit).join(' + ')}`;
};
/** Mehrfachträger, wenn das Schiff dabei untergeht: alles nur einmal gezählt */
PARTS.bussink = async () => {
  const { p, close } = await open();
  await bus(p);
  const go = async (code, ship = 'frigate') => {
    await p.evaluate(([t, ship]) => { game.toWorkshop(); game.build(t); game.everything(); game.save.salvo = 1; delete game.save.plane; game.go(ship); }, [`nose-2 bus-2${ship === 'cruiser' ? '[d3]' : ''} body-3 body-2 engine-2 | fin-2@4.8`, ship]);
    await p.waitForFunction(() => game.battle.phase === 'fly');
    return p.evaluate(([code, ship]) => {
      const { battle } = game;
      battle.peace = true;
      // beim Kreuzer gilt der Anflug dem Begleiter
      game.pilot.guard = ship === 'cruiser' ? 0 : -1;
      window.told = [];
      const [say, m] = [battle.onImpact, battle.mission];
      battle.onImpact = (...a) => { told.push([a[0], a[3]?.def.id ?? null]); say(...a); };
      for (let i = 0; i < 90; i++) battle.update(1 / 60);
      battle.dropNow();
      away();
      const left = m.left;
      const one = (max = 1500) => { for (let i = 0; i < max && battle.phase === 'fly' && m.hp > 0; i++) battle.update(1 / 60); };
      eval(code)({ battle, m, one });
      fly();
      for (let i = 0; i < 60; i++) battle.update(1 / 60);
      battle.onImpact = say;
      const last = m.shots.at(-1);
      return { told, shots: m.shots.length, outcome: last?.outcome, heads: last?.heads, hp: m.hp, dealt: m.dealt, awards: m.awards?.length ?? 0, left: m.left - left, sunk: battle.telemetry.sunk, bodies: bodies() };
    }, [code, ship]);
  };
  // ein anderer Kopf versenkt es, dann trifft der gelenkte das Wrack
  const wreck = await go('({ m }) => { m.hp = 40; }');
  assert.deepEqual([wreck.told, wreck.shots, wreck.outcome, wreck.hp, wreck.dealt, wreck.sunk, wreck.bodies], [[['sunk', null]], 1, 'sunk', 0, 40, true, 0], JSON.stringify(wreck));
  // … dann geht der gelenkte daneben
  const past = await go('({ battle, m, one }) => { m.hp = 40; one(); if (battle.phase !== "fly") throw new Error("zu spät"); battle.state().flight.pos.y = 900; for (let i = 0; i < 400 && battle.phase === "fly"; i++) { battle.state().flight.pitch = -1.2; battle.update(1 / 60); } }');
  assert.deepEqual([past.told, past.shots, past.outcome, past.sunk], [[['sunk', null]], 1, 'sunk', true], JSON.stringify(past));
  // … dann drückt man auf Zerstören
  const quit = await go('({ battle, m, one }) => { m.hp = 40; one(); battle.abort(); }');
  assert.deepEqual([quit.told, quit.shots, quit.outcome], [[['sunk', null]], 1, 'sunk'], JSON.stringify(quit));
  // das Schiff läuft voll, während die Köpfe noch fliegen: Rakete zurück, kein Eintrag
  const flood = await go('({ battle, m }) => { m.hp = 0.01; m.damage.flood = 400; for (let i = 0; i < 30; i++) battle.update(1 / 60); }');
  assert.deepEqual([flood.told, flood.shots, flood.left, flood.bodies], [[['sunk', null]], 0, 1, 0], JSON.stringify(flood));
  // ein Kopf hat schon getroffen, dann läuft es voll: Die Rakete ist verbraucht, ein Eintrag
  const late = await go('({ battle, m }) => { const full = m.hp; for (let i = 0; i < 1500 && battle.phase === "fly" && m.hp === full; i++) battle.update(1 / 60); if (battle.phase !== "fly" || m.hp <= 1) throw new Error("zu spät"); m.hp = 0.01; m.damage.flood = 400; for (let i = 0; i < 30; i++) battle.update(1 / 60); }');
  assert.deepEqual([late.told, late.shots, late.outcome, late.left, late.bodies, late.heads.of], [[['sunk', null]], 1, 'sunk', 0, 0, 3], JSON.stringify(late));
  assert.ok(late.heads.hit > 0);
  // nur ein Begleiter bekommt etwas ab: Der gelenkte Kopf ist schon weg, die anderen fliegen in ihn hinein
  // so weit gestreut, dass einer der anderen Köpfe ihn trifft
  // wie weit gestreut wird, ist Zufall: höchstens vier Anläufe
  let side;
  for (const miss of [-52, -46, -58, -40]) {
  await p.evaluate((x) => { game.pilot.missX = x; }, miss);
  side = await go(`({ battle }) => {
    for (let i = 0; i < 1500 && battle.phase === 'fly'; i++) {
      const { flight, guards } = battle.state();
      const { at } = guards[0];
      if (Math.hypot(at.x - flight.pos.x, at.z - flight.pos.z) < 60) flight.pos.y = 700;
      battle.update(1 / 60);
      if (flight.pos.y > 600) { flight.pos.x += 900; break; }
    }
    for (let i = 0; i < 900 && battle.phase === 'fly'; i++) { battle.state().flight.pitch = -1.2; battle.update(1 / 60); }
    game.pilot.guard = -1;
  }`, 'cruiser');
  if (side.outcome === 'guard') break;
  }
  await p.evaluate(() => { game.pilot.missX = 0; game.pilot.guard = -1; });
  assert.deepEqual([side.told, side.shots, side.outcome, side.heads, side.dealt, side.bodies], [[['guard', 'patrol']], 1, 'guard', { hit: 0, of: 3 }, 0, 0], JSON.stringify(side));
  await close();
  return `Wrack ${wreck.heads.hit}, daneben ${past.heads.hit}, abgebrochen ${quit.heads.hit} von 3, vollgelaufen: Rakete zurück, Begleiter getroffen`;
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
