import test from 'node:test';
import assert from 'node:assert/strict';
import { FLAK_STOP, FORCE, GUNS, GUN_TYPES, HULL, newFlak, resetFlak, stepFlak, type Shell } from '../src/core/flak.ts';
import { SHIPS, type ShipId } from '../src/core/ships.ts';
import { STEP } from '../src/core/flight.ts';

const ship = { x: 0, z: 0, heading: 0.3 };
const quiet = { shot() {}, burst() {} };
/** wiederholbarer Zufall */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Anflug von 2400 m her; weave in rad/s. Liefert den Rest der Rakete. */
function approach(id: ShipId, speed: number, weave: number, seed: number) {
  const flak = newFlak(id);
  const rnd = seeded(seed);
  const pos = { x: 300, y: 260, z: 2400 };
  let yaw = Math.atan2(300, 2400);
  let nearest = Infinity;
  let shots = 0;
  for (let t = 0; pos.z > 60; t += STEP) {
    yaw += weave * Math.sin(t * 2.6) * STEP;
    const vel = { x: -Math.sin(yaw) * speed, y: -speed * 0.1, z: -Math.cos(yaw) * speed };
    pos.x += vel.x * STEP; pos.y += vel.y * STEP; pos.z += vel.z * STEP;
    stepFlak(flak, ship, { pos, vel }, STEP, rnd, {
      shot() { shots++; nearest = Math.min(nearest, Math.hypot(pos.x, pos.y, pos.z)); },
      burst() {}
    });
  }
  return { hull: flak.hull, shots, nearest };
}
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
const seeds = Array.from({ length: 30 }, (_, i) => i * 77 + 3);

test('nur Kriegsschiffe haben Geschütze', () => {
  assert.deepEqual(SHIPS.filter((s) => GUNS[s.id]).map((s) => s.id), ['patrol', 'corvette', 'frigate', 'cruiser', 'carrier', 'battleship']);
  // grössere Schiffe brauchen mehr Raketen, bewaffnete mindestens vier
  for (const [i, s] of SHIPS.entries()) assert.ok(s.missiles >= (GUNS[s.id] ? 4 : 3) && s.missiles >= (SHIPS[i - 1]?.missiles ?? 0), s.name);
  assert.equal(approach('trawler', 130, 0, 1).shots, 0);
});

test('geradeaus wird man getroffen, in Kurven kaum', () => {
  for (const id of ['patrol', 'corvette', 'frigate'] as const) {
    const straight = mean(seeds.map((s) => approach(id, 130, 0, s).hull));
    const turning = mean(seeds.map((s) => approach(id, 130, 0.6, s).hull));
    assert.ok(straight < 55, `${id} geradeaus ${straight}`);
    assert.ok(turning > 70 && turning > straight + 30, `${id} kurvt ${turning}`);
  }
});

test('Tempo allein rettet nicht: auch die schnellste Rakete muss kurven', () => {
  for (const speed of [120, 160, 205]) {
    const straight = mean(seeds.map((s) => approach('frigate', speed, 0, s).hull));
    const turning = mean(seeds.map((s) => approach('frigate', speed, 0.6, s).hull));
    assert.ok(straight < 65 && turning > straight + 25, `${speed} m/s: geradeaus ${straight}, kurvt ${turning}`);
  }
});

test('ein einzelner Treffer schiesst nie ab, auch nicht die schnellste Rakete', () => {
  for (const type of Object.values(GUN_TYPES)) assert.ok(type.damage * FORCE.most < HULL);
  for (const type of Object.values(GUN_TYPES)) assert.ok(type.damage * Math.ceil(type.salvo / type.aimed) < HULL * 0.7);
});

test('das letzte Stück ist frei von Feuer', () => {
  for (const speed of [110, 205]) {
    const { nearest, shots } = approach('frigate', speed, 0, 5);
    assert.ok(shots > 3);
    // Geschütze stehen bis 60 m neben der Schiffsmitte
    assert.ok(nearest > Math.max(FLAK_STOP.gap, FLAK_STOP.time * speed) - 60, `${nearest}`);
  }
});

test('ohne Ziel wird nicht geschossen, Granaten in der Luft gehen trotzdem hoch', () => {
  const flak = newFlak('corvette');
  const target = { pos: { x: 0, y: 150, z: 900 }, vel: { x: 0, y: 0, z: -130 } };
  let shots = 0;
  const bursts: [Shell, number][] = [];
  const on = { shot() { shots++; }, burst(s: Shell, d: number) { bursts.push([s, d]); } };
  for (let t = 0; t < 4 && flak.shells.length < 1; t += STEP) stepFlak(flak, ship, target, STEP, seeded(2), on);
  const fired = shots;
  assert.ok(fired > 0);
  for (let t = 0; t < 4; t += STEP) stepFlak(flak, ship, null, STEP, seeded(2), on);
  assert.equal(shots, fired);
  assert.equal(bursts.length, fired);
  assert.ok(bursts.every(([, d]) => d === 0));
  assert.equal(flak.hull, HULL);
  assert.ok(Math.abs(flak.guns[0]!.aim - flak.guns[0]!.def.rest) < 0.6);
});

test('neue Rakete ist wieder heil', () => {
  const flak = newFlak('patrol');
  flak.hull = 5;
  stepFlak(flak, ship, { pos: { x: 0, y: 100, z: 800 }, vel: { x: 0, y: 0, z: -100 } }, 5, seeded(4), quiet);
  resetFlak(flak);
  assert.equal(flak.hull, HULL);
  assert.equal(flak.shells.length, 0);
});
