/** Schmale Fenster: nichts liegt übereinander. TEIL=1024x768 tools/ohne tools/check-eng.mjs */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { ruhe } from './warten.mjs';
const [w, h] = (process.env.TEIL ?? '1024x768').split('x').map(Number);
const errors = [];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); process.exitCode = 1; void b.close(); }, 27000);
const p = await b.newPage({ viewport: { width: w, height: h } });
p.setDefaultTimeout(6000);
p.on('pageerror', (e) => errors.push(e.stack));
p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
/** sichtbare Kästen zu einem Selektor: [links, oben, rechts, unten] */
const boxes = (sel) => p.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }), sel);
const meet = (a, c) => a.some((x) => c.some((y) => Math.min(x[2], y[2]) - Math.max(x[0], y[0]) > 0.5 && Math.min(x[3], y[3]) - Math.max(x[1], y[1]) > 0.5));
try {
  await p.goto(`${process.env.MF ?? 'http://localhost:5183/'}?base&test`);
  await p.waitForFunction('window.game');
  await p.waitForSelector('#loading', { state: 'detached' });
  // Werkbank: In der Werkzeugleiste steht die Beschriftung nicht auf dem Wert, die Leiste ragt nicht ins Regal
  await p.evaluate("game.enterDoor('bench')"); await ruhe(p);
  const shop = '.workshop:not([hidden])';
  const stacked = await p.evaluate((s) => [...document.querySelectorAll(`${s} .dock .wide`)].filter((e) => {
    // die Schrift läuft aus ihrem Feld (dann liegt sie auf dem Wert daneben) oder die Felder selbst liegen übereinander
    const label = e.querySelector('span:not(.icon)');
    const a = label.getBoundingClientRect(), v = e.querySelector('b').getBoundingClientRect();
    return label.scrollWidth > label.clientWidth + 1 || (Math.min(a.right, v.right) - Math.max(a.left, v.left) > 0.5 && Math.min(a.bottom, v.bottom) - Math.max(a.top, v.top) > 1.5);
  }).length, shop);
  assert.equal((await boxes(`${shop} .dock .wide`)).length, 5, 'Werkzeugleiste');
  assert.equal(stacked, 0, 'Werkzeugleiste: Beschriftung liegt auf dem Wert');
  assert.ok(!meet(await boxes(`${shop} .dock`), [...(await boxes(`${shop} .catalog`)), ...(await boxes(`${shop} .side`))]), 'Werkzeugleiste ragt ins Regal oder in die Seite');
  // Flight line: Der Auftragszettel verdeckt die Reiter nicht, auch mit langem Text
  await p.evaluate("game.toBase(); game.enterDoor('line')"); await ruhe(p);
  assert.equal((await boxes('.poster .memo')).length, 1, 'Auftragszettel');
  assert.equal((await boxes('.poster .realm button')).length, 3, 'Reiter');
  for (const text of [null, 'missiles under 12,500 lb']) {
    if (text) await p.evaluate((t) => { document.querySelector('.poster .memo span').textContent = t; }, text);
    assert.ok(!meet(await boxes('.poster .memo'), await boxes('.poster .realm button')), `Auftragszettel verdeckt die Reiter (${text ?? 'kurz'})`);
  }
  assert.equal((await boxes(`${shop} .fleet`)).length, 1, 'Flugzeugwahl');
  // Startplatz: kein leerer Rahmen, wo sonst das Flugzeug steht
  await p.evaluate("game.toBase(); game.enterDoor('pad')"); await ruhe(p);
  assert.equal((await boxes(`${shop} .fleet`)).length, 0, 'leerer Rahmen am Startplatz');
  // Raketenstart: Die Tastenzeile ragt weder in die Anzeige noch in die Stufen
  await p.locator(`${shop} .go`).click(); await p.waitForSelector('.ascent .keys'); await ruhe(p);
  assert.equal((await boxes('.ascent .keys')).length, 1, 'Tastenzeile');
  assert.ok(!meet(await boxes('.ascent .keys'), [...(await boxes('.ascent .numbers')), ...(await boxes('.ascent .burns')), ...(await boxes('.ascent .dial'))]), 'Tastenzeile ragt in Anzeige oder Stufen');
  console.log(`ok ${w}×${h}: Werkzeugleiste, Auftragszettel, Startplatz, Tastenzeile`);
} catch (e) {
  console.log('FEHLER', `${w}×${h}`, e.message.slice(0, 600));
  process.exitCode = 1;
} finally {
  clearTimeout(stop);
  await b.close();
}
console.log(errors.length ? errors.slice(0, 4).join('\n') : 'keine Seitenfehler');
if (errors.length) process.exitCode = 1;
