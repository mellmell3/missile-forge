/**
 * Echter Ablauf ohne Autopilot-Abkürzungen: tippen, ziehen, treffen, verdienen, kaufen, neu laden.
 *   node tools/check.mjs [adresse]
 * Gesteuert wird mit echten Touch- und Tasten-Ereignissen; nur das Ziel wird aus der Anzeige abgelesen.
 */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { frist, ruhe } from './warten.mjs';
const url = process.argv[2] ?? (process.env.MF ?? 'http://localhost:5183/');
const errors = [];
/** Je Teil ein eigener Browser: Chrome beendet sich unsichtbar nach 30 Sekunden selbst. save = Spielstand schon beim Laden */
const open = async (options, save) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const context = await b.newContext(options);
  context.on('close', () => void b.close());
  if (save) await context.addInitScript((s) => localStorage.getItem('missile-forge') ?? localStorage.setItem('missile-forge', s), JSON.stringify(save));
  const p = await context.newPage();
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(url);
  await p.waitForSelector('#loading', { state: 'detached', timeout: frist(30000) });
  p.how = options?.hasTouch ? 'tap' : 'click';
  await toBench(p);
  return p;
};
/** Der fertige Bau beginnt auf der Basis: über das Schild in den Hangar und dort an die Werkbank */
const toBench = async (p) => {
  if (!(await p.isVisible('.baseview'))) return;
  await p[p.how]('[data-place=hangar] strong');
  await p[p.how]('[data-door=bench]');
  await p.locator('.workshop:not([hidden]) :is(.go, .onward):visible').first().waitFor();
  await ruhe(p);
};
/** an der Werkbank baut man, vom Flugfeld aus wird geflogen; auf schmalen Schirmen steht beides auf einem Blatt */
const go = async (p) => {
  if (await p.isVisible('.workshop:not([hidden]) .onward')) await p[p.how]('.workshop:not([hidden]) .onward');
  await p[p.how]('.workshop:not([hidden]) .go');
};
const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('missile-forge') ?? 'null'));
/** Zielmarke und Kreis aus der Anzeige lesen */
const aim = (p) => p.evaluate(() => {
  const at = (s) => { const n = document.querySelector(s); const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(n?.style.transform ?? ''); return n && !n.hidden && m ? [+m[1], +m[2]] : null; };
  return { mark: at('.mark') ?? at('.arrow'), aim: at('.aim'), flying: document.querySelector('.hud')?.dataset.flying === '', carried: document.querySelector('.hud')?.hasAttribute('data-carried') };
});

/** Neues Spiel mit so viel Geld und Forschungspunkten */
const rich = async (p, coins, science = 0) => {
  await p.evaluate(([c, science]) => localStorage.setItem('missile-forge', JSON.stringify({ version: 1, era: 2, coins: c, science, tech: [], sunk: { dinghy: 1 }, target: 'speedboat' })), [coins, science]);
  await p.reload();
  await p.waitForSelector('#loading', { state: 'detached' });
  await toBench(p);
};
const flying = (p) => p.waitForFunction(() => { const h = document.querySelector('.hud'); return h?.dataset.flying === '' && !h.hasAttribute('data-carried'); });

async function touchRun() {
  const p = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  assert.equal(await p.textContent('.purse'), '$0');
  await go(p);
  for (let shot = 0; shot < 3; shot++) {
    await p.waitForFunction(() => document.querySelector('.hud')?.dataset.flying === '');
    // Finger schon auflegen, während die Rakete noch hängt: darf nichts auslösen
    await touch('touchStart', 195, 600);
    for (;;) {
      const s = await aim(p);
      if (!s.flying) break;
      if (!s.carried && s.mark && s.aim) {
        const c = (v) => Math.max(-70, Math.min(70, v * 0.9));
        await touch('touchMove', 195 + c(s.mark[0] - s.aim[0]), 600 + c(s.mark[1] - s.aim[1]));
      }
      await p.waitForTimeout(30);
    }
    await touch('touchEnd');
    if (shot === 0) await p.screenshot({ path: '.shots/main/check-touch.png' });
    await p.waitForSelector('.sheet.on', { timeout: frist(15000) });
    if (await p.$('.sheet.card')) break;
    await p.tap('.sheet .go');
  }
  const after = await saved(p);
  console.log('Finger:', await p.textContent('.sheet.card h2'), after.coins);
  assert.ok(after.coins > 0, 'keine Coins verdient');
  assert.equal(after.sunk.dinghy, 1);
  assert.equal(after.target, 'speedboat');
  await p.tap('.sheet .quiet');
  assert.equal(await p.textContent('.purse'), `$${after.coins}K`);
  await p.context().close();
}

