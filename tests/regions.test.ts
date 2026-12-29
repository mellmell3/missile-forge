import assert from 'node:assert/strict';
import test from 'node:test';
import { FAR } from '../src/core/attack.ts';
import { merit } from '../src/core/career.ts';
import { GUARDS } from '../src/core/escort.ts';
import { applyHit, award, fire, newMission } from '../src/core/mission.ts';
import { bank, newPatrol, PATROL, patrolOpen, resupply, waveShip } from '../src/core/patrol.ts';
import { flagOpen, flagship, regionOf, REGIONS, rise, ROCKS } from '../src/core/regions.ts';
import { aimOf, isUnlocked, newSave, parseSave, takeAim } from '../src/core/save.ts';
import { isLand, shipById, SHIPS, TARGETS } from '../src/core/ships.ts';
import { startTrack, stepTrack } from '../src/core/track.ts';
import { WEATHER, weatherOf } from '../src/world/moods.ts';

test('jedes Ziel gehört in genau ein Seegebiet', () => {
  const all = REGIONS.flatMap((r) => r.targets);
  assert.deepEqual([...all].sort(), TARGETS.map((t) => t.id).sort());
  for (const t of TARGETS) assert.ok(regionOf(t).targets.includes(t.id));
  for (const r of REGIONS) assert.equal(regionOf(flagship(r.id)).id, r.id, 'das Flaggschiff gehört dem Gebiet, nicht seinem Rumpf');
});
test('Flaggschiffe: zäher als ihr Rumpf, öffnen sich nach den Schiffen des Gebiets und werden immer schwerer', () => {
  let before = 0;
  for (const r of REGIONS) {
    const f = flagship(r.id);
    const hull = shipById(r.boss.hull);
    assert.ok(f.hp > hull.hp && f.reward > hull.reward && f.missiles > hull.missiles, f.name);
    assert.ok(f.guards.length > (GUARDS[hull.id]?.length ?? 0), `${f.name} hat mehr Geleit`);
    assert.ok(f.hp > before);
    before = f.hp;
    const sunk = Object.fromEntries(r.targets.filter((t) => !isLand(t)).map((t) => [t, 1]));
    assert.equal(flagOpen(r.id, sunk), true, 'Ziele an Land sind nicht nötig');
    assert.equal(flagOpen(r.id, {}), false);
  }
});
test('ein alter Spielstand behält alle offenen Ziele', () => {
  const old = JSON.parse(JSON.stringify({ ...newSave(), sunk: { dinghy: 4, speedboat: 2, trawler: 1, patrol: 1, corvette: 1 }, target: 'frigate' }));
  delete old.flags;
  const s = parseSave(JSON.stringify(old));
  assert.deepEqual([s.target, s.flag, s.flags, s.patrol], ['frigate', undefined, {}, undefined]);
  assert.deepEqual(TARGETS.filter((t) => isUnlocked(s, t.id)).map((t) => t.id), ['dinghy', 'speedboat', 'trawler', 'patrol', 'corvette', 'frigate', 'station']);
  assert.equal(aimOf(s).id, 'frigate');
  assert.ok(takeAim(s, flagship('home')) && !takeAim(s, flagship('ice')) && !takeAim(s, shipById('cruiser')));
  assert.equal(aimOf(s).name, 'Sea Rat');
  s.flags.home = 2;
  s.patrol = 7;
  const again = parseSave(JSON.stringify(s));
  assert.deepEqual([again.flag, again.flags, again.patrol, again.target], ['home', { home: 2 }, 7, 'frigate']);
  assert.ok(takeAim(again, shipById('dinghy')) && again.flag === undefined);
  const odd = parseSave(JSON.stringify({ ...s, flag: 'ash', flags: { home: -3, moon: 4, ice: 'x' }, patrol: 'viel' }));
  assert.deepEqual([odd.flag, odd.flags, odd.patrol], [undefined, {}, undefined]);
});
test('ein versenktes Flaggschiff bringt Dienstpunkte, aber schaltet nichts frei', () => {
  const s = newSave();
  s.sunk = { dinghy: 1, speedboat: 1, trawler: 1 };
  const before = merit(s);
  s.flags.home = 1;
  assert.ok(merit(s) > before);
  assert.equal(isUnlocked(s, 'corvette'), false, 'der Rumpf ist ein Wachboot, das zählt hier nicht');
  s.flags.home = 9;
  assert.equal(merit(s), before + 5, 'nur beim ersten Mal');
});
test('Inseln und Eisberge liegen weit hinter Schiff, Geleit und Anflug', () => {
  for (const r of REGIONS) {
    if (!ROCKS[r.id].length) continue;
    for (const ship of [...r.targets.filter((t) => !isLand(t)).map((t) => shipById(t)), flagship(r.id)]) for (const side of [1, -1]) for (const base of [-0.35, 0, 0.35]) {
      const t = startTrack(ship, side, base);
      for (let s = 0; s < 90; s++) {
        for (let a = 0; a < 6.28; a += 0.2) for (const d of [0, 500, 900]) assert.ok(rise(r.id, t.x + Math.cos(a) * d, t.z + Math.sin(a) * d) < -1, `${r.id} ${ship.name} nach ${s} s`);
        for (let i = 0; i < 4; i++) stepTrack(t, ship, 0.25);
      }
    }
    // vor dem Schiff, wo das Flugzeug herkommt, ist offenes Meer
    for (let z = 0; z < 3600 * FAR.stretch; z += 60) for (let x = -1800; x <= 1800; x += 60) assert.ok(rise(r.id, x, z) < -1, `${r.id} ${x}/${z}`);
    let top = 0;
    for (const k of ROCKS[r.id]) for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) top = Math.max(top, rise(r.id, k.x + (i / 8) * k.r, k.z + (j / 8) * k.r));
    assert.ok(top > 20, `${r.id}: höchster Punkt ${top.toFixed(0)} m`);
  }
});
test('das Wetter eines Gebiets ist echt anders, die Heimat bleibt, wie sie war', () => {
  for (const mood of ['dawn', 'day', 'dusk', 'night', 'storm'] as const) {
    assert.equal(weatherOf(mood), WEATHER[mood]);
    assert.equal(weatherOf(mood, 'home'), WEATHER[mood]);
    const looks = REGIONS.map((r) => JSON.stringify(weatherOf(mood, r.id)));
    assert.equal(new Set(looks).size, REGIONS.length, mood);
    for (const r of REGIONS) for (const v of Object.values(weatherOf(mood, r.id)).flat()) assert.ok(Number.isFinite(v));
  }
});

