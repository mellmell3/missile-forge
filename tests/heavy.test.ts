import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BARRAGE, newBarrage, stepBarrage, WALL, wallHeight, type Column } from '../src/core/barrage.ts';
import { design } from '../src/core/blueprint.ts';
import { ARMOR, armorForce, disarmed, newDamage, planOf, punch, record, stepDamage, STUN } from '../src/core/damage.ts';
import { statsOf } from '../src/core/design.ts';
import { EMCON, newEmcon, radarOf, stepEmcon } from '../src/core/emcon.ts';
import { GUNS } from '../src/core/flak.ts';
import { DELAY } from '../src/core/parts.ts';
import { shipById, TARGETS } from '../src/core/ships.ts';
import { stepSwim, SWIM } from '../src/core/swim.ts';

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const STEP = 1 / 120;

test('Panzer: nur Schlachtschiff und Bunker haben einen, Durchschlag und Sturzflug helfen', () => {
  for (const s of TARGETS) for (const effect of [undefined, 'pierce', 'cluster', 'hunt', 'pulse'] as const) {
    if (!ARMOR[s.id]) assert.equal(armorForce(s.id, { x: 0, y: 3 }, 0, { effect }), 1, s.id);
  }
  const side = { x: 0, y: 5 };
  const plain = armorForce('battleship', side);
  assert.ok(plain <= 0.45 && armorForce('battleship', side, 0, { effect: 'pierce' }) === 1);
  assert.ok(armorForce('battleship', side, 0, { dive: 0.7 }) > plain * 2 && armorForce('battleship', side, DELAY) > plain);
  assert.ok(armorForce('battleship', { x: 0, y: 20 }) > plain);
  assert.equal(punch({ damage: 100 }, shipById('frigate')), 100);
  assert.ok(punch({ damage: 100 }, shipById('battleship')) < 45);
});

test('Gürtel hält: keine Maschine, kein Wasser; durchschlagen sehr wohl', () => {
  const at = { x: -20, y: 1.5, z: 16 };
  const [soft, hard] = [newDamage(), newDamage()];
  assert.equal(record(soft, 'battleship', at, 300).zone, 'belt');
  assert.deepEqual([soft.way, soft.flood], [1, 0]);
  const hit = record(hard, 'battleship', at, 300, 0, { effect: 'pierce' });
  assert.equal(hit.zone, 'engine');
  assert.ok(hit.damage > 300 && hard.way < 0.6 && hard.flood > 0);
  assert.equal(record(newDamage(), 'battleship', { x: 60, y: 9, z: 5 }, 300, 0, { effect: 'pierce' }).zone, 'magazine');
});

test('Spezialspitzen: Radar aus, Geschütze weg, Strom weg', () => {
  const mast = radarOf('battleship')!;
  const hunted = newDamage();
  record(hunted, 'battleship', { ...mast }, 95, 0, { effect: 'hunt' });
  assert.ok(hunted.dark);
  const beside = newDamage();
  record(beside, 'battleship', { x: -80, y: 5, z: 12 }, 95, 0, { effect: 'hunt' });
  assert.ok(!beside.dark, 'am Heck steht keine Antenne');
  const rain = newDamage();
  const hit = record(rain, 'battleship', { x: 0, y: 12, z: 5 }, 150, 0, { effect: 'cluster' });
  assert.ok(rain.dead.length >= 4 && rain.blind > 20 && hit.damage < 80);
  const gone = newDamage();
  record(gone, 'frigate', { x: 5, y: 9, z: 3 }, 150, 0, { effect: 'cluster' });
  assert.ok(!disarmed(gone, 'frigate') && gone.dead.length > 0);
  const numb = newDamage();
  record(numb, 'cruiser', { x: 0, y: 5, z: 9 }, 0, 0, { effect: 'pulse' });
  assert.equal(numb.stun, STUN);
  for (let t = 0; t < STUN + 1; t++) stepDamage(numb, 'cruiser', 1);
  assert.equal(numb.stun, 0);
  // Schiffe ohne Feuerleitradar bieten nichts zum Anfliegen
  assert.equal(radarOf('trawler'), null);
  for (const s of TARGETS) if (GUNS[s.id] && planOf(s.id).bridge) assert.ok(radarOf(s.id)!.y > 5);
});

test('Spitzen im Bauplan: Wirkung und Suchkopf stehen in den Werten', () => {
  const s = (nose: string) => statsOf(design(`${nose} body-2 engine-2 | fin-2@2.6`));
  assert.deepEqual([s('nose-6').effect, s('nose-7').effect, s('nose-10').effect, s('nose-2').effect], ['pierce', 'pierce', 'cluster', undefined]);
  const moth = s('nose-9');
  assert.ok(moth.hunts && moth.seek! > 0.4 && moth.lock! > 3500 && !moth.bait);
  assert.equal(s('nose-11').damage, 0);
  assert.equal(s('nose-12').effect, 'torpedo');
  // ein besserer Suchkopf dahinter übernimmt
  assert.ok(!statsOf(design('nose-9 seek-3 body-2 engine-2 | fin-2@2.6')).hunts);
});

