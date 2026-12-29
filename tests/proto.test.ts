import test from 'node:test';
import assert from 'node:assert/strict';
import { design, lacking } from '../src/core/blueprint.ts';
import { METALS, PARTS, partById } from '../src/core/parts.ts';
import { techOf, techOfMetal, withNeeds } from '../src/core/research.ts';
import { interceptors, keep, newSave, orderFor, parseSave, placeOrder, testbed } from '../src/core/save.ts';

const wild = design('nose-3 seek-2 charge-2 body-3 engine-3[steel] | fin-3@4.8');

test('Versuchsbau: alle Teile sind da, aber der Spielstand bekommt keins davon', () => {
  const save = newSave();
  save.era = 7;
  const before = JSON.stringify(save);
  const bed = testbed(save);
  assert.equal(bed.owned.length, PARTS.filter((p) => !p.space).length);
  assert.equal(bed.metals.length, Object.keys(METALS).length);
  assert.equal(JSON.stringify(save), before);
  // 1944 liegt noch kein Teil aus späterer Zeit im Regal
  save.era = 0;
  assert.ok(bed.owned.length > 8 && bed.owned.every((id) => techOf(id).year < 1948) && !bed.metals.length);
  save.era = 7;
  bed.proto = wild;
  assert.equal(save.proto, wild);
  const again = parseSave(JSON.stringify(save));
  assert.deepEqual(again.proto, wild);
  assert.deepEqual([again.owned, again.metals, again.tech, again.design], [save.owned, save.metals, save.tech, save.design]);
});
test('Entwürfe mit fehlenden Teilen bleiben in der Mappe, schiessen aber nie', () => {
  const save = newSave();
  keep(save, { name: 'Wild', design: wild });
  keep(save, { name: 'Plain', design: save.design });
  const again = parseSave(JSON.stringify(save));
  assert.deepEqual(again.crafts, save.crafts);
  assert.deepEqual(interceptors(again).map((i) => i.name), interceptors(save).map((i) => i.name));
  assert.ok(!interceptors(again).some((i) => i.name === 'Wild'));
  // auch ein alter Spielstand ohne Forschung bekommt dadurch nichts geschenkt
  const { tech: _, ...old } = save;
  assert.deepEqual(parseSave(JSON.stringify(old)).tech, parseSave(JSON.stringify({ ...old, crafts: [] })).tech);
});
test('Bestellung: erst forschen, dann alles auf einmal kaufen, genau zum Listenpreis', () => {
  const save = newSave();
  const need = lacking(wild, save);
  const list = orderFor(save, wild);
  assert.deepEqual([...list.parts, ...list.metals], need);
  assert.ok(list.tech);
  save.coins = 1e6;
  assert.equal(placeOrder(save, wild), false);
  assert.equal(save.coins, 1e6);
  save.tech = withNeeds([...list.parts.map((id) => techOf(id).id), ...list.metals.map((m) => techOfMetal(m).id)]);
  const { price, tech } = orderFor(save, wild);
  assert.equal(tech, null);
  assert.equal(price, list.parts.reduce((n, id) => n + partById(id)!.price, 0) + METALS.steel.price);
  save.coins = price - 1;
  assert.equal(placeOrder(save, wild), false);
  assert.equal(save.coins, price - 1);
  save.coins = price + 7;
  assert.equal(placeOrder(save, wild), true);
  assert.equal(save.coins, 7);
  assert.deepEqual(lacking(wild, save), []);
  assert.equal(orderFor(save, wild).price, 0);
});
