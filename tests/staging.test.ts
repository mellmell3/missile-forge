import test from 'node:test';
import assert from 'node:assert/strict';
import { legsOf, partsIn, report, stagesOf, statsOf, verdict, type Design, type Leg } from '../src/core/design.ts';
import { design, STOCK } from '../src/core/blueprint.ts';
import { finPart, sectionPart } from '../src/core/parts.ts';
import { actsOf, autoOrder, autoSteps, isManual, moveAct, qualms, stepsOf, withSteps, type Act } from '../src/core/staging.ts';
import { readShared, shareText } from '../src/core/share.ts';
import { COAST, launch, stepFlight, type Flight } from '../src/core/flight.ts';

const TWO = 'nose-2 ballast-1 body-1 engine-2 split-1 body-2 engine-1 | fin-1@1.98 fin-2@4.55';
const [HIGH, CUT, LOW] = [3, 4, 6];
const LATTICE = TWO.replace('split-1', 'split-2');
const TRIAD = 'nose-2 body-2 body-2 engine-2 | arm-2[p1](nose-14+body-2+engine-1)@2.2 fin-2@3.9';
const LOOSE = 'nose-2 body-2 body-2 engine-2 | arm-2(nose-14+body-2+engine-1)@2.2 fin-2@3.9';
const find = (d: Design, what: Act['what'], section: number, fin?: number): Act => actsOf(d).find((a) => a.what === what && a.spot.section === section && a.spot.fin === fin)!;
const seen = ({ stage, side, speed, range, agility, damage, wobble, fault, racks, lit, hot, drop }: Leg) =>
  // ohne Schub unterwegs ist noch keine Panne
  ({ stage, side, speed, range, agility, damage, wobble, fault: range ? fault : undefined, lit, hot, drop, sides: racks?.lit.length ?? 0, gone: racks?.last ? 0 : racks?.gone.length ?? 0 });

test('Folge von selbst: von Hand nachgestellt fliegt sie genau gleich', () => {
  const texts = [...STOCK.map((s) => s.text), TWO, LATTICE, TRIAD, LOOSE,
    'nose-2 body-2 body-2 engine-2 | arm-1(nose-14+body-2+engine-1)@2.2 fin-2@3.9',
    // Rumpf vor den Seitenstapeln leer, und eine Stufe nur aus Zusatzraketen
    'nose-2 body-1 engine-2 | arm-2(nose-14+body-2+body-2+engine-1)@1.6 fin-2@2.6',
    'nose-2 body-1 engine-2 | arm-1(nose-14+body-2+body-2+engine-1)@1.6 fin-2@2.6',
    'nose-2 ballast-1 body-1 engine-2 split-1 body-2 body-1 | fin-1@1.98 boost-1@3.6 fin-2@4.4',
    'nose-2 body-2 engine-2 split-1[d2] body-2 body-2 engine-2 | fin-1@1.6 arm-2[p1,b1](nose-14+body-1+engine-1)@3.4 boost-1[t90]@3.4 fin-2@4.8',
    'nose-2 body-2 body-2 engine-2 | arm-2[p1,b1](nose-14+body-1+engine-1)@2.2 boost-1[t90]@2.2 fin-2@3.9',
    'nose-2 body-2 body-2 engine-2 | arm-1(nose-14+body-1+engine-1)@2.2 pod-1[t90]@2.2 fin-2@3.9',
    // Rumpf vor den Seitenstapeln leer, und eine Stufe nur aus Zusatzraketen
    'nose-2 body-1 engine-2 | arm-2(nose-14+body-2+body-2+engine-1)@1.6 fin-2@2.6',
    'nose-2 ballast-1 body-1 engine-2 split-1 body-2 body-1 | fin-1@1.98 boost-1@3.6 fin-2@4.4'];
  for (const text of texts) {
    const d = design(text);
    assert.equal(isManual(d), false);
    if (text.length > 4) assert.equal(partsIn(d).filter((id) => !['line-1', 'strut-1'].includes(id)).length, new Set(text.replace(/@[\d.]+|\[[^\]]*\]/g, '').split(/[ |()+]+/).filter(Boolean)).size, `alles angesteckt: ${text}`);
    const hand = withSteps(d, autoSteps(d));
    assert.equal(isManual(hand), true);
    assert.deepEqual(legsOf(hand).map(seen), legsOf(d).map(seen), text);
    assert.deepEqual(statsOf(hand), statsOf(d), text);
    assert.deepEqual(autoOrder(hand), d);
    assert.deepEqual(stepsOf(hand).steps, autoSteps(d), text);
  }
});

