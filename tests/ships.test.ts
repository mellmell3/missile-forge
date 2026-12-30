import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, BufferGeometry, Mesh, Object3D, Vector3 } from 'three';
import type { Emitter, Fx, Ship } from '../src/contracts.ts';
import { shipById, SHIPS, TRAFFIC, type ShipId } from '../src/core/ships.ts';
import { aimPoint } from '../src/core/damage.ts';
import { radarOf } from '../src/core/emcon.ts';
import { waveHeight } from '../src/core/waves.ts';
import { createShip } from '../src/models/ships.ts';
import { sinkTime } from '../src/models/ship-sink.ts';

/** Fx ohne Grafik: merkt sich, was läuft */
function fakeFx() {
  const live = new Set<Emitter>();
  const all: Emitter[] = [];
  const calls = { explosion: 0, debris: 0, sparks: 0, splash: 0 };
  const point = (p: Vector3): void => assert.ok(Number.isFinite(p.x + p.y + p.z), 'Ort ist keine Zahl');
  const fx = {
    explosion: (p: Vector3) => { point(p); calls.explosion++; },
    debris: (p: Vector3) => { point(p); calls.debris++; },
    sparks: (p: Vector3) => { point(p); calls.sparks++; },
    splash: (p: Vector3) => { point(p); calls.splash++; },
    emitter: () => {
      const e: Emitter = { position: new Vector3(), strength: 1, soot: 0, stop: () => { live.delete(e); } };
      live.add(e);
      all.push(e);
      return e;
    }
  } as unknown as Fx;
  return { fx, live, all, calls };
}

const meshes = (root: Object3D): Mesh[] => {
  const out: Mesh[] = [];
  root.traverse((o) => { if (o instanceof Mesh) out.push(o); });
  return out;
};
const triangles = (g: BufferGeometry): number => g.getIndex()!.count / 3;

/** Höchster sichtbarer Punkt über der Welle an seinem Ort. Jede Hälfte zeigt nur ihre Seite der Bruchstelle. */
function above(ship: Ship, cut: number, time: number): number {
  ship.group.updateMatrixWorld(true);
  const fore = ship.group.children[0]!.children[1]!;
  const p = new Vector3();
  let top = -Infinity;
  for (const mesh of meshes(ship.group)) {
    const isFore = mesh === fore || mesh.parent === fore;
    const pos = mesh.geometry.getAttribute('position');
    const cuts = mesh.geometry.getAttribute('aCut');
    for (let i = 0; i < pos.count; i += 2) {
      if (isFore ? cuts.getX(i) < cut - 2 : cuts.getX(i) > cut + 2) continue;
      p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      top = Math.max(top, p.y - waveHeight(p.x, p.z, time));
    }
  }
  return top;
}

/** Lässt ein Schiff sinken und prüft unterwegs den Verlauf */
function run(ship: Ship, id: ShipId, dt: number, fx: Fx, extra?: (t: number) => void): number {
  const limit = sinkTime(shipById(id).length) + 2;
  let last = 0;
  let t = 0;
  while (ship.sunk < 1 && t < limit) {
    t += dt;
    ship.place(20, -300, 0.7, t);
    ship.update(t, dt, fx);
    assert.ok(ship.sunk >= last, 'sunk läuft rückwärts');
    last = ship.sunk;
    extra?.(t);
  }
  assert.equal(ship.sunk, 1);
  return t;
}

