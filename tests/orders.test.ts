import assert from 'node:assert/strict';
import { test } from 'node:test';
import { design as plan } from '../src/core/blueprint.ts';
import { balanceOf, lengthOf, missing, statsOf } from '../src/core/design.ts';
import { merit, newRibbons, RANKS, rankOf, RIBBONS } from '../src/core/career.ts';
import { planOf, punch } from '../src/core/damage.ts';
import { DUTIES } from '../src/core/duties.ts';
import { GUNS } from '../src/core/flak.ts';
import { jetNeeded } from '../src/core/jets.ts';
import { applyHit, bonuses, CLOSE, fire, newMission, payout, streakOver, type Mission, type Shot } from '../src/core/mission.ts';
import { DAILY, daily, dayOf, draft, idOf, meets, meetsSpace, meetsWatch, parseOrder, POUND, reward, RULES, wording, type Order, type Reach, type RuleId } from '../src/core/orders.ts';
import { PARTS, sectionPart, type SectionId } from '../src/core/parts.ts';
import { TECHS } from '../src/core/research.ts';
import { carryOut, countKill, honors, isUnlocked, newSave, openings, parseSave, postOrders, swapOrder } from '../src/core/save.ts';
import { gapTo, LAND, shipById, SHIPS, TARGETS, type ShipId } from '../src/core/ships.ts';

const ALL: Reach = { tech: TECHS.map((x) => x.id), science: 0, era: 8, ships: SHIPS.map((s) => s.id), land: LAND.map((s) => s.id), duties: DUTIES.map((d) => d.id) };
const shot = (more: Partial<Shot> = {}): Shot => ({ outcome: 'hit', zone: 'hull', near: 0, mass: 400, seeker: false, low: false, silenced: false, ...more });
function sunk(ship: ShipId, shots: Partial<Shot>[]): Mission {
  const m = newMission(shipById(ship));
  for (const s of shots) {
    fire(m);
    m.shots.push(shot(s));
  }
  applyHit(m, m.ship.hp);
  return m;
}
const on = (ship: ShipId, rule: RuleId): Order => ({ kind: 'ship', ship, rule, n: RULES[rule].fits(ship, ALL)! });

/** alle einstufigen Raketen, die sich zu bauen lohnen */
const FLEET = (() => {
  const noses = PARTS.filter((p) => p.kind === 'nose' && !p.space && p.damage).map((p) => p.id);
  const engines = PARTS.filter((p) => p.kind === 'engine' && !p.space).map((p) => p.id);
  const out = [];
  for (const n of noses) for (const x of ['', 'charge-1', 'charge-2']) for (const b of ['body-1 body-1', 'body-2', 'body-2 body-1', 'body-2 body-2', 'body-4 body-4', 'body-4 body-3']) for (const e of engines) {
    const stack = `${n} ${x} ${b} ${e}`.replace(/\s+/g, ' ');
    const bare = plan(stack);
    if (bare.length !== stack.split(' ').length) continue;
    const d = plan(`${stack} | fin-2@${(lengthOf(bare) - sectionPart(e as SectionId).length - 0.3).toFixed(2)}`);
    if (missing(d) || balanceOf(d).mood === 'wild') continue;
    out.push({ stats: statsOf(d), mass: balanceOf(d).mass, jet: jetNeeded(d).tier });
  }
  return out;
})();

test('Jeder Befehl ist machbar: Bereich vorhanden, Reichweite, Schaden und Gewicht gehen auf', () => {
  assert.ok(FLEET.length > 500);
  for (const ship of TARGETS) {
    const far = FLEET.filter((x) => x.stats.range > ship.distance * 1.1 && x.stats.agility > 13);
    const few = RULES.few.fits(ship.id, ALL);
    if (few !== null) {
      assert.ok(few < ship.missiles, `${ship.id}: strenger als ohne Befehl`);
      const jet = ship.reward > 5000 ? 4 : 3;
      assert.ok(far.some((x) => x.jet <= jet && punch(x.stats, ship) * few >= ship.hp * 1.02), `${ship.id}: ${few} Raketen reichen`);
    }
    const light = RULES.light.fits(ship.id, ALL);
    if (light !== null) assert.ok(far.filter((x) => x.mass <= light * POUND && punch(x.stats, ship) * (ship.missiles - 1) >= ship.hp).length >= 3, `${ship.id}: unter ${light} Pfund`);
    if (RULES.bridge.fits(ship.id, ALL) !== null) assert.ok(planOf(ship.id).bridge);
    if (RULES.gun.fits(ship.id, ALL) !== null) assert.ok(GUNS[ship.id]!.length > 1);
    // für jedes Schiff gibt es Auswahl
    assert.ok(Object.values(RULES).filter((r) => r.fits(ship.id, ALL) !== null).length >= (ship.id === 'dinghy' ? 1 : 3), ship.id);
  }
});

