import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTS, SLOTS, STARTER, partsOf, statsOf, type Loadout } from '../src/core/parts.ts';
import { SHIPS, shipById, shipPose } from '../src/core/ships.ts';
import { applyHit, fire, isOver, MISSILES, newMission, payout } from '../src/core/mission.ts';
import { buy, equip, isUnlocked, loadSave, newSave, parseSave, storeSave } from '../src/core/save.ts';
import { direction, hitMargin, launch, STEP, stepFlight, sweepBoxes, toShip, type Box } from '../src/core/flight.ts';
import { waveHeight, waveSlope, WAVES } from '../src/core/waves.ts';

const all: Loadout[] = partsOf('nose').flatMap((n) => partsOf('body').flatMap((b) => partsOf('wings').flatMap((w) =>
  partsOf('engine').map((e) => ({ nose: n.id, body: b.id, wings: w.id, engine: e.id })))));

test('jeder Bauplan hat brauchbare Werte', () => {
  for (const l of all) {
    const s = statsOf(l);
    assert.ok(s.speed >= 100 && s.range >= 1500 && s.damage >= 60 && s.agility >= 18, JSON.stringify([l, s]));
  }
  for (const slot of SLOTS) assert.equal(partsOf(slot).filter((p) => p.price === 0).length, 1);
  assert.equal(new Set(PARTS.map((p) => p.id)).size, PARTS.length);
});

test('die Startrakete schafft die ersten drei Schiffe', () => {
  const s = statsOf(STARTER);
  for (const ship of SHIPS.slice(0, 3)) {
    assert.ok(s.damage * MISSILES >= ship.hp, ship.name);
    assert.ok(s.range > ship.distance * 1.08, ship.name);
  }
  assert.ok(s.damage >= SHIPS[0]!.hp);
  assert.ok(s.damage * MISSILES < SHIPS[3]!.hp);
});

test('alle sechs Schiffe sind ohne langes Wiederholen erreichbar', () => {
  const save = newSave();
  let rounds = 0;
  for (const ship of SHIPS) {
    for (;;) {
      const best = all.filter((l) => {
        const s = statsOf(l);
        return s.damage * MISSILES >= ship.hp && s.range > ship.distance * 1.08;
      }).map((l) => SLOTS.map((k) => PARTS.find((p) => p.id === l[k])!).filter((p) => !save.owned.includes(p.id)))
        .sort((a, b) => a.reduce((n, p) => n + p.price, 0) - b.reduce((n, p) => n + p.price, 0))[0]!;
      const cost = best.reduce((n, p) => n + p.price, 0);
      assert.ok(rounds < 40);
      const target = save.coins >= cost ? ship : SHIPS[SHIPS.indexOf(ship) - 1]!;
      if (target === ship) for (const p of best) assert.ok(buy(save, p.id));
      const m = newMission(target);
      while (!isOver(m)) { fire(m); applyHit(m, Math.ceil(target.hp / MISSILES)); }
      save.coins += payout(m).total;
      save.sunk[target.id] = 1;
      rounds++;
      if (target === ship) break;
    }
  }
  assert.ok(rounds <= 16, `${rounds} Einsätze`);
});

test('Coins: Grösse, Treffer und übrige Raketen zählen', () => {
  const m = newMission(SHIPS[1]!);
  fire(m); assert.equal(applyHit(m, 60), false);
  const part = payout(m);
  assert.ok(part.hits > 0 && part.ship === 0 && part.spare === 0);
  fire(m); assert.equal(applyHit(m, 60), true);
  assert.equal(m.dealt, m.ship.hp);
  const full = payout(m);
  assert.equal(full.total, full.ship + full.hits + full.spare);
  assert.ok(full.spare > 0 && full.total > part.total);
  assert.equal(fire(m), false);
  const miss = newMission(SHIPS[1]!);
  while (fire(miss)) { /* daneben */ }
  assert.ok(isOver(miss)); assert.equal(payout(miss).total, 0);
});

