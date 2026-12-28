/** Zentrale durchspielen, ohne Server: node --import ./tools/ohne-server.mjs tools/check-zentrale.mjs [Teil …] */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
await mkdir('.shots/zentrale', { recursive: true });
const errors = [];
const open = async (options = { viewport: { width: 1280, height: 800 } }, save) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const c = await b.newContext(options);
  if (save) await c.addInitScript(`if (!localStorage.getItem('missile-forge')) localStorage.setItem('missile-forge', ${JSON.stringify(JSON.stringify(save))})`);
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(process.env.MF ?? 'http://localhost:5183/');
  await ready(p);
  return { p, close: () => b.close() };
};
const ready = async (p) => {
  await p.waitForFunction('window.game', null, { timeout: 25000 });
  await p.waitForSelector('#loading', { state: 'detached', timeout: 25000 });
};
const stored = (p) => p.evaluate(() => JSON.parse(Object.entries(localStorage).find(([k]) => /forge/.test(k))?.[1] ?? 'null'));
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const press = (p, touch) => (sel) => (touch ? p.tap(sel) : p.click(sel));
/** Kontakt auf dem Schirm antippen, dort wo ihn der Strahl zuletzt gesehen hat */
const pick = async (p, id, touch) => {
  const at = await p.evaluate((n) => { const r = document.querySelector('.central .screen canvas').getBoundingClientRect(); const s = game.central.spot(n); return s && { x: r.left + s.x, y: r.top + s.y }; }, id);
  if (!at) return false;
  for (let i = 0; i < 4; i++) {
    await (touch ? p.touchscreen.tap(at.x, at.y) : p.mouse.click(at.x, at.y));
    if (await p.textContent('.contact strong') === `Kontakt ${id}`) return true;
  }
  return false;
};
/** Was man sieht, nach Dringlichkeit */
const look = (p) => p.evaluate(() => {
  const s = game.central.shift;
  return { over: s.over, word: s.word, t: s.time, missiles: s.missiles, reload: s.reload, list: s.contacts.filter((c) => !c.fate).map((c) => ({
    id: c.id, side: c.side, far: Math.hypot(c.x, c.z), shown: c.shown, asked: c.asked, hp: c.hp, heading: Math.cos(c.heading) * -c.x + -Math.sin(c.heading) * -c.z > 0.93 * Math.hypot(c.x, c.z) && !c.halt,
    text: s.lines.filter((l) => l.id === c.id && l.from === 'ship').map((l) => l.text).join(' ') })).sort((a, b) => a.far - b.far) };
});
const tick = (p, seconds) => p.evaluate(`{ const s = game.central.shift, t = s.time; game.tick(() => s.over || s.time > t + ${seconds}, 40); }`);