test('Befehle zählen nur, wenn das Schiff sinkt und die Bedingung stimmt', () => {
  assert.ok(meets(on('patrol', 'few'), sunk('patrol', [{}, {}])));
  assert.ok(!meets(on('patrol', 'few'), sunk('patrol', [{}, {}, {}])));
  assert.ok(!meets(on('patrol', 'few'), sunk('corvette', [{}])));
  const alive = newMission(shipById('patrol'));
  alive.shots.push(shot());
  assert.ok(!meets(on('patrol', 'few'), alive));
  assert.ok(meets(on('frigate', 'clean'), sunk('frigate', [{}, { outcome: 'guard' }, { outcome: 'sunk' }])));
  assert.ok(!meets(on('frigate', 'clean'), sunk('frigate', [{ outcome: 'shot' }, {}])));
  assert.ok(meets(on('frigate', 'bridge'), sunk('frigate', [{ zone: 'bridge' }, {}])) && !meets(on('frigate', 'bridge'), sunk('frigate', [{}])));
  assert.ok(meets(on('frigate', 'low'), sunk('frigate', [{ low: true }])) && !meets(on('frigate', 'low'), sunk('frigate', [{}])));
  // im tiefen Anflug wird erst kurz vor dem Ziel ausgelöst: Der Treffer zählt, ein Fehlschuss nicht
  assert.ok(meets(on('frigate', 'low'), sunk('frigate', [{ run: 'low' }])) && !meets(on('frigate', 'low'), sunk('frigate', [{ run: 'low', outcome: 'miss' }, {}])));
  assert.ok(!meets(on('frigate', 'light'), sunk('frigate', [{ mass: 700 }])) && meets(on('frigate', 'light'), sunk('frigate', [{ mass: 450 }])));
  assert.ok(!meets(on('frigate', 'hand'), sunk('frigate', [{ seeker: true }])));
  assert.ok(meets(on('cruiser', 'escort'), sunk('cruiser', [{ outcome: 'guard', silenced: true }, {}])));
  assert.ok(meetsWatch({ kind: 'watch', duty: 'ghost', n: 5 }, 'ghost', 5.5) && !meetsWatch({ kind: 'watch', duty: 'ghost', n: 5 }, 'ghost', 4.5));
  assert.ok(meetsSpace({ kind: 'space', sat: 'sat-2' }, 'sat-2'));
  const moon = parseOrder('space:moon-1')!;
  assert.ok(meetsSpace(moon, 'moon-1') && !meetsSpace(moon, 'sat-1') && idOf(moon) === 'space:moon-1');
  assert.equal(wording(moon).task, 'Hit the moon.');
  assert.ok(reward(moon).coins > reward(parseOrder('space:sat-1')!).coins);
  assert.equal(parseOrder('space:cap-1'), null);
});

test('Entwürfe: gleich für gleiche Zahl, lesbar, nie doppelt am Brett', () => {
  for (let seed = 1; seed < 400; seed++) {
    const orders: Order[] = [];
    for (const slot of [0, 1, 2]) orders.push(draft(slot, seed + slot, ALL, orders));
    assert.deepEqual(orders[0], draft(0, seed, ALL, []));
    assert.equal(orders[0]!.kind === 'ship' && orders[0]!.ship, 'battleship');
    const [a, b] = orders;
    if (a?.kind === 'ship' && b?.kind === 'ship') assert.ok(a.ship !== b.ship && a.rule !== b.rule);
    for (const o of orders) {
      assert.deepEqual(parseOrder(idOf(o)), o);
      const { task, rule } = wording(o);
      assert.ok(task.length < 48 && rule.length < 44, `${task} ${rule}`);
      assert.ok(reward(o).coins > 0 && reward(o).science > 0);
    }
  }
  // ganz am Anfang gibt es nur das Skiff und die erste Wache
  const first = openings(newSave());
  assert.deepEqual(first.ships, ['dinghy']);
  assert.deepEqual(first.duties, ['first']);
  for (let seed = 1; seed < 50; seed++) for (const slot of [0, 1, 2]) assert.ok(parseOrder(idOf(draft(slot, seed, first))));
  for (const junk of ['', 'ship:nope:few:1', 'ship:patrol:few:x', 'watch:first:9', 'space:sat-99', 5, null, 'ship:freighter:few:1']) assert.equal(parseOrder(junk), null);
});

