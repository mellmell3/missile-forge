/** Baupläne teilen, Beute, Hangar, Wiederholung: TEIL=teilen,beute,hangar,film node tools/check-hangar.mjs */
import { chromium } from 'playwright-core';
import { statSync } from 'node:fs';
import assert from 'node:assert/strict';
import { frist, ruhe } from './warten.mjs';
const only = process.env.TEIL?.split(',');
const errors = [];
const open = async (width = 1280, height = 720) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width, height } });
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(process.env.MF ?? 'http://localhost:5183/');
  await p.waitForFunction('window.game', null, { timeout: frist(25000) });
  await p.waitForSelector('#loading', { state: 'detached', timeout: frist(25000) });
  return { p, close: () => b.close() };
};
const saved = (p, what) => p.evaluate(`JSON.stringify((({ ${what} }) => ({ ${what} }))(JSON.parse(localStorage.getItem('missile-forge') ?? '{}')))`).then(JSON.parse);

const PARTS = {
  /** Bauplan kopieren und fremde Codes öffnen */
  async teilen() {
    const { p, close } = await open();
    const code = p.locator('.trade .code:visible');
    const folder = () => p.locator('[aria-label="Open blueprint"]:visible').click();
    const toast = () => p.locator('.toast:visible, .note:visible').first().textContent().catch(() => '');
    // ohne Zwischenablage: der Text ist markiert zum Mitnehmen
    await p.evaluate("Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.copied = t; return window.refuse ? Promise.reject(new Error('no')) : Promise.resolve(); } } })");
    await folder();
    await p.locator('.trade [data-copy]:visible').click();
    assert.equal(await p.evaluate('window.copied'), 'MF1 missile nose-1 body-1 body-1 body-1 engine-1 | fin-1@3:0.55 # Trainer');
    await p.evaluate('window.refuse = true');
    await p.locator('.trade [data-copy]:visible').click();
    await p.waitForFunction("getSelection().toString().startsWith('MF1') || document.activeElement.selectionEnd > 40");
    // Unsinn ändert nichts
    const before = await saved(p, 'crafts, design, owned, coins');
    await code.fill('hello <b>there</b>');
    await code.press('Enter');
    assert.ok(await code.getAttribute('data-bad') !== null);
    assert.deepEqual(await saved(p, 'crafts, design, owned, coins'), before);
    // mit Teilen, die wir haben: auf die Werkbank
    await code.fill('look:  MF1 missile nose-1[c3] body-1[s1]\n engine-1 | fin-1@1:0.65 # Red Dart');
    await p.locator('.trade [data-open]:visible').click();
    assert.equal(await p.locator('.craft:visible').inputValue(), 'Red Dart');
    let s = await saved(p, 'crafts, design, owned, coins, proto, protoName');
    assert.deepEqual(s.design.map((x) => x.id), ['nose-1', 'body-1', 'engine-1']);
    assert.deepEqual(s.crafts.map((c) => c.name), ['Red Dart']);
    assert.deepEqual(s.owned, before.owned ?? s.owned);
    // mit fehlenden Teilen: in den Versuchsbau, geschenkt wird nichts
    await folder();
    await code.fill('MF1 missile nose-4 body-2[steel] engine-2 | fin-3@1:0.6 # <b>Red</b> Dart');
    await code.press('Enter');
    assert.equal(await p.evaluate(() => document.querySelector('.benchwork').dataset.bench), 'protos');
    s = await saved(p, 'crafts, owned, metals, coins, protoName, proto');
    assert.equal(s.protoName, '<b>Red</b> Dart');
    assert.deepEqual([s.owned.includes('nose-4'), s.metals, s.coins], [false, [], 0]);
    assert.equal(await p.locator('.benchwork b:text-is("Red")').count(), 0, 'Name bleibt Text');
    // Trägerrakete: erst mit dem Raumfahrtprogramm
    const rocket = 'MF1 rocket sat-1 tank-1[s-3] bell-4 ring-1 tank-1 bell-1 # Moonbird';
    await folder();
    await code.fill(rocket);
    await code.press('Enter');
    assert.equal((await saved(p, 'rockets')).rockets.length, 0);
    await p.evaluate("game.save.tech = game.everything(); game.save.owned.push('sat-1', 'tank-1', 'bell-4', 'ring-1', 'bell-1'); game.panel.refresh()");
    if (!(await code.count())) await folder();
    await code.fill(rocket);
    await code.press('Enter');
    assert.equal(await p.locator('.craft:visible').inputValue(), 'Moonbird');
    assert.deepEqual((await saved(p, 'rockets')).rockets.map((c) => c.name), ['Moonbird']);
    // eigene Einträge haben ihren Knopf
    await folder();
    await p.locator('.plans .give:visible').first().click();
    assert.equal(await code.inputValue(), rocket);
    await toast();
    await p.screenshot({ path: '.shots/z/teilen.png' });
    await close();
    return 'kopieren, Unsinn, eigene Teile, fehlende Teile, Trägerrakete';
  },
  /** Beute: im Regal gesperrt, führt zur Karte, kommt mit dem Flaggschiff */
  async beute() {
    const { p, close } = await open();
    // Beute gibt es erst ab 1948
    await p.evaluate('game.save.era = 1; game.panel.refresh()');
    const sunk = '{ dinghy: 3, speedboat: 2, trawler: 1, patrol: 1, corvette: 1 }';
    await p.evaluate(`game.save.sunk = ${sunk}; game.save.coins = 90000; game.pilot.on = true; game.battle.peace = true; game.panel.refresh()`);
    await p.click('.workshop:not([hidden]) [data-shelf=nose]');
    await p.locator('.part-card[data-part="nose-13"]:visible').scrollIntoViewIfNeeded();
    assert.equal(await p.locator('.part-card[data-part="nose-13"]:visible .tag').innerText(), 'Grey Wolf');
    await ruhe(p);
    await p.screenshot({ path: '.shots/z/beute-regal.png' });
    await p.locator('.part-card[data-part="nose-13"]:visible').click();
    assert.equal(await p.locator('.seachart .area h2').textContent(), 'North Atlantic');
    assert.match(await p.locator('.foe-row[data-flag] .loot').textContent(), /Carries: Wolf Tooth/);
    await p.screenshot({ path: '.shots/z/beute-karte.png' });
    await p.keyboard.press('Escape');
    // im Versuchsbau frei, bestellen geht nicht: der Knopf zeigt das Flaggschiff
    await p.evaluate("game.swapBench('protos')");
    await p.locator('.part-card[data-part="nose-13"]:visible').dblclick();
    assert.equal(await p.getByRole('button', { name: 'Capture', exact: true }).count(), 1);
    await p.getByRole('button', { name: 'Capture', exact: true }).click();
    assert.equal(await p.locator('.seachart .area h2').textContent(), 'North Atlantic');
    assert.equal((await saved(p, 'coins')).coins ?? 90000, 90000);
    await p.keyboard.press('Escape');
    // versenken
    await p.evaluate("game.build('nose-7 body-1 body-4 body-4 engine-4 | fin-2@4.6'); game.save.owned = game.save.owned.filter((x) => x !== 'nose-13'); game.save.sunk = " + sunk + "; game.boss('ocean')");
    await p.waitForFunction("game.battle.phase === 'fly'");
    await p.evaluate('game.battle.mission.hp = 5');
    await p.evaluate("game.run(() => game.battle.phase !== 'fly', 90)");
    await p.waitForFunction("document.querySelector('.hud .sheet.on')?.textContent.includes('Captured')", null, { timeout: frist(12000) });
    assert.match(await p.locator('.hud .sheet.on').innerText(), /Area clear: North Atlantic\. Captured: Wolf Tooth/);
    await p.screenshot({ path: '.shots/z/beute-karte2.png' });
    const s = await saved(p, 'owned, flags');
    assert.ok(s.owned.includes('nose-13'));
    assert.deepEqual(s.flags, { ocean: 1 });
    await p.evaluate("game.toWorkshop(); game.swapBench('missiles')");
    assert.notEqual(await p.locator('.part-card[data-part="nose-13"]:visible .tag').innerText(), 'Grey Wolf');
    await p.locator('.part-card[data-part="nose-13"]:visible').dblclick();
    assert.equal((await saved(p, 'design')).design[0].id, 'nose-13');
    // zweites Mal: keine zweite Beute
    await p.evaluate("game.boss('ocean')");
    await p.waitForFunction("game.battle.phase === 'fly'");
    await p.evaluate('game.battle.mission.hp = 1');
    await p.evaluate("game.run(() => game.battle.phase !== 'fly', 90)");
    await p.waitForFunction("document.querySelector('.hud .sheet.on')", null, { timeout: frist(12000) });
    assert.equal((await saved(p, 'owned')).owned.filter((x) => x === 'nose-13').length, 1);
    await close();
    return 'Regal, Karte, Versuchsbau, Versenken, einbauen';
  },
  /** Hangar: Taste H, Farbe, Nummer, gesperrtes Flugzeug, im Einsatz trägt es die Farbe */
  async hangar() {
    const { p, close } = await open();
    const { withNeeds, techOfJet } = await import('../src/core/research.ts');
    await p.evaluate(`game.save.tech = ${JSON.stringify(withNeeds([techOfJet(1).id]))}; game.panel.refresh()`);
    await p.keyboard.press('h');
    assert.ok(await p.locator('.hangar').isVisible());
    assert.ok(!(await p.locator('.plane:visible').count()));
    assert.equal(await p.locator('.bay h2').innerText(), 'F9F Panther');
    // 1950: Bare Metal ist offen, Gull Gray noch nicht
    assert.ok(await p.locator('[data-paint="gull"]').isDisabled());
    await p.locator('[data-paint="silver"]').click();
    await p.getByLabel('Side number').fill('3x07');
    await p.getByLabel('Tail code').fill('n9k');
    await p.getByLabel('Tail code').press('Enter');
    let s = await saved(p, 'paint, livery, plane');
    assert.deepEqual(s, { paint: { 1: 'silver' }, livery: { number: '307', tail: 'NK' } });
    // drehen und näher heran
    const eye = () => p.evaluate('game.hall.camera.position.toArray().join()');
    const turn = () => p.evaluate('game.hall.scene.children.at(-1).rotation.y');
    const [a, y0] = [await turn(), await eye()];
    await p.mouse.move(700, 420); await p.mouse.down(); await p.mouse.move(820, 430, { steps: 5 }); await p.mouse.up();
    assert.notEqual(await turn(), a);
    await p.mouse.wheel(0, -300);
    await ruhe(p);
    assert.notEqual(await eye(), y0);
    await p.screenshot({ path: '.shots/z/hangar-pruef.png' });
    // älteres Flugzeug nehmen
    await p.keyboard.press('ArrowUp');
    assert.equal(await p.locator('.bay h2').innerText(), 'TBF Avenger');
    await p.getByRole('button', { name: 'Fly this one' }).click();
    await p.evaluate("game.panel.turnTo('line')");
    assert.ok(await p.locator('.plane:visible').count());
    assert.equal((await saved(p, 'plane')).plane, 0);
    assert.match(await p.locator('.plane:visible').innerText(), /Avenger/);
    // gesperrtes führt zum Forschungsplan
    await ruhe(p);
    await p.locator('.plane:visible').click();
    await p.locator('.planes [data-tier="3"]').click();
    assert.ok(await p.locator('[data-paint="sea"]').isDisabled());
    await p.getByRole('button', { name: 'Research', exact: true }).click();
    assert.ok(await p.locator('.research').isVisible());
    await p.keyboard.press('Escape');
    // im Einsatz: Farbe und Nummer am Trägerflugzeug, keine Grafik bleibt liegen
    await p.evaluate("delete game.save.plane; game.build('nose-1 body-1 engine-1 | fin-1@1'); game.save.tech = " + JSON.stringify(withNeeds([techOfJet(1).id])) + "; game.battle.peace = true; game.pilot.on = true; game.go('dinghy')");
    await p.waitForFunction("game.battle.phase === 'fly'");
    assert.equal(await p.evaluate("game.battle.scene.getObjectByName('jet-1').visible"), true);
    await p.evaluate("game.run(() => game.battle.carry < 0.5, 9)");
    await p.screenshot({ path: '.shots/z/hangar-einsatz.png' });
    await p.evaluate("game.toWorkshop(); game.draw(1, 0.016)");
    const count = [];
    for (let i = 0; i < 3; i++) count.push(await p.evaluate("(() => { game.toHangar(); game.draw(1, 0.016); game.toWorkshop(); game.draw(2, 0.016); const { geometries, textures } = game.renderer.info.memory; return `${geometries} ${textures}`; })()"));
    assert.equal(new Set(count).size, 1, count.join(' | '));
    await close();
    return `Farbe, Nummer, Drehen, Wechsel, Forschung, Einsatz; Speicher ${count[0]}`;
  },
  /** Film: Treffer wird aufgenommen, Karte zeigt ihn, Tasten steuern die Vorführung, ohne Treffer kein Knopf */
  async film() {
    const { p, close } = await open();
    await p.evaluate("game.build('nose-7 body-1 body-4 body-4 engine-4 | fin-2@4.6'); game.battle.peace = true; game.pilot.on = true; game.go('trawler')");
    await p.waitForFunction("game.battle.phase === 'fly'");
    // in festen Schritten zeichnen, sonst hängt der Film vom Tempo des Rechners ab
    await p.evaluate(`(() => { game.renderer.setAnimationLoop(null); window.clock = 1000; window.go = (until, most = 900) => { let n = 0; while (n < most && !until()) { clock += 1000 / 30; game.draw(clock, 1 / 30); n++; } return n; }; })()`);
    await p.evaluate("game.battle.mission.hp = 5");
    const flown = await p.evaluate("go(() => game.battle.phase !== 'fly')");
    await p.evaluate("go(() => false, 75)");
    await p.waitForSelector('.hud .sheet.card', { timeout: frist(9000) });
    const film = await p.evaluate("(() => { const f = game.reel.take(); return { n: f.frames.length, from: f.frames[0].t, to: f.frames.at(-1).t, target: f.target, sunk: f.sunk }; })()");
    assert.equal(film.target, 'Trawler');
    assert.ok(film.sunk && film.n > 60 && film.from < -2.2 && film.to > 1.6, JSON.stringify(film));
    await p.screenshot({ path: '.shots/z/film-karte.png' });
    await p.getByRole('button', { name: 'Film' }).click();
    assert.ok(await p.locator('.movie').isVisible());
    await p.waitForTimeout(300);
    await p.screenshot({ path: '.shots/z/film-3.png' });
    await p.keyboard.press('Space');
    assert.equal(await p.locator('.movie .quiet').first().innerText(), 'Play');
    const bar = await p.locator('.reel').boundingBox();
    const at = async (k, name) => { await p.mouse.click(bar.x + bar.width * k, bar.y + 14); await p.screenshot({ path: `.shots/z/film-${name}.png` }); };
    await at(0.36, 'a'); await at(0.55, 'b'); await at(0.7, 'c');
    // als Video speichern: ein Durchlauf, dann eine Datei
    const [file] = await Promise.all([p.waitForEvent('download', { timeout: frist(14000) }), p.getByRole('button', { name: 'Save' }).click()]);
    const size = statSync(await file.path()).size;
    assert.ok(size > 60000 && /^gun-camera\.(mp4|webm)$/.test(file.suggestedFilename()), `${file.suggestedFilename()} ${size}`);
    await p.keyboard.press('Escape');
    assert.ok(!(await p.locator('.movie').isVisible()));
    assert.ok(await p.locator('.hud .sheet.card').isVisible());
    // nächster Einsatz ohne Treffer: kein Film
    await p.evaluate("game.pilot.on = false; game.go('trawler')");
    await p.waitForFunction("game.battle.phase === 'fly'");
    await p.evaluate("go(() => false, 40)");
    assert.equal(await p.evaluate('game.reel.take()'), null);
    // was kostet die Aufnahme?
    const cost = await p.evaluate(`(() => { const gl = game.renderer.getContext(); const px = new Uint8Array(4); const c = game.renderer.domElement; const run = (f) => { const t = performance.now(); for (let i = 0; i < 30; i++) { clock += 100; f(); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return (performance.now() - t) / 30; }; const film = game.battle.film(); return run(() => game.reel.shoot(c, clock / 1000)).toFixed(2); })()`);
    await close();
    return `${flown} Schritte, ${film.n} Bilder von ${film.from.toFixed(1)} bis ${film.to.toFixed(1)} s, Aufnahme ${cost} ms je Bild, ${file.suggestedFilename()} ${(size / 1e6).toFixed(1)} MB`;
  }
};
const run = Object.keys(PARTS).filter((k) => !only || only.includes(k));
for (const name of run) {
  try {
    console.log(`✔ ${name}: ${await PARTS[name]()}`);
  } catch (e) {
    console.log(`✖ ${name}: ${e.stack}`);
    process.exitCode = 1;
  }
}
if (errors.length) {
  console.log(errors.slice(0, 5).join('\n'));
  process.exitCode = 1;
}
process.exit();