test('Obere Stufe zündet, solange die untere noch dran ist: Knall', () => {
  const at = (text: string) => {
    const d = design(text);
    return moveAct(d, find(d, 'light', HIGH), 0);
  };
  const early = verdict(at(TWO))!;
  assert.equal(early.cause, 'burn');
  assert.match(early.text, /lit while the Decoupler still held on/);
  assert.equal(early.section, CUT);
  const ring = verdict(at(LATTICE))!;
  assert.equal(ring.cause, 'burn');
  assert.ok(ring.after > early.after, 'durch das Gitter geht es einen Moment lang gut');
  assert.ok(report(at(TWO)).some((i) => i.level === 'stop' && i.text === 'Blew up'));
});

test('Zu früh abgeworfen: Die untere Stufe ist weg, bevor sie zündet', () => {
  const d = design(TWO);
  const now = moveAct(d, find(d, 'cut', CUT), 0);
  const legs = legsOf(now);
  assert.equal(legs[0]!.range, 0);
  assert.equal(legs[0]!.cut, CUT);
  assert.equal(legs[0]!.fault, undefined);
  assert.equal(statsOf(now).range, legsOf(d).at(-1)!.range, 'nur die obere Stufe bleibt');
  assert.ok(report(now).some((i) => /drops off before it lights/.test(i.text)));
});

test('Nie gezündet: Der Bericht nennt den Grund', () => {
  const d = design(TWO);
  const now = moveAct(d, find(d, 'light', HIGH), null);
  assert.equal(legsOf(now).at(-1)!.fault!.cause, 'dry');
  assert.match(legsOf(now).at(-1)!.fault!.text, /was never told to light/);
  assert.ok(report(now).some((i) => /never lights/.test(i.text)));
  assert.equal(statsOf(now).range, legsOf(d)[0]!.range);
  const none = moveAct(moveAct(now, find(d, 'light', LOW), null), find(d, 'cut', CUT), null);
  assert.equal(isManual(none), true, 'nie heisst nie, auch wenn gar nichts mehr eingestellt ist');
  assert.equal(verdict(none)!.cause, 'dry');
  assert.equal(statsOf(none).range, 0);
});

test('Nie gelöst: Die obere zündet in die untere', () => {
  const d = design(TWO);
  const now = moveAct(d, find(d, 'cut', CUT), null);
  assert.equal(verdict(now)!.cause, 'burn');
  assert.ok(report(now).some((i) => /never lets go/.test(i.text)));
});

test('Seitenstapel nacheinander: länger unterwegs, dafür langsamer', () => {
  const d = design(LOOSE);
  const arm = actsOf(d).find((a) => a.spot.fin !== undefined)!;
  const core = actsOf(d).find((a) => a.spot.fin === undefined)!;
  const late = moveAct(d, core, 0.5);
  assert.equal(stepsOf(late).steps.length, 2);
  assert.deepEqual(stepsOf(late).steps[0], [arm]);
  const legs = legsOf(late);
  assert.deepEqual(legs.map((l) => [l.lit.length, l.racks!.lit.length]), [[0, 1], [1, 0]]);
  assert.equal(legs[0]!.racks!.gone.length, 1);
  assert.equal(legs[0]!.cut, null);
  assert.ok(statsOf(late).range > statsOf(d).range);
  assert.ok(legs[0]!.speed < legsOf(d)[0]!.speed);
  // umgekehrt: zuerst der Rumpf, die vollen Stapel hängen als Ballast daran
  const last = moveAct(d, arm, 1.5);
  assert.deepEqual(legsOf(last).map((l) => [l.lit.length, l.racks!.lit.length]), [[1, 0], [0, 1]]);
  assert.ok(legsOf(last)[0]!.speed < legs[1]!.speed, 'Ballast bremst');
});

