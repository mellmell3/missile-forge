/** Baukasten mit echter Maus und echten Touch-Ereignissen: node tools/check-bau.mjs [adresse] */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const url = process.argv[2] ?? process.env.MF ?? 'http://localhost:5183/';
const errors = [];
const ALL = ['nose-1', 'nose-2', 'nose-3', 'nose-4', 'nose-5', 'nose-6', 'body-1', 'body-2', 'body-3', 'charge-1', 'charge-2', 'charge-3', 'brain-1', 'ballast-1', 'fin-1', 'fin-2', 'fin-3', 'wing-1', 'wing-2', 'wing-3', 'wing-4', 'wing-5', 'engine-1', 'engine-2', 'engine-3', 'engine-4', 'engine-5'];
const open = async (options, save) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const context = await b.newContext(options);
  const p = await context.newPage();
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // nur beim ersten Laden setzen
  await p.addInitScript((s) => { if (!sessionStorage.seen) { sessionStorage.seen = 1; localStorage.setItem('missile-forge', JSON.stringify({ version: 1, sound: false, ...s })); } }, save);
  await p.goto(url);
  await p.waitForSelector('#loading', { state: 'detached', timeout: 25000 });
  return { p, close: () => b.close() };
};
const design = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('missile-forge')).design);
const stack = async (p) => (await design(p)).map((s) => s.id).join(' ');
const fins = async (p) => (await design(p)).flatMap((s) => s.fins.map((f) => f.id)).join(' ');
/** Zeichen für Schwerpunkt und Druckpunkt: liegen auf der Raketenachse */
const point = (p, name) => p.evaluate((n) => { const r = document.querySelector(n).getBoundingClientRect(); return { x: r.x, y: r.y }; }, name);
const middle = async (p, sel) => { const r = await p.locator(sel).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
const tab = (p, name) => p.click(`.tabs button:has-text("${name}")`);
const old = { coins: 4504, owned: ALL, loadout: { nose: 'nose-1', body: 'body-1', wings: 'wings-1', engine: 'engine-1' } };

async function mouse() {
  const { p, close } = await open({ viewport: { width: 1280, height: 800 } }, old);
  const drag = async (a, b, snap) => {
    await p.mouse.move(a.x, a.y); await p.mouse.down();
    for (let i = 1; i <= 12; i++) { await p.mouse.move(a.x + ((b.x - a.x) * i) / 12, a.y + ((b.y - a.y) * i) / 12); await p.waitForTimeout(16); }
    // die Ansicht dreht zur Seite, danach liegt alles still
    await p.waitForTimeout(350);
    if (snap) await p.screenshot({ path: `.shots/bau/${snap}.png` });
    await p.mouse.up(); await p.waitForTimeout(450);
  };
  await p.screenshot({ path: '.shots/bau/m0.png' });
  await tab(p, 'Airframe');
  const axis = await point(p, '.weight');
  await drag(await middle(p, '[data-part=charge-2]'), { x: axis.x - 40, y: axis.y + 6 }, 'm1-einrasten');
  assert.match(await stack(p), /charge-2/);
  assert.equal((await stack(p)).split(' ').length, 6);
  // weg von der Rakete loslassen: nichts passiert
  await drag(await middle(p, '[data-part=body-1]'), { x: axis.x, y: 130 }, 'm2-lose');
  assert.equal((await stack(p)).split(' ').length, 6);
  // rückgängig
  await p.click('[aria-label="Undo"]');
  assert.equal(await stack(p), 'nose-1 body-1 body-1 body-1 engine-1');
  // Teil aus der Rakete ziehen und wegwerfen
  await p.waitForTimeout(500);
  const mid = await point(p, '.weight');
  await drag(mid, { x: mid.x, y: mid.y + 260 }, 'm3-abnehmen');
  assert.equal(await stack(p), 'nose-1 body-1 body-1 engine-1');
  // antippen steckt an, dann mit der Leiste und den Tasten verschieben
  await p.click('[data-part=charge-1]'); await p.waitForTimeout(400);
  assert.equal(await stack(p), 'nose-1 charge-1 body-1 body-1 engine-1');
  await p.screenshot({ path: '.shots/bau/m4-gewaehlt.png' });
  await p.click('.pick [aria-label="Move aft"]');
  assert.equal(await stack(p), 'nose-1 body-1 charge-1 body-1 engine-1');
  assert.ok(await p.isVisible('.pick'));
  await p.keyboard.press('Delete');
  assert.equal(await stack(p), 'nose-1 body-1 body-1 engine-1');
  // zu kurz für Delta und Ruder: bleibt, wie es ist
  await tab(p, 'Fins');
  await p.click('[data-part=wing-2]');
  assert.equal(await p.textContent('.toast'), 'No room on the airframe');
  await tab(p, 'Airframe');
  await p.click('[data-part=body-2]');
  await tab(p, 'Fins');
  await p.click('[data-part=wing-2]'); await p.waitForTimeout(400);
  assert.equal(await fins(p), 'wing-2 fin-1');
  const word = () => p.textContent('.balance b');
  for (let i = 0; i < 14 && (await p.isEnabled('.pick [aria-label="Move forward"]')); i++) await p.click('.pick [aria-label="Move forward"]');
  assert.equal(await word(), 'unstable');
  await p.screenshot({ path: '.shots/bau/m5-zappelt.png' });
  // ohne Spitze kein Start
  await p.click('[aria-label="Remove"]');
  await tab(p, 'Warhead');
  await p.click('[data-part=nose-1]'); await p.waitForTimeout(300);
  await p.click('[aria-label="Remove"]'); await p.waitForTimeout(300);
  assert.equal(await p.textContent('.workshop .go'), 'No warhead');
  assert.ok(await p.isDisabled('.workshop .go'));
  await p.reload(); await p.waitForSelector('#loading', { state: 'detached' });
  assert.equal(await p.textContent('.workshop .go'), 'No warhead', 'Unfertiges bleibt nach dem Neuladen');
  await p.click('[data-part=nose-4]'); await p.waitForTimeout(500);
  assert.ok(await p.isEnabled('.workshop .go'));
  await p.screenshot({ path: '.shots/bau/m6.png' });
  await close();
  return 'Maus: ziehen, abnehmen, antippen, verschieben, rückgängig, unfertig';
}

async function finger() {
  const { p, close } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, { ...old, loadout: { nose: 'nose-4', body: 'body-3', wings: 'wings-3', engine: 'engine-3' } });
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const swipe = async (a, b, snap) => {
    await touch('touchStart', a.x, a.y);
    for (let i = 1; i <= 14; i++) { await touch('touchMove', a.x + ((b.x - a.x) * i) / 14, a.y + ((b.y - a.y) * i) / 14); await p.waitForTimeout(16); }
    await p.waitForTimeout(350);
    if (snap) await p.screenshot({ path: `.shots/bau/${snap}.png` });
    await touch('touchEnd'); await p.waitForTimeout(450);
  };
  assert.equal(await stack(p).catch(() => ''), '', 'erst beim Bauen gespeichert');
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('missile-forge-1.2')).coins), 4504);
  await p.screenshot({ path: '.shots/bau/f0.png' });
  // längs wischen dreht nur
  const at = await point(p, '.weight');
  await swipe(at, { x: at.x + 90, y: at.y + 4 });
  assert.ok(await p.evaluate(() => !JSON.parse(localStorage.getItem('missile-forge')).design), 'Drehen baut nichts um');
  // zurückdrehen, dann den grossen Tank quer herausziehen
  await swipe({ x: at.x + 90, y: at.y + 4 }, at);
  const now = await point(p, '.weight');
  await p.screenshot({ path: '.shots/bau/f1-vorher.png' });
  await swipe(now, { x: now.x, y: now.y + 170 }, 'f1-abnehmen');
  assert.equal(await stack(p), 'nose-4 body-2 engine-3');
  // Reihe blättern, dann ein Teil nach oben ziehen
  await tab(p, 'Airframe');
  const card = await middle(p, '[data-part=body-3]');
  await swipe(card, { x: card.x - 160, y: card.y });
  assert.ok(await p.evaluate(() => document.querySelector('.cards').scrollLeft > 60), 'Reihe blättert');
  assert.equal((await stack(p)).split(' ').length, 3);
  // Zeichen sind weg, wenn etwas fehlt: Mitte des Bildes nehmen; das Teil schwebt über dem Finger
  await swipe(await middle(p, '[data-part=charge-2]'), { x: 195, y: 245 }, 'f2-einrasten');
  assert.match(await stack(p), /charge-2/);
  await p.screenshot({ path: '.shots/bau/f3.png' });
  await close();
  return 'Finger: drehen, abnehmen, blättern, einrasten';
}

