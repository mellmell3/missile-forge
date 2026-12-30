/**
 * Prüft die Rückkehr der ersten Stufe in einem eigenen, leeren Browser: TEIL=auto,hand,ohne,skip,mond node tools/check-landing.mjs [Breite]x[Höhe]
 */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { frist } from './warten.mjs';
const [width, height] = (process.argv[2] ?? '1280x720').split('x').map(Number);
const parts = (process.env.TEIL ?? 'auto').split(',');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); process.exitCode = 1; void b.close(); }, 26000);
const errors = [];
const open = async (plan, site = 'cape') => {
  const p = await (await b.newContext({ viewport: { width, height } })).newPage();
  p.setDefaultTimeout(frist(8000));
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(process.env.MF ?? 'http://localhost:5183/');
  await p.waitForFunction('window.game');
  await p.waitForSelector('#loading', { state: 'detached' });
  await p.evaluate(([plan, site]) => {
    game.renderer.setAnimationLoop(null);
    window.until = (test, max = 900) => { const f = new Function('r', 's', `return ${test}`); let t = 0; while (t < max && game.screen === 'launch' && !f(game.launcher.readout, game.launcher.state())) { game.launcher.update(1 / 30); t += 1 / 30; } return t; };
    window.fall = (test, max = 200) => { const f = new Function('r', 's', `return ${test}`); let t = 0; while (t < max && !f(game.homing.readout, game.homing.state())) { game.homing.update(1 / 40); t += 1 / 40; } game.homingHud.frame(); return t; };
    game.everything();
    game.save.site = site;
    game.rocket(plan, 'Test');
    game.startLaunch();
  }, [plan, site]);
  return p;
};
const LEGS = 'sat-2 comp-1 tank-1[s-2] bell-4 ring-1 tank-2 tank-2 bell-2 | leg-1@4.7';
const text = (p, s) => p.textContent(s);
const money = (p) => p.evaluate(() => [game.save.coins, game.save.science]);
/** Start bis in die Bahn, Satellit frei, bis die Stufe zurückkommt */
const away = async (p) => {
  if (!await p.evaluate(() => game.launcher.readout.auto)) await p.keyboard.press('p');
  await p.keyboard.press('Space');
  await p.evaluate(() => until("r.phase === 'orbit' || r.phase === 'over'"));
  assert.equal(await p.evaluate(() => game.launcher.readout.phase), 'orbit');
  await p.keyboard.press('Space');
  await p.evaluate(() => until('false', 60));
  assert.equal(await p.evaluate(() => game.screen), 'home');
  assert.ok(await p.isVisible('.homing') && !await p.isVisible('.ascent'));
};
const row = (p) => p.evaluate(() => [...document.querySelectorAll('.ascent .sheet *')].map((e) => e.childElementCount ? '' : e.textContent).filter((t) => /First stage/.test(t))[0] ?? null);

const tests = {
  // vom Start bis zur Abrechnung: Der Autopilot setzt sie ab, es gibt Geld und Forschung
  async auto() {
    const p = await open(LEGS);
    const [coins, science] = await money(p);
    await away(p);
    assert.equal(await p.evaluate(() => { game.homing.update(1e-4); return game.homing.readout.auto; }), true);
    await p.evaluate(() => fall('s.out'));
    assert.match(await p.evaluate(() => game.homing.state().out), /dot|pad/);
    assert.equal(await p.isVisible('.homing .helm'), false);
    await p.evaluate(() => fall('false', 8));
    assert.match(await row(p), /^First stage, (right on the dot|on the pad)$/);
    const [more, wiser] = await money(p);
    assert.ok(more > coins && wiser > science);
    for (const id of ['x-legs']) assert.ok(await p.evaluate((id) => game.save.firsts.includes(id), id), id);
    await p.click('.ascent .sheet [data-primary]');
    assert.equal(await p.evaluate(() => game.homing.active), false);
    return `${await p.evaluate(() => game.screen)}, +${more - coins}`;
  },
  // von Hand auf See: ohne Zündung ist sie verloren, die Tasten wirken, der Rest zählt trotzdem
  async hand() {
    const p = await open(LEGS, 'sea');
    await away(p);
    await p.keyboard.press('p');
    assert.equal(await p.evaluate(() => { game.homing.update(1e-4); return game.homing.readout.auto; }), false);
    const x = await p.evaluate(() => { fall('s.y < 1700'); return game.homing.state().vx; });
    await p.keyboard.down('d');
    await p.evaluate(() => fall('s.y < 1300'));
    await p.keyboard.up('d');
    assert.ok(await p.evaluate(() => game.homing.state().vx) > x + 1, 'D steuert nach rechts');
    await p.click('.homing .go');
    assert.equal(await p.evaluate(() => game.homing.state().lit), true);
    await p.keyboard.press('x');
    assert.equal(await p.evaluate(() => game.homing.state().lit), false);
    await p.evaluate(() => fall('s.out'));
    assert.match(await p.evaluate(() => game.homing.state().out), /hard|sea/);
    await p.evaluate(() => fall('false', 8));
    assert.match(await row(p), /crashed|in the sea/);
    assert.ok(await p.evaluate(() => game.save.sats.length) > 0, 'der Satellit zählt');
    return await row(p);
  },
  // ohne Beine bleibt alles wie vorher
  async ohne() {
    const p = await open(LEGS.replace(' | leg-1@4.7', ''));
    if (!await p.evaluate(() => game.launcher.readout.auto)) await p.keyboard.press('p');
    await p.keyboard.press('Space');
    await p.evaluate(() => until("r.phase === 'orbit' || r.phase === 'over'"));
    await p.keyboard.press('Space');
    await p.evaluate(() => { for (let i = 0; i < 1800; i++) game.launcher.update(1 / 30); });
    assert.equal(await p.evaluate(() => game.homing.active), false);
    assert.equal(await row(p), null);
    return 'keine Landung';
  },
  // Skip, Escape und Beine, die zu hoch sitzen
  async skip() {
    const p = await open(LEGS);
    await away(p);
    await p.click('.homing .quit');
    assert.ok(await p.evaluate(() => game.homing.state().out));
    await p.keyboard.press('Escape');
    await p.evaluate(() => fall('false', 1));
    assert.match(await row(p), /^First stage/);
    // zurück auf die Rampe: Die alte Stufe ist weg
    await p.evaluate((t) => { game.rocket(t, 'High'); game.startLaunch(); }, LEGS.replace('4.7', '3.4'));
    assert.equal(await p.evaluate(() => game.homing.active), false);
    await away(p);
    await p.evaluate(() => fall('s.out'));
    assert.equal(await p.evaluate(() => game.homing.state().out), 'tipped');
    await p.evaluate(() => fall('false', 14));
    assert.equal(await row(p), 'First stage tipped over');
    return 'übersprungen, umgekippt';
  }
};
try {
  for (const name of parts) {
    try { console.log(`✔ ${name}: ${await tests[name]()}`); }
    catch (e) { process.exitCode = 1; console.log(`✖ ${name}: ${String(e.message ?? e).split('\n').slice(0, 6).join(' ')}`); }
  }
  if (errors.length) { process.exitCode = 1; console.log(`FEHLER ${errors.join('\n').slice(0, 1200)}`); }
} finally { clearTimeout(stop); await b.close(); }
