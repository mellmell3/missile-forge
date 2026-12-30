/** Ziele an Land von Hand gespielt: TEIL=foto,mock,boden,kopf,speicher,groessen node tools/check-land.mjs */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { frist, ruhe } from './warten.mjs';
const only = process.env.TEIL?.split(',');
const errors = [];
const HEAVY = 'nose-7 charge-1 body-4 body-3 engine-3 | fin-2@4.6';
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
const run = (p, until, max = 60) => p.evaluate(`game.run(() => ${until}, ${max})`);
const state = (p) => p.evaluate(`({ phase: game.battle.phase, sites: game.battle.sites.map((s) => ({ x: s.x, z: s.z, real: s.real, gone: s.gone })), marked: game.battle.marked, left: game.battle.mission?.left, hp: game.battle.mission?.hp })`);
/** Einsatz starten; bis die Drohne fliegt */
const start = async (p, id, design = HEAVY) => {
  await p.evaluate(`game.build('${design}'); game.battle.peace = true; game.go('${id}')`);
  await p.waitForFunction("game.battle.phase !== 'idle'");
  await run(p, 'true', 0.02);
};
/** Bilder überspringen und den Platz wählen */
const pick = async (p, real) => {
  await p.keyboard.press('Enter');
  await run(p, 'true', 0.02);
  await p.waitForSelector('.lighttable:not([hidden])');
  const { sites } = await state(p);
  const at = sites.findIndex((s) => s.real === real && !s.gone);
  await p.keyboard.press(`Digit${at + 1}`);
  return at;
};

