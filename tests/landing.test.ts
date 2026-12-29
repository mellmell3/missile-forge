import assert from 'node:assert/strict';
import test from 'node:test';
import { design } from '../src/core/blueprint.ts';
import { homingOf, legAdvice, newHoming, PAD, pilotHoming, salvage, stepHoming, stopping, type Booster, type Homing } from '../src/core/landing.ts';
import { rocketReport, vehicleOf } from '../src/core/rocket.ts';
import { newSpaceFirsts, type Launch } from '../src/core/satellites.ts';

const LEGS = 'sat-2 comp-1 tank-1[s-2] bell-4 ring-1 tank-2 tank-2 bell-2 | leg-1@4.7';
const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const fall = (h: Homing, b: Booster, fly: (h: Homing) => { steer: number; gas: number }, land = true) => {
  for (let i = 0; i < 9000 && !h.out; i++) { const { steer, gas } = fly(h); stepHoming(h, b, steer, gas, 1 / 60, land); }
  return h;
};

test('nur eine Stufe mit Beinen, die abfällt und wieder zünden kann, kommt zurück', () => {
  const back = homingOf(design(LEGS))!;
  assert.deepEqual(back.plan.map((s) => s.id), ['ring-1', 'tank-2', 'tank-2', 'bell-2']);
  assert.ok(back.booster.push >= 19 && back.booster.push <= 30);
  assert.equal(homingOf(design(LEGS.replace(/ leg.*/, ''))), null);
  assert.equal(homingOf(design('sat-1 tank-2 bell-2 | leg-1@1.4')), null);
  assert.equal(homingOf(design('sat-1 tank-1 bell-4 ring-1 can-1 | leg-1@2')), null);
});
test('Zusatzraketen und Seitenstapel kommen nicht mit', () => {
  const { plan } = homingOf(design(`${LEGS} strap-1@2.8`))!;
  assert.deepEqual(plan.flatMap((s) => s.fins.map((f) => f.id)), ['leg-1']);
});
test('der Autopilot setzt sie auf den Platz, bei jedem Triebwerk', () => {
  for (const push of [19, 23, 30]) for (let seed = 1; seed < 40; seed++) {
    const b = { push, burn: 34 };
    const h = fall(newHoming(random(seed * 77)), b, (x) => pilotHoming(x, b));
    assert.ok(h.out === 'dot' || h.out === 'pad', `${push} ${seed}: ${h.out} x ${h.x.toFixed(1)} v ${h.hit.toFixed(1)} vx ${h.vx.toFixed(1)}`);
    assert.ok(h.burn < 30, `Treibstoff ${h.burn}`);
  }
});
test('ohne Zündung zerschellt sie, zu spät gezündet auch', () => {
  const b = { push: 24, burn: 34 };
  assert.equal(fall(newHoming(random(5)), b, () => ({ steer: 0, gas: 0 })).out, 'hard');
  const late = fall(newHoming(random(5)), b, (h) => { if (h.y < stopping(h, b) * 0.6) h.lit = true; return { steer: 0, gas: 1 }; });
  assert.equal(late.out, 'hard');
});
test('steuern heisst: Taste rechts schiebt nach rechts, mit und ohne Schub', () => {
  const b = { push: 24, burn: 34 };
  for (const lit of [false, true]) {
    const h = { ...newHoming(random(3)), vx: 0, lit };
    const from = h.x;
    for (let i = 0; i < 180; i++) stepHoming(h, b, 1, 0, 1 / 60);
    assert.ok(h.x > from + 12, `${lit}: ${h.x - from}`);
    assert.equal(Math.sign(h.lean), lit ? 1 : -1);
  }
});
test('neben dem Platz: an Land steht sie, auf See ist sie weg', () => {
  const b = { push: 24, burn: 34 };
  const soft = (): Homing => ({ ...newHoming(random(3)), x: PAD.half + 20, y: 0.4, vx: 0, vy: -2, legs: 1 });
  assert.equal(fall(soft(), b, () => ({ steer: 0, gas: 0 })).out, 'beside');
  assert.equal(fall(soft(), b, () => ({ steer: 0, gas: 0 }), false).out, 'sea');
});
test('Rat, Gewicht, Prämie, Bestmarken', () => {
  const wrong = (text: string) => legAdvice(design(text)).map((x) => x.text);
  assert.deepEqual(wrong(LEGS), []);
  assert.deepEqual(wrong(LEGS.replace('4.7', '3.4')), ['Legs too high up, they end above the engine']);
  assert.equal(homingOf(design(LEGS.replace('4.7', '3.4')))!.booster.short, true);
  assert.deepEqual(wrong('sat-1 tank-2 bell-2 | leg-1@1.4'), ['Only a stage that drops can come back']);
  assert.deepEqual(wrong('sat-1 tank-2 bell-4 ring-1 tank-2 bell-2 | leg-1@1.2'), ['Legs belong on the first stage']);
  assert.ok(rocketReport(design('sat-1 tank-2 bell-4 ring-1 tank-2 bell-2 | leg-1@1.2')).some((x) => /first stage/.test(x.text)));
  const [a, b] = [LEGS, LEGS.replace(/ leg.*/, '')].map((t) => vehicleOf(design(t))!.stages[0]!.dry);
  assert.equal(a! - b!, 3400);
  assert.ok(salvage('dot', 8000) > salvage('pad', 8000) && salvage('pad', 8000) > salvage('rough', 8000));
  assert.equal(salvage('hard', 8000), 0);
  const flown = { top: 200, apo: 200, end: null, orbit: 'good', id: 'sat-2', site: 'cape', g: 3, hand: false, miss: null } as Launch;
  assert.ok(!newSpaceFirsts([], flown).some((f) => f.id === 'x-legs'));
  assert.ok(newSpaceFirsts([], { ...flown, back: 'dot' }).some((f) => f.id === 'x-dot'));
});