/** Eine ganze Schicht mit echten Klicks: nur beschiessen, wer auf Funk und Warnung nicht hört */
async function whole(level, touch, rocket = level > 2 ? '4333' : '2222') {
  const { p, close } = await open(touch ? phone : undefined);
  const go = press(p, touch);
  await p.evaluate(`game.save.sunk = { dinghy: 2 }; game.save.target = 'speedboat'; game.save.coins = 500; game.build(${JSON.stringify(rocket)}); game.save.grades = Array(${level}).fill(5)`);
  await go('.post');
  assert.equal(await p.textContent('.title'), 'Einsatzplan');
  for (let i = 0; i < level; i++) await go('[aria-label="Nächste Schicht"]');
  assert.match(await p.textContent('.watch small'), new RegExp(` ${level + 1} · `));
  const word = await p.textContent('.word b');
  // bauen gehen und zurück: gleiche Schicht
  await go('.desk .quiet');
  await p.waitForTimeout(420);
  assert.match(await p.textContent('.need'), /m von .* m/);
  assert.equal(await p.textContent('.launch .go'), 'Zum Einsatzplan');
  if (touch) await p.screenshot({ path: '.shots/zentrale/bauen.png' });
  await go('.launch .go');
  assert.equal(await p.textContent('.word b'), word, 'Losung bleibt nach dem Bauen');
  await go('.central [data-primary]');
  await p.evaluate('game.pilot.on = true; game.renderer.setAnimationLoop(null)');
  let shots = 0;
  let clicks = 0;
  for (let i = 0; i < 260; i++) {
    const s = await look(p);
    if (s.over) break;
    let done = false;
    for (const c of s.list) {
      const asked = (q) => c.asked[q] !== undefined;
      const since = s.t - Math.max(0, ...Object.values(c.asked));
      const known = c.shown === 'friend' || c.text.includes(`Losung ${s.word}`);
      if (known || (!c.heading && !asked('warn'))) continue;
      const act = !c.shown ? 'ping' : !asked('call') ? 'call' : /Losung/.test(c.text) || asked('inform') || c.far < 3200 ? (!asked('warn') ? 'warn' : c.heading && since > 1.7 ? 'fire' : null) : 'inform';
      if (!act) continue;
      if (!(await pick(p, c.id, touch))) continue;
      const sel = act === 'fire' ? '.fire' : `[data-ask=${act}]`;
      if (await p.isDisabled(sel)) continue;
      await go(sel);
      clicks++;
      if (act === 'fire') {
        shots++;
        assert.equal(c.side, 'enemy', `Kontakt ${c.id} ist kein Gegner`);
        assert.equal(await p.textContent('.hud strong'), `Kontakt ${c.id}`);
        await p.evaluate("game.run(() => game.battle.phase !== 'fly', 70)");
        await p.evaluate('game.run(() => false, 0.3)');
        await p.waitForSelector('.sheet .go', { timeout: 4000 });
        if (shots === 1) await p.screenshot({ path: `.shots/zentrale/treffer-${touch ? 'handy' : 'pc'}.png` });
        await go('.sheet .go');
        await p.evaluate('game.renderer.setAnimationLoop(null)');
        assert.equal(await p.isVisible('.central .fire'), true, 'zurück am Radar');
      }
      done = true;
      break;
    }
    await tick(p, done ? 0.35 : 0.8);
  }
  await p.waitForSelector('.log');
  const grade = Number(await p.textContent('.grade'));
  const gain = Number((await p.textContent('.sum')).replace(/\D/g, ''));
  await p.waitForTimeout(1300);
  await p.screenshot({ path: `.shots/zentrale/log-${touch ? 'handy' : 'pc'}.png` });
  const save = await stored(p);
  assert.equal(save.coins, 500 + gain, 'Coins genau einmal gebucht');
  assert.deepEqual(save.sunk, { dinghy: 2 }, 'Schiffe der Einsätze unverändert');
  assert.equal(save.target, 'speedboat');
  assert.ok(!(await p.textContent('.log ol')).match(/Zivile|Eigene/), 'keine Unschuldigen');
  assert.equal(save.grades.length, level + (grade >= 4 ? 1 : 0));
  if (grade >= 4) {
    await go('.log .go');
    assert.match(await p.textContent('.watch small'), new RegExp(` ${Math.min(level + 2, 6)} · `));
  }
  await close();
  return `Schicht ${level + 1} ${touch ? 'getippt' : 'geklickt'}: ${clicks} Knöpfe, ${shots} Schüsse, Note ${grade}, +${gain}`;
}

/** Zivile beschossen: Note 1, keine Coins, nichts frei; dazwischen neu laden kostet nichts */
async function awful() {
  const { p, close } = await open(phone);
  const go = press(p, true);
  await p.evaluate("game.save.coins = 700; game.build('4333'); game.panel.refresh()");
  await go('.post');
  await go('.central [data-primary]');
  await tick(p, 6);
  await p.evaluate("document.querySelector('.central .tools button').click()");
  assert.equal((await stored(p)).coins, 700);
  // mitten in der Schicht neu laden
  await p.reload();
  await ready(p);
  assert.equal(await p.isVisible('.launch .go'), true, 'nach dem Neuladen in der Werkstatt');
  assert.equal(await p.evaluate('game.save.coins'), 700);
  assert.deepEqual(await p.evaluate('game.save.grades'), []);
  await p.evaluate("game.build('4333')");
  await go('.post');
  await go('.central [data-primary]');
  await p.evaluate("game.pilot.on = true; game.battle.peace = true; game.tick(() => game.central.shift.contacts.some((c) => c.side !== 'enemy'), 60)");
  const id = await p.evaluate("(() => { const c = game.central.shift.contacts.find((e) => e.side !== 'enemy'); Object.assign(c, { ship: 'trawler', x: 300, z: -2300, hp: 50, speed: 2 }); return c.id; })()");
  await tick(p, 7);
  assert.ok(await pick(p, id, true), 'Kontakt antippen');
  await go('.fire');
  await p.evaluate("game.run(() => game.battle.phase !== 'fly', 60); game.run(() => false, 0.3)");
  assert.equal(await p.textContent('.banner'), 'Versenkt');
  await p.waitForSelector('.sheet .go');
  await go('.sheet .go');
  await p.evaluate('game.tick(() => game.central.shift.over, 300)');
  await p.waitForSelector('.log');
  assert.equal(await p.textContent('.grade'), '1');
  assert.equal(await p.textContent('.log h2'), 'Schrecklich');
  assert.equal(await p.locator('.log [data-tone=awful]').count() > 0, true);
  await p.waitForTimeout(1300);
  await p.screenshot({ path: '.shots/zentrale/schrecklich.png' });
  const save = await stored(p);
  assert.equal(save.coins, 700, 'keine Coins, aber auch nichts verloren');
  assert.deepEqual(save.grades ?? [], []);
  assert.equal(await p.textContent('.log .go'), 'Nochmal');
  await close();
  return 'Unschuldige versenkt: Note 1, keine Coins; Neuladen kostet nichts';
}

