import assert from 'node:assert/strict';
import { test } from 'node:test';
import { statsOf } from '../src/core/design.ts';
import { launch, LAUNCH_ALTITUDE, STEP, stepFlight, type Flight } from '../src/core/flight.ts';
import { fooledBy, LURE_RANGE, newLures, stepLures, type Bait } from '../src/core/lures.ts';
import { homing } from '../src/core/seeker.ts';
import { shipById, type ShipId } from '../src/core/ships.ts';
import { design } from '../src/core/blueprint.ts';

/** fliegt ohne Schwerkraftrechnung gegen ein ruhendes Schiff; gibt den kleinsten Abstand zurück */
function fly(plan: string, id: ShipId, hand = 0): { near: number; locked: boolean; fooled: boolean } {
  const stats = statsOf(design(plan));
  const def = shipById(id)!;
  const track = { x: 0, z: 0, heading: 0.9, speed: 0, length: def.length };
  const f: Flight = launch(def.distance, 0.03);
  f.pitch = -Math.atan2(LAUNCH_ALTITUDE, def.distance) * 0.75;
  const box = newLures(id);
  let [near, locked, fooled] = [Infinity, false, false];
  for (let i = 0; i < 120 * 40; i++) {
    const lure = fooledBy(box, stats.bait);
    const led = homing(f, stats, lure ?? { x: 0, y: 3, z: 0, vx: 0, vz: 0 }, { x: lure ? hand : 0, y: 0 });
    locked ||= led.lock;
    fooled ||= led.lock && !!lure;
    stepFlight(f, stats, led, STEP);
    if (f.pos.y < 1) break;
    near = Math.min(near, Math.hypot(f.pos.x, f.pos.y - 3, f.pos.z));
    stepLures(box, track, f.pos, STEP, () => {});
  }
  return { near, locked, fooled };
}

test('A seeker finds a boat without decoys on its own', () => {
  for (const seek of ['seek-1', 'seek-2', 'seek-3', 'seek-4']) {
    const r = fly(`nose-2 ${seek} body-3 engine-2 | fin-2@3`, 'trawler');
    assert.ok(r.locked && !r.fooled && r.near < 14, `${seek} ${JSON.stringify(r)}`);
  }
});
test('Without a hand on the stick, decoys pull old seekers away', () => {
  const heat = fly('nose-2 seek-1 body-3 engine-2 | fin-2@3', 'patrol');
  assert.ok(heat.fooled && heat.near > 14, JSON.stringify(heat));
  const radar = fly('nose-2 seek-2 body-3 body-1 engine-2 | fin-2@3', 'corvette');
  assert.ok(radar.fooled && radar.near > 14, JSON.stringify(radar));
  // Bildsucher und Datenverbindung fallen nicht darauf herein
  for (const seek of ['seek-3', 'seek-4']) {
    const r = fly(`nose-2 ${seek} body-3 body-1 engine-2 | fin-2@3`, 'corvette');
    assert.ok(!r.fooled && r.near < 14, `${seek} ${JSON.stringify(r)}`);
  }
});
test('Ships carry a fixed number of decoys and only use them up close', () => {
  const box = newLures('frigate');
  const ship = { x: 0, z: 0, heading: 0, speed: 10, length: 142 };
  const seen: Bait[] = [];
  const run = (z: number, t: number) => { for (let i = 0; i < t * 60; i++) stepLures(box, ship, { x: 0, z }, 1 / 60, (l) => seen.push(l.kind)); };
  run(LURE_RANGE + 50, 5);
  assert.equal(seen.length, 0);
  run(LURE_RANGE - 50, 30);
  assert.deepEqual([seen.filter((k) => k === 'flare').length, seen.filter((k) => k === 'chaff').length, box.out.length], [3, 3, 0]);
  assert.equal(newLures('dinghy').salvos, 0);
});
