/**
 * Prüft die Basis von oben in einem eigenen, leeren Browser: TEIL=start,tueren,bild,sperre,speicher,rate,zaeh node tools/check-base.mjs
 */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { frist, ruhe, samen } from './warten.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); process.exitCode = 1; void b.close(); }, 27000);
const errors = [];
const open = async (width = 1440, height = 810, more = '') => {
  const p = await (await b.newContext({ viewport: { width, height } })).newPage();
  p.setDefaultTimeout(frist(6000));
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(`${process.env.MF ?? 'http://localhost:5183/'}?base${more}`);
  await p.waitForFunction('window.game');
  await p.waitForSelector('#loading', { state: 'detached' });
  return p;
};
const screen = (p) => p.evaluate(() => game.screen);
const tag = (id) => `[data-place=${id}] strong`;
/** über das Schild und die Karte in einen Raum */
const enter = async (p, place, door) => {
  await p.click(tag(place));
  if (door) await p.click(`[data-door=${door}]`);
};
const home = async (p) => {
  assert.equal(await screen(p), 'base');
  await p.waitForSelector('.baseview:not([hidden])');
};

/** der eigene Spielstand wurde nie angelegt */
const untouched = (text) => text === null;
const tests = {
  /** Taste 0 zeigt die Bildrate, die gerechneten Punkte und die Sparstufe; hier mit fester Stufe, sonst regelt ein beschäftigter Rechner selbst nach */
  async rate() {
    const p = await open(1440, 810, '&steady');
    await home(p);
    assert.ok(await p.isHidden('.framerate'));
    await p.keyboard.press('0');
    await p.waitForFunction(() => /^\d+ FPS$/.test(document.querySelector('.framerate b').textContent));
    assert.match(await p.textContent('.framerate'), /Low \d+1440 × 810Detail 3\/3$/);
    await p.evaluate(() => game.follow({ ratio: 0.6, lean: 1 }));
    await p.waitForFunction(() => document.querySelector('.framerate').textContent.endsWith('864 × 486Detail 2/3'));
    await p.keyboard.press('0');
    assert.ok(await p.isHidden('.framerate'));
  },
  /** ein zäher Rechner rechnet weniger Punkte, auch auf einem gewöhnlichen Bildschirm */
  async zaeh() {
    const p = await open();
    await home(p);
    // Bilder zu 50 ms: gleich hinunter auf 60 %
    const width = await p.evaluate(() => {
      const canvas = game.renderer.domElement;
      for (let i = 0; i < 400 && canvas.width !== 864; i++) game.adapt(0.05);
      return canvas.width;
    });
    assert.equal(width, 864);
  },
  /** das Spiel beginnt auf der Basis; alle Schilder liegen im Bild und verdecken einander nicht */
  async start() {
    const p = await open();
    await home(p);
    assert.ok(await p.isHidden('.benchwork'), 'Werkbank ist zu');
    assert.equal(await p.textContent('.funds'), '$0');
    assert.equal(await p.textContent('[data-place=hangar] em'), 'Start here');
    assert.deepEqual(await p.$$eval('.place strong', (all) => all.map((e) => e.textContent)), ['Hangar', 'Harbor', 'Headquarters', 'Laboratory', 'Test range', 'Launch complex']);
    // die längste Zeile, die oben stehen kann
    await p.evaluate(() => { game.save.era = 7; game.save.missions = ['All Hands', 'Early Warning']; game.toBase(); });
    assert.match(await p.textContent('.mission small'), /battleship: /);
    for (const [width, height] of [[1440, 810], [1920, 1080], [1280, 800], [1024, 700], [1100, 620], [820, 1000]]) {
      await p.setViewportSize({ width, height });
      await ruhe(p);
      const bad = await p.evaluate(() => {
        const boxes = [...document.querySelectorAll('.place strong')].map((e) => ({ name: e.textContent, r: e.getBoundingClientRect() }));
        const out = boxes.filter(({ r }) => r.left < 2 || r.top < 2 || r.right > innerWidth - 2 || r.bottom > innerHeight - 2).map((x) => `${x.name} ragt hinaus`);
        for (const [i, a] of boxes.entries()) for (const c of boxes.slice(i + 1)) if (a.r.left < c.r.right && c.r.left < a.r.right && a.r.top < c.r.bottom && c.r.top < a.r.bottom) out.push(`${a.name} über ${c.name}`);
        const sound = document.querySelector('.baseview .round').getBoundingClientRect();
        const line = document.querySelector('.mission').getBoundingClientRect();
        const purse = document.querySelector('.wallet').getBoundingClientRect();
        const over = (a, c) => a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom;
        for (const x of boxes) if (over(x.r, line)) out.push(`${x.name} über der Mission`);
        if (over(line, sound) || over(line, purse) || line.left < 2 || line.right > innerWidth - 2) out.push('Mission stösst an');
        for (const x of boxes) if (x.r.left < sound.right && sound.left < x.r.right && x.r.top < sound.bottom && sound.top < x.r.bottom) out.push(`${x.name} über dem Tonknopf`);
        return out;
      });
      assert.deepEqual(bad, [], `${width}x${height}`);
    }
    // Ton schaltet auch hier
    await p.click('.baseview .round');
    assert.equal(await p.evaluate(() => game.save.sound), false);
    assert.equal(await p.getAttribute('.baseview .round', 'aria-label'), 'Sound on');
    // Regler: klappt beim Zeigen auf, Ziehen stellt wieder laut, ganz links ist stumm
    await p.setViewportSize({ width: 1440, height: 810 });
    await p.hover('.baseview .round');
    const bar = await p.locator('.baseview .level input').boundingBox();
    await p.mouse.click(bar.x + bar.width / 2, bar.y + bar.height / 2);
    const loud = () => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('missile-forge')); return [s.sound, s.volume, game.sound.volume]; });
    assert.deepEqual(await loud(), [true, 0.5, 0.5]);
    await ruhe(p);
    await p.screenshot({ path: '.shots/z/ton-basis.png' });
    await p.mouse.click(bar.x + 3, bar.y + bar.height / 2);
    assert.deepEqual(await loud(), [false, 0.5, 0.5], 'stumm, letzte Lautstärke bleibt');
    await p.click('.baseview .round');
    assert.deepEqual(await loud(), [true, 0.5, 0.5]);
    // Tasten + und -
    await p.keyboard.press('+'); await p.keyboard.press('+'); await p.keyboard.press('-');
    assert.deepEqual(await loud(), [true, 0.6, 0.6]);
    assert.equal(await p.textContent('.loudness b'), '60');
    for (let i = 0; i < 7; i++) await p.keyboard.press('-');
    assert.equal((await loud())[0], false);
    await p.reload();
    await p.waitForSelector('#loading', { state: 'detached' });
    assert.equal(await p.textContent('.baseview .level b'), 'Off');
  },
  /** ?test: alles offen, eigener Spielstand unberührt; und auch eine verkehrte Rakete fliegt auf dem Testgelände */
  async testzugang() {
    const p = await open();
    await p.evaluate(() => { game.save.coins = 777; localStorage.setItem('missile-forge', JSON.stringify(game.save)); });
    await p.goto(`${process.env.MF ?? 'http://localhost:5183/'}?base&test`);
    await p.waitForSelector('#loading', { state: 'detached' });
    assert.equal(await p.textContent('.baseview .slot'), 'Test account');
    assert.equal(await p.locator('.place[data-shut]').count(), 0);
    await ruhe(p);
    await p.screenshot({ path: '.shots/z/testzugang.png' });
    await p.evaluate(() => {
      game.save.proto = JSON.parse('[{"id":"nose-1","fins":[]},{"id":"bus-2","fins":[]},{"id":"body-1","fins":[]},{"id":"body-1","fins":[{"id":"brake-1","at":0.75}]},{"id":"body-1","fins":[{"id":"fin-1","at":0.55}]},{"id":"joint-1","fins":[]},{"id":"mount-4","color":5,"fins":[]},{"id":"engine-4","limit":4,"fins":[]}]');
      game.toBench('protos');
    });
    await p.locator('.workshop:not([hidden]) .go').click();
    assert.equal(await screen(p), 'battle');
    const over = () => p.evaluate(() => game.battle.phase);
    await p.waitForFunction(() => game.battle.phase !== 'fly' && game.battle.phase !== 'idle', null, { timeout: frist(15000) });
    assert.ok(await over());
    await p.keyboard.press('-');
    assert.deepEqual(await p.evaluate(() => [Object.keys(localStorage).sort(), JSON.parse(localStorage.getItem('missile-forge')).coins]), [['missile-forge', 'test:missile-forge'], 777]);
  },
  /** frischer Anfang 1944: Mission anklicken, fliegen, abhaken; die letzte Mission öffnet die nächste Zeit */
  async aufstieg() {
    const p = await open();
    await p.goto(`${process.env.MF ?? 'http://localhost:5183/'}?base&career`);
    await p.waitForSelector('#loading', { state: 'detached' });
    assert.equal(await p.textContent('.mission b'), '1944 · World War II');
    assert.equal(await p.textContent('.mission small'), 'Sink one skiff');
    assert.equal(await p.evaluate(() => game.base.group.getObjectByName('cape').visible), false, 'noch kein Startplatz');
    // Ready Room zeigt alle vier, Regal und Forschung nur, was es 1944 gibt
    await enter(p, 'hq', 'orders');
    assert.deepEqual(await p.$$eval('.missions .task strong', (all) => all.map((e) => e.textContent)), ['Coast Patrol', 'Night Raiders', 'Radar Picket', 'Blockade']);
    assert.equal(await p.evaluate(() => [...document.querySelectorAll('.slips > *')].filter((e) => e.scrollHeight > e.clientHeight + 1 || e.getBoundingClientRect().bottom > innerHeight).length), 0, 'nichts abgeschnitten');
    await p.keyboard.press('Escape');
    await p.evaluate(() => game.toBench('protos'));
    assert.deepEqual(await p.$$eval('.workshop:not([hidden]) .part-card', (all) => all.map((e) => e.dataset.part)), ['nose-1', 'nose-14']);
    await p.evaluate(() => { game.toBase(); game.save.missions = ['Night Raiders', 'Radar Picket', 'Blockade']; game.toBase(); });
    assert.equal(await p.locator('.done-of i[data-on]').count(), 3);
    await p.click('.mission');
    assert.deepEqual(await p.evaluate(() => [game.screen, game.bench, game.save.target]), ['workshop', 'missiles', 'dinghy']);
    // am ersten Tag führt der Auftrag zuerst an die Werkbank
    await p.click('.workshop:not([hidden]) .onward');
    await p.evaluate(() => { game.pilot.on = true; game.battle.peace = true; });
    await p.locator('.workshop:not([hidden]) .go').click();
    await p.waitForFunction(() => game.battle.phase === 'fly', null, { timeout: frist(9000) });
    await samen(p, 7);
    await p.evaluate(() => game.run(() => game.battle.phase !== 'fly', 90));
    await p.waitForSelector('.hud [data-primary]');
    await ruhe(p);
    await p.screenshot({ path: '.shots/z/aufstieg.png' });
    const card = await p.textContent('.hud');
    assert.match(card, /Mission: Coast Patrol/);
    assert.match(card, /1948: Early Jet Age/);
    const s = await p.evaluate(() => JSON.parse(localStorage.getItem('career:missile-forge')));
    assert.deepEqual([s.era, s.missions, untouched(await p.evaluate(() => localStorage.getItem('missile-forge')))], [1, [], true]);
    await p.evaluate(() => game.toBase());
    assert.equal(await p.textContent('.mission small'), 'Sink one patrol boat');
    await p.evaluate(() => { game.save.missions = ['Open Water', 'Air Defense']; game.toBase(); });
    assert.equal(await p.textContent('.mission small'), 'Sink one patrol boat: come in low');
    // Ziel noch gesperrt: das grösste freie Schiff, und ein Satz sagt warum
    await p.evaluate(() => { game.save.era = 5; game.save.missions = []; game.toBase(); });
    await p.click('.mission');
    assert.equal(await p.evaluate(() => game.save.target), 'speedboat');
    assert.ok(await p.getByText('Sink a torpedo boat first').first().isVisible());
    await p.screenshot({ path: '.shots/z/gesperrt.png' });
  },
  /** jede Tür führt an ihren Ort, und von dort geht es zurück auf die Basis */
  async tueren() {
    const p = await open();
    await enter(p, 'hangar', 'bench');
    assert.deepEqual(await p.evaluate(() => [game.screen, game.bench, [...document.querySelectorAll('.where')].find((e) => e.offsetParent).textContent]), ['workshop', 'missiles', 'Workbench']);
    assert.ok(await p.isHidden('.baseview'));
    assert.equal(await p.locator('.workshop:not([hidden]) .benches, .workshop:not([hidden]) .lab').count(), 0, 'keine Reiter und kein Forschungsknopf mehr');
    assert.ok(await p.isHidden('.workshop:not([hidden]) .post'), 'kein CIC-Knopf an der Werkbank');
    await ruhe(p);
    await p.click('.workshop:not([hidden]) .home');
    await home(p);
    await enter(p, 'hangar', 'jet');
    assert.equal(await screen(p), 'hangar');
    await p.waitForSelector('.hangar:not([hidden])');
    await p.keyboard.press('Escape');
    await home(p);
    await enter(p, 'harbor', 'cic');
    assert.equal(await screen(p), 'central');
    assert.equal(await p.locator('.central [data-lab], .central [data-yard]').count(), 0, 'Forschung und Werft sind eigene Gebäude');
    await p.keyboard.press('Escape');
    await home(p);
    for (const [place, door, sheet] of [['harbor', 'yard', '.refit'], ['hq', 'orders', '.ready'], ['hq', 'chart', '.seachart'], ['lab', null, '.research']]) {
      await enter(p, place, door);
      await p.waitForSelector(`${sheet}:not([hidden])`);
      assert.equal(await screen(p), 'base', `${sheet} liegt über der Basis`);
      await p.keyboard.press('Escape');
      await p.waitForSelector(sheet, { state: 'hidden' });
      await home(p);
      if (await p.isVisible('.doors')) await p.keyboard.press('Escape');
    }
    await enter(p, 'range');
    assert.deepEqual(await p.evaluate(() => [game.screen, game.bench, [...document.querySelectorAll('.where')].find((e) => e.offsetParent).textContent]), ['workshop', 'protos', 'Prototype shop']);
    await ruhe(p);
    await p.click('.workshop:not([hidden]) .home');
    await home(p);
    // ein Ziel von der Seekarte: gleich an die Werkbank im Hangar
    await enter(p, 'hq', 'chart');
    await p.locator('.foe-row:not(:disabled)').first().click();
    await p.waitForSelector('.seachart', { state: 'hidden' });
    assert.deepEqual(await p.evaluate(() => [game.screen, game.bench]), ['workshop', 'missiles']);
  },
  /** Gebäude im Bild: Zeiger hebt hervor, Klick öffnet, Escape und ein Klick daneben schliessen */
  async bild() {
    const p = await open();
    const spot = (id) => p.evaluate((want) => {
      for (let y = 60; y < innerHeight; y += 6) for (let x = 0; x < innerWidth; x += 6) {
        if (game.base.pick(x, y, innerWidth, innerHeight) !== want) continue;
        const top = document.elementFromPoint(x, y);
        if (top?.id === 'view') return [x, y];
      }
      return null;
    }, id);
    const at = await spot('harbor');
    assert.ok(at, 'Hafen im Bild');
    await p.mouse.move(at[0], at[1], { steps: 3 });
    assert.ok(await p.evaluate(() => document.querySelector('[data-place=harbor]').hasAttribute('data-hot')), 'Schild leuchtet');
    assert.match(await p.textContent('[data-place=harbor] span'), /CIC · Shipyard/);
    await p.mouse.click(at[0], at[1]);
    await p.waitForSelector('.doors:not([hidden])');
    assert.equal(await p.textContent('.doors h2'), 'Harbor');
    assert.deepEqual(await p.$$eval('.door strong', (all) => all.map((e) => e.textContent)), ['CIC', 'Shipyard']);
    assert.equal(await p.evaluate(() => game.baseSheet.open), 'harbor');
    await ruhe(p);
    await p.screenshot({ path: '.shots/z/base-karte.png' });
    await p.keyboard.press('Escape');
    assert.ok(await p.isHidden('.doors'));
    await p.click(tag('hq'));
    await p.waitForSelector('.doors:not([hidden])');
    // daneben geklickt: Karte zu, nichts betreten
    await p.mouse.click(40, 400);
    assert.ok(await p.isHidden('.doors'));
    await home(p);
    // ein Gebäude mit nur einem Raum: der Klick im Bild führt gleich hinein
    await ruhe(p);
    const lab = await spot('lab');
    assert.ok(lab, 'Labor im Bild');
    await p.mouse.click(lab[0], lab[1]);
    await p.waitForSelector('.research:not([hidden])');
    // die Karte liegt ganz im Bild
    await p.keyboard.press('Escape');
    for (const [width, height] of [[1440, 810], [1024, 700], [820, 1000]]) {
      await p.setViewportSize({ width, height });
      await p.click(tag('hangar'));
      const r = await p.evaluate(() => { const x = document.querySelector('.doors').getBoundingClientRect(); return [x.left >= 0, x.top >= 0, x.right <= innerWidth, x.bottom <= innerHeight]; });
      assert.deepEqual(r, [true, true, true, true], `${width}x${height}`);
      await p.keyboard.press('Escape');
    }
  },
  /** der Startplatz ist zu, bis das Raumfahrtprogramm erforscht ist */
  async sperre() {
    const p = await open();
    assert.ok(await p.evaluate(() => document.querySelector('[data-place=pad]').hasAttribute('data-shut')));
    await p.click(tag('pad'));
    await p.waitForSelector('.doors:not([hidden])');
    assert.equal(await p.textContent('.door span:not(.icon)'), 'Needs the Space Program');
    await p.click('[data-door=rockets]');
    await p.waitForSelector('.research:not([hidden])');
    assert.equal(await screen(p), 'base');
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');
    await p.evaluate(() => { game.save.tech = game.everything(); game.toBase(); });
    assert.ok(await p.evaluate(() => !document.querySelector('[data-place=pad]').hasAttribute('data-shut')));
    await ruhe(p);
    await p.screenshot({ path: '.shots/z/base-alles.png' });
    await p.click(tag('pad'));
    await p.click('[data-door=rockets]');
    assert.deepEqual(await p.evaluate(() => [game.screen, game.bench, [...document.querySelectorAll('.where')].find((e) => e.offsetParent).textContent]), ['workshop', 'rockets', 'Rocket assembly']);
    // Film bereit: Hinweis am Startplatz
    await p.evaluate(() => { game.save.film = true; game.save.science = 999; game.save.tech = []; game.toBase(); });
    assert.equal(await p.textContent('[data-place=lab] em'), 'Project ready');
  },
  /** hin und her zwischen Basis, Werkbank, Hangar und Zentrale: nichts bleibt im Grafikspeicher liegen */
  async speicher() {
    const p = await open();
    await p.evaluate(() => game.renderer.setAnimationLoop(null));
    const seen = [];
    for (let i = 0; i < 4; i++) {
      seen.push(await p.evaluate(() => {
        const step = (k) => game.draw(k * 16, 0.016);
        game.toBase(); step(1); step(2);
        game.toBench('missiles'); step(3);
        game.toBase(); step(4);
        game.enterDoor('jet'); step(5);
        game.toBase(); step(6);
        game.toCentral(); step(7);
        game.toBase(); step(8);
        const m = game.renderer.info.memory;
        return `${m.geometries} ${m.textures}`;
      }));
    }
    assert.equal(seen[3], seen[1], seen.join(' | '));
    assert.ok(await p.evaluate(() => !!game.base.group.parent), 'Basis steht in der Szene');
    await p.evaluate(() => game.toBench('missiles'));
    assert.ok(await p.evaluate(() => !game.base.group.parent), 'an der Werkbank ist sie weg');
  }
};
for (const name of (process.env.TEIL ?? Object.keys(tests).join()).split(',')) {
  try { await tests[name](); console.log('✔', name); } catch (e) { console.log('✖', name, String(e.stack ?? e).slice(0, 900)); process.exitCode = 1; }
}
if (errors.length) { console.log('SEITENFEHLER', errors.slice(0, 3)); process.exitCode = 1; }
clearTimeout(stop);
await b.close();
