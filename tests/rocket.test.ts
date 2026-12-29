import assert from 'node:assert/strict';
import { test } from 'node:test';
import { altitude, arrived, autopilot, circle, circular, cut, drop, dry, EARTH, guide, ignite, impactOf, massOf, onPad, orbitOf, reserve, spent, STEP, stepAscent, type Ascent, type Orbit, type Vehicle } from '../src/core/ascent.ts';
import { design, ROCKETS } from '../src/core/blueprint.ts';
import { insert, partsIn, stagesOf } from '../src/core/design.ts';
import { onBench, PARTS, partById, SHELVES, partsOf } from '../src/core/parts.ts';
import { courseOf, figuresOf, goalOf, needFor, payloadOf, rocketMissing, rocketReport, vehicleOf } from '../src/core/rocket.ts';
import { ageAll, deploy, isSat, LIFE_MAX, parseSats, passOf, placed, SERVICE, withSats, type Sat } from '../src/core/satellites.ts';
import { groundOf, SITES, siteById, spinOf, type Site } from '../src/core/sites.ts';
import { BASIC_GEAR } from '../src/core/watch.ts';

const near = (a: number, b: number, off: number, text = '') => assert.ok(Math.abs(a - b) <= off, `${text} ${a} statt ${b}`);
const CAPE = siteById('cape');
const SPIN_CAPE = spinOf(CAPE);

/** Ganzer Aufstieg; hand = sieht nur alle 0.4 s hin, drückt ganz oder gar nicht, trennt zu spät */
function climbOut(text: string, hand = false, site: Site = CAPE): { a: Ascent; v: Vehicle } {
  const v = vehicleOf(design(text))!;
  const load = payloadOf(design(text))!;
  const target = goalOf(load, site);
  const a = onPad(v, spinOf(site, courseOf(load, site)));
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
  for (const { name, text, site: id = 'cape' } of ROCKETS) {
    const d = design(text);
    const site = siteById(id);
    const goal = goalOf(payloadOf(d)!, site);
    assert.equal(d.length, text.split('|')[0]!.trim().split(/\s+/).length, name);
    if (text.includes('|')) assert.ok(d.some((s) => s.fins.length), `${name}: Booster sitzt`);
    assert.deepEqual(rocketReport(d, site), [], name);
    assert.ok(partsIn(d).every((id) => onBench(partById(id)!, true)), name);
    for (const hand of [false, true]) {
      const { a, v } = climbOut(text, hand, site);
      const label = `${name} ${hand ? 'von Hand' : 'automatisch'}`;
      // Feststoff ist nach dem Abschalten weg: Da zählt, wie früh sie fertig war
      const spare = v.stages.at(-1)!.solid ? figuresOf(d, site)!.dv - figuresOf(d, site)!.need : reserve(v, a);
      assert.ok(spare > 100, `${label}: Reserve ${spare}`);
      assert.ok(!a.end && a.t < 700, `${label}: ${a.end} ${a.t} s`);
      if (goal.range) {
        near(impactOf(a)!.angle, goal.range, 0.003, label);
        continue;
      }
      const o = orbitOf(a);
      assert.ok(o.peri > 140_000 && o.apo < goal.far * 1.6, `${label}: ${o.peri / 1000} × ${o.apo / 1000} km`);
      const { id: load } = payloadOf(d)!;
      // die Mondsonde bleibt nicht in der Bahn, sie muss nur hoch genug kommen
      if (load === 'moon-1') assert.ok(!hand || o.apo > goal.far * 0.93, `${label}: ${o.apo / 1e6} Mm`);
      else if (load !== 'cap-2') assert.equal(placed(load, o, site.id), 'good', label);
    }
  }
});

