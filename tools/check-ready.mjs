/** Ready Room: Befehle, Akte, Erkennungsbuch, Abrechnung, Übungsschiessen. TEIL=brett|karte|wache|ueben|groessen|gross node --import ./tools/ohne-server.mjs tools/check-ready.mjs */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { frist, ruhe } from './warten.mjs';
const part = process.env.TEIL ?? 'brett';
const errors = [];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); process.exitCode = 1; void b.close(); }, 27000);
const now = new Date();
const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const base = {
  version: 1, sound: false, coins: 6420, owned: ['nose-1', 'body-1', 'fin-1', 'engine-1'], sunk: { dinghy: 7, speedboat: 4, trawler: 3, patrol: 2, corvette: 1 }, target: 'frigate', marks: { first: 5, colors: 5 }, tech: [], science: 22,
  firsts: ['hit'], streak: 3, best: 9, ribbons: ['combat'], rank: 2, orders: ['ship:patrol:few:2', 'ship:patrol:clean:0', 'watch:first:5'], orderNo: 5, daily: { day, id: 'ship:patrol:bridge:0', done: false }
};
const open = async (save, viewport = { width: 1440, height: 900 }) => {
  const c = await b.newContext({ viewport });
  if (save) await c.addInitScript((s) => { if (!sessionStorage.seen) { sessionStorage.seen = 1; localStorage.setItem('missile-forge', s); } }, JSON.stringify({ ...base, ...save }));
  const p = await c.newPage();
  p.setDefaultTimeout(frist(6000));
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(process.env.MF ?? 'http://localhost:5183/');
  await p.waitForFunction('window.game');
  await p.waitForSelector('#loading', { state: 'detached' });
  return p;
};
const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('missile-forge')));
const shown = (p) => p.evaluate(() => !document.querySelector('.ready').hidden);
/** nichts läuft über den Rand oder wird abgeschnitten */
const tidy = async (p, where) => {
  const bad = await p.evaluate(() => [...document.querySelectorAll('.ready article, .ready .slip, .ready .go-to, .ready .gallery, .ready figcaption, .memo, .sheet.on')].filter((x) => x.offsetParent !== null || x.getClientRects().length).flatMap((x) => {
    const r = x.getBoundingClientRect();
    return x.scrollHeight > x.clientHeight + 1 || x.scrollWidth > x.clientWidth + 1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.top < -1 ? [`${x.className || x.tagName} ${x.textContent.slice(0, 30)}`] : [];
  }));
  assert.deepEqual(bad, [], where);
};
const parts = {
  async brett() {
    const p = await open({});
    await p.click('.onward:visible');
    await p.click('.memo:visible');
    assert.ok(await shown(p));
    assert.equal(await p.locator('.slip').count(), 4);
    // Tauschen gibt einen anderen Befehl und bleibt gespeichert
    await p.locator('.slip .ready-another').first().click();
    const after = await saved(p);
    assert.notEqual(after.orders[0], 'ship:patrol:few:2');
    assert.equal(after.orders[1], 'ship:patrol:clean:0');
    // blättern mit Pfeil und Klick
    const title = () => p.locator('.manual h2').innerText();
    assert.equal(await title(), 'Frigate');
    await p.keyboard.press('ArrowLeft');
    assert.equal(await title(), 'Corvette');
    await p.click('.gallery button:nth-child(12)');
    assert.equal(await title(), 'No report');
    // Klick auf den Befehl wählt das Ziel
    await p.locator('.slip .go-to').nth(2).click();
    assert.ok(!(await shown(p)));
    assert.equal((await saved(p)).target, 'patrol');
    assert.match(await p.locator('.goal:visible').innerText(), /Patrol Boat/);
    // Taste und Escape
    await p.keyboard.press('o');
    assert.ok(await shown(p));
    await p.keyboard.press('Escape');
    assert.ok(!(await shown(p)));
    await p.keyboard.press('o');
    await p.locator('.slip .go-to').nth(3).click();
    assert.equal(await p.evaluate(() => game.central.mode), 'plan');
    assert.match(await p.locator('.choose').innerText(), /First Watch[\s\S]*Order: mark 3\.\d or better/);
  },
  async karte() {
    const p = await open({}, { width: 1024, height: 700 });
    const { coins } = await saved(p);
    await p.evaluate(() => { let s = 5; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; game.battle.peace = true; game.build('nose-3 charge-2 body-2 body-2 engine-3 | fin-2@4'); game.save.tech.push('p1', 'p2', 'p3', 'p4'); game.go('patrol'); Object.assign(game.pilot, { on: true, missX: -4, missY: 6 }); game.renderer.setAnimationLoop(null); for (let i = 0; i < 3000 && game.battle.phase !== 'impact'; i++) game.battle.update(1 / 60); });
    const s = await saved(p);
    assert.deepEqual([s.ordersDone, s.dailies, s.daily.done, s.orders], [2, 1, true, ['', '', 'watch:first:5']]);
    assert.ok(s.rank === 3 && s.ribbons.includes('marksman') && s.kills.patrol === 3 && s.streak === 4);
    await p.waitForSelector('.sheet.card.on');
    const text = await p.locator('.sheet.card').innerText();
    for (const x of ['Order: two missiles or fewer', 'Daily order', '2 bonuses', 'Lieutenant Commander', 'One Shot']) assert.ok(text.includes(x), x);
    // auf der Karte steht genau, was aufs Konto ging
    const sum = Number(/\n\$([\d,]+)K/.exec(text)[1].replace(',', ''));
    assert.equal((await saved(p)).coins, coins + sum + 1000);
    await tidy(p, 'Karte');
    await p.click('.sheet .quiet');
    await ruhe(p);
    assert.equal((await saved(p)).orders.length, 3);
    await p.keyboard.press('o');
    assert.equal(await p.locator('.slip').count(), 4);
    assert.equal(await p.locator('.carried').count(), 1);
    await tidy(p, 'erledigter Tagesbefehl');
  },
  async wache() {
    const p = await open({ marks: {}, orders: ['ship:patrol:few:2', 'ship:patrol:clean:0', 'watch:first:5'] });
    const before = await saved(p);
    const got = await p.evaluate(() => {
      game.watch('first');
      const s = game.central.watch;
      document.querySelector('.central [data-primary]').click();
      return new Promise((ok) => setTimeout(() => {
        const w = game.central.watch;
        // alles richtig gemacht: Gegner versenkt, die andern erkannt und heil
        w.contacts.push(...w.waiting.splice(0));
        for (const c of w.contacts) Object.assign(c, { tag: c.side, fate: c.side === 'hostile' ? 'sunk' : 'gone' });
        w.over = true;
        ok(!!s);
      }, 900));
    });
    assert.ok(got);
    await p.waitForSelector('.box.log');
    const text = await p.locator('.box.log').innerText();
    const after = await saved(p);
    const grade = after.marks.first ?? 0;
    assert.ok(grade >= 5, `Note ${grade}`);
    assert.equal(after.ordersDone, 1);
    assert.ok(text.includes('Order carried out'), text);
    assert.ok(after.coins >= before.coins + 100);
    // auf Wache versenkt: steht im Erkennungsbuch, schaltet aber kein Schiff frei
    assert.ok(Object.values(after.kills).reduce((n, x) => n + x, 0) > Object.values(before.sunk).reduce((n, x) => n + x, 0));
    assert.deepEqual(after.sunk, before.sunk);
    if (process.env.BILD) await p.screenshot({ path: `${process.env.BILD}-log.png` });
  },
  async ueben() {
    const p = await open(null);
    assert.equal(await p.locator('[data-practice]:visible').innerText(), 'Practice shot');
    await p.keyboard.press('t');
    const hint = () => p.evaluate(() => (document.querySelector('.hint').hidden ? '' : document.querySelector('.hint').textContent));
    await p.waitForFunction(() => document.querySelector('.hint').textContent === 'Space drops it');
    await p.keyboard.press('Space');
    await p.waitForFunction(() => document.querySelector('.hint').textContent.startsWith('W A S D'));
    await p.keyboard.down('w');
    await p.waitForFunction(() => document.querySelector('.hint').textContent === 'Circle onto the ship');
    await p.keyboard.up('w');
    await p.evaluate(() => (game.pilot.on = true));
    await p.waitForFunction(() => document.querySelector('.hint').textContent === 'Good. Hold it there');
    assert.ok(await hint());
    await p.waitForSelector('.sheet.tape.on', { timeout: frist(14000) });
    assert.deepEqual((await saved(p) ?? {}).sunk ?? {}, {});
  },
  groessen: () => sizes([1024, 700], [1280, 720]),
  gross: () => sizes([1440, 900], [1920, 1080])
};
/** Werkstatt und Ready Room passen auf jede Grösse */
async function sizes(...list) {
  for (const [w, h] of list) {
    const p = await open({ target: 'frigate', orders: ['ship:frigate:light:1150', 'ship:corvette:clean:0', 'watch:quarters:5'], daily: { day, id: 'ship:frigate:few:3', done: false } }, { width: w, height: h });
    await tidy(p, `Werkstatt ${w}`);
    await p.keyboard.press('o');
    await tidy(p, `Ready Room ${w}`);
    if (process.env.BILD) await p.screenshot({ path: `${process.env.BILD}-${w}.png` });
    await p.context().close();
  }
}
try {
  const at = Date.now();
  await parts[part]();
  console.log(`ok ${part} (${Math.round((Date.now() - at) / 1000)} s)`);
} catch (e) {
  console.log('FEHLER', part, e.message.slice(0, 900));
  process.exitCode = 1;
} finally {
  clearTimeout(stop);
  await b.close();
}
console.log(errors.length ? errors.slice(0, 4).join('\n') : 'keine Seitenfehler');
if (errors.length) process.exitCode = 1;
