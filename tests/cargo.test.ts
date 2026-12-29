import assert from 'node:assert/strict';
import { test } from 'node:test';
import { design } from '../src/core/blueprint.ts';
import { kitAdvice, kitOf, ownSat, runKit } from '../src/core/cargo.ts';
import { addAt, attach, kitEnd, layout, lengthOf, parseDesign, remove, stagesOf } from '../src/core/design.ts';
import { PARTS, sectionPart } from '../src/core/parts.ts';
import { figuresOf, goalOf, payloadOf, rocketMissing, rocketReport, vehicleOf } from '../src/core/rocket.ts';
import { asleep, deploy, deployOwn, isHigh, parseSats, signOf, titleOf, withSats, type Sat } from '../src/core/satellites.ts';
import { siteById } from '../src/core/sites.ts';
import { BASIC_GEAR as GEAR } from '../src/core/watch.ts';

const TAIL = 'tank-1[s-2] bell-4 ring-1 tank-1[s2] bell-1';
const run = (t: string, apo = 210, peri = 200, site: 'cape' | 'west' | 'sea' = 'cape') => runKit(kitOf(design(t))!, { apo, peri }, site);

test('zum Satelliten gehört, was direkt hinter dem Rahmen steckt', () => {
  const d = design(`sat-8 unit-1 unit-3 ${TAIL} | sun-1@0.4 dish-1@0.6`);
  assert.equal(d.length, 8);
  const kit = kitOf(d)!;
  assert.equal(kit.last, 2);
  assert.equal(kit.units.length, 1);
  assert.equal(kit.give, 2);
  assert.equal(kit.need, 2);
  assert.ok(kit.dish);
  assert.equal(kit.mass, 180 + 150 + 420 + 90 + 70);
  assert.equal(kitOf(design(`sat-2 unit-3 ${TAIL}`)), null);
  assert.equal(kitEnd(design(`sat-8 tank-1 unit-3 bell-1`)), 0);
  // wieder lesbar gespeichert
  assert.deepEqual(parseDesign(JSON.parse(JSON.stringify(d)), PARTS.map((p) => p.id), [], true), d);
  assert.equal(design('sat-8[h1] tank-1 bell-1')[0]!.high, 1);
});

test('sein Gewicht fliegt als Nutzlast, nicht als Hülle', () => {
  const plain = vehicleOf(design(`sat-8 ${TAIL}`))!;
  const full = vehicleOf(design(`sat-8 unit-4 ${TAIL} | sun-1@0.4`))!;
  assert.equal(full.payload - plain.payload, 1300 + 90);
  full.stages.forEach((s, i) => assert.ok(Math.abs(s.dry - plain.stages[i]!.dry) < 1e-6, `Stufe ${i}`));
  assert.ok(figuresOf(design(`sat-8 unit-4 ${TAIL}`))!.dv < figuresOf(design(`sat-8 ${TAIL}`))!.dv);
  // Rettungsteile davor bleiben an der Rakete und wiegen weiter
  const all = (t: string) => { const v = vehicleOf(design(t))!; return v.payload + v.stages.reduce((n, s) => n + s.dry, 0); };
  assert.ok(Math.abs(all(`tow-1 sat-8 unit-1 ${TAIL}`) - all(`sat-8 unit-1 ${TAIL}`) - 420) < 1e-6);
  assert.ok(Math.abs(all(`chute-1 sat-8 unit-1 ${TAIL}`) - all(`chute-1 sat-2 ${TAIL}`) - (180 + 150 - sectionPart('sat-2').mass)) < 1e-6);
  // verlorene Geräte bleiben an der Stufe
  const lost = vehicleOf(design(`sat-8 tank-1[s-2] unit-4 bell-4 ring-1 tank-1[s2] bell-1`))!;
  assert.equal(lost.payload, plain.payload);
  // ein Ring direkt darunter macht keine Stufe daraus
  assert.equal(stagesOf(design(`sat-8 unit-1 ring-1 tank-1 bell-1`)).length, 1);
});

test('hohe Bahn auf Wunsch', () => {
  const site = siteById('cape');
  assert.equal(goalOf(payloadOf(design(`sat-8 ${TAIL}`)), site).far, 230_000);
  const g = goalOf(payloadOf(design(`sat-8[h1] ${TAIL}`)), site);
  assert.ok(g.far > 5e6 && g.low >= 200_000);
});

test('was falsch zusammensteckt, schweigt', () => {
  assert.deepEqual(run('sat-8 unit-1 unit-3 tank-1 | sun-1@0.4'), { does: ['sat-2'], naps: false, left: 8 - 2, idle: [], why: null });
  assert.match(run('sat-8 unit-3 tank-1').why!, /No power/);
  assert.match(run('sat-8 unit-1 tank-1 | sun-1@0.4').why!, /nothing on board/);
  // nur Batterie: eine Wache
  assert.equal(run('sat-8 unit-1 unit-3 tank-1').left, 1);
  assert.equal(run('sat-8 unit-1 unit-3 tank-1').why, null);
  // ohne Batterie dunkel auf der Nachtseite
  assert.ok(run('sat-8 unit-3 tank-1 | sun-1@0.4').naps);
  // hoch oben hört ihn ohne Schüssel niemand
  assert.match(run('sat-8 unit-6 tank-1 | sun-1@0.4', 8000).why!, /Nobody hears/);
  assert.deepEqual(run('sat-8 unit-6 tank-1 | sun-1@0.4 dish-1@0.6', 8000).does, ['sat-4']);
  assert.ok(!run('sat-8 unit-6 tank-1 | sun-1@0.4 dish-1@0.6', 8000).naps);
  assert.match(run('sat-8 unit-6 tank-1 | sun-1@0.4 dish-1@0.6', Infinity).why!, /far away/);
  // falsche Bahn für das Gerät
  assert.match(run('sat-8 unit-6 tank-1 | sun-1@0.4').why!, /too low/);
  assert.match(run('sat-8 unit-4 tank-1 | sun-2@0.45 dish-1@0.7', 8000).why!, /too high/);
  // das Ohr hört nur über dem Pol
  assert.match(run('sat-8 unit-1 unit-5 tank-1 | sun-1@0.4').why!, /pole/);
  assert.deepEqual(run('sat-8 unit-1 unit-5 tank-1 | sun-1@0.4', 210, 200, 'west').does, ['sat-7']);
  // zu wenig Strom: die hinteren Geräte gehen leer aus
  const short = run('sat-8 unit-1 unit-3 unit-4 tank-1 | sun-1@0.4');
  assert.deepEqual(short.does, ['sat-2']);
  assert.match(short.idle[0]!.why, /no power/);
  assert.equal(run('sat-8 unit-1 unit-2 unit-3 tank-1 | sun-1@0.4').left, 10);
});

