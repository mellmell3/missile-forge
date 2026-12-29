import test from 'node:test';
import assert from 'node:assert/strict';
import { launch, launchFromRamp, stepFlight, STEP, type Flight } from '../src/core/flight.ts';
import { legsOf, statsOf } from '../src/core/design.ts';
import { design as plan } from '../src/core/blueprint.ts';
import type { Design } from '../src/core/design.ts';

const PLAIN = 'nose-2 brain-1 body-2 body-1 engine-2 | fin-2@2.5';
const WITH = `${PLAIN} brake-1@1.6`;
const fly = (design: Design, seconds: number, steer: (f: Flight) => { x: number; y: number; brake?: boolean }, start = launch(4000, 0, 100)): Flight => {
  const legs = legsOf(design);
  const f = start;
  for (let t = 0; t < seconds; t += STEP) stepFlight(f, legs, steer(f), STEP);
  return f;
};

test('Ohne Klappen ändert die Taste nichts, mit Klappen ohne Taste fliegt sie wie berechnet', () => {
  const a = fly(plan(PLAIN), 6, () => ({ x: 0.3, y: 0.1, brake: true }));
  const b = fly(plan(PLAIN), 6, () => ({ x: 0.3, y: 0.1 }));
  assert.deepEqual(a, b);
  assert.equal(statsOf(plan(PLAIN)).brake, undefined);
  const s = statsOf(plan(WITH));
  assert.ok(s.brake! > 0.4 && s.brake! < 0.5);
  const c = fly(plan(WITH), 8, () => ({ x: 0, y: 0 }));
  assert.ok(Math.abs(c.speed - s.speed) < 3, `${c.speed} ${s.speed}`);
});

test('Offene Klappen: deutlich langsamer, engere Kurve, danach wieder schnell', () => {
  const d = plan(WITH);
  const { speed, brake } = statsOf(d);
  const legs = legsOf(d);
  const f = fly(d, 7, () => ({ x: 0, y: 0 }));
  for (let t = 0; t < 2.5; t += STEP) stepFlight(f, legs, { x: 0, y: 0, brake: true }, STEP);
  assert.equal(f.brake, 1);
  assert.ok(f.speed < speed * (1 - brake!) + 8, `${f.speed}`);
  for (let t = 0; t < 3; t += STEP) stepFlight(f, legs, { x: 0, y: 0 }, STEP);
  assert.equal(f.brake, 0);
  assert.ok(f.speed > speed * 0.93);
  // Halbmesser einer Vierteldrehung
  const width = (on: boolean) => {
    const g = fly(d, 7, () => ({ x: 0, y: 0 }));
    for (let t = 0; t < 1.5; t += STEP) stepFlight(g, legs, { x: 0, y: 0, brake: on }, STEP);
    const x0 = g.pos.x;
    const yaw = g.yaw;
    while (Math.abs(g.yaw - yaw) < Math.PI / 2) stepFlight(g, legs, { x: 1, y: 0, brake: on }, STEP);
    return Math.abs(g.pos.x - x0);
  };
  assert.ok(width(true) < width(false) * 0.68, `${width(true)} ${width(false)}`);
});

test('Am Flugzeug und auf der Startstufe bleiben die Klappen zu; fällt ihre Stufe ab, sind sie weg', () => {
  const f = fly(plan(WITH), 0.5, () => ({ x: 0, y: 0, brake: true }));
  assert.equal(f.brake, 0);
  const g = fly(plan(WITH), 1.5, () => ({ x: 0, y: 0, brake: true }), launchFromRamp(0));
  assert.equal(g.brake, 0);
  const staged = plan('nose-2 brain-1 body-1 engine-1 split-1 body-2 engine-2 | fin-2@1.6 fin-2@4.0 brake-1@3.2');
  const legs = legsOf(staged);
  assert.equal(legs.length, 2);
  assert.ok(legs[0]!.brake && !legs[1]!.brake);
  const h = launch(20000, 0, 100);
  while (!h.leg && h.time < 90) stepFlight(h, legs, { x: 0, y: 0, brake: true }, STEP);
  stepFlight(h, legs, { x: 0, y: 0, brake: true }, STEP);
  assert.equal(h.brake, 0);
});

test('Grösser oder mehr Klappen bremsen stärker, aber nie bis zum Stillstand', () => {
  const at = (trim: string) => statsOf(plan(`${PLAIN} brake-1${trim}@1.6`)).brake!;
  assert.ok(at('[s2]') > at(''));
  const two = statsOf(plan(`nose-2 brain-1 body-3 body-3 engine-2 | fin-2@6 brake-1[s2]@2 brake-1[s2]@3 brake-1[s2]@4`));
  assert.ok(two.brake! > 0.6 && two.brake! <= 0.68);
});
