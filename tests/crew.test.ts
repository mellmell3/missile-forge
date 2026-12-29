/** Mensch im All: Rettungsteile, Rückkehr, Flucht mit dem Turm. node --test tests/*.test.ts */
import assert from 'node:assert/strict';
import test from 'node:test';
import { altitude, arrived, autopilot, dry, ignite, onPad, SPACE, stepAscent, STEP, type Ascent } from '../src/core/ascent.ts';
import { design, ROCKETS } from '../src/core/blueprint.ts';
import { aloft, BARE_HEAT, BESIDE, fallWhy, fireRetros, landingOf, letGo, offShip, openChute, OPEN_AT, podOf, SHIELD_HEAT, speedOf, stepFall, weightOf, type Fall } from '../src/core/crew.ts';
import { attach, cabinAt, crownAt, insertAt, parseDesign, plain, remove, shift, stagesOf, type Design } from '../src/core/design.ts';
import { meetsSpace, parseOrder, wording } from '../src/core/orders.ts';
import { PARTS, type SectionId } from '../src/core/parts.ts';
import { courseOf, figuresOf, goalOf, payloadOf, rocketReport, vehicleOf } from '../src/core/rocket.ts';
import { newSave, parseSave } from '../src/core/save.ts';
import { launchScience, newSpaceFirsts, type Launch } from '../src/core/satellites.ts';
import { SITES, siteById, spinOf, type SiteId } from '../src/core/sites.ts';

const HOME = ROCKETS.find((r) => r.name === 'Homecoming')!.text;
const TAIL = 'comp-1 tank-1[s-2] bell-4 ring-1 tank-1[s6] bell-6';
const ids = (d: Design) => d.map((s) => s.id).join(' ');
const texts = (d: Design) => rocketReport(d).map((i) => i.text);
const EVERY = PARTS.map((p) => p.id);

/** Aufstieg mit Autopilot, bis der Antrieb steht */
function up(text: string, id: SiteId = 'cape'): { a: Ascent; d: Design; home: number } {
  const d = design(text)!;
  const site = siteById(id);
  const v = vehicleOf(d)!;
  const goal = goalOf(payloadOf(d), site);
  const a = onPad(v, spinOf(site, courseOf(payloadOf(d), site)));
  ignite(a);
  while (!a.end && a.t < 1500 && !(!a.burning && arrived(a, goal)) && !(dry(a) && altitude(a) > SPACE)) stepAscent(a, v, autopilot(a, v, goal), STEP);
  assert.equal(a.end, null, text);
  return { a, d, home: goal.home! };
}
/** Rückkehr: Bremsraketen im richtigen Moment, Schirm unter 3 km oder wo man will */
function down(a: Ascent, d: Design, home: number, open = OPEN_AT, orbits = 1): { f: Fall; said: number | null } {
  const pod = podOf(d)!;
  const f = letGo(pod);
  let last = -Infinity;
  let said: number | null = null;
  const until = a.t + orbits * 6000;
  for (let n = 0; !f.end && a.t < until; n++) {
    if (f.pack && !f.firing && aloft(a) && n % 10 === 0) {
      const l = landingOf(a, pod, f, true);
      const off = l ? offShip(l.angle, home) : -Infinity;
      if (off >= 0 && last < 0 && off < 2e5) {
        fireRetros(f);
        said = l!.angle;
      }
      last = off;
    }
    if (altitude(a) < open && f.chute === 'packed') openChute(a, f);
    stepFall(a, pod, f, altitude(a) > 150_000 ? 0.5 : 0.05);
  }
  return { f, said };
}