/** Abbruch im Flug, nachladen, Schicht verlassen; danach ein Einsatz mit dem Jet */
async function abort() {
  const { p, close } = await open();
  await p.evaluate("game.build('3333')");
  await p.click('.post');
  await p.click('.central [data-primary]');
  await p.evaluate("game.tick(() => game.central.shift.contacts.length > 0, 60); Object.assign(game.central.shift.contacts[0], { x: 0, z: -2300, speed: 3 })");
  await tick(p, 6.5);
  const [id, hp, stock] = await p.evaluate('(() => { const s = game.central.shift, c = s.contacts[0]; return [c.id, c.hp, s.missiles]; })()');
  assert.ok(await pick(p, id));
  await p.click('.fire');
  await p.evaluate("game.run(() => game.battle.state()?.flight.phase === 'burn', 9); game.run(() => false, 1)");
  // Leertaste darf nichts Verstecktes drücken
  await p.keyboard.press('Space');
  assert.equal(await p.isVisible('.central'), false);
  await p.screenshot({ path: '.shots/zentrale/flug.png' });
  await p.click('.hud .tools button:last-child');
  assert.equal(await p.textContent('.banner'), 'Abgebrochen');
  await p.evaluate('game.run(() => false, 0.4)');
  await p.waitForSelector('.sheet .go');
  await p.keyboard.press('Space');
  await p.waitForSelector('.central .fire');
  assert.deepEqual(await p.evaluate(`(() => { const s = game.central.shift, c = s.contacts.find((e) => e.id === ${id}); return [c.hp, s.missiles, c.fate ?? null]; })()`), [hp, stock - 1, null]);
  assert.equal(await p.textContent('.fire'), 'Lädt nach');
  assert.equal(await p.evaluate('game.renderer.toneMappingExposure'), 1);
  // verlassen: zuerst doch nicht, dann wirklich
  await p.click('[aria-label="Schicht abbrechen"]');
  const t = await p.evaluate('game.central.shift.time');
  await p.evaluate('for (let i = 0; i < 60; i++) game.central.update(1 / 30)');
  assert.equal(await p.evaluate('game.central.shift.time'), t, 'Uhr steht bei der Frage');
  await p.screenshot({ path: '.shots/zentrale/verlassen.png' });
  await p.click('.report .go');
  await tick(p, 1);
  assert.ok(await p.evaluate('game.central.shift.time') > t);
  await p.click('[aria-label="Schicht abbrechen"]');
  await p.click('.report .quiet');
  await p.waitForTimeout(420);
  // Zentrale ist offen gewesen und versteckt; jetzt ein Einsatz mit dem Jet und der Leertaste
  await p.click('.post');
  await p.click('.central .top button');
  await p.waitForTimeout(420);
  await p.click('.launch .go');
  await p.evaluate('game.pilot.on = true; game.run(() => false, 0.3)');
  await p.keyboard.press('Space');
  assert.equal(await p.isVisible('.central'), false, 'Leertaste startet keine versteckte Schicht');
  assert.equal(await p.textContent('.hud strong'), 'Schlauchboot');
  await p.evaluate("game.run(() => game.battle.phase !== 'fly', 60)");
  await p.waitForSelector('.sheet.card', { timeout: 8000 });
  assert.match(await p.textContent('.sheet h2'), /versenkt/i);
  assert.equal((await stored(p)).sunk.dinghy, 1);
  await close();
  return 'Abbruch, Nachladen, Verlassen; Einsatz mit dem Jet geht wie vorher';
}

