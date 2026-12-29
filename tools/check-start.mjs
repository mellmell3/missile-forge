/**
 * Prüft den Raketenstart in einem eigenen, leeren Browser: TEIL=auto,hand,abbruch,bank,meer,platz,pannen,leer,fest,seite node tools/check-start.mjs [breite x höhe]
 */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const [width, height] = (process.argv[2] ?? '1280x720').split('x').map(Number);
const parts = (process.env.TEIL ?? 'auto').split(',');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); process.exitCode = 1; void b.close(); }, 27000);
const errors = [];
const open = async () => {
  const p = await (await b.newContext({ viewport: { width, height } })).newPage();
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(process.env.MF ?? 'http://localhost:5183/');
  await p.waitForFunction('window.game');
  await p.waitForSelector('#loading', { state: 'detached' });
  await p.evaluate(() => {
    game.renderer.setAnimationLoop(null);
    // spult vor, bis die Bedingung stimmt; gibt die Spielzeit zurück
    window.until = (test, max = 900) => { const f = new Function('r', 's', `return ${test}`); let t = 0; while (t < max && !f(game.launcher.readout, game.launcher.state())) { game.launcher.update(1 / 30); t += 1 / 30; } game.launchHud.frame(); return t; };
  });
  return p;
};
const AUTO = 'sat-2 comp-1 tank-1[s-2] bell-4 ring-1 tank-1[s2] bell-1 | strap-1@2.7';
const HAND = 'sat-1 tank-1[s-3] bell-4 ring-1 tank-1 bell-1';
const read = (p) => p.evaluate(() => { game.launcher.update(1e-4); const { phase, t, height, auto, next, view, rate, pace } = game.launcher.readout; return { phase, t, height, auto, next: next?.label, view, rate, pace, screen: !document.querySelector('.ascent').hidden }; });