test('Startplätze: jeder Satellit kommt von seinem besten Platz hoch, der Pol kostet Schwung', () => {
  assert.ok(spinOf(siteById('sea')) > SPIN_CAPE && Math.abs(spinOf(siteById('west'))) < 1);
  const polar = figuresOf(design(ROCKETS[2]!.text), siteById('west'))!;
  const east = figuresOf(design(ROCKETS[2]!.text))!;
  near(polar.need - east.need, SPIN_CAPE, 12);
  const ferret = design(ROCKETS.find((r) => r.name === 'Nightjar')!.text);
  assert.equal(rocketMissing(ferret), 'Only from Point Ardent');
  assert.equal(rocketMissing(design('sat-3 tank-2 bell-5 ring-1 tank-2 tank-2 bell-3 | strap-2[n4]@5')), 'Too heavy for the site');
  // jeder Satellit hat einen Entwurf im Ordner
  for (const p of PARTS) if (isSat(p.id) || p.id === 'cap-1' || p.id === 'moon-1') assert.ok(ROCKETS.some((r) => r.text.startsWith(p.id)), p.id);
  for (const { best, only } of Object.values(SERVICE)) assert.ok(!best || !only);
});

test('Bodenspur: Start am Turm, nach Osten, über den Pol, Testflüge enden im offenen Meer', () => {
  for (const s of SITES) {
    const [lon, lat] = groundOf(s, s, 0, 0);
    near((lon * Math.PI) / 180, s.lon, 1e-9);
    near((lat * Math.PI) / 180, s.lat, 1e-9);
  }
  const [cape, west, sea] = SITES as [Site, Site, Site];
  // ein Viertel weiter östlich liegt der Äquator
  near(groundOf(cape, cape, Math.PI / 2, 0)[1], 0, 1e-9);
  near(groundOf(cape, cape, Math.PI / 2, 0)[0], 9.5, 1e-6);
  // die Erde dreht sich unter der Bahn nach Osten weg
  near(groundOf(sea, sea, 0, 3600)[0], -154 - 15.04, 0.01);
  assert.ok(groundOf(west, west, 1, 0)[1] < -20 && groundOf(west, west, (124.6 * Math.PI) / 180, 0)[1] < -89.9);
  // Kasten im Meer um jedes Zielgebiet
  const boxes = { cape: [-40, -25, -15, 5], west: [160, 178, 2, 18], sea: [-112, -92, -25, -8] } as const;
  for (const s of SITES) {
    const t = 2000;
    const [lon, lat] = groundOf(s, s.test, s.test.range + (spinOf(s, s.test) / EARTH) * t, t);
    const [w, e, so, n] = boxes[s.id];
    assert.ok(lon > w && lon < e && lat > so && lat < n, `${s.id}: ${lon} ${lat}`);
  }
});

test('Einschlagpunkt: vorausgerechnet wie geflogen', () => {
  const { a } = climbOut(ROCKETS.find((r) => r.text.startsWith('cap-1'))!.text);
  const guess = impactOf(a)!;
  // ohne Luft und Schub weiterfliegen, bis sie den Boden trifft
  let { x, y, vx, vy } = a;
  let t = 0;
  for (const h = 0.1; Math.hypot(x, y) > EARTH; t += h) {
    const k = -3.986004418e14 / Math.hypot(x, y) ** 3;
    vx += k * x * h;
    vy += k * y * h;
    x += vx * h;
    y += vy * h;
  }
  near(t, guess.time, 2, 'Zeit');
  near(Math.atan2(x, y) - a.spin * (a.t + t), guess.angle, 0.002, 'Winkel');
  assert.equal(impactOf({ ...a, x: 0, y: EARTH + 300_000, vx: circular(300_000), vy: 0 }), null);
});

test('Zu schwache Raketen scheitern sauber', () => {
  const heavy = design('sat-3 tank-2 tank-2 bell-1');
  assert.equal(rocketMissing(heavy), null, 'fliegen darf man sie trotzdem');
  assert.ok(rocketReport(heavy).some((i) => i.text === 'Too heavy to lift off' && i.level === 'stop'));
  const v = vehicleOf(heavy)!;
  const a = onPad(v, SPIN_CAPE);
  ignite(a);
  for (let i = 0; i < 5 / STEP; i++) stepAscent(a, v, 0);
  assert.ok(a.held && !a.end && Math.abs(altitude(a)) < 1, 'steht noch auf dem Startplatz');
  for (let i = 0; i < 30 / STEP; i++) stepAscent(a, v, 0);
  assert.equal(a.end, 'pad');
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
  const a = onPad(v, SPIN_CAPE);
  ignite(a);
  for (let i = 0; !a.end && i < 120 / STEP; i++) stepAscent(a, v, a.t > 45 ? -1 : 0);
  assert.equal(a.end, 'broke');
});

