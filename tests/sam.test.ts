import test from 'node:test';
import assert from 'node:assert/strict';
import { hiddenAt, newFlak, resetFlak, stepFlak } from '../src/core/flak.ts';
import { GUARDS, SILENT, guardPay } from '../src/core/escort.ts';
import { STEP } from '../src/core/flight.ts';
import { award, newMission, payout, skimPay } from '../src/core/mission.ts';
import { defended, newBattery, refill, SAM, stepBattery } from '../src/core/sam.ts';
import { shipById, type ShipId } from '../src/core/ships.ts';
import { CLEAR, FLOAT, newSmoke, SMOKE, stepSmoke, veiled } from '../src/core/smoke.ts';

const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** ganzer Verband gegen eine Rakete: hoch oder tief, gerade oder in Kurven */
function approach(id: ShipId, how: { low?: boolean; weave?: number }, seed: number) {
  const rnd = seeded(seed);
  const speed = 150;
  const heading = 0.3;
  const [c, s] = [Math.cos(heading), Math.sin(heading)];
  const ship = { x: 0, z: 0, heading };
  const body = { hull: 100 };
  const all = [{ at: ship, flak: newFlak(id, body) }, ...(GUARDS[id] ?? []).map((g) => ({ at: { x: c * g.ahead + s * g.side, z: -s * g.ahead + c * g.side, heading }, flak: newFlak(g.id, body) }))];
  const battery = newBattery(id);
  const pos = { x: 300, y: how.low ? 12 : 260, z: 3000 };
  let yaw = Math.atan2(300, 3000);
  let launched = 0;
  for (let t = 0; pos.z > 60 && t < 40 && body.hull > 0; t += STEP) {
    // Ruder voll links, voll rechts: mehr als rund 28 °/s schafft keine schwere Rakete
    yaw += (how.weave ?? 0) * Math.sign(Math.sin(t * 1.9 + 0.8)) * STEP;
    const vel = { x: -Math.sin(yaw) * speed, y: how.low ? 0 : -speed * 0.085, z: -Math.cos(yaw) * speed };
    pos.x += vel.x * STEP; pos.y += vel.y * STEP; pos.z += vel.z * STEP;
    const target = { pos, vel, low: hiddenAt(pos.y), hidden: hiddenAt(pos.y) };
    for (const a of all) stepFlak(a.flak, a.at, target, STEP, rnd, { shot() {}, burst() {} });
    stepBattery(battery, ship, target, STEP, rnd, { launch() { launched++; }, end(_, damage) { body.hull = Math.max(0, body.hull - damage); } });
  }
  return { hull: body.hull, launched };
}
const seeds = Array.from({ length: 30 }, (_, i) => i * 77 + 3);
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

test('Kreuzer und Träger: geradeaus kommt man kaum durch, in Kurven oder tief schon', () => {
  for (const id of ['cruiser', 'carrier'] as const) {
    const rest = (how: { low?: boolean; weave?: number }) => mean(seeds.map((x) => approach(id, how, x).hull));
    const [straight, turning, low] = [rest({}), rest({ weave: 0.49 }), rest({ low: true, weave: 0.3 })];
    assert.ok(straight < 25, `${id} geradeaus ${straight}`);
    assert.ok(turning > 60, `${id} kurvt ${turning}`);
    assert.ok(low > 60, `${id} tief ${low}`);
  }
});

test('knapp über den Wellen startet keine Abfangrakete, hoch oben schon', () => {
  for (const id of ['cruiser', 'carrier'] as const) {
    assert.ok(defended(id));
    assert.equal(approach(id, { low: true }, 5).launched, 0);
    assert.equal(approach(id, {}, 5).launched, 2);
  }
  assert.ok(!defended('frigate'));
  assert.equal(hiddenAt(10), 1);
  assert.equal(hiddenAt(80), 0);
});

