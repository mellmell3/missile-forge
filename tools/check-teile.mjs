/** Anpassen: Farbe, Muster, Material, Länge mit echter Maus und Touch: node tools/check-teile.mjs [adresse] */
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
const pick = (p, key) => p.click(`[data-option="${key}"]`);
const values = (p) => p.evaluate(() => [...document.querySelectorAll('.stat .value')].map((e) => e.textContent));
/** nichts ragt aus dem Bild, keine Karte schneidet ihren Text ab */
const tidy = (p, where) => p.evaluate(() => {
  const bad = [];
  for (const el of document.querySelectorAll('.pick, .tabs button, .side, .go, .goal small, .stat')) {
    const r = el.getBoundingClientRect();
    if (r.width && (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.top < -1)) bad.push(`${el.className || el.tagName} ragt hinaus`);
  }
  for (const c of document.querySelectorAll('.card')) for (const el of c.children) if (el.scrollWidth > c.clientWidth + 1) bad.push(`${c.textContent} zu breit`);
  const [pick, tabs] = [document.querySelector('.pick'), document.querySelector('.stats')].map((e) => e.getBoundingClientRect());
  if (pick.width && pick.bottom > tabs.top + 1 && pick.right > tabs.left + 1) bad.push('Leiste über den Werten');
  return bad;
}).then((bad) => assert.deepEqual(bad, [], where));

async function mouse() {
  const { p, close } = await open({ viewport: { width: 1280, height: 800 } }, { coins: 1000, owned: FREE });
  const shot = (n) => p.screenshot({ path: `.shots/teile/${n}.png` });
  await tab(p, 'Rumpf'); await p.click('[data-part=body-1]'); await p.waitForTimeout(300);
  const before = await values(p);
  await p.click('[aria-label="Anpassen"]');
  await pick(p, 'color-5'); await p.waitForTimeout(250); await shot('m1-farbe'); await tidy(p, 'Farbe');
  let tank = (await saved(p)).design[2];
  assert.equal(tank.color ?? (await saved(p)).design.find((s) => s.color)?.color, 5);
  assert.deepEqual(await values(p), before, 'Lack ändert keine Werte');
  assert.equal((await saved(p)).design.filter((s) => s.color).length, 1);
  await p.click('.scope button:has-text("Ganze Rakete")');
  assert.ok(await p.isDisabled('.tabs button:has-text("Länge")'));
  await tab(p, 'Muster'); await pick(p, 'wrap-1'); await pick(p, 'wrap-3'); await p.waitForTimeout(250); await shot('m2-muster');
  assert.ok((await saved(p)).design.every((s) => s.wrap === 3 && s.fins.every((f) => f.wrap === 3)));
  // Material: ansehen, dann kaufen
  await p.click('.scope button:first-child');
  await tab(p, 'Material'); await shot('m3-material'); await tidy(p, 'Material');
  await pick(p, 'steel');
  assert.equal((await saved(p)).coins, 1000);
  assert.match(await p.textContent('[data-option=steel]'), /Kaufen/);
  await pick(p, 'steel'); assert.equal((await saved(p)).coins, 1000, 'Doppeltipp kauft nicht');
  await p.waitForTimeout(450); await pick(p, 'steel');
  let now = await saved(p);
  assert.equal(now.coins, 600); assert.deepEqual(now.metals, ['steel']);
  assert.equal(now.design.filter((s) => s.metal === 'steel').length, 1);
  await pick(p, 'carbon'); assert.match(await p.textContent('[data-option=carbon]'), /Noch 600/); await shot('m4-zu-teuer');
  await tab(p, 'Länge');
  assert.equal((await saved(p)).design.filter((s) => s.metal === 'carbon').length, 0, 'angesehenes Material bleibt nicht');
  await pick(p, 'size-5'); await p.waitForTimeout(400); await shot('m5-laenge'); await tidy(p, 'Länge');
  assert.notDeepEqual(await values(p), before);
  now = await saved(p);
  const long = now.design.find((s) => s.size === 5);
  assert.deepEqual({ ...long, fins: 0 }, { id: 'body-1', size: 5, metal: 'steel', color: 5, wrap: 3, fins: 0 });
  // rückgängig nimmt nur den letzten Schritt zurück, das Teil bleibt gewählt
  await p.click('[aria-label="Rückgängig"]');
  assert.ok(!(await saved(p)).design.some((s) => s.size)); assert.ok(await p.isVisible('.scope'));
  await pick(p, 'size-5');
  await p.click('[aria-label="Fertig"]');
  assert.ok(await p.isVisible('[data-part=body-1]'));
  // verschieben und neu laden: alles bleibt
  await p.click('[aria-label="Nach hinten"]');
  const kept = (await saved(p)).design;
  assert.ok(kept.some((s) => s.size === 5 && s.metal === 'steel' && s.color === 5));
  await p.reload(); await p.waitForSelector('#loading', { state: 'detached' });
  assert.deepEqual(await p.evaluate(() => game.save.design), kept);
  // Treffer-Anzeige
  assert.match(await p.textContent('.goal small'), /^1 Treffer nötig/);
  await close();
  return 'Maus: Farbe, Muster, Material kaufen, Länge, rückgängig, neu laden';
}

