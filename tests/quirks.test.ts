import assert from 'node:assert/strict';
import test from 'node:test';
import { design } from '../src/core/blueprint.ts';
import { attach, legsOf, parseDesign, report, verdict, type Design } from '../src/core/design.ts';
import { autoOrder, autoSteps, isManual, withSteps } from '../src/core/staging.ts';
import { hotFire, logOf } from '../src/core/hotfire.ts';
import { finPart, PARTS, sectionPart } from '../src/core/parts.ts';
import { stackOf } from '../src/core/racks.ts';

const RUSH = sectionPart('engine-11').rush!;
const texts = (d: Design) => report(d).map((x) => x.text);
const lit = (d: Design) => legsOf(d).map((l) => l.lit);
const says = (d: Design) => verdict(d)?.text ?? '';

test('Staurohr allein: zündet nie, und der Grund ist das Tempo, nicht der Tank', () => {
  const d = design('nose-2 body-2 engine-11 | fin-2@2.3');
  assert.equal(verdict(d)!.cause, 'dry');
  assert.match(says(d), /Stovepipe never lit\. It needs a 160 kn push/);
  assert.ok(texts(d).includes('Stovepipe needs a 160 kn push first'));
  // ohne Tank ist der Tank schuld
  assert.match(says(design('nose-2 charge-1 engine-11 | fin-2@1.3')), /No tank feeds it/);
});
test('Staurohr mit Anlauf: Zusatzraketen, Seitenstapel oder eine Stufe bringen es auf Tempo', () => {
  const core = 'nose-2 body-3 engine-11 | fin-2@3.2';
  // zu wenig Anlauf: Sie fliegt ein Stück und fällt dann
  for (const weak of ['boost-1@1.8', 'boost-3@1.8']) {
    const d = design(`${core} ${weak}`);
    assert.match(legsOf(d).at(-1)!.fault!.text, /never lit\. It needs a 160 kn push/);
    assert.ok(texts(d).includes('Stovepipe needs a 160 kn push first'));
  }
  for (const d of [design(`${core} boost-2@1.6`), design(`${core} boost-1[n4]@1.8`), design('nose-2 body-2 engine-11 split-1 body-1 engine-1 | fin-1@1.9 fin-2@4.6'), design('nose-2 body-2 engine-11 | fin-2@2.3 arm-2(nose-14+engine-10)@1.6')]) {
    const legs = legsOf(d);
    assert.equal(verdict(d), null);
    assert.ok(!legs[0]!.lit.includes(2) && legs[0]!.speed >= RUSH, 'zuerst schiebt etwas anderes');
    assert.deepEqual(legs.at(-1)!.lit, [2]);
    assert.ok(!texts(d).some((t) => /to light/.test(t)));
  }
  // der Rumpftank ist noch voll, wenn es zündet
  const alone = legsOf(design('nose-2 body-2 engine-3 | fin-2@2.3'))[0]!;
  const after = legsOf(design('nose-2 body-2 engine-11 | fin-2@2.3 arm-2(nose-14+engine-10)@1.6')).at(-1)!;
  assert.ok(after.range > alone.range);
});
test('Staurohr als erste Stufe: fällt als totes Gewicht ab, die Warnung nennt es', () => {
  const d = design('nose-2 body-2 engine-2 split-1 body-1 engine-11 | fin-1@1.9 fin-2@4.6');
  assert.deepEqual(lit(d), [[], [2]]);
  assert.equal(verdict(d), null);
  assert.ok(texts(d).includes('Stovepipe needs a 160 kn push first'));
});
test('Staurohr: die gleiche Folge von Hand gibt den gleichen Flug, und es wartet auch über Schritte', () => {
  for (const t of ['nose-2 body-3 engine-11 | fin-2@3.2 boost-2@1.6', 'nose-2 body-2 engine-11 | fin-2@2.3 arm-2(nose-14+engine-10)@1.6', 'nose-2 body-2 engine-11 split-1 body-1 engine-1 | fin-1@1.9 fin-2@4.6']) {
    const d = design(t);
    const hand = withSteps(d, autoSteps(d));
    assert.ok(isManual(hand) && !isManual(autoOrder(hand)));
    assert.deepEqual(legsOf(hand), legsOf(d));
  }
  const early = design('nose-2 body-2 engine-11[g1] | fin-2@2.3 arm-2[g2](nose-14+engine-10)@1.6');
  assert.deepEqual(legsOf(early).at(-1)!.lit, [2]);
  const run = hotFire(early)!;
  assert.ok(logOf(run, early).some((x) => x.text === 'Stovepipe lit'));
});
test('Staurohr gehört nicht an die Seite, auch nicht durch Tauschen', () => {
  const d = design('nose-2 body-2 engine-2 | fin-2@2.3 arm-2(nose-14+body-6+engine-1)@1.6');
  const section = d.findIndex((s) => s.fins.some((f) => f.stack));
  const fin = d[section]!.fins.findIndex((f) => f.stack);
  assert.equal(attach(d, 'engine-11', { section, fin, sub: 2 }), null);
  assert.ok(attach(d, 'engine-2', { section, fin, sub: 2 }));
  const raw = JSON.parse(JSON.stringify(d).replace('engine-1"', 'engine-11"'));
  assert.equal(stackOf(parseDesign(raw, PARTS.map((p) => p.id))![section]!.fins[fin]!).length, 2);
});

