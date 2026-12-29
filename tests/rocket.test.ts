import assert from 'node:assert/strict';
import { test } from 'node:test';
import { altitude, arrived, autopilot, circular, cut, drop, dry, EARTH, guide, ignite, massOf, onPad, orbitOf, reserve, spent, STEP, stepAscent, type Ascent, type Orbit, type Vehicle } from '../src/core/ascent.ts';
import { design, ROCKETS } from '../src/core/blueprint.ts';
import { insert, partsIn, stagesOf } from '../src/core/design.ts';
import { PARTS, partById, SHELVES, partsOf } from '../src/core/parts.ts';
import { figuresOf, needFor, PAD_LATITUDE, payloadOf, rocketMissing, rocketReport, vehicleOf } from '../src/core/rocket.ts';
import { ageAll, deploy, parseSats, passOf, withSats, type Sat } from '../src/core/satellites.ts';
import { BASIC_GEAR } from '../src/core/watch.ts';

const near = (a: number, b: number, off: number, text = '') => assert.ok(Math.abs(a - b) <= off, `${text} ${a} statt ${b}`);
const goal = (text: string) => payloadOf(design(text))!.orbit! * 1000;

/** Ganzer Aufstieg; hand = sieht nur alle 0.4 s hin, drückt ganz oder gar nicht, trennt zu spät */
function climbOut(text: string, hand = false): { a: Ascent; v: Vehicle } {
  const v = vehicleOf(design(text))!;
  const target = goal(text);
  const a = onPad(v, PAD_LATITUDE);
  ignite(a);
  let key = 0;
  let late = 0;
  for (let i = 0; !a.end && !dry(a) && a.burning && i < 3000 / STEP; i++) {
    if (hand) {
      const off = guide(a, v, target) - a.pitch;
      if (i % 8 === 0) key = Math.abs(off) < 0.05 ? 0 : Math.sign(off);
      late = spent(a) ? late + STEP : 0;
      if (late > 2) late = Number(!drop(v, a)) * 0;
      if (arrived(a, target)) cut(a);
      stepAscent(a, v, key);
    } else stepAscent(a, v, autopilot(a, v, target));
  }
  return { a, v };
}

test('Bahn: Kreis, Ellipse und Flucht stimmen mit der Rechnung von Hand', () => {
  const h = 400_000;
  const speed = circular(h);
  // √(3.986e14 / 6.771e6)
  near(speed, 7_672.6, 1, 'Kreistempo');
  const round = orbitOf({ x: 0, y: EARTH + h, vx: speed, vy: 0 });
  near(round.apo, h, 5);
  near(round.peri, h, 5);
  near(round.period / 60, 92.4, 0.1, 'Umlauf in Minuten');
  const low = orbitOf({ x: 0, y: EARTH + h, vx: speed - 100, vy: 0 });
  near(low.apo, h, 5);
  assert.ok(low.peri < 60_000 && low.peri > 40_000, String(low.peri));
  assert.equal(orbitOf({ x: 0, y: EARTH + h, vx: speed * 1.5, vy: 0 }).apo, Infinity);
});

test('Ohne Schub bleibt die Bahn erhalten', () => {
  const v = vehicleOf(design(ROCKETS[0]!.text))!;
  const a = { ...onPad(v, 0), x: 0, y: EARTH + 300_000, vx: circular(300_000), vy: 0, held: false, stage: 1, fuel: [0, 0] };
  for (let i = 0; i < 5400 / STEP; i++) stepAscent(a, v, 0);
  near(altitude(a), 300_000, 400, 'Höhe nach einem Umlauf');
});

test('Mitgelieferte Raketen: gültig, ohne Mängel, in der Umlaufbahn von Hand und automatisch', () => {
  for (const { name, text } of ROCKETS) {
    const d = design(text);
    assert.equal(d.length, text.split('|')[0]!.trim().split(/\s+/).length, name);
    if (text.includes('|')) assert.ok(d.some((s) => s.fins.length), `${name}: Booster sitzt`);
    assert.deepEqual(rocketReport(d), [], name);
    assert.ok(partsIn(d).every((id) => partById(id)!.space), name);
    for (const hand of [false, true]) {
      const { a, v } = climbOut(text, hand);
      const { peri, apo } = orbitOf(a);
      assert.ok(!a.end && peri > 140_000 && apo < goal(text) * 1.6, `${name} ${hand ? 'von Hand' : 'automatisch'}: ${a.end} ${peri / 1000} × ${apo / 1000} km`);
      assert.ok(reserve(v, a) > 100, `${name}: Reserve`);
      assert.ok(a.t < 700, `${name}: ${a.t} s`);
    }
  }
});

