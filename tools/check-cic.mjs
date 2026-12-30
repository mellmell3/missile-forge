/**
 * Prüft die Kommandozentrale in einem eigenen, leeren Browser: node tools/check-cic.mjs [teil…] [breite x höhe]
 * Teile: plan maus tasten hand auto spaet innocent englisch zeit satellit strom luft konvoi werft kamera zonen sonar
 */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { ruhe } from './warten.mjs';
const args = process.argv.slice(2);
const size = args.find((a) => /^\d+x\d+$/.test(a)) ?? '1440x900';
const parts = args.filter((a) => a !== size);
const [width, height] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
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
    await ruhe(p, 3000);
    at = await spot('order', 0.5, 0.4);
    await p.mouse.click(at.x, at.y);
    assert.equal(await p.evaluate(() => game.central.station), 'order');
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(() => game.central.station), 'orders');
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(() => game.central.station), 'room');
    await ruhe(p, 3000);
    // Tür zum Raketenmagazin = Werkstatt, die Wache bleibt geplant
    const word = await p.textContent('.facts b');
    at = await spot('door', 0.7, 0.2);
    await p.mouse.click(at.x, at.y);
    await p.waitForSelector('.workshop:not([hidden])', { state: 'attached' });
    await p.evaluate(() => game.toCentral());
    assert.equal(await p.textContent('.facts b'), word, 'Parole bleibt nach dem Bauen');
    await ruhe(p);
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
    assert.equal(await p.textContent('.log footer b'), '$0');
  },
  /** geplante Wache, dann bauen und einen Satelliten starten: dieselbe Wache, aber mit seiner Hilfe */
  async kamera() {
    const p = await open();
    await start(p, 'word');
    await p.evaluate(() => game.renderer.setAnimationLoop(null));
    const draw = (n) => p.evaluate((k) => { for (let i = 0; i < k; i++) game.draw(performance.now() + i * 33, 0.033); }, n);
    /** mittlere Helligkeit und Streuung des Fernsehbilds, aus dem fertigen Bild gelesen */
    const look = () => p.evaluate(() => {
      game.draw(performance.now(), 0);
      const src = game.renderer.domElement;
      const c = document.createElement('canvas');
      [c.width, c.height] = [160, 120];
      const [a, b] = [game.central.at('tv', 0.1, 0.18), game.central.at('tv', 0.9, 0.8)];
      const k = src.width / innerWidth;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(src, a.x * k, a.y * k, (b.x - a.x) * k, (b.y - a.y) * k, 0, 0, 160, 120);
      const d = g.getImageData(0, 0, 160, 120).data;
      let [sum, sq, hue] = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) { sum += d[i + 1]; sq += d[i + 1] ** 2; hue += Math.abs(d[i] - d[i + 2]); }
      const n = d.length / 4;
      return { mean: sum / n, dev: Math.sqrt(sq / n - (sum / n) ** 2), hue: hue / n };
    });
    await tick(p, "s.contacts.some((c) => c.act === 'fish' && c.mark)", 60);
    await p.keyboard.press('v');
    assert.equal(await p.evaluate(() => game.central.station), 'tv');
    await draw(30);
    // Freund, Fischer, Gegner: überall ein Bild, schwarzweiss und weder zu dunkel noch zu hell
    for (const [side, act, ship] of [['friend', 'home', 'patrol'], ['neutral', 'fish', 'trawler'], ['hostile', 'raid', 'speedboat'], ['hostile', 'decoy', 'corvette']]) {
      await p.evaluate(([a, b, c]) => {
        const s = game.central.watch;
        const e = s.contacts[0];
        Object.assign(e, { side: a, act: b, ship: c, x: 1400, z: -900, heading: 1, speed: 4, goals: [{ x: 9000, z: -9000 }], flashed: false });
        e.mark = { ...(e.mark ?? {}), x: e.x, z: e.z, at: s.time, alt: 0, speed: 4, heading: 1, id: e.id };
        e.id += 50;
        s.lamp = null;
        game.central.select(e.id);
      }, [side, act, ship]);
      await draw(40);
      const pic = await look();
      assert.ok(pic.mean > 35 && pic.mean < 190 && pic.dev > 5, `${ship}: Bild ist zu sehen ${JSON.stringify(pic)}`);
      assert.ok(pic.hue < 26, `${ship}: keine Farben ${JSON.stringify(pic)}`);
    }
    // Morselampe: nur hier ein Knopf, der Freund antwortet, der Gegner nicht
    for (const side of ['friend', 'hostile']) {
      await p.evaluate((a) => { const e = game.central.watch.contacts[0]; Object.assign(e, { side: a, act: a === 'friend' ? 'home' : 'raid', ship: 'patrol', x: 1400, z: -900, flashed: false }); e.fate = null; e.turned = false; }, side);
      await draw(2);
      await p.keyboard.press('i');
      assert.ok(await p.evaluate(() => !!game.central.watch.lamp), 'Lampe ruft an');
      await draw(1);
      assert.ok(await p.isDisabled('[data-do=lamp]'));
      await p.evaluate(() => { const s = game.central.watch; const e = s.contacts[0]; for (let i = 0; i < 900 && s.lamp; i++) { Object.assign(e, { x: 1400, z: -900 }); game.central.update(1 / 30); } });
      const text = await p.evaluate(() => game.central.watch.lines.filter((l) => l.text.startsWith('Signal bridge')).at(-1).text);
      if (side === 'friend') assert.match(text, /flashes/);
      else assert.match(text, /stays dark/);
    }
    await p.keyboard.press('v');
    assert.equal(await p.evaluate(() => game.central.station), 'room');
    assert.ok(await p.isHidden('[data-do=lamp]'));
    // Schweizer Tastatur: die Taste mit der Aufschrift Y meldet KeyZ
    await p.evaluate(() => { const e = game.central.watch.contacts[0]; e.tag = 'unknown'; dispatchEvent(new KeyboardEvent('keydown', { key: 'y', code: 'KeyZ', bubbles: true })); });
    assert.equal(await p.evaluate(() => game.central.watch.contacts[0].tag), 'friend', 'Y auf der Schweizer Tastatur');
  },
  async zonen() {
    const p = await open();
    await start(p, 'convoy', 'nose-2 seek-1 charge-1 body-3 engine-1 | fin-2@2.6');
    await p.evaluate(() => game.renderer.setAnimationLoop(null));
    await tick(p, 's.time > 8', 20);
    const set = (ship, hp) => p.evaluate(([a, n]) => {
      const s = game.central.watch;
      const c = s.contacts[0];
      Object.assign(c, { act: 'boat', ship: a, side: 'hostile', tag: 'hostile', hp: n ?? game.ship(a).hp, x: 1500, z: -900, heading: 2.2, speed: 6, goals: [{ x: -9000, z: -9000 }], hurt: null, fate: null, muted: false, shots: 0 });
      c.mark = { ...(c.mark ?? {}), x: c.x, z: c.z, at: s.time, alt: 0, speed: 0, heading: c.heading, id: c.id };
      s.contacts.length = 1;
      s.waiting.length = 0;
      s.reload = 0;
      game.central.select(c.id);
    }, [ship, hp ?? null]);
    /** Schuss von Hand, die Rakete taucht 60 m neben der Stelle (x, y) auf */
    const hit = async (x, y) => {
      await p.evaluate(() => { void game.shootAt(game.central.watch.contacts[0]); });
      await p.waitForFunction(() => game.battle.phase === 'fly');
      // Leertaste kürzt die Ladezeit ab
      assert.ok(await p.evaluate(() => game.battle.carry > 1));
      await p.keyboard.press('Space');
      assert.equal(await p.evaluate(() => game.battle.carry), 0);
      return p.evaluate(([lx, ly]) => {
        const { flight: f, track: t } = game.battle.state();
        const [c, s] = [Math.cos(t.heading), Math.sin(t.heading)];
        Object.assign(f.pos, { x: t.x + c * lx + s * 60, y: ly + 1.2, z: t.z - s * lx + c * 60 });
        Object.assign(f, { phase: 'burn', yaw: Math.atan2(s, c), pitch: 0, fall: 0, speed: 170, time: 5 });
        let [slow, k] = [0, 0];
        while (game.battle.phase === 'fly' && k++ < 400) { game.battle.update(game.battle.tempo / 60); if (game.battle.tempo < 1) slow++; }
        return { slow: slow / 60, zone: game.battle.mission.damage.hits.at(-1)?.zone, hp: game.battle.mission.hp };
      }, [x, y]);
    };
    const back = async () => { await p.waitForSelector('.hud .hits i'); await p.click('.hud [data-primary]'); await p.waitForFunction(() => game.central.mode === 'radar' && !document.querySelector('.central').hidden); };
    await set('frigate');
    const mag = await hit(42, 4);
    assert.equal(mag.zone, 'magazine');
    assert.ok(mag.slow > 0.2 && mag.slow < 0.75, `Zeitlupe ${mag.slow} s`);
    assert.match(await p.textContent('.banner'), /Magazine/);
    await back();
    // zweiter Schuss: der erste Treffer ist noch da, jetzt die Maschine
    await p.evaluate(() => { game.central.watch.reload = 0; });
    const engine = await hit(-24, 3);
    assert.equal(engine.zone, 'engine');
    assert.ok(engine.hp < mag.hp);
    assert.equal(await p.locator('.hud .hits i').count().catch(() => 0) || await p.waitForSelector('.hud .hits i').then(() => p.locator('.hud .hits i').count()), 2);
    await back();
    const c = await p.evaluate(() => { const e = game.central.watch.contacts[0]; return { way: e.hurt.way, hits: e.hurt.hits.length, hp: e.hp }; });
    assert.equal(c.hits, 2);
    assert.ok(c.way < 0.6 && Math.abs(c.hp - engine.hp) < 1);
    assert.ok(await p.evaluate(() => game.central.watch.lines.some((l) => /losing way/.test(l.text))));
    // Wassereinbruch im Flug: das Schiff sinkt, bevor die nächste Rakete da ist
    await set('patrol', 3);
    await p.evaluate(() => { const c = game.central.watch.contacts[0]; c.hurt = { hits: [{ x: 0, y: 0.5, z: 4, zone: 'waterline', damage: 9 }], flood: 30, way: 1, blind: 0, dead: [] }; void game.shootAt(c); });
    await p.waitForFunction(() => game.battle.phase === 'fly');
    await p.evaluate(() => { for (let i = 0; i < 600 && game.battle.phase === 'fly'; i++) game.battle.update(1 / 60); });
    assert.equal(await p.evaluate(() => game.battle.mission.hp), 0);
    assert.match(await p.textContent('.banner'), /sunk/);
    await back();
    assert.equal(await p.evaluate(() => game.central.watch.contacts[0].fate), 'sunk');
  },
  async konvoi() {
    const p = await open();
    await p.evaluate(() => { game.save.refits = { shore: 2 }; });
    await start(p, 'convoy');
    await p.evaluate(() => game.renderer.setAnimationLoop(null));
    await tick(p, 's.time > 6', 10);
    assert.equal(await p.evaluate(() => game.central.watch.contacts.filter((c) => c.act === 'charge' && c.mark).length), 3, 'Konvoi ist von Anfang an auf dem Schirm');
    // der Angreifer hält auf den Konvoi zu: die Karte sagt es
    await tick(p, "s.contacts.some((e) => { if (!e.prey || !e.mark || e.fate) return false; c.select(e.id); return !!document.querySelector('.track dl')?.textContent.includes('Convoy'); })");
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
    // wer durchkam, hat ihn auch getroffen und das wurde gemeldet
    assert.ok(await p.evaluate(() => { const s = game.central.watch; return s.lines.some((l) => l.code === 'convoy') === s.contacts.some((c) => c.prey && c.attacked); }));
  },
  /** eigener Raketentorpedo: im Einsatzplan laden, bleibt gespeichert */
  async fisch() {
    const p = await open();
    await p.evaluate(() => { game.build('nose-12 body-3 body-2 engine-3 | fin-2@4.6'); game.watch('sierra'); });
    const swap = p.locator('.central [data-fish]');
    assert.match(await swap.textContent(), /^[A-Z]/);
    const before = await p.evaluate(() => ({ ...game.central.watch.fish }));
    await swap.click();
    const after = await p.evaluate(() => ({ fish: { ...game.central.watch.fish }, kept: game.save.fish }));
    assert.notEqual(after.fish.name, before.name);
    assert.equal(after.kept, after.fish.name);
    assert.ok((await swap.textContent()).includes(after.fish.name));
    await p.click('.central [data-primary]');
    await p.waitForFunction(() => game.central.mode === 'radar');
    assert.equal(await p.evaluate(() => game.central.watch.fish.name), after.fish.name);
    await see(p);
  },
  async sonar() {
    const p = await open();
    await start(p, 'silent');
    await p.evaluate(() => game.renderer.setAnimationLoop(null));
    const deep = (act) => p.evaluate((a) => { const c = game.central.watch.contacts.find((e) => e.act === a && !e.fate); return c && { id: c.id, side: (Math.atan2(c.x, -c.z) * 180) / Math.PI, heard: !!c.heard, mark: !!c.mark }; }, act);
    await tick(p, "s.contacts.some((c) => c.act === 'sister' && c.heard)", 300);
    // eigenes Boot: nur Peilung, am Horchgerät auf die Spur klicken
    await p.keyboard.press('u');
    assert.equal(await p.evaluate(() => game.central.station), 'sonar');
    for (let i = 0; i < 6; i++) await p.evaluate(() => game.central.update(0.1));
    await see(p);
    const touch = async (c) => {
      const at = await p.evaluate((side) => game.central.at('sonar', (60 + ((side + 90) / 180) * 690) / 1536, 230 / 1044), c.side);
      await p.mouse.click(at.x, at.y);
    };
    const own = await deep('sister');
    await touch(own);
    assert.match(await p.textContent('.track h2, .track strong'), /SIERRA/);
    assert.equal(await p.evaluate(() => game.central.phones.kind), 'own');
    assert.doesNotMatch(await p.textContent('.track'), /friend|battery|ours|whale|hz/i, 'die Karte verrät das Muster nicht');
    assert.deepEqual(await p.locator('[data-ask] span').allTextContents(), ['Ping', 'Phone', 'Advise', 'Charges', 'Helo']);
    assert.ok(await p.isDisabled('.go.fire'));
    await p.keyboard.press('2');
    await tick(p, `s.lines.some((l) => l.id === ${own.id} && l.code === 'auth')`, 30);
    assert.ok(await p.evaluate((id) => { const s = game.central.watch; return s.lines.find((l) => l.id === id && l.code === 'auth').text.includes(s.reply); }, own.id), 'das Telefon nennt das heutige Wort');
    await p.keyboard.press('y');
    assert.equal(await p.evaluate((id) => game.central.watch.contacts.find((c) => c.id === id).tag, own.id), 'friend');
    // Gegner: hören, anpingen, Raketentorpedo; X wirft gegen Torpedos Lärm statt Düppel
    await tick(p, "s.contacts.some((c) => c.act === 'lurk' && c.heard && !c.fate)", 300);
    const foe = await deep('lurk');
    await touch(foe);
    assert.equal(await p.evaluate(() => game.central.phones.kind === 'battery' || game.central.phones.kind === 'snorkel'), true);
    await p.keyboard.press('h');
    await see(p);
    const stock = await p.evaluate(() => game.central.watch.torps);
    for (let i = 0; i < 5; i++) {
      await p.keyboard.press(i % 2 ? '5' : '1');
      await tick(p, `!document.querySelector('.go.fire').disabled || s.contacts.find((c) => c.id === ${foe.id}).fate`, 40);
      if (await p.isEnabled('.go.fire')) {
        await p.keyboard.press('f');
        assert.ok(await p.evaluate(() => game.central.watch.birds.some((e) => e.kind === 'torp')), 'Raketentorpedo unterwegs');
        await tick(p, "!s.birds.length", 40);
      }
      if ((await p.evaluate((id) => game.central.watch.contacts.find((c) => c.id === id).fate, foe.id)) === 'sunk') break;
    }
    assert.ok(await p.evaluate((n) => game.central.watch.torps < n, stock));
    assert.equal(await p.evaluate((id) => game.central.watch.contacts.find((c) => c.id === id).fate, foe.id), 'sunk');
    // jede Wache hat ihr Horchgerät; zurück mit der gleichen Taste
    await p.keyboard.press('u');
    assert.equal(await p.evaluate(() => game.central.station), 'room');
  },
  async werft() {
    const p = await open();
    await p.evaluate(() => { game.save.coins = 2500; game.watch('first'); });
    const word = await p.textContent('.facts b');
    await p.evaluate(() => game.refit.show());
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
  /** Treffer: Sicherungen fallen, einlegen bringt das Radar zurück; fremder Satellit im Befehl und im Bericht */
  async strom() {
    const p = await open();
    await p.evaluate(() => { game.renderer.setAnimationLoop(null); game.pilot.careless = true; });
    await start(p, 'standoff');
    assert.equal(await p.locator('[data-station=power][data-alert]').count(), 0);
    // ein Einschlag, wie ihn eine Rakete macht
    await p.evaluate(() => { const w = game.central.watch; w.vampires.push({ id: 99, from: 0, start: { x: 900, z: 0 }, x: 1, z: 0, at: w.time - 9.99, time: 10, state: 'in', checked: true, engaged: true }); });
    await tick(p, 's.power', 3);
    const read = () => p.evaluate(() => { const w = game.central.watch; return { open: w.power?.open.map((o, i) => (o ? i : -1)).filter((i) => i >= 0) ?? null, short: w.power?.short, life: w.life, radar: document.querySelector('[data-do=radar] small').textContent }; });
    const hit = await read();
    assert.ok(hit.open.includes(0) && hit.open.length >= 3 && hit.life < 3 + 9, JSON.stringify(hit));
    assert.equal(hit.radar, 'no power');
    assert.equal(await p.textContent('.track strong'), 'Radar down');
    assert.equal(await p.locator('[data-station=power][data-alert]').count(), 1);
    await p.keyboard.press('KeyZ');
    assert.equal(await p.evaluate(() => game.central.station), 'power');
    await p.evaluate(() => { game.central.go('power', true); game.central.update(0); });
    for (const i of hit.open.filter((k) => k !== hit.short)) {
      const at = await p.evaluate((k) => game.central.breaker(k), i);
      await p.mouse.click(at.x, at.y);
    }
    assert.deepEqual((await read()).open, [hit.short], 'nur Rot bleibt draussen');
    await tick(p, '!s.power', 8);
    assert.equal((await read()).radar, 'on');
    // der Satellit kommt: im Befehl, im Funk, im Bericht
    await p.evaluate(() => { const w = game.central.watch; w.contacts.forEach((c) => (c.fate = 'gone')); w.waiting.length = 0; });
    await p.keyboard.press('KeyE');
    await tick(p, "s.overhead.state === 'over'", 90);
    await p.evaluate(() => game.tick(() => false, 2));
    assert.match(await p.textContent('.pass'), /^Satellite \d+ s$/);
    await tick(p, "s.overhead.state === 'gone'", 90);
    const sky = await p.evaluate(() => game.central.watch.lines.filter((l) => l.code === 'bird').map((l) => l.text));
    assert.equal(sky.length, 3, sky.join(' | '));
    await p.evaluate(() => game.tick(() => game.central.mode === 'log', 300));
    assert.match(await p.textContent('.log .sky'), /never heard us/);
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
    await p.evaluate(() => game.ready.show()); await read(); await p.evaluate(() => game.ready.hide());
    // Raketen-Werkbank und Start
    await p.evaluate(() => { game.rocket('sat-3 comp-1 tank-1[s-1] bell-4 ring-1 tank-2 tank-1 bell-2', 'Test'); });
    await read();
    await p.evaluate(() => { game.startLaunch(); game.launcher.act(); for (let i = 0; i < 400; i++) game.launcher.update(1 / 30); game.launchHud.frame(); });
    await read();
    await p.evaluate(() => { game.launcher.stop(); for (let i = 0; i < 200; i++) game.launcher.update(1 / 30); });
    await read();
    await p.evaluate(() => { game.toWorkshop(); game.swapBench('missiles'); });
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
