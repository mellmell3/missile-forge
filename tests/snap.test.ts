import test from 'node:test';
import assert from 'node:assert/strict';
import { design as read } from '../src/core/blueprint.ts';
import { addAt, attach, balanceOf, layout, legsOf, parseDesign, partsIn, pipe, report, statsOf, STARTER, verdict, type Design } from '../src/core/design.ts';
import { easeOff, launch, stepFlight, STEP, type Flight } from '../src/core/flight.ts';
import { clusterOf, racksOf } from '../src/core/racks.ts';
import { PARTS, type PartId } from '../src/core/parts.ts';
import { STOCK } from '../src/core/blueprint.ts';
import { wildCraft } from '../src/core/contracts.ts';

const ALL = PARTS.map((p) => p.id);
const CORE = 'nose-2 body-2 body-2 engine-2 | fin-2@3.9';
const heavy = read(`${CORE} arm-1(nose-14+body-3+engine-2)@2.2`);
const texts = (d: Design) => report(d).map((i) => i.text);
/** steer für so viele Sekunden, danach geradeaus */
function fly(d: Design, steer: number, seconds: number, from = 0, all = 12): Flight {
  const legs = legsOf(d);
  const f = launch(6000);
  f.pos.y = 600;
  while (f.time < all && !f.fail) {
    stepFlight(f, legs, { x: f.time > from && f.time < from + seconds ? steer : 0, y: 0 }, STEP);
    f.pos.y = 600;
  }
  return f;
}

test('schwerer Seitenstapel reisst in harten Kurven ab, sanft geflogen hält er', () => {
  assert.ok(texts(heavy).includes('Side stack tears off in hard turns'));
  assert.equal(verdict(heavy), null, 'wer aufpasst, trifft damit');
  const hard = fly(heavy, 1, 6, 2);
  assert.equal(hard.fail?.cause, 'snap');
  assert.match(hard.fail!.text, /strut would help/);
  assert.equal(fly(heavy, 0.6, 6, 2).fail, undefined);
  assert.equal(fly(heavy, 1, 0.5, 2).fail, undefined, 'ein kurzer Ruck geht noch');
});

test('Strebe hält ihn fest, und sie bleibt gespeichert', () => {
  const braced = pipe(heavy, null, 'strut-1')!.design;
  assert.ok(!texts(braced).some((t) => t.includes('tears off')));
  assert.equal(fly(braced, 1, 6, 2).fail, undefined);
  assert.ok(partsIn(braced).includes('strut-1'));
  assert.equal(pipe(braced, null, 'strut-1'), null, 'zweimal geht nicht');
  assert.deepEqual(parseDesign(JSON.parse(JSON.stringify(braced)), ALL, ['steel']), braced);
  assert.deepEqual(parseDesign(JSON.parse(JSON.stringify(braced)), ALL.filter((x) => x !== 'strut-1'), ['steel']), heavy);
  assert.deepEqual(read(`${CORE} arm-1[b1](nose-14+body-3+engine-2)@2.2`), braced);
  assert.equal(balanceOf(braced).mass, balanceOf(heavy).mass);
});

test('abgerissen kurz vor Brennschluss, beim Trennen und ohne Schub: immer mit Grund', () => {
  const two = read('nose-2 body-1 engine-1 split-1 body-2 body-1 engine-2 | fin-1@1.8 fin-3[s2]@5.1 arm-1(nose-4+body-2)@3.6');
  assert.ok(legsOf(two)[0]!.snap, 'die untere Stufe trägt zu viel');
  for (const d of [heavy, two]) for (let from = 1; from < 18; from += 0.25) {
    const f = fly(d, 1, 5, from, 30);
    if (f.loose) assert.equal(f.fail?.cause, 'snap', `ab ${from} s in ${f.phase}`);
  }
  // eine schwache Stelle gibt auch ohne Schub nach: beim Trennen und mit leeren Tanks
  const leg = legsOf(two)[1]!;
  const weak = { ...leg, snap: { ...legsOf(two)[0]!.snap!, limit: 12 } };
  for (const make of [(f: Flight) => { f.phase = 'empty'; }, (f: Flight) => { f.phase = 'burn'; f.coast = 5; }]) {
    const f = launch(6000);
    f.speed = 140;
    f.pos.y = 600;
    make(f);
    const { phase } = f;
    for (let i = 0; i < 600 && !f.fail; i++) { stepFlight(f, [weak, leg], { x: 1, y: 0 }, STEP); f.pos.y = 600; }
    assert.equal(f.fail?.cause, 'snap');
    assert.deepEqual([f.phase, f.leg ?? 0], [phase, 0], 'taumelnd zündet keine Stufe mehr');
  }
});