const fleet = Object.fromEntries(SHIPS.map((s) => [s.id, 1]));
test('Endlosfahrt: ein Vorrat für alle Wellen, Nachschub nach jedem Sieg', () => {
  assert.equal(patrolOpen({ dinghy: 9, speedboat: 1 }), false);
  assert.equal(patrolOpen({ dinghy: 1, speedboat: 1, trawler: 1 }), true);
  const p = newPatrol();
  const first = waveShip(p, fleet);
  assert.deepEqual([first.id, first.hp, first.missiles, first.name], ['frigate', 1200, PATROL.missiles, 'Wave 1: Frigate']);
  const m = newMission(first);
  fire(m); fire(m);
  applyHit(m, 5000);
  award(m, 'Low run', 100);
  const coins = bank(p, m);
  assert.equal(coins, first.reward + 100, 'übrige Raketen geben hier nichts');
  assert.deepEqual([p.wave, p.left, p.earned], [1, PATROL.missiles - 2 + resupply(first), coins]);
  const lost = newMission(waveShip(p, fleet));
  assert.equal(lost.left, p.left);
  lost.left = 0;
  assert.equal(bank(p, lost), 0);
  assert.deepEqual([p.wave, p.left, p.sunk.length], [1, 0, 1]);
});
test('Endlosfahrt: nur Schiffe, die man schon versenkt hat, jede Welle zäher, und sie endet immer', () => {
  for (const n of [3, 5, 9]) {
    const sunk = Object.fromEntries(SHIPS.slice(0, n).map((s) => [s.id, 1]));
    for (const damage of [60, 470, 1500]) {
      const p = newPatrol();
      let shots = 0;
      const met = new Set<string>();
      while (p.left > 0 && p.wave < 500) {
        const ship = waveShip(p, sunk);
        met.add(ship.id);
        assert.ok(ship.id in sunk);
        const m = newMission(ship);
        while (m.hp > 0 && fire(m)) { applyHit(m, damage); shots++; }
        bank(p, m);
        assert.ok(p.left <= PATROL.most);
      }
      assert.ok(p.wave < 40, `${n} Schiffe, Schaden ${damage}: ${p.wave} Wellen`);
      // auch ohne einen Fehlschuss lohnt sich der gewöhnliche Einsatz mehr
      const usual = Math.max(...SHIPS.slice(0, n).map((s) => s.reward / Math.max(1, Math.ceil(s.hp / damage))));
      assert.ok(p.earned / shots < usual, `${n}/${damage}: ${(p.earned / shots).toFixed(0)} gegen ${usual.toFixed(0)}`);
    }
  }
});
