/** Der erste Tag: Führer mit drei Handgriffen, entlastete Werkbank, Grund nach «Miss», Anzeigen weichen dem Ziel: TEIL=fuehrer,werkzeug,daneben,anzeige tools/ohne tools/check-day.mjs */
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { frist, ruhe } from './warten.mjs';
const only = process.env.TEIL?.split(',');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const stop = setTimeout(() => { console.log('✖ Zeit um'); process.exit(1); }, 24000);
const errors = [];
async function open() {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(frist(9000));
  await p.goto(`${process.env.MF ?? 'http://localhost:5183/'}?base&career`);
  await p.waitForFunction('window.game');
  await p.waitForSelector('#loading', { state: 'detached' });
  return p;
}
const W = '.workshop:not([hidden])';
const step = (p) => p.evaluate((w) => document.querySelector(w)?.dataset.guide ?? null, W);
const shown = (p, what) => p.locator(`${W} ${what}`).isVisible();
const parts = {
  /** Teil ziehen, zur Flight line, starten: danach schweigt der Führer für immer */
  async fuehrer() {
    const p = await open();
    await p.click('[data-place=hangar] strong');
    assert.equal(await p.locator('.door em').textContent(), 'Start here');
    assert.equal(await p.locator('[data-door=bench] em').count(), 1);
    await p.click('[data-door=bench]');
    assert.equal(await step(p), 'part');
    assert.match(await p.textContent(`${W} .first-steps`), /Drag the Tank XS/);
    assert.equal(await p.locator(`${W} .toast.on`).count(), 0, 'nicht noch ein zweiter Hinweis');
    await ruhe(p);
    const card = await p.locator(`${W} [data-part=body-6]`).boundingBox();
    assert.ok(card, 'das Teil liegt im offenen Regal');
    await p.mouse.move(card.x + 25, card.y + 25);
    await p.mouse.down();
    await p.mouse.move(600, 380, { steps: 10 });
    // die Ansicht dreht erst zur Seite
    await ruhe(p);
    await p.mouse.up();
    await ruhe(p);
    assert.equal(await step(p), 'line');
    assert.ok((await p.evaluate('game.save.design')).some((s) => s.id === 'body-6'));
    await p.click(`${W} .onward`);
    assert.equal(await step(p), 'launch');
    assert.equal(await p.locator(`${W} .memo`).count(), 0, 'kein Zettel mit Befehlen am ersten Tag');
    await p.click(`${W} .go`);
    await p.waitForFunction("game.battle.phase === 'fly'");
    await p.waitForFunction("/Space drops it/.test(document.querySelector('.hud .hint').textContent)");
    assert.ok(await p.evaluate(`Object.values(localStorage).some((v) => v.includes('"guided":true'))`), 'sofort gespeichert');
    await p.reload();
    await p.waitForSelector('#loading', { state: 'detached' });
    const later = await p.evaluate("[game.save.guided, (game.toBench('missiles'), document.querySelector('.workshop:not([hidden])').dataset.guide ?? null)]").catch((e) => e.message);
    assert.ok(String(later).startsWith('true,') || later[1] === null, `nie wieder: ${later}`);
  },
  /** was man noch nicht braucht, fehlt samt Taste; nach dem ersten Treffer und mit der Forschung kommt es */
  async werkzeug() {
    const p = await open();
    await p.evaluate("game.toBench('missiles')");
    for (const x of ['.dock', '.works', '[data-hotfire]', '[data-shelf=stage]', '[data-shelf=kits]', '.first-steps em']) assert.equal(await p.locator(`${W} ${x}`).filter({ visible: true }).count(), 0, x);
    for (const x of ['.onward', '[data-practice]', '[data-shelf=nose]', '[data-shelf=engine]']) assert.ok(await shown(p, x), x);
    const dots = () => p.evaluate((w) => !document.querySelector(`${w} .point.weight`).hidden && !document.querySelector(`${w} .point.air`).hidden, W);
    assert.equal(await dots(), false, 'ohne Punkte für Gewicht und Auftrieb');
    await p.keyboard.press('w');
    await p.keyboard.press('c');
    await p.keyboard.press('f');
    await p.waitForTimeout(300);
    assert.equal(await p.evaluate("!!game.workshop.tunnel?.on || !!document.querySelector('.workshop:not([hidden]) .tunnel:not([hidden])')"), false, 'W öffnet keinen Windkanal');
    await p.evaluate('game.save.sunk = { dinghy: 1 }; game.panel.draw()');
    assert.ok(await shown(p, '.dock'));
    assert.ok(await shown(p, '[data-shelf=stage]'));
    assert.equal(await dots(), true);
    assert.equal(await p.getByRole('button', { name: 'Wind tunnel' }).filter({ visible: true }).count(), 0);
    assert.equal(await shown(p, '.works'), false);
    await p.evaluate("game.save.tech.push('f1', 'e1'); game.panel.draw()");
    assert.equal(await p.getByRole('button', { name: 'Wind tunnel' }).filter({ visible: true }).count(), 1);
    assert.ok(await shown(p, '[data-hotfire]'));
    await p.evaluate("game.save.tech.push('s0'); game.panel.draw()");
    assert.ok(await shown(p, '.works'));
    // Trägerraketen brauchen alles von Anfang an
    await p.evaluate("game.save.tech = game.everything(); game.save.sunk = {}; game.toBench('rockets')");
    assert.ok(await shown(p, '.works'));
  },
  /** nach dem Fehlschuss steht der Grund da, mit der Spur von oben */
  async daneben() {
    const p = await open();
    await p.evaluate("game.toBench('missiles', 'line')");
    await p.click(`${W} .go`);
    await p.waitForFunction('game.battle.mission');
    await p.evaluate('game.renderer.setAnimationLoop(null)');
    for (const [steer, side] of [[-0.25, 'left'], [0.3, 'right']]) {
      await p.evaluate((x) => { game.battle.peace = true; game.input.read = () => ({ x: (game.battle.readout?.distance ?? 9e9) < 700 ? x : 0, y: 0 }); }, steer);
      await p.evaluate("game.run(() => game.battle.phase === 'impact', 60)");
      assert.match(await p.textContent('.hud .banner'), new RegExp(`^MissPassed [\\d,]+ yd ${side}$`));
      await p.waitForSelector('.hud .sheet.on .trail svg');
      const [ship, gap] = await p.evaluate("[document.querySelector('.trail .trail-ship').getBoundingClientRect(), document.querySelector('.trail .gap').getBoundingClientRect()].map((r) => ({ x: r.x, w: r.width }))");
      assert.ok(side === 'left' ? gap.x < ship.x : gap.x + gap.w > ship.x + ship.w, 'Spur auf der richtigen Seite');
      await p.click('.hud .sheet .go');
      await p.waitForFunction("game.battle.phase === 'fly'");
    }
  },
  /** Zielmarke am unteren Rand: Anzeigen und Entfernung bleiben frei */
  async anzeige() {
    const p = await open();
    await p.evaluate("game.toBench('missiles', 'line')");
    await p.click(`${W} .go`);
    await p.waitForFunction("game.battle.phase === 'fly'");
    await p.evaluate('game.renderer.setAnimationLoop(null)');
    await p.evaluate('game.run(() => game.battle.readout?.fuel !== undefined && game.battle.readout.distance < 900, 40)');
    const lay = (x, y, size) => p.evaluate(([x, y, size]) => {
      const r = game.battle.readout;
      game.hud.frame({ ...r, target: { ...r.target, x, y, size, behind: false } }, { stick: null }, true);
      const box = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
      const m = document.querySelector('.hud .mark').style; const rad = parseFloat(m.getPropertyValue('--r'));
      return { gauges: box('.hud .gauges'), text: box('.hud .mark span'), clear: m.opacity === '0', mark: { l: x - rad, r: x + rad, t: y - rad, b: y + rad } };
    }, [x, y, size]);
    const over = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
    for (const [x, y, size] of [[640, 360, 20], [640, 670, 30], [200, 660, 40], [150, 600, 90], [1100, 650, 40], [900, 640, 60], [200, 680, 20], [640, 360, 300], [640, 400, 260], [500, 420, 250]]) {
      const { gauges, text, mark, clear } = await lay(x, y, size);
      if (clear) { assert.ok(size > 200, `Marke fehlt bei ${x}/${y}`); continue; }
      assert.ok(!over(gauges, mark), `Marke über den Anzeigen bei ${x}/${y}`);
      assert.ok(!over(gauges, text), `Entfernung über den Anzeigen bei ${x}/${y}`);
      assert.ok(text.b <= 720, `Entfernung aus dem Bild bei ${x}/${y}`);
    }
  }
};
let bad = 0;
await Promise.all(Object.keys(parts).filter((n) => !only || only.includes(n)).map(async (n) => {
  try { await parts[n](); console.log(`✔ ${n}`); } catch (e) { bad++; console.log(`✖ ${n}: ${e.stack?.split('\n').slice(0, 9).join('\n')}`); }
}));
for (const e of errors) { bad++; console.log('✖ SEITENFEHLER', e); }
clearTimeout(stop);
await browser.close();
process.exit(bad ? 1 : 0);