/** jede Ansicht auf kleinen Bildschirmen */
async function small(name, viewport) {
  const { p, close } = await open({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, { coins: 9000, owned: FREE, metals: ['steel'] });
  await p.evaluate(() => game.build('nose-5 charge-1 body-2[c4] brain-1 body-1 engine-5 | fin-1[c5]@5 wing-4@3'));
  await p.waitForTimeout(500);
  const spot = await p.evaluate(() => { const r = document.querySelector('.weight').getBoundingClientRect(); return { x: r.x, y: r.y }; });
  await p.touchscreen.tap(spot.x, spot.y); await p.waitForTimeout(200);
  await p.screenshot({ path: `.shots/teile/${name}-0.png` }); await tidy(p, `${name} Leiste`);
  await p.tap('[aria-label="Anpassen"]');
  for (const t of ['Farbe', 'Muster', 'Material', 'Länge']) {
    const b = p.locator(`.tabs button:has-text("${t}")`);
    if (await b.isDisabled().catch(() => true)) continue;
    await b.tap(); await p.waitForTimeout(180);
    await p.screenshot({ path: `.shots/teile/${name}-${t}.png` }); await tidy(p, `${name} ${t}`);
  }
  await p.tap('[aria-label="Fertig"]');
  for (const s of ['Spitze', 'Rumpf', 'Flügel', 'Antrieb']) { await tab(p, s); await p.waitForTimeout(80); await tidy(p, `${name} ${s}`); }
  await close();
  return `${name}: alle Ansichten passen`;
}

const stop = setTimeout(() => { console.log('Zeit um'); process.exit(1); }, 28000);
const parts = {
  maus: mouse, hoch: () => small('hoch', { width: 390, height: 844 }), klein: () => small('klein', { width: 375, height: 667 }), quer: () => small('quer', { width: 667, height: 375 })
};
const only = process.env.TEIL ? process.env.TEIL.split(',') : Object.keys(parts);
const done = await Promise.allSettled(only.map((n) => { const t = Date.now(); return parts[n]().then((r) => `${r} (${((Date.now() - t) / 1000).toFixed(0)} s)`); }));
clearTimeout(stop);
for (const d of done) console.log(d.status === 'fulfilled' ? `ok: ${d.value}` : `FEHLER ${d.reason.stack}`);
console.log(errors.length ? `Seitenfehler:\n${errors.join('\n')}` : 'keine Seitenfehler');
process.exit(errors.length || done.some((d) => d.status === 'rejected') ? 1 : 0);