/** Der Spielstand nach shopRun: zwei Forschungen, Wedge gekauft, 10 Coins */
const shopped = { version: 1, era: 2, coins: 10, science: 8, tech: ['p1', 'w2'], owned: ['nose-2'], sunk: { dinghy: 1 }, target: 'speedboat',
  design: [{ id: 'nose-2', fins: [] }, { id: 'body-1', fins: [] }, { id: 'body-1', fins: [] }, { id: 'body-1', fins: [{ id: 'fin-1', at: 0.55 }] }, { id: 'engine-1', fins: [] }] };
/** Der Prüfbau kann die Zeit raffen; im fertigen Bau dauert ein Flug so lang wie im Spiel */
const hurry = (p, times) => p.evaluate((n) => { if (!('game' in window)) return; const { update } = game.battle; game.battle.update = (dt) => { for (let i = 0; i < n; i++) update(dt); }; }, times);

/** Forschen, kaufen, neues Flugzeug */
async function shopRun() {
  const p = await open({ viewport: { width: 1280, height: 800 } });
  await rich(p, 260, 40);
  assert.match(await p.textContent('.plane'), /TBF Avenger/);
  // gesperrtes Teil führt zum Forschungsplan, gleich zum richtigen Projekt
  await p.click('[data-part=nose-3]');
  assert.equal(await p.textContent('.dossier h2'), 'Heavy Blast');
  assert.ok(await p.isDisabled('.dossier .go'));
  await p.screenshot({ path: '.shots/main/check-lab.png' });
  await p.keyboard.press('Escape');
  assert.ok(await p.isHidden('.research'));
  await p.click('[data-part=nose-2]');
  await p.click('.needs button:has-text("F9F Panther")');
  await p.click('.dossier .go');
  assert.equal(await p.textContent('.dossier .lab-stamp'), 'Approved');
  assert.deepEqual([(await saved(p)).science, (await saved(p)).tech.includes('p1')], [24, true]);
  await p.click('[data-tech=w2]'); await p.keyboard.press('Enter');
  assert.equal((await saved(p)).science, 24, 'Eingabe auf der gewählten Karte forscht nicht aus Versehen');
  await p.click('.dossier .go');
  assert.equal((await saved(p)).science, 8);
  await p.click('.gives button');
  assert.ok(await p.isHidden('.research'));
  assert.match(await p.textContent('.plane'), /F9F Panther/);
  await p.click('[data-part=nose-2]'); await p.click('[data-part=nose-2]');
  assert.equal((await saved(p)).coins, 260, 'Doppelklick kauft nicht');
  assert.equal(await p.textContent('.workshop:not([hidden]) .go'), 'Launch without Wedge');
  await p.waitForTimeout(450); await p.dblclick('[data-part=nose-2]');
  const end = await saved(p);
  assert.equal(end.coins, 10); assert.equal(end.design[0].id, 'nose-2');
  assert.equal(await p.textContent('.ship strong'), 'Torpedo Boat');
  await p.click('.workshop:not([hidden]) .onward');
  await p.click('[aria-label="Larger ship"]');
  assert.ok(await p.isDisabled('.workshop .go'), 'gesperrtes Schiff');
  await p.click('[aria-label="Smaller ship"]');
  console.log('Forschen, kaufen, neues Flugzeug, gesperrtes Schiff: ok');
  for (const k of ['coins', 'science', 'tech', 'sunk', 'target', 'design']) assert.deepEqual(end[k], shopped[k], `Stand für den Flug: ${k}`);
  await p.context().close();
}

