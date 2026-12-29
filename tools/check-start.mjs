/**
 * Prüft den Raketenstart in einem eigenen, leeren Browser: TEIL=auto,hand,abbruch,bank,meer,platz,pannen,leer,fest,seite,heim,turm,schlecht,skip,eigen,stumm,truemmer node tools/check-start.mjs [breite x höhe]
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

const HOME = 'tow-1 chute-1 cap-2 heat-1 retro-1 comp-1 tank-1[s-2] bell-4 ring-1 tank-1[s6] bell-6';
/** Startet mit Besatzung und fliegt bis in die Bahn */
const aloft = async (p, plan) => {
  await p.evaluate((t) => { game.everything(); game.rocket(t, 'Test'); game.startLaunch(); }, plan);
  await p.keyboard.press('Space');
  await p.evaluate(() => until("r.phase === 'orbit' || r.phase === 'over'"));
  assert.equal((await read(p)).next, 'Release capsule', plan);
  await p.keyboard.press('Space');
  assert.equal((await read(p)).phase, 'fall');
};
const heading = (p) => p.textContent('.ascent .sheet h2');
const reason = (p) => p.textContent('.ascent .sheet .why');

const tests = {
  // Mensch hin und zurück, der Autopilot bremst über dem richtigen Punkt
  async heim() {
    const p = await open();
    await aloft(p, HOME);
    const real = await p.evaluate(() => until("r.phase === 'over'"));
    assert.ok(real > 60 && real < 220, `Heimweg dauert ${real.toFixed(0)} s`);
    assert.equal(await heading(p), 'Home, beside the ship');
    const firsts = await p.evaluate(() => game.save.firsts);
    for (const id of ['x-man', 'x-round', 'x-deck']) assert.ok(firsts.includes(id), id);
    assert.equal(await p.evaluate(() => game.save.sats.length), 0);
    // danach fliegt eine gewöhnliche Rakete wieder wie vorher
    await p.evaluate((t) => { game.rocket(t, 'Test'); game.startLaunch(); }, AUTO);
    assert.equal(await p.evaluate(() => document.querySelector('.ascent').hasAttribute('data-crew')), false);
    await p.keyboard.press('Space');
    await p.evaluate(() => until("r.phase === 'orbit'"));
    return `${real.toFixed(0)} s bis ins Meer`;
  },
  // auf der Rampe und im Steigflug zieht der Turm die Kapsel weg; nach 90 km ist er weg, die Kapsel kommt trotzdem heim
  async turm() {
    const p = await open();
    const out = [];
    for (const when of ["r.phase === 'climb' && r.t > 1", 'r.height > 9000', 'r.height > 120000']) {
      await p.evaluate((t) => { game.everything(); game.rocket(t, 'Test'); game.startLaunch(); }, HOME);
      await p.keyboard.press('Space');
      await p.evaluate((w) => until(w), when);
      await p.click('.ascent .quit');
      assert.equal((await read(p)).phase, 'fall', when);
      await p.evaluate(() => until("r.phase === 'over'"));
      out.push(await heading(p));
    }
    assert.deepEqual(out, ['Saved by the tower', 'Saved by the tower', 'Home from space']);
    assert.ok(await p.evaluate(() => game.save.firsts.includes('x-tower') && !game.save.firsts.includes('x-round')));
    // ohne Turm ist mit der Rakete alles verloren
    await p.evaluate((t) => { game.rocket(t, 'Test'); game.startLaunch(); }, `${HOME.replace('tow-1 ', '').replace(' ring-1', '')}`);
    await p.keyboard.press('Space');
    await p.evaluate(() => until("r.phase === 'over'"));
    assert.equal(await heading(p), 'Crew lost');
    assert.match(await reason(p), /No escape tower\.$/);
    return out.join(', ');
  },
  // vorspulen führt durch dieselben Pannen, und nichts bleibt hängen
  async skip() {
    const p = await open();
    const skip = () => p.click('.ascent .quit');
    const over = async (title, why) => {
      const t = await p.evaluate(() => until("r.phase === 'over'", 200));
      assert.ok(t < 199, `${title}: kommt nicht zum Schluss`);
      assert.equal(await heading(p), title);
      if (why) assert.equal(await reason(p), why);
    };
    const start = async (plan) => {
      await p.evaluate((t) => { game.everything(); game.rocket(t, 'Test'); game.startLaunch(); }, plan);
      await p.keyboard.press('Space');
    };
    // ohne Hitzeschild beim Eintauchen vorgespult: verglüht, mit Ergebnis
    await aloft(p, HOME.replace('heat-1 ', ''));
    await p.evaluate(() => until("r.phase === 'fall' && r.height < 110000"));
    await skip();
    await over('Crew lost', 'No heat shield.');
    // mitten im Bremsen und gleich nach dem Turm vorgespult: alles fällt trotzdem ab
    await aloft(p, HOME);
    await p.evaluate(() => { until("r.crew.rows[0].state === 'burn'"); until("r.falls"); });
    await skip();
    await p.evaluate(() => { game.launcher.update(1 / 30); });
    assert.deepEqual(await p.evaluate(() => game.launcher.readout.crew.rows.map((x) => x.note).slice(0, 1)), ['dropped']);
    await over('Home, beside the ship');
    await start(HOME);
    await p.evaluate(() => until('r.height > 9000'));
    await skip();
    await p.evaluate(() => until('r.crew', 1));
    await skip();
    await p.evaluate(() => { for (let i = 0; i < 20; i++) game.launcher.update(1 / 30); });
    assert.match(await p.textContent('.ascent .calls'), /Tower away/);
    await over('Saved by the tower');
    // schwere Kapsel ohne Schirm, auf der Rampe weggezogen: schlägt früh auf und ist trotzdem fertig
    await start(HOME.replace('chute-1 ', '').replace('heat-1', 'heat-1 heat-1 heat-1'));
    await p.evaluate(() => until("r.phase === 'climb' && r.t > 0.5"));
    await skip();
    await over('Crew lost', 'No parachute.');
    // zündet gar nicht: Die Besatzung steigt wieder aus
    await start('tow-1 chute-1 cap-2 heat-1 retro-1 comp-1 tank-1');
    await p.evaluate(() => until("r.phase === 'over'"));
    const dud = await heading(p);
    assert.ok(!/Crew/.test(dud), dud);
    // Turm vor einem Satelliten: fliegt mit der Verkleidung weg, die Solarflügel zählen trotzdem
    const left = [];
    const big = 'sat-2 comp-1 tank-1[s-2] bell-4 ring-1 tank-1[s6] bell-6';
    for (const plan of [big, `tow-1 ${big}`]) {
      await p.evaluate(() => { game.save.sats.length = 0; });
      await start(plan);
      await p.evaluate(() => { game.save.rocket.find((s) => s.id === 'sat-2').cells = 2; until("r.phase === 'orbit' || r.phase === 'over'"); });
      await p.keyboard.press('Space');
      await p.evaluate(() => until("r.phase === 'over'"));
      left.push(await p.evaluate(() => { const s = game.save.sats[0]; return s && `${s.left}@${s.peri}x${s.apo}`; }));
    }
    // ohne Flügel hielte er höchstens die Hälfte
    assert.ok(left.every((s) => parseInt(s) >= 4), left.join());
    return `${dud}, Satellit ${left.join(' / ')}`;
  },
  // Satellit aus eigenen Teilen: im Regal zusammengeklickt, ausgesetzt, arbeitet in der Zentrale
  async eigen() {
    const p = await open();
    await p.evaluate(() => { game.everything(); game.rocket('comp-1 tank-1[s-2] bell-4 ring-1 tank-1[s2] bell-1 | strap-1@2.6', 'Magpie'); });
    const bench = '.workshop:not([hidden]) ';
    await p.click(`${bench}.tabs button:has-text("Payload")`);
    const said = () => p.textContent(`${bench}.goal`);
    const put = async (id) => { await p.dblclick(`${bench}[data-part="${id}"]`); await p.waitForTimeout(450); };
    await put('sat-8');
    assert.match(await said(), /nothing on board/);
    await put('unit-3');
    assert.match(await said(), /No power on board/);
    await put('sun-1');
    assert.match(await said(), /weather · 6 watches, dark at night/);
    await put('unit-1');
    assert.match(await said(), /Power 2 of 2 kW.*weather · 6 watches$|Power 2 of 2 kWweather · 6 watches/);
    const parts = await p.evaluate(() => game.save.rocket.map((s) => s.id).slice(0, 3).sort().join());
    assert.equal(parts, 'sat-8,unit-1,unit-3');
    await p.evaluate(() => { game.save.sats.length = 0; game.startLaunch(); });
    await p.keyboard.press('Space');
    await p.evaluate(() => until("r.phase === 'orbit'"));
    await p.keyboard.press('Space');
    await p.evaluate(() => until("r.phase === 'over'"));
    assert.equal(await heading(p), 'Magpie in orbit');
    const [own] = await p.evaluate(() => game.save.sats);
    assert.deepEqual([own.id, own.does.join(), own.naps, own.name], ['sat-8', 'sat-2', undefined, 'Magpie']);
    await p.click('.ascent .sheet [data-primary]');
    const strikes = () => p.evaluate(() => { game.watch(4); return game.central.watch.strikes; });
    const up = await strikes();
    await p.evaluate(() => { game.save.sats.length = 0; });
    assert.equal(up, (await strikes()) + 1);
    return `${own.left} Wachen, ${own.peri} × ${own.apo} km`;
  },
  // ein stummer Satellit zählt nicht: keine Bestmarke, der alte bleibt im Dienst
  async stumm() {
    const p = await open();
    const out = [];
    for (const [plan, why] of [
      ['sat-8 unit-3 comp-1 tank-1[s-2] bell-4 ring-1 tank-1[s2] bell-1 | strap-1@2.6', /No power on board/],
      ['sat-8[h1] unit-6 comp-1 tank-1[s-1] bell-4 ring-1 tank-2 tank-1 bell-2 | sun-1@0.36', /Nobody hears it/]
    ]) {
      await p.evaluate((t) => { game.everything(); game.save.sats.splice(0, 9, { id: 'sat-8', apo: 210, peri: 200, left: 5, does: ['sat-3'], name: 'Old' }); game.rocket(t, 'Test'); game.startLaunch(); }, plan);
      await p.keyboard.press('Space');
      await p.evaluate(() => until("r.phase === 'orbit' || r.phase === 'over'"));
      await p.keyboard.press('Space');
      await p.evaluate(() => until("r.phase === 'over'"));
      assert.equal(await heading(p), 'In orbit, but silent');
      assert.match(await reason(p), why);
      assert.deepEqual(await p.evaluate(() => [game.save.sats.map((s) => s.name).join(), game.save.firsts.includes('x-orbit'), game.save.firsts.includes('x-high')]), ['Old', false, false]);
      out.push(await reason(p));
    }
    return out.join(' ');
  },
  // unter der Verkleidung zerschellt alles zusammen, ohne Fehler
  async truemmer() {
    const p = await open();
    await p.evaluate((t) => { game.everything(); game.rocket(t, 'Test'); game.startLaunch(); }, 'tow-1 sat-8 unit-3 unit-1 tank-1[s-2] bell-4 ring-1 tank-1[s2] bell-1 | sun-2@0.92 dish-1@1.2 strap-1@3.2');
    await p.keyboard.press('Space');
    await p.evaluate(() => until('r.height > 3000'));
    await p.click('.ascent .quit');
    await p.evaluate(() => until("r.phase === 'over'", 60));
    return heading(p);
  },
  // schlecht gebaut: Jeder Fehler geht auf seine Art schief
  async schlecht() {
    const p = await open();
    const cases = [
      [HOME.replace('chute-1 ', ''), 'Crew lost', 'No parachute.'],
      [HOME.replace('heat-1 retro-1', 'retro-1 heat-1'), 'Crew lost', 'The heat shield was in the wrong place.'],
      [HOME.replace('heat-1 ', ''), 'Crew lost', 'No heat shield.'],
      [HOME.replace('retro-1 ', ''), 'Stranded in orbit', 'No retro pack.'],
      [HOME.replace('tow-1 chute-1', 'chute-1 tow-1'), 'Crew lost', 'The tower took the parachute with it.']
    ];
    for (const [plan, title, why] of cases) {
      await aloft(p, plan);
      await p.evaluate(() => until("r.phase === 'over'"));
      assert.equal(await heading(p), title, plan);
      assert.equal(await reason(p), why, plan);
    }
    // von Hand zu früh aufgemacht: reisst
    await aloft(p, HOME);
    await p.evaluate(() => { game.launcher.toggleAuto(); until('r.next?.hot'); game.launcher.act(); until('r.height < 28000'); game.launcher.act(); until("r.phase === 'over'"); });
    assert.equal(await reason(p), 'Opened too fast. The parachute tore.');
    return `${cases.length + 1} Pannen`;
  },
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
    assert.ok(await p.evaluate(() => !!document.querySelector('.benchwork').offsetParent));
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
    // jede Werkbank hat ihren Ort; ohne Forschung bleibt der Startplatz zu
    const chosen = () => p.evaluate(() => document.querySelector('.benchwork').dataset.bench);
    const title = () => p.evaluate(() => [...document.querySelectorAll('.where')].find((e) => e.offsetParent).textContent);
    assert.deepEqual([await chosen(), await title()], ['missiles', 'Workbench']);
    const next = async (...list) => { for (const [x, want] of list) { await p.evaluate((b) => game.toBench(b), x); assert.equal(await chosen(), want); } };
    await next(['protos', 'protos'], ['rockets', 'protos'], ['missiles', 'missiles']);
    await p.evaluate((t) => game.rocket(t, 'Test'), AUTO);
    assert.deepEqual([await chosen(), await title()], ['rockets', 'Rocket assembly']);
    await next(['missiles', 'missiles'], ['protos', 'protos'], ['rockets', 'rockets']);
    assert.ok(await p.evaluate(() => [...document.querySelectorAll('button')].some((e) => e.offsetParent && /Launch pad/.test(e.textContent))));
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
    await p.evaluate(() => { game.save.coins = 2999; game.rocket('sat-7 comp-1 tank-1[s-1] bell-4 ring-1 tank-2 tank-1 bell-2', 'Test'); game.panel.turnTo('line'); });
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
      await p.evaluate((plan) => { game.save.science = 0; game.rocket(plan, 'Test'); game.panel.turnTo('line'); }, text);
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
    await p.evaluate(() => { game.rocket('cone-1 comp-1 tank-1[s-3] bell-4 ring-1 tank-1 bell-1', 'Test'); game.panel.turnTo('line'); });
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
    await p.evaluate((t) => { game.rocket(t, 'Test'); game.panel.turnTo('line'); }, `${core}[b1,p1](cone-1+tank-2+bell-1)@2.3`);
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
    await bad.evaluate((t) => { game.rocket(t, 'Test'); game.panel.turnTo('line'); }, `${core}[b1](cone-1+bell-1+tank-2)@2.3`);
    await bad.click('.workshop:not([hidden]) .launch .go');
    await bad.evaluate(() => { game.launcher.act(); until("r.phase === 'over'", 60); });
    assert.equal(await bad.textContent('.ascent .sheet h2'), 'Blew up'); assert.match(await bad.textContent('.ascent .sheet .why'), /on the side fired straight into Tank B/);
    return 'abgeworfen mit vollem Rumpf';
  },
  // Feststoff: kein Drosseln, einmal abschalten, trotzdem ins Ziel
  async fest() {
    const p = await open();
    await p.evaluate(() => { game.rocket('cap-1 comp-1 can-2 ring-1 can-1', 'Test'); game.panel.turnTo('line'); });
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
