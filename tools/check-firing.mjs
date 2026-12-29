/** Zündfolge im Spiel: ziehen, Tasten, zurück auf Auto, und was im Flug daraus wird: TEIL=ziehen,tasten,flug,pannen node tools/check-firing.mjs */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const only = process.env.TEIL?.split(',');
const errors = [];
const TWO = 'nose-2 ballast-1 body-1 engine-2 split-1 body-2 engine-1 | fin-1@1.98 fin-2@4.55';
const LOOSE = 'nose-2 body-2 body-2 engine-2 | arm-2(nose-14+body-2+engine-1)@2.2 fin-2@3.9';
const open = async (width = 1440, height = 900) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width, height } });
  p.setDefaultTimeout(6000);
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(process.env.MF ?? 'http://localhost:5183/', { timeout: 25000 });
  await p.waitForFunction('window.game', null, { timeout: 25000 });
  await p.waitForSelector('#loading', { state: 'detached', timeout: 25000 });
  /** Schritte von unten nach oben, so wie sie dastehen */
  const order = () => p.evaluate(() => [...document.querySelectorAll('.workshop:not([hidden]) .firing li')].reverse().map((li) => [...li.querySelectorAll('.act')].map((a) => a.dataset.act).join('+')));
  const act = (id) => p.locator(`.workshop:not([hidden]) [data-act="${id}"]`);
  const middle = async (l) => { const b = await l.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, top: b.y, bottom: b.y + b.height }; };
  /** Teil packen und auf eine Stelle ziehen */
  const drag = async (id, x, y) => {
    const from = await middle(act(id));
    await p.mouse.move(from.x, from.y); await p.mouse.down(); await p.mouse.move(from.x - 8, from.y - 6, { steps: 3 }); await p.mouse.move(x, y, { steps: 5 }); await p.waitForTimeout(60); await p.mouse.up(); await p.waitForTimeout(120);
  };
  const row = (n) => p.locator(`.workshop:not([hidden]) .firing [data-step="${n}"]`);
  const bench = async (text) => { await p.evaluate((t) => { game.save.coins = 50000; game.everything(); game.build(t); }, text); await p.waitForTimeout(400); await p.click('[data-order="true"]:visible'); };
  return { p, order, act, drag, row, middle, bench, close: () => b.close() };
};
/** fliegen, bis es vorbei ist: Flammen und Abgeworfenes unterwegs */
const FLY = (text) => {
  game.renderer.setAnimationLoop(null);
  game.build(text); game.battle.peace = true; game.pilot.on = true;
  game.startTest(game.save.design, game.ship('patrol'));
  for (let i = 0; i < 90; i++) game.battle.update(1 / 60);
  const count = (name) => { let n = 0; game.battle.scene.traverse((o) => { if (o.name === name && (name === 'shed' || o.visible)) n++; }); return n; };
  game.battle.dropNow();
  const log = [];
  let [t, t0, was] = [0, 90000, ''];
  while (t < 60 && !['impact', 'result'].includes(game.battle.phase)) {
    for (let i = 0; i < 6; i++) game.battle.update(1 / 60);
    t += 0.1;
    const f = game.battle.state()?.flight;
    if (!f) break;
    game.draw(t0 += 16, 0);
    const now = `${f.phase}${f.leg ?? 0} ${count('flame')}F ${count('shed')}S`;
    if (now !== was) log.push([+t.toFixed(1), now]);
    was = now;
  }
  const last = game.battle.mission.shots.at(-1);
  return { log, t, outcome: last?.outcome, fail: last?.fail?.why };
};
const PARTS = {
  /** mit der Maus: in einen anderen Schritt, dazwischen, nie, rückgängig, Auto */
  async ziehen() {
    const { p, order, act, drag, row, middle, bench, close } = await open();
    await bench(TWO);
    assert.deepEqual(await order(), ['light-6', 'light-3+cut-4']);
    assert.equal(await p.locator('.reset:visible').count(), 0);
    let r = await middle(row(1));
    await drag('light-3', r.x, r.y);
    assert.deepEqual(await order(), ['light-3+light-6', 'cut-4']);
    assert.match(await row(1).innerText(), /Blew up/);
    assert.equal(await row(2).getAttribute('data-after'), '');
    // die Beratung nennt es auch
    assert.equal(await p.evaluate("document.querySelector('.workshop:not([hidden]) .balance').textContent.length > 0"), true);
    r = await middle(row(2));
    await drag('light-3', r.x, r.top + 3);
    assert.deepEqual(await order(), ['light-6', 'cut-4', 'light-3'], 'oben an der Kante: neuer Schritt danach');
    await p.keyboard.press('Meta+z'); await p.waitForTimeout(150);
    assert.deepEqual(await order(), ['light-3+light-6', 'cut-4']);
    await p.click('.reset:visible'); await p.waitForTimeout(150);
    assert.deepEqual(await order(), ['light-6', 'light-3+cut-4']);
    assert.equal(await p.evaluate('game.save.design.some((s) => s.go || s.cut)'), false);
    // nie: Das Fach erscheint erst beim Ziehen
    assert.equal(await p.locator('.unlit:visible').count(), 0);
    const from = await middle(act('light-3'));
    await p.mouse.move(from.x, from.y); await p.mouse.down(); await p.mouse.move(from.x, from.y + 30, { steps: 4 });
    r = await middle(p.locator('.unlit:visible'));
    await p.mouse.move(r.x, r.y, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(120);
    assert.deepEqual(await order(), ['light-6', 'cut-4']);
    assert.equal(await p.locator('.unlit:visible .act').count(), 1);
    assert.match(await row(2).innerText(), /No ignition/);
    // Escape lässt los, daneben auch
    await p.mouse.move((await middle(act('cut-4'))).x, (await middle(act('cut-4'))).y); await p.mouse.down(); await p.mouse.move(700, 500, { steps: 4 }); await p.keyboard.press('Escape'); await p.mouse.up();
    await drag('cut-4', 700, 400);
    assert.deepEqual(await order(), ['light-6', 'cut-4']);
    assert.equal(await p.locator('.act-ghost').count(), 0);
    // Klick wählt das Teil, und es bleibt nach dem Neuladen
    await act('light-6').click(); await p.waitForTimeout(100);
    assert.equal(await p.evaluate('game.panel.builder.spot?.section'), 6);
    const saved = await p.evaluate('JSON.stringify(game.save.design)');
    await p.waitForTimeout(700); await p.reload(); await p.waitForFunction('window.game'); await p.waitForSelector('#loading', { state: 'detached' });
    assert.equal(await p.evaluate('JSON.stringify(game.save.design)'), saved);
    await close();
    return 'verschieben, dazwischen, nie, Auto';
  },
  async tasten() {
    const { p, order, act, bench, close } = await open(1280, 720);
    await bench(LOOSE);
    assert.deepEqual(await order(), ['light-1-0+light-3']);
    await act('light-3').focus(); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(100);
    assert.deepEqual(await order(), ['light-1-0', 'light-3']);
    await p.keyboard.press('ArrowDown'); await p.waitForTimeout(100);
    assert.deepEqual(await order(), ['light-1-0+light-3']);
    await p.keyboard.press('ArrowDown'); await p.waitForTimeout(100);
    assert.deepEqual(await order(), ['light-3', 'light-1-0']);
    await p.keyboard.press('Delete'); await p.waitForTimeout(100);
    assert.deepEqual(await order(), ['light-1-0']);
    await p.keyboard.press('ArrowUp'); await p.waitForTimeout(100);
    assert.deepEqual(await order(), ['light-1-0+light-3']);
    // eine neue Stufe reiht sich von selbst vorne ein
    await p.keyboard.press('ArrowUp'); await p.click('[data-order="false"]:visible'); await p.click('[data-extend]:visible'); await p.waitForTimeout(200); await p.click('[data-order="true"]:visible');
    const now = await order();
    assert.equal(now.length, 3); assert.match(now[0], /^light-6$/);
    // Träger ohne Stufen: kein Reiter
    await p.evaluate("game.build('1111')"); await p.waitForTimeout(200);
    assert.equal(await p.locator('.order-tabs:visible').count(), 0); assert.equal(await p.locator('.stages:visible').count(), 1);
    await close();
    return 'Pfeile, Entfernen, neue Stufe';
  },
  /** Stapel vor dem Rumpf, Rumpf vor den Stapeln, getrennt erst einen Schritt später, durch den Gitterring */
  async flug() {
    const { p, close } = await open(1280, 720);
    const steps = (r) => r.log.map(([, x]) => x);
    const has = (r, ...list) => { let i = 0; for (const x of steps(r)) if (list[i] && list[i].test(x)) i++; assert.equal(i, list.length, `${list[i]} fehlt: ${steps(r).join(' | ')}`); };
    const first = await p.evaluate(FLY, LOOSE.replace('arm-2', 'arm-2[p0,g1]').replace('engine-2 |', 'engine-2[g2] |'));
    has(first, /^burn0 2F 0S/, /^burn1 1F 1S/); assert.equal(first.outcome, 'hit');
    const last = await p.evaluate(FLY, LOOSE.replace('arm-2', 'arm-2[g2]').replace('engine-2 |', 'engine-2[g1] |'));
    has(last, /^burn0 1F 0S/); assert.ok(['hit', 'miss', 'splash', 'short'].includes(last.outcome), last.outcome);
    const late = await p.evaluate(FLY, TWO.replace('engine-2 ', 'engine-2[g3] ').replace('split-1', 'split-1[k2]').replace('engine-1 |', 'engine-1[g1] |'));
    has(late, /^burn0 1F 0S/, /^burn[12] 1F 1S/); assert.equal(late.outcome, 'hit');
    await close();
    return [first, last, late].map((r) => `${r.outcome} ${r.t.toFixed(1)} s`).join(', ');
  },
  async pannen() {
    const { p, close } = await open(1280, 720);
    const early = await p.evaluate(FLY, TWO.replace('engine-2 ', 'engine-2[g1] ').replace('split-1', 'split-1[k2]').replace('engine-1 |', 'engine-1[g1] |'));
    assert.equal(early.outcome, 'fail'); assert.match(early.fail, /still held on/);
    const lattice = await p.evaluate(FLY, TWO.replace('engine-2 ', 'engine-2[g1] ').replace('split-1', 'split-2[k2]').replace('engine-1 |', 'engine-1[g1] |'));
    assert.equal(lattice.outcome, 'fail'); assert.ok(lattice.t > early.t + 0.8, `${lattice.t} ${early.t}`);
    const gone = await p.evaluate(FLY, TWO.replace('engine-2 ', 'engine-2[g2] ').replace('split-1', 'split-1[k1]').replace('engine-1 |', 'engine-1[g1] |'));
    assert.ok(gone.log.some(([t, x]) => t < 2.5 && / 1S/.test(x)), 'untere Stufe fällt sofort');
    const never = await p.evaluate(FLY, TWO.replace('engine-2 ', 'engine-2[g10] ').replace('split-1', 'split-1[k10]').replace('engine-1 |', 'engine-1[g10] |'));
    assert.ok(never.log.every(([, x]) => / 0F 0S/.test(x)), JSON.stringify(never.log)); assert.notEqual(never.outcome, 'hit');
    await close();
    return [early, lattice, gone, never].map((r) => `${r.outcome} ${r.t.toFixed(1)} s`).join(', ');
  }
};
const wanted = Object.entries(PARTS).filter(([name]) => !only || only.includes(name));
const done = await Promise.allSettled(wanted.map(([, run]) => run()));
done.forEach((d, i) => console.log(d.status === 'fulfilled' ? '✔' : '✘', wanted[i][0], d.status === 'fulfilled' ? d.value : String(d.reason.stack).slice(0, 900)));
if (errors.length) console.log('✘ Fehler im Spiel:', [...new Set(errors)].join('\n').slice(0, 1500));
process.exit(done.some((d) => d.status === 'rejected') || errors.length ? 1 : 0);