/** Zielmarke und Kreis aus der Anzeige lesen, wie ein Mensch */
const aim = (p) => p.evaluate(() => {
  const at = (s) => { const n = document.querySelector(s); const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(n?.style.transform ?? ''); return n && !n.hidden && m ? [+m[1], +m[2]] : null; };
  return { mark: at('.mark') ?? at('.arrow'), aim: at('.aim'), flying: game.battle.phase === 'fly', carried: game.battle.carry > 0 };
});
/** Von der Rampe ohne Autopilot treffen: mit dem Finger oder mit WASD, echte Uhr */
async function hand(touch, distance, side) {
  const { p, close } = await open(touch ? phone : undefined);
  const go = press(p, touch);
  await p.evaluate("game.build('2222')");
  await go('.post');
  await go('.central [data-primary]');
  await p.evaluate(`{ const s = game.central.shift; game.tick(() => s.contacts.length > 0, 60); const c = s.contacts[0]; Object.assign(c, { ship: 'trawler', hp: 170, x: ${side} * ${distance} * 0.42, z: -${distance} * 0.907, heading: 0.4 }); const t = s.time; game.tick(() => s.time > t + 6.3, 9); Object.assign(c, { x: ${side} * ${distance} * 0.42, z: -${distance} * 0.907 }); game.central.select(c.id); }`);
  await go('.fire');
  await p.evaluate('{ let last = performance.now(); game.renderer.setAnimationLoop((n) => { const d = performance.now(); game.draw(n, Math.min(0.1, (d - last) / 1000)); last = d; }); }');
  const cdp = touch && await p.context().newCDPSession(p);
  const finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  if (touch) await finger('touchStart', 195, 600);
  const held = new Set();
  const want = async (key, on) => { if (on !== held.has(key)) { on ? held.add(key) : held.delete(key); await p.keyboard[on ? 'down' : 'up'](key); } };
  let last = null;
  for (;;) {
    const s = await aim(p);
    if (!s.flying) break;
    if (!s.carried && s.mark && s.aim) {
      const e = [s.mark[0] - s.aim[0], s.mark[1] - s.aim[1]];
      if (touch) {
        const c = (v) => Math.max(-70, Math.min(70, v * 0.9));
        await finger('touchMove', 195 + c(e[0]), 600 + c(e[1]));
      } else {
        const d = last ? [e[0] + (e[0] - last[0]) * 5, e[1] + (e[1] - last[1]) * 5] : e;
        last = e;
        await want('KeyD', d[0] > 9); await want('KeyA', d[0] < -9); await want('KeyS', d[1] > 9); await want('KeyW', d[1] < -9);
      }
    }
    await p.waitForTimeout(25);
  }
  if (touch) await finger('touchEnd');
  for (const k of [...held]) await want(k, false);
  const banner = await p.textContent('.banner');
  await close();
  assert.match(banner, /Treffer|Versenkt/, `${distance} m`);
  return `von Hand (${touch ? 'Finger' : 'WASD'}) von der Rampe auf ${distance} m: ${banner}`;
}

/** Ohne fertige Rakete zeigt die Zentrale den Plan und sagt, was fehlt; Abbruch geht auch aus der Pause */
async function edges() {
  const { p, close } = await open();
  await p.evaluate("game.build('nose-1 body-1')");
  await p.click('.post');
  assert.equal(await p.textContent('.central [data-primary]'), 'Antrieb fehlt');
  assert.ok(await p.isDisabled('.central [data-primary]'));
  await p.evaluate('game.save.design = []; game.toWorkshop()');
  await p.waitForTimeout(420);
  await p.click('.post');
  assert.match(await p.textContent('.central [data-primary]'), /fehlt/);
  await p.screenshot({ path: '.shots/zentrale/leer.png' });
  await p.evaluate("game.build('2222')");
  await p.click('.central .top button');
  await p.waitForTimeout(420);
  await p.click('.post');
  await p.click('.central [data-primary]');
  await p.evaluate("{ const s = game.central.shift; game.tick(() => s.contacts.length > 0, 60); const c = s.contacts[0]; Object.assign(c, { x: 0, z: -2000 }); game.shootAt(c); }");
  await p.waitForFunction("game.battle.state()?.flight.phase === 'burn'", null, { timeout: 9000 }).catch(() => {});
  await p.evaluate("game.run(() => game.battle.state()?.flight.phase === 'burn', 9)");
  await p.evaluate("Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); game.draw(performance.now(), 0);");
  assert.equal(await p.textContent('.sheet .go'), 'Weiter');
  await p.click('.hud .tools button:last-child');
  assert.equal(await p.textContent('.banner'), 'Abgebrochen');
  assert.equal(await p.evaluate('game.sound.held'), true);
  await p.evaluate('game.draw(performance.now(), 0.016)');
  assert.equal(await p.evaluate('game.sound.held'), false, 'Bild und Ton laufen nach dem Abbruch weiter');
  await p.waitForSelector('.sheet .go', { timeout: 3000 });
  await p.click('.sheet .go');
  assert.ok(await p.isVisible('.central .fire'));
  await close();
  return 'unfertige Rakete, leere Werkbank, Abbruch aus der Pause';
}