test('Zu schwache Raketen scheitern sauber', () => {
  const heavy = design('sat-3 tank-2 tank-2 bell-1');
  assert.equal(rocketMissing(heavy), 'Too heavy to lift off');
  const v = vehicleOf(heavy)!;
  const a = onPad(v, PAD_LATITUDE);
  ignite(a);
  for (let i = 0; i < 30 / STEP; i++) stepAscent(a, v, 0);
  assert.ok(a.held && Math.abs(altitude(a)) < 1, 'steht noch auf dem Startplatz');
  const single = 'sat-1 tank-1 bell-1';
  assert.ok(rocketReport(design(single)).some((i) => i.text === 'Not enough delta-v for orbit'));
  const hop = climbOut(single).a;
  assert.ok(orbitOf(hop).peri < 0);
  // und kommt wieder herunter
  const u = vehicleOf(design(single))!;
  for (let i = 0; !hop.end && i < 4000 / STEP; i++) stepAscent(hop, u, 0);
  assert.ok(hop.end, 'Flug endet');
});

test('Quer im Wind bricht sie', () => {
  const v = vehicleOf(design(ROCKETS[0]!.text))!;
  const a = onPad(v, PAD_LATITUDE);
  ignite(a);
  for (let i = 0; !a.end && i < 120 / STEP; i++) stepAscent(a, v, a.t > 45 ? -1 : 0);
  assert.equal(a.end, 'broke');
});

test('Stufen: Trennen wirft Gewicht ab, Booster zuerst', () => {
  const v = vehicleOf(design(ROCKETS[1]!.text))!;
  const a = onPad(v, PAD_LATITUDE);
  ignite(a);
  for (let i = 0; i < 10 / STEP; i++) stepAscent(a, v, 0);
  const full = massOf(v, a);
  assert.equal(drop(v, a), 'side');
  const bare = massOf(v, a);
  assert.ok(bare < full);
  assert.equal(drop(v, a), 'stage');
  assert.ok(massOf(v, a) < bare);
  assert.equal(drop(v, a), null);
});

test('Zahlen der Werkstatt: Stufen zählen zusammen, mehr Treibstoff bringt mehr', () => {
  for (const { text } of ROCKETS) {
    const f = figuresOf(design(text))!;
    near(f.burns.reduce((n, b) => n + b.dv, 0), f.dv, 1);
    assert.ok(f.dv > f.need, text);
  }
  const small = figuresOf(design('sat-1 tank-1[s-3] bell-4 ring-1 tank-1 bell-1'))!;
  const more = figuresOf(design('sat-1 tank-1[s-3] bell-4 ring-1 tank-1[s2] bell-1'))!;
  assert.ok(more.dv > small.dv && more.push < small.push);
  assert.ok(needFor(300) > needFor(200));
  // Wasserstoff: leichter Treibstoff im gleichen Tank
  const cold = figuresOf(design('sat-1 tank-1 bell-5'))!;
  const warm = figuresOf(design('sat-1 tank-1 bell-4'))!;
  assert.ok(cold.mass < warm.mass * 0.6);
});

test('Bericht nennt, was fehlt', () => {
  assert.equal(rocketMissing([]), 'No payload');
  assert.equal(rocketMissing(design('sat-1 tank-1')), 'No engine');
  assert.equal(rocketMissing(design('sat-1 bell-1')), 'No tank');
  assert.equal(rocketMissing(design('sat-1 tank-1 bell-4 ring-1 tank-1')), 'Stage 1: no engine');
  assert.equal(stagesOf(design(ROCKETS[0]!.text)).length, 2);
});

test('Regale: Kampf- und Raumteile sind getrennt', () => {
  for (const shelf of SHELVES) {
    assert.ok(partsOf(shelf).every((p) => !p.space));
    assert.ok(partsOf(shelf, true).length && partsOf(shelf, true).every((p) => p.space), shelf);
  }
  assert.equal(SHELVES.flatMap((s) => [...partsOf(s), ...partsOf(s, true)]).length, PARTS.length);
  assert.ok(insert(design(ROCKETS[0]!.text), 'tank-1'));
});

test('Satelliten: Überflug liegt in der Wache, Ausrüstung wächst, Fehlplatzierte halten halb so lang', () => {
  const orbit = (peri: number, apo: number): Orbit => ({ peri: peri * 1000, apo: apo * 1000 }) as Orbit;
  for (const start of [0, 8, 20]) for (const apo of [150, 300, 900]) {
    const m = passOf({ id: 'sat-2', apo, peri: 145, left: 3 }, start);
    assert.ok(Number.isInteger(m) && m >= 0 && m < 240, `${start}/${apo}: ${m}`);
  }
  const sats: Sat[] = [];
  assert.equal(deploy(sats, 'sat-2', orbit(290, 310)).left, 8);
  assert.equal(deploy(sats, 'sat-3', orbit(150, 900)).left, 1);
  const gear = withSats(BASIC_GEAR, sats);
  assert.equal(gear.strikes, BASIC_GEAR.strikes + 1);
  assert.equal(gear.recon, 4);
  // ein schlechterer Nachfolger ersetzt den guten nicht
  deploy(sats, 'sat-2', orbit(145, 150));
  assert.equal(sats.find((s) => s.id === 'sat-2')!.left, 8);
  assert.deepEqual(ageAll(sats).map((s) => s.id), ['sat-3']);
  assert.deepEqual(parseSats(JSON.parse(JSON.stringify(sats))), sats);
  assert.deepEqual(parseSats([{ id: 'sat-9' }, null, { id: 'sat-1', apo: -4, peri: 2, left: 1 }]), []);
});
