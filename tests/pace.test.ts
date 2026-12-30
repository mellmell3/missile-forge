import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPace, SCALES, type Pace } from '../src/game/pace.ts';

/** Rechner: fill = Zeit für die Bildpunkte bei voller Auflösung, form = Zeit für Formen und Schatten (sinkt mit der Sparstufe); Bilder kommen im Takt von 60 */
interface Machine { fill: number; form?: number; limit?: number }
const cost = (p: Pace, full: number, { fill, form = 0, limit = 1 / 60 }: Machine) =>
  Math.max(limit, fill * (p.ratio / full) ** 2 * [1, 0.85, 0.7][p.lean]! + form * [1, 0.7, 0.5][p.lean]!);
const run = (p: Pace, full: number, frames: number, m: Machine) => {
  for (let i = 0; i < frames; i++) p.frame(cost(p, full, m));
  return cost(p, full, m);
};
const start = (full: number, place = 'battle') => {
  const p = createPace(full);
  p.enter(place);
  return p;
};
test('Auflösung: flüssig bleibt voll, einzelne Ruckler ändern nichts', () => {
  const p = start(2);
  for (let i = 0; i < 900; i++) p.frame(i % 12 === 0 ? 0.09 : 1 / 60);
  assert.deepEqual([p.ratio, p.lean], [2, 0]);
});
test('Auflösung: zäh sinkt zuerst nur die Auflösung, auf jedem Bildschirm', () => {
  for (const full of [1, 2]) {
    const p = start(full);
    run(p, full, 90, { fill: 0.021 });
    assert.deepEqual([p.ratio, p.lean], [full * SCALES[1], 0]);
    assert.ok(run(p, full, 900, { fill: 0.021 }) <= 1 / 57);
    assert.equal(p.lean, 0);
  }
});
test('Auflösung: ein schwacher Rechner endet bei 60 % und dem billigsten Bild, nie darunter', () => {
  const p = start(1);
  run(p, 1, 3000, { fill: 0.1 });
  assert.deepEqual([p.ratio, p.lean], [0.6, 2]);
  // sehr zäh: gleich auf die unterste Stufe, statt Sekunden mit kleinen Schritten zu verlieren
  const q = start(1);
  run(q, 1, 81, { fill: 0.1 });
  assert.equal(q.ratio, 0.6);
});
test('Auflösung: nach einer ruhigen Zeit findet ein schwacher Rechner wieder hinunter', () => {
  const p = start(1);
  run(p, 1, 3000, { fill: 0.1 });
  assert.deepEqual([p.ratio, p.lean], [0.6, 2]);
  // leichte Szene: es wird schärfer
  run(p, 1, 4000, { fill: 0.012 });
  assert.ok(p.ratio > 0.6 || p.lean < 2);
  run(p, 1, 3000, { fill: 0.1 });
  assert.deepEqual([p.ratio, p.lean], [0.6, 2]);
});
test('Auflösung: hilft weniger Auflösung nicht, bleibt das Bild scharf und wird nur billiger', () => {
  const p = start(1, 'base');
  assert.ok(run(p, 1, 3000, { fill: 0.001, form: 0.022 }) <= 1 / 57);
  assert.deepEqual([p.ratio, p.lean], [1, 1]);
});
test('Auflösung: hilft gar nichts, kommt das volle Bild zurück', () => {
  const p = start(2);
  run(p, 2, 2000, { fill: 0.01, limit: 1 / 30 });
  assert.deepEqual([p.ratio, p.lean], [2, 0]);
});
test('Auflösung: jeder Schirm merkt sich seine Stufe', () => {
  const p = start(2);
  run(p, 2, 90, { fill: 0.021 });
  p.enter('base');
  assert.equal(p.ratio, 2);
  p.enter('battle');
  assert.equal(p.ratio, 1.75);
});
test('Auflösung: wird es leichter, kommt die Schärfe zurück; geht das schief, bleibt es ruhig', () => {
  const p = start(1);
  run(p, 1, 400, { fill: 0.028 });
  assert.ok(p.ratio < 1);
  run(p, 1, 9000, { fill: 0.012 });
  assert.deepEqual([p.ratio, p.lean], [1, 0]);
  // gerade noch flüssig auf der zweiten Stufe: ein Versuch, danach nie mehr hin und her
  const q = start(1);
  let changes = 0;
  for (let i = 0; i < 20000; i++) if (q.frame(cost(q, 1, { fill: 0.021 }))) changes++;
  assert.equal(q.ratio, SCALES[1]);
  assert.equal(changes, 3);
});
