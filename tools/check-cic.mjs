/**
 * Prüft die Kommandozentrale in einem eigenen, leeren Browser: node tools/check-cic.mjs [teil…] [breite x höhe]
 * Teile: plan maus tasten hand auto spaet innocent englisch zeit satellit luft konvoi werft
 */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const args = process.argv.slice(2);
const size = args.find((a) => /^\d+x\d+$/.test(a)) ?? '1440x900';
const parts = args.filter((a) => a !== size);
const [width, height] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); process.exitCode = 1; void b.close(); }, 27000);
const errors = [];
const open = async () => {
  const c = await b.newContext({ viewport: { width, height } });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(process.env.MF ?? 'http://localhost:5183/');
  await p.waitForFunction('window.game');
  await p.waitForSelector('#loading', { state: 'detached' });
  return p;
};
const seed = (p, n) => p.evaluate((k) => { let s = k; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }, n);
const start = async (p, level = 'first', rocket = process.env.ROCKET ?? '4333', n = 4711) => {
  await seed(p, n);
  await p.evaluate(([l, r]) => { if (r) game.build(r); game.watch(l); }, [level, rocket]);
  await p.click('.central [data-primary]');
  await p.waitForFunction(() => game.central.mode === 'radar');
};
/** Wache weiterdrehen, bis until (Text) stimmt */
const tick = (p, until, max = 200) => p.evaluate(([u, m]) => { const f = new Function('s', 'c', `return ${u}`); return game.tick(() => game.central.watch.over || game.central.mode !== 'radar' || f(game.central.watch, game.central), m); }, [until, max]);
const see = (p) => p.evaluate(() => game.draw(performance.now(), 0));
const live = "s.contacts.filter((e) => !e.fate && e.mark)";

