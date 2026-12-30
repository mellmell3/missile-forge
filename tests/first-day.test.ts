import test from 'node:test';
import assert from 'node:assert/strict';
import { design } from '../src/core/blueprint.ts';
import { legsOf, statsOf, STARTER, type Design } from '../src/core/design.ts';
import { launch, STEP, stepFlight } from '../src/core/flight.ts';
import { benchTools, blooded, FIRST_PART, guideStep } from '../src/core/first-day.ts';
import { JETS, tooMuch } from '../src/core/jets.ts';
import { newTrace, traceStep, trailMap, wideOf } from '../src/core/recorder.ts';
import { newSave, parseSave } from '../src/core/save.ts';
import { shipById } from '../src/core/ships.ts';

test('Führer: Teil, Flight line, Launch, danach nie wieder', () => {
  const save = newSave();
  assert.equal(guideStep(save, 'build'), 'part');
  assert.equal(guideStep(save, 'line'), 'launch');
  save.design = [STARTER[0]!, ...design('1111')];
  assert.equal(guideStep(save, 'build'), 'line');
  save.guided = true;
  assert.equal(guideStep(save, 'build'), null);
  assert.equal(guideStep(save, 'line'), null);
});
test('Das erste Teil gehört einem schon, passt unters Flugzeug und bringt Reichweite', () => {
  const save = newSave();
  assert.ok(save.owned.includes(FIRST_PART));
  const longer = [...STARTER.slice(0, 2), { ...STARTER[1]!, id: FIRST_PART }, ...STARTER.slice(2)] as Design;
  assert.ok(!tooMuch(JETS[0]!, longer));
  assert.ok(statsOf(longer).range > statsOf(STARTER).range + 100);
  assert.ok(statsOf(longer).damage >= shipById('dinghy')!.hp);
});
test('Alte Spielstände sehen den Führer nur, wenn sie noch ganz am Anfang stehen', () => {
  const text = (patch: object) => JSON.stringify({ ...newSave(), guided: undefined, ...patch });
  assert.equal(parseSave(text({})).guided, false);
  assert.equal(parseSave(text({ sunk: { dinghy: 1 } })).guided, true);
  assert.equal(parseSave(text({ era: 3 })).guided, true);
  assert.equal(parseSave(text({ design: STARTER.slice(0, 3) })).guided, true);
  assert.equal(parseSave(JSON.stringify({ ...newSave(), guided: true })).guided, true);
});
test('Die Werkbank wächst mit', () => {
  const save = newSave();
  assert.ok(!blooded(save));
  assert.deepEqual(benchTools(save, STARTER), { basics: false, tunnel: false, stages: false, hotfire: false });
  save.sunk = { dinghy: 1 };
  assert.deepEqual(benchTools(save, STARTER), { basics: true, tunnel: false, stages: false, hotfire: false });
  assert.ok(benchTools({ ...save, tech: ['e1'] }, STARTER).hotfire);
  assert.ok(benchTools({ ...save, tech: ['f1'] }, STARTER).tunnel);
  assert.ok(benchTools({ ...save, era: 1 }, STARTER).tunnel);
  assert.ok(!benchTools({ ...save, era: 1 }, STARTER).stages);
  assert.ok(benchTools({ ...save, tech: ['s0'] }, STARTER).stages);
  assert.ok(benchTools({ ...newSave(), owned: [...save.owned, 'split-1'] }, STARTER).stages, 'gekauft zählt wie erforscht');
});

/** fliegt mit fester Richtung auf ein Schiff bei 100/50 zu */
function fly(distance: number, yaw: number, pitch: number, heading = 0) {
  const legs = legsOf(design('1111'));
  const f = launch(distance, yaw);
  f.pos.x += 100;
  f.pos.z += 50;
  f.pitch = pitch;
  const trace = newTrace();
  for (let i = 0; i < 120 * 60 && f.pos.y > 0; i++) {
    stepFlight(f, legs, { x: 0, y: 0 }, STEP);
    traceStep(trace, f, { x: 100, y: 3, z: 50 }, heading);
  }
  return trace;
}
test('Fehlschuss: Seite, Weg und Lage des Schiffs von oben', () => {
  const left = wideOf(fly(1200, 0.12, -0.22), 80, 5, false)!;
  assert.equal(left.side, 'left');
  assert.equal(left.gap, 80);
  assert.ok(left.path.reduce((a, b) => (Math.hypot(b.x, b.y) < Math.hypot(a.x, a.y) ? b : a)).x < -20, 'links vom Ziel');
  assert.ok(left.path[0]!.y < left.path.at(-1)!.y, 'fliegt nach oben');
  // Bug zeigt nach Osten, sie fliegt ungefähr nach Norden: Bug nach rechts
  assert.ok(Math.abs(left.turn - Math.PI / 2) < 0.3);
  const right = wideOf(fly(1200, -0.12, -0.22), 80, 5, false)!;
  assert.ok(right.side === 'right' && right.path.reduce((a, b) => (Math.hypot(b.x, b.y) < Math.hypot(a.x, a.y) ? b : a)).x > 20);
  const short = wideOf(fly(2600, 0, -0.35), 900, 5, true)!;
  assert.ok(short.side === 'short' && short.dry && short.path.at(-1)!.y < -300);
  assert.equal(wideOf(newTrace(), 5, 5, false), null);
});
test('Karte: Schiff und Einschlag liegen immer im Bild', () => {
  for (const [ship, trace] of [['dinghy', fly(1200, 0.12, -0.22)], ['carrier', fly(2600, 0, -0.35, 0.7)], ['station', fly(1200, -0.3, -0.22)]] as const) {
    const def = shipById(ship)!;
    const m = trailMap(wideOf(trace, 80, def.length / 2, false)!, def);
    for (const p of [m.close, m.ship, ...(m.end ? [m.end] : [])]) assert.ok(p.x > 5 && p.x < m.width - 5 && p.y > 5 && p.y < m.height - 5, `${ship} ${JSON.stringify(p)}`);
    assert.ok(m.scale.px > 5 && m.scale.px < 80);
    assert.ok(!m.path.includes('NaN'));
  }
});
