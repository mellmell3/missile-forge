/** Seitenstapel im Spiel: mit der Maus stecken und lösen, fliegen, speichern und teilen: TEIL=stecken,loesen,flug,salve,ablage,streben,bruch,gross node tools/check-racks.mjs */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const only = process.env.TEIL?.split(',');
const errors = [];
const TRIAD = 'nose-2 body-2 body-2 engine-2 | fin-2@3.9 arm-2[p1](nose-14+body-2+engine-1)@2.2';
const open = async (width = 1440, height = 900) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width, height } });
  p.setDefaultTimeout(6000);
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(process.env.MF ?? 'http://localhost:5183/', { timeout: 25000 });
  await p.waitForFunction('window.game', null, { timeout: 25000 });
  await p.waitForSelector('#loading', { state: 'detached', timeout: 25000 });
  const plan = () => p.evaluate(() => game.save.design.map((s) => s.id + s.fins.map((f) => `{${f.id}${f.feed ? '+line' : ''}${f.brace ? '+strut' : ''}${f.stack ? ` ${f.stack.map((x) => x.id).join('+')}` : ''}}`).join('')).join(' '));
  const point = (z, angle) => p.evaluate((j) => game.workshop.point(j), { z, angle });
  const tab = async (name) => { await p.click(`.tabs button:has-text("${name}"):visible`); await p.waitForTimeout(80); };
  /** Teil aus dem Regal nehmen und an diese Naht klicken */
  const put = async (id, z, angle) => {
    await p.click(`[data-part="${id}"]:visible`);
    await p.mouse.move(700, 700, { steps: 3 }); await p.waitForTimeout(480);
    const q = await point(z, angle);
    await p.mouse.move(q.x, q.y, { steps: 4 }); await p.waitForTimeout(250);
    await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(250);
  };
  return { p, plan, point, tab, put, close: () => b.close() };
};
const PARTS = {
  /** alles einzeln mit der Maus */
  async stecken() {
    const { p, plan, tab, put, close } = await open();
    await p.evaluate("game.save.coins = 50000; game.everything(); game.build('nose-2 body-2 body-2 engine-2 | fin-2@3.9')"); await p.waitForTimeout(400);
    await tab('Staging'); await p.click('[data-part="line-1"]:visible'); await p.mouse.move(700, 700, { steps: 3 }); await p.waitForTimeout(400);
    await p.keyboard.press('Escape');
    await put('arm-2', 2.2); assert.equal(await plan(), 'nose-2 body-2{arm-2} body-2{fin-2} engine-2');
    await tab('Airframe'); await put('body-2', 2.2, Math.PI);
    await tab('Propulsion'); await put('engine-1', 2.95, 0);
    await tab('Warhead'); await put('nose-14', 1.45, 0);
    await tab('Staging'); await put('line-1', 2.2, 0);
    assert.equal(await plan(), 'nose-2 body-2{arm-2+line nose-14+body-2+engine-1} body-2{fin-2} engine-2');
    // Stufenliste zeigt den Abschnitt mit den Seitenstapeln, das Datenblatt den Schalter für die Leitung
    assert.match(await p.locator('.stage').first().innerText(), /Side stacks ×2/);
    await p.evaluate('game.panel.builder.pick({ section: 1, fin: 0 })');
    await p.click('[data-option="feed-0"]'); assert.ok(!(await plan()).includes('+line')); await p.click('[data-option="feed-1"]'); assert.ok((await plan()).includes('+line'));
    // Doppelklick steckt ans gewählte Teil der Seite
    await p.evaluate('game.panel.builder.pick({ section: 1, fin: 0, sub: 1 })'); await tab('Airframe'); await p.dblclick('[data-part="body-6"]:visible'); await p.waitForTimeout(200);
    assert.match(await plan(), /nose-14\+body-2\+body-6\+engine-1/);
    await p.keyboard.press('Backspace'); await p.waitForTimeout(150); assert.match(await plan(), /nose-14\+body-2\+engine-1/);
    // eine Leitung mit eingestellter Symmetrie lässt den Seitenstapel, wie er ist; ein Teil mit Flossen geht nicht an die Seite
    await p.evaluate('game.panel.builder.pick({ section: 1, fin: 0 })'); await p.click('[data-option="feed-0"]'); await p.keyboard.press('Escape');
    for (let i = 0; i < 9 && (await p.evaluate('game.panel.builder.ring')) !== 4; i++) { await p.evaluate('game.panel.builder.pick(null)'); await p.keyboard.press('x'); }
    assert.equal(await p.evaluate('game.panel.builder.ring'), 4);
    await tab('Staging'); await p.dblclick('[data-part="line-1"]:visible'); await p.waitForTimeout(200);
    assert.ok((await plan()).includes('+line')); assert.equal(await p.evaluate('game.save.design[1].fins[0].count ?? 2'), 2);
    await close();
    return 'Pylon, Tank, Antrieb, Spitze, Leitung';
  },
  /** anfassen, wegziehen, umhängen, rückgängig, Symmetrie */
  async loesen() {
    const { p, plan, point, close } = await open();
    await p.evaluate((t) => { game.save.coins = 50000; game.everything(); game.build(t); }, TRIAD); await p.waitForTimeout(700);
    const whole = await plan();
    const tank = () => p.evaluate('game.workshop.parts().find((x) => x.spot.sub === 1).at');
    let q = await tank();
    // kurz gezupft: bleibt, wo es ist
    await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.move(q.x + 2, q.y + 20, { steps: 4 }); await p.waitForTimeout(300); await p.mouse.up(); await p.waitForTimeout(400);
    assert.equal(await plan(), whole);
    q = await tank(); await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.move(q.x + 4, q.y + 260, { steps: 8 }); await p.waitForTimeout(400);
    assert.equal(await p.evaluate('game.panel.builder.holding'), true);
    const r = await point(0.9); await p.mouse.move(r.x, r.y, { steps: 5 }); await p.waitForTimeout(400); await p.mouse.up(); await p.waitForTimeout(300);
    assert.equal(await plan(), 'nose-2 body-2 body-2{arm-2+line nose-14+engine-1} body-2{fin-2} engine-2');
    await p.keyboard.press('Meta+z'); await p.waitForTimeout(300); assert.equal(await plan(), whole);
    await p.evaluate('game.panel.builder.pick({ section: 1, fin: 0 })'); await p.click('[data-option="count-4"]'); await p.waitForTimeout(200);
    assert.equal(await p.evaluate('game.save.design[1].fins[0].count'), 4);
    // die ganze Seite samt Stapel wegwerfen
    await p.keyboard.press('Backspace'); await p.waitForTimeout(200); assert.equal(await plan(), 'nose-2 body-2 body-2{fin-2} engine-2');
    await close();
    return 'zupfen, umhängen, zurück, löschen';
  },
  /** zündet zu dritt, wirft die Seite ab, trifft */
  async flug() {
    const { p, close } = await open(1280, 720);
    const r = await p.evaluate((text) => {
      game.renderer.setAnimationLoop(null);
      game.build(text); game.pilot.on = true; game.battle.peace = true;
      game.startTest(game.save.design, game.ship('patrol'));
      for (let i = 0; i < 90; i++) game.battle.update(1 / 60);
      const flames = () => { let n = 0; game.battle.scene.traverse((o) => { if (o.name === 'flame' && o.visible) n++; }); return n; };
      const sheds = () => { let n = 0; game.battle.scene.traverse((o) => { if (o.name === 'shed') n++; }); return n; };
      game.battle.dropNow();
      let [t, early, late, off, top, t0] = [0, 0, 0, 0, 0, 90000];
      while (t < 40 && game.battle.phase !== 'impact') {
        game.battle.update(1 / 60); t += 1 / 60;
        if (Math.abs(t - 2) < 0.009) { game.draw(t0 += 16, 0); early = flames(); }
        if (!off && sheds()) { off = t; for (let i = 0; i < 30; i++) game.battle.update(1 / 60); t += 0.5; game.draw(t0 += 16, 0); late = flames(); }
        top = Math.max(top, game.battle.state()?.flight?.speed ?? 0);
      }
      return { t, early, late, off, top, outcome: game.battle.mission.shots.at(-1)?.outcome };
    }, TRIAD);
    assert.equal(r.early, 3, 'drei Flammen'); assert.equal(r.late, 1, 'danach nur noch der Rumpf');
    assert.ok(r.off > 2.5 && r.off < 9, `Abwurf nach ${r.off}`);
    assert.equal(r.outcome, 'hit');
    await close();
    return `Abwurf ${r.off.toFixed(1)} s, Treffer ${r.t.toFixed(1)} s`;
  },
  /** zweite Rakete der Salve hat nach der ersten schon abgeworfen; fest verschraubte bleiben dran */
  async salve() {
    const { p, close } = await open(1280, 720);
    const r = await p.evaluate(() => {
      game.renderer.setAnimationLoop(null);
      game.build('nose-2 body-2 body-2 engine-2 | fin-2@3.9 arm-1(nose-14+body-6+engine-1)@2.2'); game.battle.peace = true;
      game.startTest(game.save.design, game.ship('patrol'));
      for (let i = 0; i < 90; i++) game.battle.update(1 / 60);
      game.battle.dropNow();
      const engines = () => { let n = 0; game.battle.scene.traverse((o) => { if (o.name === 'engine-1' && o.isGroup) n++; }); return n; };
      let t = 0; const seen = new Set(); let least = 9;
      while (t < 30 && game.battle.phase === 'fly') { game.battle.update(1 / 60); t += 1 / 60; const f = game.battle.state()?.flight; if (f) { seen.add(f.leg ?? 0); if (game.battle.phase === 'fly') least = Math.min(least, engines()); } }
      game.toWorkshop();
      for (let i = 0; i < 30; i++) game.battle.update(1 / 60);
      return { legs: [...seen], least };
    });
    assert.deepEqual(r.legs, [0, 1]); assert.equal(r.least, 2, 'fester Pylon verliert nichts');
    await close();
    return 'fester Pylon fliegt leer mit';
  },
  /** Strebe und Mehrfachhalter mit der Maus, Warnung im Datenblatt */
  async streben() {
    const { p, plan, tab, put, close } = await open();
    await p.evaluate("game.save.coins = 50000; game.everything(); game.build('nose-2 body-2 body-2 engine-2 | fin-2@3.9 arm-1(nose-14+body-3+engine-2)@2.2')"); await p.waitForTimeout(400);
    const warned = () => p.evaluate(() => document.body.innerText.includes('tears off'));
    await tab('Staging'); await put('strut-1', 2.2, 0);
    assert.equal(await plan(), 'nose-2 body-2{arm-1+strut nose-14+body-3+engine-2} body-2{fin-2} engine-2');
    await p.evaluate('game.panel.builder.pick({ section: 1, fin: 0 })');
    await p.click('[data-option="brace-0"]'); assert.ok(!(await plan()).includes('+strut')); await p.click('[data-option="brace-1"]'); assert.ok((await plan()).includes('+strut'));
    assert.equal(await warned(), false);
    // Halter: Doppelklick setzt ihn vor den Antrieb, der nächste ersetzt ihn
    await p.keyboard.press('Escape'); await p.evaluate('game.panel.builder.pick(null)'); await tab('Propulsion');
    await p.dblclick('[data-part="mount-2"]:visible'); await p.waitForTimeout(250); assert.match(await plan(), /body-2\{fin-2\} mount-2 engine-2$/);
    await p.dblclick('[data-part="mount-4"]:visible'); await p.waitForTimeout(250); assert.match(await plan(), /body-2\{fin-2\} mount-4 engine-2$/);
    // an die Seite geht er nicht, der Bauplan bleibt heil
    const before = await plan(); await p.evaluate('game.panel.builder.pick({ section: 1, fin: 0, sub: 1 })'); await p.dblclick('[data-part="mount-2"]:visible'); await p.waitForTimeout(250);
    assert.ok((await plan()).includes('nose-14+body-3+engine-2'), before);
    await p.keyboard.press('Meta+z'); await p.waitForTimeout(150);
    await p.reload(); await p.waitForFunction('window.game'); await p.waitForSelector('#loading', { state: 'detached' });
    assert.ok((await plan()).includes('+strut'), 'Strebe gespeichert');
    await close();
    return 'Strebe, Doppel- und Vierfachhalter';
  },
  /** harte Kurve: ohne Strebe reisst der Stapel ab, mit Strebe hält er */
  async bruch() {
    const { p, close } = await open(1280, 720);
    const fly = (text) => p.evaluate((text) => {
      game.renderer.setAnimationLoop(null);
      game.toWorkshop(); game.build(text); game.battle.peace = true;
      game.startTest(game.save.design, game.ship('patrol'));
      for (let i = 0; i < 90; i++) game.battle.update(1 / 60);
      game.battle.dropNow();
      const sheds = () => { let n = 0; game.battle.scene.traverse((o) => { if (o.name === 'shed') n++; }); return n; };
      let [t, most, torn] = [0, 0, 0];
      game.input.read = () => ({ x: t > 2 && t < 6 ? 1 : 0, y: 0.15 });
      while (t < 8 && game.battle.phase === 'fly') { game.battle.update(1 / 60); t += 1 / 60; most = Math.max(most, game.battle.readout.strain); torn = Math.max(torn, sheds()); }
      return { t, most, torn, fail: game.battle.mission.shots.at(-1)?.fail?.title ?? null };
    }, text);
    const plain = await fly('nose-2 body-2 body-2 engine-2 | fin-2@3.9 arm-1(nose-14+body-3+engine-2)@2.2');
    assert.equal(plain.fail, 'Tore apart'); assert.ok(plain.most > 0.6 && plain.torn >= 1, JSON.stringify(plain));
    const braced = await fly('nose-2 body-2 body-2 engine-2 | fin-2@3.9 arm-1[b1](nose-14+body-3+engine-2)@2.2');
    assert.equal(braced.fail, null); assert.equal(braced.torn, 0);
    const girder = await fly('nose-4 charge-3 truss-1 body-3 engine-3 | fin-3@5');
    assert.equal(girder.fail, 'Broke in two');
    await close();
    return `abgerissen nach ${plain.t.toFixed(1)} s, mit Strebe heil`;
  },
  /** auf der Werkbank der Trägerraketen: gleiche Handgriffe, eigene Teile */
  async gross() {
    const { p, tab, put, close } = await open();
    const plan = () => p.evaluate(() => game.save.rocket.map((s) => s.id + s.fins.map((f) => `{${f.id}${f.feed ? '+line' : ''}${f.brace ? '+strut' : ''}${f.stack ? ` ${f.stack.map((x) => x.id).join('+')}` : ''}}`).join('')).join(' '));
    await p.evaluate("game.save.coins = 50000; game.everything(); game.rocket('sat-1 tank-1[s-3] bell-4 ring-1 tank-2 bell-2', 'Test')"); await p.waitForTimeout(500);
    // Naht 2.3 m hinter der Spitze, mitten im grossen Tank
    await tab('Staging'); await put('arm-4', 2.3); assert.match(await plan(), /tank-2\{arm-4\} bell-2$/);
    await tab('Tanks'); await put('tank-2', 2.3, 0);
    await tab('Engines'); await put('bell-2', 2.9, 0);
    await tab('Payload'); await put('cone-1', 1.45, 0);
    assert.match(await plan(), /tank-2\{arm-4 cone-1\+tank-2\+bell-2\} bell-2$/);
    // eine Nutzlast hat an der Seite nichts verloren
    await p.evaluate('game.panel.builder.pick({ section: 4, fin: 0, sub: 1 })'); await p.dblclick('[data-part="sat-2"]:visible'); await p.waitForTimeout(250);
    assert.match(await plan(), /^sat-1 .*arm-4 cone-1\+tank-2\+bell-2/); assert.ok((await p.locator('body').innerText()).includes('Only fits the main stack'));
    const warned = () => p.evaluate(() => document.querySelector('.workshop:not([hidden])').innerText.includes('needs a strut'));
    await p.evaluate('game.panel.builder.pick(null)');
    if (!(await warned())) { await p.click('.workshop:not([hidden]) button:has-text("Advice")'); await p.waitForTimeout(150); }
    assert.equal(await warned(), true, 'Rat nennt die fehlende Strebe');
    await tab('Staging'); await put('strut-1', 2.3, 0); await put('line-1', 2.3, 0);
    assert.match(await plan(), /arm-4\+line\+strut cone-1\+tank-2\+bell-2/); assert.equal(await warned(), false);
    assert.match(await p.locator('.workshop:not([hidden]) .stages').innerText(), /Side stacks ×2/);
    const whole = await plan();
    await p.reload(); await p.waitForFunction('window.game'); await p.waitForSelector('#loading', { state: 'detached' });
    assert.equal(await plan(), whole, 'neu geladen');
    await close();
    return 'Trenner, Tank, Triebwerk, Kegel, Strebe, Leitung';
  },
  /** speichern, neu laden, teilen, als Baugruppe ablegen, auseinanderziehen */
  async ablage() {
    const { p, plan, close } = await open();
    await p.evaluate((t) => { game.save.coins = 50000; game.everything(); game.build(t); }, TRIAD); await p.waitForTimeout(400);
    const whole = await plan();
    // ein Handgriff am Teil speichert den Bauplan
    await p.evaluate('game.panel.builder.pick({ section: 1, fin: 0, sub: 1 })'); await p.click('.pick [data-page="paint"]'); await p.click('[data-option="color-3"]:visible'); await p.waitForTimeout(200);
    await p.reload(); await p.waitForFunction('window.game'); await p.waitForSelector('#loading', { state: 'detached' });
    assert.equal(await plan(), whole); assert.equal(await p.evaluate('game.save.design[1].fins[0].stack[1].color'), 3);
    const kit = await p.evaluate(() => { game.panel.builder.pick({ section: 1, fin: 0, sub: 1 }); const [one] = game.panel.builder.piece(); return one.id; }); assert.equal(kit, 'body-2');
    await p.evaluate('game.workshop.explode(true)'); await p.waitForTimeout(700);
    assert.equal(await p.evaluate('new Set(game.workshop.parts().map((x) => JSON.stringify(x.spot))).size'), 9, 'jedes Teil hat genau ein Schild');
    await close();
    return 'neu geladen, Farbe geblieben';
  }
};
const wanted = Object.entries(PARTS).filter(([name]) => !only || only.includes(name));
const done = await Promise.allSettled(wanted.map(([, run]) => run()));
done.forEach((d, i) => console.log(d.status === 'fulfilled' ? '✔' : '✘', wanted[i][0], d.status === 'fulfilled' ? d.value : String(d.reason.stack).slice(0, 900)));
if (errors.length) console.log('✘ Fehler im Spiel:', [...new Set(errors)].join('\n').slice(0, 1500));
process.exit(done.some((d) => d.status === 'rejected') || errors.length ? 1 : 0);