/** Alle Schichten in allen Grössen: nichts abgeschnitten, nichts übereinander, alles gross genug zum Tippen */
async function sizes(list) {
  const { p, close } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const bad = [];
  const measure = (where) => p.evaluate((name) => {
    const out = [];
    const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]'); };
    const box = (e) => e.getBoundingClientRect();
    const root = document.querySelector('.central:not([hidden])') ?? document.querySelector('.workshop');
    const cover = root.querySelector('.report:not(:empty)');
    const buttons = [...(cover ?? root).querySelectorAll('button')].filter(visible).filter((b) => root.matches('.central') || b.closest('.launch'));
    for (const b of buttons) {
      const r = box(b);
      const label = `${name}: «${b.textContent || b.ariaLabel}»`;
      if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5) out.push(`${label} ragt hinaus`);
      if (r.height < 43.5 || r.width < 43.5) out.push(`${label} ist klein (${r.width.toFixed(0)}×${r.height.toFixed(0)})`);
      if (b.scrollWidth > b.clientWidth + 1) out.push(`${label} Text zu breit`);
      for (const o of buttons) if (o !== b) { const q = box(o); if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1) out.push(`${label} liegt über «${o.textContent || o.ariaLabel}»`); }
    }
    for (const e of (cover ?? root).querySelectorAll('.tactic p, .checks li > *, .contact dd, .contact strong, .typed li span, .order > *, .checks li > *, .console .ask span, .watchman *, .title, .watch strong, .watch small, .need *, .log li div, .log h2, .log header small')) {
      if (!visible(e)) continue;
      const r = box(e);
      if (r.right > innerWidth + 0.5 || r.left < -0.5) out.push(`${name}: «${e.textContent}» ragt hinaus`);
      if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') out.push(`${name}: «${e.textContent}» abgeschnitten`);
      if (!e.closest('.log ol') && (r.bottom > innerHeight + 0.5 || r.top < -0.5)) out.push(`${name}: «${e.textContent}» unten draussen`);
    }
    // Papier und Tafel: nichts läuft über den Rand, nichts liegt übereinander
    for (const li of (cover ?? root).querySelectorAll('.typed li')) if (visible(li)) {
      const sheet = box(li.closest('.paper'));
      if (box(li.lastElementChild).right > sheet.right - 3) out.push(`${name}: «${li.textContent}» läuft über das Papier hinaus`);
    }
    if (!cover && root.dataset.mode === 'radar') {
      const parts = ['.wall', '.typewriter', '.console', '.top'].map((s) => root.querySelector(s)).filter((e) => e && visible(e));
      if (getComputedStyle(root.querySelector('.screen')).visibility !== 'hidden') parts.push(root.querySelector('.screen'));
      for (const e of parts) {
        const r = box(e);
        if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5) out.push(`${name}: ${e.className} ragt hinaus`);
        if (e.matches('.wall, .screen') && (r.height < 180 || r.width < 250)) out.push(`${name}: ${e.className} ist zu klein (${r.width.toFixed(0)}×${r.height.toFixed(0)})`);
        for (const o of parts) if (o !== e) { const q = box(o); if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1) out.push(`${name}: ${e.className} liegt über ${o.className}`); }
      }
    }
    // Der gemalte Raum liegt hinter allem. Er lässt Klicks durch, darum hier kurz greifbar machen: Sonst merkt niemand, dass er etwas zudeckt
    if (!cover && root.matches('.central')) {
      const wall = root.querySelector('.room');
      const all = [wall, ...wall.querySelectorAll('*')];
      for (const e of all) e.style.pointerEvents = 'auto';
      for (const e of root.querySelectorAll('button, .contact strong, .contact span, .watch strong, .watch small, .title, .typed li, .order p, .wall, .log h2')) {
        const r = box(e);
        if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') continue;
        // ältere Zeilen sind oben aus dem Papier gerollt
        if (e.matches('li') && e !== [...e.parentNode.children].findLast((o) => o.offsetHeight)) continue;
        const hits = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        const at = hits.findIndex((o) => e.contains(o)), room = hits.findIndex((o) => wall.contains(o));
        if (room >= 0 && (at < 0 ? getComputedStyle(e).pointerEvents !== 'none' : room < at)) out.push(`${name}: «${(e.ariaLabel || e.textContent).trim().slice(0, 30)}» liegt hinter der Wand`);
        if (e.matches('button') && !e.disabled && !e.contains(hits[0])) out.push(`${name}: über «${(e.ariaLabel || e.textContent).trim()}» liegt ${hits[0]?.className || hits[0]?.tagName}`);
      }
      for (const e of all) e.style.pointerEvents = '';
    }
    const desk = root.querySelector('.desk'), top = root.querySelector('.top');
    if (!cover && desk?.firstElementChild && top) {
      const r = box(desk.firstElementChild), q = box(top);
      if (r.top < q.bottom - 1 && r.right > q.left && r.left < q.right) out.push(`${name}: Kopf liegt über dem Inhalt`);
    }
    return out;
  }, where).then((r) => bad.push(...r));
  for (const [w, h] of list) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(80);
    for (let level = 0; level < 6; level++) {
      await p.evaluate(`game.renderer.setAnimationLoop(null); game.save.owned = []; game.build('4333'); game.watch(${level}); game.central.update(0)`);
      await measure(`${w}×${h} Plan ${level + 1}`);
      if (level === 5) await p.screenshot({ path: `.shots/zentrale/${w}-plan.png` });
      await p.evaluate("document.querySelector('.central [data-primary]').click()");
      await p.evaluate(`{ const s = game.central.shift; game.tick(() => s.contacts.length > 3 || s.over, 100, 0.1); const c = s.contacts.find((e) => !e.fate) ; game.central.select(c.id); for (const q of ['ping', 'call', 'warn']) { document.querySelector('[data-ask=' + q + ']').click(); const t = s.time; game.tick(() => s.over || s.time > t + 2.8, 10, 0.1); } }`);
      await measure(`${w}×${h} Radar ${level + 1}`);
      if (level === 5) await p.screenshot({ path: `.shots/zentrale/${w}-radar.png` });
      if (await p.isVisible('.flip')) {
        await p.click('.flip');
        await measure(`${w}×${h} Tafel ${level + 1}`);
        await p.click('.flip');
      }
      await p.evaluate('game.tick(() => game.central.shift.over, 400, 0.1)');
      await measure(`${w}×${h} Log ${level + 1}`);
      if (level === 5) { await p.waitForTimeout(1200); await p.screenshot({ path: `.shots/zentrale/${w}-log.png` }); }
      await p.evaluate("game.toWorkshop(); game.toCentral(); [...document.querySelectorAll('.desk .quiet')][0].click()");
      await p.evaluate('game.draw(performance.now(), 0)');
      await measure(`${w}×${h} Werkstatt ${level + 1}`);
      if (level === 5) await p.screenshot({ path: `.shots/zentrale/${w}-bauen.png` });
      await p.evaluate("document.querySelector('.launch .quiet').click()");
      await measure(`${w}×${h} Schiffe`);
    }
  }
  await close();
  assert.deepEqual([...new Set(bad)], []);
  return `Grössen ${list.map((s) => s.join('×')).join(', ')} sauber`;
}

