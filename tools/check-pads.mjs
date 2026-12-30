/**
 * Prüft die Wahl des Startorts in einem eigenen, leeren Browser: TEIL=wahl,flugzeug,kueste,boot,selbst,pult,sturm node tools/check-pads.mjs
 */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { frist, ruhe } from './warten.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); process.exitCode = 1; void b.close(); }, 27000);
const errors = [];
const open = async (width = 1440, height = 900) => {
  const p = await (await b.newContext({ viewport: { width, height } })).newPage();
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(process.env.MF ?? 'http://localhost:5183/');
  await p.waitForFunction('window.game');
  await p.waitForSelector('#loading', { state: 'detached' });
  await p.evaluate(() => { let s = 4711; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; });
  return p;
};
const GOOD = 'nose-6 body-2 body-3 engine-4 | fin-2@5.7 wing-5@2.72';
const start = async (p, id = 'first', design = GOOD) => {
  await p.evaluate(([l, d]) => { game.build(d); game.watch(l); }, [id, design]);
  await p.click('.central [data-primary]');
  await p.waitForFunction(() => game.central.mode === 'radar');
  await p.evaluate(() => {
    game.battle.peace = true;
    game.tick(() => game.central.watch.contacts.some((c) => c.mark), 90);
    game.central.select(game.central.watch.contacts.find((c) => c.mark).id);
  });
};
const w = (p, code) => p.evaluate(`((s) => (${code}))(game.central.watch)`);
const fire = (p) => p.textContent('.strip .fire');
const pressed = (p) => p.getAttribute('.pads [aria-pressed=true]', 'data-pad');
const ready = (p) => p.evaluate(() => game.tick(() => game.central.watch.hangar.jet?.state === 'ready', 40));
/** Flug von Hand bis zum Ende; Treffer durch Setzen auf das Ziel zu */
const land = async (p) => {
  await p.waitForFunction(() => game.battle.phase === 'fly', null, { timeout: frist(9000) });
  await p.evaluate(() => { game.run(() => game.battle.carry === 0 && game.battle.state().flight.time > 0.3, 14); });
};