test('Tagesbefehl: am gleichen Tag gleich, doppelt bezahlt, bleibt auch wenn ein Schiff frei wird', () => {
  assert.equal(dayOf(new Date(2026, 11, 9, 23, 59)), '2026-12-09');
  assert.deepEqual(daily('2026-12-29', ALL), daily('2026-12-29', ALL));
  const days = new Set(Array.from({ length: 28 }, (_, i) => idOf(daily(`2027-02-${String(i + 1).padStart(2, '0')}`, ALL))));
  assert.ok(days.size > 9, `${days.size} verschiedene`);
  const save = newSave();
  postOrders(save, '2026-12-29');
  const { id } = save.daily;
  save.sunk.dinghy = 1;
  postOrders(save, '2026-12-29');
  assert.equal(save.daily.id, id);
  const o = parseOrder(id)!;
  const before = save.science;
  const all = carryOut(save, (x) => idOf(x) === id);
  const day = all.find((c) => c.daily)!;
  assert.equal(day.coins, reward(o).coins * DAILY);
  assert.equal(save.science - before, all.reduce((n, c) => n + c.science, 0));
  assert.equal(save.dailies, 1);
  assert.equal(carryOut(save, (x) => idOf(x) === id).length, 0);
  postOrders(save, '2026-12-30');
  assert.ok(!save.daily.done && save.daily.day === '2026-12-30');
});

test('Brett: erfüllte Befehle machen Platz, Tauschen gibt einen anderen', () => {
  const save = newSave();
  save.sunk = { dinghy: 1, speedboat: 1, trawler: 1 };
  postOrders(save, '2026-12-29');
  assert.equal(save.orders.length, 3);
  const [first, second] = save.orders;
  assert.equal(carryOut(save, (o) => idOf(o) === first).filter((c) => !c.daily).length, 1);
  assert.equal(save.orders[0], '');
  assert.equal(save.ordersDone, 1);
  postOrders(save, '2026-12-29');
  assert.ok(parseOrder(save.orders[0]) && save.orders[1] === second);
  const old = save.orders[1];
  swapOrder(save, 1);
  assert.notEqual(save.orders[1], old);
  assert.ok(parseOrder(save.orders[1]));
});

test('Zulagen: Volltreffer, Serie und knapp daneben, viel weniger als ein Treffer', () => {
  const m = newMission(shipById('frigate'));
  m.shots.push(shot({ zone: 'magazine' }), shot({ zone: 'bridge' }), shot({ outcome: 'miss', near: 15 }), shot({ outcome: 'shot', near: 3 }));
  assert.deepEqual(bonuses(m, 0).map((e) => e.label), ['2 direct hits', 'Near miss']);
  assert.deepEqual(streakOver(m.shots, 5), { now: 0, best: 7, paid: 2 });
  assert.equal(bonuses(m, 5).find((e) => /row/.test(e.label))!.label, '7 hits in a row');
  for (const { id } of SHIPS) {
    const ship = shipById(id);
    const near = newMission(ship);
    for (let i = 0; i < ship.missiles; i++) near.shots.push(shot({ outcome: 'miss', near: 0 }));
    const hit = newMission(ship);
    applyHit(hit, ship.hp / ship.missiles);
    assert.ok(bonuses(near, 0).reduce((n, e) => n + e.coins, 0) / ship.missiles < payout(hit).hits, `${id}: danebenschiessen lohnt sich nicht`);
  }
  const wide = newMission(shipById('frigate'));
  wide.shots.push(shot({ outcome: 'miss', near: CLOSE + 1 }), shot({ outcome: 'miss', near: Infinity }));
  assert.deepEqual(bonuses(wide, 9), [{ label: '9 hits in a row', coins: 0 }].filter((e) => e.coins));
});

