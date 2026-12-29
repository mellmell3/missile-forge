import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPace, type Pace } from '../src/game/pace.ts';

/** cost = Rechenzeit in s bei voller Auflösung; Bilder kommen im Takt von 60 */
const run = (p: Pace, frames: number, cost: number, limit = 1 / 60) => {
  for (let i = 0; i < frames; i++) p.frame(Math.max(limit, cost * (0.3 + 0.7 * (p.ratio / 2) ** 2)));
};
test('Auflösung: flüssig bleibt voll, einzelne Ruckler ändern nichts', () => {
  const p = createPace(2);
  p.enter('battle');
  for (let i = 0; i < 900; i++) p.frame(i % 12 === 0 ? 0.09 : 1 / 60);
  assert.equal(p.ratio, 2);
});
test('Auflösung: zäh sinkt in Stufen und nie unter drei Viertel', () => {
  const p = createPace(2);
  p.enter('battle');
  run(p, 90, 0.021);
  assert.equal(p.ratio, 1.75);
  run(p, 900, 0.06);
  assert.equal(p.ratio, 1.5);
});
test('Auflösung: hilft weniger nichts, kommt das volle Bild zurück', () => {
  const p = createPace(2);
  p.enter('battle');
  run(p, 2000, 0.01, 1 / 30);
  assert.equal(p.ratio, 2);
});
test('Auflösung: jeder Schirm merkt sich seine Stufe', () => {
  const p = createPace(2);
  p.enter('battle');
  run(p, 90, 0.021);
  p.enter('base');
  assert.equal(p.ratio, 2);
  p.enter('battle');
  assert.equal(p.ratio, 1.75);
});
test('Auflösung: einfacher Bildschirm bleibt bei 1', () => {
  const p = createPace(1);
  p.enter('battle');
  run(p, 500, 0.08);
  assert.equal(p.ratio, 1);
});
