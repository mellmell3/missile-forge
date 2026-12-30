import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, Object3D, Vector3 } from 'three';
import type { Emitter, Fx } from '../src/contracts.ts';
import { rankOf } from '../src/core/career.ts';
import { aimPoint, newDamage, planOf, punch, record, stepDamage, zoneAt, zoneName } from '../src/core/damage.ts';
import { GUARDS } from '../src/core/escort.ts';
import { GUNS } from '../src/core/flak.ts';
import { radarOf } from '../src/core/emcon.ts';
import { newMission } from '../src/core/mission.ts';
import { hitsFor } from '../src/core/mission.ts';
import { RACKS } from '../src/core/sam.ts';
import { countKill, isUnlocked, newSave, parseSave, TROPHIES } from '../src/core/save.ts';
import { isLand, LAND, shipById, SHIPS, TARGETS, type LandId } from '../src/core/ships.ts';
import { EXTENT, groundAt, levelOf, SHORES } from '../src/core/shore.ts';
import { createFort } from '../src/models/land.ts';
import { createCoast } from '../src/models/shore.ts';

const IDS = LAND.map((s) => s.id);
function fakeFx() {
  const live = new Set<Emitter>();
  const calls = { explosion: 0, debris: 0 };
  const fx = {
    explosion: () => { calls.explosion++; }, debris: () => { calls.debris++; }, sparks: () => {}, splash: () => {},
    emitter: () => {
      const e: Emitter = { position: new Vector3(), strength: 1, soot: 0, stop: () => { live.delete(e); } };
      live.add(e);
      return e;
    }
  } as unknown as Fx;
  return { fx, live, calls };
}
const meshes = (root: Object3D): Mesh[] => {
  const out: Mesh[] = [];
  root.traverse((o) => { if (o instanceof Mesh) out.push(o); });
  return out;
};

test('Bauplätze sind eben und liegen an Land, davor ist tiefes Wasser', () => {
  for (const id of IDS) {
    const { spots, level, room } = SHORES[id];
    for (const p of spots) for (let a = 0; a < 6.28; a += 0.4) for (const r of [0, room * 0.5, room - 1]) {
      const [x, z] = [p.x + Math.cos(a) * r, p.z + Math.sin(a) * r];
      // die Kaimauer endet im Wasser
      if (id === 'base' && z > SHORES.base.quay!.z) continue;
      assert.ok(Math.abs(groundAt(id, x, z) - level) < 0.02, `${id} ${x.toFixed(0)}/${z.toFixed(0)}: ${groundAt(id, x, z)}`);
    }
    for (let x = -EXTENT.x; x <= EXTENT.x; x += 40) {
      assert.ok(groundAt(id, x, EXTENT.front) < -4 && groundAt(id, x, EXTENT.back) < -4, `${id}: Rand bei ${x}`);
    }
    for (const z of [EXTENT.back, -500, 0, EXTENT.front]) for (const s of [-1, 1]) assert.ok(groundAt(id, s * EXTENT.x, z) < -2.5, `${id}: Seite ${s} bei ${z}`);
    // hinter dem Ziel steigt es an, der Anflug bleibt frei
    assert.ok(Math.max(...[-600, -400, 0, 400, 600].map((x) => groundAt(id, x, -600))) > 40);
    for (const p of spots) for (let d = 60; d < 500; d += 10) assert.ok(groundAt(id, p.x, p.z + d) < level + d * 0.12 + 1, `${id}: Hügel im Anflug bei ${d}`);
  }
});

test('Schiffe im Hafen haben Wasser unter dem Kiel', () => {
  const [home] = SHORES.base.spots;
  for (const g of GUARDS.base!) {
    const { length, beam } = shipById(g.id);
    for (const dx of [-0.5, 0, 0.5]) for (const dz of [-0.5, 0.5]) assert.ok(groundAt('base', home!.x + g.ahead + dx * length, home!.z + g.side + dz * beam) < -4, g.id);
  }
});

test('Das Bild der Küste stimmt mit dem Boden überein', () => {
  for (const id of IDS) {
    const coast = createCoast(id);
    const pos = meshes(coast.group)[0]!.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i += 97) assert.ok(Math.abs(pos.getY(i) - groundAt(id, pos.getX(i), pos.getZ(i))) < 0.01);
    coast.dispose();
  }
});