async function wide() {
  const { p, close } = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, { ...old, loadout: { nose: 'nose-2', body: 'body-2', wings: 'wings-2', engine: 'engine-2' } });
  await tab(p, 'Airframe');
  await p.tap('[data-part=charge-1]'); await p.waitForTimeout(500);
  await p.screenshot({ path: '.shots/bau/w1.png' });
  assert.match(await stack(p), /charge-1/);
  // quer liegt die Rakete links: seitlich aus der Reihe ziehen
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const swipe = async (a, b) => {
    await touch('touchStart', a.x, a.y);
    for (let i = 1; i <= 20; i++) { await touch('touchMove', a.x + ((b.x - a.x) * i) / 20, a.y + ((b.y - a.y) * i) / 20); await p.waitForTimeout(16); }
    await p.waitForTimeout(350); await p.screenshot({ path: '.shots/bau/w2-seitlich.png' });
    await touch('touchEnd'); await p.waitForTimeout(450);
  };
  assert.match(await stack(p), /^nose-2 charge-1 body-2 body-2 engine-2$/);
  await p.click('[aria-label="Remove"]');
  await swipe(await middle(p, '[data-part=body-1]'), { x: 225, y: 265 });
  assert.equal((await stack(p)).split(' ').filter((s) => s === 'body-1').length, 1, await stack(p));
  await tab(p, 'Warhead');
  await swipe(await middle(p, '[data-part=nose-3]'), { x: 60, y: 260 });
  assert.match(await stack(p), /^nose-3 /);
  for (const shelf of ['Fins', 'Propulsion']) { await tab(p, shelf); await p.waitForTimeout(100); await p.screenshot({ path: `.shots/bau/w-${shelf}.png` }); }
  await close();
  return 'Querformat: antippen und seitlich ziehen';
}