test('Torpedo: unter dem Gürtel hilft kein Panzer, das Schiff läuft voll; aus der Luft kaum Wirkung', () => {
  const [wet, dry, plain] = [newDamage(), newDamage(), newDamage()];
  const hit = record(wet, 'battleship', { x: 0, y: SWIM.depth, z: 16 }, 230, 0, { effect: 'torpedo' });
  assert.ok(hit.damage >= 230 && wet.flood > 150, `${hit.damage} ${wet.flood}`);
  assert.equal(hit.note, 'Torpedo hit');
  assert.ok(record(dry, 'battleship', { x: 0, y: 5, z: 16 }, 230, 0, { effect: 'torpedo' }).damage < 50 && dry.flood === 0);
  assert.ok(record(plain, 'frigate', { x: 0, y: 5, z: 6 }, 230, 0, { effect: 'torpedo' }).damage < 110);
  // Maschinenraum liegt auf dieser Tiefe
  const slow = newDamage();
  assert.equal(record(slow, 'cruiser', { x: -20, y: SWIM.depth, z: 8 }, 230, 0, { effect: 'torpedo' }).zone, 'engine');
  assert.ok(slow.way < 0.5);
});

test('Torpedolauf: findet ein fahrendes Schiff vor dem Bug, dreht nicht um, von Hand führbar, endet', () => {
  const run = (ship: { x: number; z: number; vx: number; vz: number }, steer = 0) => {
    const w = { x: 0, z: 0, yaw: 0, left: SWIM.reach };
    let near = Infinity;
    const at = { ...ship };
    for (let i = 0; i < 3000 && w.left > 0; i++) {
      stepSwim(w, at, steer, STEP);
      at.x += at.vx * STEP;
      at.z += at.vz * STEP;
      near = Math.min(near, Math.hypot(at.x - w.x, at.z - w.z));
    }
    return { near, w };
  };
  assert.ok(run({ x: 40, z: -200, vx: 6, vz: 0 }).near < 3);
  assert.ok(run({ x: -90, z: -160, vx: -4, vz: 0 }).near < 3);
  assert.ok(run({ x: 0, z: 200, vx: 0, vz: 0 }).near > 150, 'hinter ihm hört er nichts');
  assert.ok(run({ x: 0, z: -600, vx: 0, vz: 0 }).near > 250, 'zu weit');
  assert.ok(run({ x: 0, z: -900, vx: 0, vz: 0 }, 1).w.x > 40, 'rechts bleibt rechts');
});

test('Radarstille: höchstens einmal pro Rakete, nur wenn eine kommt', () => {
  let quiet = 0;
  const rnd = seeded(7);
  for (let i = 0; i < 400; i++) {
    const e = newEmcon();
    let off = 0;
    for (let gap = 3000; gap > 0; gap -= 20) if (stepEmcon(e, gap, true, 0.13, rnd)) off++;
    assert.ok(off <= 1);
    quiet += off;
  }
  assert.ok(Math.abs(quiet / 400 - EMCON.odds) < 0.08, `${quiet}`);
  const calm = newEmcon();
  for (let i = 0; i < 100; i++) assert.ok(!stepEmcon(calm, 500, false, 1, () => 0));
});

/** fliegt an und zählt den Schaden durch Wassersäulen */
function approach(height: number, turn: (t: number) => number, seed: number): { lost: number; walls: number } {
  const b = newBarrage('battleship');
  const rnd = seeded(seed);
  const ship = { x: 0, z: 0, heading: 1.2 };
  const pos = { x: 0, y: height, z: 2600 };
  let yaw = Math.PI;
  let [lost, walls] = [0, 0];
  for (let t = 0; t < 30 && Math.hypot(pos.x, pos.z) > 200; t += STEP) {
    yaw += turn(t) * STEP;
    const vel = { x: Math.sin(yaw) * 150, y: 0, z: Math.cos(yaw) * 150 };
    pos.x += vel.x * STEP;
    pos.z += vel.z * STEP;
    stepBarrage(b, 'battleship', ship, { pos, vel }, STEP, rnd, { fire: (_, c: readonly Column[]) => { walls++; assert.equal(c.length, BARRAGE.battleship!.shells); }, splash() {}, hit: (d) => { lost += d; } });
  }
  return { lost, walls };
}
test('Wasserwand: trifft Tiefflieger auf geradem Kurs, nicht wer kurvt oder darüber fliegt', () => {
  assert.ok(wallHeight(-0.1) === 0 && wallHeight(WALL.stay + 0.1) === 0 && Math.max(...Array.from({ length: 40 }, (_, i) => wallHeight(i * 0.06))) > WALL.height * 0.9);
  const mean = (h: number, turn: (t: number) => number) => Array.from({ length: 60 }, (_, i) => approach(h, turn, i * 97 + 5).lost).reduce((a, x) => a + x, 0) / 60;
  const straight = mean(12, () => 0);
  const weave = mean(12, (t) => (Math.floor((t + 1.1) / 2.2) % 2 ? 0.45 : -0.45));
  assert.ok(straight > 30 && straight < 90, `gerade ${straight}`);
  assert.ok(weave < straight * 0.55, `Kurven ${weave} statt ${straight}`);
  assert.equal(mean(80, () => 0), 0);
  assert.ok(approach(12, () => 0, 3).walls >= 2);
});
