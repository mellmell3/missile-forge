import test from 'node:test';
import assert from 'node:assert/strict';
import { add, fromCode, partsIn, STARTER, statsOf } from '../src/core/design.ts';
import { PARTS } from '../src/core/parts.ts';
import { SHIPS } from '../src/core/ships.ts';
import { DUTIES } from '../src/core/duties.ts';
import { applyHit, fire, isOver, newMission, payout } from '../src/core/mission.ts';
import { BACKUP, buy, isUnlocked, loadSave, newSave, parseSave, storeSave, bookShift } from '../src/core/save.ts';
import { direction, hitMargin, launch, snapToBoxes, STEP, stepFlight, sweepBoxes, toShip, type Box } from '../src/core/flight.ts';
import { waveHeight, waveSlope, WAVES } from '../src/core/waves.ts';

const all = [...'1234'].flatMap((n) => [...'123'].flatMap((b) => [...'123'].flatMap((w) => [...'123'].map((e) => fromCode(n + b + w + e)))));
const price = (id: string) => PARTS.find((p) => p.id === id)!.price;

test('die Startrakete schafft die ersten drei Schiffe', () => {
  const s = statsOf(STARTER);
  for (const ship of SHIPS.slice(0, 3)) {
    assert.ok(s.damage * ship.missiles >= ship.hp, ship.name);
    assert.ok(s.range > ship.distance * 1.08, ship.name);
  }
  assert.ok(s.damage >= SHIPS[0]!.hp);
  assert.ok(s.damage * SHIPS[3]!.missiles < SHIPS[3]!.hp);
});