/** Tafel und Protokoll: vollständig, verraten nichts, Zeile antippen wählt aus, Erledigtes bleibt durchgestrichen lesbar */
async function board() {
  const { p, close } = await open(phone);
  await p.evaluate("game.build('2222')");
  await p.tap('.post');
  await p.tap('.central [data-primary]');
  // zwei gleiche Kutter, einer davon ist ein Gegner mit gefälschter Kennung
  await p.evaluate(`{ const s = game.central.shift; game.tick(() => s.contacts.length > 1, 90);
    const [a, b] = s.contacts;
    for (const c of [a, b]) { Object.assign(c, { ship: 'trawler', code: 'civil', answer: 'Kutter Möwe, Ziel Hafen.', x: 900, z: -3600, heading: 0.3, speed: 0, asked: {}, shown: null, turned: false, goals: [{ x: 5000, z: -5000 }] }); }
    Object.assign(a, { side: 'enemy', act: 'mask', name: 'Fischkutter', tell: 'Kennung gefälscht' }); Object.assign(b, { side: 'civil', act: 'lane', name: 'Möwe', tell: '' }); }`);
  await tick(p, 8);
  const ids = await p.evaluate('game.central.shift.contacts.slice(0, 2).map((c) => c.id)');
  for (const id of ids) for (const q of ['ping', 'call']) {
    await p.evaluate(`game.central.select(${id})`);
    await p.tap(`[data-ask=${q}]`);
    assert.equal(await p.getAttribute(`[data-ask=${q}]`, 'data-wait'), '', 'Lampe brennt beim Warten');
    await tick(p, 2.6);
    assert.equal(await p.getAttribute(`[data-ask=${q}]`, 'data-wait'), null);
  }
  await tick(p, 7);
  const rows = await p.evaluate(`[${ids}].map((id) => game.central.noted(id).slice(1))`);
  assert.deepEqual(rows[0], rows[1], 'Tafel verrät den Gegner nicht');
  assert.ok(rows[0].includes('Zivil') && rows[0].includes('Kutter Möwe, Hafen'), rows[0].join(' | '));
  // Papier: jede Zeile des Funks steht genau einmal da; am Handy nur die zum gewählten Kontakt
  const typed = await p.evaluate("[...document.querySelectorAll('.typed .said')].map((e) => e.textContent)");
  const lines = await p.evaluate('game.central.shift.lines.map((l) => l.text)');
  for (const text of new Set(lines)) assert.equal(typed.filter((t) => t === text).length, lines.filter((t) => t === text).length, `«${text}» auf dem Papier`);
  assert.deepEqual(await p.evaluate("[...new Set([...document.querySelectorAll('.typed li')].filter((e) => e.offsetHeight).map((e) => e.dataset.id))]"), [String(ids[1])]);
  // Tafel zeigen und den andern Kontakt in seiner Zeile antippen
  await p.tap('.flip');
  assert.equal(await p.isVisible('.central .wall'), true);
  assert.equal(await p.isVisible('.central .screen'), false);
  const at = await p.evaluate("(() => { const r = document.querySelector('.wall').getBoundingClientRect(), l = document.querySelector('.lit').getBoundingClientRect(); return { x: r.left + r.width / 2, y: l.top + l.height / 2, line: l.height }; })()");
  await p.touchscreen.tap(at.x, at.y - at.line);
  assert.equal(await p.textContent('.contact strong'), `Kontakt ${ids[0]}`, 'Zeile antippen wählt den Kontakt');
  await p.screenshot({ path: '.shots/zentrale/tafel.png' });
  // erledigt: Zeile bleibt lesbar, das Ergebnis kommt dazu, sie lässt sich aber nicht mehr wählen
  const before = await p.evaluate(`game.central.noted(${ids[0]})`);
  await p.evaluate(`game.central.shift.contacts[0].fate = 'sunk'`);
  await tick(p, 4);
  assert.deepEqual(await p.evaluate(`game.central.noted(${ids[0]})`), [...before.slice(0, -1), 'versenkt']);
  assert.equal(await p.textContent('.contact strong'), 'Kontakt antippen');
  await p.touchscreen.tap(at.x, at.y - at.line);
  assert.equal(await p.textContent('.contact strong'), 'Kontakt antippen');
  await p.tap('.flip');
  assert.equal(await p.isVisible('.central .screen'), true);
  // nach einem Schuss ist alles fertig getippt und geschrieben
  await p.evaluate(`{ const c = game.central.shift.contacts[1]; Object.assign(c, { ship: 'trawler', x: 200, z: -2200, hp: 900, speed: 2 }); }`);
  await tick(p, 5);
  await p.evaluate(`game.central.select(${ids[1]})`);
  await p.tap('[data-ask=warn]');
  await p.evaluate('game.pilot.on = true');
  await p.tap('.fire');
  await p.evaluate("game.run(() => game.battle.phase !== 'fly', 60); game.run(() => false, 0.3)");
  await p.waitForSelector('.sheet .go');
  await p.tap('.sheet .go');
  assert.deepEqual(await p.evaluate("[...document.querySelectorAll('.typed .said')].map((e) => e.textContent).filter((t) => /schiessen|etroffen/.test(t)).map((t) => t.replace('Nicht getroffen', 'Getroffen, schwimmt noch'))"), ['Abdrehen oder wir schiessen!', 'Getroffen, schwimmt noch']);
  assert.match((await p.evaluate(`game.central.noted(${ids[1]})`)).at(-1), /^(getroffen|verfehlt)$/);
  // neue Schicht: leeres Blatt, leere Tafel
  await p.evaluate("game.toWorkshop(); game.toCentral()");
  await p.tap('.central [data-primary]');
  assert.equal(await p.locator('.typed li').count(), 0);
  assert.deepEqual(await p.evaluate('game.central.noted(1)'), []);
  await close();
  return 'Tafel verrät nichts, Zeile antippen wählt, Protokoll vollständig, Erledigtes durchgestrichen';
}

