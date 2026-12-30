/** Seekarte, Seegebiete, Flaggschiffe, Endlosfahrt: TEIL=karte,schmal,breit,flagge,wellen,schluss,ruhe,speicher,insel node tools/check-chart.mjs */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { frist, ruhe, samen } from './warten.mjs';
const only = process.env.TEIL?.split(',');
const errors = [];
const LONG = 'nose-7 body-1 body-4 body-4 engine-4 | fin-2@4.6';
const HOME = '{ dinghy: 3, speedboat: 2, trawler: 1 }';
const ALL = '{ dinghy: 3, speedboat: 2, trawler: 1, patrol: 1, corvette: 1, frigate: 1, cruiser: 1, carrier: 2, battleship: 1 }';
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
const ready = (p, sunk) => p.evaluate(`game.save.sunk = ${sunk}; game.save.tech = game.everything(); game.build('${LONG}'); game.pilot.on = true; game.battle.peace = true; game.panel.refresh(); game.panel.turnTo('line')`);
const saved = (p, what) => p.evaluate(`JSON.stringify((({ ${what} }) => ({ ${what} }))(JSON.parse(localStorage.getItem('missile-forge') ?? '{}')))`).then(JSON.parse);
const flying = (p) => p.waitForFunction("game.battle.phase === 'fly'", null, { timeout: frist(9000) });
/** eine Rakete bis zum Ende fliegen */
const shot = (p) => p.evaluate("game.run(() => game.battle.phase !== 'fly', 90)");
const goal = (p) => p.locator('.goal:visible strong').first().textContent();
const again = async (p) => { await p.locator('.hud [data-primary]').click({ timeout: frist(7000) }); await flying(p); };

/** Karte öffnen, Gebiete wechseln, Ziel nehmen */
async function leaf(w, h) {
  const { p, close } = await open(w, h);
  await ready(p, HOME);
  assert.equal(await p.locator('.seachart:visible').count(), 0);
  await p.locator('.tochart:visible').click();
  assert.equal(await p.locator('.seachart .pin').count(), 5);
  assert.equal(await p.locator('.area h2').textContent(), 'Home Waters');
  // nichts ragt hinaus, kein Schild überdeckt ein anderes
  const box = await p.evaluate("(() => { const r = [...document.querySelectorAll('.pin, .cartouche, .foe-row, .endless')].map((e) => e.getBoundingClientRect()); const cut = r.filter((a) => a.left < 0 || a.top < 50 || a.right > innerWidth || a.bottom > innerHeight + 1).length; const pins = r.slice(0, 6); let over = 0; const tall = document.querySelector('.area'); pins.forEach((a, i) => pins.slice(i + 1).forEach((b) => { if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 20 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 20) over++; })); return { cut, over, scroll: tall.scrollHeight - tall.clientHeight }; })()");
  assert.deepEqual(box, { cut: 0, over: 0, scroll: 0 }, `${w}×${h}`);
  // jedes Gebiet, mit Tasten und Maus; nirgends läuft das Blatt über
  for (const [i, name] of ['Home Waters', 'North Atlantic', 'Arctic', 'Tropics', 'Ash Island'].entries()) {
    if (i % 2) await p.locator('.pin').nth(i).click();
    else await p.keyboard.press(`Digit${i + 1}`);
    assert.equal(await p.locator('.area h2').textContent(), name);
    assert.equal(await p.evaluate("(() => { const e = document.querySelector('.area'); return e.scrollHeight - e.clientHeight; })()"), 0, `${w}: ${name}`);
  }
  await p.keyboard.press('ArrowLeft');
  assert.equal(await p.locator('.area h2').textContent(), 'Tropics');
  assert.equal(await p.locator('.foe-row:not(:disabled)').count(), 0, 'in den Tropen ist noch nichts offen');
  await p.keyboard.press('Digit1');
  await p.screenshot({ path: `.shots/z/chart-karte-${w}.png` });
  await p.locator('.foe-row', { hasText: 'Trawler' }).click();
  assert.equal(await p.locator('.seachart:visible').count(), 0);
  assert.equal(await goal(p), 'Trawler');
  assert.deepEqual(await saved(p, 'target, flag'), { target: 'trawler' });
  // N öffnet und schliesst, Esc schliesst; dahinter passiert nichts
  await p.keyboard.press('n');
  assert.equal(await p.locator('.seachart:visible').count(), 1);
  await p.keyboard.press('n');
  await p.keyboard.press('n');
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('.seachart:visible').count(), 0);
  assert.equal(await p.evaluate('game.battle.phase'), 'idle');
  await close();
  return `öffnen, blättern, Ziel nehmen, passt auf ${w}×${h}`;
}

