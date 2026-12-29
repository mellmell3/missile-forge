import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checked, drawContract, fits, packContract, parseContract, proven, specText, wildCraft } from '../src/core/contracts.ts';
import { report, STARTER, statsOf } from '../src/core/design.ts';
import { ALL_JETS, jetByTier, tooMuch } from '../src/core/jets.ts';
import { newMission } from '../src/core/mission.ts';
import { PARTS } from '../src/core/parts.ts';
import { deliver, newContract, newSave, parseSave, postOrders } from '../src/core/save.ts';
import { shipById } from '../src/core/ships.ts';

const ALL = PARTS.filter((p) => !p.space).map((p) => p.id);
const EARLY = PARTS.filter((p) => !p.space && p.price <= 350 && !p.loot).map((p) => p.id);
const roll = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;

test('Zufallsrakete: nur eigene Teile, fliegt ruhig, das Flugzeug trägt sie', () => {
  for (const owned of [EARLY, ALL]) for (const tier of ALL_JETS) {
    const random = roll(tier + 3);
    for (let i = 0; i < 12; i++) {
      const d = wildCraft(owned, random, jetByTier(tier))!;
      assert.ok(d, `${owned.length} Teile, Flugzeug ${tier}`);
      assert.deepEqual(report(d), []);
      assert.equal(tooMuch(jetByTier(tier), d), null);
      assert.ok(d.every((s) => owned.includes(s.id) && s.fins.every((f) => owned.includes(f.id))));
    }
  }
  assert.equal(wildCraft([], roll(1)), null);
});

test('Aufträge: gleiche Zahl gleicher Auftrag, lesbar, zwei bis drei Bedingungen, immer zu schaffen', () => {
  const seen = new Set<string>();
  const kinds = new Set<string>();
  for (const [owned, tier] of [[EARLY, 1], [ALL, 4]] as const) for (let seed = 1; seed < 26; seed++) {
    const shop = { owned, jet: jetByTier(tier), worth: 900, now: STARTER };
    const c = drawContract(seed, shop)!;
    assert.deepEqual(drawContract(seed, shop), c);
    assert.deepEqual(parseContract(packContract(c)), c);
    assert.ok(c.specs.length >= 2 && c.specs.length <= 3 && c.coins >= 100 && c.coins <= 900);
    assert.ok(!fits(c, STARTER), packContract(c));
    for (const s of c.specs) { kinds.add(s.key); assert.ok(specText(s).length < 26, specText(s)); }
    seen.add(packContract(c).split('|')[1]!);
    // eine Rakete aus eigenen Teilen, die alles zugleich kann, lässt sich finden
    const random = roll(seed * 7 + 1);
    const part = c.specs.flatMap((s) => (s.key === 'has' ? [s.part] : []))[0];
    let ok = false;
    for (let i = 0; i < 2600 && !ok; i++) { const d = wildCraft(owned, random, shop.jet, part); ok = !!d && fits(c, d); }
    assert.ok(ok, `unlösbar: ${packContract(c)}`);
  }
  assert.ok(seen.size > 40, String(seen.size));
  assert.ok(kinds.size >= 8, [...kinds].join());
});

test('kaputte Aufträge gelten nicht', () => {
  for (const x of [null, '', 'LANTERN', 'LANTERN|mass:650|100|9', 'NOPE|mass:650,range:3000|100|9', 'LANTERN|mass:650,range:x|100|9', 'LANTERN|mass:650,has:tank-1|100|9', 'LANTERN|mass:1,mass:2,mass:3,mass:4|1|1']) assert.equal(parseContract(x), null, String(x));
  assert.equal(parseContract('LANTERN|mass:650,range:3000|99999999|-4')!.coins, 9000);
});

test('geliefert ist er erst mit einem Treffer genau dieser Rakete', () => {
  const c = parseContract('LANTERN|parts:6,range:500|300|10')!;
  assert.deepEqual(checked(c, STARTER), [true, true]);
  const shot = { zone: null, near: 0, mass: 100, seeker: false, low: false, silenced: false } as const;
  const m = newMission(shipById('trawler'));
  m.shots.push({ ...shot, outcome: 'miss', design: STARTER }, { ...shot, outcome: 'hit', design: STARTER.slice(1) }, { ...shot, outcome: 'hit' });
  assert.ok(!proven(c, m));
  m.shots.push({ ...shot, outcome: 'hit', design: STARTER });
  assert.ok(proven(c, m));
  const save = newSave();
  save.contract = packContract(c);
  assert.equal(deliver(save, m)!.coins, 300);
  assert.deepEqual([save.contract, save.contracts, save.science], ['', 1, 10]);
  assert.equal(deliver(save, m), null);
});

test('Brett: kommt nach dem ersten Kutter, bleibt hängen, überlebt das Speichern', () => {
  const save = newSave();
  postOrders(save, '2026-12-29');
  assert.equal(save.contract, '');
  save.owned = [...EARLY];
  save.sunk = { dinghy: 1, speedboat: 1, trawler: 1 };
  postOrders(save, '2026-12-29');
  const first = save.contract;
  assert.ok(parseContract(first));
  postOrders(save, '2026-12-30');
  assert.equal(save.contract, first);
  newContract(save);
  assert.notEqual(save.contract, first);
  assert.equal(parseSave(JSON.stringify(save)).contract, save.contract);
  assert.equal(parseSave(JSON.stringify({ ...save, contract: 'quatsch' })).contract, '');
  assert.ok(statsOf(save.design).range > 0);
});