const tests = {
  async auto() {
    const p = await open();
    await p.evaluate((t) => { game.rocket(t, 'Test'); game.startLaunch(); }, AUTO);
    assert.equal((await read(p)).phase, 'pad');
    await p.keyboard.press('Space');
    assert.equal((await read(p)).phase, 'count');
    const real = await p.evaluate(() => until("r.phase === 'orbit'"));
    assert.ok(real > 60 && real < 260, `Aufstieg dauert ${real.toFixed(0)} s`);
    await p.keyboard.press('Space');
    assert.equal((await read(p)).phase, 'freed');
    await p.evaluate(() => until("r.phase === 'over'"));
    const save = await p.evaluate(() => JSON.parse(JSON.stringify(game.save)));
    assert.equal(save.sats[0].id, 'sat-2');
    assert.ok(save.firsts.includes('x-orbit') && !save.firsts.includes('x-hand'), save.firsts.join());
    assert.match(await p.textContent('.ascent .sheet h2'), /in orbit/);
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /missile|forge/i.test(k)))).sats.length), 1);
    await p.click('.ascent [data-primary]');
    assert.equal(await p.evaluate(() => game.central.mode), 'plan');
    assert.ok(!(await read(p)).screen);
    return `${real.toFixed(0)} s bis in die Bahn`;
  },
  async hand() {
    const p = await open();
    await p.evaluate((t) => { game.rocket(t, 'Test'); game.startLaunch(); }, HAND);
    await p.keyboard.press('Enter');
    // lenkt mit den echten Tasten der Vorgabe nach
    const end = await p.evaluate(async () => {
      const press = (code, type) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
      const l = game.launcher;
      let down = '';
      let t = 0;
      while (t < 900 && l.readout.phase !== 'orbit' && l.readout.phase !== 'over') {
        l.update(1 / 30);
        t += 1 / 30;
        const { want, pitch, next, phase } = l.readout;
        const off = want - pitch;
        const code = phase !== 'climb' || Math.abs(off) < 0.035 ? '' : off > 0 ? 'KeyA' : 'KeyD';
        if (code !== down) { if (down) press(down, 'keyup'); if (code) press(code, 'keydown'); down = code; }
        if (phase === 'climb' && next?.hot && /Stage|boosters/.test(next.label)) press('Space', 'keydown');
      }
      if (down) press(down, 'keyup');
      return { phase: l.readout.phase, t };
    });
    assert.equal(end.phase, 'orbit', JSON.stringify([end, await read(p)]));
    await p.keyboard.press('Space');
    await p.evaluate(() => until("r.phase === 'over'"));
    assert.ok(await p.evaluate(() => game.save.firsts.includes('x-hand')));
    return `von Hand ${end.t.toFixed(0)} s`;
  },
  async abbruch() {
    const p = await open();
    await p.evaluate((t) => { game.rocket(t, 'Test'); game.startLaunch(); }, HAND);
    // anhalten und weiter, dann vom Startplatz zurück
    await p.keyboard.press('Space');
    await p.evaluate(() => until('r.t > -5'));
    await p.keyboard.press('Space');
    assert.equal((await read(p)).phase, 'pad');
    await p.evaluate(() => { game.launchHud.frame(); });
    await p.click('.ascent .quit');
    assert.ok(!(await read(p)).screen);
    assert.ok(await p.evaluate(() => [...document.querySelectorAll('.benches')].some((e) => e.offsetParent)));
    // von Hand ohne Steuern: fällt zurück, die Karte bietet einen neuen Versuch an
    await p.evaluate(() => { game.startLaunch(); game.launcher.act(); until('r.t > 30'); });
    const kept = await read(p);
    assert.equal(kept.next, 'Stage 2');
    // volle Stufe geht erst beim zweiten Druck
    await p.keyboard.press('Space');
    assert.equal(await p.evaluate(() => game.launcher.state().a.stage), 0);
    await p.keyboard.press('Space');
    assert.equal(await p.evaluate(() => game.launcher.state().a.stage), 1);
    for (const v of ['chase', 'onboard']) { await p.keyboard.press('KeyC'); assert.equal((await read(p)).view, v); }
    await p.keyboard.press('Period');
    assert.equal((await read(p)).pace, 1);
    await p.click('.ascent .quit');
    const t = await p.evaluate(() => until("r.phase === 'over'", 60));
    assert.ok(t < 10, `Abbruch endet nach ${t} s`);
    assert.equal(await p.textContent('.ascent [data-primary]'), 'Fly again');
    await p.keyboard.press('Enter');
    assert.equal((await read(p)).phase, 'pad');
    // Rakete kippt ab und bricht oder schlägt auf
    await p.evaluate(() => { game.launcher.act(); until('r.t > 25'); game.launcher.lean(-1); });
    const crash = await p.evaluate(() => { const t = until("r.phase === 'over'", 400); return [t, game.launcher.state().a.end]; });
    assert.ok(crash[1], `Ende ${crash}`);
    return `Absturz: ${crash[1]}`;
  },
  async bank() {
    const p = await open();
    // ohne Forschung gesperrt: der Reiter führt ins Forschungszimmer
    const chosen = () => p.evaluate(() => [...document.querySelectorAll('.benches')].find((e) => e.offsetParent).querySelector('[aria-selected=true]').dataset.bench);
    assert.equal(await chosen(), 'missiles');
    // B blättert weiter: Raketen, Versuchsbau, und erst mit Forschung die grossen
    const next = async (...list) => { for (const x of list) { await p.keyboard.press('KeyB'); assert.equal(await chosen(), x); } };
    await next('protos', 'missiles');
    await p.evaluate((t) => game.rocket(t, 'Test'), AUTO);
    assert.equal(await chosen(), 'rockets');
    await next('missiles', 'protos', 'rockets');
    assert.ok(await p.evaluate(() => [...document.querySelectorAll('button')].some((e) => e.offsetParent && /Roll out/.test(e.textContent))));
    return 'Werkbank wechselt';
  },
  // Testflug über das Meer, von Hand gelenkt und abgeschaltet
  async meer() {
    const p = await open();
    await p.evaluate(() => { game.rocket('cap-1 tank-1[s-3] bell-4 ring-1 tank-1 bell-1', 'Test'); game.startLaunch(); });
    await p.keyboard.press('Space');
    const end = await p.evaluate(() => {
      const press = (code, type) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
      const l = game.launcher;
      let [t, down, cut] = [0, '', false];
      while (t < 900 && l.readout.phase !== 'orbit' && l.readout.phase !== 'over') {
        l.update(1 / 30);
        t += 1 / 30;
        const { want, pitch, next, phase, miss, burning } = l.readout;
        const off = want - pitch;
        const code = phase !== 'climb' || Math.abs(off) < 0.035 ? '' : off > 0 ? 'KeyA' : 'KeyD';
        if (code !== down) { if (down) press(down, 'keyup'); if (code) press(code, 'keydown'); down = code; }
        if (phase === 'climb' && next?.hot && /Stage/.test(next.label)) press('Space', 'keydown');
        // kurz vor dem Ziel drosseln, dann abschalten
        if (burning && miss > -1.5e6 && l.readout.height > 1e5 && l.readout.throttle > 0.36) press('KeyS', 'keydown');
        if (burning && !cut && l.readout.height > 1e5 && miss !== null && miss > -9000) { press('KeyX', 'keydown'); cut = true; }
      }
      if (down) press(down, 'keyup');
      return { phase: l.readout.phase, t, miss: l.readout.miss };
    });
    assert.equal(end.phase, 'orbit', JSON.stringify(end));
    await p.keyboard.press('Space');
    await p.evaluate(() => until("r.phase === 'splash'"));
    assert.ok(await p.evaluate(() => { game.launchHud.frame(); return !document.querySelector('.ascent .flight').offsetParent; }), 'Flugtafel weg');
    const t = await p.evaluate(() => until("r.phase === 'over'", 60));
    assert.ok(t > 10 && t < 25, `Landung dauert ${t}`);
    const save = await p.evaluate(() => JSON.parse(JSON.stringify(game.save)));
    assert.ok(save.firsts.includes('x-range') && !save.firsts.includes('x-orbit') && !save.sats.length, save.firsts.join());
    assert.match(await p.textContent('.ascent .sheet h2'), /center|area/);
    await p.keyboard.press('Enter');
    assert.equal((await read(p)).phase, 'pad');
    return `${(end.miss / 1852).toFixed(1)} nmi daneben`;
  },
  // Startplatz wählen, kaufen, behalten; Ferret nur über den Pol
  async platz() {
    const p = await open();
    await p.evaluate(() => { game.save.coins = 2999; game.rocket('sat-7 comp-1 tank-1[s-1] bell-4 ring-1 tank-2 tank-1 bell-2', 'Test'); });
    const [go, next] = ['.workshop:not([hidden]) .launch .go', '.workshop:not([hidden]) .goal [aria-label="Next launch site"]'];
    assert.match(await p.textContent(go), /Only from Point Ardent/);
    await p.click(next);
    assert.ok(await p.isDisabled(go));
    assert.equal(await p.evaluate(() => game.save.site), 'cape');
    await p.evaluate(() => { game.save.coins = 3100; game.panel.draw(); });
    assert.match(await p.textContent(go), /Buy site/);
    await p.click(go);
    assert.deepEqual(await p.evaluate(() => [game.save.site, game.save.sites, game.save.coins]), ['west', ['cape', 'west'], 100]);
    assert.match(await p.textContent(go), /Roll out/);
    await p.click(go);
    const start = await p.evaluate(() => { game.launcher.act(); until('r.t > 260'); return game.launcher.readout.track; });
    assert.ok(start.at(-1)[1] < start[0][1] - 2 && Math.abs(start.at(-1)[0] - start[0][0]) < 3, 'fliegt nach Süden');
    await p.evaluate(() => { until("r.phase === 'orbit'"); game.launcher.act(); until("r.phase === 'over'"); });
    const save = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /missile|forge/i.test(k)))));
    assert.deepEqual([save.site, save.sats[0].id, save.firsts.includes('x-polar')], ['west', 'sat-7', true]);
    return 'gekauft und über den Pol';
  },
  // schlecht gebaut: darf aufs Pult, scheitert auf seine Art, und die Karte nennt den Grund
  async pannen() {
    const p = await open();
    const seen = [];
    for (const [text, title, why, science] of [
      ['sat-1 tank-1[s-3] bell-4 tank-1 bell-1', 'Blew up', /fired straight into Tank A/, 1],
      ['sat-1 tank-1', 'Nothing lit', /no engine/, 0],
      ['sat-3 tank-2 tank-2 tank-1 bell-1', 'Burned on the pad', /Too heavy/, 1]
    ]) {
      await p.evaluate((plan) => { game.save.science = 0; game.rocket(plan, 'Test'); }, text);
      const go = '.workshop:not([hidden]) .launch .go';
      assert.match(await p.textContent(go), /Roll out/, text);
      await p.click(go);
      await p.evaluate(() => { game.launcher.act(); until("r.phase === 'over'", 60); });
      assert.equal(await p.textContent('.ascent .sheet h2'), title);
      assert.match(await p.textContent('.ascent .sheet .why'), why);
      assert.equal(await p.evaluate(() => game.save.science), science, title);
      seen.push(title);
      await p.click('.ascent .sheet .quiet');
      await p.waitForSelector(go);
    }
    return seen.join(', ');
  },
  // nichts an Bord: kommt in die Bahn, und das steht dann auch so da
  async leer() {
    const p = await open();
    await p.evaluate(() => { game.rocket('cone-1 comp-1 tank-1[s-3] bell-4 ring-1 tank-1 bell-1', 'Test'); });
    await p.click('.workshop:not([hidden]) .launch .go');
    await p.evaluate(() => { game.launcher.act(); until("r.phase === 'orbit'"); });
    assert.equal(await p.evaluate(() => game.launcher.readout.next), null);
    await p.evaluate(() => until("r.phase === 'over'", 60));
    assert.equal(await p.textContent('.ascent .sheet h2'), 'In orbit with nothing aboard');
    assert.equal(await p.locator('.ascent .sheet .why').count(), 0);
    assert.deepEqual(await p.evaluate(() => game.save.sats), []);
    return 'leer in der Bahn';
  },
  // drei nebeneinander: leere Seitenstapel fallen von Hand ab, der Rumpf ist dann noch voll; falsch herum fliegt sie in die Luft
  async seite() {
    const p = await open();
    const core = 'sat-1 tank-1[s-3] bell-4 ring-1 tank-2 bell-2 | arm-4';
    await p.evaluate((t) => game.rocket(t, 'Test'), `${core}[b1,p1](cone-1+tank-2+bell-1)@2.3`);
    await p.click('.workshop:not([hidden]) .launch .go');
    const r = await p.evaluate(() => {
      const jets = () => { let n = 0; game.launcher.state().v && game.battle.scene.traverse((o) => { if (o.isMesh && o.visible && o.renderOrder === 4 && o.scale.x < 0.5) n++; }); return n; };
      game.launcher.act(); until("s.a.t > 3"); const lit = jets(); const label = game.launcher.readout.next.label;
      until("r.next?.hot && r.phase === 'climb'"); const hot = game.launcher.readout.next.label;
      game.launcher.act(); until('false', 0.5);
      const { a } = game.launcher.state(); const { stage, packs, fuel, burning } = a;
      return { lit, label, hot, stage, on: packs[0].on, fuel: fuel[0], burning, side: game.launcher.readout.stages[0].side, next: game.launcher.readout.next.label };
    });
    assert.equal(r.lit, 2, 'zwei Strahlen an der Seite'); assert.equal(r.label, 'Drop side stacks'); assert.equal(r.hot, 'Drop side stacks');
    assert.deepEqual([r.stage, r.on, r.burning, r.side, r.next], [0, false, true, null, 'Stage 2']); assert.ok(r.fuel > 155_000, `Rumpf noch voll: ${r.fuel}`);
    await p.evaluate(() => { game.toWorkshop?.(); });
    const bad = await open();
    await bad.evaluate((t) => game.rocket(t, 'Test'), `${core}[b1](cone-1+bell-1+tank-2)@2.3`);
    await bad.click('.workshop:not([hidden]) .launch .go');
    await bad.evaluate(() => { game.launcher.act(); until("r.phase === 'over'", 60); });
    assert.equal(await bad.textContent('.ascent .sheet h2'), 'Blew up'); assert.match(await bad.textContent('.ascent .sheet .why'), /on the side fired straight into Tank B/);
    return 'abgeworfen mit vollem Rumpf';
  },
  // Feststoff: kein Drosseln, einmal abschalten, trotzdem ins Ziel
  async fest() {
    const p = await open();
    await p.evaluate(() => { game.rocket('cap-1 comp-1 can-2 ring-1 can-1', 'Test'); });
    await p.click('.workshop:not([hidden]) .launch .go');
    const low = await p.evaluate(() => { game.launcher.act(); let low = 1; until("r.phase === 'orbit'"); low = Math.min(low, game.launcher.readout.throttle); return low; });
    assert.equal(low, 1);
    await p.keyboard.press('Space');
    await p.evaluate(() => { until("r.phase === 'splash'"); until("r.phase === 'over'", 60); });
    assert.match(await p.textContent('.ascent .sheet h2'), /center|area/);
    assert.equal(await p.locator('.ascent .sheet .why').count(), 0);
    return p.textContent('.ascent .sheet h2');
  }
};
try {
  for (const name of parts) console.log(name, '✓', await tests[name]());
  assert.deepEqual(errors, []);
  console.log('Keine Fehler');
} catch (e) {
  console.log('FEHLER', e.message.slice(0, 900), errors.join('\n').slice(0, 900));
  process.exitCode = 1;
} finally { clearTimeout(stop); await b.close(); }
