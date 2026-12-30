import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONTRACTS, judge } from '../src/bureau/contracts.ts';
import { newFins, newSection, SEEKERS, starter, type Burn, type Design, type Kind, type NoseShape, type SeekerId } from '../src/bureau/parts.ts';
import { rate } from '../src/bureau/ratings.ts';

/** quick builder: diameter, nose, seeker, then [kind, length, burn] */
function make(dia: number, shape: NoseShape, seeker: SeekerId, noseLen: number, parts: [Kind, number, Burn?][], fin: number): Design {
  const sections = [{ ...newSection('nose', dia, noseLen), shape, seeker }, ...parts.map(([k, l, burn]) => ({ ...newSection(k, dia, l), ...(burn ? { burn } : {}) }))];
  const last = sections.at(-1)!;
  const f = { ...newFins(last, true), span: dia * fin, root: Math.min(last.len, dia * 1.3), tip: dia * 0.8 };
  const fins = [f];
  if (last.kind === 'booster') {
    const home = sections.at(-2)!;
    fins.push({ ...newFins(home, true), span: dia * fin, root: dia * 1.3, tip: dia * 0.8 });
    f.span = dia * 0.7;
  }
  return { name: 'x', paint: 0xd9d6ca, sections, fins };
}
const SOLUTIONS: Record<string, Design> = {
  drone: starter(),
  dogfight: make(0.14, 'round', 'heat', 0.25, [['guidance', 0.35], ['warhead', 0.3], ['motor', 1.7]], 1.6),
  defense: make(0.32, 'ogive', 'radar', 0.8, [['guidance', 0.4], ['warhead', 0.4], ['motor', 2.7]], 0.9),
  patrol: make(0.34, 'ogive', 'radar', 0.7, [['guidance', 0.4], ['warhead', 0.8], ['motor', 2.8]], 0.8),
  bomber: make(0.38, 'ogive', 'radar', 1, [['guidance', 0.4], ['warhead', 0.45], ['motor', 2.4], ['booster', 2.2]], 1),
  radar: make(0.26, 'ogive', 'hunter', 0.7, [['guidance', 0.35], ['warhead', 0.6], ['motor', 2.4]], 0.9),
  skimmer: make(0.2, 'ogive', 'heat2', 0.5, [['guidance', 0.5], ['warhead', 0.28], ['motor', 2.4, 'quick']], 1.7),
  frigate: make(0.34, 'ogive', 'radar2', 0.6, [['guidance', 0.35], ['warhead', 1.12], ['cruise', 1.5], ['booster', 0.9]], 0.9),
  intercept: make(0.3, 'needle', 'radar2', 0.9, [['guidance', 0.3], ['warhead', 0.4], ['motor', 2.7]], 0.9),
  flagship: make(0.54, 'needle', 'radar2', 1.6, [['guidance', 0.4], ['warhead', 0.76], ['motor', 2.6], ['booster', 3]], 0.9)
};
for (const c of CONTRACTS) test(`contract ${c.id} can be won`, () => {
  const d = SOLUTIONS[c.id]!;
  const v = judge(d, c);
  assert.ok(v.ready && v.hit, JSON.stringify({ faults: rate(d, c.from === 'air').faults, bad: v.checks.filter((k) => !k.ok), all: v.checks.map((k) => `${k.id} ${k.have}/${k.want}`) }));
});
test('no single design wins everything', () => {
  for (const d of Object.values(SOLUTIONS)) assert.ok(CONTRACTS.filter((c) => { const v = judge(d, c); return v.ready && v.hit; }).length <= 4);
});
test('the first two contracts need no bought parts', () => {
  for (const id of ['drone', 'dogfight', 'defense', 'patrol']) assert.equal(SEEKERS[SOLUTIONS[id]!.sections[0]!.seeker!].price, 0);
});
test('steering fins on the booster do not count', () => {
  const d = SOLUTIONS.bomber!;
  assert.ok(rate({ ...d, fins: d.fins.slice(0, 1) }).faults.length);
});
test('faults block the launch', () => {
  const d = starter();
  d.fins = [];
  assert.equal(judge(d, CONTRACTS[0]!).ready, false);
});