for (const def of [...SHIPS, ...TRAFFIC]) {
  test(`${def.name}: Netz, Kästen und Höhe passen zusammen`, () => {
    const ship = createShip(def.id);
    const main = meshes(ship.group)[0]!.geometry;
    // die drei Grossen dürfen mehr, sie stehen allein im Bild
    assert.ok(triangles(main) <= (def.length > 150 ? 90_000 : 60_000), `${triangles(main)} Dreiecke`);
    const bounds = new Box3().setFromBufferAttribute(main.getAttribute('position') as never);
    assert.ok(Math.abs(bounds.max.x - bounds.min.x - def.length) < def.length * 0.06, `Länge ${bounds.max.x - bounds.min.x}`);
    // Rumpf so breit wie angegeben; Netze am Helideck, Reifen und Ausleger dürfen etwas überstehen
    const wide = Math.max(...ship.boxes.map((b) => b.max[2] - b.min[2]));
    assert.ok(Math.abs(wide - def.beam) < def.beam * 0.06, `Rumpf ${wide} statt ${def.beam}`);
    assert.ok(bounds.max.z - def.beam / 2 < 1.3 && -bounds.min.z - def.beam / 2 < 1.3, 'Anbauten stehen zu weit ab');
    assert.ok(Math.abs(bounds.max.y - ship.height) < 1e-3);
    assert.ok(ship.boxes.length >= 3 && ship.boxes.length <= 10);
    // was ein Suchkopf anfliegt, muss auch etwas sein, woran er zündet
    const gap = ({ x, y, z }: { x: number; y: number; z: number }) => Math.min(...ship.boxes.map((b) => Math.hypot(...[x, y, z].map((v, i) => Math.max(b.min[i]! - v, 0, v - b.max[i]!)))));
    const radar = radarOf(def.id);
    if (radar) assert.equal(gap(radar), 0, 'Radar steht neben dem Trefferkasten');
    for (const aim of [0, 1, 2, 3]) assert.ok(gap(aimPoint(def.id, aim)) < 1, `Ziel ${aim} liegt in der Luft: ${JSON.stringify(aimPoint(def.id, aim))}`);
    assert.ok(Math.min(...ship.boxes.map((b) => b.min[1])) <= -0.5);
    for (const b of ship.boxes) {
      for (let i = 0; i < 3; i++) assert.ok(b.max[i]! > b.min[i]!);
      assert.ok(b.min[0] >= bounds.min.x - 0.3 && b.max[0] <= bounds.max.x + 0.3, 'Kasten länger als das Schiff');
      assert.ok(b.min[2] >= bounds.min.z - 0.3 && b.max[2] <= bounds.max.z + 0.3, 'Kasten breiter als das Schiff');
    }
    for (const v of main.getAttribute('position').array) if (!Number.isFinite(v)) assert.fail('Netz enthält NaN');
    ship.dispose();
  });

  test(`${def.name}: schwimmt auf jeder Welle`, () => {
    const ship = createShip(def.id);
    const { fx } = fakeFx();
    const deck = new Vector3();
    for (let i = 0; i < 240; i++) {
      const [t, x, z, h] = [i * 1.37, i * 13, -i * 29, i * 0.41];
      ship.place(x, z, h, t);
      ship.update(t, 0.016, fx);
      ship.group.updateMatrixWorld(true);
      const hull = meshes(ship.group)[0]!;
      const freeboard = ship.boxes[0]!.max[1];
      deck.set(0, freeboard, 0).applyMatrix4(hull.matrixWorld);
      assert.ok(deck.y > waveHeight(deck.x, deck.z, t) + 0.05, `Deck unter Wasser bei ${i}`);
      assert.ok(Math.abs(ship.group.position.y) < 2.5);
      assert.equal(ship.group.rotation.y, h);
    }
    ship.dispose();
  });

  test(`${def.name}: brennt, bricht und ist am Ende ganz weg`, () => {
    const ship = createShip(def.id);
    const { fx, live, all, calls } = fakeFx();
    ship.place(20, -300, 0.7, 0);
    ship.hit(new Vector3(def.length * 0.1, 1, def.beam * 0.6), 0.5, fx);
    ship.hit(new Vector3(-def.length * 0.3, 2, def.beam * 0.6), 0.5, fx);
    for (let i = 0; i < 90; i++) ship.update(i / 60, 1 / 60, fx);
    assert.ok([...live].some((e) => e.strength > 0.3), 'nach Treffern muss es brennen');
    const count = live.size;
    ship.sink(new Vector3(def.length * 0.4, 1, def.beam * 0.5), fx);
    assert.ok(live.size > count);
    const parts = meshes(ship.group).length;
    ship.sink(new Vector3(0, 1, 0), fx);
    assert.equal(meshes(ship.group).length, parts, 'zweites sink() darf nichts tun');
    const took = run(ship, def.id, 1 / 60, fx);
    assert.ok(Math.abs(took - sinkTime(def.length)) < 0.1, `Dauer ${took}`);
    assert.equal(live.size, 0, 'alle Feuer müssen aus sein');
    assert.ok(all.every((e) => Number.isFinite(e.position.x + e.position.y + e.position.z + e.strength)));
    assert.ok(calls.explosion >= 1 && calls.splash > 3);
    ship.dispose();
  });
}

for (const def of [...SHIPS, ...TRAFFIC]) {
  test(`${def.name}: beide Hälften sind unter Wasser, bevor sie verschwinden`, () => {
    for (const k of [-0.25, 0, 0.25]) {
      const ship = createShip(def.id);
      const { fx } = fakeFx();
      ship.place(20, -300, 0.7, 0);
      ship.sink(new Vector3(k * def.length, 1, def.beam / 2), fx);
      let late = 0;
      run(ship, def.id, 1 / 60, fx, (t) => { if (ship.sunk > 0.985 && ship.sunk < 1) late = above(ship, k * def.length, t); });
      assert.ok(late < -0.4, `Bruch bei ${k}: ${late}`);
      ship.dispose();
    }
  });
}

test('das Radar bleibt beim Bruch auf seiner Hälfte', () => {
  for (const id of ['patrol', 'corvette', 'frigate'] as const) {
    const ship = createShip(id);
    const radar = meshes(ship.group).find((m) => m.position.y > 1)!;
    const cuts = radar.geometry.getAttribute('aCut');
    for (let i = 0; i < cuts.count; i++) assert.ok(Math.abs(cuts.getX(i) - radar.position.x) < 1e-3);
    ship.dispose();
  }
});

test('sinken ohne Treffer, mit Rucklern und Treffern unterwegs', () => {
  for (const id of ['dinghy', 'trawler', 'frigate'] as const) {
    const ship = createShip(id);
    const { fx, live } = fakeFx();
    ship.place(20, -300, 0.7, 0);
    ship.sink(new Vector3(-999, 50, 0), fx);
    let n = 0;
    run(ship, id, 0.1, fx, () => { if (n++ % 9 === 4) ship.hit(new Vector3(0, 1, 2), 1, fx); });
    ship.hit(new Vector3(0, 1, 2), 1, fx);
    ship.update(99, 0.5, fx);
    assert.equal(live.size, 0);
    ship.dispose();
  }
});

test('dispose gibt Netze frei und löscht Feuer', () => {
  const ship = createShip('patrol');
  const { fx, live } = fakeFx();
  ship.place(0, 0, 0, 0);
  ship.hit(new Vector3(0, 2, 4), 0.6, fx);
  ship.sink(new Vector3(0, 2, 4), fx);
  const open = new Set(meshes(ship.group).map((m) => m.geometry));
  for (const g of open) g.addEventListener('dispose', () => open.delete(g));
  ship.dispose();
  assert.equal(open.size, 0);
  assert.equal(live.size, 0);
});
