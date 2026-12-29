import test from 'node:test';
import assert from 'node:assert/strict';
import { design } from '../src/core/blueprint.ts';
import { missing, statsOf } from '../src/core/design.ts';
import { lootOf, LORE, PARTS, partById, type PartId } from '../src/core/parts.ts';
import { REGIONS } from '../src/core/regions.ts';
import { knows, techOf } from '../src/core/research.ts';
import { buy, capture, newSave, orderFor, parseSave, placeOrder, testbed } from '../src/core/save.ts';

const loot = PARTS.filter((p) => p.loot);

test('Jedes Flaggschiff hat genau ein Teil, je aus einem anderen Fach oder anderer Art', () => {
  assert.deepEqual(REGIONS.map((r) => lootOf(r.id).loot), REGIONS.map((r) => r.id));
  assert.equal(loot.length, REGIONS.length);
  assert.equal(new Set(loot.map((p) => p.kind)).size, REGIONS.length);
});
test('Beute gibt es weder am Anfang noch gegen Geld oder Forschung', () => {
  const save = newSave();
  save.coins = 1e9;
  save.tech = [...save.tech, 'spoils'];
  for (const p of loot) {
    assert.ok(!save.owned.includes(p.id));
    assert.ok(!knows(newSave(), techOf(p.id)));
    assert.equal(buy(save, p.id), false, p.id);
  }
  const plan = design('nose-13 body-5 engine-1 | fin-1@1.9');
  const bill = orderFor(save, plan);
  assert.deepEqual([bill.loot, bill.tech, bill.price], ['ocean', null, 0]);
  assert.equal(placeOrder(save, plan), false);
  assert.equal(save.coins, 1e9);
  assert.equal(orderFor(save, design('1111')).loot, null);
  save.era = 1;
  assert.ok(testbed(save).owned.includes('nose-13'), 'im Versuchsbau zum Ausprobieren');
});
test('Versenkt heisst erbeutet, genau einmal; auch wer es schon in Stand 2.16 versenkt hat, bekommt es', () => {
  const save = newSave();
  save.flags.ice = 1;
  assert.deepEqual(capture(save).map((p) => p.id), ['seek-5']);
  assert.deepEqual(capture(save), []);
  const old = { ...newSave(), flags: { home: 2, ash: 1 } };
  const again = parseSave(JSON.stringify(old));
  assert.deepEqual(loot.filter((p) => again.owned.includes(p.id)).map((p) => p.id), ['body-5', 'engine-9']);
  const twice = parseSave(JSON.stringify(again));
  assert.equal(new Set(twice.owned).size, twice.owned.length);
  // ohne Flaggschiff bleibt nichts, auch wenn es im Spielstand steht; ein Entwurf damit fällt weg
  const cheat = parseSave(JSON.stringify({ ...newSave(), owned: ['nose-13', 'nose-2'] }));
  assert.deepEqual([cheat.owned.includes('nose-13'), cheat.owned.includes('nose-2')], [false, true]);
  // der eigene Entwurf mit Beute überlebt das Laden
  save.design = design('nose-1 seek-5 body-1 engine-1 | fin-1@1.9');
  assert.deepEqual(parseSave(JSON.stringify(save)).design, save.design);
});
test('Beute ist anders, nicht einfach besser: kein Kaufteil wird überflüssig', () => {
  const better = (a: PartId, b: PartId) => {
    const [p, q] = [partById(a), partById(b)] as unknown as Record<string, number>[];
    const more = ['damage', 'range', 'power', 'thrift', 'seek', 'lock', 'lift', 'glide', 'fuel'].every((x) => (p![x] ?? 0) >= (q![x] ?? 0));
    const less = ['mass', 'drag', 'length'].every((x) => (p![x] ?? 0) <= (q![x] ?? 0)) && (p!.jet ?? 1) <= (q!.jet ?? 1);
    // Bomblets oder Torpedo sind kein schlechterer Sprengkopf, sondern ein anderer
    return more && less && (!q!.effect || p!.effect === q!.effect);
  };
  for (const p of loot) {
    const same = PARTS.filter((q) => q.kind === p.kind && !q.space && !q.loot);
    assert.deepEqual(same.filter((q) => better(q.id, p.id) && LORE[q.id][0] < 2005).map((q) => q.id), [], `${p.id}: ein Kaufteil aus der gleichen Zeit ist in allem besser`);
    const beaten = same.filter((q) => better(p.id, q.id)).map((q) => q.id);
    assert.ok(beaten.length <= 1, `${p.id} schlägt ${beaten}`);
  }
  for (const text of ['nose-13 body-5 body-5 engine-9 | fin-2@3.3 wing-6@2', 'nose-3 seek-5 body-2 engine-2 | fin-2@3.4']) {
    const d = design(text);
    assert.equal(missing(d), null, text);
    const s = statsOf(d);
    assert.ok(s.speed > 100 && s.range > 1200, JSON.stringify([s.speed, s.range]));
  }
});