/** Mit echter Uhr: flüssig, und ein langer Druck auf einen Knopf im Kopf geht nicht verloren */
async function live(options) {
  const { p, close } = await open(options);
  await p.evaluate("game.build('2222')");
  await p.click('.post');
  await p.click('.central [data-primary]');
  const mean = await p.evaluate(`new Promise((done) => { const t = []; const f = (n) => { t.push(n); t.length > 150 ? done((t.at(-1) - t[30]) / (t.length - 31)) : requestAnimationFrame(f); }; requestAnimationFrame(f); })`);
  assert.ok(mean < 18.5, `Bildzeit ${mean}`);
  for (let i = 0; i < 3; i++) {
    const before = await p.evaluate('game.save.sound');
    const at = await p.locator('.central .tools button:first-child').boundingBox();
    await p.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
    await p.mouse.down();
    await p.waitForTimeout(1150);
    await p.mouse.up();
    assert.equal(await p.evaluate('game.save.sound'), !before, 'Tondruck zählt');
  }
  await p.waitForFunction('game.sound.state().ready === 33', null, { timeout: 9000 });
  assert.ok(await p.evaluate('game.central.shift.time') > 3);
  await p.keyboard.press('KeyM');
  await close();
  return `läuft mit echter Uhr, ${mean.toFixed(1)} ms je Bild`;
}

