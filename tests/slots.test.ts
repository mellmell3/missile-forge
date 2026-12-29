import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DUTIES } from '../src/core/duties.ts';
import { PARTS } from '../src/core/parts.ts';
import { flagOpen, REGIONS } from '../src/core/regions.ts';
import { stateOf, TECHS } from '../src/core/research.ts';
import { isUnlocked, loadSave, newSave, openTo, parseSave, storeSave } from '../src/core/save.ts';
import { slotOf, slotStore, unlockAll } from '../src/core/slots.ts';
import { TARGETS } from '../src/core/ships.ts';

const memory = () => {
  const map = new Map<string, string>();
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
};
test('Testzugang: nach dem Speichern und Laden ist nichts mehr zu', () => {
  const s = parseSave(JSON.stringify(unlockAll(newSave())));
  for (const t of TECHS) assert.equal(stateOf(s, t), 'done', t.id);
  for (const p of PARTS) assert.ok(s.owned.includes(p.id), p.id);
  for (const t of TARGETS) assert.ok(isUnlocked(s, t.id), t.id);
  for (const r of REGIONS) assert.ok(flagOpen(r.id, s.sunk) && s.flags[r.id], r.id);
  assert.equal(openTo(s), DUTIES.length - 1);
  assert.deepEqual(parseSave(JSON.stringify(unlockAll(parseSave(JSON.stringify(s))))), s, 'nochmals öffnen ändert nichts');
});
test('Spielstände bleiben getrennt', () => {
  assert.deepEqual(['', '?base', '?test', '?base&test', '?career'].map(slotOf), ['own', 'own', 'test', 'test', 'career']);
  const disk = memory();
  const own = { ...newSave(), coins: 6110 };
  storeSave(slotStore(disk, 'own'), own);
  const before = disk.map.get('missile-forge');
  storeSave(slotStore(disk, 'test'), unlockAll(loadSave(slotStore(disk, 'test'))));
  storeSave(slotStore(disk, 'career'), newSave());
  assert.equal(disk.map.get('missile-forge'), before);
  assert.equal(loadSave(slotStore(disk, 'own')).coins, 6110);
  assert.equal(loadSave(slotStore(disk, 'career')).coins, 0);
});
