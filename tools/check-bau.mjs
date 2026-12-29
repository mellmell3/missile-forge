/** Baukasten mit echter Maus und echten Touch-Ereignissen: node tools/check-bau.mjs [adresse] */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const url = process.argv[2] ?? process.env.MF ?? 'http://localhost:5183/';
const errors = [];
const ALL = ['nose-1', 'nose-2', 'nose-3', 'nose-4', 'nose-5', 'nose-6', 'body-1', 'body-2', 'body-3', 'charge-1', 'charge-2', 'charge-3', 'brain-1', 'ballast-1', 'fin-1', 'fin-2', 'fin-3', 'wing-1', 'wing-2', 'wing-3', 'wing-4', 'wing-5', 'engine-1', 'engine-2', 'engine-3', 'engine-4', 'engine-5', 'split-1', 'split-2', 'boost-1', 'boost-2', 'pod-1'];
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
const middle = async (p, sel) => { const r = await p.locator(sel).filter({ visible: true }).first().boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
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
  // weg von der Rakete loslassen: Es schwebt dort, die Rakete bleibt gleich
  await drag(await middle(p, '[data-part=body-1]'), { x: axis.x, y: 130 }, 'm2-lose');
  assert.equal((await stack(p)).split(' ').length, 6);
  assert.equal(await p.evaluate(() => game.panel.builder.strays.length), 1);
  // rückgängig: erst das lose Teil, dann das angesteckte
  await p.click('[aria-label="Undo"]');
  assert.equal(await p.evaluate(() => game.panel.builder.strays.length), 0);
  await p.click('[aria-label="Undo"]');
  assert.equal(await stack(p), 'nose-1 body-1 body-1 body-1 engine-1');
  // Teil aus der Rakete ziehen, dann das lose wegräumen
  await p.waitForTimeout(500);
  const mid = await point(p, '.weight');
  await drag(mid, { x: mid.x, y: mid.y + 260 }, 'm3-abnehmen');
  assert.equal(await stack(p), 'nose-1 body-1 body-1 engine-1');
  await p.click('.spares:visible');
  assert.equal(await p.evaluate(() => game.panel.builder.strays.length), 0);
  // ein Klick: Das Teil klebt am Zeiger, die Nähte leuchten, Esc legt es zurück
  const glue = await middle(p, '[data-part=charge-1]');
  await p.mouse.click(glue.x, glue.y); await p.mouse.move(mid.x, 130, { steps: 5 }); await p.waitForTimeout(150);
  assert.equal(await p.evaluate(() => game.panel.builder.sticky), true);
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => game.panel.builder.holding), false);
  assert.equal(await p.evaluate(() => game.panel.builder.strays.length), 0);
  assert.equal(await stack(p), 'nose-1 body-1 body-1 engine-1');
  // ein zweiter Klick auf die Rakete steckt es an
  await p.mouse.click(glue.x, glue.y); await p.mouse.move(mid.x, mid.y, { steps: 10 }); await p.waitForTimeout(350); await p.mouse.click(mid.x, mid.y); await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => game.panel.builder.holding), false);
  assert.match(await stack(p), /charge-1/);
  await p.click('[aria-label="Undo"]');
  // Doppelklick steckt gleich hinter das gewählte Teil, dann mit der Leiste und den Tasten verschieben
  await p.evaluate(() => game.panel.builder.pick({ section: 0 }));
  await p.dblclick('[data-part=charge-1]'); await p.waitForTimeout(400);
  assert.equal(await stack(p), 'nose-1 charge-1 body-1 body-1 engine-1');
  await p.screenshot({ path: '.shots/bau/m4-gewaehlt.png' });
  await p.click('.pick [aria-label="Move aft"]');
  assert.equal(await stack(p), 'nose-1 body-1 charge-1 body-1 engine-1');
  assert.ok(await p.isVisible('.pick'));
  await p.keyboard.press('Delete');
  assert.equal(await stack(p), 'nose-1 body-1 body-1 engine-1');
  // zu kurz für Delta und Ruder: bleibt, wie es ist
  await tab(p, 'Fins');
  await p.dblclick('[data-part=wing-2]');
  assert.equal(await p.textContent('.toast'), 'No room on the airframe');
  await tab(p, 'Airframe');
  await p.evaluate(() => game.panel.builder.pick({ section: 0 }));
  await p.dblclick('[data-part=body-2]');
  await tab(p, 'Fins');
  await p.dblclick('[data-part=wing-2]'); await p.waitForTimeout(400);
  assert.equal(await fins(p), 'wing-2 fin-1');
  const word = () => p.textContent('.balance b');
  for (let i = 0; i < 14 && (await p.isEnabled('.pick [aria-label="Move forward"]')); i++) await p.click('.pick [aria-label="Move forward"]');
  assert.match(await word(), /^stability [-−]/);
  await p.screenshot({ path: '.shots/bau/m5-zappelt.png' });
  // auch ohne Spitze darf man starten: selber schuld
  await p.click('[aria-label="Remove"]');
  await tab(p, 'Warhead');
  await p.dblclick('[data-part=nose-1]'); await p.waitForTimeout(300);
  await p.click('[aria-label="Remove"]'); await p.waitForTimeout(300);
  assert.match(await stack(p), /^body/);
  assert.ok(await p.isEnabled('.workshop .go'));
  await p.reload(); await p.waitForSelector('#loading', { state: 'detached' });
  assert.match(await stack(p), /^body/, 'Unfertiges bleibt nach dem Neuladen');
  await p.dblclick('[data-part=nose-4]'); await p.waitForTimeout(500);
  assert.ok(await p.isEnabled('.workshop .go'));
  await p.screenshot({ path: '.shots/bau/m6.png' });
  await close();
  return 'Maus: ziehen, abnehmen, antippen, verschieben, rückgängig, unfertig';
}