const PARTS = {
  /** Drohne von Hand: steuern, auslösen, Leuchttisch, wählen */
  async foto() {
    const { p, close } = await open();
    await start(p, 'station');
    let s = await state(p);
    assert.equal(s.phase, 'recon');
    assert.equal(s.sites.length, 3);
    assert.equal(s.sites.filter((x) => x.real).length, 1);
    assert.equal(s.left, 4, 'noch keine Rakete weg');
    assert.equal(await p.evaluate("getComputedStyle(document.querySelector('.hud .gauges')).visibility"), 'hidden');
    // gleich am Anfang: nur Heide im Bild
    await p.keyboard.press('Space');
    await p.evaluate('game.draw(1, 0)');
    assert.match(await p.textContent('.recon .note'), /Nothing on this one/);
    for (const site of s.sites) {
      // mit A und D über den Platz lenken
      for (let i = 0; i < 60; i++) {
        const at = await p.evaluate('({ x: game.battle.drone.at.x, z: game.battle.drone.at.z })');
        if (at.x > site.x - 8) break;
        const key = site.z - at.z > 6 ? 'KeyD' : site.z - at.z < -6 ? 'KeyA' : null;
        if (key) await p.keyboard.down(key);
        await run(p, 'false', Math.min(0.2, Math.max(0.03, (site.x - 6 - at.x) / 74)));
        if (key) await p.keyboard.up(key);
      }
      await p.keyboard.press('Space');
      await p.evaluate('game.draw(2, 0); game.draw(3, 0)');
      assert.match(await p.textContent('.recon .note'), /Site [ABC] on film$/, 'mittig getroffen');
    }
    assert.equal(await p.locator('.film i[data-used]').count(), 4);
    await run(p, 'game.battle.drone.done', 20);
    await p.waitForSelector('.lighttable:not([hidden])');
    assert.equal(await p.locator('.print img').count(), 3);
    assert.equal(await p.locator('.unexposed').count(), 0);
    // nur ein Bild je Platz, und sie sind verschieden und nicht schwarz
    const light = await p.evaluate(`Promise.all([...document.querySelectorAll('.print img')].map(async (img) => { await img.decode(); const c = document.createElement('canvas'); c.width = 48; c.height = 36; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 48, 36); const d = x.getImageData(0, 0, 48, 36).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i]; return n / (d.length / 4); }))`);
    for (const n of light) assert.ok(n > 35 && n < 225, `Helligkeit ${light.map(Math.round)}`);
    s = await state(p);
    assert.equal(s.phase, 'recon');
    const real = s.sites.findIndex((x) => x.real);
    await p.click(`.print:nth-child(${real + 1})`);
    s = await state(p);
    assert.equal(s.phase, 'fly');
    assert.equal(s.marked, real);
    assert.equal(s.left, 3);
    assert.ok(await p.isHidden('.recon'));
    assert.equal(await p.evaluate('game.battle.camera.fov'), 56);
    // Klammer steht auf dem gewählten Platz
    await run(p, 'game.battle.readout.distance < 1500');
    const gap = await p.evaluate('Math.abs(game.battle.state().marked.x - game.battle.sites.find((s) => s.real).x)');
    assert.equal(gap, 0);
    await close();
    return 'Drohne von Hand, 3 Bilder, Wahl mit der Maus';
  },
  /** erst die Attrappe, dann das echte Ziel, bis zur Abrechnung */
  async mock() {
    const { p, close } = await open();
    await start(p, 'station');
    const first = await pick(p, false);
    await p.evaluate('game.pilot.on = true');
    await run(p, "game.battle.phase === 'impact'");
    assert.match(await p.textContent('.banner'), /Plywood/);
    let s = await state(p);
    assert.equal(s.hp, 620, 'Attrappe kostet das Ziel nichts');
    assert.ok(s.sites[first].gone);
    // die Bilder kommen von selbst wieder, die Attrappe ist durchgestrichen
    await p.waitForSelector('.lighttable:not([hidden])', { timeout: frist(6000) });
    assert.ok(await p.isDisabled(`.print:nth-child(${first + 1})`));
    assert.match(await p.textContent(`.print:nth-child(${first + 1})`), /Decoy/);
    const real = s.sites.findIndex((x) => x.real);
    await p.keyboard.press(`Digit${first + 1}`);
    assert.ok(await p.isVisible('.lighttable'), 'durchgestrichen lässt sich nicht wählen');
    await p.keyboard.press(`Digit${real + 1}`);
    await p.waitForSelector('.sheet [data-primary]');
    // nochmals zu den Bildern und zurück
    await p.click('.sheet .quiet');
    await p.keyboard.press('Escape');
    assert.ok(await p.isHidden('.recon'), 'Esc legt nur die Bilder weg');
    assert.equal((await state(p)).marked, real);
    for (let i = 0; i < 3 && (await state(p)).hp > 0; i++) {
      await p.click('.sheet [data-primary]');
      s = await state(p);
      assert.equal(s.phase, 'fly');
      assert.equal(s.marked, real);
      await run(p, "game.battle.phase === 'impact'");
      assert.match(await p.textContent('.banner'), /Hit|destroyed/);
      await run(p, 'false', 6);
      if ((await state(p)).hp > 0) await p.waitForSelector('.sheet [data-primary]');
    }
    await p.waitForSelector('.sheet.card', { timeout: frist(8000) });
    assert.match(await p.textContent('.sheet h2'), /Radar Site destroyed/);
    assert.ok(await p.locator('.hits img').count(), 'Trefferkarte');
    const save = JSON.parse(await p.evaluate("localStorage.getItem('missile-forge')"));
    assert.equal(save.sunk.station, 1);
    assert.equal(save.kills.station, 1);
    assert.equal(save.target, 'dinghy', 'Ziel in der Werkstatt springt nicht um');
    assert.ok(save.coins > 700);
    // neu laden: alles noch da
    await p.reload();
    await p.waitForFunction('window.game', null, { timeout: frist(20000) });
    assert.equal(await p.evaluate('game.save.sunk.station'), 1);
    await close();
    return `Attrappe, dann echt; ${save.coins} Coins`;
  },
  /** daneben in den Hang, dicht daneben, Torpedo am Strand */
  async boden() {
    const { p, close } = await open();
    await start(p, 'bunker');
    await pick(p, true);
    await p.evaluate('game.pilot.on = true; game.pilot.missX = 120; window.kinds = []; const n = game.battle.onNoise; game.battle.onNoise = (k, ...r) => { kinds.push(k); n(k, ...r); }');
    await run(p, "game.battle.phase === 'impact'");
    assert.match(await p.textContent('.banner'), /^MissPassed [\d,]+ yd (left|right)$/);
    assert.ok(!(await p.evaluate("kinds.includes('splash')")), 'kein Platschen an Land');
    assert.ok(await p.evaluate("kinds.includes('blast')"));
    await run(p, 'false', 0.6);
    await p.screenshot({ path: '.shots/z/land-boden.png' });
    // zwischen die Gebäude: halbe Wirkung
    await p.waitForSelector('.sheet [data-primary]');
    await p.evaluate('game.pilot.missX = 0; game.pilot.on = false');
    await p.click('.sheet [data-primary]');
    await p.evaluate(`(() => { const { flight: f, marked: m } = game.battle.state(); game.battle.dropNow(); game.run(() => f.phase === 'burn', 3); Object.assign(f.pos, { x: m.x - 27, y: m.y + 30, z: m.z + 12 }); f.pitch = -1.5; f.speed = 100; f.yaw = 0; })()`);
    await run(p, "game.battle.phase === 'impact'", 5);
    const s = await state(p);
    assert.ok(s.hp < 1500 && s.hp > 1100, `Druckwelle: ${s.hp}`);
    assert.match(await p.textContent('.banner'), /Hit/);
    await p.evaluate('game.toWorkshop()');
    // Torpedo: läuft und endet am Strand
    await p.evaluate("game.save.sunk = {}");
    await start(p, 'base', 'nose-12 body-3 body-2 engine-3 | fin-2@4.6');
    assert.equal((await state(p)).phase, 'fly', 'ohne Attrappen keine Drohne');
    await p.evaluate('game.pilot.on = true; game.pilot.missY = -45; game.pilot.missX = 60');
    await run(p, 'game.battle.readout.swim');
    assert.ok(await p.evaluate('game.battle.readout.swim'));
    await p.evaluate('game.pilot.on = false');
    await run(p, "game.battle.phase === 'impact'", 40);
    assert.equal((await state(p)).hp, 2600, 'die Basis merkt nichts');
    assert.match(await p.textContent('.banner'), /Miss|Patrol|Corvette/);
    await close();
    return `Hang, Druckwelle (${1500 - s.hp}) und Strand`;
  },
  /** Suchkopf folgt der Wahl, die Motte findet das echte Radar */
  async kopf() {
    const { p, close } = await open();
    await start(p, 'station', 'nose-1 seek-1 charge-1 body-4 body-3 engine-3 | fin-2@4.6');
    await pick(p, false);
    await run(p, 'game.battle.readout.lock', 40);
    assert.ok(await p.evaluate('game.battle.readout.lock'), 'Suchkopf hat etwas');
    await run(p, "game.battle.phase === 'impact'", 40);
    assert.match(await p.textContent('.banner'), /Plywood/, 'er fällt auf die Attrappe herein');
    await p.evaluate('game.toWorkshop()');
    await start(p, 'station', 'nose-9 charge-1 body-4 body-3 engine-3 | fin-2@4.6');
    // Funkstille aus: hier geht es nur um das Ziel
    await pick(p, false);
    const real = (await state(p)).sites.find((x) => x.real);
    await run(p, 'game.battle.readout.lock', 40);
    assert.ok(await p.evaluate('game.battle.readout.lock'), 'Motte hört das Radar');
    await run(p, `game.battle.phase === 'impact' || Math.abs(game.battle.state().flight.pos.x - ${real.x}) < 60 && game.battle.state().flight.pos.z < 700`, 40);
    assert.ok(await p.evaluate(`game.battle.phase === 'impact' || Math.abs(game.battle.state().flight.pos.x - ${real.x}) < 60`), 'sie fliegt zum echten');
    await close();
    return 'Fernsehkopf auf die Attrappe, Motte zum echten Radar';
  },
  async speicher() {
    const { p, close } = await open(900, 600);
    await p.evaluate(`game.build('${HEAVY}'); game.battle.peace = true; game.pilot.on = true`);
    const seen = [];
    for (const id of ['station', 'bunker', 'base', 'station', 'bunker', 'base', 'station', 'bunker', 'base']) {
      await p.evaluate(`game.go('${id}')`);
      await p.waitForFunction("game.battle.phase !== 'idle'");
      await p.evaluate("if (game.battle.phase === 'recon') game.battle.mark(game.battle.sites.findIndex((s) => s.real)); game.battle.mission.hp = 60");
      await run(p, "game.battle.phase === 'impact'");
      await run(p, 'false', 2);
      await p.evaluate('game.toWorkshop(); game.draw(1, 0.016)');
      seen.push(await p.evaluate('[game.renderer.info.memory.geometries, game.renderer.info.memory.textures, game.battle.scene.children.length]'));
    }
    assert.deepEqual(seen[8], seen[5], `Speicher wächst: ${JSON.stringify(seen)}`);
    await close();
    return `Speicher bleibt gleich: ${seen[8]}`;
  },
  /** kleinere Fenster: Leuchttisch und Leiste passen */
  async groessen() {
    const out = [];
    for (const [w, h] of [[1024, 640], [1440, 900]]) {
      const { p, close } = await open(w, h);
      await start(p, 'station');
      const fits = (q) => p.evaluate((s) => [...document.querySelectorAll(s)].every((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }), q);
      assert.ok(await fits('.dronebar button, .film'), `${w}: Leiste`);
      await p.keyboard.press('Enter');
      await run(p, 'true', 0.02);
      await ruhe(p);
      assert.ok(await fits('.lighttable :is(.print, .glass, h2, p)'), `${w}: Leuchttisch`);
      assert.equal(await p.locator('.unexposed').count(), 3);
      // Esc: ohne Schuss zurück in die Werkstatt
      await p.keyboard.press('Escape');
      await ruhe(p);
      assert.ok(await p.isVisible('.purse'));
      assert.ok(await p.isHidden('.recon'));
      await close();
      out.push(`${w}×${h}`);
    }
    return out.join(', ');
  }
};
const stop = setTimeout(() => { console.log('Zeit um'); process.exit(1); }, 58000);
const names = Object.keys(PARTS).filter((n) => !only || only.includes(n));
const done = await Promise.allSettled(names.map((n) => PARTS[n]()));
clearTimeout(stop);
done.forEach((d, i) => console.log(d.status === 'fulfilled' ? `✔ ${names[i]}: ${d.value}` : `✖ ${names[i]}: ${d.reason?.stack ?? d.reason}`));
if (errors.length) console.log('Fehler auf der Seite:\n', [...new Set(errors)].join('\n'));
process.exit(done.some((d) => d.status === 'rejected') || errors.length ? 1 : 0);
