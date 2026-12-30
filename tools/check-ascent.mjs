/**
 * Spielt den Aufstieg im echten Spiel durch: jede Mission mit genau dem, was man bis dahin verdient hat, über die Knöpfe, die ein Spieler benutzt.
 *   SAVES=stände.json node --test --test-name-pattern="der ganze Aufstieg" tests/progress.test.ts
 *   STAENDE=stände.json TEIL=0-6 node tools/check-ascent.mjs
 */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { design, lacking } from '../src/core/blueprint.ts';
import { partsIn, piecesIn } from '../src/core/design.ts';
import { jetNeeded } from '../src/core/jets.ts';
import { eraOf, study, techById, techOf, techOfJet, techOfMetal, withNeeds } from '../src/core/research.ts';
import { buy, buyMetal } from '../src/core/save.ts';
const saves = JSON.parse(readFileSync(process.env.STAENDE, 'utf8'));
/** Womit man die gut bewaffneten Ziele schafft: knapp über die Wellen, zuerst die Radare blenden, genug Wucht. Alles muss bezahlbar sein. */
const JAM = 'nose-4 jam-1 body-3 body-1 engine-4 | fin-2@5.2';
const TANDEM = 'nose-7 charge-1 jam-1 body-4 body-2 engine-4 | fin-2@5.4';
const HUNTER = 'nose-9 jam-1 body-3 body-1 engine-4 | fin-2@5';
const EXPERT = {
  'Arctic Passage': {}, 'Heavy Metal': {}, 'Flat Top': { text: JAM, salvo: 2 }, 'Closed Harbor': { text: JAM, salvo: 2 },
  'Last Giant': { text: 'nose-7 charge-3 jam-1 body-1 engine-4 | fin-2@4.2', close: true }, Precision: { text: TANDEM, salvo: 4 }, Masterpiece: { text: 'nose-7 charge-3 jam-1 body-1[stealth] engine-4 | fin-2@4.2', close: true }
};
/** forschen und kaufen, was diese Raketen brauchen; bricht ab, wenn es nicht reicht */
function outfit(save, texts) {
  for (const text of texts) {
    const d = design(text);
    const metals = [...new Set(piecesIn(d).flatMap((x) => x.metal ?? []))];
    const open = withNeeds([...partsIn(d).map((x) => techOf(x).id), ...metals.map((m) => techOfMetal(m).id), techOfJet(jetNeeded(d).tier).id]).filter((id) => !save.tech.includes(id));
    while (open.length) {
      const next = open.findIndex((id) => techById(id).needs.every((n) => !techById(n).cost || save.tech.includes(n)));
      const [id] = open.splice(next, 1);
      assert.ok(eraOf(techById(id).year) <= save.era, `${id} gibt es noch nicht`);
      assert.ok(study(save, id), `${id}: ${techById(id).cost} Punkte, da sind ${save.science}`);
    }
    for (const id of partsIn(d)) if (!save.owned.includes(id)) assert.ok(buy(save, id), `${id} zu teuer, da sind ${save.coins}`);
    for (const m of metals) if (!save.metals.includes(m)) assert.ok(buyMetal(save, m), `${m} zu teuer`);
    assert.equal(lacking(d, save).length, 0);
  }
  save.design = design(texts[0]);
}
const names = Object.keys(saves);
const [from, to] = (process.env.TEIL ?? '0-6').split('-').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); process.exitCode = 1; void b.close(); }, 27500);
const errors = [];
const SPACE = { 'sat-1': 'sat-1 tank-1[s-3] bell-4 ring-1 tank-1 bell-1', 'sat-3': 'sat-3 tank-1[s-1] bell-4 ring-1 tank-2 tank-1 bell-2', 'moon-1': 'moon-1 comp-1 tank-1[s-3] bell-4 ring-1 tank-1 bell-1 ring-1 tank-2 tank-1 bell-2 | strap-1@4.5', 'sat-6': 'sat-6 tank-2 bell-5 ring-1 tank-2 tank-2 bell-3' };