/** Teile drehen, kippen, umkehren und lose liegen lassen */
async function loses() {
  const { p, close } = await open({ viewport: { width: 1440, height: 900 } }, old);
  const lay = () => p.evaluate(() => game.panel.builder.strays.map(({ what, at, tilt }) => ({ what: what[0] ?? what, at, tilt })));
  const press = async (...keys) => { for (const k of keys) await p.keyboard.press(k); await p.waitForTimeout(60); };
  const wait = () => p.waitForTimeout(450);
  await tab(p, 'Airframe');
  const mid = await point(p, '.weight');
  // Klick auf die Karte, Klick daneben: Das Teil bleibt schweben, gekippt wie in der Hand
  const card = await middle(p, '[data-part=body-1]');
  await p.mouse.click(card.x, card.y); await p.mouse.move(mid.x - 120, 190, { steps: 6 }); await wait();
  assert.ok(await p.isVisible('.inhand:visible'));
  await press('w', 'w', 'e'); await p.waitForTimeout(300);
  await p.screenshot({ path: '.shots/bau/l1-hand.png' });
  await p.mouse.click(mid.x - 120, 190); await wait();
  let [a] = await lay();
  assert.equal(a.what.id, 'body-1');
  assert.equal(a.tilt, 30);
  assert.equal(a.what.turn, 15);
  assert.equal(await stack(p), 'nose-1 body-1 body-1 body-1 engine-1');
  await p.screenshot({ path: '.shots/bau/l2-schwebt.png' });
  // am losen Teil ziehen: Es sitzt am gleichen Ort unter dem Zeiger
  const find = () => p.evaluate(() => {
    for (let y = 90; y < 860; y += 6) for (let x = 330; x < 1090; x += 6) if (game.workshop.touch(x, y).stray === 0) return { x: x + 12, y: y + 8 };
    return null;
  });
  const at = await find();
  assert.ok(at, 'loses Teil ist nicht im Bild');
  await p.mouse.move(at.x, at.y); await p.mouse.down(); await p.mouse.move(at.x + 60, at.y + 20, { steps: 5 }); await wait();
  assert.equal(await p.evaluate(() => game.panel.builder.holding), true);
  await p.mouse.move(mid.x, mid.y, { steps: 8 }); await wait();
  await p.mouse.up(); await wait();
  assert.equal((await lay()).length, 0);
  assert.equal(await stack(p), 'nose-1 body-1 body-1 body-1 body-1 engine-1');
  assert.ok((await design(p)).some((s) => s.turn === 15), 'gedreht eingebaut');
  // gewähltes Teil drehen: Die Flossen darauf drehen mit
  const host = (await design(p)).findIndex((s) => s.fins.length);
  await p.evaluate((section) => game.panel.builder.pick({ section }), host);
  const before = (await design(p))[host];
  await press('e'); await press('Shift+E');
  const after = (await design(p))[host];
  assert.equal(((after.turn ?? 0) - (before.turn ?? 0) + 360) % 360, 20);
  assert.equal(((after.fins[0].turn ?? 0) - (before.fins[0].turn ?? 0) + 90) % 90, 20);
  // umkehren: Der Antrieb schiesst in die eigene Rakete
  await p.evaluate(() => game.panel.builder.pick({ section: 5 }));
  await press('a');
  assert.equal((await design(p))[5].flip, 1);
  await p.evaluate(() => game.panel.builder.pick(null)); await wait();
  await p.screenshot({ path: '.shots/bau/l3-verkehrt.png' });
  await p.evaluate(() => game.panel.builder.pick({ section: 0 }));
  await press('a');
  assert.match(await p.textContent('.toast:visible'), /one way/);
  await press('Escape');
  // in der Hand über die Senkrechte gekippt, ist vorn hinten; Delete wirft es weg
  await p.mouse.click(card.x, card.y); await p.mouse.move(mid.x + 100, 200, { steps: 6 }); await wait();
  await press('w', 'w', 'w', 'w', 'w', 'w', 'w'); await wait();
  await p.mouse.click(mid.x + 100, 200); await wait();
  [a] = await lay();
  assert.equal(a.what.flip, 1);
  assert.equal(a.tilt, -75);
  const again = await find();
  await p.mouse.click(again.x, again.y); await wait();
  assert.equal(await p.evaluate(() => game.panel.builder.sticky), true);
  await press('Delete');
  assert.equal((await lay()).length, 0);
  // auf dem Regal losgelassen ist es weg; die Werkbank wechseln verliert nichts
  await press('Meta+z');
  assert.equal((await lay()).length, 1);
  assert.ok(await p.isEnabled('.workshop:not([hidden]) .go'));
  await close();
  return 'lose Teile: schweben, greifen, drehen, kippen, umkehren, wegwerfen';
}

