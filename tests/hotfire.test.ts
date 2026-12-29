import { test } from 'node:test';
import assert from 'node:assert/strict';
import { design, STOCK } from '../src/core/blueprint.ts';
import { legsOf, type Design } from '../src/core/design.ts';
import { blazeAt, clockAt, COUNT, droppedBy, hotFire, logOf, LONGEST, pushAt } from '../src/core/hotfire.ts';
import { levels } from '../src/sound/mix.ts';

const run = (text: string) => {
  const d: Design = design(text);
  return { d, r: hotFire(d)! };
};

test('Prüfstand: jede Werksrakete spielt genau die Abschnitte des Flugs', () => {
  for (const { text } of STOCK) {
    const { d, r } = run(text);
    const legs = legsOf(d);
    assert.equal(r.blazes.length, legs.length, text);
    assert.equal(r.bang, null);
    const burn = r.blazes.reduce((n, b) => n + b.end - b.start, 0) * r.pace;
    assert.ok(Math.abs(burn - legs.reduce((n, l) => n + (l.speed ? l.range / l.speed : 0), 0)) < 1e-6, text);
    assert.ok(r.end - COUNT < LONGEST + 1.5);
    for (const b of r.blazes) assert.ok(b.push > 1, `${text}: ${b.push}`);
  }
});
test('Stufe: erst fällt sie ab, dann zündet die nächste', () => {
  const { d, r } = run('nose-2 ballast-1 body-1 engine-2 split-1 body-2 engine-1 | fin-1@1.98 fin-2@4.55');
  const [a, b] = r.blazes;
  assert.deepEqual([a!.core, b!.core], [[6], [3]]);
  assert.deepEqual([a!.step, b!.step], [0, 1]);
  assert.equal(a!.drop.from, 4);
  assert.ok(b!.start > a!.end + 0.3);
  assert.equal(droppedBy(r, a!.end - 0.01).from, Infinity);
  assert.equal(droppedBy(r, a!.end).from, 4);
  assert.equal(pushAt(r, (a!.end + b!.start) / 2), 0);
  assert.ok(Math.abs(pushAt(r, a!.end - 1) - a!.push) < 0.05);
  assert.deepEqual(logOf(r, d).map((e) => e.text), ['Spark lit', 'Decoupler let go', 'Gale lit', 'Burned out']);
});
test('offener Gitterring: keine Pause', () => {
  const { r } = run('nose-2 ballast-1 body-1 engine-2 split-2 body-2 engine-1 | fin-1@1.98 fin-2@4.55');
  assert.equal(r.blazes[1]!.start, r.blazes[0]!.end);
});
test('falsche Folge: Knall, und danach nichts mehr', () => {
  const { d, r } = run('nose-2 ballast-1 body-1 engine-2[g1] split-1[k2] body-2 engine-1[g1] | fin-1@1.98 fin-2@4.55');
  assert.equal(r.blazes.length, 1);
  assert.equal(r.bang!.title, 'Blew up');
  assert.equal(r.bang!.fault.section, 4);
  assert.ok(r.end - COUNT < 0.6);
  assert.equal(blazeAt(r, r.end + 0.1), null);
  assert.equal(logOf(r, d).at(-1)!.bad, true);
});
test('Seitenstapel und Zusatzraketen brennen mit und fallen ab', () => {
  const side = run('nose-2 body-2 body-2 engine-2 | arm-2[p1](nose-14+body-2+engine-1)@2.2 fin-2@3.9');
  assert.equal(side.r.blazes[0]!.sides[0]!.motors[0], 2);
  assert.equal(side.r.blazes[0]!.drop.spots.length, 1);
  assert.equal(side.r.blazes[1]!.sides.length, 0);
  assert.ok(logOf(side.r, side.d).some((e) => e.text === 'Side stacks off'));
  const boost = run('nose-4 charge-1 body-2 body-2 engine-2 | boost-1@2.6 fin-3@4');
  assert.equal(boost.r.blazes[0]!.boost.length, 1);
  assert.deepEqual(logOf(boost.r, boost.d).map((e) => e.text), ['Gale + Booster S ×2 lit', 'Booster S off', 'Burned out']);
});
test('ohne Antrieb zündet nichts, verbrannte Flossen stehen im Protokoll', () => {
  const none = run('nose-1 body-1 body-1 | fin-1@2.2');
  assert.equal(none.r.dud!.text, 'No motor on board.');
  assert.deepEqual(logOf(none.r, none.d).map((e) => e.text), ['No motor']);
  const burnt = run('nose-1 body-2 body-2 engine-1 | boost-1@1.4 fin-1[t45]@3.3');
  assert.ok(burnt.r.scorch && burnt.r.scorch.at < burnt.r.end);
  assert.ok(logOf(burnt.r, burnt.d).some((e) => e.bad && e.text === 'Fins burned off'));
  assert.equal(hotFire([]), null);
});
test('Uhr läuft in echter Zeit, auch wenn der Ablauf gerafft ist', () => {
  const { d, r } = run('nose-3 body-2 body-2 engine-4 | pod-1@2.2 fin-2@3.7');
  assert.ok(r.pace > 1);
  assert.ok(clockAt(r, 0) < 0);
  assert.ok(Math.abs(clockAt(r, r.end) - legsOf(d).reduce((n, l) => n + l.range / l.speed, 0)) < 0.01);
});
test('Prüfstand ist zu hören, die leere Werkstatt nicht', () => {
  const at = (thrust: number) => levels({ place: 'workshop', jet: Infinity, tier: 1, thrust, speed: 0, nose: 0, tense: false }).engine.gain;
  assert.equal(at(0), 0);
  assert.ok(at(1) > 0.1);
});
test('zwei gleiche Antriebe sind zwei Zündungen', () => {
  const { d, r } = run('nose-2 ballast-1 body-1 engine-2 split-1 body-2 engine-2 | fin-1@1.98 fin-2@4.55');
  assert.equal(logOf(r, d).filter((e) => e.text === 'Gale lit').length, 2);
});
test('was weiterbrennt, geht beim Abwurf daneben nicht aus', () => {
  for (const text of ['nose-2 body-2 body-2 engine-2 | arm-2[p1](nose-14+body-2+engine-1)@2.2 fin-2@3.9', 'nose-4 charge-1 body-2 body-2 engine-2 | boost-1@2.6 fin-3@4']) {
    const { r } = run(text);
    const [a, b] = r.blazes;
    assert.equal(b!.carry, true);
    assert.equal(b!.fresh.length, 0);
    for (let t = a!.end - 0.2; t < a!.end + 0.3; t += 0.01) assert.ok(pushAt(r, t) > 0.95 * Math.min(a!.push, b!.push), `${text} ${t}`);
  }
});
test('letzte Stufe zündet nie: schlechtes Ende, nicht einfach ausgebrannt', () => {
  const { d, r } = run('nose-2 ballast-1 body-1 engine-2[g10] split-1[k2] body-2 engine-1[g1] | fin-1@1.98 fin-2@4.55');
  const end = logOf(r, d).at(-1)!;
  assert.equal(end.bad, true, JSON.stringify(logOf(r, d)));
  assert.notEqual(end.text, 'Burned out');
  assert.ok(r.dud!.text);
});
test('Pannen kommen auf der Uhr dann, wann sie im Flug kommen', () => {
  const burnt = run('nose-1 body-2 body-2 engine-1 | boost-1@1.4 fin-1[t45]@3.3');
  assert.ok(burnt.r.pace > 1);
  assert.ok(Math.abs(clockAt(burnt.r, burnt.r.scorch!.at) - legsOf(burnt.d).find((l) => l.fault?.cause === 'scorch')!.fault!.after) < 0.01);
  for (const text of ['nose-2 ballast-1 body-1 engine-2[g1] split-1[k2] body-2 engine-1[g1] | fin-1@1.98 fin-2@4.55', 'nose-2 body-2 engine-2[g1] split-1[k2] body-2 body-2 | arm-2(nose-14+body-1+engine-1)@3.4 fin-1@1.6']) {
    const bad = run(text);
    assert.ok(Math.abs(clockAt(bad.r, bad.r.end) - 0.32) < 0.01, `${clockAt(bad.r, bad.r.end)}`);
  }
});
