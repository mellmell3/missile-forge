import test from 'node:test';
import assert from 'node:assert/strict';
import { attitude, fromDrag, fromKey, fromTilt } from '../src/core/steering.ts';
import { startTrack, stepTrack } from '../src/core/track.ts';
import { SHIPS } from '../src/core/ships.ts';
import { STEP } from '../src/core/flight.ts';

test('Finger: rechts ist rechts, hoch ist hoch, nie über 1', () => {
  const s = fromDrag(40, -40, 78);
  assert.ok(s.x > 0 && s.y > 0);
  const far = fromDrag(900, 900, 78);
  assert.ok(Math.hypot(far.x, far.y) <= 1.001 && far.x > 0.5 && far.y < -0.5);
});

test('Tasten: kurz getippt fein, gehalten voll', () => {
  assert.ok(fromKey(0) > 0.2 && fromKey(0) < 0.5);
  assert.ok(fromKey(0.2) > fromKey(0));
  assert.ok(fromKey(0.5) < 0.8);
  assert.equal(fromKey(9), 1);
});

test('Neigen hoch und quer', () => {
  // Hochformat, 45° zurückgelehnt
  const zero = attitude(45, 0, 0);
  assert.ok(Math.abs(zero.roll) < 1e-9);
  assert.ok(fromTilt(attitude(45, 15, 0), zero).x > 0.2, 'rechts tiefer = rechts');
  assert.ok(fromTilt(attitude(60, 0, 0), zero).y > 0.2, 'Oberkante zu dir = hoch');
  assert.ok(fromTilt(attitude(30, 0, 0), zero).y < -0.2);
  // Querformat (90°, Oberkante des Handys links): aufrecht heisst gamma -45
  const wide = attitude(0, -45, 90);
  assert.ok(Math.abs(wide.roll) < 1e-9 && Math.abs(wide.pitch - Math.PI / 4) < 1e-9);
  assert.ok(fromTilt(attitude(0, -60, 90), wide).y > 0.2);
  assert.ok(fromTilt(attitude(15, -45, 90), wide).x > 0.05, 'Oberkante des Handys (links) höher = rechts tiefer');
  // andere Querlage
  const other = attitude(0, 45, 270);
  assert.ok(Math.abs(other.pitch - Math.PI / 4) < 1e-9);
});

test('Schiffe fahren dorthin, wohin der Bug zeigt', () => {
  for (const def of SHIPS) for (const side of [1, -1]) {
    const t = startTrack(def, side, 0.2);
    for (let i = 0; i < 600; i++) stepTrack(t, def, STEP);
    const { x, z } = t;
    stepTrack(t, def, STEP);
    const d = Math.hypot(t.x - x, t.z - z);
    assert.ok(Math.abs(d / STEP - def.speed) < 1e-6);
    assert.equal(Math.sign(t.x - x), side);
    assert.ok(((t.x - x) * Math.cos(t.heading) - (t.z - z) * Math.sin(t.heading)) / d > 0.999);
    for (let i = 0; i < 1200; i++) stepTrack(t, def, STEP, true);
    assert.ok(t.speed < def.speed * 0.01);
  }
});
