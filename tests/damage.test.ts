import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aimPoint, copyDamage, disarmed, FORCE, lowOf, newDamage, planOf, punch, record, stepDamage, zoneAt } from '../src/core/damage.ts';
import { DUTIES } from '../src/core/duties.ts';
import { GUNS, newFlak, stepFlak } from '../src/core/flak.ts';
import { applyHit, newMission, payout, seep, hitsFor } from '../src/core/mission.ts';
import { DELAY, PROXIMITY } from '../src/core/parts.ts';
import { LAND, SHIPS, shipById, TRAFFIC, type ShipId } from '../src/core/ships.ts';
import { newWatch, settle, stepWatch, type Contact } from '../src/core/watch.ts';

const ALL = [...SHIPS, ...LAND, ...TRAFFIC];
const middle = (a: { x0: number; x1: number; y0: number; y1: number }): [number, number] => [(a.x0 + a.x1) / 2, Math.max(0.2, (a.y0 + a.y1) / 2)];

test('Jede Zone liegt dort, wo sie eingezeichnet ist, und zählt nie weniger als ein normaler Treffer', () => {
  for (const def of ALL) {
    for (const [zone, a] of Object.entries(planOf(def.id))) {
      assert.equal(zoneAt(def.id, ...middle(a)), zone, `${def.id} ${zone}`);
      assert.ok(a.x0 > -def.length * 0.62 && a.x1 < def.length * 0.62, `${def.id} ${zone} im Schiff`);
    }
    for (const [i, g] of (GUNS[def.id] ?? []).entries()) {
      const d = newDamage();
      assert.equal(record(d, def.id, g, 10).zone, 'gun');
      assert.deepEqual(d.dead, [i]);
    }
  }
  for (const f of Object.values(FORCE)) assert.ok(f >= 1);
  // die Mitte, auf die der Suchkopf zielt, ist kein Volltreffer
  for (const id of ['patrol', 'corvette', 'frigate', 'cruiser', 'carrier'] as const) assert.equal(zoneAt(id, 0, shipById(id).length * 0.03 + 1.5), 'hull');
  assert.equal(zoneAt('frigate', 0, 1), 'waterline');
  assert.notEqual(zoneAt('dinghy', 0, 0.2), 'waterline');
});
test('Wasser dringt langsam ein, höchstens so viel wie der Treffer hergibt', () => {
  const d = newDamage();
  record(d, 'frigate', { x: 0, y: 0.5, z: 8 }, 120);
  const budget = d.flood;
  assert.ok(budget > 0 && budget <= shipById('frigate').hp * 0.2);
  let lost = 0;
  let steps = 0;
  while (d.flood > 0 && steps++ < 1e5) lost += stepDamage(d, 'frigate', 1 / 30);
  assert.ok(Math.abs(lost - budget) < 1e-6);
  assert.ok(steps / 30 > 3, 'nicht auf einen Schlag');
});
test('Maschinentreffer bremst, die Mannschaft bringt sie nur zum Teil wieder in Gang', () => {
  const d = newDamage();
  record(d, 'patrol', { x: -9, y: 2.8, z: 3 }, 60);
  assert.ok(d.way < 0.5 && d.way >= 0.4);
  for (let i = 0; i < 6000; i++) stepDamage(d, 'patrol', 1 / 30);
  assert.equal(d.way, 0.75);
});
test('Sinkt ein Schiff am Wasser, stimmt die Abrechnung', () => {
  const m = newMission(shipById('patrol'));
  applyHit(m, m.ship.hp - 20);
  assert.equal(seep(m, 3), false);
  assert.equal(seep(m, 30), true);
  assert.equal(seep(m, 30), false);
  assert.ok(Math.abs(m.dealt - m.ship.hp) < 1e-9);
  assert.equal(m.hits, 1);
  assert.equal(payout(m).ship, Math.round(m.ship.reward * 0.7));
  assert.ok(payout(m).hits <= Math.round(m.ship.reward * 0.3));
});
test('Mit einem Rest von ein paar Punkten geben sie das Schiff auf', () => {
  const m = newMission(shipById('battleship'));
  for (let i = 0; i < 4; i++) assert.equal(applyHit(m, 635), false);
  assert.equal(hitsFor(m.ship.hp, 635), 5);
  assert.equal(applyHit(m, 635), true);
  assert.equal(m.dealt, m.ship.hp);
});
test('Ein ausgefallenes Geschütz schiesst nicht mehr', () => {
  const f = newFlak('patrol');
  f.guns[0]!.dead = true;
  let shots = 0;
  for (let i = 0; i < 600; i++) stepFlak(f, { x: 0, z: 0, heading: 0 }, { pos: { x: 900, y: 60, z: 0 }, vel: { x: -10, y: 0, z: 0 } }, 1 / 60, Math.random, { shot: () => shots++, burst() {} });
  assert.equal(shots, 0);
});
const watchWith = (side: Contact['side'], ship: ShipId) => {
  const s = newWatch(DUTIES[0]!, 3);
  const c = s.waiting.shift()!;
  s.contacts.push(c);
  Object.assign(c, { side, ship, act: side === 'hostile' ? 'boat' : 'lane', hp: shipById(ship).hp, x: 3000, z: -2000, heading: 0, speed: 5, goals: [{ x: 9000, z: -2000 }] });
  return { s, c };
};
test('Schäden bleiben zwischen zwei Schüssen bestehen, auf dem Radar läuft das Schiff weiter voll', () => {
  for (const side of ['hostile', 'neutral'] as const) {
    const { s, c } = watchWith(side, 'patrol');
    const hurt = newDamage();
    record(hurt, 'patrol', { x: -3, y: 0.4, z: 3 }, 90);
    record(hurt, 'patrol', { x: -9, y: 2.8, z: 3 }, 1);
    c.hp = 12;
    settle(s, c, 5, { x: 3000, z: -2000 }, copyDamage(hurt));
    assert.equal(c.hurt?.hits.length, 2);
    assert.equal(c.fate, null);
    assert.ok(s.lines.some((l) => /engine room/.test(l.text)));
    for (let i = 0; i < 1200 && !c.fate; i++) stepWatch(s, 1 / 20);
    assert.equal(c.fate, 'sunk', side);
    assert.equal(c.hp, 0);
    assert.equal(s.lines.filter((l) => l.code === 'sunk' && l.id === c.id).length, 1);
  }
});
test('Ohne Geschütze dreht der Gegner ab, statt uns zu treffen', () => {
  const { s, c } = watchWith('hostile', 'patrol');
  const hurt = newDamage();
  record(hurt, 'patrol', GUNS.patrol![0]!, 20);
  assert.ok(disarmed(hurt, 'patrol'));
  settle(s, c, c.hp - 20, { x: 1400, z: -200 }, hurt);
  assert.equal(c.muted, true);
  c.goals = [{ x: 0, z: -80 }];
  c.shots = 0;
  const life = s.life;
  for (let i = 0; i < 400 && !c.turned; i++) stepWatch(s, 1 / 20);
  assert.equal(c.turned, true);
  assert.equal(s.life, life);
});
test('Zünder: verzögert geht tief hinein, auf Abstand räumt das Deck ab, beides kostet anderswo', () => {
  const at = { x: -24, y: 7.6, z: 0 };
  const plain = newDamage();
  assert.equal(record(plain, 'frigate', at, 100).zone, 'hull');
  const deep = newDamage();
  assert.equal(record(deep, 'frigate', at, 100, DELAY).zone, 'engine');
  assert.ok(deep.way < 1 && plain.way === 1);
  // unter Wasser mehr Wasser
  const [a, b] = [newDamage(), newDamage()];
  record(a, 'frigate', { x: 0, y: 1, z: 0 }, 100);
  record(b, 'frigate', { x: 0, y: 1, z: 0 }, 100, DELAY);
  assert.ok(b.flood > a.flood);
  const burst = newDamage();
  const bow = GUNS.frigate![0]!;
  const hit = record(burst, 'frigate', { x: bow.x, y: 2, z: 0 }, 100, PROXIMITY);
  assert.equal(hit.zone, 'hull');
  assert.equal(burst.flood, 0);
  assert.ok(burst.dead.includes(0) && burst.dead.length < GUNS.frigate!.length);
  assert.ok(hit.damage < 100);
  // kleine Boote: der verzögerte Zünder geht glatt hindurch
  assert.ok(punch({ damage: 100, fuze: DELAY }, shipById('dinghy')) < 100 && punch({ damage: 100, fuze: DELAY }, shipById('frigate')) > 100);
  assert.equal(punch({ damage: 100 }, shipById('frigate')), 100);
});
test('Zielpunkt des Suchkopfs liegt in der gewählten Zone', () => {
  for (const { id } of [...SHIPS, ...LAND]) for (const [aim, zone] of [[2, 'engine'], [3, 'bridge']] as const) {
    if (!planOf(id)[zone]) assert.deepEqual(aimPoint(id, aim), aimPoint(id));
    else assert.equal(zoneAt(id, aimPoint(id, aim).x, aimPoint(id, aim).y), zone, `${id} ${zone}`);
  }
  for (const s of SHIPS) assert.ok(aimPoint(s.id, 1).y < aimPoint(s.id).y && aimPoint(s.id, 1).y <= lowOf(s.length));
});
