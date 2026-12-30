/** Verbindungen zwischen den Teilen des Spiels: TEIL=weltraum,gemischt,knapp,wellenpause,auftrag,zentrale,mond,daneben,schicht,sturm,klappen,fotomodus,film,nass,anflug node --import ./tools/ohne-server.mjs tools/check-rest.mjs */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const parts = (process.env.TEIL ?? 'weltraum').split(',');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); process.exitCode = 1; void b.close(); }, 27000);
const errors = [];
const open = async () => {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await c.newPage();
  p.setDefaultTimeout(7000);
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(process.env.MF ?? 'http://localhost:5183/');
  await p.waitForFunction('window.game');
  await p.waitForSelector('#loading', { state: 'detached' });
  return p;
};
const seeded = (p, seed) => p.evaluate((s) => { Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }, seed);
/** aufhören, bis die Ergebniskarte steht; merkt sich das Konto davor */
const quit = async (p) => {
  await p.evaluate("window.had = game.save.coins; game.hud.root.querySelector('.tools button:last-child').click()");
  await p.waitForSelector('.sheet.card', { timeout: 7000 });
};
/** genau so viel, wie auf der Karte steht, ist aufs Konto gegangen (Beförderung kommt extra) */
const account = async (p) => {
  const text = await p.locator('.sheet.card').innerText();
  const sum = Number(/\n\$([\d,]+)K/.exec(text)[1].replace(',', ''));
  const more = await p.evaluate("[...document.querySelectorAll('.sheet.card .news em, .sheet.card .honor em, .sheet.card .promo em')].reduce((n, e) => n + (Number(e.textContent.replace(/[^0-9]/g, '')) || 0), 0)");
  const plus = await p.evaluate('game.save.coins - had');
  assert.equal(plus, sum + more, text);
  return sum;
};
const MOON = 'moon-1 comp-1 tank-1[s-3] bell-4 ring-1 tank-1 bell-1 ring-1 tank-2 tank-1 bell-2 | strap-1@4.5';
const tests = {
  /** Befehl «Satellit hinauf»: vom Brett an die Raketenbank, Start, Befehl erfüllt und bezahlt */
  async weltraum() {
    const p = await open();
    await p.evaluate("game.save.tech = game.everything(); game.save.orders = ['space:sat-2', '', '']; game.save.coins = 5000; game.renderer.setAnimationLoop(null); game.ready.show()");
    await p.locator('.go-to[title="Go to the rocket bench"]').click();
    assert.ok(!(await p.evaluate('game.ready.open')));
    await p.locator('.onward:visible').click();
    assert.equal(await p.locator('.goal:visible').count(), 1);
    await p.evaluate("game.rocket('sat-2 comp-1 tank-1[s-2] bell-4 ring-1 tank-1[s2] bell-1 | strap-1@2.7', 'Test'); game.startLaunch()");
    await p.keyboard.press('Space');
    const until = (test) => p.evaluate((test) => { const f = new Function('r', `return ${test}`); let t = 0; while (t < 900 && !f(game.launcher.readout)) { game.launcher.update(1 / 30); t += 1 / 30; } return t; }, test);
    await until("r.phase === 'orbit'");
    const before = await p.evaluate('game.save.coins');
    await p.keyboard.press('Space');
    await until("r.phase === 'over'");
    const s = await p.evaluate('({ coins: game.save.coins, orders: game.save.orders, done: game.save.ordersDone })');
    assert.equal(s.orders[0], '');
    assert.equal(s.done, 1);
    assert.ok(s.coins > before);
    assert.match(await p.locator('.ascent .sheet').innerText(), /Order/);
    return `+${s.coins - before} Coins`;
  },
  /** erst die Radarjägerin, dann die Panzerbrechende: zweite Rakete aus dem Regal, Radar tot, Konto stimmt auf den Dollar */
  async gemischt() {
    const p = await open();
    await seeded(p, 7);
    await p.evaluate(`game.build('nose-9 charge-1 body-4 body-3 engine-3 | fin-2@4.6'); const moth = game.save.design;
      game.build('nose-6 body-1 body-4 body-4 engine-4 | fin-2@4.6'); const pierce = game.save.design; game.save.tech = game.everything();
      game.save.design = moth; game.save.craft = 'Moth'; game.save.crafts = [{ name: 'Moth', design: moth }, { name: 'Chisel', design: pierce }]; game.battle.peace = false; game.pilot.on = false; game.go('frigate')`);
    await p.waitForFunction("game.battle.phase === 'fly'");
    await p.evaluate("game.run(() => game.battle.phase !== 'fly', 90)");
    const look = () => p.evaluate('({ dark: game.battle.mission.damage.dark, hp: game.battle.mission.hp, max: game.battle.mission.ship.hp, shots: game.battle.mission.shots.length })');
    const first = await look();
    assert.equal(first.dark, true, JSON.stringify(first));
    await p.waitForSelector('.sheet.racked');
    await p.getByRole('button', { name: /Chisel/ }).click();
    await p.evaluate('game.battle.peace = true; game.pilot.on = true');
    await p.locator('.sheet [data-primary]').click();
    await p.waitForFunction("game.battle.phase === 'fly'");
    await p.evaluate("game.run(() => game.battle.phase !== 'fly', 90)");
    const second = await look();
    assert.ok(second.dark && second.shots === 2 && second.hp > 0 && second.hp < first.hp, JSON.stringify([first, second]));
    await quit(p);
    const paid = await account(p);
    return `${first.max} → ${first.hp} → ${second.hp}, Karte und Konto ${paid}K`;
  },
  /** Beinahetreffer: gibt auch dann Coins, wenn man danach aufhört */
  async knapp() {
    const p = await open();
    await seeded(p, 5);
    await p.evaluate("game.build('nose-7 body-1 body-4 body-4 engine-4 | fin-2@4.6'); game.save.tech = game.everything(); game.battle.peace = true; Object.assign(game.pilot, { on: true, missX: 0, missY: 24 }); game.go('frigate')");
    await p.waitForFunction("game.battle.phase === 'fly'");
    await p.evaluate("game.run(() => game.battle.phase !== 'fly', 90)");
    const shot = await p.evaluate('game.battle.mission.shots[0]');
    assert.ok(shot.outcome === 'miss' && shot.near < 60, JSON.stringify(shot));
    await quit(p);
    assert.match(await p.locator('.sheet.card').innerText(), /Near miss/);
    return `${shot.near.toFixed(0)} m daneben, ${await account(p)}K`;
  },
  /** Endlosfahrt: Wechselt man zwischen zwei Wellen das Fenster, wartet die nächste mit «Resume» */
  async wellenpause() {
    const p = await open();
    await p.evaluate("game.build('nose-7 body-1 body-4 body-4 engine-4 | fin-2@4.6'); game.save.tech = game.everything(); game.save.sunk = { dinghy: 9, speedboat: 9, trawler: 9, patrol: 9, corvette: 9 }; game.battle.peace = true; game.pilot.on = true; game.startPatrol()");
    await p.waitForFunction("game.battle.phase === 'fly'");
    await p.evaluate("game.battle.mission.hp = 1; game.run(() => game.battle.phase !== 'fly', 90)");
    const hide = (on) => p.evaluate((on) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => on }); document.dispatchEvent(new Event('visibilitychange')); }, on);
    await hide(true);
    await p.waitForFunction("game.battle.phase === 'fly'", null, { timeout: 6000 });
    await hide(false);
    const at = () => p.evaluate('game.battle.readout.distance');
    const d = await at();
    assert.ok(await p.getByRole('button', { name: 'Resume' }).isVisible(), 'kein Knopf «Resume»');
    await p.evaluate('game.draw(5000, 0.1); game.draw(5100, 0.1)');
    assert.equal(await at(), d);
    await p.getByRole('button', { name: 'Resume' }).click();
    await p.evaluate("window.at0 = performance.now(); game.run(() => performance.now() - at0 > 400 || game.battle.phase !== 'fly', 8)");
    assert.notEqual(await at(), d, 'fliegt nach «Resume» nicht weiter');
    return 'wartet und fliegt weiter';
  },
  /** Mondrakete aus dem Ordner: Start, drei Stufen, Sonde frei, lenken mit den echten Tasten, Einschlag, Ergebnis, Forschung */
  async mond() {
    const p = await open();
    await seeded(p, 11);
    await p.evaluate("game.save.tech = game.everything(); game.save.orders = ['space:moon-1', '', '']; game.save.coins = 5000");
    await p.evaluate((t) => { game.renderer.setAnimationLoop(null); game.rocket(t, 'Paper Moon'); game.startLaunch(); }, MOON);
    await p.keyboard.press('Space');
    const go = (test, max = 900) => p.evaluate(([test, max]) => { const f = new Function('r', `return ${test}`); let t = 0; while (t < max && !f(game.launcher.readout)) { game.launcher.update(1 / 30); t += 1 / 30; } return t; }, [test, max]);
    const climb = await go("r.phase === 'orbit' || r.phase === 'over'");
    assert.equal(await p.evaluate("game.launcher.update(1e-4); game.launcher.readout.next?.label"), 'Release probe');
    await p.keyboard.press('Space');
    await go('game.moonshot.active', 60);
    assert.ok(await p.evaluate('game.moonshot.active'), 'Kameras an');
    const start = await p.evaluate('game.moonshot.readout.miss');
    assert.ok(start > 100 && start < 420, String(start));
    await p.evaluate('for (let i = 0; i < 30; i++) game.draw(5000 + i * 16, 1 / 60)');
    await p.screenshot({ path: '.shots/z/mond-1.png' });
    // drückt die Taste, die das Ziel zur Bildmitte bringt
    const end = await p.evaluate(() => {
      const m = game.moonshot;
      const press = (code, type) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
      const down = new Set();
      const want = (code, on) => { if (on === down.has(code)) return; press(code, on ? 'keydown' : 'keyup'); on ? down.add(code) : down.delete(code); };
      let t = 0;
      while (m.active && !m.readout.down && t < 80) {
        const { x, y } = m.readout.aim;
        want('KeyD', x > 0.02); want('KeyA', x < -0.02); want('KeyW', y > 0.02); want('KeyS', y < -0.02);
        game.draw(6000 + t * 1000, 1 / 60);
        t += 1 / 60;
      }
      return { t, miss: m.readout.miss, gas: m.readout.gas };
    });
    assert.ok(end.miss < 12 && end.gas > 0.1, JSON.stringify(end));
    await p.evaluate('for (let i = 0; i < 40; i++) game.draw(90000 + i * 16, 1 / 60)');
    await p.screenshot({ path: '.shots/z/mond-2.png' });
    await p.evaluate('for (let i = 0; i < 200; i++) game.draw(91000 + i * 16, 1 / 60)');
    const sheet = await p.locator('.ascent .sheet').innerText();
    assert.match(sheet, /On the marked spot/);
    assert.match(sheet, /First on the moon/);
    assert.equal(await p.evaluate('game.save.coins'), 7400, 'Befehl bezahlt');
    assert.equal(await p.locator('.ascent .sheet .contacts canvas').count(), 6);
    await p.waitForTimeout(1200);
    await p.screenshot({ path: '.shots/z/mond-3.png' });
    const saved = await p.evaluate(() => ({ firsts: game.save.firsts, sats: game.save.sats.length }));
    assert.ok(saved.firsts.includes('x-moon') && saved.firsts.includes('x-spot') && !saved.sats, JSON.stringify(saved));
    await p.keyboard.press('Enter');
    assert.ok(await p.evaluate('!game.moonshot.active && document.querySelector(".lunar").hidden'));
    return `${climb.toFixed(0)} s Aufstieg, ${end.t.toFixed(0)} s Sturz, ${end.miss.toFixed(1)} km daneben, Gas ${end.gas.toFixed(2)}`;
  },
  /** zu früh ausgesetzt: kein Mond. Danach Pause, Loslassen beim Verlassen, Überspringen */
  async daneben() {
    const p = await open();
    await seeded(p, 5);
    await p.evaluate((t) => { game.renderer.setAnimationLoop(null); game.rocket(t, 'Paper Moon'); game.startLaunch(); }, MOON);
    const orbit = (apo) => `{ apo: ${apo}, peri: 185e3, ecc: 0.9, period: 1e5 }`;
    const flown = "{ id: 'moon-1', top: 200, apo: 9000, end: null, orbit: null, site: 'cape', g: 4, hand: false, miss: null }";
    await p.evaluate(`game.launcher.onEnd(${flown}, ${orbit(9e6)})`);
    assert.match(await p.locator('.ascent .sheet h2').innerText(), /Short of the moon/);
    assert.ok(!(await p.evaluate("game.save.firsts.includes('x-moon')")));
    await p.evaluate(`game.launcher.onEnd(${flown}, ${orbit(9e8)})`);
    assert.match(await p.locator('.ascent .sheet h2').innerText(), /Flew past the moon/);
    await p.evaluate(`game.launcher.onEnd(${flown}, ${orbit(3.78e8)})`);
    assert.ok(await p.evaluate('game.moonshot.active && !document.querySelector(".ascent .sheet")?.checkVisibility()'));
    await p.keyboard.down('KeyD');
    await p.evaluate('for (let i = 0; i < 60; i++) game.draw(5000 + i * 16, 1 / 60)');
    const gas = await p.evaluate('game.moonshot.readout.gas');
    assert.ok(gas < 0.95, String(gas));
    await p.evaluate("window.dispatchEvent(new Event('blur')); for (let i = 0; i < 60; i++) game.draw(7000 + i * 16, 1 / 60)");
    assert.ok(gas - (await p.evaluate('game.moonshot.readout.gas')) < 0.02, 'Taste losgelassen');
    await p.locator('.lunar .quit').click();
    await p.evaluate('for (let i = 0; i < 60; i++) game.draw(9000 + i * 16, 1 / 60)');
    assert.match(await p.locator('.ascent .sheet h2').innerText(), /On the moon/);
    await p.waitForTimeout(1200);
    await p.screenshot({ path: '.shots/z/mond-4.png' });
    return 'zu kurz, vorbei, überspringen';
  },
  /** Wer entkommt, kommt wieder: Befehl nennt ihn, der Horcher kennt sein Radar, danach ist die Rechnung beglichen; Glasen bis zur Ablösung */
  async schicht() {
    const p = await open();
    await seeded(p, 21);
    await p.evaluate(() => {
      game.renderer.setAnimationLoop(null);
      game.save.grudges = ['frigate:900:night', 'patrol:70:strobe'];
      window.rings = 0;
      const play = game.sound.aboard;
      game.sound.aboard = (cue) => { if (cue.clip === 'strike') rings++; play.call(game.sound, cue); };
      game.watch('vampire');
      window.go = (t) => { for (let k = 0; k < t * 12; k++) { game.central.update(1 / 12); game.mend(); } };
      go(0.1);
    });
    assert.deepEqual(await p.evaluate('game.central.watch.guest'), { ship: 'patrol', from: 'Strobe' }, 'die Fregatte ist zu gross für diese Wache');
    await p.locator('.central [data-primary]:visible').click();
    // der Reihe nach alle Gegner versenken, sobald sie zu sehen sind; der Rückkehrer meldet sich über sein Radar
    const seen = await p.evaluate(() => {
      const w = game.central.watch;
      w.life = w.hull = 99;
      let known = '';
      for (let i = 0; i < 330 && game.central.mode === 'radar'; i++) {
        go(1);
        known ||= w.lines.find((l) => l.text.includes('I know that set'))?.text ?? '';
        for (const c of w.contacts) if (c.side === 'hostile' && c.mark && !c.fate && (!c.back || known)) { c.tag = 'hostile'; c.asked.warn ??= w.time; c.struck = 1; c.warnedFirst = true; c.hp = 0; c.fate = 'sunk'; }
      }
      return { known, mode: game.central.mode, time: w.time, grudges: game.save.grudges };
    });
    assert.match(seen.known, /patrol boat from “Strobe” is back/);
    assert.equal(seen.mode, 'log', JSON.stringify(seen));
    assert.deepEqual(seen.grudges, ['frigate:900:night'], 'Rechnung beglichen');
    const log = await p.locator('.report').innerText();
    assert.match(log, /score settled/);
    assert.match(log, /relieved by/i);
    const before = await p.evaluate('rings');
    await p.evaluate('go(8)');
    const all = await p.evaluate('rings');
    assert.ok(all >= 36 && all <= 37 && all - before >= 4, `${before} ${all}`);
    assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /missile|forge/i.test(k) && localStorage.getItem(k).includes('grudges')))).grudges), ['frigate:900:night']);
    return `${seen.time.toFixed(0)} s, ${all} Glockenschläge`;
  },
  /** Sturmnacht: Helo bleibt an Deck, nach der Warnung liegt auf derselben Taste der Schuss vor den Bug, einmal je Schiff */
  async sturm() {
    const p = await open();
    await seeded(p, 9);
    await p.evaluate(() => {
      game.renderer.setAnimationLoop(null);
      game.watch('storm');
      window.go = (t) => { for (let k = 0; k < t * 12; k++) { game.central.update(1 / 12); game.mend(); } };
      go(0.1);
    });
    await p.locator('.central [data-primary]:visible').click();
    const id = await p.evaluate(() => {
      const w = game.central.watch;
      w.life = w.hull = 99;
      for (let i = 0; i < 160; i++) {
        go(1);
        const c = w.contacts.find((e) => e.act === 'deaf' && e.mark && !e.fate && Math.hypot(e.x, e.z) < 3300);
        if (c) return game.central.select(c.id), c.id;
      }
      return 0;
    });
    assert.ok(id, 'Boot ohne Funk in Reichweite');
    const warn = p.locator('[data-ask=warn]');
    const helo = p.locator('[data-ask=helo]');
    assert.ok(await helo.isDisabled());
    assert.equal(await helo.getAttribute('title'), 'Flight deck closed');
    assert.match(await warn.innerText(), /Warn/);
    await p.keyboard.press('Digit4');
    await p.evaluate('go(3.5)');
    assert.match(await warn.innerText(), /Bow shot/);
    assert.ok(await p.evaluate((id) => !game.central.watch.contacts.find((c) => c.id === id).turned, id), 'hört die Warnung nicht');
    await warn.click();
    assert.ok(await p.evaluate('!!game.central.watch.shell'));
    await p.evaluate('go(3)');
    const after = await p.evaluate((id) => { const w = game.central.watch; const c = w.contacts.find((e) => e.id === id); return { turned: c.turned, across: w.across, hp: c.hp > 0, text: w.lines.filter((l) => l.id === id).at(-1).text }; }, id);
    assert.deepEqual([after.turned, after.across, after.hp], [true, 3, true]);
    assert.match(after.text, /white sheet/);
    assert.ok(await warn.isDisabled());
    await p.keyboard.press('Digit4');
    assert.equal(await p.evaluate('game.central.watch.across'), 3);
    return after.text;
  },
  /** Bauauftrag: Zettel hakt sich beim Bauen ab, Zufallsrakete, zusammenfalten, tauschen, Treffer liefert ihn */
  async auftrag() {
    const p = await open();
    await seeded(p, 5);
    await p.evaluate("game.save.tech = game.everything(); game.save.sunk = { dinghy: 1, speedboat: 1, trawler: 1 }; game.build('nose-7 body-1 body-4 body-4 engine-4 | fin-2@4.6'); game.save.contract = 'LANTERN|mass:1250,range:7500,has:nose-7|540|13'; game.panel.refresh()");
    const ticks = () => p.locator('.tender:visible li[data-ok]').count();
    assert.equal(await ticks(), 2);
    // Zufallsrakete, dann zurück
    const mine = await p.evaluate('JSON.stringify(game.save.design)');
    const names = new Set();
    for (let i = 0; i < 4; i++) { await p.locator('[aria-label^="Surprise me"]:visible').click(); names.add(await p.evaluate('JSON.stringify(game.save.design)')); await p.locator('.onward:visible').click(); assert.ok(await p.locator('.go:visible').isEnabled(), await p.locator('.go:visible').innerText()); await p.locator('.home.back:visible').click(); }
    assert.ok(names.size > 2 && !names.has(mine));
    for (let i = 0; i < 4; i++) await p.locator('[aria-label="Undo"]:visible').click();
    assert.equal(await p.evaluate('JSON.stringify(game.save.design)'), mine);
    // falten
    await p.locator('.tender:visible .head').click();
    assert.ok(!(await p.locator('.tender:visible ul').isVisible()));
    await p.locator('.tender:visible .head').click();
    // tauschen: ein anderer, lesbar
    await p.locator('.tender:visible .another').click();
    const other = await p.evaluate('game.save.contract');
    assert.ok(!other.startsWith('LANTERN') && (await p.locator('.tender:visible li').count()) >= 2);
    await p.evaluate("game.save.contract = 'LANTERN|mass:1250,range:6500,has:nose-7|540|13'; game.panel.refresh()");
    assert.equal(await ticks(), 3);
    assert.ok(await p.locator('.tender:visible .stamp').isVisible());
    await p.screenshot({ path: '.shots/z/auftrag-1.png' });
    await p.evaluate("game.battle.peace = true; game.pilot.on = true; game.go('trawler')");
    await p.waitForFunction("game.battle.phase === 'fly'");
    await p.evaluate("window.had = game.save.coins; game.run(() => game.battle.phase !== 'fly', 90)");
    if (await p.evaluate('game.battle.mission.hp > 0')) await quit(p);
    await p.waitForSelector('.sheet.card', { timeout: 7000 });
    assert.match(await p.locator('.sheet.card').innerText(), /Project LANTERN/);
    const paid = await account(p);
    assert.equal(await p.evaluate('game.save.contracts'), 1);
    await p.screenshot({ path: '.shots/z/auftrag-2.png' });
    await p.locator('.sheet .quiet').first().click();
    await p.waitForSelector('.tender:visible');
    assert.ok(!(await p.evaluate('game.save.contract')).startsWith('LANTERN'));
    return `${paid}K samt Auftrag, nächster: ${(await p.evaluate('game.save.contract')).split('|')[1]}`;
  },
  /** Zentrale viermal auf und zu: Grafikspeicher bleibt gleich */
  async zentrale() {
    const p = await open();
    await p.evaluate("game.save.tech = game.everything()");
    const seen = [];
    for (let i = 0; i < 4; i++) {
      seen.push(await p.evaluate("(() => { game.toCentral(); for (let k = 0; k < 4; k++) game.draw(k * 16, 0.016); const m = game.renderer.info.memory; const at = `${m.geometries} ${m.textures}`; game.toWorkshop(); game.draw(99, 0.016); return `${at} → ${game.renderer.info.memory.geometries} ${game.renderer.info.memory.textures}`; })()"));
    }
    assert.equal(new Set(seen.slice(1)).size, 1, seen.join(' | '));
    return seen.at(-1);
  },
  /** Bremsklappen: Leertaste öffnet sie erst nach dem Abwurf, bremst, und beim Loslassen fahren sie ein */
  async klappen() {
    const p = await open();
    const step = (s) => p.evaluate((s) => { for (let t = 0; t < s; t += 1 / 60) game.battle.update(1 / 60); game.draw(window.clock = (window.clock ?? 1000) + 16, 0); return { b: game.battle.readout.brake, v: game.battle.state()?.flight.speed, phase: game.battle.phase }; }, s);
    await p.evaluate("game.renderer.setAnimationLoop(null); game.build('nose-2 brain-1 body-2 body-1 engine-2 | fin-2@4.0 brake-1@2.6'); game.go('patrol')");
    await step(0.4);
    assert.equal(await p.locator('.hud .brake').isVisible(), false, 'am Flugzeug keine Anzeige');
    // die Taste zum Abwerfen bleibt gedrückt: Klappen bleiben zu
    await p.keyboard.down('Space');
    const held = await step(2.4);
    assert.equal(held.b, 0, 'noch von der Taste zum Abwerfen gedrückt');
    assert.equal(await p.locator('.hud .brake').isVisible(), true);
    await p.keyboard.up('Space');
    const before = await step(0.2);
    await p.keyboard.down('Space');
    const open1 = await step(1);
    assert.equal(open1.b, 1);
    assert.ok(open1.v < before.v * 0.8, `${before.v} ${open1.v}`);
    assert.equal(await p.locator('.hud .brake[data-on]').count(), 1);
    await p.keyboard.up('Space');
    assert.equal((await step(0.6)).b, 0);
    await p.evaluate("game.toWorkshop(); game.build('nose-2 brain-1 body-2 body-1 engine-2 | fin-2@4.0'); game.go('patrol')");
    await step(0.4);
    await p.keyboard.press('Space');
    assert.equal((await step(2.4)).b, null, 'ohne Klappen keine Anzeige');
    return `${Math.round(before.v)} → ${Math.round(open1.v)} m/s`;
  },
  /** Fotomodus: die Welt steht, die Kamera nicht; der Abzug kommt als Datei, danach fliegt sie genau dort weiter */
  async fotomodus() {
    const p = await open();
    await p.evaluate("game.renderer.setAnimationLoop(null); window.n = 0; window.go = (k) => { while (k--) game.draw(1000 + 16 * n++, 1 / 60); }; game.build('nose-2 brain-1 body-2 body-1 engine-2 | fin-2@4.0')");
    await p.keyboard.press('KeyF');
    assert.equal(await p.evaluate('game.photo.active'), false, 'nicht in der Werkstatt');
    await p.evaluate("game.go('patrol'); go(20)");
    await p.keyboard.press('Space');
    await p.evaluate('go(80)');
    const at = () => p.evaluate('JSON.stringify([game.battle.state(), game.battle.readout.distance])');
    const eye = () => p.evaluate('game.photo.camera.position.toArray().map((x) => x.toFixed(2)).join()');
    const before = await at();
    await p.keyboard.press('KeyF');
    await p.evaluate('go(10)');
    const [now, first] = [await at(), await eye()];
    assert.equal(now, before, 'die Welt steht still');
    assert.equal(await p.locator('.hud .tools').isVisible(), false);
    await p.mouse.move(600, 300);
    await p.mouse.down();
    await p.mouse.move(400, 260, { steps: 3 });
    await p.mouse.up();
    await p.mouse.wheel(0, -300);
    await p.keyboard.down('KeyD');
    await p.evaluate('go(6)');
    await p.keyboard.up('KeyD');
    assert.notEqual(await eye(), first);
    assert.equal(await at(), before);
    await p.keyboard.press('Digit2');
    assert.equal(await p.evaluate('game.photo.tint'), 'mono');
    const file = p.waitForEvent('download');
    await p.keyboard.press('Enter');
    await p.evaluate('go(1)');
    const name = (await file).suggestedFilename();
    assert.match(name, /^[a-z0-9-]+-1\.png$/);
    // die Pausenkarte und das Ende des Einsatzes gehören nicht zum Fotografieren
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate('game.photo.active'), false);
    assert.equal(await p.locator('.hud .tools').isVisible(), true);
    await p.evaluate('go(12)');
    assert.notEqual(await at(), before, 'fliegt weiter');
    // über den Knopf hinein, dann Schirm wechseln: Kamera ist weg
    await p.locator('.hud .snapshot').click();
    assert.equal(await p.evaluate('game.photo.active'), true);
    await p.evaluate('game.toWorkshop(); go(2)');
    assert.equal(await p.evaluate("game.photo.active || document.querySelector('#ui').hasAttribute('data-photo')"), false);
    // Raketenstart
    await p.evaluate("game.rocket('sat-2 comp-1 tank-1[s-2] bell-4 ring-1 tank-1[s2] bell-1 | strap-1@2.7', 'Test'); game.startLaunch(); go(4)");
    await p.keyboard.press('Space');
    await p.evaluate('for (let k = 0; k < 400; k++) game.launcher.update(1 / 30); go(1)');
    const t = await p.evaluate('game.launcher.readout.t');
    await p.keyboard.press('KeyF');
    await p.evaluate('go(8)');
    assert.equal(await p.evaluate('game.launcher.readout.t'), t);
    await p.keyboard.press('KeyF');
    await p.evaluate('go(8)');
    assert.ok(await p.evaluate('game.launcher.readout.t') > t);
    return name;
  },
  /** Filmkapsel: von der Raketenbank aus los, mit den Tasten hinein, fangen, Bilder benennen, weiter in die Zentrale */
  async film() {
    const p = await open();
    await film(p);
    await p.evaluate("game.panel.turnTo('line')");
    await p.locator('.plane[data-film]').click();
    assert.equal(await p.evaluate('game.snatch.active'), true);
    // Tasten wirken: D nach rechts
    const x0 = await p.evaluate('game.snatch.state().x');
    await p.keyboard.down('KeyD');
    await p.evaluate('steps(45)');
    await p.keyboard.up('KeyD');
    assert.ok(await p.evaluate('game.snatch.state().vx') > 15 && (await p.evaluate('game.snatch.state().x')) > x0 + 10);
    await p.evaluate('aim(18.2); game.draw(1000, 0)');
    assert.match(await p.evaluate('String(game.snatch.state().out)'), /clean|caught/);
    // Fotomodus geht auch hier
    await p.keyboard.press('KeyF');
    assert.equal(await p.evaluate('game.photo.active'), true);
    await p.evaluate('game.draw(1016, 0.016)');
    await p.keyboard.press('KeyF');
    const before = await p.evaluate('({ coins: game.save.coins, science: game.save.science })');
    await p.evaluate('steps(270); game.draw(1032, 0)');
    await p.waitForSelector('.snatch:not(.homing) .sheet.card');
    assert.equal(await p.locator('.darkroom-prints img').count(), 3);
    assert.equal(await p.locator('.snatch:not(.homing) .quit').isVisible(), false);
    // ein Name je Bild, danach gesperrt; richtig gibt Punkte
    for (let i = 0; i < 3; i++) await p.locator('.darkroom-prints > div').nth(i).locator('button').first().click();
    const right = await p.evaluate("document.querySelectorAll('.darkroom-prints button[data-state=right]').length - document.querySelectorAll('.darkroom-prints button[data-state=wrong]').length");
    const after = await p.evaluate("(() => { const s = JSON.parse(localStorage.getItem('missile-forge')); return { coins: s.coins, science: s.science, film: s.film, first: s.firsts.includes('x-catch') }; })()");
    assert.ok(after.coins - before.coins >= 1400);
    assert.ok([70 + right * 6, 80 + right * 6].includes(after.science - before.science), `${after.science - before.science} ${right}`);
    assert.deepEqual([after.film, after.first], [false, true]);
    await p.keyboard.press('Enter');
    await p.waitForFunction('!game.snatch.active');
    assert.equal(await p.locator('.snatch:not(.homing)').isVisible(), false);
    return `${right} von 3 Schiffen erkannt`;
  },
  /** verfehlt: Skip geht zum nächsten Anflug; zerrissen gibt es keinen. Und der Weg dorthin: nach der ersten Wache des Aufklärers bietet die Zentrale den Fang an */
  async anflug() {
    const p = await open();
    await film(p);
    await p.evaluate('game.toFilm(); game.snatch.key("KeyD", true); steps(620); game.snatch.release(); game.draw(1000, 0)');
    assert.equal(await p.evaluate('game.snatch.state().out'), 'wide');
    await p.keyboard.press('Escape');
    assert.deepEqual(await p.evaluate('[game.snatch.readout.pass, game.snatch.readout.phase, game.snatch.state().out]'), [2, 'run', null]);
    await p.evaluate("game.snatch.state().out = 'struck'; steps(20)");
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate('game.snatch.readout.phase'), 'sea');
    await p.keyboard.press('Escape');
    await p.waitForSelector('.snatch:not(.homing) .sheet.card');
    assert.match(await p.textContent('.snatch:not(.homing) h2'), /torn/);
    await p.keyboard.press('Enter');
    await p.evaluate(() => { game.save.sats = [{ id: 'sat-3', apo: 200, peri: 190, left: 5, film: true }]; game.save.film = false; game.watch('first'); });
    await p.getByRole('button', { name: 'Take the watch' }).click();
    await p.evaluate(() => { game.central.watch.time = 1e4; });
    await p.evaluate(() => { for (let i = 0; i < 400 && !document.querySelector('.log .capsule'); i++) game.draw(2000 + i * 33, 0.033); });
    await p.locator('.log .capsule').click();
    assert.equal(await p.evaluate('game.snatch.active && !document.querySelector(".log")?.offsetParent'), true);
    return 'zweiter Anflug, zerrissen, aus der Zentrale';
  },
  /** abbrechen: nass aus dem Meer; danach ist alles wieder frei */
  async nass() {
    const p = await open();
    const seen = [];
    for (let round = 0; round < 3; round++) {
      await film(p);
      await p.evaluate('game.toFilm(); steps(30); game.draw(1000, 0)');
      await p.keyboard.press('Escape');
      assert.equal(await p.evaluate('game.snatch.readout.phase'), 'sea');
      await p.evaluate('steps(260); game.draw(1016, 0)');
      await p.waitForSelector('.snatch:not(.homing) .sheet.card');
      assert.equal(await p.locator('.darkroom-prints button').count(), 0);
      assert.equal(await p.evaluate('game.save.film'), false);
      await p.keyboard.press('Escape');
      await p.evaluate('game.draw(1032, 0.016)');
      assert.equal(await p.locator('.snatch:not(.homing)').isVisible(), false);
      seen.push(await p.evaluate('(({ geometries, textures }) => `${geometries} ${textures}`)(game.renderer.info.memory)'));
    }
    assert.equal(seen[2], seen[1], seen.join(' | '));
    return seen[2];
  }
};
/** Aufklärer mit voller Kapsel im Dienst, Raketenbank offen; aim() hält das Flugzeug von Hand auf den Schirm */
const film = (p) => p.evaluate(() => {
  game.renderer.setAnimationLoop(null);
  game.save.tech = game.everything();
  game.save.film = true;
  game.swapBench('rockets');
  game.panel.refresh();
  window.steps = (n) => { while (n--) game.snatch.update(1 / 30); };
  window.aim = (t) => {
    const s = game.snatch;
    for (let k = 0; k < t * 30 && !s.state().out; k++) {
      const g = s.state();
      s.release();
      const [x, y] = [g.cx - g.x - g.vx * 0.5, g.cy - (g.y - 6.75) - g.vy * 0.45];
      if (Math.abs(x) > 0.5) s.key(x > 0 ? 'KeyD' : 'KeyA', true);
      if (Math.abs(y) > 0.4) s.key(y > 0 ? 'KeyW' : 'KeyS', true);
      s.update(1 / 30);
    }
    s.release();
  };
});
for (const part of parts) {
  try {
    console.log(`✔ ${part}: ${await tests[part]()}`);
  } catch (e) {
    console.log(`✖ ${part}: ${e.stack}`);
    process.exitCode = 1;
  }
}
if (errors.length) {
  console.log('SEITENFEHLER', errors.slice(0, 5));
  process.exitCode = 1;
}
clearTimeout(stop);
await b.close();
