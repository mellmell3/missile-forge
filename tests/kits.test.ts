import test from 'node:test';
import assert from 'node:assert/strict';
import { design, kitName, lacking, ROCKETS, STOCK } from '../src/core/blueprint.ts';
import { chunkAt, insertAt, layout, lengthOf, MAX_LENGTH, missing, parseDesign, stagesOf, type Design } from '../src/core/design.ts';
import { PARTS } from '../src/core/parts.ts';
import { keep, newSave, parseSave } from '../src/core/save.ts';

const ids = (d: Design) => d.map((s) => s.id).join(' ');
const fins = (d: Design) => layout(d).fins.map((f) => f.id).join(' ');
const pieces = (d: Design): Design[] => [...stagesOf(d).map(({ from, to }) => d.slice(from, to + 1)), ...d.map((_, i) => chunkAt(d, i))];

test('Jede Stufe und jedes Teil lässt sich speichern und kommt nach dem Laden gleich zurück', () => {
  for (const [list, folder] of [[STOCK, 'kits'], [ROCKETS, 'rocketKits']] as const) {
    for (const { text } of list) for (const chunk of pieces(design(text))) {
      const save = newSave();
      save.owned = PARTS.map((p) => p.id);
      assert.ok(keep(save, { name: kitName(chunk, []), design: chunk }, folder));
      const again = parseSave(JSON.stringify(save));
      assert.deepEqual(again[folder], save[folder], `${ids(chunk)} ${fins(chunk)}`);
      assert.deepEqual(again.design, save.design);
    }
  }
});
test('Ist etwas falsch, fällt nur diese Baugruppe weg; fehlende Teile bleiben als Entwurf', () => {
  const save = newSave();
  const raw = { ...save, kits: [{ name: 'A', design: [{ id: 'body-1' }] }, { name: 'B', design: [{ id: 'engine-3' }] }, { name: '', design: [{ id: 'body-1' }] }, 7, { name: 'C', design: [] }, { name: 'D', design: [{ id: 'body-1' }, { id: 'nose-1' }] }] };
  assert.deepEqual(parseSave(JSON.stringify(raw)).kits.map((k) => k.name), ['A', 'B']);
  assert.deepEqual(lacking(design('nose-1 engine-3[steel]'), save), ['engine-3', 'steel']);
  const { kits: _, rocketKits: __, ...old } = save;
  assert.deepEqual(parseSave(JSON.stringify(old)), save, 'älterer Spielstand ohne Baugruppen');
});
test('Mit einem Trennring darf eine Kampfrakete beginnen, eine Trägerrakete nicht', () => {
  const owned = PARTS.map((p) => p.id);
  assert.equal(parseDesign([{ id: 'split-1' }, { id: 'body-1' }], owned)?.length, 2);
  assert.equal(parseDesign([{ id: 'ring-1' }, { id: 'tank-1' }], owned, [], true), null);
  assert.equal(parseDesign([{ id: 'split-1' }, { id: 'body-1' }], owned, [], false, true)?.length, 2);
});
test('Einsetzen: untere Stufe hinten dran, vorderste Stufe löst die alte ab, Flossen kommen mit', () => {
  const two = design('nose-2 ballast-1 body-1 engine-2 split-1 body-2 engine-1 | fin-1@1.98 fin-2@4.55');
  const [front, back] = stagesOf(two).map(({ from, to }) => two.slice(from, to + 1));
  assert.ok(front && back);
  const one = design('nose-1 body-1 engine-1 | fin-1@1.2');
  const long = insertAt(one, back)!.design;
  assert.equal(ids(long), 'nose-1 body-1 engine-1 split-1 body-2 engine-1');
  assert.equal(fins(long), 'fin-1 fin-2');
  assert.equal(missing(long), null);
  const swapped = insertAt(long, front)!.design;
  assert.equal(ids(swapped), ids(two));
  assert.equal(fins(swapped), 'fin-1 fin-2');
  // ohne eigenen Antrieb bleibt der alte
  assert.equal(ids(insertAt(one, design('nose-2 charge-1 body-2'))!.design), 'nose-2 charge-1 body-2 engine-1');
  assert.equal(ids(insertAt([], front)!.design), ids(front));
  // zu lang wird abgelehnt
  let d: Design | null = one;
  for (let i = 0; i < 6 && d; i++) d = insertAt(d, back)?.design ?? null;
  assert.equal(d, null);
  assert.ok(lengthOf(long) <= MAX_LENGTH);
});
test('Namen sind kurz und verschieden', () => {
  const back = design('nose-2 body-1 engine-2 split-1 body-2 engine-4 | fin-2@4.0').slice(3);
  const names: string[] = [];
  for (let i = 0; i < 12; i++) names.push(kitName(back, names));
  assert.equal(names[0], 'Turbojet stage');
  assert.equal(new Set(names).size, 12);
  assert.ok(names.every((n) => n.length <= 22));
});