/** Schiessen wie ein geübter Spieler: ausweichen, tief, wenn es verlangt ist, bis das Ziel sinkt oder nichts mehr da ist */
const shoot = (p, low, { hunters = 0, salvo = 1 } = {}) => p.evaluate(({ low, hunters, salvo, HUNTER }) => {
  const { battle, pilot } = game;
  Object.assign(pilot, { on: true, dodge: low ? 0 : 1, low: low ? 14 : 0, weave: 1 });
  let shots = 0;
  const heavy = structuredClone(game.save.design);
  const load = () => battle.mission.shots.length < hunters ? battle.shoot(game.plan(HUNTER), 1) : battle.shoot(heavy, Math.min(salvo, battle.mission.left));
  for (let i = 0; i < 16 && battle.mission.hp > 0 && (battle.mission.left > 0 || battle.phase === 'fly'); i++) {
    game.run(() => battle.phase === 'fly' && !battle.readout.carried, 90);
    shots++;
    game.run(() => battle.phase !== 'fly', 120);
    game.run(() => false, 1.5);
    if (battle.mission.hp > 0 && battle.mission.left > 0) load();
  }
  return { shots, hp: battle.mission.hp, left: battle.mission.left, log: battle.mission.shots.map((s) => s.outcome).join(' ') };
}, { low, hunters, salvo, HUNTER });
/** Wache: jeden richtig ansprechen, Feinde fallen, sobald sie einen Ort haben; die Kämpfe selbst prüft tests/watch.test.ts */
const stand = (p) => p.evaluate(() => {
  game.tick(() => {
    const w = game.central.watch;
    for (const c of w?.contacts ?? []) if (c.mark && !c.fate) { c.tag = c.side; if (c.side === 'hostile') { c.fate = 'sunk'; c.warnedFirst = true; } }
    return !!document.querySelector('.box.log');
  }, 600);
});
const orbit = async (p, sat) => {
  await p.evaluate((text) => { game.save.rocket = game.plan(text); game.panel.refresh(); }, SPACE[sat]);
  const button = p.locator('.workshop:not([hidden]) .onward');
  if (await button.isVisible()) await button.click();
  const go = p.locator('.workshop:not([hidden]) .go');
  assert.ok(await go.isEnabled(), `Startknopf gesperrt: ${await go.textContent()}`);
  const label = await go.textContent();
  await go.click();
  await p.keyboard.press('Space');
  const end = await p.evaluate(async () => {
    game.renderer.setAnimationLoop(null);
    const press = (code, type) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
    const l = game.launcher;
    let down = '';
    let t = 0;
    for (; t < 1500 && l.readout.phase !== 'over' && game.screen === 'launch'; t += 1 / 30) {
      l.update(1 / 30);
      const { want, pitch, next, phase, auto } = l.readout;
      const off = want - pitch;
      const code = auto || phase !== 'climb' || Math.abs(off) < 0.035 ? '' : off > 0 ? 'KeyA' : 'KeyD';
      if (code !== down) { if (down) press(down, 'keyup'); if (code) press(code, 'keydown'); down = code; }
      if (!auto && phase === 'climb' && next?.hot && /Stage|boosters/.test(next.label)) press('Space', 'keydown');
      if (phase === 'orbit') press('Space', 'keydown');
    }
    if (down) press(down, 'keyup');
    for (let i = 0; i < 9000 && game.screen === 'moon'; i++) game.moonshot.update?.(1 / 30);
    return { phase: l.readout.phase, t: Math.round(t), screen: game.screen };
  });
  return `${label}, ${JSON.stringify(end)}`;
};