/** Stufen, Kopien, ganze Enden, Symmetrie, Baupläne, Suche, Bericht, Vergrössern */
async function staged() {
  const { p, close } = await open({ viewport: { width: 1440, height: 900 } }, old);
  const eval_ = (f) => p.evaluate(f);
  const press = (k) => p.keyboard.press(k);
  await eval_(() => game.build('nose-1 body-1 body-1 engine-1 | fin-1@2.2'));
  await p.click('[data-extend]'); await p.waitForTimeout(250);
  assert.equal(await stack(p), 'nose-1 body-1 body-1 engine-1 split-1 body-1 engine-1');
  assert.equal(await p.locator('.stage:visible').count(), 2);
  // in die hintere Stufe bauen: hinter das gewählte Teil
  await tab(p, 'Airframe'); await p.evaluate(() => game.panel.builder.pick({ section: 5 })); await p.dblclick('[data-part=ballast-1]'); await p.waitForTimeout(250);
  assert.match(await stack(p), /split-1 .*ballast-1.* engine-1$/);
  // kopieren mit D, rückgängig, wiederholen
  const n = (await design(p)).length;
  await press('d'); assert.equal((await design(p)).length, n + 1);
  await press('Meta+z'); assert.equal((await design(p)).length, n);
  await press('Meta+Shift+z'); assert.equal((await design(p)).length, n + 1);
  await press('Meta+z');
  // Symmetrie für neue Kränze
  await press('Escape');
  for (let i = 0; i < 6 && (await p.textContent('.dock .wide:first-child b')) !== '3 ×'; i++) await press('x');
  await eval_(() => game.panel.builder.work(1));
  await tab(p, 'Staging'); await p.dblclick('[data-part=boost-1]'); await p.waitForTimeout(250);
  assert.equal((await design(p)).flatMap((s) => s.fins).find((f) => f.id === 'boost-1').count, 3);
  await p.screenshot({ path: '.shots/bau/s1.png' });
  await press('Escape');
  while (await p.textContent('.dock .wide:first-child b') !== 'auto') await press('x');
  // Umschalt zieht alles ab dem Teil weg, Alt nimmt eine Kopie
  const at = (i) => p.evaluate((k) => {
    const { workshop } = game;
    const { x, y } = workshop.marks().weight;
    const hits = [];
    for (let q = 280; q < 1100; q += 4) if (workshop.touch(q, y).spot?.section === k) hits.push(q);
    return { x: hits[hits.length >> 1], y };
  }, i);
  await p.waitForTimeout(700);
  const before = await stack(p);
  const ring = (await design(p)).findIndex((s) => s.id === 'split-1');
  const pull = async (a, b, key) => { await p.keyboard.down(key); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(a.x, a.y + 40, { steps: 4 }); await p.mouse.move(b.x, b.y, { steps: 8 }); await p.waitForTimeout(300); await p.screenshot({ path: `.shots/bau/s-${key}.png` }); await p.mouse.up(); await p.keyboard.up(key); await p.waitForTimeout(500); };
  await pull(await at(ring), { x: 700, y: 760 }, 'Shift');
  assert.equal(await stack(p), 'nose-1 body-1 body-1 engine-1');
  await press('Meta+z'); assert.equal(await stack(p), before);
  await p.waitForTimeout(500);
  const from = await at(1);
  await pull(from, { x: from.x + 4, y: from.y + 6 }, 'Alt');
  assert.equal((await design(p)).length, before.split(' ').length + 1, 'Kopie steckt');
  await press('Meta+z');
  // Vergrössern mit dem Rad
  const far = await eval_(() => game.workshop.camera.position.z);
  await p.mouse.move(600, 440); for (let i = 0; i < 6; i++) await p.mouse.wheel(0, -60);
  await p.waitForTimeout(500); assert.ok(await eval_(() => game.workshop.camera.position.z) < far * 0.75, 'näher');
  await p.screenshot({ path: '.shots/bau/s-nah.png' });
  for (let i = 0; i < 9; i++) await p.mouse.wheel(0, 60);
  // Suche
  await p.fill('.search', 'jet'); assert.deepEqual(await eval_(() => [...document.querySelectorAll('.card')].filter((c) => c.offsetParent).map((c) => c.dataset.part)), await eval_(() => [...document.querySelectorAll('.card')].filter((c) => c.offsetParent && /jet/i.test(c.textContent)).map((c) => c.dataset.part)));
  await p.fill('.search', '');
  // Bauplan benennen, ablegen, leeren, wieder öffnen
  const loud = await eval_(() => game.save.sound);
  await p.click('.craft', { clickCount: 3 }); await p.keyboard.type('Hammer mx'); assert.equal(await eval_(() => game.save.sound), loud, 'm im Namen schaltet den Ton nicht');
  await p.fill('.craft', 'Test Bird'); await press('Enter');
  await p.click('[aria-label="Save blueprint"]');
  const kept = await design(p);
  await p.click('[aria-label="New missile"]'); assert.equal((await design(p)).length, 0);
  assert.equal(await p.inputValue('.craft'), 'Untitled');
  await p.click('.dock .wide:last-child'); assert.ok(await p.locator('.issues li[data-level=stop]').count() > 0);
  await p.click('[aria-label="Open blueprint"]'); await p.waitForTimeout(150); await p.screenshot({ path: '.shots/bau/s-mappe.png' });
  await p.click('[data-plan="Test Bird"]'); assert.deepEqual(await design(p), kept); assert.equal(await p.inputValue('.craft'), 'Test Bird');
  // Name und Bauplan gehören beim Rückgängigmachen zusammen; Schweizer Tastatur: Z liegt auf der Taste KeyY
  const swiss = (key, code, shiftKey = false) => p.evaluate((o) => window.dispatchEvent(new KeyboardEvent('keydown', { ...o, metaKey: true, bubbles: true, cancelable: true })), { key, code, shiftKey });
  await swiss('z', 'KeyY'); assert.equal((await design(p)).length, 0); assert.equal(await p.inputValue('.craft'), 'Untitled');
  await swiss('Z', 'KeyY', true); assert.deepEqual(await design(p), kept); assert.equal(await p.inputValue('.craft'), 'Test Bird');
  await p.click('[aria-label="Open blueprint"]');
  await p.click('[data-plan="Sea Lance"]'); assert.match(await stack(p), /^nose-6 .*engine-3 split-1/);
  await p.reload(); await p.waitForSelector('#loading', { state: 'detached' });
  assert.equal(await p.inputValue('.craft'), 'Sea Lance');
  await p.click('[aria-label="Open blueprint"]'); await p.click('[aria-label="Delete Test Bird"]');
  assert.equal(await eval_(() => game.save.crafts.length), 0);
  await close();
  return 'Stufen: anhängen, Symmetrie, Kopie, Ende abziehen, Baupläne, Suche, Vergrössern';
}