/** An Bord: Sitz und Rumpf melden sich ab und zu, im Flug nie; Lampe und Zeiger bewegen sich, Ton läuft wirklich */
async function aboard() {
  const { p, close } = await open();
  await p.evaluate("game.build('4333'); game.save.grades = [5, 5, 5]; window.heard = []; { const real = game.sound.aboard; game.sound.aboard = (c) => { heard.push({ ...c, t: game.central.shift.time }); real(c); }; }");
  await p.click('.post');
  await p.waitForFunction('game.sound.state().ready === 33', null, { timeout: 9000 });
  await p.waitForFunction('game.sound.state().loops.room > 0.03 && game.sound.state().loops.music < 0.09', null, { timeout: 6000 });
  const swing = () => p.evaluate("['.bulb', '.clino i'].map((s) => document.querySelector(s).style.transform)");
  const before = await swing();
  await p.click('.central [data-primary]');
  await p.waitForFunction("heard.some((c) => c.clip === 'seat')", null, { timeout: 4000 });
  const after = await swing();
  assert.ok(before.every((t, i) => t && t !== after[i]), 'Lampe und Neigungsmesser schwanken');
  await p.evaluate('game.renderer.setAnimationLoop(null); game.battle.peace = true; heard.length = 0');
  const from = await p.evaluate('game.central.shift.time');
  await p.evaluate(`game.tick(() => game.central.shift.over || game.central.shift.time > ${from} + 90, 100, 1 / 30)`);
  const list = await p.evaluate('heard');
  const seat = list.filter((c) => c.clip === 'seat' || c.clip === 'swivel').length;
  assert.ok(seat >= 1 && seat <= 8, `Sitz ${seat}-mal in 90 s`);
  assert.ok(list.length <= 22, `${list.length} Geräusche in 90 s sind zu viel`);
  // Schuss: im Flug ist der Raum still, danach sitzt man wieder am Pult
  await p.evaluate(`{ const c = game.central.shift.contacts.find((e) => !e.fate); Object.assign(c, { ship: 'trawler', x: 200, z: -2200, hp: 50, speed: 2 }); }`);
  await tick(p, 5);
  await p.evaluate("game.central.select(game.central.shift.contacts.find((e) => e.x === 200 || (Math.hypot(e.x, e.z) < 2400 && !e.fate)).id); heard.length = 0; game.pilot.on = true");
  await p.click('.fire');
  await p.evaluate("game.run(() => game.battle.phase !== 'fly', 60); game.run(() => false, 0.3)");
  assert.equal(await p.evaluate('heard.length'), 0, 'im Flug kein Sitz');
  await p.waitForSelector('.sheet .go');
  await p.click('.sheet .go');
  await p.evaluate('game.renderer.setAnimationLoop(null)');
  await tick(p, 1.2);
  assert.equal(await p.evaluate("heard[0]?.clip"), 'seat', 'zurück am Pult knarrt der Sitz');
  await close();
  // wer Bewegung abgestellt hat, bekommt keine
  const still = await open({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await still.p.evaluate("game.build('4333'); game.watch(0); game.tick(() => false, 3)");
  assert.deepEqual(await still.p.evaluate("['.bulb', '.clino i'].map((s) => document.querySelector(s).style.transform)"), ['', '']);
  await still.close();
  return `Sitz ${seat}-mal, ${list.length} Geräusche in 90 s (${[...new Set(list.map((c) => c.clip))].join(', ')}), im Flug still`;
}

const all = {
  bord: aboard,
  klicken: () => whole(0, false), tippen: () => whole(1, true), spaet: () => whole(3, false), schrecklich: awful, abbruch: abort, echt: () => live(), echthandy: () => live({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 }), rand: edges, tafel: board,
  anfang: () => whole(0, false, '1111'), knapp: () => whole(5, false, 'nose-4 body-3[s2] engine-4 | fin-3@4.6 wing-5@2.5'),
  finger: () => hand(true, 1500, 1), fingerweit: () => hand(true, 2250, -1), wasd: () => hand(false, 1500, -1), wasdweit: () => hand(false, 2250, 1),
  ...Object.fromEntries([[390, 844], [375, 667], [667, 375], [844, 390], [768, 1024], [1280, 800]].map((s) => [s.join('x'), () => sizes([s])]))
};
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(all);
let failed = 0;
// höchstens drei Browser zugleich
const queue = [...names];
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let n = queue.shift(); n; n = queue.shift()) {
    const t = Date.now();
    await (all[n] ?? (() => sizes([n.split('x').map(Number)])))().then((r) => console.log(`ok   ${n}: ${r} (${((Date.now() - t) / 1000).toFixed(0)} s)`), (e) => { failed++; console.log(`FEHLER ${n}: ${e.message.slice(0, 1500)}\n${(e.stack ?? '').split('\n').filter((l) => l.includes('check-zentrale')).slice(0, 3).join('\n')}`); });
  }
}));
if (errors.length) console.log('Seitenfehler:', [...new Set(errors)].join('\n').slice(0, 3000));
process.exit(failed || errors.length ? 1 : 0);
