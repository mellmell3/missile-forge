import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAboard } from '../src/core/aboard.ts';
import { bellsAt, reliefOf, strokes } from '../src/core/bells.ts';
import { DUTIES, levelOf, type DutyId } from '../src/core/duties.ts';
import { due, packGrudge, parseGrudge, remember } from '../src/core/grudge.ts';
import { ACROSS, ask, BOW_REACH, canAsk, fireBow, holdBow, newWatch, review, stepWatch, type Contact, type Watch } from '../src/core/watch.ts';

const duty = (id: DutyId) => DUTIES[levelOf(id)]!;
/** ein Kontakt allein, 2500 m voraus, auf dem Weg zu uns */
function alone(id: DutyId, act: Contact['act'], seed = 1): { s: Watch; c: Contact } {
  for (let i = seed; i < seed + 200; i++) {
    const s = newWatch(duty(id), i);
    const c = s.waiting.find((e) => e.act === act);
    if (!c) continue;
    s.waiting = [];
    Object.assign(c, { id: 1, born: 0, x: 0, z: -3000, heading: -Math.PI / 2, goals: [{ x: 0, z: -80 }] });
    s.contacts = [c];
    return { s, c };
  }
  throw new Error(act);
}
const run = (s: Watch, seconds: number) => { for (let t = 0; t < seconds && !s.over; t += 0.05) stepWatch(s, 0.05); };

test('Schuss vor den Bug: erst nach der letzten Warnung, nur in Reichweite, einmal je Schiff', () => {
  const { s, c } = alone('colors', 'deaf');
  assert.equal(holdBow(s, c), 'Warn first');
  assert.ok(ask(s, 1, 'warn'));
  run(s, 3);
  assert.ok(!c.turned && s.lines.some((l) => l.code === 'holds'));
  c.z = -BOW_REACH - 50;
  assert.equal(holdBow(s, c), 'Out of gun range');
  c.z = -2600;
  assert.ok(fireBow(s, c) && !fireBow(s, c));
  assert.equal(s.across, ACROSS - 1);
  assert.ok(Math.hypot(s.shell!.x - c.x, s.shell!.z - c.z) > 200, 'vor den Bug, nicht darauf');
  run(s, 3);
  assert.ok(c.turned && !c.struck && c.hp > 0);
  assert.equal(review(s).innocents, 0);
});

test('Gegner: etwa jedes zweite kleine Boot dreht ab, die anderen zeigen Flagge', () => {
  let left = 0;
  let flag = 0;
  for (let i = 0; i < 160; i++) {
    const { s, c } = alone('first', 'raid', i * 13 + 1);
    c.asked.warn = 0;
    assert.ok(fireBow(s, c));
    run(s, 2.2);
    if (c.turned) left++;
    else if (/Orange/.test(c.sighted)) flag++;
  }
  assert.equal(left + flag, 160);
  assert.ok(left > 55 && left < 105, String(left));
});

test('Freund und Floss: der eine protestiert, auf dem anderen ist niemand', () => {
  const own = alone('first', 'home');
  own.c.asked.warn = 0;
  fireBow(own.s, own.c);
  run(own.s, 2.2);
  assert.ok(own.s.lines.at(-1)!.text.includes(own.s.reply) && !own.c.turned);
  const raft = alone('ghost', 'decoy');
  raft.c.asked.warn = 0;
  fireBow(raft.s, raft.c);
  run(raft.s, 2.2);
  assert.match(raft.c.sighted, /nobody/);
});

test('Rückkehrer: kommt später, sein Radar ist bekannt, der Rest der Wache bleibt gleich', () => {
  for (let seed = 1; seed < 40; seed++) {
    const plain = newWatch(duty('strobe'), seed);
    const s = newWatch(duty('strobe'), seed, undefined, undefined, undefined, { ship: 'patrol', hp: 60, from: 'Vampire' });
    const back = s.waiting.filter((c) => c.back);
    assert.equal(back.length, 1);
    assert.equal(s.waiting.length, plain.waiting.length + 1);
    const key = (c: Contact) => `${c.act} ${c.ship} ${c.x.toFixed(2)} ${c.born.toFixed(2)}`;
    assert.deepEqual(s.waiting.filter((c) => !c.back).map(key), plain.waiting.map(key));
    assert.equal(s.random(), plain.random());
    assert.ok(back[0]!.born > 40 && back[0]!.born < s.duty.length * 0.65);
  }
  const { s, c } = alone('strobe', 'raid');
  Object.assign(c, { back: true, emits: 'search' });
  s.guest = { ship: 'patrol', from: 'Vampire' };
  run(s, 9);
  assert.ok(s.lines.some((l) => l.code === 'esm' && l.text.includes('I know that set')));
});

