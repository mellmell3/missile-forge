/** Angriffsplan und Salve von Hand gespielt: TEIL=wahl,tief,verlust,salve,wrack,abschuss,flut,esc,speicher,weit,holz,geleit,land node tools/check-salvo.mjs */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { frist } from './warten.mjs';
const only = process.env.TEIL?.split(',');
const errors = [];
const HEAVY = 'nose-6 charge-1 body-2 body-2 engine-3 | fin-2@3.4';
const LONG = 'nose-7 body-1 body-4 body-4 engine-4 | fin-2@4.6';
const LIGHT = 'nose-2 charge-1 body-2 body-2 engine-2 | fin-2@3.6';
const open = async (width = 1280, height = 720) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width, height } });
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(process.env.MF ?? 'http://localhost:5183/');
  await p.waitForFunction('window.game', null, { timeout: frist(25000) });
  await p.waitForSelector('#loading', { state: 'detached', timeout: frist(25000) });
  // mitschreiben, was gemeldet wird
  await p.evaluate(`{ window.log = []; for (const k of ['onNext', 'onImpact']) { const was = game.battle[k]; game.battle[k] = (o, d, z, g) => { log.push([k === 'onNext' ? 'next' : 'end', o, Math.round(d)].join(' ')); was(o, d, z, g); }; } }`);
  return { p, close: () => b.close() };
};
const run = (p, until, max = 60) => p.evaluate(`game.run(() => ${until}, ${max})`);
const state = (p) => p.evaluate(`(() => { const m = game.battle.mission; return { phase: game.battle.phase, wing: game.battle.wing, left: m?.left, all: m?.ship.missiles, hp: m?.hp, max: m?.ship.hp, shots: m?.shots.map((s) => s.outcome), extra: m?.extra, log, carry: game.battle.carry, objects: game.battle.scene.children.length }; })()`);
const start = async (p, id, { design = HEAVY, run: how = 'level', salvo = 1, jet, peace = true } = {}) => {
  await p.evaluate(`game.build('${design}'); game.save.tech = game.everything(); game.save.run = '${how}'; game.save.salvo = ${salvo}; ${jet === undefined ? 'delete game.save.plane' : `game.save.plane = ${jet}`}; game.battle.peace = ${peace}; game.pilot.on = true; log.length = 0; game.go('${id}')`);
  await p.waitForFunction("game.battle.phase !== 'idle'");
  await run(p, 'true', 0.02);
};
/** Bilder überspringen und den echten Platz oder eine Attrappe wählen */
const pick = async (p, real) => {
  await p.keyboard.press('Enter');
  await run(p, 'true', 0.02);
  await p.waitForSelector('.lighttable:not([hidden])');
  await p.keyboard.press(`Digit${1 + (await p.evaluate(`game.battle.sites.findIndex((s) => s.real === ${real})`))}`);
};
const banner = (p) => p.textContent('.hud .banner');
const seen = (p, sel) => p.evaluate(`(() => { const e = document.querySelector('${sel}'); return !!e && getComputedStyle(e).visibility === 'visible' && getComputedStyle(e).display !== 'none'; })()`);