/** Mit WASD ein Torpedo Boat treffen; X zahlt nur einmal */
async function keysRun() {
  const p = await open({ viewport: { width: 1280, height: 800 } }, shopped);
  await go(p);
  // hier geht es um die Steuerung: Der erste Treffer soll reichen, sonst wird die Zeit knapp
  // (den Eingriff gibt es nur im Prüfbau, der fertige Bau muss es ohne schaffen)
  if (await p.evaluate('"game" in window')) {
    await p.waitForFunction('game.battle.mission');
    await p.evaluate('game.battle.mission.hp = 40');
  }
  await hurry(p, 2);
  let hit = '';
  for (let shot = 0; shot < 3 && !(await p.$('.sheet.card')); shot++) {
    await flying(p);
    const held = new Set();
    const want = async (key, on) => { if (on !== held.has(key)) { on ? held.add(key) : held.delete(key); await p.keyboard[on ? 'down' : 'up'](key); } };
    let last = null;
    for (;;) {
      const s = await aim(p);
      if (!s.flying) break;
      if (s.mark && s.aim) {
        const e = [s.mark[0] - s.aim[0], s.mark[1] - s.aim[1]];
        const d = last ? [e[0] + (e[0] - last[0]) * 5, e[1] + (e[1] - last[1]) * 5] : e;
        last = e;
        await want('KeyD', d[0] > 9); await want('KeyA', d[0] < -9); await want('KeyS', d[1] > 9); await want('KeyW', d[1] < -9);
      }
      await p.waitForTimeout(25);
    }
    for (const k of [...held]) await want(k, false);
    const banner = await p.textContent('.banner');
    hit += `${banner} `;
    await p.waitForSelector('.sheet.on', { timeout: frist(15000) });
    if (await p.$('.sheet.card')) break;
    await p.keyboard.press('Space');
  }
  const coins = (await saved(p)).coins;
  console.log('WASD:', hit, coins);
  assert.match(hit, /Hit|sunk/, 'mit WASD nichts getroffen');
  assert.ok(coins > 10);
  await p.waitForTimeout(450);
  await p.click('[aria-label="End mission"]');
  assert.ok(await p.isVisible('.purse'), 'X schliesst die Karte');
  assert.equal((await saved(p)).coins, coins, 'X zahlt nicht nochmals');
  await p.context().close();
}

async function missRun() {
  const p = await open({ viewport: { width: 1280, height: 800 } });
  await go(p);
  await p.keyboard.press('Space'); // sofort abwerfen
  await flying(p);
  // kurz hochziehen: Reichweite aufbrauchen, danach fällt die Rakete ins Meer
  await p.keyboard.down('KeyW'); await p.waitForTimeout(1500); await p.keyboard.up('KeyW');
  await hurry(p, 3);
  let empty = false;
  for (;;) {
    const s = await p.evaluate(() => [document.querySelector('.hud').dataset.flying === '', !!document.querySelector('.fuel[data-empty]')]);
    empty ||= s[1];
    if (!s[0]) break;
    await p.waitForTimeout(100);
  }
  console.log('Daneben:', await p.textContent('.banner'), 'leer geflogen:', empty);
  assert.match(await p.textContent('.banner'), /^MissOut of fuel [\d,]+ yd short$/);
  assert.ok(empty);
  await p.screenshot({ path: '.shots/main/check-miss.png' });
  await p.context().close();
}

async function loseRun() {
  const p = await open({ viewport: { width: 1280, height: 800 } });
  await go(p);
  await p.waitForFunction(() => document.querySelector('.hud').dataset.flying === '');
  await p.keyboard.down('KeyS'); // steil ins Wasser
  await hurry(p, 2);
  for (let shot = 0; shot < 3; shot++) {
    await ruhe(p);
    if (!(await p.$('.sheet.on'))) await p.keyboard.press('Space');
    await flying(p);
    await p.waitForSelector(shot < 2 ? '.sheet .go' : '.sheet.card', { timeout: frist(20000) });
    if (shot < 2) await p.keyboard.press('Space');
  }
  assert.match(await p.textContent('.sheet h2'), /escaped/);
  assert.equal((await saved(p)).coins, 0);
  await p.click('.sheet .quiet'); await ruhe(p); assert.ok(await p.isEnabled('.workshop .go'));
  console.log('Alle Raketen daneben, danach weiter spielbar: ok');
  await p.context().close();
}

const stop = setTimeout(() => { console.log('Zeit um'); process.exit(1); }, 28000);
try {
  const done = await Promise.allSettled((process.env.TEIL ?? 'finger,forschen,tasten,daneben,verloren').split(',').map((n) => ({ finger: touchRun, forschen: shopRun, tasten: keysRun, daneben: missRun, verloren: loseRun })[n]()));
  for (const d of done) if (d.status === 'rejected') console.log('FEHLER', d.reason);
  console.log(errors.length ? `Seitenfehler:\n${errors.join('\n')}` : 'keine Seitenfehler');
  process.exitCode = errors.length || done.some((d) => d.status === 'rejected') ? 1 : 0;
} finally { clearTimeout(stop); }
process.exit();