test('Wer entkommt, wird notiert, wer erledigt ist, gestrichen; nach einer verpatzten Wache kommt nichts dazu', () => {
  const { s, c } = alone('strobe', 'raid');
  Object.assign(c, { ship: 'patrol', hp: 70, fate: 'gone' });
  const list = remember([], s.contacts, 'strobe', 5);
  assert.deepEqual(list, ['patrol:70:strobe']);
  assert.deepEqual(remember([], s.contacts, 'strobe', 3), []);
  assert.deepEqual(remember([], [{ ...c, turned: true }], 'strobe', 5), [], 'vertrieben ist erledigt');
  assert.deepEqual(remember([], [{ ...c, fate: 'sunk' }], 'strobe', 5), []);
  assert.deepEqual(remember([], [{ ...c, ship: 'dinghy' }], 'strobe', 5), []);
  const back = { ...c, back: true };
  assert.deepEqual(remember(list, [back], 'shadow', 5), list, 'wieder entkommen');
  assert.deepEqual(remember(list, [{ ...back, fate: 'sunk' }], 'shadow', 2), []);
  assert.equal(remember(list, [c, { ...c, ship: 'corvette' }, { ...c, ship: 'speedboat', hp: 20 }], 'night', 6).length, 2);
  assert.equal(due(list, duty('first')), undefined, 'zu gross für die erste Wache');
  assert.equal(due(list, duty('strobe'))!.ship, 'patrol');
  assert.deepEqual(parseGrudge(packGrudge({ ship: 'corvette', hp: 99.6, from: 'night' })), { ship: 'corvette', hp: 100, from: 'night' });
  for (const bad of ['', 'dinghy:5:first', 'patrol:0:first', 'patrol:99999:first', 'patrol:5:nope', 7, null]) assert.equal(parseGrudge(bad), null);
});

test('Abgerechnet: der Rückkehrer bringt anderthalbmal so viel', () => {
  const pay = [false, true].map((back) => {
    const { s, c } = alone('strobe', 'raid');
    Object.assign(c, { back, asked: { warn: 0 }, struck: 1, warnedFirst: true, fate: 'sunk', tag: 'hostile' });
    return review(s).entries[0]!;
  });
  assert.ok(pay[1]!.coins > pay[0]!.coins && /score settled/.test(pay[1]!.deed));
});

test('Sturmnacht: kleine Boote verschwinden oft in den Wellen, nichts fliegt', () => {
  const gaps = (id: DutyId) => {
    const { s, c } = alone(id, 'raid');
    Object.assign(c, { ship: 'speedboat', speed: 0.01 });
    let n = 0;
    let last = -1;
    for (let t = 0; t < 104; t += 0.05) {
      stepWatch(s, 0.05);
      if (c.mark && c.mark.at !== last) { n++; last = c.mark.at; }
    }
    return n;
  };
  const [calm, storm] = [gaps('first'), gaps('storm')];
  assert.ok(calm >= 38 && storm > 10 && storm < calm * 0.65, `${calm} ${storm}`);
  const { s, c } = alone('storm', 'raid');
  run(s, 6);
  assert.ok(!canAsk(s, c.id, 'helo'));
  assert.equal(newWatch(duty('storm'), 4).strikes, 0);
});

test('Glasen: 1 bis 8, immer in Paaren, der Sturm schaukelt mehr', () => {
  assert.deepEqual([0, 0.124, 0.125, 0.5, 0.99, 1, 1.4].map(bellsAt), [0, 0, 1, 4, 7, 8, 8]);
  const five = strokes(5);
  assert.equal(five.length, 5);
  assert.ok(five[1]! - five[0]! < 0.6 && five[2]! - five[1]! > 0.7);
  assert.ok(strokes(8).at(-1)! < 5);
  assert.equal(new Set(DUTIES.slice(0, 7).map((_, i) => reliefOf(i))).size, 7);
  const sway = (sea: number) => {
    const a = createAboard(() => 0.5);
    a.sea = sea;
    let most = 0;
    for (let t = 0; t < 120; t += 0.05) { a.step(0.05); most = Math.max(most, Math.abs(a.roll)); }
    return most;
  };
  assert.ok(sway(2.5) > sway(1) * 2);
});