const PARTS = {
  karte: () => leaf(1280, 720),
  schmal: () => leaf(1024, 700),
  breit: () => leaf(1680, 1000),
  /** Flaggschiff wählen, neu laden, versenken, Abrechnung */
  async flagge() {
    const { p, close } = await open();
    await ready(p, HOME);
    await p.keyboard.press('n');
    await p.locator('.foe-row', { hasText: 'Sea Rat' }).click();
    assert.match(await goal(p), /^Sea Rat/);
    assert.deepEqual(await saved(p, 'flag'), { flag: 'home' });
    // nach dem Neuladen ist es noch gewählt
    await p.reload();
    await p.waitForFunction('window.game');
    await p.waitForSelector('#loading', { state: 'detached', timeout: frist(25000) });
    await p.locator('.onward:visible').click();
    assert.match(await goal(p), /^Sea Rat/);
    await p.evaluate('game.pilot.on = true; game.battle.peace = true');
    const before = await p.evaluate('({ coins: game.save.coins, sunk: { ...game.save.sunk } })');
    const promise = await p.locator('.goal:visible small').first().textContent();
    assert.match(promise, /^1 hit to sink/);
    await p.locator('.start:visible, button:visible', { hasText: /^Launch$/ }).first().click();
    await flying(p);
    assert.equal(await p.locator('.foe strong').textContent(), 'Sea Rat');
    assert.equal(await p.evaluate('game.battle.mission.ship.hp'), 460);
    assert.equal(await p.evaluate('game.run(() => !!game.battle.state(), 9); game.battle.state().guards.length'), 2, 'zwei Schnellboote fahren mit');
    await shot(p);
    await p.waitForSelector('.sheet.card.on', { timeout: frist(9000) });
    const card = await p.locator('.sheet.card').innerText();
    assert.match(card, /^Sea Rat sunk/);
    assert.match(card, /Area clear: Home Waters/);
    const after = await p.evaluate('({ coins: game.save.coins, sunk: { ...game.save.sunk }, flags: game.save.flags, target: game.save.target, kills: game.save.kills.patrol })');
    assert.deepEqual([after.sunk, after.flags, after.kills], [before.sunk, { home: 1 }, 1], 'zählt eigens, der Rumpf schaltet nichts frei');
    assert.ok(after.coins >= before.coins + 950);
    // nochmals: wieder das Flaggschiff
    await p.locator('.sheet.card [data-primary]').click();
    await flying(p);
    assert.equal(await p.evaluate('game.battle.mission.ship.name'), 'Sea Rat');
    await p.keyboard.press('Escape');
    await p.waitForFunction("game.battle.phase === 'idle'");
    await p.keyboard.press('n');
    assert.match(await p.locator('.foe-row[data-flag]').innerText(), /Sunk 1×/);
    // im Zielfeld mit dem Pfeil zurück zu den gewöhnlichen Schiffen
    await p.keyboard.press('Escape');
    await p.locator('.goal .step:visible').first().click();
    assert.equal(await goal(p), 'Trawler');
    assert.deepEqual(await saved(p, 'flag, target'), { target: 'trawler' });
    await close();
    return 'Name, Zähigkeit, Geleit, Lohn und Karte stimmen überein';
  },
  /** drei Wellen, dann von Hand aufhören */
  async wellen() {
    const { p, close } = await open();
    await ready(p, HOME);
    const before = await p.evaluate('JSON.stringify([game.save.sunk, game.save.streak, game.save.orders, game.save.target])');
    await p.keyboard.press('n');
    await p.locator('.endless').click();
    await flying(p);
    const seen = [];
    for (let i = 0; i < 3; i++) {
      seen.push(await p.evaluate("[game.battle.mission.ship.name, game.battle.mission.left, document.querySelectorAll('.ammo > *').length].join(' ')"));
      await samen(p, 5);
      await shot(p);
      assert.equal(await p.evaluate('game.battle.mission.hp'), 0, `Welle ${i + 1}`);
      await p.waitForFunction(`game.battle.mission?.ship.name.startsWith('Wave ${i + 2}') && game.battle.phase === 'fly'`, null, { timeout: frist(9000) });
    }
    assert.deepEqual(seen, ['Wave 1: Skiff 7 8', 'Wave 2: Torpedo Boat 8 9', 'Wave 3: Trawler 9 10']);
    const coins = await p.evaluate('game.save.coins');
    assert.ok(coins >= 240 && coins < 700, `${coins} Coins`);
    assert.deepEqual(await saved(p, 'coins'), { coins }, 'jede Welle ist sofort sicher');
    await p.keyboard.press('Escape');
    await p.waitForSelector('.sheet.card.on');
    assert.match(await p.locator('.sheet.card').innerText(), /^3 ships sunk[\s\S]*1\. Skiff[\s\S]*3\. Trawler[\s\S]*Longest patrol yet/);
    assert.deepEqual([await p.evaluate('game.save.coins'), await p.evaluate('game.save.patrol')], [coins, 3]);
    assert.equal(await p.evaluate('JSON.stringify([game.save.sunk, game.save.streak, game.save.orders, game.save.target])'), before, 'keine Befehle, keine Serie, nichts frei');
    await p.screenshot({ path: '.shots/z/chart-wellen.png' });
    await ruhe(p);
    await p.keyboard.press('Escape');
    await p.waitForFunction("game.battle.phase === 'idle'");
    // danach ist ein gewöhnlicher Einsatz wieder gewöhnlich
    await p.evaluate("game.go('dinghy')");
    await flying(p);
    await shot(p);
    await p.waitForSelector('.sheet.card.on', { timeout: frist(9000) });
    assert.match(await p.locator('.sheet.card').innerText(), /^Skiff sunk/);
    assert.equal(await p.evaluate('game.save.sunk.dinghy'), 4);
    await close();
    return 'Vorrat, Nachschub, Lohn je Welle, Schlusskarte';
  },
  /** der Vorrat geht zu Ende */
  async schluss() {
    const { p, close } = await open(1024, 700);
    await ready(p, ALL);
    // die Pause nach dem Untergang ist hier nur kurz
    await p.evaluate('{ const real = window.setTimeout; window.setTimeout = (go, ms, ...a) => real(go, ms > 2000 ? 250 : ms, ...a); } game.save.patrol = 5; void game.startPatrol()');
    await flying(p);
    assert.equal(await p.evaluate('game.battle.mission.ship.name'), 'Wave 1: Frigate');
    // sieben Siege vortäuschen: eine Rakete genügt
    for (let i = 0; i < 7; i++) {
      await p.evaluate('game.battle.mission.hp = 1');
      await shot(p);
      await p.waitForFunction(`game.battle.mission?.ship.name.startsWith('Wave ${i + 2}') && game.battle.phase === 'fly'`, null, { timeout: frist(9000) });
    }
    // mehr als zwölf passen nicht an Bord
    assert.equal(await p.locator('.ammo > *').count(), 12);
    // jetzt die letzte Rakete, und die geht daneben
    await p.evaluate('game.battle.mission.left = 0; game.pilot.missY = 90');
    await shot(p);
    await p.waitForSelector('.sheet.card.on', { timeout: frist(9000) });
    const card = await p.locator('.sheet.card').innerText();
    assert.match(card, /^7 ships sunk\s+First 2[\s\S]*3\. [\s\S]*7\. [\s\S]*Longest patrol yet/);
    const box = await p.evaluate("(() => { const r = document.querySelector('.sheet.card').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()");
    assert.ok(box, 'Karte passt');
    await p.screenshot({ path: '.shots/z/chart-schluss.png' });
    await p.locator('.sheet.card [data-primary]').click();
    await flying(p);
    assert.deepEqual(await p.evaluate('[game.battle.mission.ship.name, game.battle.mission.left]'), ['Wave 1: Frigate', 7]);
    await p.keyboard.press('Escape');
    await p.waitForFunction("game.battle.phase === 'idle'");
    assert.equal(await p.evaluate('game.save.patrol'), 7);
    await close();
    return 'leer geschossen: Karte mit den letzten fünf, Bestwert, noch einmal';
  },
  /** Testgelände und Schuss aus der Zentrale: offene See wie immer */
  async ruhe() {
    const { p, close } = await open();
    await ready(p, ALL);
    await p.evaluate("game.go('cruiser')");
    await flying(p);
    await p.evaluate('game.run(() => true, 1); game.draw(1, 0.016)');
    const look = () => p.evaluate("({ snow: game.battle.stage.env.weather.flakes ?? 0, tint: game.battle.stage.env.weather.tint?.[0] === 0.8, land: !!game.battle.scene.getObjectByName('scenery') })");
    assert.deepEqual(await look(), { snow: 0.55, tint: true, land: true });
    await p.keyboard.press('Escape');
    await p.waitForFunction("game.battle.phase === 'idle'");
    assert.equal((await look()).land, false, 'aufgeräumt');
    // zurück aus dem Einsatz steht man auf dem Flugfeld, getestet wird an der Werkbank
    await p.locator('.line-head .back:visible').click();
    await p.locator('button:visible', { hasText: /^Test flight$/ }).click();
    await flying(p);
    assert.deepEqual(await look(), { snow: 0, tint: false, land: false });
    await p.keyboard.press('Escape');
    await p.waitForFunction("game.battle.phase === 'idle'");
    await p.evaluate("game.watch('word'); document.querySelector('.central [data-primary]').click(); game.tick(() => game.central.watch.contacts.length > 0, 200, 0.1); void game.shootAt(Object.assign(game.central.watch.contacts[0], { x: 3000, z: -9000 }))");
    await flying(p);
    assert.deepEqual(await look(), { snow: 0, tint: false, land: false });
    await close();
    return 'Testgelände und Zentrale ohne Seegebiet';
  },
  /** eine Rakete, die am Schiff vorbei auf die Insel fliegt, schlägt dort ein */
  async insel() {
    const { p, close } = await open();
    await ready(p, ALL);
    await p.evaluate("game.go('carrier')");
    await flying(p);
    const hill = await p.evaluate(`(() => { const s = game.battle.scene.getObjectByName('scenery'); game.run(() => game.battle.state()?.flight.phase === 'burn', 12); const f = game.battle.state().flight; window.f = f; f.pos.x = s.position.x + 780; f.pos.z = s.position.z - 2900; f.pos.y = 14; game.pilot.on = false; return game.battle.phase; })()`);
    assert.equal(hill, 'fly');
    await p.evaluate("game.run(() => game.battle.phase !== 'fly', 20)");
    const end = await p.evaluate('({ phase: game.battle.phase, y: window.f.pos.y, whole: game.battle.mission.hp === game.battle.mission.ship.hp })');
    assert.ok(end.phase === 'impact' && end.y > 2 && end.whole, `im Hang, nicht im Wasser: ${JSON.stringify(end)}`);
    await p.evaluate('game.draw(1, 0.016)');
    await p.screenshot({ path: '.shots/z/chart-insel.png' });
    await close();
    return `Einschlag auf ${end.y.toFixed(0)} m Höhe`;
  },
  /** Gebiete wechseln lässt nichts liegen */
  async speicher() {
    const { p, close } = await open();
    await ready(p, ALL);
    const count = () => p.evaluate('({ g: game.renderer.info.memory.geometries, t: game.renderer.info.memory.textures, p: game.renderer.info.programs.length })');
    const seen = [];
    for (let round = 0; round < 4; round++) {
      for (const id of ['dinghy', 'corvette', 'cruiser', 'carrier', 'battleship']) {
        await p.evaluate(`game.go('${id}')`);
        await flying(p);
        await p.evaluate('game.run(() => true, 0.1); game.draw(1, 0.016); game.toWorkshop(); game.draw(2, 0.016)');
      }
      seen.push(await count());
    }
    // ein Leck wächst in jeder Runde; ein seltener Effekt, der erst später zum ersten Mal auftaucht, nur einmal
    for (const k of ['g', 't', 'p']) assert.ok(seen.slice(1).some((s, i) => s[k] <= seen[i][k]), JSON.stringify(seen));
    await close();
    return `gleich viel nach jeder Runde: ${JSON.stringify(seen.at(-1))}`;
  }
};
let bad = 0;
for (const [name, part] of Object.entries(PARTS)) {
  if (only && !only.includes(name)) continue;
  const stop = setTimeout(() => { console.log(`✖ ${name}: Zeit um`); process.exit(1); }, 28000);
  try {
    console.log(`✔ ${name}: ${await part()}`);
  } catch (e) {
    bad++;
    console.log(`✖ ${name}: ${e.stack?.slice(0, 1400)}`);
  }
  clearTimeout(stop);
}
if (errors.length) console.log(`✖ Seitenfehler: ${errors.slice(0, 3).join('\n').slice(0, 1200)}`);
process.exit(bad || errors.length ? 1 : 0);