test('alles lässt sich starten, der Prüfer warnt nur', () => {
  const site = siteById('cape');
  for (const t of [`sat-8 ${TAIL}`, `sat-8 unit-3 ${TAIL}`, `sat-8 unit-6 ${TAIL} | sun-1@0.4`, `sat-2 unit-3 ${TAIL}`, `sat-8 tank-1 unit-4 bell-1`]) {
    const d = design(t);
    assert.equal(rocketMissing(d, site), null, t);
    const said = rocketReport(d, site);
    assert.ok(said.some((i) => i.level === 'warn'), t);
    assert.ok(kitAdvice(d, { apo: 200, peri: 200 }).every((i) => i.level === 'warn' && i.spot));
  }
  const good = kitAdvice(design(`sat-8 unit-1 unit-3 ${TAIL} | sun-1@0.4`), { apo: 200, peri: 200 });
  assert.deepEqual(good, []);
  assert.ok(kitAdvice(design(`sat-2 unit-3 ${TAIL}`), { apo: 200, peri: 200 })[0]!.text.includes('Open Frame'));
});

test('ein eigener ist einmal oben und verdoppelt nichts', () => {
  const orbit = { apo: 210_000, peri: 200_000 } as never;
  const own = (t: string): Sat => ownSat(run(t), orbit, 'Magpie');
  const sats: Sat[] = [];
  deployOwn(sats, own('sat-8 unit-1 unit-3 tank-1 | sun-1@0.4'));
  assert.equal(titleOf(sats[0]!), 'Magpie');
  assert.equal(signOf(sats[0]!), 'OWN WEATHER');
  // ein toter ändert nichts, ein neuer mit weniger Wachen löst trotzdem ab
  deployOwn(sats, own('sat-8 unit-3 tank-1'));
  assert.equal(sats[0]!.left, 6);
  deployOwn(sats, own('sat-8 unit-1 unit-4 tank-1'));
  assert.deepEqual([sats.length, sats[0]!.left, sats[0]!.does], [1, 1, ['sat-3']]);
  const base = withSats(GEAR, []);
  const one: Sat[] = [];
  deploy(one, 'sat-2', orbit);
  const alone = withSats(GEAR, one);
  deployOwn(one, own('sat-8 unit-1 unit-3 tank-1 | sun-1@0.4'));
  assert.deepEqual(withSats(GEAR, one), alone);
  assert.ok(alone.strikes === base.strikes + 1);
  // wer döst, arbeitet nur jede zweite Wache
  const nap = own('sat-8 unit-3 tank-1 | sun-1@0.4');
  const works = [0, 1].map((k) => { const s = { ...nap, left: nap.left - k }; return withSats(GEAR, [s]).strikes - base.strikes; });
  assert.deepEqual(works.sort(), [0, 1]);
  assert.ok(asleep({ ...nap, left: 5 }) && signOf({ ...nap, left: 5 }).includes('DARK'));
  assert.ok(!isHigh(nap) && isHigh({ ...nap, apo: 8000 }));
});

test('im Spielstand bleibt nur Gültiges', () => {
  const good = { id: 'sat-8', apo: 210, peri: 200, left: 6, does: ['sat-2', 'sat-3'], naps: true, name: 'Magpie' };
  assert.deepEqual(parseSats([good]), [good]);
  assert.deepEqual(parseSats([{ ...good, does: ['sat-1', 'sat-8', 'x'] }]), []);
  assert.deepEqual(parseSats([{ ...good, does: undefined }]), []);
  assert.deepEqual(parseSats([{ ...good, does: ['sat-2', 7], naps: 1, name: 4 }]), [{ id: 'sat-8', apo: 210, peri: 200, left: 6, does: ['sat-2'] }]);
});

test('anstecken: Geräte hinter den Rahmen, Flügel und Schüssel daran', () => {
  let d = design(`sat-8 ${TAIL}`);
  for (const id of ['unit-3', 'unit-1', 'sun-1', 'dish-1'] as const) d = attach(d, id, null)?.design ?? assert.fail(id);
  assert.equal(kitOf(d)!.last, 2);
  assert.ok(kitOf(d)!.dish && kitOf(d)!.give === 2);
  assert.equal(layout(d).fins.length, 2);
  // von der anderen Werkbank aus auch
  assert.ok(addAt(design(`sat-2 ${TAIL}`), 'unit-3'));
  // ohne Rahmen rutschen die Flügel an die Rakete
  const bare = remove(d, { section: 0 }, true);
  assert.ok(lengthOf(bare) < lengthOf(d));
});