test('Turm und Schirm vor der Kapsel: alles zählt, und sie ist die Nutzlast', () => {
  const d = design(HOME)!;
  assert.equal(crownAt(d), 2);
  assert.equal(cabinAt(d), 2);
  assert.equal(payloadOf(d)!.id, 'cap-2');
  const pod = podOf(d)!;
  assert.deepEqual([pod.cabin, pod.last, pod.crown, pod.rear, pod.shield, pod.gone], [2, 4, 1, 4, true, null]);
  assert.equal(vehicleOf(d)!.payload, pod.mass);
  assert.ok(pod.mass > 2400);
  // samt Kapsel gleich schwer wie das Startgewicht laut Zahlen
  const bare = figuresOf(design(HOME.replace('tow-1 chute-1 cap-2 heat-1 retro-1 ', ''))!)!;
  assert.ok(Math.abs(figuresOf(d)!.mass - bare.mass - pod.mass) < 1);
  assert.deepEqual(texts(d), []);
});
test('Ein Ring unter der Kapsel macht keine leere Stufe', () => {
  const d = design(`tow-1 chute-1 cap-2 heat-1 retro-1 ring-1 ${TAIL}`)!;
  assert.equal(stagesOf(d).length, 2);
  assert.equal(vehicleOf(d)!.stages.length, 2);
  assert.deepEqual(texts(d), []);
  // bei Satelliten bleibt es eine Stufe
  assert.equal(stagesOf(design('sat-1 ring-1 tank-1 bell-1')!).length, 2);
});
test('Hin und zurück von jedem Startplatz: landet neben dem Schiff, wie vorausgerechnet', () => {
  for (const { id } of SITES) {
    const { a, d, home } = up(HOME, id);
    assert.ok(aloft(a), id);
    const { f, said } = down(a, d, home);
    assert.equal(f.end, 'water', id);
    assert.equal(fallWhy(podOf(d)!, f), null);
    assert.ok(Math.abs(offShip(f.at!, home)) < BESIDE * 1000, `${id} ${offShip(f.at!, home)}`);
    assert.ok(Math.abs(offShip(f.at!, said!)) < 15_000, `${id} vorausgesagt ${offShip(f.at!, said!)}`);
    assert.ok(f.peak > 5 && f.peak < 12, `${f.peak}`);
    assert.ok(f.hot > BARE_HEAT * 1.5 && f.hot < SHIELD_HEAT * 0.7, `${f.hot}`);
    assert.ok(f.speed > 5 && f.speed < 9, `${f.speed}`);
  }
});
test('Jeder Baufehler hat sein eigenes Ende und seinen eigenen Satz', () => {
  const cases: [string, Fall['end'], string, string][] = [
    ['tow-1 cap-2 heat-1 retro-1', 'hit', 'No parachute.', 'No parachute'],
    ['chute-1 tow-1 cap-2 heat-1 retro-1', 'hit', 'The tower took the parachute with it.', 'The tower takes the parachute with it'],
    ['tow-1 cap-2 heat-1 retro-1 chute-1', 'hit', 'The parachute left with the retro pack.', 'The parachute drops off with the retros'],
    ['tow-1 cap-2 heat-1 chute-1 retro-1', 'hit', 'The parachute burned under the capsule.', 'Parachute under the capsule burns'],
    ['tow-1 chute-1 cap-2 retro-1', 'burned', 'No heat shield.', 'No heat shield'],
    ['tow-1 chute-1 cap-2 retro-1 heat-1', 'burned', 'The heat shield was in the wrong place.', 'Heat shield must sit right under the capsule'],
    ['tow-1 heat-1 chute-1 cap-2 retro-1', 'burned', 'The heat shield was in the wrong place.', 'Heat shield must sit right under the capsule']
  ];
  for (const [head, end, why, advice] of cases) {
    const { a, d, home } = up(`${head} ${TAIL}`);
    assert.ok(texts(d).includes(advice), `${head}: ${texts(d)}`);
    const { f } = down(a, d, home);
    assert.equal(f.end, end, head);
    assert.equal(fallWhy(podOf(d)!, f), why, head);
  }
  assert.ok(texts(design(`chute-1 cap-2 heat-1 retro-1 ${TAIL}`)!).includes('No escape tower'));
});
test('Schirm: zu früh reisst er, nie geöffnet ist hart, ein kleiner schlägt auf', () => {
  const early = up(HOME);
  const torn = down(early.a, early.d, early.home, 40_000).f;
  assert.deepEqual([torn.chute, torn.end], ['torn', 'hit']);
  assert.equal(fallWhy(podOf(early.d)!, torn), 'Opened too fast. The parachute tore.');
  const never = up(HOME);
  const shut = down(never.a, never.d, never.home, -1).f;
  assert.equal(fallWhy(podOf(never.d)!, shut), 'The parachute never opened.');
  const late = up(HOME);
  const low = down(late.a, late.d, late.home, 40).f;
  assert.equal(fallWhy(podOf(late.d)!, low), 'Opened too late.');
  const small = up(HOME.replace('chute-1', 'chute-1[s-1]'));
  const rough = down(small.a, small.d, small.home).f;
  assert.equal(rough.end, 'water');
  assert.equal(fallWhy(podOf(small.d)!, rough), 'Small parachute, hard water.');
});
test('Ohne Bremsraketen bleibt sie oben', () => {
  const { a, d, home } = up(`tow-1 chute-1 cap-2 heat-1 ${TAIL}`);
  assert.ok(texts(d).includes('No retro pack, no way down from orbit'));
  assert.equal(landingOf(a, podOf(d)!, letGo(podOf(d)!)), null);
  assert.equal(down(a, d, home).f.end, null);
});
test('Der Turm holt sie vom Startplatz: hoch genug für den Schirm', () => {
  const d = design(HOME)!;
  const pod = podOf(d)!;
  const a = onPad(vehicleOf(d)!, spinOf(siteById('cape')));
  const f = letGo(pod, true);
  assert.equal(weightOf(pod, f), pod.mass);
  let top = 0;
  while (!f.end && a.t < 900) {
    stepFall(a, pod, f, 0.05);
    const falling = a.vx * a.x + a.vy * a.y < 0;
    top = Math.max(top, altitude(a));
    if (falling && f.chute === 'packed') openChute(a, f);
  }
  assert.ok(top > 500 && top < 4000, `${top}`);
  assert.deepEqual([f.end, f.chute], ['water', 'open']);
  assert.ok(speedOf(a) < 9);
});
test('Falsch und richtig Gestecktes überlebt das Speichern', () => {
  for (const text of [HOME, `chute-1 tow-1 cap-2 retro-1 heat-1 ${TAIL}`, `tow-1 tank-1 bell-1`, `tow-1 sat-1 tank-1 bell-1`, `heat-1 tank-1 cap-2`.replace(' cap-2', '')]) {
    const d = design(text)!;
    const save = { ...newSave(), owned: EVERY, rocket: d };
    assert.equal(ids(parseSave(JSON.stringify(save))!.rocket), ids(d), text);
    assert.equal(ids(parseDesign(JSON.parse(JSON.stringify(d)), EVERY, [], true)!), ids(d));
  }
  // eine Kapsel mitten in der Rakete gibt es nicht
  assert.equal(parseDesign([plain('tank-1'), plain('cap-2')], EVERY, [], true), null);
});
test('Anstecken: von selbst an den richtigen Platz, frei an jede Naht', () => {
  let d: Design = design('cap-2 tank-1 bell-1')!;
  for (const id of ['retro-1', 'chute-1', 'heat-1', 'tow-1'] as SectionId[]) d = attach(d, id, null)!.design;
  // der Schild kommt direkt unter die Kapsel, auch wenn die Bremsraketen schon da sind
  assert.equal(ids(d), 'tow-1 chute-1 cap-2 heat-1 retro-1 tank-1 bell-1');
  // andere Nutzlast: Turm und Schirm bleiben, wo sie sind
  assert.equal(ids(attach(d, 'sat-1', null)!.design), 'tow-1 chute-1 sat-1 heat-1 retro-1 tank-1 bell-1');
  // Kapsel weg und wieder drauf: derselbe Platz
  assert.equal(ids(attach(remove(d, { section: 2 }, true), 'cap-2', null)!.design), ids(d));
  // ein Tank passt nicht über die Kapsel, ein Turm schon irgendwohin
  assert.ok(insertAt(d, [plain('tank-2')], 0, true)!.spot.section > 2);
  assert.equal(insertAt(d, [plain('tow-1')], 7, true)!.spot.section, 7);
  // von Hand verschieben: Schirm unter die Kapsel und Turm hinter den Schirm
  assert.equal(ids(shift(d, { section: 0 }, 1, true)!.design), 'chute-1 tow-1 cap-2 heat-1 retro-1 tank-1 bell-1');
  assert.equal(ids(shift(d, { section: 1 }, 1, true)!.design), 'tow-1 cap-2 chute-1 heat-1 retro-1 tank-1 bell-1');
});
test('Zufällig um die Kapsel gesteckt: immer ein Ende, nie Unsinn', () => {
  const parts: SectionId[] = ['tow-1', 'chute-1', 'heat-1', 'retro-1'];
  let seed = 5;
  const roll = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
  const { a } = up(HOME);
  for (let i = 0; i < 60; i++) {
    const pick = () => Array.from({ length: roll(4) }, () => parts[roll(4)]!);
    const d = design([...pick(), 'cap-2', ...pick(), 'tank-1 bell-1'].join(' '))!;
    const pod = podOf(d)!;
    assert.ok(pod.mass >= 1500 && pod.cloth >= 0 && pod.above + pod.below < pod.mass, ids(d));
    const b = { ...a };
    const { f } = down(b, d, siteById('cape').home);
    assert.ok(Number.isFinite(b.x) && Number.isFinite(f.peak), ids(d));
    if (!f.end) assert.equal(pod.retro, 0, ids(d));
    else if (f.end !== 'water') assert.ok(fallWhy(pod, f), ids(d));
  }
});

