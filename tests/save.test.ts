import test from 'node:test';
import assert from 'node:assert/strict';
import { design as plan } from '../src/core/blueprint.ts';
import { STARTER } from '../src/core/design.ts';
import { PARTS } from '../src/core/parts.ts';
import { knows, techOf, TECHS, techOfJet } from '../src/core/research.ts';
import { BACKUP_2, BACKUP_3, bookShift, buy, fishers, keep, loadedFish, loadSave, newSave, parseSave, storeSave } from '../src/core/save.ts';

const box = (start: Record<string, string> = {}) => {
  const data = { ...start };
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; } };
};
/** Spielstand, wie Stand 2.1 und 2.2 ihn schreiben: ohne Forschung */
const old = {
  version: 1, coins: 3100, owned: ['nose-1', 'body-1', 'fin-1', 'engine-1', 'nose-4', 'body-3', 'fin-3', 'engine-3'], metals: ['steel'],
  design: plan('nose-4 body-3 body-1 engine-3 | fin-3@4.6'), sunk: { dinghy: 3, speedboat: 1, trawler: 2 }, target: 'patrol', grades: [5, 4.5], steering: 'finger', sound: false
};

test('alter Spielstand ohne Forschung: nichts geht verloren, Gekauftes gilt als erforscht', () => {
  const s = parseSave(JSON.stringify(old));
  assert.deepEqual(s.design, old.design);
  assert.equal(s.coins, 3100);
  // seit 2.24 und 2.26 gehören fünf Gratisteile dazu
  assert.deepEqual(s.owned.slice().sort(), [...old.owned, 'arm-1', 'body-6', 'nose-14', 'strut-1', 'truss-1'].sort());
  for (const id of s.owned) assert.ok(knows(s, techOf(id)), id);
  assert.ok(knows(s, techOfJet(4)), 'die schwere Spitze braucht das grosse Flugzeug');
  assert.ok(s.science > 100, 'Punkte für alles, was schon geschafft ist');
  assert.equal(s.craft, 'Untitled');
  const store = box({ 'missile-forge': JSON.stringify(old) });
  loadSave(store);
  assert.equal(store.data[BACKUP_2], JSON.stringify(old), 'Sicherung vor der Forschung');
  assert.equal(store.data[BACKUP_3], JSON.stringify(old), 'Sicherung, bevor Noten Namen bekamen');
  assert.deepEqual(s.marks, { first: 5, colors: 4.5 });
});

test('speichern und laden: alles kommt gleich zurück, Punkte werden nicht zweimal gutgeschrieben', () => {
  const s = parseSave(JSON.stringify(old));
  keep(s, { name: 'Long Tom', design: plan('nose-4 body-3 engine-3 | fin-3@3.3') });
  s.science = 17;
  s.firsts = ['hit', 'v300'];
  const store = box();
  storeSave(store, s);
  assert.deepEqual(loadSave(store), s);
  assert.equal(store.data[BACKUP_3], undefined, 'neue Stände brauchen keine Sicherung');
  assert.deepEqual(loadSave(box({ 'missile-forge': JSON.stringify(newSave()) })), newSave());
});

test('kaufen geht erst nach der Forschung', () => {
  const s = newSave();
  s.coins = 99999;
  assert.equal(buy(s, 'engine-3'), false);
  s.tech = ['e2', 'e4'];
  assert.equal(buy(s, 'engine-3'), true);
  // Teile ohne Forschung zerstören keine gespeicherte Rakete
  const cheat = { ...newSave(), owned: PARTS.map((p) => p.id), design: plan('nose-8 body-4 engine-8 | fin-4@3.2') };
  assert.deepEqual(parseSave(JSON.stringify(cheat)).design, cheat.design);
  assert.deepEqual(parseSave('{"version":1,"design":[{"id":"nose-9"}]}').design, STARTER);
});

test('Wache bringt Punkte: das erste Mal viel, dann wenig', () => {
  const s = newSave();
  bookShift(s, 0, 4, 100);
  const first = s.science;
  bookShift(s, 0, 4, 100);
  const again = s.science - first;
  assert.ok(first > 15 && again > 0 && again < first / 2, `${first} ${again}`);
  bookShift(s, 5, 6, 100);
  assert.equal(s.science, first + again, 'gesperrte Wache zählt nicht');
});

test('Raketentorpedo: die Navy stellt einen, eigene nur mit Torpedospitze; die Wahl bleibt gespeichert', () => {
  const save = newSave();
  assert.equal(fishers(save).length, 1);
  save.owned = PARTS.map((p) => p.id);
  save.tech = TECHS.map((x) => x.id);
  save.craft = 'Barracuda One';
  save.design = plan('nose-12 body-3 body-2 engine-3 | fin-2@4.6');
  keep(save, { name: 'Plain', design: plan('nose-2 body-2 engine-2 | fin-2@3') });
  assert.deepEqual(fishers(save).map((x) => x.name).slice(1), ['Barracuda One']);
  save.fish = 'Barracuda One';
  const back = parseSave(JSON.stringify(save))!;
  assert.equal(back.fish, 'Barracuda One');
  assert.equal(loadedFish(back).name, 'Barracuda One');
  assert.ok(loadedFish(back).reach > 1500 && loadedFish(back).speed > 300);
  back.fish = 'Gone';
  assert.equal(loadedFish(back), fishers(back)[0]);
  // alte Stände kennen das Feld nicht
  const { fish: _, ...old } = JSON.parse(JSON.stringify(save));
  assert.equal(parseSave(JSON.stringify(old))!.fish, '');
});