const PARTS = {
  /** Reihe in der Werkstatt: Anflug, Salve, Flugzeug */
  async wahl() {
    for (const [w, h] of [[1280, 720], [1024, 700]]) {
      const { p, close } = await open(w, h);
      await p.evaluate(`game.build('${LIGHT}'); game.save.tech = game.everything(); for (const s of ['dinghy', 'speedboat', 'trawler', 'patrol', 'corvette', 'frigate', 'cruiser', 'carrier']) game.save.sunk[s] = 1; game.save.target = 'corvette'; game.panel.refresh()`);
      await p.evaluate("game.panel.turnTo('line')");
      const pick = (name) => p.locator('.attack button:visible', { has: p.locator('strong', { hasText: new RegExp(`^${name}$`) }) });
      const pressed = () => p.locator('.attack [aria-pressed="true"]:visible strong').allTextContents();
      const goalName = () => p.locator('.goal:visible strong, .goal:visible b').first().textContent();
      const before = await goalName();
      assert.deepEqual(await pressed(), ['Normal', '×1'], `${w}: Vorgabe`);
      await pick('×2').click();
      await pick('Low').click();
      assert.deepEqual(await pressed(), ['Low', '×2']);
      assert.deepEqual(await p.evaluate('[game.save.run, game.save.salvo]'), ['low', 2]);
      assert.deepEqual(await p.evaluate("(({ run, salvo }) => [run, salvo])(JSON.parse(localStorage.getItem('missile-forge')))"), ['low', 2], 'bleibt gespeichert');
      assert.equal(await pick('×4').isDisabled(), true, 'die F-35C hat zwei Aufhängungen');
      // älteres Flugzeug mit vier Aufhängungen
      const older = p.locator('.fleet button[aria-label="Older aircraft"]:visible');
      await older.click();
      assert.match(await p.locator('.plane:visible').textContent(), /Hornet4 × /);
      await pick('×4').click();
      assert.deepEqual(await pressed(), ['Low', '×4']);
      const size = await p.evaluate("[...document.querySelectorAll('.side')].filter((e) => e.offsetParent).map((e) => { const all = [...e.querySelectorAll('button')].filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect()); return { over: e.scrollHeight - e.clientHeight, right: Math.max(...all.map((r) => r.right)), bottom: Math.max(...all.map((r) => r.bottom)) }; })[0]");
      assert.ok(size.over <= 1 && size.right <= w && size.bottom <= h, `${w}×${h}: ${JSON.stringify(size)}`);
      await p.screenshot({ path: `.shots/z/salvo-wahl-${w}.png` });
      // wo niemand schiesst, gibt es keinen tiefen Anflug; die Wahl bleibt gemerkt
      const back = p.locator('.goal .step[aria-label]:visible').first();
      for (let i = 0; i < 9 && !(await pick('Low').isDisabled()); i++) await back.click();
      assert.equal(await pick('Low').isDisabled(), true, `kein unbewaffnetes Ziel gefunden (${before})`);
      assert.equal((await pressed())[0], 'Normal');
      assert.equal(await p.evaluate('game.save.run'), 'low');
      await close();
    }
    return 'Anflug, Salve und Flugzeug wählen, merken, passt auf 1024 × 700';
  },
  /** tief: mit A und D schlängeln, mit der Leertaste abwerfen */
  async tief() {
    const { p, close } = await open();
    await start(p, 'frigate', { run: 'low' });
    await p.evaluate('game.pilot.on = false');
    assert.equal(await p.textContent('.hud .hint'), 'A and D to weave. Space drops');
    assert.equal(await seen(p, '.hud .hull'), true, 'Zustand des Flugzeugs');
    assert.match(await p.textContent('.hud .hull'), /Aircraft/);
    assert.equal(await seen(p, '.hud .fuel'), false);
    const roll = () => p.evaluate('game.battle.state().flight.yaw');
    const straight = await roll();
    await p.keyboard.down('KeyD');
    await run(p, 'false', 0.8);
    await p.keyboard.up('KeyD');
    const right = await roll();
    assert.ok(right < straight - 0.2, `D geht nach rechts: ${straight} → ${right}`);
    await p.keyboard.down('KeyA');
    await run(p, 'false', 1.3);
    await p.keyboard.up('KeyA');
    assert.ok((await roll()) > straight + 0.05);
    await run(p, 'game.battle.readout.distance < 800', 12);
    assert.match(await p.textContent('.hud .bonus'), /^\+\$/);
    await p.screenshot({ path: '.shots/z/salvo-tief.png' });
    await p.keyboard.press('Space');
    await p.evaluate('game.pilot.on = true');
    await run(p, 'false', 0.1);
    let s = await state(p);
    assert.equal(s.carry, 0);
    assert.match(await p.textContent('.hud .hull'), /Airframe/);
    await run(p, "game.battle.phase === 'impact'", 20);
    s = await state(p);
    assert.deepEqual(s.shots, ['hit']);
    const from = await p.evaluate('game.battle.mission.shots[0].from');
    assert.ok(from > 700 && from < 830, `abgeworfen bei ${from}`);
    // wer nicht abwirft, dem fällt sie bei 470 m von selbst
    await run(p, 'false', 1.5);
    await p.waitForSelector('.hud [data-primary]');
    await p.keyboard.press('Enter');
    await run(p, 'game.battle.carry > 0', 3);
    await run(p, 'game.battle.carry === 0', 14);
    const gap = await p.evaluate('(() => { const { flight: f, marked: m } = game.battle.state(); return Math.hypot(f.pos.x - m.x, f.pos.z - m.z); })()');
    assert.ok(gap > 440 && gap <= 475, `von selbst bei ${gap}`);
    await close();
    return `tief: Schlängeln, Abwurf bei ${Math.round(from)} m, von selbst bei ${Math.round(gap)} m`;
  },
  /** abgeschossen, bevor sie fällt: Flugzeug und ganze Salve weg, dann geht es weiter */
  async verlust() {
    const { p, close } = await open();
    await start(p, 'battleship', { run: 'low', salvo: 2, peace: false });
    await run(p, 'false', 2);
    await p.evaluate('game.battle.state().flak.hull = 0.01; game.battle.state().flak.hull = 0');
    await run(p, "game.battle.phase === 'impact'", 9);
    let s = await state(p);
    assert.deepEqual([s.shots, s.log, s.left, s.wing], [['jet'], ['end jet 0'], s.all - 2, 0]);
    assert.ok(s.extra.some((e) => e.label === 'Aircraft lost' && e.coins < 0));
    assert.match(await banner(p), /^Aircraft lostCrew picked up$/);
    await run(p, 'false', 1.5);
    await p.waitForSelector('.hud [data-primary]');
    assert.equal(await p.locator('.salvo [aria-pressed="true"]').textContent(), '×2');
    // danach mit einer einzelnen weiter
    await p.locator('.salvo button', { hasText: '×1' }).click();
    assert.equal(await p.textContent('.hud [data-primary]'), 'Next missile');
    await p.keyboard.press('Enter');
    await run(p, 'false', 0.2);
    s = await state(p);
    assert.deepEqual([s.phase, s.left, s.wing], ['fly', s.all - 3, 0]);
    assert.equal(await p.evaluate('game.battle.state().flak.hull > 90'), true, 'neues Flugzeug, heil');
    // Abrechnung: Zeile mit Minus
    await p.evaluate("game.pilot.on = true; game.battle.peace = true; game.battle.mission.hp = 1; game.battle.dropNow()");
    await run(p, "game.battle.phase === 'impact'", 30);
    await run(p, 'false', 1);
    await p.waitForSelector('.card .loss', { timeout: frist(9000) });
    assert.match(await p.textContent('.card .loss'), /Aircraft lost−\$/);
    await p.screenshot({ path: '.shots/z/salvo-verlust.png' });
    await close();
    return 'Flugzeug verloren: Salve weg, Abzug, nächstes Flugzeug fliegt';
  },
  /** vier hintereinander, jede wird übernommen */
  async salve() {
    const { p, close } = await open();
    await start(p, 'corvette', { design: LIGHT, salvo: 4, jet: 2 });
    let s = await state(p);
    assert.deepEqual([s.left, s.wing], [s.all - 4, 3]);
    assert.equal(await p.locator('.hud .ammo [data-air]').count(), 4);
    await run(p, 'game.battle.wing === 2', 40);
    assert.match(await banner(p), /^Hit −.*Next one is yours$/);
    assert.equal(await p.evaluate("getComputedStyle(document.querySelector('.hud .gauges')).visibility"), 'visible', 'weiter lenken');
    assert.equal(await p.locator('.hud .ammo [data-air]').count(), 3);
    const gap = await p.evaluate('game.battle.readout.distance');
    assert.ok(gap > 80 && gap < 420, `die nächste ist ${gap} m dahinter`);
    await run(p, "game.battle.phase === 'impact'", 40);
    s = await state(p);
    assert.deepEqual(s.log.map((x) => x.split(' ').slice(0, 2).join(' ')), ['next hit', 'next hit', 'next hit', 'end hit']);
    assert.equal(s.shots.length, 4);
    await close();
    return `Salve: ${s.log.join(', ')}`;
  },
  /** die erste versenkt: der Rest schlägt ins Wrack ein und ist verbraucht */
  async wrack() {
    const { p, close } = await open();
    await start(p, 'corvette', { design: LIGHT, salvo: 4, jet: 2 });
    await p.evaluate('game.battle.mission.hp = 20');
    await run(p, "game.battle.phase === 'impact'", 40);
    const s = await state(p);
    assert.deepEqual([s.log.length, s.shots, s.left, s.wing], [1, ['sunk'], s.all - 4, 0]);
    // die drei Nachzügler sind zu hören
    const booms = await p.evaluate(`(() => { let n = 0; const was = game.battle.onNoise; game.battle.onNoise = (k, ...a) => { if (k === 'blast') n++; was(k, ...a); }; game.run(() => false, 5.2); game.battle.onNoise = was; return n; })()`);
    assert.ok(booms >= 3, `${booms} Einschläge`);
    await close();
    return `Wrack: ${booms} Nachzügler, ${s.left} Raketen übrig`;
  },
  /** Lenkrakete abgeschossen, die zweite kommt durch; die letzten zwei gehen auch */
  async abschuss() {
    const { p, close } = await open();
    await start(p, 'corvette', { design: LIGHT, salvo: 2, jet: 2 });
    await p.evaluate('game.battle.mission.left = 0; game.battle.peace = false');
    await run(p, 'game.battle.carry === 0 && game.battle.state().flight.time > 6', 20);
    await p.evaluate('game.battle.state().flak.hull = 0');
    await run(p, 'game.battle.wing === 0', 3);
    assert.match(await banner(p), /^Shot down.*Next one is yours$/);
    assert.equal(await p.evaluate('game.battle.state().flak.hull'), 100, 'heile Hülle');
    await p.evaluate('game.battle.peace = true');
    await run(p, "game.battle.phase === 'impact'", 40);
    const s = await state(p);
    assert.deepEqual(s.shots, ['shot', 'hit']);
    await run(p, 'false', 3);
    await p.waitForSelector('.hud .card', { timeout: frist(9000) });
    await close();
    return 'Abschuss: die zweite trifft, danach die Abrechnung';
  },
  /** läuft das Schiff voll, während sie fliegen, kommen alle zurück aufs Konto */
  async flut() {
    const { p, close } = await open();
    await start(p, 'corvette', { design: LIGHT, salvo: 4, jet: 2 });
    await run(p, 'game.battle.carry === 0 && game.battle.state().flight.time > 3', 20);
    await p.evaluate('game.battle.mission.hp = 0.5; game.battle.mission.damage.flood = 40');
    await run(p, "game.battle.phase === 'impact'", 9);
    const s = await state(p);
    assert.deepEqual([s.left, s.wing, s.hp <= 0], [s.all, 0, true]);
    await close();
    return 'Wassereinbruch: alle vier wieder da';
  },
  /** Esc mitten in der Salve: zurück in die Werkstatt, nichts bleibt hängen */
  async esc() {
    const { p, close } = await open();
    await start(p, 'corvette', { design: LIGHT, salvo: 4, jet: 2 });
    await run(p, 'game.battle.wing === 2', 40);
    await p.keyboard.press('Escape');
    await run(p, 'false', 0.5);
    assert.equal((await state(p)).wing, 0);
    await p.evaluate('game.toWorkshop(); game.draw(1, 0.016)');
    const s = await state(p);
    assert.equal(s.phase, 'idle');
    await start(p, 'corvette', { design: LIGHT });
    assert.equal(await p.locator('.hud .ammo [data-air]').count(), 1);
    assert.equal((await state(p)).wing, 0);
    await close();
    return 'Esc: sauber abgebrochen, der nächste Einsatz fliegt einzeln';
  },
  /** weit: vom hohen Abwurf bis zum Schlachtschiff, mit Zulage in der Abrechnung */
  async weit() {
    const { p, close } = await open();
    await start(p, 'battleship', { design: LONG, run: 'far' });
    await run(p, 'game.battle.carry === 0', 6);
    const { gap, high } = await p.evaluate('(() => { const { flight: f, marked: m } = game.battle.state(); return { gap: Math.hypot(f.pos.x - m.x, f.pos.z - m.z), high: f.pos.y }; })()');
    assert.ok(gap > 4700 && gap < 4900 && high > 440, `${gap} m, ${high} m hoch`);
    await p.evaluate('game.battle.mission.hp = 60');
    await run(p, "game.battle.phase === 'impact'", 60);
    const s = await state(p);
    assert.deepEqual(s.shots, ['sunk']);
    await run(p, 'false', 1);
    await p.waitForSelector('.hud .card', { timeout: frist(9000) });
    const text = await p.textContent('.hud .card');
    assert.match(text, /Long shot|bonuses/);
    await close();
    return `weit: Treffer aus ${Math.round(gap)} m, ${text.match(/Long shot[^A-Z]*|\d+ bonuses[^A-Z]*/)?.[0]}`;
  },
  /** die erste trifft eine Attrappe: die zweite fliegt hinterher, danach liegen die Bilder wieder da */
  async holz() {
    const { p, close } = await open();
    await start(p, 'station', { salvo: 2 });
    await pick(p, false);
    // der Autopilot setzt sonst manchmal kurz davor im Boden auf
    await p.evaluate('game.pilot.missY = 1.5');
    await run(p, 'game.battle.wing === 0', 40);
    assert.match(await banner(p), /^Plywood!.*Next one is yours$/);
    await run(p, "game.battle.phase === 'impact'", 40);
    const s = await state(p);
    assert.equal(s.shots[0], 'mock');
    assert.equal(s.shots.length, 2);
    await p.waitForSelector('.lighttable:not([hidden])', { timeout: frist(6000) });
    await close();
    return `Sperrholz: ${s.shots.join(', ')}, danach die Bilder`;
  },
  /** die erste erwischt ein Begleitschiff, die zweite geht weiter auf das Ziel */
  async geleit() {
    const { p, close } = await open();
    await start(p, 'cruiser', { design: LONG, salvo: 2 });
    await p.evaluate('game.pilot.guard = 0');
    await run(p, 'game.battle.wing === 0', 60);
    assert.match(await banner(p), /^Patrol Boat (hit|silenced|sunk).*Next one is yours$/);
    await p.evaluate('game.pilot.guard = -1');
    await run(p, "game.battle.phase === 'impact'", 40);
    const s = await state(p);
    assert.equal(s.shots[0], 'guard');
    assert.equal(s.shots.length, 2);
    await close();
    return `Begleitschiff: ${s.shots.join(', ')}`;
  },
  /** tief über Land: Anflug, Abwurf und wie das Flugzeug über die Hügel wegfliegt */
  async land() {
    const { p, close } = await open();
    await start(p, 'station', { run: 'low' });
    await pick(p, true);
    const shot = (n) => p.screenshot({ path: `.shots/z/salvo-land-${n}.png` });
    await run(p, 'false', 1);
    assert.equal(await seen(p, '.hud .hull'), true);
    await shot(1);
    await run(p, 'game.battle.carry < 0.5', 12);
    await shot(2);
    await run(p, 'game.battle.carry === 0', 3);
    await run(p, 'false', 0.8);
    await shot(3);
    await run(p, 'false', 1.2);
    await shot(4);
    await run(p, "game.battle.phase === 'impact'", 20);
    await shot(5);
    const s = await state(p);
    assert.deepEqual(s.shots, ['hit']);
    await close();
    return `Land: ${s.shots}`;
  },
  async speicher() {
    const { p, close } = await open(900, 600);
    const seen = [];
    for (let i = 0; i < 6; i++) {
      await start(p, 'corvette', { design: LIGHT, salvo: 4, jet: 2 });
      await run(p, i % 2 ? 'game.battle.wing === 1' : "game.battle.phase === 'impact'", 40);
      await run(p, 'false', 1);
      await p.evaluate('game.toWorkshop(); game.draw(1, 0.016)');
      seen.push(await p.evaluate('[game.renderer.info.memory.geometries, game.renderer.info.memory.textures, game.battle.scene.children.length]'));
    }
    assert.deepEqual(seen[5], seen[3], `Speicher wächst: ${JSON.stringify(seen)}`);
    await close();
    return `Speicher bleibt gleich: ${seen[5]}`;
  }
};
let bad = 0;
for (const [name, part] of Object.entries(PARTS)) {
  if (only && !only.includes(name)) continue;
  try {
    console.log('✔', name, await part());
  } catch (e) {
    bad++;
    console.log('✖', name, e.message.slice(0, 900));
  }
}
if (errors.length) console.log('SEITENFEHLER', errors.slice(0, 4).join('\n'));
process.exit(bad || errors.length ? 1 : 0);
