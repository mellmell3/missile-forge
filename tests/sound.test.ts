import test from 'node:test';
import assert from 'node:assert/strict';
import { RECIPES, type ClipName } from '../src/sound/recipes.ts';
import { LOOPS, distant, levels, type Scene } from '../src/sound/mix.ts';

const calm: Scene = { place: 'battle', jet: Infinity, tier: 0, thrust: 0, speed: 0, nose: 0, tense: false };

test('alle Klänge sind sauber: nichts übersteuert, nichts leer, kein Knacken am Rand', () => {
  for (const name of Object.keys(RECIPES) as ClipName[]) {
    const { data, loop, rate } = RECIPES[name]();
    let top = 0;
    let step = 0;
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      top = Math.max(top, Math.abs(data[i]!));
      sum += data[i]!;
      if (i) step += (data[i]! - data[i - 1]!) ** 2;
    }
    assert.ok(top <= 0.96 && top > 0.5, `${name} Spitze ${top}`);
    assert.ok(Math.abs(sum / data.length) < 0.002, `${name} Gleichanteil`);
    assert.ok(rate >= 22050, name);
    if (loop) assert.ok(Math.abs(data[0]! - data.at(-1)!) < 5 * Math.sqrt(step / data.length), `${name} Naht`);
    else assert.ok(Math.abs(data[0]!) < 0.02 && Math.abs(data.at(-1)!) < 0.02, `${name} Rand`);
    assert.equal(loop, (LOOPS as readonly string[]).includes(name), name);
  }
});

test('beide Musikfassungen sind gleich lang', () => {
  assert.equal(RECIPES.music().data.length, RECIPES.tension().data.length);
});

test('Dauergeräusche folgen dem Geschehen und verstummen von selbst', () => {
  const still = levels({ ...calm, place: 'workshop' });
  assert.ok(still.music.gain > 0);
  for (const name of LOOPS) if (name !== 'music') assert.equal(still[name].gain, 0, name);
  const carried = levels({ ...calm, jet: 18, speed: 85, tier: 1 });
  const old = levels({ ...calm, jet: 18, speed: 85, tier: 0 });
  assert.ok(old.prop.gain > 0.2 && old.jet.gain === 0 && carried.prop.gain === 0);
  assert.ok(carried.jet.gain > 0.2 && carried.engine.gain === 0 && carried.tension.gain === 0);
  const flying = levels({ ...calm, thrust: 1, speed: 150, tense: true });
  assert.ok(flying.engine.gain > 0.1 && flying.jet.gain === 0 && flying.music.gain === 0 && flying.tension.gain > 0);
  const nose = levels({ ...calm, thrust: 1, speed: 150, nose: 1, tense: true });
  assert.ok(nose.wind.gain > flying.wind.gain && nose.engine.gain < flying.engine.gain);
  const after = levels(calm);
  assert.ok(after.engine.gain === 0 && after.wind.gain === 0 && after.sea.gain > 0);
});

test('In der Zentrale trägt der Raumton, die Musik tritt zurück; im Flug ist er weg', () => {
  const inside = levels({ ...calm, place: 'central' });
  assert.ok(inside.room.gain > inside.music.gain * 2 && inside.sea.gain === 0 && inside.jet.gain === 0);
  assert.ok(inside.music.gain < levels({ ...calm, place: 'workshop' }).music.gain / 3);
  assert.equal(levels(calm).room.gain, 0);
});

test('Horchgerät: jedes Muster hat seinen Klang, unser Netz brummt höher als ihres', () => {
  const at = (kind: NonNullable<Scene['phones']>['kind'], beat = 2) => levels({ ...calm, place: 'central', phones: { kind, beat, loud: 0.6 } });
  const on = (kind: Parameters<typeof at>[0]) => (['screw', 'hum', 'diesel', 'whale'] as const).filter((n) => at(kind)[n].gain > 0);
  assert.deepEqual(on('merchant'), ['screw']);
  assert.deepEqual(on('warship'), ['screw']);
  assert.deepEqual(on('battery'), ['hum']);
  assert.deepEqual(on('own'), ['hum']);
  assert.deepEqual(on('snorkel'), ['diesel']);
  assert.deepEqual(on('whale'), ['whale']);
  assert.ok(at('own').hum.pitch / at('battery').hum.pitch === 1.2 && at('small', 4).screw.pitch > at('merchant', 1.6).screw.pitch);
  // zu weit weg, nicht am Gerät oder im Flug: still
  for (const s of [{ ...calm, place: 'central' as const, phones: null }, { ...calm, place: 'central' as const, phones: { kind: 'whale' as const, beat: 0, loud: 0 } }, { ...calm, phones: { kind: 'whale' as const, beat: 0, loud: 1 } }]) assert.equal(levels(s).whale.gain, 0);
});

test('weiter weg ist leiser und dumpfer', () => {
  const list = [0, 100, 400, 1500].map((d) => distant(120, d));
  assert.deepEqual(list[0], { gain: 1, cut: 15000 });
  for (let i = 1; i < list.length; i++) assert.ok(list[i]!.gain <= list[i - 1]!.gain && list[i]!.cut <= list[i - 1]!.cut);
  assert.ok(list[3]!.gain < 0.4);
});

test('Raketenstart: am Boden laut, im All fast still, ohne Schub kein Triebwerk', () => {
  const low = levels({ ...calm, place: 'launch', thrust: 1, height: 200, speed: 60 });
  const high = levels({ ...calm, place: 'launch', thrust: 1, height: 200_000, speed: 0 });
  const coast = levels({ ...calm, place: 'launch', height: 200_000 });
  assert.ok(low.engine.gain > 2 * high.engine.gain && high.engine.gain > 0 && coast.engine.gain === 0);
  assert.ok(low.sea.gain > 0 && high.sea.gain === 0 && high.wind.gain === 0 && low.wind.gain > 0);
  for (const name of LOOPS) assert.ok(low[name].gain >= 0 && low[name].gain < 0.5, name);
});
