/** Windkanal: ein und aus, pendeln, kippen, abreissen, festhalten: TEIL=pendeln,kippen,bruch,griff node tools/check-tunnel.mjs */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { frist, ruhe } from './warten.mjs';
const only = process.env.TEIL?.split(',');
const errors = [];
const open = async (width = 1440, height = 900) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width, height } });
  p.setDefaultTimeout(frist(6000));
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(process.env.MF ?? 'http://localhost:5183/', { timeout: frist(25000) });
  await p.waitForFunction('window.game', null, { timeout: frist(25000) });
  await p.waitForSelector('#loading', { state: 'detached', timeout: frist(25000) });
  /** Zustand des Kanals; null = aus */
  const air = () => p.evaluate(() => {
    const a = game.workshop.air;
    return a && { goal: a.goal, wind: a.wind, deg: (a.angle * 180) / Math.PI, drag: a.drag, torn: a.torn, cruise: a.model.cruise };
  });
  const build = async (text) => { await p.evaluate((t) => game.build(t), text); await ruhe(p, 400); };
  /** warten, bis es stimmt */
  const until = async (test, what, max = 6000) => {
    const end = Date.now() + frist(max);
    let a;
    while (Date.now() < end) { if (test((a = await air()))) return a; await p.waitForTimeout(60); }
    assert.fail(`${what}: ${JSON.stringify(a)}`);
  };
  const button = p.locator('[data-wind]:visible');
  return { p, air, build, until, button, close: () => b.close() };
};
const PARTS = {
  /** mit Flossen kommt sie nach jedem Stoss zurück; Regler, Tasten, Knöpfe */
  async pendeln() {
    const { p, air, build, until, button, close } = await open();
    await build('nose-2 body-2 engine-2 | fin-2@3.9');
    assert.equal(await air(), null);
    assert.equal(await p.locator('.gale:visible').count(), 0);
    await button.click();
    const run = await until((a) => a && a.wind === a.cruise, 'Wind auf eigenem Tempo');
    assert.ok(Math.abs(run.deg) < 4, `steht ruhig: ${run.deg}`);
    // Schreiber und Werkzeugleiste liegen frei
    const [gale, dock, side] = await Promise.all(['.gale:visible', '.dock:visible', '.side:visible'].map((s) => p.locator(s).boundingBox()));
    assert.ok(gale.y + gale.height <= dock.y && gale.x + gale.width <= side.x, JSON.stringify({ gale, dock, side }));
    await p.keyboard.press('g');
    await until((a) => a.deg > 12, 'Stoss');
    await until((a) => Math.abs(a.deg) < 4, 'kommt zurück');
    // Regler: mehr Wind, mehr Widerstand
    await p.locator('.gale:visible input').evaluate((s) => { s.value = '520'; s.dispatchEvent(new Event('input')); });
    const fast = await until((a) => a.wind === 520, 'Regler');
    assert.ok(fast.drag > run.drag * 3, `${run.drag} ${fast.drag}`);
    assert.match(await p.locator('.gale:visible').innerText(), /1,011 kn · Mach 1\.5/);
    await p.click('.gale:visible button:has-text("Own speed")');
    await until((a) => a.goal === a.cruise, 'eigenes Tempo');
    await p.keyboard.press('w');
    assert.equal(await air(), null);
    assert.equal(await p.locator('.gale:visible').count(), 0);
    await close();
    return `${run.wind} m/s, ${Math.round(run.drag)} N`;
  },
  /** ohne Flossen schlägt sie an den Anschlag, einseitig steht sie schief */
  async kippen() {
    const { p, air, build, until, button, close } = await open();
    await build('nose-2 body-2 body-2 engine-2');
    await button.click();
    await until((a) => a && Math.abs(a.deg) > 49.5, 'kippt um');
    // Flossen dran, und sie richtet sich auf, ohne den Kanal auszuschalten
    await build('nose-2 body-2 engine-2 | fin-2@3.9');
    await until((a) => a && Math.abs(a.deg) < 4, 'mit Flossen richtet sie sich auf');
    await build('nose-2 body-2 body-2 engine-2 | fin-2@5.8 arm-2[p1,n1,t90](nose-14+body-2+engine-1)@2.2');
    // schwingt zuerst aus: schief heisst länger als ein halber Schwung auf derselben Seite
    let held = 0;
    const one = await until((a) => (held = a && a.deg > 5 ? held + 1 : 0) > 25, 'einseitig hält schief', 9000);
    await close();
    return `einseitig ${one.deg.toFixed(1)}°`;
  },
  /** zu weicher Bau: Etwas reisst ab, fliegt weg und kommt zurück */
  async bruch() {
    const { p, build, until, button, close } = await open();
    await build(process.env.PLAN ?? 'nose-2 body-2 body-2 engine-2 | fin-2@5.8 arm-2[p1](nose-14+body-2+body-2+engine-1)@2.2');
    await button.click();
    await until((a) => a && a.wind === a.cruise, 'Wind');
    await p.locator('.gale:visible input').evaluate((s) => { s.value = '620'; s.dispatchEvent(new Event('input')); });
    await until((a) => a.wind > 500 || a.torn, 'mehr Wind');
    for (let i = 0; i < 3 && !(await p.evaluate('game.workshop.air.torn')); i++) { await p.keyboard.press('g'); await p.waitForFunction('game.workshop.air.torn', null, { timeout: frist(500) }).catch(() => {}); }
    await until((a) => a.torn, 'reisst ab', 2500);
    assert.match(await p.locator('.toast:visible').innerText(), /Tore off/);
    await until((a) => !a.torn, 'kommt zurück', 7000);
    await close();
    return 'ab und wieder dran';
  },
  /** festhalten an beiden Enden, Teil in der Hand, auseinandergezogen, andere Werkbank */
  async griff() {
    const { p, air, build, until, button, close } = await open();
    await build('nose-2 body-2 engine-2 | fin-2@3.9');
    await button.click();
    await until((a) => a && a.wind === a.cruise, 'Wind');
    const w = await p.evaluate('game.workshop.marks().weight');
    const pull = async (dx, test, what) => {
      await p.mouse.move(w.x + dx, w.y); await p.mouse.down(); await p.mouse.move(w.x + dx, w.y - 70, { steps: 5 });
      const a = await until(test, what);
      await p.mouse.up();
      return a.deg;
    };
    const nose = await pull(-190, (a) => a.deg > 15, 'Nase hoch');
    await until((a) => Math.abs(a.deg) < 4, 'losgelassen');
    const tail = await pull(170, (a) => a.deg < -15, 'Heck hoch');
    // nichts abgebaut
    assert.equal(await p.evaluate('game.save.design.length'), 3);
    await until((a) => Math.abs(a.deg) < 4, 'wieder ruhig');
    // Teil in der Hand: Die Rakete steht still, damit man stecken kann
    await p.click('.tabs button:has-text("Airframe"):visible'); await p.click('[data-part="body-2"]:visible');
    await p.mouse.move(700, 620, { steps: 3 }); await p.waitForTimeout(500);
    await p.keyboard.press('g'); await p.waitForTimeout(250);
    assert.ok(Math.abs((await air()).deg) < 1.5, 'steht still');
    await p.keyboard.press('Escape');
    // auseinandergezogen = aus
    await p.keyboard.press('v'); await ruhe(p);
    assert.equal(await air(), null); assert.equal(await p.locator('.gale:visible').count(), 0);
    await p.keyboard.press('v'); await ruhe(p);
    await p.keyboard.press('w'); await until((a) => a, 'wieder an');
    await p.evaluate("game.swapBench('protos')"); await ruhe(p);
    assert.equal(await air(), null); assert.equal(await p.locator('.gale:visible').count(), 0);
    await close();
    return `Nase ${nose.toFixed(0)}°, Heck ${tail.toFixed(0)}°`;
  }
};
let bad = 0;
for (const [name, run] of Object.entries(PARTS)) {
  if (only && !only.includes(name)) continue;
  try { console.log('✔', `${name}: ${await run()}`); } catch (e) { bad++; console.log('✖', `${name}: ${e.stack}`); }
}
if (errors.length) { bad++; console.log('SEITENFEHLER', errors.slice(0, 5).join('\n')); }
process.exit(bad ? 1 : 0);
