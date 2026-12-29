import assert from 'node:assert/strict';
import test from 'node:test';
import { busOf, FAN, fitsBus, headDamage, headings, headStats, spreadOf } from '../src/core/bus.ts';
import { design, STOCK } from '../src/core/blueprint.ts';
import { addAt, attach, balanceOf, legsOf, report, statsOf, verdict, type Design } from '../src/core/design.ts';
import { launch, stepFlight, type Flight } from '../src/core/flight.ts';
import { cleanTrim, PARTS } from '../src/core/parts.ts';
import { isAside } from '../src/core/racks.ts';

const ids = (d: Design) => d.map((s) => s.id);
const texts = (d: Design) => report(d).map((x) => x.text);
const PLAIN = 'nose-2 body-2 body-2 engine-2 | fin-2@3.9';
const TWIN = 'nose-2 bus-1 body-2 body-2 engine-2 | fin-2@4.3';
const TRIPLE = 'nose-2 bus-2 body-2 body-2 engine-2 | fin-2@4.3';

test('der Träger teilt den Schaden auf und bringt zusammen etwas mehr', () => {
  const [one, two, three] = [PLAIN, TWIN, TRIPLE].map((t) => statsOf(design(t)));
  assert.equal(one!.bus, undefined);
  assert.deepEqual([two!.bus!.n, three!.bus!.n], [2, 3]);
  assert.ok(two!.damage > one!.damage && three!.damage > two!.damage && three!.damage < one!.damage * 1.5);
  assert.equal(headStats(two!).damage * 2, two!.damage);
  assert.equal(headStats(three!).damage * 3, three!.damage);
  assert.ok(headStats(two!).damage < one!.damage, 'jeder Kopf ist schwächer als eine ganze Spitze');
  // dafür schwerer und langsamer
  assert.ok(balanceOf(design(TWIN)).mass > balanceOf(design(PLAIN)).mass + 26);
  assert.ok(two!.speed < one!.speed && three!.speed < two!.speed);
  assert.equal(verdict(design(TWIN)), null);
});

test('losgelassen wird, wo man es einstellt; früh heisst breit gestreut', () => {
  const at = (n: number) => busOf(design(`nose-2 bus-1[d${n}] body-2 engine-2 | fin-2@2.7`))!;
  assert.deepEqual([0, 1, 2, 3].map((n) => at(n).at), [457, 914, 1372, 1829]);
  assert.deepEqual(cleanTrim('bus-1', { drop: 4 }), {}, 'mehr Stufen gibt es nicht');
  assert.ok(spreadOf(at(0)) < 20 && spreadOf(at(3)) > 60);
  assert.equal(headings(2).reduce((a, b) => a + b, 0), 0);
  assert.equal(headings(3).length, 3);
  assert.ok(Math.abs(headings(3)[1]! - FAN) < 1e-9);
});

test('nur ein Sprengkopf direkt davor zählt', () => {
  for (const t of ['nose-14 bus-1 body-2 engine-2 | fin-2@2.1', 'nose-2 body-2 bus-1 engine-2 | fin-2@2.3', 'bus-1 body-2 engine-2 | fin-2@1.6']) {
    assert.equal(statsOf(design(t)).bus, undefined, t);
    assert.ok(texts(design(t)).includes('Twin Bus holds no warhead') || report(design(t)).some((x) => x.level === 'stop'), t);
  }
  const fish = design('nose-12 bus-1 body-2 engine-2 | fin-2@3.2');
  assert.equal(statsOf(fish).effect, 'torpedo');
  assert.equal(statsOf(fish).bus, undefined);
  assert.ok(texts(fish).includes('Barracuda does not fit the bus'));
  assert.ok(!fitsBus('nose-12') && fitsBus('nose-9') && fitsBus('nose-11'));
});

test('Ladungen hinter dem Träger bleiben zurück', () => {
  const d = design('nose-2 bus-1 charge-2 body-2 engine-2 | fin-2@3.3');
  assert.equal(statsOf(d).damage, 2 * headDamage(110, busOf(d)!));
  assert.ok(texts(d).includes('Charge M stays on the bus'));
});

test('steckt sich von selbst hinter die Spitze und tauscht mit dem anderen', () => {
  const put = addAt(design(PLAIN), 'bus-1')!;
  assert.deepEqual(ids(put.design), ['nose-2', 'bus-1', 'body-2', 'body-2', 'engine-2']);
  assert.deepEqual(ids(addAt(put.design, 'bus-2')!.design), ['nose-2', 'bus-2', 'body-2', 'body-2', 'engine-2']);
  assert.deepEqual(ids(attach(design(PLAIN), 'bus-1', null)!.design), ids(put.design));
  // frei gebaut darf er auch falsch sitzen
  assert.deepEqual(ids(attach(design(PLAIN), 'bus-1', { section: 1 })!.design), ['nose-2', 'body-2', 'bus-1', 'body-2', 'engine-2']);
  assert.ok(!isAside({ id: 'bus-1' }, { id: 'arm-1' }));
});

test('kein Mehrfachträger wird zu stark', () => {
  for (const nose of PARTS.filter((p) => p.shelf === 'nose' && !p.space && 'kind' in p && p.kind === 'nose')) for (const bus of ['bus-1', 'bus-2']) {
    const { damage } = statsOf(design(`${nose.id} ${bus} body-2 body-2 engine-3 | fin-3@4.4`));
    assert.ok(damage <= 700, `${nose.id} ${bus}: ${damage}`);
  }
});

test('ein einzelner Kopf gleitet: spät losgelassen kommt er fast gerade an, früh sinkt er tief', () => {
  const s = headStats(statsOf(design(TWIN)));
  const sink = (far: number) => {
    const f: Flight = { ...launch(far, 0, 180), phase: 'empty', time: 9, pitch: 0, fall: 0 };
    const top = f.pos.y;
    while (f.pos.z > 0) stepFlight(f, s, { x: 0, y: 0 }, 1 / 120);
    return top - f.pos.y;
  };
  const [near, far] = [sink(457), sink(1829)];
  assert.ok(near > 2 && near < 12, `nah ${near}`);
  assert.ok(far > 60 && far < 200, `weit ${far}`);
});

test('mit Stufen: der Träger sitzt auf der letzten, und alte Baupläne bleiben gleich', () => {
  const d = design('nose-2 bus-2 body-1 engine-1 split-1 body-2 engine-2 | fin-1@2.2 fin-2@4.4');
  assert.ok(legsOf(d).every((l) => l.bus!.n === 3));
  for (const s of STOCK) assert.equal(statsOf(design(s.text)).bus, undefined);
});