test('Spielstand: speichern, laden, Kaputtes abfangen', () => {
  const box = new Map<string, string>();
  const store = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) };
  const save = newSave();
  save.coins = 500; save.sunk.dinghy = 2; save.target = 'speedboat';
  assert.ok(buy(save, 'nose-2')); assert.equal(save.coins, 250);
  assert.equal(buy(save, 'nose-2'), false); assert.equal(buy(save, 'nose-4'), false);
  assert.equal(equip(save, 'engine-3'), false); assert.ok(equip(save, 'nose-1'));
  assert.ok(storeSave(store, save));
  assert.deepEqual(loadSave(store), save);
  for (const bad of [null, '', '{', 'null', '[]', '{"version":9}', '{"version":1,"coins":-5,"owned":["x",3],"loadout":{"nose":"engine-3"},"target":"frigate"}'])
    assert.deepEqual(parseSave(bad), newSave());
  assert.equal(isUnlocked(newSave(), 'dinghy'), true); assert.equal(isUnlocked(newSave(), 'speedboat'), false);
  assert.equal(storeSave({ getItem: () => null, setItem: () => { throw new Error('voll'); } }, save), false);
});

test('Flug: Steuern, Reichweite und Absturz', () => {
  const s = statsOf(STARTER);
  const f = launch(1000);
  for (let t = 0; t < 4; t += STEP) stepFlight(f, s, { x: 0, y: 0 }, STEP);
  assert.equal(f.phase, 'burn'); assert.ok(Math.abs(f.speed - s.speed) < 3); assert.ok(f.pos.z < 700 && f.pos.y > 250);
  const right = launch(1000);
  for (let t = 0; t < 2; t += STEP) stepFlight(right, s, { x: 1, y: 1 }, STEP);
  assert.ok(direction(right).x > 0.3 && direction(right).y > 0.2);
  let t = 0;
  while (f.pos.y > 0 && t < 90) { stepFlight(f, s, { x: 0, y: 1 }, STEP); t += STEP; }
  assert.ok(f.pos.y <= 0, 'fällt am Ende ins Wasser'); assert.ok(f.flown >= s.range);
});

test('Treffer: auch schnell und auf kleine Boote', () => {
  const boxes: Box[] = [{ min: [-3, -0.3, -1.2], max: [3, 1, 1.2] }];
  const hit = sweepBoxes({ x: 0, y: 60, z: 0 }, { x: 0, y: -60, z: 0 }, boxes, 0);
  assert.ok(hit && Math.abs(hit.y - 1) < 1e-6);
  assert.equal(sweepBoxes({ x: 9, y: 60, z: 0 }, { x: 9, y: -60, z: 0 }, boxes, 0), null);
  assert.ok(hitMargin(7) > hitMargin(142));
  // toShip ist die Umkehrung von rotation.y
  const h = 0.7; const l = { x: 5, z: 2 };
  const w = { x: 10 + Math.cos(h) * l.x + Math.sin(h) * l.z, y: 1, z: -4 - Math.sin(h) * l.x + Math.cos(h) * l.z };
  const back = toShip(w, { x: 10, y: 0, z: -4, heading: h });
  assert.ok(Math.abs(back.x - 5) < 1e-9 && Math.abs(back.z - 2) < 1e-9);
});

test('Schiff fährt dorthin, wohin der Bug zeigt', () => {
  for (const side of [1, -1]) {
    const ship = shipById('speedboat')!;
    const a = shipPose(ship, 5, side, 0.2); const b = shipPose(ship, 5.01, side, 0.2);
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    assert.ok(Math.abs(d / 0.01 - ship.speed) < 1.5);
    assert.ok(((b.x - a.x) * Math.cos(a.heading) - (b.z - a.z) * Math.sin(a.heading)) / d > 0.99);
    assert.ok(Math.sign(b.x - a.x) === side);
  }
});

test('Wellen: Steigung passt zur Höhe', () => {
  const e = 1e-4;
  const [sx, sz] = waveSlope(12, -30, 4);
  assert.ok(Math.abs((waveHeight(12 + e, -30, 4) - waveHeight(12 - e, -30, 4)) / (2 * e) - sx) < 1e-5);
  assert.ok(Math.abs((waveHeight(12, -30 + e, 4) - waveHeight(12, -30 - e, 4)) / (2 * e) - sz) < 1e-5);
  assert.ok(WAVES.reduce((n, w) => n + w.a, 0) < 2);
});