test('alle sechs Schiffe sind ohne langes Wiederholen erreichbar', () => {
  const save = newSave();
  let rounds = 0;
  for (const ship of SHIPS) {
    for (;;) {
      const cheap = (ids: string[]) => ids.reduce((n, id) => n + price(id), 0);
      const best = all.filter((d) => {
        const s = statsOf(d);
        return s.damage * 3 >= ship.hp && s.range > ship.distance * 1.08;
      }).map((d) => partsIn(d).filter((id) => !save.owned.includes(id))).sort((a, b) => cheap(a) - cheap(b))[0]!;
      const cost = cheap(best);
      assert.ok(rounds < 40);
      const target = save.coins >= cost ? ship : SHIPS[SHIPS.indexOf(ship) - 1]!;
      if (target === ship) for (const id of best) assert.ok(buy(save, id));
      const m = newMission(target);
      while (!isOver(m)) { fire(m); applyHit(m, Math.ceil(target.hp / 3)); }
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

test('Ton: an als Vorgabe, auch bei Spielständen von früher', () => {
  assert.equal(parseSave('{"version":1,"coins":4504,"sunk":{"dinghy":1}}').sound, true);
  assert.equal(parseSave('{"version":1,"coins":4504,"sunk":{"dinghy":1}}').coins, 4504);
  const quiet = { ...newSave(), sound: false };
  assert.equal(parseSave(JSON.stringify(quiet)).sound, false);
});

test('Spielstand: speichern, laden, Kaputtes abfangen', () => {
  const box = new Map<string, string>();
  const store = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) };
  const save = newSave();
  save.coins = 500; save.sunk.dinghy = 2; save.target = 'speedboat';
  assert.ok(buy(save, 'nose-2')); assert.equal(save.coins, 250);
  assert.equal(buy(save, 'nose-2'), false); assert.equal(buy(save, 'nose-4'), false);
  save.design = add(save.design, 'nose-2')!;
  assert.ok(storeSave(store, save));
  assert.deepEqual(loadSave(store), save);
  for (const bad of [null, '', '{', 'null', '[]', '{"version":9}', '{"version":1,"coins":-5,"owned":["x",3],"loadout":{"nose":"engine-3"},"target":"frigate"}'])
    assert.deepEqual(parseSave(bad), newSave());
  // nicht gekauft, aber im Bauplan: zurück zur Startrakete
  assert.deepEqual(parseSave(JSON.stringify({ ...newSave(), design: fromCode('4333') })).design, STARTER);
  assert.equal(isUnlocked(newSave(), 'dinghy'), true); assert.equal(isUnlocked(newSave(), 'speedboat'), false);
  assert.equal(storeSave({ getItem: () => null, setItem: () => { throw new Error('voll'); } }, save), false);
});

test('Spielstand von 1.2: Coins, Teile und Rakete bleiben, dazu eine Kopie', () => {
  const text = '{"version":1,"coins":4504,"owned":["nose-1","body-1","wings-1","engine-1","nose-2","body-2","wings-2","engine-2","body-3","nose-4","engine-3","wings-3"],'
    + '"loadout":{"nose":"nose-4","body":"body-3","wings":"wings-3","engine":"engine-3"},"sunk":{"dinghy":8,"speedboat":2,"trawler":1,"patrol":4,"corvette":1,"frigate":2},"target":"dinghy","steering":"finger"}';
  const box = new Map([['missile-forge', text]]);
  const store = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) };
  const save = loadSave(store);
  assert.equal(save.coins, 4504); assert.deepEqual(save.sunk, JSON.parse(text).sunk); assert.equal(save.target, 'dinghy');
  assert.deepEqual(save.design, fromCode('4333'));
  assert.deepEqual([...save.owned].sort(), ['body-1', 'body-2', 'body-3', 'engine-1', 'engine-2', 'engine-3', 'fin-1', 'fin-2', 'fin-3', 'nose-1', 'nose-2', 'nose-4', 'wing-2', 'wing-3']);
  assert.equal(box.get(BACKUP), text);
  save.coins = 1; storeSave(store, save);
  assert.deepEqual(loadSave(store), save); assert.equal(box.get(BACKUP), text, 'Kopie bleibt');
  const long = parseSave('{"version":1,"owned":["body-3"],"loadout":{"nose":"nose-4","body":"body-3"}}');
  assert.deepEqual(long.design, fromCode('1311')); assert.ok(long.owned.includes('body-2'));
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

test('schlecht ausgewogen heisst: die Rakete zieht weg', () => {
  const way = (wobble: number) => {
    const f = launch(1000);
    let worst = 0;
    for (let t = 0; t < 5; t += STEP) {
      stepFlight(f, { ...statsOf(STARTER), wobble }, { x: 0, y: 0 }, STEP);
      worst = Math.max(worst, Math.abs(f.pos.x));
    }
    return worst;
  };
  assert.equal(way(0), 0);
  assert.ok(way(0.3) > 3 && way(1) > way(0.3) * 2 && way(1) < 200, `${way(0.3)} ${way(1)}`);
});

test('Treffer: auch schnell und auf kleine Boote', () => {
  const boxes: Box[] = [{ min: [-3, -0.3, -1.2], max: [3, 1, 1.2] }];
  const hit = sweepBoxes({ x: 0, y: 60, z: 0 }, { x: 0, y: -60, z: 0 }, boxes, 0);
  assert.ok(hit && Math.abs(hit.y - 1) < 1e-6);
  assert.equal(sweepBoxes({ x: 9, y: 60, z: 0 }, { x: 9, y: -60, z: 0 }, boxes, 0), null);
  assert.ok(hitMargin(7) > hitMargin(142));
  assert.deepEqual(snapToBoxes({ x: 5, y: 0.5, z: -9 }, boxes), { x: 3, y: 0.5, z: -1.2 });
  // toShip ist die Umkehrung von rotation.y
  const h = 0.7; const l = { x: 5, z: 2 };
  const w = { x: 10 + Math.cos(h) * l.x + Math.sin(h) * l.z, y: 1, z: -4 - Math.sin(h) * l.x + Math.cos(h) * l.z };
  const back = toShip(w, { x: 10, y: 0, z: -4, heading: h });
  assert.ok(Math.abs(back.x - 5) < 1e-9 && Math.abs(back.z - 2) < 1e-9);
});

test('Wellen: Steigung passt zur Höhe', () => {
  const e = 1e-4;
  const [sx, sz] = waveSlope(12, -30, 4);
  assert.ok(Math.abs((waveHeight(12 + e, -30, 4) - waveHeight(12 - e, -30, 4)) / (2 * e) - sx) < 1e-5);
  assert.ok(Math.abs((waveHeight(12, -30 + e, 4) - waveHeight(12, -30 - e, 4)) / (2 * e) - sz) < 1e-5);
  assert.ok(WAVES.reduce((n, w) => n + w.a, 0) < 2);
});

test('Schichten: beste Noten bleiben, alte Spielstände ohne Noten gehen weiter', () => {
  const load = (grades: unknown) => parseSave(JSON.stringify({ version: 1, coins: 50, ...(grades !== undefined && { grades }) }));
  assert.deepEqual(load(undefined).grades, []);
  assert.equal(load(undefined).coins, 50);
  assert.deepEqual(load([5, 4.5]).grades, [5, 4.5]);
  // Unsinn: nur bis zur ersten ungültigen Note
  assert.deepEqual(load([5, 'x', 6]).grades, [5]);
  assert.deepEqual(load([5, 3, 6]).grades, [5]);
  assert.deepEqual(load('6').grades, []);
  assert.deepEqual(load(Array(DUTIES.length + 3).fill(6)).grades.length, DUTIES.length);
  const save = load([5]);
  assert.equal(bookShift(save, 1, 3, 100), false, 'ungenügend schaltet nichts frei');
  assert.deepEqual([save.grades, save.coins], [[5], 150]);
  assert.equal(bookShift(save, 1, 4, 10), true);
  assert.equal(bookShift(save, 0, 4, 0), false, 'schlechtere Note ändert nichts');
  assert.deepEqual(save.grades, [5, 4]);
  assert.equal(bookShift(save, 1, 6, -500), false);
  assert.deepEqual([save.grades, save.coins], [[5, 6], 160], 'gespartes Geld geht nie verloren');
  assert.equal(bookShift(save, 5, 6, 0), false, 'keine Schicht überspringen');
  assert.equal(save.grades.length, 2);
});
