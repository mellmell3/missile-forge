import test from 'node:test';
import assert from 'node:assert/strict';
import { attach, grounded, insertAt, layout, legsOf, missing, mount, parseDesign, plain, remove, report, slots, STARTER, statsOf, trimAt, verdict, type Design } from '../src/core/design.ts';
import { design, STOCK } from '../src/core/blueprint.ts';
import { launch, launchFromRamp, stepFlight, STEP, type Flight } from '../src/core/flight.ts';
import { PARTS, isFin, type PartId } from '../src/core/parts.ts';
import { hasFailed } from '../src/core/flight.ts';

const ids = (d: Design) => d.map((s) => s.id).join(' ');
const ALL = PARTS.filter((p) => !p.space).map((p) => p.id);
function dice(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
/** fliegen, ohne zu lenken, bis etwas passiert oder sie unten ist */
function fly(d: Design, steer = { x: 0, y: 0 }, from: Flight = launch(2000)): Flight {
  const legs = legsOf(d);
  for (let i = 0; i < 120 * 90 && from.pos.y > 0 && !hasFailed(from); i++) stepFlight(from, legs, steer, STEP);
  return from;
}

test('Wer sauber baut, hat nie eine Panne: Vorlagen und zehntausend Raketen mit leerem Bericht', () => {
  for (const { name, text } of STOCK) {
    assert.equal(verdict(design(text)), null, name);
    assert.equal(hasFailed(fly(design(text))), null, name);
  }
  const r = dice(23);
  let clean = 0;
  for (let i = 0; i < 40_000; i++) {
    let d: Design = r() < 0.5 ? STARTER : design('nose-2 body-2 body-1 engine-2 split-1 body-2 engine-1 | fin-1@2.6 fin-2@5');
    for (let k = 1 + Math.floor(r() * 7); k--;) {
      const id = ALL[Math.floor(r() * ALL.length)]!;
      d = (isFin(id) ? mount(d, id, r() * 6) : insertAt(d, [plain(id)], Math.floor(r() * 7))?.design) ?? d;
    }
    if (report(d).length) continue;
    clean++;
    assert.equal(verdict(d), null, `${ids(d)}: ${verdict(d)?.text}`);
    for (const l of legsOf(d)) assert.ok(!l.fault && !l.tilt && !l.sag, `${ids(d)}: ${l.fault?.text}`);
  }
  assert.ok(clean > 2000, `nur ${clean} saubere`);
});

test('Frei stecken: jede Naht geht, nichts rückt von selbst an den richtigen Ort', () => {
  const engine = [plain('engine-2')];
  assert.equal(slots(STARTER, engine, true).length, STARTER.length);
  assert.equal(ids(insertAt(STARTER, engine, 2, true)!.design), 'nose-1 body-1 engine-2 body-1 body-1 engine-1');
  assert.equal(ids(attach(STARTER, 'body-1', null)!.design), 'nose-1 body-1 body-1 body-1 engine-1 body-1', 'ohne Auswahl ans Ende');
  assert.equal(ids(attach(STARTER, 'charge-1', { section: 0 })!.design), 'nose-1 charge-1 body-1 body-1 body-1 engine-1', 'hinter das gewählte Teil');
  assert.equal(ids(attach(STARTER, 'engine-2', { section: 4 })!.design), 'nose-1 body-1 body-1 body-1 engine-2', 'gewählten Antrieb tauschen');
  assert.equal(ids(remove(design('nose-1 body-1 engine-1 split-1 body-1 engine-1'), { section: 3 }, true)), 'nose-1 body-1 engine-1 body-1 engine-1', 'nur das eine Teil');
  // was gebaut ist, kommt genau so aus dem Speicher zurück
  for (const text of ['engine-1 body-1', 'body-1 body-1', 'nose-1 split-1 split-2 engine-1 body-1', 'split-1', 'nose-1 engine-1 engine-2 body-1 engine-1']) {
    const d = design(text);
    assert.equal(ids(d), text);
    assert.deepEqual(parseDesign(JSON.parse(JSON.stringify(d)), ALL), d);
    assert.equal(grounded(d), null);
    assert.ok(missing(d), 'der strenge Bericht merkt es');
    for (const l of legsOf(d)) for (const v of [l.speed, l.range, l.agility, l.wobble]) assert.ok(Number.isFinite(v), text);
  }
  assert.ok(grounded([]));
});

/** Bauplan, Ursache, Wort in der Erklärung */
const BAD: readonly [string, string, RegExp][] = [
  ['nose-1 body-1 engine-1 body-1 body-1 engine-1 | fin-1@2.8', 'burn', /Spark fired straight into the Tank S/],
  ['engine-1 body-1 body-1 | fin-1@1.9', 'burn', /Tank S/],
  ['nose-1 body-1 body-1 body-1 | fin-1@3', 'none', /Nothing pushed/],
  ['nose-1 engine-1 | ', 'dry', /never lit/],
  ['nose-1 body-1 split-1 engine-1 | fin-1@1', 'dry', /No tank/],
  ['nose-1 body-2 body-2 engine-2', 'tumble', /center of mass/],
  ['nose-1 body-2 body-2 engine-2 | fin-2@0.8', 'tumble', /center of mass/],
  ['nose-1 body-1 body-1 body-1 engine-1 | boost-2[n1]@1.8 fin-1@3', 'spin', /one side/],
  ['nose-1 body-2 body-2 engine-1 | boost-1@1.4 fin-1[t45]@3.3', 'scorch', /burned off/]
];
test('Jede Panne hat ihre Ursache, und dieselbe Rakete scheitert immer gleich', () => {
  for (const [text, cause, why] of BAD) {
    const d = design(text);
    const v = verdict(d);
    assert.equal(v?.cause, cause, `${text}: ${v?.cause} ${v?.text}`);
    assert.match(v!.text, why);
    const [a, b] = [fly(d), fly(d)];
    assert.deepEqual(a, b);
    // aus der Luft und von der Schiene
    for (const f of [a, fly(d, undefined, launchFromRamp(0))]) {
      if (['none', 'dry', 'weak'].includes(cause)) assert.ok(f.phase === 'empty' && f.pos.y <= 0, `${text}: fällt ins Wasser`);
      else assert.equal(hasFailed(f)?.cause, cause, text);
    }
  }
});

test('Triebwerk verkehrt herum: feuert in den Tank davor, richtig herum nicht', () => {
  const turned = design('nose-1 body-1 engine-1[r1] | fin-1@1.6');
  const v = verdict(turned);
  assert.equal(v?.cause, 'burn');
  assert.match(v!.text, /fired into the/);
  assert.ok(hasFailed(fly(turned)));
  assert.notEqual(verdict(design('nose-1 body-1 engine-1 | fin-1@1.6'))?.cause, 'burn');
});
test('Gegenüber montiert hebt sich der einseitige Zug auf', () => {
  const one = design('nose-1 body-1 body-1 body-1 engine-1 | boost-1[n1]@1.2 fin-1@3');
  const two = design('nose-1 body-1 body-1 body-1 engine-1 | boost-1[n1]@1.2 boost-1[n1,t180]@2.2 fin-1@3');
  assert.ok(legsOf(one)[0]!.tilt);
  assert.equal(legsOf(two)[0]!.tilt, undefined);
  assert.equal(verdict(two), null);
  // eine einzelne Flosse zieht zur Seite, fliegt aber
  const lone = legsOf(design('nose-1 ballast-1 body-1 body-1 engine-1 | wing-2@1.9 fin-1[n1]@2.3'))[0]!;
  assert.ok(lone.tilt && !lone.fault, lone.fault?.text);
});

test('Eine tote Stufe fällt ab, die nächste zündet trotzdem', () => {
  const d = design('nose-1 body-1 body-1 engine-1 split-1 body-1 | fin-1@2.1');
  assert.equal(verdict(d), null);
  const f = fly(d);
  assert.equal(f.leg, 1);
  assert.ok(f.flown > 500);
});

test('Ohne Ruder lenkt nichts, ohne Spitze bremst die flache Stirn', () => {
  const bare = legsOf(design('nose-1 ballast-1 ballast-1 body-1 engine-1 | wing-2@1.5'))[0]!;
  assert.equal(bare.agility, 0);
  const f = fly(design('nose-1 ballast-1 ballast-1 body-1 engine-1 | wing-2@1.5'), { x: 1, y: 1 });
  assert.ok(Object.values(f.pos).every(Number.isFinite) && Number.isFinite(f.roll) && Math.abs(f.yaw) < 0.4, `${f.yaw}`);
  const cut = remove(STARTER, { section: 0 }, true);
  assert.ok(statsOf(cut).speed < statsOf(STARTER).speed && statsOf(cut).damage === 0);
});

test('Hunderttausend wilde Griffe: kein Absturz, keine ungültige Zahl, immer lesbar', () => {
  const r = dice(77);
  const seen = new Set<string>();
  for (let i = 0; i < 9000; i++) {
    let d: Design = [];
    for (let k = 1 + Math.floor(r() * 11); k--;) {
      const id = ALL[Math.floor(r() * ALL.length)] as PartId;
      const spot = d.length && r() < 0.7 ? { section: Math.floor(r() * d.length) } : null;
      const what = r();
      if (what < 0.12 && spot) d = remove(d, spot, true);
      else if (what < 0.25 && spot && d[spot.section]!.fins.length) d = trimAt(d, { ...spot, fin: 0 }, { count: [1, 2, 3, 6][Math.floor(r() * 4)]!, turn: 15 * Math.floor(r() * 12) }) ?? d;
      else d = attach(d, id, spot)?.design ?? d;
    }
    if (!d.length) continue;
    assert.deepEqual(parseDesign(JSON.parse(JSON.stringify(d)), ALL), d, ids(d));
    const v = verdict(d);
    seen.add(v?.cause ?? 'ok');
    const s = statsOf(d);
    for (const x of [s.speed, s.range, s.damage, s.agility, s.wobble, s.soft]) assert.ok(Number.isFinite(x) && x >= 0, ids(d));
    if (i % 9 === 0) {
      const f = fly(d, { x: r() * 2 - 1, y: r() * 2 - 1 });
      assert.ok(Number.isFinite(f.pos.x + f.pos.y + f.pos.z + f.yaw + f.pitch), ids(d));
      assert.ok(f.pos.y <= 0 || hasFailed(f), `hängt in der Luft: ${ids(d)} | ${layout(d).fins.map((q) => q.id)}`);
    }
  }
  for (const c of ['burn', 'none', 'dry', 'tumble', 'ok']) assert.ok(seen.has(c), `${c} kam nie vor`);
});