const tests = {
  async wahl() {
    const p = await open();
    await p.evaluate((d) => { game.build(d); game.watch('first'); }, GOOD);
    assert.equal(await pressed(p), 'ship');
    const need = () => p.textContent('.checks li span');
    const ship = await need();
    await p.click('.pads [data-pad=coast]');
    assert.equal(await pressed(p), 'coast');
    assert.notEqual(await need(), ship);
    assert.equal(await p.evaluate(() => game.save.pad), 'coast');
    // Der Zettel in der Werkstatt rechnet mit
    await p.click('[data-build]');
    await p.waitForSelector('.workshop:not([hidden])', { state: 'attached' });
    assert.match(await p.textContent('.ship.need'), /of 2,\d\d0 yd/);
    await p.evaluate(() => game.toCentral());
    assert.equal(await pressed(p), 'coast', 'bleibt nach dem Bauen');
    await p.keyboard.press('t');
    assert.equal(await pressed(p), 'sub');
    await p.keyboard.press('t');
    assert.equal(await pressed(p), 'ship');
    await p.keyboard.press('t');
    assert.equal(await pressed(p), 'hangar');
    assert.match(await p.textContent('.checks'), /Jet can lift it/);
    // zu schwer für das erste Flugzeug
    await p.evaluate(() => { game.save.plane = 0; game.build('nose-4 body-3 body-3 engine-4 | fin-2@7'); game.watch('first'); });
    assert.equal(await p.getAttribute('.checks li:has-text("Jet can lift it")', 'data-ok'), null);
    // in der Werkstatt ein stärkeres Flugzeug wählen, dann passt es
    await p.click('[data-build]');
    await p.waitForSelector('.workshop:not([hidden])', { state: 'attached' });
    assert.match(await p.textContent('.ship.need'), /Too much for the TBF Avenger/);
    for (let i = 0; i < 4; i++) if (await p.isEnabled('.fleet button[aria-label="Newer aircraft"]:visible')) await p.click('.fleet button[aria-label="Newer aircraft"]:visible');
    assert.doesNotMatch(await p.textContent('.ship.need'), /Too much/);
    await p.evaluate(() => game.toCentral());
    assert.notEqual(await p.getAttribute('.checks li:has-text("Jet can lift it")', 'data-ok'), null);
  },
  /** Planungsleiste: jede Wache mit Hangar in allen Breiten */
  async leiste() {
    const p = await open();
    await p.evaluate((d) => { game.save.pad = 'hangar'; game.build(d); }, GOOD);
    for (const id of ['first', 'tankers', 'silent', 'storm', 'quarters']) {
      await p.evaluate((x) => game.watch(x), id);
      for (const [width, height] of [[1024, 640], [1180, 760], [1280, 720], [1366, 768], [1440, 900], [1920, 1080]]) {
        await p.setViewportSize({ width, height });
        await p.waitForTimeout(40);
        const bad = await p.evaluate(() => [...document.querySelectorAll('.central .strip button, .central .strip li')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map((e) => e.textContent));
        assert.deepEqual(bad, [], `${id} ${width}x${height}`);
        const over = await p.evaluate(() => { const r = [...document.querySelectorAll('.central .strip > *')].map((e) => e.getBoundingClientRect()); return r.some((a, i) => r.some((q, k) => k > i && a.left < q.right - 1 && q.left < a.right - 1 && a.top < q.bottom - 1 && q.top < a.bottom - 1)); });
        assert.equal(over, false, `${id} ${width}x${height}: überdeckt`);
      }
    }
  },
  async flugzeug() {
    const p = await open();
    await start(p);
    await p.click('.pads [data-pad=hangar]');
    const before = await w(p, 's.hangar.left');
    assert.equal(await fire(p), 'Launch jet');
    await p.keyboard.press('f');
    assert.equal(await w(p, 's.hangar.left'), before - 1);
    assert.match(await fire(p), /^Jet \d+ s out$/);
    assert.ok(await p.isDisabled('.strip .fire'));
    await ready(p);
    assert.equal(await fire(p), 'Drop');
    const at = await w(p, '({ x: s.hangar.jet.x, z: s.hangar.jet.z })');
    await p.click('.strip .fire');
    await land(p);
    const s = await p.evaluate(() => { const f = game.battle.state(); return { x: f.flight.pos.x, z: f.flight.pos.z }; });
    // es wirft dort ab, wo es auf dem Radar steht
    const c = await w(p, '(({ x, z }) => ({ x, z }))(s.contacts.find((c) => c.mark))');
    const gap = Math.hypot(s.x - c.x, s.z - c.z);
    assert.ok(gap > 1100 && gap < 1800, `Abwurf nah am Ziel: ${Math.round(gap)} m`);
    assert.ok(Math.hypot(s.x - at.x, s.z - at.z) < 450, `${Math.round(Math.hypot(s.x - at.x, s.z - at.z))} m neben dem Radarbild`);
    await p.evaluate(() => { game.pilot.on = true; game.run(() => game.battle.phase !== 'fly', 60); });
    await p.waitForSelector('.sheet .go', { timeout: frist(8000) });
    await p.click('.sheet .go');
    await p.waitForFunction(() => game.central.root.hidden === false);
    assert.ok(await w(p, "s.lines.some((l) => ['sunk', 'hit', 'miss'].includes(l.code))"));
    assert.equal(await w(p, 's.hangar.jet.state'), 'home');
    assert.notEqual(await fire(p), 'Drop');
  },
  async kueste() {
    const p = await open();
    await start(p);
    // vor den Bug: vom Schiff aus geht es nicht
    await p.evaluate(() => { const s = game.central.watch; const c = s.contacts.find((e) => e.mark); Object.assign(c, { x: s.coast.at.x + 200, z: s.coast.at.z - 2500 }); s.course = s.ordered = Math.atan2(c.x, -c.z); });
    await p.evaluate(() => { let n = 0; game.tick(() => n++ > 8, 1); });
    assert.equal(await fire(p), 'Does not bear');
    await p.click('.pads [data-pad=coast]');
    assert.equal(await fire(p), 'Fire');
    const before = await w(p, '[s.missiles, s.coast.left, s.contacts.find((c) => c.mark).x, s.contacts.find((c) => c.mark).z]');
    await p.click('.strip .fire');
    await land(p);
    const names = await p.evaluate(() => game.battle.scene.children.filter((o) => ['own-ship', 'shore-battery'].includes(o.name) && o.visible).map((o) => o.name));
    assert.deepEqual(names, ['shore-battery']);
    await p.evaluate(() => { game.pilot.on = true; game.run(() => game.battle.phase !== 'fly', 60); });
    assert.deepEqual(await w(p, '[s.missiles, s.coast.left]'), [before[0], before[1] - 1]);
    await p.waitForSelector('.sheet .go', { timeout: frist(8000) });
    await p.click('.sheet .go');
    await p.waitForFunction(() => game.central.root.hidden === false);
    assert.ok(await w(p, "s.lines.some((l) => ['sunk', 'hit', 'miss'].includes(l.code))"));
    const after = await w(p, '(({ x, z }) => [x, z])(s.contacts.find((c) => c.id === 1))');
    assert.ok(Math.hypot(after[0] - before[2], after[1] - before[3]) < 700, `steht noch dort: ${after} statt ${before.slice(2)}`);
  },
  async boot() {
    const p = await open();
    const FITS = 'nose-2 body-2 body-2 engine-2 | fin-5@4.9';
    // im Plan steht, ob sie hineinpasst
    await p.evaluate((d) => { game.build(d); game.watch('first'); }, GOOD);
    await p.click('.pads [data-pad=sub]');
    const fits = () => p.getAttribute('.checks li:has-text("Fits the boat")', 'data-ok');
    assert.equal(await fits(), null);
    await p.click('[data-build]');
    await p.waitForSelector('.workshop:not([hidden])', { state: 'attached' });
    assert.match(await p.textContent('.ship.need'), /Too long for the boat/);
    await p.evaluate((d) => game.build(d), FITS);
    assert.doesNotMatch(await p.textContent('.ship.need'), /Too long|No room|too wide/);
    await p.evaluate(() => game.toCentral());
    assert.equal(await pressed(p), 'sub');
    assert.notEqual(await fits(), null);
    await start(p, 'first', FITS);
    await p.evaluate(() => { const s = game.central.watch; const c = s.contacts.find((e) => e.mark); Object.assign(c, { x: s.boat.at.x - 200, z: s.boat.at.z - 1500, tag: 'hostile' }); game.central.select(c.id); let n = 0; game.tick(() => n++ > 8, 1); });
    assert.equal(await fire(p), 'Surface boat');
    await p.keyboard.press('f');
    assert.match(await fire(p), /^Surfacing \d s$/);
    assert.ok(await p.isDisabled('.strip .fire'));
    await p.evaluate(() => game.tick(() => game.central.watch.boat.state === 'up', 20));
    assert.equal(await fire(p), 'Fire');
    const before = await w(p, '[s.missiles, s.boat.left]');
    await p.click('.strip .fire');
    await land(p);
    const names = await p.evaluate(() => game.battle.scene.children.filter((o) => ['own-ship', 'shore-battery', 'own-boat'].includes(o.name) && o.visible).map((o) => o.name));
    assert.deepEqual(names, ['own-boat']);
    await p.evaluate(() => { game.pilot.on = true; game.run(() => game.battle.phase !== 'fly', 60); });
    assert.deepEqual(await w(p, '[s.missiles, s.boat.left, s.boat.state]'), [before[0], before[1] - 1, 'diving']);
    await p.waitForSelector('.sheet .go', { timeout: frist(8000) });
    await p.click('.sheet .go');
    await p.waitForFunction(() => game.central.root.hidden === false);
    assert.ok(await w(p, "s.lines.some((l) => ['sunk', 'hit', 'miss'].includes(l.code))"));
    // selbstlenkend: ein Tastendruck, es schiesst von allein, sobald es oben ist
    await p.evaluate(() => { const s = game.central.watch; game.tick(() => s.boat.state === 'deep', 20); const c = s.contacts.find((e) => e.mark && !e.fate); Object.assign(c, { x: s.boat.at.x - 200, z: s.boat.at.z - 1500, tag: 'hostile' }); game.central.select(c.id); let n = 0; game.tick(() => n++ > 8, 1); });
    await p.keyboard.press('g');
    await p.keyboard.press('f');
    // beim Auftauchen einen anderen Startort wählen: Es schiesst trotzdem
    await p.click('.pads [data-pad=ship]');
    await p.evaluate(() => game.tick(() => game.central.watch.birds.length > 0, 20));
    await p.click('.pads [data-pad=sub]');
    assert.deepEqual(await w(p, '[s.birds.length, s.boat.left, s.missiles]'), [1, before[1] - 2, before[0]]);
    assert.equal(await fire(p), 'Boat is diving');
  },
  async selbst() {
    const p = await open();
    await start(p);
    await p.keyboard.press('h');
    await p.keyboard.press('g');
    await p.click('.pads [data-pad=hangar]');
    await p.keyboard.press('f');
    // auf dem Weg wechseln: Das Flugzeug wirft trotzdem selbst ab
    await p.click('.pads [data-pad=ship]');
    const stock = await w(p, 's.missiles');
    await p.evaluate(() => game.tick(() => game.central.watch.birds.length > 0, 40));
    assert.equal(await w(p, 's.birds.length'), 1);
    assert.equal(await w(p, 's.missiles'), stock);
    assert.ok(await w(p, "s.lines.some((l) => l.text.includes('cleared hot'))"));
    await p.evaluate(() => game.tick(() => !game.central.watch.hangar.jet, 60));
    assert.equal(await w(p, 's.hangar.jet'), null);
    const done = () => w(p, "s.lines.filter((l) => ['sunk', 'hit', 'miss'].includes(l.code)).length");
    await p.evaluate(() => game.tick(() => !game.central.watch.birds.length, 60));
    const seen = await done();
    assert.ok(seen >= 1, 'der Schuss aus der Luft wird gemeldet');
    // und dasselbe von der Küste
    await p.evaluate(() => { const s = game.central.watch; const c = s.contacts.find((e) => e.mark && !e.fate); Object.assign(c, { x: s.coast.at.x, z: s.coast.at.z - 2400, tag: 'hostile' }); game.central.select(c.id); });
    await p.click('.pads [data-pad=coast]');
    await p.keyboard.press('f');
    assert.ok(await w(p, 's.birds.length') >= 1);
    await p.evaluate(() => game.tick(() => !game.central.watch.birds.length, 60));
    assert.ok(await done() > seen, 'der Schuss von der Küste wird gemeldet');
  },
  async pult() {
    const p = await open();
    await start(p);
    await p.evaluate(() => { game.central.go('weapons', true); game.draw(performance.now(), 0); });
    for (const id of ['coast', 'sub', 'hangar', 'ship']) {
      const at = await p.evaluate((k) => game.central.button(k), id);
      await p.mouse.click(at.x, at.y);
      assert.equal(await pressed(p), id);
      assert.equal(await w(p, 's.pad'), id);
    }
    // alles in der Leiste bleibt auf dem Schirm, und nichts verdeckt den Kompass
    await p.evaluate(() => game.central.go('scope', true));
    for (const [width, height] of [[1024, 640], [1180, 760], [1280, 720], [1366, 768], [1440, 900], [1920, 1080]]) {
      await p.setViewportSize({ width, height });
      await ruhe(p);
      const bad = await p.evaluate(() => {
        const strip = document.querySelector('.central .strip').getBoundingClientRect();
        const out = [...document.querySelectorAll('.central .strip button, .central .strip .track dl')].filter((e) => e.offsetParent).filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || e.scrollWidth > e.clientWidth + 1; }).map((e) => e.textContent);
        const bridge = document.querySelector('.central .bridge').getBoundingClientRect();
        const top = document.querySelector('.central .facts').getBoundingClientRect();
        return [...out, bridge.height && bridge.bottom > strip.top + 1 ? 'Kompass verdeckt' : '', top.top < 0 ? 'Kopf abgeschnitten' : ''].filter(Boolean);
      });
      assert.deepEqual(bad, [], `${width}x${height}`);
    }
  },
  async sturm() {
    const p = await open();
    await p.evaluate(() => { game.save.pad = 'hangar'; });
    await start(p, 'storm');
    assert.equal(await pressed(p), 'ship');
    assert.ok(await p.isDisabled('.pads [data-pad=hangar]'));
    assert.ok(await p.isDisabled('.pads [data-pad=sub]'));
    await p.keyboard.press('t');
    assert.equal(await pressed(p), 'coast');
    await p.keyboard.press('t');
    assert.equal(await pressed(p), 'ship');
  }
};
for (const name of (process.env.TEIL ?? Object.keys(tests).join()).split(',')) {
  try { await tests[name](); console.log('✔', name); } catch (e) { console.log('✖', name, String(e.stack ?? e).slice(0, 900)); process.exitCode = 1; }
}
if (errors.length) { console.log('SEITENFEHLER', errors.slice(0, 3)); process.exitCode = 1; }
clearTimeout(stop);
await b.close();