for (const name of names.slice(from, to + 1)) {
  if (!b.isConnected()) { console.log(`✖ ${name}: nicht mehr drangekommen`); continue; }
  const expert = EXPERT[name];
  try { if (expert?.text) outfit(saves[name], [expert.text, ...(expert.hunters ? [HUNTER] : [])]); } catch (e) { console.log(`✖ ${name}: ${e.message}`); process.exitCode = 1; continue; }
  const c = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(`${name}: ${e.stack}`));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
  try {
    // guided: Die Stände stammen aus der Rechnung; wer so weit ist, hat die Einführung hinter sich
    await p.addInitScript((t) => localStorage.setItem('career:missile-forge', t), JSON.stringify({ ...saves[name], guided: true }));
    await p.goto(`${process.env.MF ?? 'http://localhost:5183/'}?base&career`);
    await p.waitForSelector('#loading', { state: 'detached' });
    const order = await p.evaluate(() => ({ era: game.save.era, line: document.querySelector('.baseview .mission')?.textContent, title: document.querySelector('.baseview .mission')?.title }));
    assert.ok(order.title?.startsWith(name), `Missionszeile zeigt ${order.title}`);
    await p.click('.baseview .mission');
    await p.waitForFunction(() => game.screen !== 'base' || document.querySelector('.research:not([hidden])'));
    const at = await p.evaluate(() => [game.screen, game.bench, game.save.target].join('/'));
    let how = '';
    if (at.startsWith('central')) {
      const go = p.locator('.central .go').first();
      assert.ok(await go.isEnabled(), `Wache gesperrt: ${await go.textContent()}`);
      await go.click();
      await stand(p);
      how = `${await p.textContent('.box.log h2')}, ${await p.textContent('.box.log .grade')}, ${await p.textContent('.box.log header p')}`;
    } else if (at.includes('rockets')) {
      how = await orbit(p, { 'First Orbit': 'sat-1', 'High Ground': 'sat-3', Moonshot: 'moon-1', 'Early Warning': 'sat-6' }[name]);
    } else {
      const low = name === 'Under the Radar' || expert?.close;
      const line = p.locator('.workshop:not([hidden])');
      if (low) await line.getByRole('button', { name: 'Low' }).click();
      const go = line.locator('.go');
      how = `${await line.locator('.ship strong').textContent()}: ${await go.textContent()}`;
      assert.ok(await go.isEnabled(), `Launch gesperrt: ${how}`);
      await go.click();
      await p.waitForFunction(() => game.battle.phase !== 'idle');
      const end = await shoot(p, low || !!expert, expert);
      how += ` ${JSON.stringify(end)}`;
      await p.evaluate(() => game.finish());
    }
    await p.waitForTimeout(250);
    const done = await p.evaluate(() => ({ missions: game.save.missions, era: game.save.era, coins: game.save.coins, science: game.save.science }));
    const passed = done.missions.includes(name) || done.era > order.era;
    const primary = await p.evaluate(() => [...document.querySelectorAll('[data-primary]')].filter((x) => x.getClientRects().length).map((x) => x.textContent).join(', '));
    console.log(`${passed ? '✔' : '✖'} ${name} (${order.line}) → ${at}: ${how} | Knopf: ${primary} | Zeit ${done.era}, ${done.coins} $, ${done.science} P`);
    if (!passed) { process.exitCode = 1; await p.screenshot({ path: `.shots/z/aufstieg-${name.replace(/\W/g, '')}.png` }); }
    else if (primary.includes('Next mission')) {
      await p.locator('[data-primary]').filter({ visible: true }).first().click();
      await p.waitForTimeout(150);
      console.log(`    danach: ${await p.evaluate(() => `${game.screen}/${game.bench}/${game.save.target}${document.querySelector('.research:not([hidden])') ? ' + Forschung' : ''}`)}`);
    } else if (name !== names.at(-1)) { console.log('✖ kein Weg zur nächsten Mission'); process.exitCode = 1; }
  } catch (e) { console.log(`✖ ${name}: ${String(e.message ?? e).split('\n').slice(0, 2).join(' ').slice(0, 260)}`); process.exitCode = 1; await p.screenshot({ path: `.shots/z/aufstieg-${name.replace(/\W/g, '')}.png` }).catch(() => {}); }
  await c.close();
}
clearTimeout(stop);
await b.close();
if (errors.length) { console.log(errors.slice(0, 4).join('\n')); process.exitCode = 1; }