test('Gitterstück: leicht, lässt keinen Treibstoff durch, bricht unter schweren Spitzen', () => {
  const light = read('nose-2 truss-1 body-2 body-2 engine-2 | fin-2@4.4');
  assert.equal(verdict(light), null);
  assert.ok(!texts(light).some((t) => t.includes('snaps')));
  assert.equal(verdict(read('nose-2 body-2 truss-1 engine-2 | fin-1@2'))?.cause, 'dry');
  const fat = read('nose-4 charge-3 truss-1 body-3 engine-3 | fin-3@5');
  assert.ok(texts(fat).includes('Girder snaps in hard turns'));
  assert.equal(fly(fat, 1, 6, 2).fail?.cause, 'break');
  const beam = read('nose-4 charge-3 truss-2 body-3 engine-3 | fin-3@5');
  assert.ok(!texts(beam).some((t) => t.includes('snaps')));
  assert.equal(fly(beam, 1, 6, 2).fail, undefined);
});

test('Suchkopf zieht nur so hart, wie es hält; der Spieler darf mehr', () => {
  const legs = legsOf(heavy);
  const f = launch(6000);
  f.speed = legs[0]!.speed;
  const led = easeOff({ x: 1, y: 0, lock: true }, { x: 0, y: 0 }, f, legs[0]!);
  assert.ok(led.x < 0.9 && led.x > 0.4 && led.lock, String(led.x));
  assert.equal(easeOff({ x: 1, y: 0 }, { x: 1, y: 0 }, f, legs[0]!).x, 1);
  assert.equal(easeOff({ x: 1, y: 0 }, { x: 0, y: 0 }, f, legsOf(STARTER)[0]!).x, 1);
});

test('Halter: mehr Schub, mehr Durst, mehr Gewicht', () => {
  const [one, two, four] = ['', 'mount-2 ', 'mount-4 '].map((m) => statsOf(read(`nose-2 body-2 body-2 ${m}engine-1 | fin-2@3.9`)));
  assert.ok(two!.speed > one!.speed * 1.2 && four!.speed > two!.speed * 1.2);
  assert.ok(two!.range < one!.range * 0.75 && four!.range < two!.range * 0.75);
  const d = read('nose-2 body-2 body-2 mount-2 engine-1 | fin-2@3.9');
  assert.equal(clusterOf(d, 4), 2);
  assert.equal(balanceOf(d).mass - balanceOf(read('nose-2 body-2 body-2 engine-1 | fin-2@3.9')).mass, 12 + 35);
  // antippen: der Halter kommt vor den Antrieb, ein neuer löst den alten ab
  const put = addAt(read('nose-2 body-2 engine-1 | fin-2@2.3'), 'mount-2')!;
  assert.deepEqual(put.design.map((s) => s.id), ['nose-2', 'body-2', 'mount-2', 'engine-1']);
  assert.deepEqual(addAt(put.design, 'mount-4')!.design.map((s) => s.id), ['nose-2', 'body-2', 'mount-4', 'engine-1']);
  assert.ok(texts(read('nose-2 body-2 mount-2 | fin-2@2.3')).includes('Twin Mount holds no motor') || texts(read('nose-2 body-2 mount-2 | fin-2@2.3')).includes('No motor'));
  // frei gebaut ebenso, auch wenn der Antrieb gewählt ist
  const bare = read('nose-2 body-2 engine-1 | fin-2@2.3');
  for (const spot of [null, { section: 2 }]) {
    const a = attach(bare, 'mount-2', spot)!;
    assert.deepEqual(a.design.map((s) => s.id), ['nose-2', 'body-2', 'mount-2', 'engine-1']);
    assert.deepEqual(attach(a.design, 'mount-3', a.spot)!.design.map((s) => s.id), ['nose-2', 'body-2', 'mount-3', 'engine-1']);
    assert.deepEqual(attach(a.design, 'mount-3', null)!.design.map((s) => s.id), ['nose-2', 'body-2', 'mount-3', 'engine-1']);
  }
  // an der Seite ist kein Platz dafür
  const arm = read(`${CORE} arm-1@2.2`);
  assert.equal(attach(arm, 'mount-2', layout(arm).fins.find((x) => x.id === 'arm-1')!.spot), null);
});

