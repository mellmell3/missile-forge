import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advance, CAMPAIGN, nextTask, tasksOf, watchEra, watchFrom, watchTo } from '../src/core/campaign.ts';
import { DUTIES } from '../src/core/duties.ts';
import { idOf, RULES, wording } from '../src/core/orders.ts';
import { ERAS, eraOf, knows, stateOf, TECHS } from '../src/core/research.ts';
import { carryOut, isUnlocked, newSave, openTo, parseSave } from '../src/core/save.ts';

test('Jede Zeit hat Missionen aus verschiedenen Bereichen, Namen sind eindeutig', () => {
  assert.equal(CAMPAIGN.length, ERAS.length);
  const names = CAMPAIGN.flat().map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  for (const tasks of CAMPAIGN) {
    assert.ok(tasks.length >= 3 && new Set(tasks.map((t) => t.order.kind)).size >= 2);
    for (const { order } of tasks) assert.ok(wording(order).task.length < 48);
  }
  for (let e = 0; e < CAMPAIGN.length; e++) assert.ok(watchFrom(e) <= watchTo(e), `Wachen ${e}`);
  assert.equal(watchTo(CAMPAIGN.length - 1), DUTIES.length - 1);
  assert.equal(watchEra(0), 0);
});
test('Der Reihe nach: abhaken, bezahlen, nächste Zeit; nichts zählt doppelt', () => {
  const s = newSave();
  assert.deepEqual([s.era, nextTask(s)!.name, openTo(s)], [0, 'Coast Patrol', 0]);
  const [first] = tasksOf(s);
  const got = carryOut(s, (o) => o === first!.order);
  assert.deepEqual([got.length, got[0]!.task!.name, s.missions, s.ordersDone], [1, 'Coast Patrol', ['Coast Patrol'], 0]);
  assert.equal(s.science, got[0]!.science);
  assert.equal(carryOut(s, (o) => o === first!.order).length, 0);
  assert.deepEqual(parseSave(JSON.stringify(s)).missions, ['Coast Patrol']);
  for (let era = 0; era < CAMPAIGN.length; era++) assert.equal(advance(s, () => true).opened, era + 1);
  assert.deepEqual([s.era, s.missions, tasksOf(s).length, advance(s, () => true).done.length], [CAMPAIGN.length, [], 0, 0]);
  assert.equal(parseSave(JSON.stringify(s)).era, CAMPAIGN.length);
});
test('Älterer Spielstand ohne Missionen: Nichts, was offen war, geht zu', () => {
  const old = (more: object) => { const { era: _e, missions: _m, ...rest } = newSave(); return parseSave(JSON.stringify({ ...rest, ...more })); };
  assert.equal(old({}).era, 0, 'noch gar nicht begonnen');
  assert.equal(old({ sunk: { dinghy: 1 } }).era, 1);
  // wie ein echter Spielstand: Technik bis 1983, zwei Wachen, bis zur Fregatte
  const s = old({ science: 471, sunk: { dinghy: 8, speedboat: 2, trawler: 3, patrol: 4, corvette: 2, frigate: 3 }, marks: { first: 6, colors: 5.5 },
    tech: ['w2', 'w3', 'w5', 'w7', 'a1', 'a3', 'f1', 'f2', 'f3', 'f4', 'f5', 'e2', 'e4', 'e5', 'b1', 'p1', 'p2', 'p3', 'p4'] });
  assert.equal(s.era, 5);
  assert.ok(isUnlocked(s, 'cruiser') && openTo(s) >= 2);
  for (const t of TECHS.filter((x) => eraOf(x.year) <= 5 && x.needs.every((n) => knows(s, TECHS.find((y) => y.id === n)!)))) assert.notEqual(stateOf(s, t), 'locked', t.id);
  // jede Wache nach der letzten bestandenen war offen und bleibt es
  for (let i = 0; i < DUTIES.length; i++) assert.ok(openTo(old({ marks: Object.fromEntries(DUTIES.slice(0, i + 1).map((d) => [d.id, 4])) })) >= Math.min(i + 1, DUTIES.length - 1), DUTIES[i]!.id);
});
test('«Any way you can» wird nie als gewöhnlicher Befehl gezogen', () => {
  assert.equal(RULES.any.fits('dinghy', newSave()), null);
  assert.equal(idOf(tasksOf({ era: 0 })[0]!.order), 'ship:dinghy:any:0');
});