test('Stufen: Trennen wirft Gewicht ab, Booster zuerst', () => {
  const v = vehicleOf(design(ROCKETS[1]!.text))!;
  const a = onPad(v, SPIN_CAPE);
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
  for (const { text, site = 'cape' } of ROCKETS) {
    const f = figuresOf(design(text), siteById(site))!;
    near(f.burns.reduce((n, b) => n + b.dv, 0), f.dv, 1);
    assert.ok(f.dv > f.need, text);
  }
  const small = figuresOf(design('sat-1 tank-1[s-3] bell-4 ring-1 tank-1 bell-1'))!;
  const more = figuresOf(design('sat-1 tank-1[s-3] bell-4 ring-1 tank-1[s2] bell-1'))!;
  assert.ok(more.dv > small.dv && more.push < small.push);
  assert.ok(needFor(circle(300_000)) > needFor(circle(200_000)) && needFor({ low: 220_000, far: 8e6, range: 0 }) > needFor(circle(220_000)) + 1000);
  // grössere Solarflügel wiegen etwas
  assert.ok(figuresOf(design('sat-2[e2] tank-1 bell-1'))!.payload > figuresOf(design('sat-2 tank-1 bell-1'))!.payload);
  // Wasserstoff: leichter Treibstoff im gleichen Tank
  const cold = figuresOf(design('sat-1 tank-1 bell-5'))!;
  const warm = figuresOf(design('sat-1 tank-1 bell-4'))!;
  assert.ok(cold.mass < warm.mass * 0.6);
});

test('Bericht nennt, was fehlt', () => {
  assert.equal(rocketMissing([]), 'Nothing on the bench');
  const says = (text: string) => rocketReport(design(text))[0]!.text;
  assert.equal(says('tank-1 bell-1'), 'No payload');
  assert.equal(says('sat-1 tank-1'), 'No engine');
  assert.equal(says('sat-1 bell-1'), 'No fuel for the engine');
  assert.equal(says('sat-1 tank-1 bell-4 ring-1 tank-1'), 'Stage 1: no engine');
  // alles nur Rat: starten darf man das trotzdem
  for (const text of ['tank-1 bell-1', 'sat-1 tank-1', 'sat-1 bell-1']) assert.equal(rocketMissing(design(text)), null);
  assert.equal(stagesOf(design(ROCKETS[0]!.text)).length, 2);
});

test('Regale: Kampf- und Raumteile sind getrennt', () => {
  for (const shelf of SHELVES) {
    assert.ok(partsOf(shelf).every((p) => !p.space));
    assert.ok(partsOf(shelf, true).length && partsOf(shelf, true).every((p) => p.space || p.both), shelf);
  }
  assert.equal(new Set(SHELVES.flatMap((s) => [...partsOf(s), ...partsOf(s, true)])).size, PARTS.length);
  assert.deepEqual(PARTS.filter((p) => p.both).map((p) => p.id), ['line-1', 'strut-1']);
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
  // vom besten Platz und mit grossen Flügeln länger, aber nie endlos
  const base = deploy([], 'sat-2', orbit(290, 310)).left;
  assert.equal(deploy([], 'sat-2', orbit(290, 310), 'west').left, base + 2);
  assert.equal(deploy([], 'sat-2', orbit(290, 310), 'west', 1).left, base + 4);
  assert.equal(deploy([], 'sat-2', orbit(290, 310), 'west', 2).left, Math.min(LIFE_MAX, base + 6));
  assert.equal(placed('sat-5', orbit(220, 400), 'sea'), 'off');
  assert.equal(placed('sat-5', orbit(220, 8100), 'sea'), 'good');
  // alles zusammen: schnellere Antwort, mehr Vorwarnung, jeder Radar sofort erkannt
  const every: Sat[] = (Object.keys(SERVICE) as Sat['id'][]).map((id) => ({ id, apo: 300, peri: 290, left: 3 }));
  const best = withSats(BASIC_GEAR, every);
  assert.deepEqual([best.link, best.early, best.esm, best.recon], [0.5, 6, 1, 4]);
  assert.ok(best.aim > BASIC_GEAR.aim);
  assert.deepEqual(parseSats([{ id: 'sat-9' }, null, { id: 'sat-1', apo: -4, peri: 2, left: 1 }]), []);
});