test('Hot Mix: geht neben dem Antrieb hoch, jedes andere Teil dazwischen hält die Hitze ab, ein Halter nicht', () => {
  const bad = verdict(design('nose-2 body-7 engine-2 | fin-2@2.3'))!;
  assert.deepEqual([bad.cause, bad.section], ['burn', 1]);
  assert.match(bad.text, /Hot Mix cooked off right next to the Gale/);
  assert.match(says(design('nose-2 body-7 mount-2 engine-1 | fin-2@2.3')), /cooked off/);
  for (const t of ['shield-1', 'body-6', 'ballast-1', 'brain-1']) assert.equal(verdict(design(`nose-2 body-7 ${t} engine-2 | fin-2@2.3`)), null, t);
  assert.match(says(design('nose-2 body-2 engine-2 | fin-2@2.3 arm-2(nose-14+body-7+engine-1)@1.8')), /on the side cooked off/);
  assert.equal(verdict(design('nose-2 body-2 engine-2 | fin-2@2.3 arm-2(nose-14+body-7+shield-1+engine-1)@1.8')), null);
  // was sowieso schiefgeht, nennt zuerst den früheren Grund
  assert.match(says(design('nose-2 body-7 engine-2 | wing-3@1.2')), /ahead of the center/);
});
test('Hot Mix: Prüfstand und Flug sind sich auch bei kurzem Brennen einig', () => {
  const d = design('nose-2 body-7[f3] engine-2 | fin-2@2.3');
  const [leg] = legsOf(d);
  assert.ok(leg!.range / leg!.speed > leg!.fault!.after * 1.25, 'brennt lange genug, um hochzugehen');
  assert.ok(hotFire(d)!.bang);
});

test('Eggshell und Flex Joint: halten leicht, reissen schwer', () => {
  const snaps = (t: string) => texts(design(t)).filter((x) => /snaps/.test(x));
  assert.deepEqual(snaps('nose-2 body-8 engine-2 | fin-2@2.3'), []);
  assert.deepEqual(snaps('nose-2 brain-1 body-8 body-8 engine-3 | fin-3@4'), ['Eggshell snaps in hard turns']);
  assert.deepEqual(snaps('nose-2 body-1 joint-1 body-1 engine-2 | fin-1@3'), []);
  assert.deepEqual(snaps('nose-2 charge-1 body-1 joint-1 body-2 engine-3 | fin-2@3.8'), ['Flex Joint snaps in hard turns']);
});
test('Flex Joint: lenkt nur, wenn vorne und hinten etwas hängt, und Treibstoff geht durch', () => {
  const turn = (t: string) => legsOf(design(t))[0]!.agility;
  const stiff = turn('nose-2 body-1 body-1 engine-2 | fin-1@2.8');
  const mid = turn('nose-2 body-1 joint-1 body-1 engine-2 | fin-1@3');
  assert.ok(mid > stiff * 1.25, `${mid} gegen ${stiff}`);
  assert.ok(mid > turn('nose-2 body-1 body-1 engine-2 joint-1 | fin-1@2.8'));
  assert.ok(legsOf(design('nose-2 body-1 joint-1 engine-2 | fin-1@1.9'))[0]!.range > 0);
});
test('Spin Motors: schiefer Schub hebt sich auf, dafür lenkt sie träger', () => {
  const crooked = 'nose-2 body-2 engine-2 | fin-2@2.3 arm-2[n1](nose-14+engine-10)@1.6';
  assert.equal(verdict(design(crooked))!.cause, 'spin');
  assert.equal(verdict(design(`${crooked} spin-1@0.9`)), null);
  const turn = (t: string) => legsOf(design(t))[0]!.agility;
  assert.ok(turn('nose-2 body-2 engine-2 | fin-2@2.3 spin-1@1') < turn('nose-2 body-2 engine-2 | fin-2@2.3') * 0.85);
});
test('Plywood Fins: gut bei langsamen, weg bei schnellen Raketen; am Prüfstand weht kein Wind', () => {
  assert.equal(verdict(design('nose-2 body-2 engine-1 | fin-6@2.3')), null);
  const fast = design('nose-2 body-2 engine-2 | fin-6@2.3');
  assert.equal(verdict(fast)!.cause, 'scorch');
  assert.match(says(fast), /Plywood Fins tore off above 310 kn/);
  assert.equal(hotFire(fast)!.scorch, null);
  assert.ok(finPart('fin-6').mass < finPart('fin-1').mass);
});