/** Unter dem Zeiger liegt genau das Teil, das man bekommt; danach alles abnehmen und neu bauen */
async function exact() {
  const { p, close } = await open({ viewport: { width: 1280, height: 800 } }, old);
  const names = ['nose-2', 'charge-2', 'body-1', 'brain-1', 'body-2', 'engine-2'];
  /** Mitte eines Teils im Bild, aus der Szene gerechnet */
  const at = (id) => p.evaluate(async (n) => {
    const { scene, camera } = game.workshop;
    let g = null;
    scene.traverse((o) => { if (o.name === n && o.children.length) g = o; });
    const v = g.localToWorld(g.position.clone().set(0, 0, game.part(n).length / 2)).project(camera);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight };
  }, id);
  const pull = async (a, b) => { await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(a.x, a.y + 30, { steps: 3 }); await p.mouse.move(b.x, b.y, { steps: 8 }); await p.waitForTimeout(260); await p.mouse.up(); await p.waitForTimeout(120); };
  let count = 0;
  for (const turn of [0, 90, -110]) {
    await p.evaluate(() => game.build('nose-2 charge-2 body-1 brain-1 body-2 engine-2 | fin-1@4.9'));
    if (turn) { await p.mouse.move(450, 640); await p.mouse.down(); await p.mouse.move(450 + turn, 640, { steps: 8 }); await p.mouse.up(); }
    await p.waitForTimeout(900);
    await p.screenshot({ path: `.shots/bau/e${turn}.png` });
    const points = {};
    for (const n of names) points[n] = await at(n);
    for (const n of names) {
      const spot = await p.evaluate(({ x, y }) => { const s = game.workshop.touch(x, y).spot; return s && game.save.design[s.section].id; }, points[n]);
      assert.equal(spot, n, `Drehung ${turn}: ${n} angefasst, ${spot} bekommen`);
      count++;
    }
    // eins davon wirklich herausziehen
    const n = { 0: 'body-1', 90: 'charge-2', '-110': 'body-2' }[turn];
    await pull(points[n], { x: 450, y: 700 });
    assert.equal(await stack(p), names.filter((q) => q !== n).join(' '), `Drehung ${turn}`);
  }
  // alles weg, neu laden, in wirrer Reihenfolge neu bauen
  for (let i = 0; i < 9 && (await design(p)).length; i++) {
    await p.evaluate(() => { const c = document.querySelector('.pick'); return c.hidden; });
    const first = (await design(p))[0].id;
    await p.waitForTimeout(350);
    await pull(await at(first), { x: 450, y: 720 });
  }
  assert.equal((await design(p)).length, 0);
  await p.screenshot({ path: '.shots/bau/e-leer.png' });
  await p.reload(); await p.waitForSelector('#loading', { state: 'detached' });
  assert.equal((await design(p)).length, 0, 'leer bleibt leer');
  assert.ok(await p.isDisabled('.workshop .go'));
  const from = async (shelf, id, x, y) => { await tab(p, shelf); const c = await middle(p, `[data-part=${id}]`); await pull(c, { x, y }); };
  await tab(p, 'Fins'); await p.click('[data-part=fin-1]');
  assert.equal(await p.textContent('.toast'), 'No room on the airframe');
  await from('Propulsion', 'engine-2', 450, 400); assert.equal(await stack(p), 'engine-2');
  await from('Airframe', 'body-2', 450, 400); assert.equal(await stack(p), 'body-2 engine-2');
  await from('Fins', 'fin-2', 520, 420); assert.equal(await fins(p), 'fin-2');
  await from('Warhead', 'nose-2', 300, 400); assert.equal(await stack(p), 'nose-2 body-2 engine-2');
  assert.ok(await p.isEnabled('.workshop .go'));
  await p.waitForTimeout(500);
  const marks = await p.evaluate(() => JSON.stringify([game.workshop.marks(), game.workshop.scale, game.workshop.camera.position]));
  assert.ok(!/null|NaN/.test(marks), marks);
  await p.screenshot({ path: '.shots/bau/e-neu.png' });
  // Tank S antippen und gleich wieder wegwerfen: alles wie vorher
  await p.evaluate(() => game.build('1111'));
  const before = JSON.stringify(await p.evaluate(() => game.save.design));
  await tab(p, 'Airframe'); await p.click('[data-part=body-1]'); await p.click('[aria-label="Remove"]');
  assert.equal(JSON.stringify(await design(p)), before);
  await close();
  return `Anfassen: ${count} Teile bei drei Drehungen, von null gebaut`;
}

const stop = setTimeout(() => { console.log('Zeit um'); process.exit(1); }, 45000);
const done = await Promise.allSettled((process.env.TEIL ?? 'maus,finger,breit,genau').split(',').map((n) => ({ maus: mouse, finger, breit: wide, genau: exact })[n]()));
clearTimeout(stop);
for (const d of done) console.log(d.status === 'fulfilled' ? `ok: ${d.value}` : `FEHLER ${d.reason.stack}`);
console.log(errors.length ? `Seitenfehler:\n${errors.join('\n')}` : 'keine Seitenfehler');
process.exit(errors.length || done.some((d) => d.status === 'rejected') ? 1 : 0);