test('Bestmarken und Punkte: nur wer heimkommt, zählt', () => {
  const base: Launch = { top: 205, apo: 200, end: null, orbit: null, id: 'cap-2', site: 'cape', g: 8, hand: false, miss: null };
  const got = (crew: Launch['crew'], more: Partial<Launch> = {}) => newSpaceFirsts(['x-pad', 'x-space'], { ...base, crew, ...more }).map((f) => f.id);
  const home = { way: 'home', from: 'orbit', rough: false, off: 12, why: null } as const;
  assert.deepEqual(got(home), ['x-man', 'x-round', 'x-deck']);
  assert.deepEqual(got({ ...home, off: 300 }), ['x-man', 'x-round']);
  assert.deepEqual(got({ ...home, from: 'hop', off: null }), ['x-man']);
  assert.deepEqual(got({ ...home, from: 'tower', off: null }, { top: 12 }), ['x-tower']);
  for (const way of ['lost', 'stranded'] as const) assert.deepEqual(got({ ...home, way }), []);
  assert.ok(launchScience({ ...base, crew: home }) > launchScience({ ...base, crew: { ...home, way: 'lost' } }));
  // Auftrag: hin und zurück, über den Speicher hinweg
  const order = parseOrder('space:cap-2')!;
  assert.deepEqual(order, { kind: 'space', sat: 'cap-2' });
  assert.ok(meetsSpace(order, 'cap-2') && !meetsSpace(order, 'sat-1'));
  assert.equal(wording(order).rule, 'And bring him home.');
});
