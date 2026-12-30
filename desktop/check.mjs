/** Startet das verpackte Programm und spielt kurz: node desktop/check.mjs <Programmdatei> [bild.png] */
import { _electron } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [executablePath, picture] = process.argv.slice(2);
/** Rechner ohne Grafikkarte: alles nur gerechnet, darum langsamer */
const soft = !!process.env.SOFT_GPU;
/** die gerechnete Grafik (SwiftShader) startet auf dem Mac nicht, dort nimmt das Programm immer die eigene */
const drawn = soft && process.platform !== 'darwin' ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] : [];
/** nur prüfen, ob Fenster und Spieldateien kommen: der Mac bei GitHub hat keine richtige Grafikkarte */
const short = !!process.env.START_ONLY;
// GitHub rechnet das Bild im Prozessor: allein das Laden dauert dort Minuten
const timeout = soft ? 600000 : 25000;
const data = await mkdtemp(join(tmpdir(), 'missile-forge-'));
const errors = [];
const start = async () => {
  const from = Date.now();
  const app = await _electron.launch({ executablePath, timeout, args: ['--mute-audio', ...drawn], env: { ...process.env, MISSILE_FORGE_DATA: data } });
  const p = await app.firstWindow({ timeout });
  p.setDefaultTimeout(timeout);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // ganz ohne 3D kommt die Basis nie: dann genügt, dass das Spiel selbst vollständig geladen ist
  if (short) await p.waitForFunction(async () => document.querySelector('.baseview') || (!document.createElement('canvas').getContext('webgl2') && (await (await fetch(document.querySelector('script[type=module]').src)).text()).length > 500000));
  else {
    await p.waitForSelector('#loading', { state: 'detached' });
    await p.waitForSelector('.baseview:not([hidden])');
  }
  console.log(`geladen in ${Math.round((Date.now() - from) / 1000)} s`);
  return { app, p };
};
let { app, p } = await start();
assert.equal(p.url(), 'app://missile-forge/');
assert.equal(await p.title(), 'Missile Forge');
assert.equal(await p.evaluate(() => typeof window.require), 'undefined', 'das Spiel kommt nicht an den Rechner heran');
if (short) {
  const base = await p.evaluate(() => !!document.querySelector('.baseview'));
  await app.close();
  assert.deepEqual(errors.filter((e) => base || !/WebGL/.test(e)), []);
  console.log(base ? 'Programm startet, die Basis steht' : 'Programm startet und lädt das Spiel (hier ohne 3D)');
  process.exit(0);
}
if (picture) await p.screenshot({ path: picture });
await p.click('.baseview .round');
await p.click('[data-place=hangar] strong');
await p.click('[data-door=line]');
await p.waitForFunction(() => !document.querySelector('[inert]'));
await p.click('.workshop:not([hidden]) .go');
await p.waitForFunction(() => document.querySelector('.hud')?.dataset.flying === '');
console.log('fliegt');
if (!soft) {
  // Schuss zu Ende fliegen lassen
  await p.keyboard.press('Space');
  await p.waitForSelector('.sheet.on');
  assert.ok(await p.evaluate(() => ['video/mp4', 'video/webm'].some((x) => MediaRecorder.isTypeSupported(x))), 'Film lässt sich sichern');
  assert.ok(await p.evaluate(() => navigator.clipboard.writeText('MF1').then(() => true, () => false)), 'Bauplan lässt sich kopieren');
}
await app.close();
// Spielstand bleibt nach dem Schliessen
({ app, p } = await start());
assert.equal(await p.getAttribute('.baseview .round', 'aria-label'), 'Sound on');
await app.close();
assert.deepEqual(errors, []);
console.log('Programm startet, spielt und merkt sich den Stand');
