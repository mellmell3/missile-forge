/** Jeder Knopf auf jeder Werkbank tut etwas oder sagt, warum nicht: TEIL=gut|leer|schlecht node tools/check-knoepfe.mjs */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { frist } from './warten.mjs';
const PLANS = {
  gut: ['nose-2 body-2 body-2 engine-2 | fin-2@3.9 wing-2@2.98', 'sat-2 comp-1 tank-1[s-2] bell-4 ring-1 tank-1[s2] bell-1 | strap-1@2.7'],
  leer: ['', ''],
  schlecht: ['engine-1 nose-1 body-1[r1] | fin-1@0.5', 'bell-1 tank-1']
};
const which = process.env.TEIL ?? 'gut';
const errors = [];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
p.on('pageerror', (e) => errors.push(e.stack));
await p.goto(`${process.env.MF ?? 'http://localhost:5183/'}?base&test`);
await p.waitForSelector('#loading', { state: 'detached', timeout: frist(25000) });
const dead = await p.evaluate(async ([missile, rocket]) => {
  const beat = (ms) => new Promise((go) => setTimeout(go, ms));
  const dead = [];
  let clicked = 0;
  const kept = JSON.stringify(game.save);
  const setup = async (bench, bay) => {
    const was = JSON.parse(kept);
    for (const k of Object.keys(game.save)) if (!(k in was)) delete game.save[k];
    Object.assign(game.save, was);
    for (const x of [game.research, game.refit, game.ready, game.chart, game.projector]) if (x?.open) x.hide?.();
    game.toBase();
    game.toBench(bench, bay);
    // direkt auf die Bank, auch wenn es nicht fliegt
    game.panel.builder.load(bench === 'rockets' ? (rocket ? game.plan(rocket) : []) : missile ? game.plan(missile) : [], 'Check');
    game.panel.turnTo(bay);
    if (game.panel.builder.shown.length && bay === 'build') game.panel.builder.pick({ section: 0 });
    root().querySelector('.pages [data-page=tune]')?.click();
    root().querySelector('.tender[data-shut] .head')?.click();
    await beat(30);
  };
  const root = () => document.querySelector('.workshop:not([hidden])');
  const list = () => [...root().querySelectorAll('button')].filter((e) => e.offsetParent && !e.disabled && !e.closest('.cards') && !e.classList.contains('home'));
  const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.title).trim().slice(0, 40);
  /** alles, was sich ändern könnte */
  const look = () => [root()?.querySelector('.craft').value, game.screen, game.bench, root()?.outerHTML.replace(/transform: translate[^;]*;/g, ''), document.querySelectorAll('#ui > :not([hidden])').length, localStorage.getItem('missile-forge-test'), [game.research, game.refit, game.ready, game.chart].map((x) => x?.open).join(), game.battle.phase, game.workshop.apart, !!game.workshop.air, !!game.workshop.stand].join('|');
  for (const [bench, bay] of [['missiles', 'build'], ['missiles', 'line'], ['protos', 'build'], ['rockets', 'build'], ['rockets', 'line']]) {
    await setup(bench, bay);
    const names = list().map(name);
    for (let i = 0; i < names.length; i++) {
      await setup(bench, bay);
      const all = list();
      const e = all.find((x, k) => k >= Math.min(i, all.length - 1) && name(x) === names[i]) ?? all.find((x) => name(x) === names[i]);
      if (!e) { dead.push(`${bench}/${bay}: ${names[i]} ist weg`); continue; }
      const toast = root().querySelector('.toast');
      toast.hidden = true;
      const before = look();
      e.click();
      clicked++;
      await beat(12);
      // gewählt ist gewählt: nochmals drücken ändert nichts
      const same = e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-selected') === 'true' || e.hasAttribute('data-on') || e.closest('.volume');
      if (look() === before && !same) dead.push(`${bench}/${bay}: ${names[i]}`);
    }
  }
  return { dead, clicked };
}, PLANS[which]);
console.log(`${which}: ${dead.clicked} Knöpfe gedrückt`);
for (const d of dead.dead) console.log(`✖ ${d}`);
for (const e of errors) console.log(`✖ SEITENFEHLER ${e.split('\n').slice(0, 3).join(' ')}`);
await b.close();
assert.equal(dead.dead.length + errors.length, 0);
console.log(`✔ ${which}`);
