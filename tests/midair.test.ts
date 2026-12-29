import { bookShift, newSave } from '../src/core/save.ts';
import { deploy, dropFilm, markCatch, parseSats, type Sat } from '../src/core/satellites.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { again, CANOPY, DROP, FALL, holds, newGrab, offOf, PASSES, prizeOf, RUN, SPEED, START, stepGrab, TURN, type Grab } from '../src/core/midair.ts';

const seeded = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
/** Wie eine Hand an den Tasten: ganz oder gar nicht, sieht alles etwas zu spät */
function fly(g: Grab, skill = 1, lag = 0.2): Grab {
  const dt = 1 / 60;
  const seen: { x: number; y: number }[] = [];
  while (!g.out) {
    seen.push(offOf(g));
    const o = seen[Math.max(0, seen.length - 1 - Math.round(lag / dt))]!;
    const ahead = 0.55;
    const [x, y] = [o.x - g.vx * ahead, o.y - g.vy * ahead];
    stepGrab(g, { x: Math.abs(x) > 1.2 ? Math.sign(x) * skill : 0, y: Math.abs(y) > 0.9 ? Math.sign(y) * skill : 0 }, dt);
  }
  return g;
}

test('Wer steuert, fängt den Film meist im ersten oder zweiten Anflug; wer nichts tut, nie', () => {
  let first = 0;
  let all = 0;
  for (let s = 1; s <= 200; s++) {
    const random = seeded(s * 7919);
    let g: Grab | null = newGrab(random);
    while (g) {
      fly(g);
      if (holds(g.out)) { all++; if (g.pass === 1) first++; }
      g = again(g, random);
    }
    const idle = newGrab(seeded(s * 104729));
    while (!idle.out) stepGrab(idle, { x: 0, y: 0 }, 1 / 60);
    assert.ok(!holds(idle.out), `${s} ${idle.out}`);
  }
  assert.ok(first >= 150, `beim ersten Mal ${first}`);
  assert.ok(all >= 190, `insgesamt ${all}`);
});

test('Urteil: Haken, Seite, Höhe und der Schirm im Propeller', () => {
  const at = (side: number, above: number) => {
    const g: Grab = { ...newGrab(() => 0.4), x: side, z: 1, vx: 0, vy: 0, phase: 0, t: 0 };
    g.y = g.cy + above;
    while (!g.out) stepGrab(g, { x: 0, y: 0 }, 1 / 240);
    return g.out;
  };
  assert.equal(at(0, DROP), 'clean');
  assert.equal(at(3.2, DROP), 'caught');
  assert.equal(at(12, DROP), 'wide');
  assert.equal(at(0, 14), 'high');
  assert.equal(at(0, 0), 'struck');
  assert.equal(at(0, -CANOPY.long - 6), 'low');
});

test('Drei Anflüge, der Schirm sinkt weiter und ist beim letzten noch in der Luft; ein zerrissener bekommt keinen zweiten', () => {
  const random = seeded(5);
  let g: Grab | null = newGrab(random);
  const heights: number[] = [];
  let last = g;
  while (g) {
    heights.push(g.cy);
    while (!g.out) stepGrab(g, { x: Math.sign(g.x), y: 0 }, 1 / 60);
    last = g;
    g = again(g, random);
  }
  assert.equal(heights.length, PASSES);
  assert.equal(heights[0], START);
  for (let i = 1; i < PASSES; i++) assert.ok(Math.abs(heights[i - 1]! - heights[i]! - (TURN + RUN / SPEED) * FALL) < 20);
  assert.ok(last.cy > 400, `${last.cy}`);
  assert.equal(again({ ...last, pass: 1, out: 'struck' }, random), null);
  assert.equal(again({ ...last, pass: 1, out: null }, random), null);
});

test('Trocken ist mehr wert als nass', () => {
  assert.ok(prizeOf('clean').science > prizeOf('caught').science && prizeOf('caught').science > prizeOf('high').science);
  assert.ok(prizeOf('struck').coins > 0);
});

test('Jeder neue Aufklärer bringt eine Kapsel, auch wenn der alte länger hält; gespeichert wird nur Gültiges', () => {
  const o = { apo: 200_000, peri: 190_000, ecc: 0, period: 5300 };
  const sats: Sat[] = [];
  deploy(sats, 'sat-3', o, 'west');
  assert.equal(sats[0]!.film, true);
  delete sats[0]!.film;
  sats[0]!.left = 14;
  deploy(sats, 'sat-3', { ...o, apo: 150_000, peri: 145_000 });
  assert.equal(sats.length, 1);
  assert.deepEqual([sats[0]!.left, sats[0]!.film], [14, true]);
  deploy(sats, 'sat-2', o);
  assert.equal(sats[1]!.film, undefined);
  assert.deepEqual(parseSats(JSON.parse(JSON.stringify(sats))), sats);
  assert.deepEqual(parseSats([{ id: 'sat-2', apo: 200, peri: 190, left: 3, film: true }, { id: 'sat-3', apo: 200, peri: 190, left: 3, film: 'x' }]), [{ id: 'sat-2', apo: 200, peri: 190, left: 3 }, { id: 'sat-3', apo: 200, peri: 190, left: 3 }]);
  // erst nach der ersten Wache ist der Film voll, danach kein zweiter
  const save = newSave();
  save.sats = sats;
  assert.equal(save.film, false);
  bookShift(save, 0, 1, 0);
  assert.equal(save.film, true);
  assert.equal(dropFilm(save.sats), false);
  const done: string[] = [];
  assert.equal(markCatch(done).length, 1);
  assert.equal(markCatch(done).length, 0);
  assert.deepEqual(done, ['x-catch']);
});