/** Baugruppen: Stufe und Teil speichern, einsetzen, ziehen, neu laden, löschen; dasselbe an der Werkbank für Trägerraketen */
async function kits() {
  const { p, close } = await open({ viewport: { width: 1280, height: 720 } }, old);
  await p.evaluate(() => game.build('nose-2 ballast-1 body-1 engine-2 split-1 body-2 engine-1 | fin-1@1.98 fin-2@4.55'));
  await p.click('[data-stage="1"]');
  await p.click('.stow');
  assert.equal(await p.textContent('.workshop:not([hidden]) .toast'), 'Saved: Spark stage');
  await p.waitForTimeout(300);
  await p.screenshot({ path: '.shots/bau/k-gespeichert.png' });
  // kürzere Rakete, Stufe antippen
  await p.evaluate(() => game.build('nose-1 body-1 engine-1 | fin-1@1.2'));
  await p.click('[data-kit="Spark stage"]');
  assert.equal(await stack(p), 'nose-1 body-1 engine-1 split-1 body-2 engine-1');
  assert.equal(await fins(p), 'fin-1 fin-2');
  // ein Teil samt Flossen speichern
  await p.evaluate(() => game.panel.builder.pick({ section: 1 }));
  await p.click('.pick [aria-label="Save as assembly"]');
  assert.equal(await p.locator('.workshop:not([hidden]) .kit').count(), 2);
  assert.ok(await p.isVisible('[data-kit="Tank S + Tail Fins"]'));
  // nach dem Neuladen noch da, dann aus dem Regal an die Rakete ziehen
  await p.reload(); await p.waitForSelector('#loading', { state: 'detached' });
  await tab(p, 'Assemblies');
  assert.equal(await p.locator('.workshop:not([hidden]) .kit').count(), 2);
  await p.evaluate(() => game.build('nose-1 body-1 engine-1 | fin-1@1.2'));
  await p.waitForTimeout(700);
  const a = await middle(p, '[data-kit="Spark stage"]');
  const { x, y } = await point(p, '.weight');
  await p.mouse.move(a.x, a.y); await p.mouse.down();
  // unten durch bis zum hintersten Knoten
  await p.mouse.move(x + 60, y + 240, { steps: 8 }); await p.waitForTimeout(700);
  await p.mouse.move(706, y + 8, { steps: 10 }); await p.waitForTimeout(350);
  await p.screenshot({ path: '.shots/bau/k-ziehen.png' });
  await p.mouse.up(); await p.waitForTimeout(300);
  assert.equal(await stack(p), 'nose-1 body-1 engine-1 split-1 body-2 engine-1');
  // gezogen heisst nicht auch noch angetippt
  assert.equal((await design(p)).length, 6);
  await p.click('[aria-label="Delete Spark stage"]');
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('missile-forge')).kits.length), 1);
  // Trägerraketen haben ihre eigene Schublade
  await p.evaluate(() => game.rocket('sat-1 tank-1[s-3] bell-4 ring-1 tank-1 bell-1', 'Pathfinder'));
  await p.click('.workshop:not([hidden]) .tabs button:has-text("Assemblies")');
  assert.equal(await p.locator('.workshop:not([hidden]) .kit').count(), 0);
  await p.click('.workshop:not([hidden]) [data-stage="1"]'); await p.click('.workshop:not([hidden]) .stow');
  assert.equal(await p.evaluate(() => game.save.rocketKits[0].name), 'Solo stage');
  await p.waitForTimeout(300);
  await p.screenshot({ path: '.shots/bau/k-traeger.png' });
  await close();
  return 'Baugruppen: Stufe und Teil speichern, antippen, ziehen, neu laden, löschen, beide Werkbänke';
}

