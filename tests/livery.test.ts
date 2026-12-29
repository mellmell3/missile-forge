import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanNumber, cleanTail, LIVERY, lookOf, MOST_KILLS, paintById, PAINTS, paintOpen } from '../src/core/livery.ts';
import { loadSave, newSave, storeSave } from '../src/core/save.ts';

const box = (): Storage => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as Storage;
};

test('Bordnummer und Kennung lassen nur durch, was auf die Haut passt', () => {
  assert.equal(cleanNumber('3x07 9'), '307');
  assert.equal(cleanTail('n9kz'), 'NK');
  assert.equal(cleanTail('ä7'), '');
  assert.equal(cleanNumber(''), '');
});
test('Farben kommen mit dem Baujahr der Flugzeuge', () => {
  assert.deepEqual(PAINTS.filter((p) => paintOpen(p, [0])).map((p) => p.id), ['factory', 'sea']);
  assert.equal(paintOpen(paintById('silver'), [0, 1]), true);
  assert.equal(paintOpen(paintById('ghost'), [0, 1, 2, 3]), false);
  assert.equal(PAINTS.every((p) => paintOpen(p, [0, 1, 2, 3, 4])), true);
});
test('Aussehen: ab Werk ohne Angaben, sonst je Flugzeug; höchstens so viele Marken wie Platz ist', () => {
  assert.deepEqual(lookOf({ sunk: {} }, 2), { ...LIVERY, paint: 'factory', kills: 0 });
  const look = lookOf({ sunk: { dinghy: 30, carrier: 2 }, paint: { 2: 'sea' }, livery: { number: '', tail: 'A' } }, 2);
  assert.deepEqual(look, { number: '', tail: 'A', paint: 'sea', kills: MOST_KILLS });
  assert.equal(lookOf({ sunk: {}, paint: { 2: 'sea' } }, 1).paint, 'factory');
});
test('Spielstand behält Farbe und Nummer und verwirft Unsinn', () => {
  const store = box();
  const save = newSave();
  storeSave(store, Object.assign(save, { paint: { 1: 'silver' }, livery: { number: '307', tail: 'NK' } }));
  assert.deepEqual([loadSave(store).paint, loadSave(store).livery], [{ 1: 'silver' }, { number: '307', tail: 'NK' }]);
  storeSave(store, Object.assign(newSave(), { paint: { 1: 'pink', 9: 'sea' }, livery: { number: 12 } }) as never);
  assert.deepEqual([loadSave(store).paint, loadSave(store).livery], [undefined, undefined]);
  storeSave(store, newSave());
  assert.equal('paint' in loadSave(store), false);
});
