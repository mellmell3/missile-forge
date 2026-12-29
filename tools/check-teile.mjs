/** Tune: Farbe, Muster, Material, Länge mit echter Maus und Touch: node tools/check-teile.mjs [adresse] */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const url = process.argv[2] ?? process.env.MF ?? 'http://localhost:5183/';
const errors = [];
const FREE = ['nose-1', 'body-1', 'fin-1', 'engine-1'];
const open = async (options, save) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext(options)).newPage();
  p.setDefaultTimeout(6000);
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.addInitScript((s) => { if (!sessionStorage.seen) { sessionStorage.seen = 1; localStorage.setItem('missile-forge', JSON.stringify({ version: 1, sound: false, ...s })); } }, save);
  await p.goto(url);
  await p.waitForSelector('#loading', { state: 'detached', timeout: 25000 });
  return { p, close: () => b.close() };
};
const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('missile-forge')));
const tab = (p, name) => p.click(`.tabs button:has-text("${name}")`);
/** blättert zur anderen Seite, wenn die Möglichkeit dort liegt */
const pick = async (p, key) => {
  if (!(await p.locator(`[data-option="${key}"]`).count())) await p.click('.pages [aria-selected=false]');
  await p.click(`[data-option="${key}"]`);
};
const values = (p) => p.evaluate(() => [...document.querySelectorAll('.stat .value')].map((e) => e.textContent));
/** nichts ragt aus dem Bild, keine Karte schneidet ihren Text ab */
const tidy = (p, where) => p.evaluate(() => {
  const bad = [];
  for (const el of document.querySelectorAll('.pick, .dock, .desk, .catalog, .stage, .tabs button, .side, .go, .goal small, .stat')) {
    const r = el.getBoundingClientRect();
    if (r.width && (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.top < -1)) bad.push(`${el.className || el.tagName} ragt hinaus`);
  }
  for (const c of document.querySelectorAll('.card')) for (const el of c.children) if (el.scrollWidth > c.clientWidth + 1) bad.push(`${c.textContent} zu breit`);
  const boxes = ['.pick', '.dock', '.desk', '.catalog', '.side'].map((n) => [n, document.querySelector(n).getBoundingClientRect()]).filter(([, r]) => r.width);
  boxes.forEach(([a, r], i) => boxes.slice(i + 1).forEach(([b, q]) => { if (r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1) bad.push(`${a} über ${b}`); }));
  for (const el of document.querySelectorAll('.pick .gist, .pick .line, .stage .leg, .stage .figures, .card strong')) if (el.scrollWidth > el.clientWidth + 1 && !el.closest('.card')) bad.push(`${el.className}: ${el.textContent} zu breit`);
  return bad;
}).then((bad) => assert.deepEqual(bad, [], where));

