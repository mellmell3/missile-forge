import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { balanceOf, fromCode, layout, missing, mount, parseDesign, statsOf, trimAll, trimAt, type Design } from '../src/core/design.ts';
import { PARTS } from '../src/core/parts.ts';

/** Raketen ohne Stufen dürfen sich nie ändern: daran hängen alle Wachen. Neu schreiben: GOLDEN=1 node --test tests/golden.test.ts */
const FILE = new URL('./golden.json', import.meta.url);
const all = PARTS.filter((p) => !p.space).map((p) => p.id);
const build = (...ids: string[]): Design => parseDesign(ids.map((id) => ({ id, fins: [] })), all, ['steel', 'carbon'])!;
const with_ = (d: Design, ...fins: [string, number][]) => fins.reduce((n, [id, z]) => mount(n, id as 'fin-1', z)!, d);
const folding = with_(build('nose-6', 'body-2', 'body-3', 'engine-4'), ['fin-2', 5.7], ['wing-5', 2.72]);
const designs: Record<string, Design> = {
  start: fromCode('1111'), 2222: fromCode('2222'), 4333: fromCode('4333'), 3123: fromCode('3123'), folding,
  charge: with_(build('nose-5', 'charge-1', 'body-2', 'brain-1', 'body-1', 'engine-5'), ['wing-4', 2.95], ['fin-2', 4.6]),
  steel: trimAll(fromCode('4333'), { metal: 'steel' }), carbon: trimAll(folding, { metal: 'carbon' }),
  long: trimAt(fromCode('1111'), { section: 1 }, { size: 4 })!, noFins: build('nose-1', 'body-1', 'engine-1'), wild: with_(build('nose-1', 'body-3', 'engine-3'), ['fin-3', 0.7])
};
test('Einstufige Raketen haben genau die gleichen Werte wie in Stand 2.1', () => {
  const now = Object.fromEntries(Object.entries(designs).map(([name, d]) => [name, { d, stats: statsOf(d), balance: balanceOf(d), layout: layout(d), missing: missing(d) }]));
  if (process.env.GOLDEN) writeFileSync(FILE, JSON.stringify(now, null, 1));
  const was = JSON.parse(readFileSync(FILE, 'utf8')) as typeof now;
  // Wirkung der Spitze kam erst mit 2.11 dazu und ändert keine Zahl
  for (const x of Object.values(now)) delete x.stats.effect;
  for (const [name, w] of Object.entries(was)) {
    assert.deepEqual(parseDesign(w.d, all, ['steel', 'carbon']), designs[name], `${name}: Bauplan liest sich gleich`);
    assert.deepEqual(JSON.parse(JSON.stringify({ stats: now[name]!.stats, balance: now[name]!.balance, layout: { length: now[name]!.layout.length, starts: now[name]!.layout.starts, hull: now[name]!.layout.hull } })), { stats: w.stats, balance: w.balance, layout: { length: w.layout.length, starts: w.layout.starts, hull: w.layout.hull } }, name);
    assert.equal(now[name]!.missing, w.missing);
  }
});