const tests = {
  async plan() {
    const p = await open();
    await p.evaluate(() => game.watch('word'));
    assert.equal(await p.textContent('.choose strong'), 'Yesterday’s Word');
    assert.ok(await p.isDisabled('[data-step=next]'));
    await p.click('[data-step=back]');
    assert.equal(await p.textContent('.choose strong'), 'Bogey Dope');
    // Startrakete: Reichweite zu klein für die dritte Wache, Lampe ist rot
    await p.click('[data-step=next]');
    assert.equal(await p.locator('.checks li[data-ok]').count() < 2, true, 'Startrakete genügt hier nicht');
    // Tafel anklicken → Befehl anklicken → zurück
    const spot = (s, u, v) => p.evaluate(([a, b, c]) => { const m = game.central.at(a, b, c); return m; }, [s, u, v]);
    let at = await spot('orders', 0.5, 0.5);
    await p.mouse.click(at.x, at.y);
    assert.equal(await p.evaluate(() => game.central.station), 'orders');
    await p.waitForTimeout(900);
    at = await spot('order', 0.5, 0.4);
    await p.mouse.click(at.x, at.y);
    assert.equal(await p.evaluate(() => game.central.station), 'order');
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(() => game.central.station), 'orders');
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(() => game.central.station), 'room');
    await p.waitForTimeout(900);
    // Tür zum Raketenmagazin = Werkstatt, die Wache bleibt geplant
    const word = await p.textContent('.facts b');
    at = await spot('door', 0.7, 0.2);
    await p.mouse.click(at.x, at.y);
    await p.waitForSelector('.workshop:not([hidden])', { state: 'attached' });
    await p.evaluate(() => game.toCentral());
    assert.equal(await p.textContent('.facts b'), word, 'Parole bleibt nach dem Bauen');
    await p.waitForTimeout(400);
    await p.keyboard.press('Escape');
    await p.waitForSelector('.workshop:not([hidden])', { state: 'attached' });
  },
  async maus() {
    const p = await open();
    await start(p);
    await tick(p, `${live}.length >= 2`);
    await see(p);
    const ids = await p.evaluate(() => game.central.watch.contacts.filter((c) => !c.fate && c.mark).map((c) => ({ id: c.id, ...game.central.spot(c.id) })));
    for (const c of ids) {
      await p.mouse.click(c.x, c.y);
      assert.match(await p.textContent('.track strong'), /SKUNK/);
    }
    assert.ok(ids.every((c) => c.x > 0 && c.x < width && c.y > 56 && c.y < height - 100), 'Kontakte liegen frei auf dem Schirm');
    await p.click('[data-ask=iff]');
    await tick(p, "s.lines.some((l) => l.query === 'iff' && l.from === 'cic')");
    await p.click('[data-ask=hail]');
    assert.ok(await p.isDisabled('[data-ask=warn]'), 'Funk besetzt');
    await tick(p, "s.lines.some((l) => l.query === 'hail' && l.from !== 'us')");
    await p.click('[data-tag=neutral]');
    assert.match(await p.textContent('.track strong'), /NEUTRAL/);
    // neben den Schirm klicken führt zurück in den Raum
    await p.mouse.click(width - 12, height / 2);
    assert.notEqual(await p.evaluate(() => game.central.station), 'scope');
    await p.evaluate(() => game.central.go('weapons', true));
    await see(p);
    const chaff = await p.evaluate(() => game.central.button('chaff'));
    const before = await p.evaluate(() => game.central.watch.chaff);
    await p.mouse.click(chaff.x, chaff.y);
    assert.equal(await p.evaluate(() => game.central.watch.chaff), before - 1, 'Taste am Pult wirkt');
    // Statustafel: Zeile wählen
    await tick(p, 's.time > 40');
    assert.ok((await p.evaluate(() => game.central.noted(game.central.watch.contacts.find((c) => !c.fate && c.mark).id))).some(Boolean), 'Tafel beschrieben');
    // jede Station lässt sich über die Knöpfe oben erreichen
    for (const s of ['orders', 'chart', 'scope', 'plot', 'status', 'weapons', 'log']) {
      await p.click(`.stations [data-station=${s}]`);
      assert.equal(await p.evaluate(() => game.central.station), s);
    }
  },
  async tasten() {
    const p = await open();
    await start(p, 'colors');
    await tick(p, `${live}.length >= 2`);
    await p.keyboard.press('Tab');
    const first = await p.textContent('.track strong');
    await p.keyboard.press('Tab');
    assert.notEqual(await p.textContent('.track strong'), first);
    await p.keyboard.press('1');
    assert.ok(await p.evaluate(() => game.central.watch.pending.length === 1));
    await p.keyboard.press('2');
    await p.keyboard.press('5');
    assert.equal(await p.evaluate(() => game.central.watch.helo.state), 'out');
    await p.keyboard.press('h');
    assert.match(await p.textContent('.track strong'), /HOSTILE/);
    await p.keyboard.press('h');
    assert.match(await p.textContent('.track strong'), /SKUNK/);
    await p.keyboard.press('e');
    assert.equal(await p.evaluate(() => game.central.watch.radiating), false);
    await p.keyboard.press('e');
    for (const [key, name] of [['o', 'orders'], ['c', 'chart'], ['r', 'scope'], ['p', 'plot'], ['b', 'status'], ['w', 'weapons'], ['l', 'log'], ['Escape', 'room']]) {
      await p.keyboard.press(key);
      assert.equal(await p.evaluate(() => game.central.station), name, key);
    }
    await p.keyboard.press('Escape');
    assert.equal(await p.textContent('.box h2'), 'Leave the watch?');
    const t = await p.evaluate(() => game.central.watch.time);
    await p.waitForTimeout(300);
    assert.equal(await p.evaluate(() => game.central.watch.time), t, 'Uhr steht während der Frage');
    await p.click('.box [data-primary]');
    await p.keyboard.press('Escape');
    await p.click('.box .quiet');
    await p.waitForSelector('.workshop:not([hidden])', { state: 'attached' });
    assert.equal(await p.evaluate(() => Object.keys(game.save.marks).length), 1, 'Abbruch wird nicht verbucht');
  },
  async hand() {
    const p = await open();
    await start(p);
    await p.evaluate(() => { game.pilot.on = game.battle.peace = true; });
    await tick(p, `${live}.some((e) => Math.hypot(e.mark.x, e.mark.z) < 2300)`);
    await p.evaluate(() => { const s = game.central.watch; game.central.select(s.contacts.filter((e) => !e.fate && e.mark).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0].id); });
    const stock = await p.evaluate(() => game.central.watch.missiles);
    await p.click('.fire');
    await p.waitForFunction(() => game.battle.phase === 'fly');
    assert.ok(await p.isHidden('.central'));
    await p.evaluate(() => game.run(() => game.battle.phase !== 'fly', 70));
    await p.waitForSelector('.sheet .go');
    await p.click('.sheet .go');
    await p.waitForFunction(() => game.central.root.hidden === false);
    assert.equal(await p.evaluate(() => game.central.watch.missiles), stock - 1);
    assert.equal(await p.evaluate(() => game.renderer.toneMappingExposure), 1);
    assert.ok(await p.evaluate(() => game.central.watch.lines.some((l) => ['sunk', 'hit', 'miss'].includes(l.code))));
    await tick(p, 'false', 400);
    await p.waitForSelector('.box.log');
    assert.match(await p.textContent('.log header'), /After action report/);
    await p.click('.log [data-primary]');
    assert.equal(await p.evaluate(() => game.central.mode), 'plan');
  },
  async auto() {
    const p = await open();
    await start(p, 'vampire');
    await tick(p, `${live}.some((e) => e.act === 'boat' && Math.hypot(e.mark.x, e.mark.z) < 2800)`, 300);
    await p.evaluate(() => { const c = game.central.watch.contacts.find((e) => e.act === 'boat'); game.central.select(c.id); });
    await p.keyboard.press('g');
    assert.equal(await p.textContent('.fire'), 'Not hostile');
    await p.keyboard.press('h');
    await p.keyboard.press('g');
    assert.equal(await p.textContent('.fire'), 'Fire');
    const stock = await p.evaluate(() => game.central.watch.missiles);
    await p.keyboard.press('f');
    assert.equal(await p.evaluate(() => game.central.watch.missiles), stock - 2);
    await tick(p, '!s.birds.length', 30);
    assert.ok(await p.evaluate(() => game.central.watch.lines.some((l) => ['sunk', 'hit', 'miss'].includes(l.code))));
    // Düppel bei der ersten anfliegenden Rakete
    await tick(p, "s.vampires.length", 120);
  },
  async spaet() {
    const p = await open();
    await start(p, 'vampire');
    await tick(p, 'false', 400);
    await p.waitForSelector('.box.log');
    assert.equal(await p.evaluate(() => game.central.mode), 'log');
    assert.equal(await p.textContent('.log h2'), 'Unsatisfactory');
    const fit = await p.evaluate(() => { const r = document.querySelector('.box.log').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
    assert.ok(fit, 'Bericht passt auf den Schirm');
  },
  async innocent() {
    const p = await open();
    await start(p, 'word');
    await tick(p, `${live}.some((e) => e.side === 'neutral')`);
    await p.evaluate(() => { const s = game.central.watch; const c = s.contacts.find((e) => e.side === 'neutral' && !e.fate); c.hp = 0; c.fate = 'sunk'; c.struck = 40; });
    await tick(p, 'false', 400);
    await p.waitForSelector('.box.log');
    assert.equal(await p.textContent('.log h2'), 'Relieved of duty');
    assert.equal(await p.textContent('.log footer b'), '$0K');
  },
  /** geplante Wache, dann bauen und einen Satelliten starten: dieselbe Wache, aber mit seiner Hilfe */
  async konvoi() {
    const p = await open();
    await p.evaluate(() => { game.save.refits = { shore: 2 }; });
    await start(p, 'convoy');
    await p.evaluate(() => game.renderer.setAnimationLoop(null));
    await tick(p, 's.time > 6', 10);
    assert.equal(await p.evaluate(() => game.central.watch.contacts.filter((c) => c.act === 'charge' && c.mark).length), 3, 'Konvoi ist von Anfang an auf dem Schirm');
    await tick(p, 's.contacts.some((c) => c.prey && c.mark && !c.fate && Math.hypot(c.mark.x, c.mark.z) < 4300)');
    // der Angreifer hält auf den Konvoi zu: die Karte sagt es
    const id = await p.evaluate(() => { const c = game.central.watch.contacts.find((e) => e.prey && e.mark && !e.fate); game.central.select(c.id); return c.id; });
    await tick(p, `document.querySelector('.track dl')?.textContent.includes('Convoy')`, 40);
    assert.match(await p.textContent('.track'), /Convoy/);
    assert.ok(await p.isDisabled('[data-bridge=shore]'), 'erst feindlich, dann schiessen');
    await p.keyboard.press('h');
    // Flugprofil wechselt nur im Leitstrahl
    await p.keyboard.press('j');
    assert.match(await p.textContent('[data-do=guide]'), /skim/);
    await p.keyboard.press('j');
    assert.match(await p.textContent('[data-do=guide]'), /dive/);
    await tick(p, "!document.querySelector('[data-bridge=shore]').disabled", 40);
    await p.click('[data-bridge=shore]');
    assert.equal(await p.evaluate(() => game.central.watch.shore.left), 1);
    assert.ok(await p.evaluate(() => game.central.watch.birds.some((b) => b.kind === 'shore')));
    await tick(p, "!s.birds.length", 40);
    // niemand hilft mehr: der Konvoi wird getroffen, der Bericht nennt ihn
    await tick(p, 'false', 900);
    await p.waitForSelector('.log');
    assert.match(await p.textContent('.log'), /SS [A-Z ]+/);
    assert.ok(await p.evaluate(() => game.central.watch.lines.some((l) => l.code === 'convoy')));
  },
  async werft() {
    const p = await open();
    await p.evaluate(() => { game.save.coins = 2500; game.watch('first'); });
    const word = await p.textContent('.facts b');
    await p.click('[data-yard]');
    await p.waitForSelector('.refit:not([hidden])');
    assert.equal(await p.locator('.job').count(), 8);
    // alles liegt auf dem Blatt, nichts steht über
    const out = await p.evaluate(() => [...document.querySelectorAll('.job')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth || r.bottom > innerHeight || r.top < 56 || e.scrollWidth > e.clientWidth + 1; }).map((e) => e.dataset.refit));
    assert.deepEqual(out, []);
    await p.click('[data-refit=armor]');
    assert.equal(await p.evaluate(() => game.save.coins), 1000);
    assert.equal(await p.getAttribute('[data-refit=armor]', 'data-state'), 'poor');
    await p.click('[data-refit=magazine]');
    assert.ok(await p.isDisabled('[data-refit=shore]'));
    assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('missile-forge')).refits), { armor: 1, magazine: 1 }, 'gespeichert');
    await p.keyboard.press('Escape');
    assert.ok(await p.isHidden('.refit'));
    assert.equal(await p.textContent('.facts b'), word, 'Parole bleibt nach der Werft');
    // gilt schon für diese Wache
    await p.click('.central [data-primary]');
    assert.deepEqual(await p.evaluate(() => [game.central.watch.hull, game.central.watch.missiles - game.central.watch.duty.missiles, document.querySelectorAll('.lives .icon').length]), [4, 2, 4]);
  },
  async luft() {
    const p = await open();
    // Rakete gegen Flugzeuge wählen: Navy → eigene → Navy
    await p.evaluate(() => { game.build('nose-2 body-2 body-2 engine-2 | fin-2@3.9 wing-2@2.98'); game.watch('bogey'); });
    assert.equal(await p.textContent('[data-sam]'), 'Navy issue');
    await p.click('[data-sam]');
    const mine = await p.textContent('[data-sam]');
    assert.notEqual(mine, 'Navy issue');
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('missile-forge')).sam), mine, 'bleibt gespeichert');
    while (await p.textContent('[data-sam]') !== 'Navy issue') await p.click('[data-sam]');
    await start(p, 'bogey', '');
    await p.evaluate(() => game.renderer.setAnimationLoop(null));
    assert.ok(await p.isVisible('.bridge'));
    // Ruder mit Taste und Maus, Gefechtsalarm
    const course = () => p.evaluate(() => Math.round((game.central.watch.ordered * 180) / Math.PI));
    const was = await course();
    await p.keyboard.press('a');
    await p.keyboard.press('a');
    assert.equal(await course(), was - 60);
    await p.click('[data-bridge=right]');
    assert.equal(await course(), was - 30);
    await tick(p, 's.course === s.ordered && !s.helmAt', 12);
    assert.ok(await p.evaluate(() => game.central.watch.lines.some((l) => /standard rudder/.test(l.text))));
    await p.keyboard.press('d');
    await p.keyboard.press('q');
    assert.equal(await p.evaluate(() => game.central.watch.quarters.state), 'setting');
    await tick(p, "s.quarters.state === 'set'", 10);
    assert.match(await p.textContent('.bridge [data-bridge=quarters]'), /Zebra set/);
    // Flugzeug auswählen: andere Rakete, Jäger statt Hubschrauber
    await tick(p, "s.contacts.some((c) => c.act === 'strafe' && c.mark && !c.fate)");
    const id = await p.evaluate(() => { const c = game.central.watch.contacts.find((e) => e.act === 'strafe' && e.mark && !e.fate); game.central.select(c.id); return c.id; });
    assert.match(await p.textContent('.track strong'), /BOGEY/);
    assert.match(await p.textContent('.track'), /Altitude/);
    assert.match(await p.textContent('[data-ask=helo]'), /Fighter/);
    assert.equal(await p.textContent('.fire'), 'Not hostile');
    await p.keyboard.press('1');
    await p.keyboard.press('5');
    await tick(p, `s.contacts.find((c) => c.id === ${id}).sighted`, 8);
    await p.keyboard.press('h');
    await p.keyboard.press('g');
    assert.match(await p.textContent('[data-do=guide]'), /SAM×2/);
    await tick(p, `Math.hypot(s.contacts.find((c) => c.id === ${id}).x, s.contacts.find((c) => c.id === ${id}).z) < 2900 && !s.reload`, 20);
    const sams = await p.evaluate(() => [game.central.watch.sams, game.central.watch.missiles]);
    await p.keyboard.press('f');
    assert.deepEqual(await p.evaluate(() => [game.central.watch.sams, game.central.watch.missiles]), [sams[0] - 2, sams[1]], 'zwei Abwehrraketen, keine Schiffsrakete');
    assert.equal(await p.evaluate(() => game.central.mode), 'radar', 'kein Flug von Hand');
    await tick(p, '!s.birds.length', 12);
    await tick(p, 's.over', 260);
    assert.match(await p.textContent('.log'), /Attack Jet/);
    assert.doesNotMatch(await p.textContent('.log'), /undefined|NaN/);
  },
  async satellit() {
    const p = await open();
    await p.evaluate(() => { game.renderer.setAnimationLoop(null); game.build('4333'); game.rocket('sat-3 comp-1 tank-1[s-1] bell-4 ring-1 tank-2 tank-1 bell-2', 'T'); game.watch('strobe'); });
    const state = () => p.evaluate(() => { const w = game.central.watch; return { reply: w.reply, cast: w.waiting.map((c) => c.ship + c.act).join(), recon: w.gear.recon, strikes: w.strikes }; });
    const before = await state();
    await p.click('[data-build]');
    await p.evaluate(() => { game.startLaunch(); const l = game.launcher; l.act(); const until = (phase) => { for (let i = 0; i < 12000 && l.readout.phase !== phase; i++) l.update(1 / 30); }; until('orbit'); l.act(); until('over'); });
    await p.click('.ascent [data-primary]');
    const after = await state();
    assert.deepEqual([after.reply, after.cast], [before.reply, before.cast]);
    assert.ok(after.recon >= 4 && before.recon < 4, JSON.stringify([before, after]));
  },
  /** läuft alle Ansichten durch: kein deutsches Wort, nichts abgeschnitten */
  async englisch() {
    const p = await open();
    const seen = [];
    const read = async () => seen.push(...(await p.evaluate(() => [document.body.innerText, ...[...document.querySelectorAll('[aria-label], [title]')].map((e) => `${e.getAttribute('aria-label')} ${e.getAttribute('title') ?? ''}`)])));
    await read();
    for (const t of await p.locator('.tabs button:visible').all()) { await t.click(); await read(); }
    // Raketen-Werkbank und Start
    await p.evaluate(() => { game.rocket('sat-3 comp-1 tank-1[s-1] bell-4 ring-1 tank-2 tank-1 bell-2', 'Test'); });
    await read();
    await p.evaluate(() => { game.startLaunch(); game.launcher.act(); for (let i = 0; i < 400; i++) game.launcher.update(1 / 30); game.launchHud.frame(); });
    await read();
    await p.evaluate(() => { game.launcher.stop(); for (let i = 0; i < 200; i++) game.launcher.update(1 / 30); });
    await read();
    await p.evaluate(() => { game.toWorkshop(); game.swapBench(false); });
    await start(p, 'diversion');
    await read();
    await p.evaluate(() => {
      let k = 0;
      game.tick(() => {
        const s = game.central.watch;
        if (++k % 20 === 0) for (const e of s.contacts.filter((x) => !x.fate && x.mark)) {
          game.central.select(e.id);
          const q = ['iff', 'hail', 'advise', 'helo', 'warn'].find((x) => e.asked[x] === undefined && !document.querySelector(`[data-ask=${x}]`).disabled);
          if (q) { document.querySelector(`[data-ask=${q}]`).click(); break; }
        }
        return s.over;
      }, 400, 1 / 20);
    });
    await read();
    seen.push(...(await p.evaluate(() => game.central.watch.lines.map((l) => l.text))));
    const german = /[äöüß]|\b(und|oder|nicht|Schiff|Rakete|Kontakt|Basis|Hafen|keine?|der|das|ein|eine|mit|zu|von|Ton|Start ohne|Treffer|Zurück|Weiter|Fertig|Schicht)\b/;
    const bad = seen.flatMap((t) => t.split('\n')).filter((t) => german.test(t));
    assert.deepEqual(bad, []);
    console.log('  gelesen:', seen.length, 'Texte');
  },
  async zeit() {
    const p = await open();
    await start(p, 'quarters');
    await tick(p, 's.time > 60', 100);
    const frames = await p.evaluate(async (stations) => {
      const out = {};
      const loop = (n) => new Promise((done) => { const list = []; let last = performance.now(); const f = (t) => { game.draw(t, 1 / 60); list.push(t - last); last = t; list.length < n ? requestAnimationFrame(f) : done(list.slice(5).sort((a, b) => a - b)); }; requestAnimationFrame(f); });
      for (const s of stations) { game.central.go(s, true); const l = await loop(80); out[s] = [l[Math.floor(l.length / 2)].toFixed(1), l.at(-3).toFixed(1)]; }
      return out;
    }, ['room', 'scope', 'status', 'weapons']);
    console.log('  Bildzeit ms (Mitte, langsam):', JSON.stringify(frames));
    assert.ok(Object.values(frames).every(([m]) => m < 22));
  }
};
try {
  for (const name of parts.length ? parts : Object.keys(tests)) {
    await tests[name]();
    console.log('ok', name, size);
  }
} catch (e) {
  console.log('FEHLER', e.stack);
  process.exitCode = 1;
} finally {
  if (errors.length) { console.log('SEITENFEHLER', [...new Set(errors)].slice(0, 4).join('\n')); process.exitCode = 1; }
  clearTimeout(stop);
  await b.close();
}