test('Abtauchen hängt eine Abfangrakete ab, und sie bleibt nie ewig in der Luft', () => {
  const b = newBattery('cruiser');
  const ship = { x: 0, z: 0, heading: 0 };
  const pos = { x: 0, y: 200, z: 2200 };
  const vel = { x: 0, y: 0, z: -140 };
  const rnd = seeded(1);
  let ends = 0;
  let hurt = 0;
  for (let t = 0; t < 30; t += STEP) {
    pos.z += vel.z * STEP;
    if (t > 3) pos.y = Math.max(10, pos.y - 90 * STEP);
    stepBattery(b, ship, { pos, vel, hidden: hiddenAt(pos.y) }, STEP, rnd, { launch() {}, end(_, d) { ends++; hurt += d; } });
  }
  assert.ok(ends >= 1);
  assert.equal(hurt, 0);
  assert.equal(b.out.length, 0);
  refill(b, 'cruiser');
  assert.equal(b.rounds, 2);
  // ohne Ziel fliegt sie nur noch aus
  stepBattery(b, ship, null, 5, () => 0.5, { launch() { assert.fail('schiesst ohne Ziel'); }, end() {} });
  assert.ok(SAM.damage < 100, 'eine allein schiesst nie ab');
});

test('mehrere Schiffe schiessen auf denselben Rumpf', () => {
  const body = { hull: 100 };
  const [a, b] = [newFlak('frigate', body), newFlak('patrol', body)];
  a.hull -= 30;
  b.hull -= 20;
  assert.equal(a.hull, 50);
  assert.equal(b.hull, 50);
  resetFlak(a);
  assert.equal(b.hull, 100);
  assert.equal(newFlak('frigate').hull, 100);
});

test('Nebel: Bojen rund um das Schiff, blendet Hitzesucher, aber kein Radar', () => {
  const k = newSmoke('cruiser');
  const ship = { x: 0, z: 0, heading: 0, length: 186 };
  const out: number[] = [];
  let turned = 0;
  const run = (seconds: number, gap: number) => { for (let t = 0; t < seconds; t += STEP) turned += stepSmoke(k, 'cruiser', ship, gap, STEP, (f) => out.push(f.x)); };
  run(3, 3000);
  assert.equal(out.length, 0);
  assert.ok(!veiled(k, 'flare', 1000));
  run(8, 1500);
  assert.equal(out.length, SMOKE.cruiser!.floats);
  assert.ok(Math.abs(turned - SMOKE.cruiser!.turn) < 0.01, `${turned}`);
  assert.ok(Math.min(...out) < -40 && Math.max(...out) > 40);
  assert.ok(veiled(k, 'flare', 1000) && veiled(k, undefined, 1000) && !veiled(k, 'chaff', 1000) && !veiled(k, 'flare', CLEAR - 1));
  run(FLOAT.burn + 1, 1500);
  assert.equal(k.out.length, 0);
  // andere Schiffe haben keinen
  const none = newSmoke('frigate');
  assert.equal(stepSmoke(none, 'frigate', ship, 500, STEP, () => assert.fail('Nebel von der Fregatte')), 0);
});

test('Zulagen: zählen zusammen und stehen in der Abrechnung', () => {
  const ship = shipById('carrier');
  const m = newMission(ship);
  const before = payout(m).total;
  award(m, 'Sea skimming', skimPay(ship));
  award(m, 'Sea skimming', skimPay(ship));
  award(m, 'Escort silenced', guardPay(shipById('frigate').reward, false));
  assert.equal(payout(m).extra.length, 2);
  assert.equal(payout(m).total, before + 2 * skimPay(ship) + guardPay(shipById('frigate').reward, false));
  // Begleiter lohnen sich, aber nie mehr als das Ziel
  for (const [id, guards] of Object.entries(GUARDS)) {
    const most = guards!.reduce((n, g) => n + guardPay(shipById(g.id).reward, false) + guardPay(shipById(g.id).reward, true), 0);
    assert.ok(most < shipById(id as ShipId).reward / 2, `${id}: ${most}`);
  }
  assert.ok(SILENT > 0 && SILENT < 1);
});
