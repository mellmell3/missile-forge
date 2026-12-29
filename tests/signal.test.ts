import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dressOf, hullOf } from '../src/core/dress.ts';
import { DUTIES } from '../src/core/duties.ts';
import { flash, holdLamp, lit, MORSE, replyOf, signs, stepLamp } from '../src/core/signal.ts';
import { newWatch, type Contact, type Watch } from '../src/core/watch.ts';

const setup = (duty = 0, seed = 5): Watch => newWatch(DUTIES[duty]!, seed);
const near = (c: Contact): Contact => Object.assign(c, { x: 1200, z: -900 });

test('Jedes Antwortwort hat einen anderen Morsebuchstaben', () => {
  const letters = new Set<string>();
  for (let seed = 1; seed < 200; seed++) {
    const s = setup(0, seed);
    assert.ok(MORSE[s.reply[0]!]);
    assert.notEqual(s.reply[0], s.stale[0]);
    letters.add(s.reply[0]!);
  }
  assert.ok(letters.size >= 8);
  assert.equal(signs('L'), '\u2022 \u2013 \u2022 \u2022');
});
test('Freunde blinken das heutige Wort, Spione das von gestern, alle anderen nichts', () => {
  const s = setup();
  assert.equal(replyOf(s, { side: 'friend', act: 'mute' }), s.reply[0]);
  assert.equal(replyOf(s, { side: 'hostile', act: 'spy' }), s.stale[0]);
  assert.equal(replyOf(s, { side: 'hostile', act: 'raid' }), '');
  assert.equal(replyOf(s, { side: 'neutral', act: 'lane' }), '');
});
test('Anruf mit der Lampe: blinkt, meldet sich einmal und geht nur aus der Nähe', () => {
  const s = setup();
  const c = near(s.waiting.shift()!);
  s.contacts.push(c);
  Object.assign(c, { side: 'friend', act: 'home' });
  Object.assign(c, { x: 5000, z: 1000 });
  assert.equal(holdLamp(s, c), 'Too far');
  near(c);
  assert.equal(holdLamp(s, c), '');
  flash(s, c);
  assert.equal(holdLamp(s, c), 'Waiting');
  let on = 0;
  let off = 0;
  for (let i = 0; i < 3000 && s.lamp; i++) {
    s.time += 0.02;
    if (lit(s, c.id)) on++;
    else off++;
    stepLamp(s);
  }
  assert.equal(s.lamp, null);
  assert.ok(on > 20 && off > 20);
  assert.match(s.lines.at(-1)!.text, /flashes/);
  assert.ok(s.lines.at(-1)!.text.includes(signs(s.reply[0]!)));
  assert.equal(holdLamp(s, c), 'Asked');
});
test('Kennzeichen passen zu dem, was der Hubschrauber meldet', () => {
  for (const duty of DUTIES) for (let seed = 1; seed < 12; seed++) {
    for (const c of newWatch(duty, seed).waiting) {
      if ('dinghy speedboat trawler patrol corvette frigate freighter'.split(' ').indexOf(c.ship) < 0) continue;
      const d = dressOf(c);
      if (c.side === 'friend') assert.equal(d.flag, 'stars');
      else assert.notEqual(d.flag, 'stars');
      if (c.side === 'neutral') assert.equal(d.gun, null);
      if (c.act === 'decoy') assert.equal(hullOf(c), 'raft');
      else assert.equal(hullOf(c), c.ship);
      if (c.act === 'mask') assert.equal(d.gun, 'tarp');
    }
  }
});