/** Testgelände und Versuchsbau: kostet nichts, bringt nichts, danach bestellen und bauen */
async function range() {
  const { p, close } = await open({ viewport: { width: 1280, height: 720 } }, old);
  await p.evaluate(() => { game.build('nose-2 charge-1 body-2 engine-2 | fin-2@2.6'); game.save.coins = 0; });
  const both = () => p.evaluate(() => JSON.stringify(game.save) + localStorage.getItem('missile-forge'));
  await p.mouse.move(600, 660);
  const before = await both();
  const bench = '.workshop:not([hidden])';
  const fly = (missX) => p.evaluate((m) => { game.pilot.on = true; game.pilot.missX = m; game.run(() => game.battle.phase !== 'fly', 60); return [game.battle.mission.hp, game.battle.readout.armed]; }, missX);
  // angesehen, aber nicht gekauft: fliegt trotzdem mit
  await p.click(`${bench} [data-practice]`);
  await p.waitForFunction(() => game.battle.phase === 'fly');
  assert.deepEqual(await fly(90), [40, false], 'daneben, und niemand schiesst zurück');
  await p.waitForSelector('.trace', { timeout: 6000 });
  assert.match(await p.locator('.sheet.tape h2').innerText(), /^Missed by \d+ yd, right$/);
  await p.waitForTimeout(450);
  await p.click('.sheet [data-primary]');
  await p.waitForFunction(() => game.battle.phase === 'fly');
  assert.equal((await fly(0))[0], 0);
  await p.waitForSelector('.trace', { timeout: 6000 });
  assert.match(await p.locator('.sheet.tape h2').innerText(), /^Hit: /);
  assert.match(await p.locator('.sheet.tape').innerText(), /sinks a Skiff/);
  assert.equal(await p.locator('.trace .o').count(), 1, 'voriger Flug blass darunter');
  await p.waitForTimeout(350);
  await p.evaluate(() => game.draw(9000, 0.016));
  await p.screenshot({ path: '.shots/bau/t-streifen.png' });
  await p.waitForTimeout(100);
  await p.keyboard.press('Escape');
  await p.waitForSelector(`${bench} [data-practice]`, { state: 'visible' });
  assert.equal(await both(), before, 'Spielstand unverändert');
  // Versuchsbau: alles da, jedes Ziel offen
  await p.waitForTimeout(400);
  await p.evaluate(() => game.toBench('protos'));
  assert.equal(await p.locator(`${bench} .card .price, ${bench} .card [data-lock]`).count(), 0);
  await p.evaluate(() => { game.save.owned = game.save.owned.filter((id) => id !== 'nose-3' && id !== 'engine-3'); game.panel.builder.load(game.plan('nose-3 charge-1 body-2 engine-3 | fin-2@2.6'), 'Big idea'); });
  assert.match(await p.locator(`${bench} .plane`).innerText(), /2 parts missing/);
  assert.equal(await p.evaluate(() => game.save.design[0].id), 'nose-2');
  await p.waitForTimeout(300);
  await p.screenshot({ path: '.shots/bau/t-versuchsbau.png' });
  // ein Schiff, das noch gesperrt ist
  for (let i = 0; i < 3; i++) await p.click(`${bench} [aria-label="Larger ship"]`);
  assert.equal(await p.evaluate(() => game.save.target), 'dinghy');
  await p.click(`${bench} .go`);
  await p.waitForFunction(() => game.battle.phase === 'fly');
  assert.notEqual(await p.evaluate(() => game.battle.mission.ship.id), 'dinghy');
  assert.equal(await p.evaluate(() => game.battle.carry > 0), true);
  await p.keyboard.press('Escape');
  await p.waitForSelector(`${bench} .go`, { state: 'visible' });
  await p.waitForTimeout(400);
  assert.match(await p.locator(`${bench} .goal strong`).innerText(), /^(?!Skiff)/, 'gleiches Ziel wie vorher');
  // forschen, zu wenig Geld, bestellen
  const button = p.locator(`${bench} .post`);
  assert.equal(await button.innerText(), 'Research');
  await p.evaluate(() => { game.save.tech = game.everything(); game.save.coins = 10; game.panel.draw(); });
  assert.equal(await button.innerText(), 'Order');
  assert.equal(await button.isDisabled(), true);
  await p.evaluate(() => { game.save.coins = 1e5; game.panel.draw(); });
  const price = await p.evaluate(() => game.part('nose-3').price + game.part('engine-3').price);
  await button.click();
  assert.deepEqual(await p.evaluate(() => [game.save.design[0].id, game.save.craft, 1e5 - game.save.coins]), ['nose-3', 'Big idea', price]);
  assert.equal(await p.evaluate(() => document.querySelector('.benchwork').dataset.bench), 'missiles');
  await close();
  return 'Testgelände: nichts verbucht, Flugschreiber; Versuchsbau: gratis testen, dann bestellen';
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
    // warten, bis Drehung und Zoom ausgeschwungen sind, auch wenn der Rechner viel zu tun hat
    for (let last = await at('nose-2'), calm = 0, n = 0; calm < 3 && n < 60; n++) {
      await p.waitForTimeout(150);
      const now = await at('nose-2');
      calm = Math.hypot(now.x - last.x, now.y - last.y) < 0.3 ? calm + 1 : 0;
      last = now;
    }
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
  await tab(p, 'Fins'); await p.dblclick('[data-part=fin-1]');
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
  await tab(p, 'Airframe'); await p.dblclick('[data-part=body-1]'); await p.click('[aria-label="Remove"]');
  assert.equal(JSON.stringify(await design(p)), before);
  await close();
  return `Anfassen: ${count} Teile bei drei Drehungen, von null gebaut`;
}

