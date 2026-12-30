import assert from 'node:assert/strict';
import test from 'node:test';
import { closeness, dropOf, FAR, LOW, PAY, runFor, runIn, salvoFor, SALVOS, weave } from '../src/core/attack.ts';
import { RIBBONS } from '../src/core/career.ts';
import { GUNS, hiddenAt, newFlak, resetFlak, stepFlak } from '../src/core/flak.ts';
import { LAUNCH_ALTITUDE, STEP } from '../src/core/flight.ts';
import { ALL_JETS, jetByTier, jetFor, JETS } from '../src/core/jets.ts';
import { award, bonuses, fire, newMission, payout, spent, type Shot } from '../src/core/mission.ts';
import { RULES } from '../src/core/orders.ts';
import { newBattery, stepBattery } from '../src/core/sam.ts';
import { newSave, parseSave } from '../src/core/save.ts';
import { shipById, TARGETS, type TargetId } from '../src/core/ships.ts';

const shot = (o: Partial<Shot>): Shot => ({ outcome: 'hit', zone: 'hull', near: 0, mass: 300, seeker: false, low: false, silenced: false, ...o });

test('der normale Anflug ist genau der alte', () => {
  for (const t of TARGETS) assert.deepEqual(dropOf('level', t, 14), { distance: t.distance, altitude: LAUNCH_ALTITUDE });
  assert.deepEqual([newSave().run, newSave().salvo, newSave().plane], ['level', 1, undefined]);
});
test('ein alter Spielstand fliegt normal, Unsinn wird übergangen, Gewähltes bleibt', () => {
  const old = JSON.parse(JSON.stringify(newSave()));
  delete old.run;
  delete old.salvo;
  assert.deepEqual([parseSave(JSON.stringify(old)).run, parseSave(JSON.stringify(old)).salvo], ['level', 1]);
  const odd = parseSave(JSON.stringify({ ...old, run: 'upside', salvo: 3, plane: 9 }));
  assert.deepEqual([odd.run, odd.salvo, odd.plane], ['level', 1, undefined]);
  const own = parseSave(JSON.stringify({ ...old, run: 'low', salvo: 4, plane: 2 }));
  assert.deepEqual([own.run, own.salvo, own.plane], ['low', 4, 2]);
});
test('tief gibt es nur, wo jemand schiesst; weit braucht mehr Reichweite', () => {
  for (const t of TARGETS) {
    assert.equal(runFor(t.id, 'low'), GUNS[t.id] ? 'low' : 'level');
    assert.equal(runFor(t.id, 'far'), 'far');
    const far = dropOf('far', t);
    assert.ok(far.distance > t.distance * 1.3 && far.distance < t.distance * 1.4 && far.altitude === FAR.height, t.name);
    // der Anflug beginnt immer weiter draussen als der späteste Abwurf und über dem Ziel
    assert.ok(dropOf('low', t, 14).altitude === 14 + LOW.height);
  }
  for (const j of JETS) assert.ok(runIn(j.speed) > LOW.near + 700, j.name);
});
test('näher zahlt mehr, von 0 bis 1', () => {
  assert.equal(closeness(3000), 0);
  assert.equal(closeness(LOW.from), 0);
  assert.equal(closeness(LOW.near), 1);
  assert.equal(closeness(100), 1);
  assert.ok(closeness(600) > closeness(900));
});
test('Schlängeln: rechts ist rechts, nie zu weit, ohne Lenken zurück auf Kurs', () => {
  let off = 0;
  for (let i = 0; i < 5 / STEP; i++) off = weave(off, 1, STEP);
  assert.equal(off, -LOW.aside);
  for (let i = 0; i < 5 / STEP; i++) off = weave(off, -1, STEP);
  assert.equal(off, LOW.aside);
  for (let i = 0; i < 5 / STEP; i++) off = weave(off, 0, STEP);
  assert.equal(off, 0);
});
test('Salve: nie mehr als Aufhängungen und Raketen', () => {
  assert.deepEqual(ALL_JETS.map((t) => jetByTier(t).rails), [1, 2, 4, 2, 4, 2]);
  for (const j of JETS) for (const n of SALVOS) for (let left = 1; left < 8; left++) {
    const got = salvoFor(n, j, left);
    assert.ok(got >= 1 && got <= n && got <= j.rails && got <= left);
  }
  const m = newMission(shipById('corvette'));
  assert.equal(fire(m, 4), true);
  assert.equal(m.left, m.ship.missiles - 4);
  assert.equal(fire(m, 4), m.ship.missiles >= 8);
});
test('ein gewähltes älteres Flugzeug fliegt, ein fremdes nicht', () => {
  assert.equal(jetFor([0, 1, 2], 1).tier, 1);
  assert.equal(jetFor([0, 1], 4).tier, 1);
  assert.equal(jetFor([0, 1, 2]).tier, 2);
});
test('Zulagen: nur Treffer zählen, tief und dicht über dem Wasser gibt beides', () => {
  const m = newMission(shipById('frigate'));
  m.shots.push(shot({ run: 'low', from: LOW.near, low: true }), shot({ run: 'low', from: LOW.near, outcome: 'miss', near: 999 }), shot({ run: 'far', from: 4000 }), shot({ run: 'level', from: 500 }), shot({}));
  const pay = Object.fromEntries(bonuses(m, 0).map((e) => [e.label, e.coins]));
  assert.equal(pay['Low run'], Math.round((m.ship.reward * PAY.close) / 10) * 10);
  assert.equal(pay['Long shot'], Math.round((m.ship.reward * PAY.far) / 10) * 10);
});
test('viele Kratzer aus der Nähe zahlen nicht mehr als drei', () => {
  for (const run of ['low', 'far'] as const) {
    const pay = (n: number): number => {
      const m = newMission(shipById('battleship'));
      for (let i = 0; i < n; i++) m.shots.push(shot({ run, from: LOW.near }));
      return bonuses(m, 0).find((e) => /^(Low run|Long shot|\d+ long shots)$/.test(e.label))!.coins;
    };
    assert.ok(pay(2) > pay(1) && pay(3) > pay(2));
    assert.equal(pay(9), pay(3));
  }
});
test('ein verlorenes Flugzeug kostet, aber nie mehr als der Einsatz bringt', () => {
  const m = newMission(shipById('battleship'));
  award(m, 'Aircraft lost', -500);
  assert.equal(payout(m).total, 0);
  m.dealt = m.ship.hp / 2;
  const full = payout(m).hits;
  assert.equal(payout(m).total, Math.max(0, full - 500));
});
test('wer vier abwirft, hat vier verbraucht: kein «One Shot», kein sparsamer Auftrag', () => {
  const m = newMission(shipById('corvette'));
  const one = RIBBONS.find((r) => r.id === 'marksman')!;
  fire(m, 2);
  m.hp = 0;
  m.shots.push(shot({ outcome: 'sunk' }));
  assert.equal(spent(m), 2);
  assert.equal(one.test(newSave() as never, m), false);
  assert.equal(RULES.few.done(m, 1), false);
  assert.equal(RULES.few.done(m, 2), true);
  // zurückgegebene Raketen zählen nicht
  m.left++;
  assert.equal(one.test(newSave() as never, m), true);
});
test('geradeaus wird der tiefe Anflug gefährlich, Schlängeln rettet meist', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const survive = (id: TargetId, swing: number): number => {
    let ok = 0;
    for (let k = 0; k < 24; k++) {
      const jet = jetByTier(4);
      const f = newFlak(id);
      resetFlak(f);
      const b = newBattery(id);
      const ship = { x: 0, z: 0, heading: rnd() * 6.28 };
      const pos = { x: 0, y: LOW.height, z: runIn(jet.speed) };
      const turn = rnd() * 6;
      for (let t = 0; f.hull > 0 && Math.hypot(pos.x, pos.z) > LOW.near && t < 20; t += STEP) {
        const yaw = swing * Math.sin(t * 1.7 + turn);
        const vel = { x: -Math.sin(yaw) * jet.speed, y: 0, z: -Math.cos(yaw) * jet.speed };
        pos.x += vel.x * STEP;
        pos.z += vel.z * STEP;
        const target = { pos, vel, soft: jet.soft, jam: 0, sneak: jet.sneak ?? 0, low: hiddenAt(pos.y), hidden: hiddenAt(pos.y) };
        stepFlak(f, ship, target, STEP, rnd, { shot() {}, burst() {} });
        stepBattery(b, ship, target, STEP, rnd, { launch() {}, end(_, d) { f.hull = Math.max(0, f.hull - d); } });
      }
      if (f.hull > 0) ok++;
    }
    return ok / 24;
  };
  const straight = survive('battleship', 0);
  const woven = survive('battleship', 0.4);
  assert.ok(straight < 0.5, `geradeaus ${straight}`);
  assert.ok(woven > 0.7, `schlängelnd ${woven}`);
});