test('Anlagen: Geschütze, Kästen und Zonen sitzen auf den Gebäuden', () => {
  for (const id of IDS) {
    const fort = createFort(id);
    const gap = (p: { x: number; y: number; z: number }) => Math.min(...fort.boxes.map((b) => Math.hypot(...[p.x, p.y, p.z].map((v, i) => Math.max(b.min[i]! - v, 0, v - b.max[i]!)))));
    const radar = radarOf(id);
    if (radar) assert.equal(gap(radar), 0, 'Radar steht neben dem Trefferkasten');
    for (const aim of [0, 1, 2, 3]) assert.ok(gap(aimPoint(id, aim)) < 1, `Ziel ${aim} liegt in der Luft`);
    fort.place(0, 0, 0, 0);
    const level = levelOf(id);
    const tris = meshes(fort.group).reduce((n, m) => n + (m.geometry.getIndex()?.count ?? 0) / 3, 0);
    assert.ok(tris < 160_000, `${id}: ${tris} Dreiecke`);
    for (const m of meshes(fort.group)) for (const v of m.geometry.getAttribute('position').array) if (!Number.isFinite(v)) assert.fail(`${id}: NaN`);
    assert.ok(fort.height > level + 8 && fort.height < level + 45);
    GUNS[id]!.forEach((g, i) => {
      fort.aimGun(i, g.rest, 0.06);
      const tip = fort.muzzle(i, new Vector3());
      assert.ok(Math.abs(tip.x - (g.x + Math.cos(g.rest) * g.barrel)) < 0.6 && Math.abs(tip.z - (g.z - Math.sin(g.rest) * g.barrel)) < 0.6 && Math.abs(tip.y - g.y) < 1.2, `${id} Geschütz ${i}: ${tip.toArray().map((n) => n.toFixed(1))}`);
      assert.equal(zoneAt(id, g.x, level + 2, g.z), 'gun');
    });
    assert.ok(Math.max(...fort.boxes.map((b) => b.max[2])) < shipById(id).beam / 2 + 25);
    for (const [zone, a] of Object.entries(planOf(id))) {
      const mid = (a.x0 + a.x1) / 2;
      assert.ok(fort.boxes.some((b) => b.min[0] <= mid && b.max[0] >= mid && b.max[1] > a.y0 && b.min[1] < a.y1), `${id} ${zone}`);
    }
    for (const r of RACKS[id]?.from ?? []) assert.ok(r[1] > level && r[1] < level + 6);
    fort.dispose();
  }
});

test('Einsturz: Trümmer statt Gebäude, danach bleibt es liegen und brennt; Attrappen rauchen nur', () => {
  for (const id of IDS) for (const mock of id === 'base' ? [0 as const] : ([0, 1, 2] as const)) {
    const fort = createFort(id, mock);
    const { fx, calls, live } = fakeFx();
    fort.place(10, -20, 0, 0);
    fort.sink(new Vector3(0, levelOf(id) + 3, 5), fx);
    for (let t = 0; t < 20; t += 1 / 30) fort.update(t, 1 / 30, fx);
    assert.equal(fort.sunk, 1);
    assert.equal(calls.explosion > 1, !mock);
    assert.ok(calls.debris > 0);
    assert.equal([...live].some((e) => e.strength > 0.3), !mock, `${id} ${mock}`);
    fort.dispose();
    assert.equal(live.size, 0);
  }
});

test('Schäden an Land: kein Wasser, kein Kentern, aber ohne Strom kein Radar', () => {
  for (const id of IDS) {
    const plan = planOf(id);
    const at = (z: 'engine' | 'magazine') => ({ x: (plan[z]!.x0 + plan[z]!.x1) / 2, y: plan[z]!.y0 + 2, z: 0 });
    const d = newDamage();
    assert.equal(record(d, id, { x: 0, y: levelOf(id) + 0.2, z: 0 }, 100).zone !== 'waterline', true);
    assert.equal(record(d, id, at('engine'), 100, 0, { effect: 'pierce' }).zone, 'engine');
    assert.ok(d.dark && d.way === 1);
    const before = d.flood;
    record(d, id, at('magazine'), 100, 0, { effect: 'pierce' });
    assert.ok(d.flood > before, 'Treibstoff brennt weiter');
    assert.ok(stepDamage(d, id, 1) > 0);
    assert.ok(!/water|bridge/i.test(['hull', 'gun', 'bridge', 'engine', 'magazine'].map((z) => zoneName(id, z as 'hull')).join()));
  }
  assert.ok(punch({ damage: 100 }, shipById('bunker')) < 60 && punch({ damage: 100, effect: 'pierce' }, shipById('bunker')) === 100);
});

test('Landziele sind mit der Rakete des jeweiligen Schiffs zu schaffen', () => {
  for (const s of LAND) assert.ok(hitsFor(s.hp, 560) <= s.missiles, `${s.id}: ${hitsFor(s.hp, 560)}`);
  assert.equal(newMission(shipById('station')).left, 4);
});

test('Freischalten, Speichern und Rang: eigene Reihe, die Schiffe merken nichts davon', () => {
  const save = newSave();
  for (const s of LAND) assert.equal(isUnlocked(save, s.id), false);
  save.sunk.patrol = 1;
  assert.deepEqual(IDS.filter((id) => isUnlocked(save, id)), ['station']);
  const rank = rankOf(save);
  save.sunk.station = 3;
  countKill(save, 'station');
  save.target = 'station';
  const back = parseSave(JSON.stringify(save));
  assert.equal(back.sunk.station, 3);
  assert.equal(back.target, 'station');
  assert.equal(back.kills.station, 3);
  assert.equal(rankOf(back), rank);
  // Schiffe schalten sich nur an Schiffen frei
  assert.equal(isUnlocked(back, 'frigate'), false);
  assert.equal(TROPHIES.length, 16);
  assert.equal(TARGETS.length, SHIPS.length + LAND.length);
  assert.ok(isLand('base') && !isLand('carrier') && !isLand('toString' as LandId));
});