test('Feststoffdose: braucht keinen Tank, teilt nicht, trägt selbst Flossen', () => {
  const can = read('nose-2 engine-10 | fin-1@1.6');
  assert.equal(layout(can).fins.length, 1);
  assert.equal(verdict(can), null);
  assert.ok(!texts(can).includes('No fuel tank'));
  const alone = statsOf(read('nose-2 body-1 engine-10 | fin-1@1.7')).range;
  assert.ok(Math.abs(statsOf(read('nose-2 body-3 engine-10 | fin-1@3')).range - alone) < 100, 'ein Tank davor nützt nichts');
  // mit Leitung bliebe alles beim Alten
  const beside = read(`${CORE} arm-2[p1](nose-14+engine-10)@2.2`);
  assert.equal(racksOf(beside, layout(beside).starts)[0]!.line, false);
  assert.ok(legsOf(beside)[0]!.speed > legsOf(read(CORE))[0]!.speed);
  assert.ok(statsOf(read('nose-2 body-1 mount-2 engine-10 | fin-1@1.7')).range > alone, 'jede Dose bringt ihren Treibstoff mit');
});

test('Kreisel und Lenkdüsen lenken ohne Flossen, Prallblech rettet sie, Heckkegel hilft nur am Ende', () => {
  const wheel = read('nose-2 gyro-1 body-2 body-2 engine-2 | wing-2@3.6');
  assert.ok(!texts(wheel).includes('No control fins') && statsOf(wheel).agility > 10);
  assert.ok(!texts(read('nose-2 body-2 body-2 engine-2 | rcs-1@3.9')).includes('No control fins'));
  const burnt = 'nose-2 body-2 body-2 engine-2 | fin-2[t45]@3.9 boost-1@2.2';
  assert.equal(verdict(read(burnt))?.cause, 'scorch');
  assert.equal(verdict(read('nose-2 body-2 body-1 shield-1 body-1 engine-2 | fin-2[t45]@4.2 boost-1@2.2')), null);
  const tail = (s: string) => legsOf(read(`${CORE} arm-1(nose-14+body-1${s})@2.2`))[0]!.speed;
  assert.ok(tail('+tail-1') > tail('') - 1);
  assert.ok(statsOf(read('nose-2 tail-1 body-2 body-2 engine-2 | fin-2@4.3')).speed < statsOf(read(CORE)).speed);
  // vier Kicker sitzen zwischen den Flossen
  assert.equal(verdict(read(`${CORE} boost-3@2.2`)), null);
});

test('Zusatzraketen und Seitenstapel zünden zusammen', () => {
  const [boost, main] = legsOf(read(`${CORE} boost-3[n2,t90]@1.8 arm-1[b1](nose-14+body-2+engine-1)@2.2`));
  assert.equal(boost!.side, 'boost');
  assert.equal(boost!.racks?.lit.length, 1);
  assert.ok(boost!.speed > main!.speed, `${boost!.speed} über ${main!.speed}`);
});

test('die schwache Stelle zeigt immer auf den Träger im ganzen Bauplan', () => {
  for (const more of ['boost-1[t90]@1.6', 'pod-1[t90]@1.6', 'boost-3[n2,t90]@1.6']) {
    // Zusatzrakete steckt vor dem Träger im selben Rumpfteil
    const d = read(`nose-2 body-3 body-2 engine-2 | fin-2@4 ${more} arm-1(nose-14+body-3+engine-2)@2.4`);
    const arm = layout(d).fins.find((f) => f.id === 'arm-1')!;
    assert.ok(arm && d[arm.spot.section]!.fins.length > 1, more);
    const legs = legsOf(d).filter((l) => l.snap);
    assert.ok(legs.length > 1, more);
    for (const l of legs) assert.deepEqual(l.snap!.spot, { section: arm.spot.section, fin: arm.spot.fin }, more);
  }
});

test('mitgelieferte Entwürfe halten jede Kurve aus, Tagesaufträge kennen die neuen Teile nicht', () => {
  for (const { name, text } of STOCK) assert.ok(!texts(read(text)).some((t) => /snaps|tears/.test(t)), name);
  let n = 0;
  const extra = new Set<PartId>(PARTS.filter((p) => p.extra).map((p) => p.id));
  let s = 5;
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 200; i++) for (const id of partsIn(wildCraft(ALL, random) ?? [])) { n++; assert.ok(!extra.has(id), id); }
  assert.ok(n > 500);
});
