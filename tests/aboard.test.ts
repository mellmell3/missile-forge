import test from 'node:test';
import assert from 'node:assert/strict';
import { createAboard, type Cue } from '../src/core/aboard.ts';
import { seeded } from '../src/core/shift.ts';

/** Geräusche einer ganzen Wache, mit ihrem Zeitpunkt */
const watch = (seed: number, seconds = 180, dt = 1 / 60) => {
  const ship = createAboard(seeded(seed));
  const heard: (Cue & { at: number; roll: number })[] = [];
  let [low, high] = [0, 0];
  for (let t = 0; t < seconds; t += dt) {
    const cue = ship.step(dt);
    [low, high] = [Math.min(low, ship.roll), Math.max(high, ship.roll)];
    if (cue) heard.push({ ...cue, at: t, roll: ship.roll });
  }
  return { heard, low, high };
};

test('Den Sitz hört man ab und zu: in drei Minuten einige Male, nie dauernd', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const { heard } = watch(seed);
    const seat = heard.filter((c) => c.clip === 'seat' || c.clip === 'swivel');
    assert.ok(seat.length >= 5 && seat.length <= 13, `Seed ${seed}: ${seat.length}-mal`);
    assert.ok(heard.some((c) => c.clip === 'hull'), `Seed ${seed}: Rumpf`);
    for (let i = 1; i < heard.length; i++) assert.ok(heard[i]!.at - heard[i - 1]!.at > 2, `Seed ${seed}: zu dicht`);
    for (const c of heard) assert.ok(c.gain > 0.4 && c.gain < 1.4 && c.pitch > 0.7 && c.pitch < 1.3 && Math.abs(c.pan) <= 1);
    // Leder und Stahl arbeiten, wenn das Schiff weit liegt
    for (const c of heard) if (c.clip === 'hull' || c.clip === 'seat') assert.ok(Math.abs(c.roll) > 1.2, `${c.clip} bei ${c.roll}`);
  }
});

test('Das Schiff rollt nach beiden Seiten, aber nur sanft', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { low, high } = watch(seed);
    assert.ok(low < -2 && high > 2 && low > -7 && high < 7, `${low} … ${high}`);
  }
});

test('Wer sich setzt, hört den Sitz sofort; bei Funk schweigt der Raum', () => {
  const ship = createAboard(seeded(3));
  ship.sit();
  let first: Cue | null = null;
  let t = 0;
  while (!first && t < 5) { first = ship.step(0.05); t += 0.05; }
  assert.equal(first?.clip, 'seat');
  assert.ok(t < 0.7);
  ship.hush(40);
  for (let i = 0; i < 390; i++) assert.equal(ship.step(0.1), null);
  // danach nicht alles Verpasste auf einmal
  let burst = 0;
  for (let i = 0; i < 20; i++) burst += ship.step(0.1) ? 1 : 0;
  assert.ok(burst <= 1);
});
