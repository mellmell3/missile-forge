import test from 'node:test';
import assert from 'node:assert/strict';
import { design, lacking, ROCKETS, STOCK } from '../src/core/blueprint.ts';
import { mount, type Design } from '../src/core/design.ts';
import { aimsOf, cleanTrim, METALS, PARTS, type Metal, type Trim } from '../src/core/parts.ts';
import { freeName, keep, newSave, parseSave } from '../src/core/save.ts';
import { readShared, shareText } from '../src/core/share.ts';

const same = (name: string, d: Design, space: boolean) => {
  const text = shareText({ name, design: d }, space);
  assert.deepEqual(readShared(text), { name, design: d, space }, text);
  return text;
};

test('Jeder mitgelieferte Entwurf kommt als Text hin und gleich zurück', () => {
  for (const { name, text } of STOCK) same(name, design(text), false);
  for (const { name, text } of ROCKETS) same(name, design(text), true);
  assert.equal(shareText({ name: 'Trainer', design: design('nose-1[c2] body-1[s2] engine-1 | fin-1@1.8') }), 'MF1 missile nose-1[c2] body-1[s2] engine-1 | fin-1@1:0.9 # Trainer');
});
test('Jede Anpassung an jedem Teil bleibt erhalten', () => {
  // je Teil jeden Wert, den cleanTrim gelten lässt
  const values: Trim[] = [];
  for (let n = -6; n < 101; n++) values.push({ size: n }, { color: n }, { wrap: 1, tint: n }, { wrap: n }, { fill: n }, { limit: n }, { cells: n }, { drop: n }, { fuze: n }, { decal: n }, { decal: 1, serial: n }, { count: n } as Trim, { turn: n * 15 });
  for (const m of Object.keys(METALS) as Metal[]) values.push({ metal: m });
  let checked = 0;
  for (const part of PARTS) {
    const base = design(part.space ? 'sat-1 tank-2 tank-2 bell-1' : 'nose-1 body-3 body-2 engine-1');
    const seen = new Set<string>();
    for (const v of [...values, ...aimsOf(part.id).map((aim) => ({ aim }))]) {
      const trim = cleanTrim(part.id, v);
      const key = JSON.stringify(trim);
      if (seen.has(key)) continue;
      seen.add(key);
      let d: Design | null;
      if ('reach' in part) d = mount(base, { id: part.id, ...trim } as never, 2.4);
      else {
        const s = { id: part.id, ...trim, fins: [] } as Design[number];
        d = part.kind === 'nose' ? [s, ...base.slice(1)] : part.kind === 'engine' ? [...base.slice(0, -1), s] : part.kind === 'split' ? [...base.slice(0, 2), base.at(-1)!, s, ...base.slice(2)] : [base[0]!, s, base.at(-1)!];
      }
      if (!d) continue;
      same('X', d, !!part.space);
      checked++;
    }
  }
  assert.ok(checked > 1500, `${checked} geprüft`);
});
test('Fremder Text: Umbruch und Gruss stören nicht, Unsinn kommt nicht herein', () => {
  const text = shareText({ name: 'Sea Lance', design: design(STOCK.at(-1)!.text) });
  assert.equal(readShared(`Hey, try this one:\n${text.replaceAll(' ', '\n  ')}\n`)?.name, 'Sea Lance');
  for (const bad of ['', 'hello', 'MF1 missile # X', 'MF1 missile nose-99 # X', 'MF1 missile constructor # X', 'MF1 missile nose-1[__proto__] # X', 'MF1 missile nose-1[toString] body-1 engine-1 # X', 'MF1 missile nose-1 body-1 engine-1 | fin-1@9:1 # X',
    'MF1 missile nose-1 body-1 engine-1 | fin-1@1.2 # X', 'MF1 rocket nose-1 body-1 engine-1 # X', 'MF1 missile sat-1 tank-1 bell-1 # X', 'MF2 missile nose-1 body-1 engine-1 # X', `MF1 missile ${'body-3 '.repeat(20)}# X`, `MF1 missile ${'nose-1 '.repeat(900)}# X`]) {
    assert.equal(readShared(bad), null, bad.slice(0, 60));
  }
  const odd = readShared('MF1 missile nose-1 body-1[s99,c999] engine-1 # <img src=x onerror=alert(1)> and more');
  assert.deepEqual(odd, { name: '<img src=x onerror=ale', design: design('nose-1 body-1[s5] engine-1'), space: false }, 'Werte begrenzt, Name gekürzt und nur Text');
});
test('Ein fremder Plan schenkt keine Teile und ersetzt keinen eigenen', () => {
  const save = newSave();
  const got = readShared(shareText({ name: 'Sledge', design: design('nose-4 body-2 engine-2 | fin-3@1.8') }))!;
  assert.ok(lacking(got.design, save).includes('nose-4'));
  keep(save, { name: 'Sledge', design: design('1111') });
  assert.equal(freeName(save.crafts, got), 'Sledge 2');
  keep(save, { name: freeName(save.crafts, got), design: got.design });
  assert.equal(freeName(save.crafts, got), 'Sledge 2', 'noch einmal derselbe Plan: kein dritter Eintrag');
  const again = parseSave(JSON.stringify(save));
  assert.deepEqual(again.crafts.map((c) => c.name), ['Sledge', 'Sledge 2']);
  assert.ok(!again.owned.includes('nose-4'));
  const r = design(ROCKETS.at(-1)!.text);
  keep(save, { name: 'Overwatch', design: r }, 'rockets');
  assert.deepEqual(parseSave(JSON.stringify(save)).rockets, [{ name: 'Overwatch', design: r }], 'auch Trägerraketen mit fehlenden Teilen bleiben in der Mappe');
});