test('Verschieben: neuer Schritt dazwischen, leere verschwinden, höchstens neun', () => {
  const d = design(TWO);
  const [low, cut, high] = [find(d, 'light', LOW), find(d, 'cut', CUT), find(d, 'light', HIGH)];
  assert.deepEqual(autoSteps(d), [[low], [high, cut]]);
  let now = moveAct(d, high, 1.5);
  assert.deepEqual(stepsOf(now).steps, [[low], [cut], [high]]);
  assert.equal(verdict(now), null);
  now = moveAct(now, high, 1);
  assert.deepEqual(stepsOf(now).steps, [[low], [high, cut]]);
  now = moveAct(now, high, -0.5);
  assert.deepEqual(stepsOf(now).steps, [[high], [low], [cut]]);
  assert.ok(now.every((s) => sectionPart(s.id).kind !== 'tank' || (!s.go && !s.cut)));
});

test('Neue Teile reihen sich von selbst ein', () => {
  const d = design(TWO);
  const now = moveAct(d, find(d, 'light', HIGH), 1.5);
  // neue Stufe hinten: zündet zuerst, ihr Ring geht mit der bisher ersten auf
  const longer: Design = [...now, ...design('split-1 body-2 engine-2')];
  const { steps, idle } = stepsOf(longer);
  assert.deepEqual(idle, []);
  assert.deepEqual(steps.map((s) => s.map((a) => `${a.what}${a.spot.section}`)), [['light9'], ['light6', 'cut7'], ['cut4'], ['light3']]);
  // anderer Antrieb an derselben Stelle
  const swapped = now.map((s, i) => (i === LOW ? design('engine-2')[0]! : s));
  assert.deepEqual(stepsOf(swapped).steps, stepsOf(now).steps);
  // hintere Stufe weg: Es bleibt ein Schritt
  assert.deepEqual(stepsOf(now.slice(0, CUT)).steps.map((s) => s.length), [1]);
});

test('Folge überlebt Teilen und Speichern', () => {
  const d = design(TWO);
  const now = moveAct(d, find(d, 'light', HIGH), 1.5);
  const back = readShared(shareText({ name: 'Order', design: now }))!;
  assert.deepEqual(back.design, now);
});

const fly = (d: Design): Flight => {
  const f = launch(4000);
  const legs = legsOf(d);
  for (let t = 0; t < 60 && !f.fail && f.phase !== 'empty'; t += 1 / 60) stepFlight(f, legs, { x: 0, y: 0.1 }, 1 / 60);
  return f;
};
test('Im Flug: falsche Folge knallt, richtige fliegt so weit wie versprochen', () => {
  const d = design(TWO);
  assert.equal(fly(moveAct(d, find(d, 'light', HIGH), 0)).fail?.cause, 'burn');
  const good = moveAct(d, find(d, 'light', HIGH), 1.5);
  const f = fly(good);
  assert.equal(f.phase, 'empty');
  assert.ok(Math.abs(f.flown - statsOf(good).range) < 260, `${f.flown} statt ${statsOf(good).range}`);
  assert.ok(COAST > 0);
});
test('Jede Stufe hat auch von Hand ihre Zündung', () => {
  for (const { text } of STOCK) {
    const d = design(text);
    assert.equal(autoSteps(d).length, stagesOf(d).length);
  }
});
test('Zusatzraketen ohne Antrieb stehen selbst in der Folge', () => {
  const d = design('nose-2 ballast-1 body-1 engine-2 split-1 body-2 body-1 | fin-1@1.98 boost-1@3.6 fin-2@4.4');
  const boost = actsOf(d).find((a) => a.spot.fin !== undefined)!;
  assert.equal(finPart(d[boost.spot.section]!.fins[boost.spot.fin!]!.id).kind, 'boost');
  const never = moveAct(d, boost, null);
  assert.ok(qualms(never).some((i) => /never lights/.test(i.text)));
  assert.equal(legsOf(never).some((l) => l.side === 'boost'), false);
  // sonst zünden sie mit dem Antrieb ihrer Stufe
  assert.equal(actsOf(design('nose-2 body-2 body-2 engine-2 | boost-1@2.2 fin-2@3.9')).length, 1);
});