/** Auseinandergezogen: jedes Teil ein Schild, Schilder decken sich nicht, anfassen und umstecken rückt alles zusammen */
async function views() {
  const { p, close } = await open({ viewport: { width: 1280, height: 720 } }, old);
  await p.evaluate(() => game.build('nose-2 seek-3 charge-1 body-2 engine-2 split-1 body-2 engine-1 | fin-2@2.9 boost-1@4.6 fin-2@5.8'));
  const card = await middle(p, '[data-part=nose-1] .tag');
  const built = () => p.evaluate(() => game.save.design.map((s) => s.id).join(' '));
  const apart = () => p.evaluate(() => game.workshop.apart);
  assert.equal(await p.locator('.callout').count(), 0);
  await p.keyboard.press('v'); await p.waitForTimeout(900);
  assert.equal(await apart(), true);
  assert.equal(await p.locator('[aria-label^="Exploded view"]').filter({ visible: true }).getAttribute('aria-pressed'), 'true');
  assert.deepEqual((await p.locator('.callout b').allTextContents()).sort(), ['Booster S', 'Broad Fins', 'Broad Fins', 'Charge S', 'Decoupler', 'Gale', 'Image Seeker', 'Spark', 'Tank M', 'Tank M', 'Wedge'].sort());
  assert.deepEqual(await middle(p, '[data-part=nose-1] .tag'), card, 'Karten im Regal bleiben, wie sie sind');
  const boxes = await p.evaluate(() => [...document.querySelectorAll('.callout')].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, e.textContent]; }));
  for (const [i, a] of boxes.entries()) {
    assert.ok(a[0] > 262 && a[2] < 972 && a[1] > 56 && a[3] < 660, `Schild ausserhalb: ${a}`);
    for (const b of boxes.slice(i + 1)) assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], `${a[4]} deckt ${b[4]}`);
  }
  assert.ok(!(await p.isVisible('.workshop > .weight')), 'Schwerpunkt gehört zur ganzen Rakete');
  await p.screenshot({ path: '.shots/bau/v-auseinander.png' });
  // Schild wählt das Teil
  await p.locator('.callout', { hasText: 'Charge S' }).click();
  assert.equal(await p.evaluate(() => document.querySelector('.pick').hidden), false);
  assert.match(await p.textContent('.pick'), /Charge S/);
  assert.equal(await p.locator('.callout').count(), 11);
  // ein Teil dazu: rückt zusammen und wieder zurück ist nichts verändert
  await p.keyboard.press('Escape');
  const from = await middle(p, '[data-part=nose-1]');
  await p.mouse.move(from.x, from.y); await p.mouse.down(); await p.mouse.move(420, 420, { steps: 8 }); await p.waitForTimeout(150);
  assert.equal(await apart(), false, 'beim Umstecken zusammen');
  assert.equal(await p.locator('.callout').count(), 0);
  await p.mouse.move(from.x, from.y, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(200);
  assert.equal(await built(), 'nose-2 seek-3 charge-1 body-2 engine-2 split-1 body-2 engine-1');
  // ein montiertes Teil ins Regal gelegt ist weg
  const wedge = await p.evaluate(() => { const s = game.workshop.parts().find((q) => q.spot.section === 2 && q.spot.fin === undefined); return s.at; });
  await p.mouse.move(wedge.x, wedge.y); await p.mouse.down(); await p.mouse.move(wedge.x, wedge.y + 40, { steps: 5 }); await p.mouse.move(130, 350, { steps: 8 }); await p.waitForTimeout(150); await p.mouse.up(); await p.waitForTimeout(150);
  assert.equal(await built(), 'nose-2 seek-3 body-2 engine-2 split-1 body-2 engine-1', 'ins Regal zurückgelegt');
  await p.keyboard.press('ControlOrMeta+z');
  assert.equal(await built(), 'nose-2 seek-3 charge-1 body-2 engine-2 split-1 body-2 engine-1');
  await p.waitForTimeout(400);
  // Knopf, einmal hin und zurück
  const kept = await p.evaluate(() => localStorage.getItem('missile-forge'));
  await p.locator('[aria-label^="Exploded view"]').filter({ visible: true }).click(); assert.equal(await apart(), true);
  await p.locator('[aria-label^="Exploded view"]').filter({ visible: true }).click(); assert.equal(await apart(), false);
  assert.equal(await p.evaluate(() => localStorage.getItem('missile-forge')), kept, 'nur Ansicht, nichts gespeichert');
  // tippen im Suchfeld schaltet nicht um
  await p.click('.search'); await p.keyboard.type('v'); assert.equal(await apart(), false);
  await close();
  return 'Auseinandergezogen: Schilder, wählen, umstecken, Knopf und Taste';
}

const stop = setTimeout(() => { console.log('Zeit um'); process.exit(1); }, 45000);
const done = await Promise.allSettled((process.env.TEIL ?? 'maus,lose,stufen,genau,gruppen,test,ansicht').split(',').map((n) => ({ maus: mouse, lose: loses, stufen: staged, genau: exact, gruppen: kits, test: range, ansicht: views })[n]()));
clearTimeout(stop);
for (const d of done) console.log(d.status === 'fulfilled' ? `ok: ${d.value}` : `FEHLER ${d.reason.stack}`);
console.log(errors.length ? `Seitenfehler:\n${errors.join('\n')}` : 'keine Seitenfehler');
process.exit(errors.length || done.some((d) => d.status === 'rejected') ? 1 : 0);