test('Abstand zur Bordwand', () => {
  const at = { x: 100, z: 50, heading: 0 };
  const ship = { length: 100, beam: 20 };
  assert.equal(gapTo(at, ship, { x: 120, y: 2, z: 55 }), 0);
  assert.equal(gapTo(at, ship, { x: 180, y: 2, z: 50 }), 30);
  assert.equal(gapTo(at, ship, { x: 100, y: 2, z: 85 }), 25);
  // Schiff zeigt nach -z
  assert.ok(Math.abs(gapTo({ ...at, heading: Math.PI / 2 }, ship, { x: 100, y: 2, z: -20 }) - 20) < 1e-9);
});

test('Dienstgrad steigt nur, Beförderung zahlt einmal', () => {
  for (const [i, r] of RANKS.entries()) if (i) assert.ok(r.at > RANKS[i - 1]!.at && r.pay > RANKS[i - 1]!.pay);
  const save = newSave();
  assert.equal(rankOf(save), 0);
  let before = 0;
  for (const s of SHIPS) {
    save.sunk[s.id] = 1;
    assert.ok(merit(save) > before);
    before = merit(save);
  }
  const { coins } = save;
  const up = honors(save);
  assert.ok(up.rank && save.coins > coins && save.rank === rankOf(save));
  assert.equal(honors(save).rank, null);
  // alles einmal gut gemacht: ein hoher Offizier, aber noch nicht zuoberst
  for (const d of DUTIES) save.marks[d.id] = 5.5;
  assert.ok(rankOf(save) >= 5 && rankOf(save) < RANKS.length - 1, String(rankOf(save)));
});

test('Bänder: einmal verliehen, jedes erreichbar', () => {
  assert.equal(new Set(RIBBONS.map((r) => r.id)).size, RIBBONS.length);
  const done: string[] = [];
  const full = { ...newSave(), sunk: Object.fromEntries(SHIPS.map((s) => [s.id, 5])), marks: Object.fromEntries(DUTIES.map((d) => [d.id, 6])), firsts: ['x-orbit', 'three'], ordersDone: 10, dailies: 5, best: 10 };
  newRibbons(done, full);
  const one = sunk('patrol', [{ low: true, silenced: true }]);
  one.damage.dark = true;
  newRibbons(done, full, one);
  assert.equal(done.length, RIBBONS.length);
  assert.equal(newRibbons(done, full, one).length, 0);
});

test('Spielstand aus 2.11: Dienstgrad und Bänder ohne Feier, Bretter leer, Erkennungsbuch gefüllt', () => {
  const old = { version: 1, coins: 4200, owned: ['nose-1', 'body-1', 'fin-1', 'engine-1'], sunk: { dinghy: 4, speedboat: 2, trawler: 1, patrol: 1 }, target: 'corvette', marks: { first: 5, colors: 4.5 }, tech: [], science: 12, firsts: ['hit', 'v300'], refits: { rail: 1 } };
  const save = parseSave(JSON.stringify(old));
  assert.equal(save.coins, 4200);
  assert.ok(save.rank > 0 && save.rank === rankOf(save));
  assert.deepEqual(save.ribbons, ['combat']);
  assert.equal(save.kills.dinghy, 4);
  assert.deepEqual(save.orders, []);
  assert.deepEqual(honors(save), { ribbons: [], rank: null });
  postOrders(save, '2026-12-29');
  countKill(save, 'bomber');
  countKill(save, 'airliner');
  save.streak = 4;
  const again = parseSave(JSON.stringify(save));
  assert.deepEqual(again, { ...save, best: 4 });
  assert.equal(again.kills.airliner, undefined);
  // Abschüsse auf Wache schalten keine Schiffe frei
  countKill(save, 'battleship');
  assert.ok(!isUnlocked(save, 'frigate'));
  const broken = parseSave(JSON.stringify({ ...save, orders: ['x', 7, 'ship:patrol:few:2', 'zu viel'], daily: { day: 'heute', id: 'x' }, ribbons: ['nix'], rank: 99, kills: 'nein', streak: -3 }));
  assert.deepEqual(broken.orders, ['', '', 'ship:patrol:few:2']);
  assert.equal(broken.daily.day, '');
  assert.deepEqual(broken.ribbons, []);
  assert.equal(broken.rank, RANKS.length - 1);
  assert.equal(broken.streak, 0);
});