async function mouse() {
  const { p, close } = await open({ viewport: { width: 1280, height: 800 } }, { coins: 1000, owned: FREE, tech: ['a2', 'a4', 'a5'] });
  const shot = (n) => p.screenshot({ path: `.shots/teile/${n}.png` });
  const whole = async () => { if (!(await p.locator('.whole input').count())) await p.click('[data-page=paint]'); await p.click('.whole input'); };
  await tab(p, 'Airframe'); await p.evaluate(() => game.panel.builder.pick({ section: 0 })); await p.dblclick('[data-part=body-1]'); await p.waitForTimeout(300);
  const before = await values(p);
  await pick(p, 'color-5'); await p.waitForTimeout(250); await shot('m1-farbe'); await tidy(p, 'Paint');
  assert.deepEqual((await saved(p)).design.filter((s) => s.color).map((s) => s.color), [5]);
  assert.deepEqual(await values(p), before, 'Lack ändert keine Werte');
  await whole();
  await pick(p, 'wrap-1'); await pick(p, 'wrap-3'); await p.waitForTimeout(250); await shot('m2-muster');
  assert.ok((await saved(p)).design.every((s) => s.wrap === 3 && s.fins.every((f) => f.wrap === 3)));
  // Material: ansehen, dann kaufen
  await whole();
  await pick(p, 'steel');
  assert.equal((await saved(p)).coins, 1000);
  const deal = () => p.textContent('.line[data-deal] > b');
  assert.match(await deal(), /Buy/);
  await pick(p, 'steel'); assert.equal((await saved(p)).coins, 1000, 'Doppeltipp kauft nicht');
  await p.waitForTimeout(450); await pick(p, 'steel');
  let now = await saved(p);
  assert.equal(now.coins, 600); assert.deepEqual(now.metals, ['steel']);
  assert.equal(now.design.filter((s) => s.metal === 'steel').length, 1);
  await pick(p, 'carbon'); assert.match(await deal(), /Need \$/); await shot('m4-zu-teuer');
  await pick(p, 'size-5'); await p.waitForTimeout(400); await shot('m5-laenge'); await tidy(p, 'Length');
  assert.equal((await saved(p)).design.filter((s) => s.metal === 'carbon').length, 0, 'angesehenes Material bleibt nicht');
  assert.notDeepEqual(await values(p), before);
  now = await saved(p);
  const long = now.design.find((s) => s.size === 5);
  assert.deepEqual({ ...long, fins: 0 }, { id: 'body-1', size: 5, metal: 'steel', color: 5, wrap: 3, fins: 0 });
  // rückgängig nimmt nur den letzten Schritt zurück, das Teil bleibt gewählt; wiederholen holt ihn zurück
  await p.click('[aria-label="Undo"]');
  assert.ok(!(await saved(p)).design.some((s) => s.size)); assert.ok(await p.isVisible('.pick'));
  await p.click('[aria-label="Redo"]');
  assert.ok((await saved(p)).design.some((s) => s.size === 5));
  // weniger Treibstoff: leichter, kürzere Reichweite; Schub drosseln: langsamer, weiter
  const num = async (i) => Number((await values(p))[i].replace(/[^\d.]/g, ''));
  const [speed, range] = [await num(0), await num(1)];
  await pick(p, 'fill-2'); assert.ok(await num(1) < range); assert.ok(await num(0) >= speed);
  await pick(p, 'fill-0');
  await p.evaluate(() => game.panel.builder.pick({ section: game.save.design.length - 1 }));
  await pick(p, 'limit-4'); assert.ok(await num(0) < speed); assert.ok(await num(1) > range);
  await pick(p, 'limit-0');
  // Kranz: Anzahl und Winkel
  await p.evaluate(() => { const s = game.save.design.findIndex((x) => x.fins.length); game.panel.builder.pick({ section: s, fin: 0 }); });
  await pick(p, 'count-6'); await p.keyboard.press('e'); await p.waitForTimeout(250); await shot('m6-kranz'); await tidy(p, 'Kranz');
  const ring = (await saved(p)).design.flatMap((s) => s.fins)[0];
  assert.equal(ring.count, 6); assert.ok(ring.turn);
  await p.click('.pick [aria-label="Done"]');
  await p.reload(); await p.waitForSelector('#loading', { state: 'detached' });
  assert.deepEqual(await p.evaluate(() => game.save.design), (await saved(p)).design);
  assert.match(await p.textContent('.goal small'), /^1 hit to sink/);
  for (const s of ['Warhead', 'Airframe', 'Fins', 'Propulsion', 'Staging']) { await tab(p, s); await tidy(p, s); }
  await close();
  return 'Maus: Farbe, Muster, Material kaufen, Länge, Füllung, Schub, Kranz, rückgängig, neu laden';
}

/** Zünder, Zielpunkt, Abwurf, zweite Farbe und Aufschrift; danach neu laden und als Text weitergeben */
async function extras() {
  const { p, close } = await open({ viewport: { width: 1280, height: 720 } }, { coins: 1000, owned: FREE, tech: [] });
  await p.evaluate(() => game.build('nose-1 seek-3 body-2 engine-1 split-1 body-2 engine-1 | fin-1@2.6 fin-1@5.6'));
  const at = (n) => p.evaluate((section) => game.panel.builder.pick({ section }), n);
  const item = (n) => p.evaluate((i) => { const { fins, ...s } = game.save.design[i]; return s; }, n);
  const before = await values(p);
  await at(0); await pick(p, 'fuze-1'); assert.deepEqual(await item(0), { id: 'nose-1', fuze: 1 }); await tidy(p, 'Fuze');
  await pick(p, 'fuze-2'); assert.equal((await item(0)).fuze, 2);
  await at(1); await pick(p, 'aim-2'); assert.equal((await item(1)).aim, 2); await tidy(p, 'Aims at');
  await at(4); await pick(p, 'drop-3'); assert.equal((await item(4)).drop, 3); await tidy(p, 'Drops');
  await p.screenshot({ path: '.shots/teile/x1-abwurf.png' });
  await at(2); await pick(p, 'wrap-2');
  const tint = await p.evaluate(() => [...document.querySelectorAll('[data-option^=tint-]')].map((e) => e.dataset.option));
  assert.ok(tint.length > 4, `zweite Farbe: ${tint}`);
  await pick(p, tint[3]); assert.equal((await item(2)).tint, Number(tint[3].slice(5)));
  await p.click('[aria-label="Next marking"]'); assert.equal((await item(2)).decal, 1);
  await p.click('[aria-label="Lower number"]'); assert.equal((await item(2)).serial, 99);
  await p.click('[aria-label="Higher number"]'); await p.click('[aria-label="Higher number"]'); assert.equal((await item(2)).serial, 2);
  await p.waitForTimeout(300); await tidy(p, 'Marking'); await p.screenshot({ path: '.shots/teile/x2-nummer.png' });
  assert.deepEqual(await values(p), before, 'nichts davon ändert die vier Werte');
  await p.click('[aria-label="Previous marking"]'); await p.click('[aria-label="Previous marking"]');
  assert.equal((await item(2)).decal, 6); assert.equal(await p.locator('[aria-label="Lower number"]').count(), 0);
  // ohne Muster gibt es keine zweite Farbe
  await pick(p, 'wrap-0'); assert.equal((await item(2)).tint, undefined); assert.equal(await p.locator('[data-option^=tint-]').count(), 0);
  const kept = await p.evaluate(() => JSON.stringify(game.save.design));
  await p.reload(); await p.waitForSelector('#loading', { state: 'detached' });
  assert.equal(await p.evaluate(() => JSON.stringify(game.save.design)), kept, 'nach dem Neuladen gleich');
  await close();
  return 'Zünder, Zielpunkt, Abwurf, zweite Farbe, Aufschrift';
}

/** jede Ansicht in den üblichen Fenstergrössen, mit der längsten Rakete */
async function sizes() {
  const { p, close } = await open({ viewport: { width: 1280, height: 720 } }, { coins: 9000, owned: FREE, metals: ['steel'], tech: [] });
  for (const [width, height] of [[1280, 720], [1440, 900], [1920, 1080], [1024, 700]]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => game.build('nose-6 body-1 engine-3 split-1 body-1 engine-4 split-1 body-2 engine-2 | fin-2@2.0 boost-1@5.0 fin-1@5.8'));
    // jede Teilesorte einmal
    const spots = await p.evaluate(() => { const seen = new Set(); return game.save.design.flatMap((s, section) => [[s.id, { section }], ...s.fins.map((f, fin) => [f.id, { section, fin }])]).filter(([id]) => !seen.has(id) && seen.add(id)).map(([, s]) => JSON.stringify(s)); });
    assert.ok(spots.length > 6, spots.join());
    for (const at of spots) {
      await p.evaluate(`game.panel.builder.pick(${at})`); await p.waitForTimeout(80);
      assert.ok(await p.isVisible('.pick'), `${at} ist gewählt`);
      await tidy(p, `${width} ${at}`);
      const other = p.locator('.pages [aria-selected=false]');
      if (await other.count()) { await other.click(); await p.waitForTimeout(40); await tidy(p, `${width} ${at}, andere Seite`); }
    }
    await p.screenshot({ path: `.shots/teile/g-${width}.png` });
  }
  await close();
  return 'alle Fenstergrössen passen';
}

const stop = setTimeout(() => { console.log('Zeit um'); process.exit(1); }, 28000);
const parts = { maus: mouse, extras, groessen: sizes };
const only = process.env.TEIL ? process.env.TEIL.split(',') : Object.keys(parts);
const done = await Promise.allSettled(only.map((n) => { const t = Date.now(); return parts[n]().then((r) => `${r} (${((Date.now() - t) / 1000).toFixed(0)} s)`); }));
clearTimeout(stop);
for (const d of done) console.log(d.status === 'fulfilled' ? `ok: ${d.value}` : `FEHLER ${d.reason.stack}`);
console.log(errors.length ? `Seitenfehler:\n${errors.join('\n')}` : 'keine Seitenfehler');
process.exit(errors.length || done.some((d) => d.status === 'rejected') ? 1 : 0);
