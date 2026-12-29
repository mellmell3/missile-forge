/**
 * Wasserwand: Die schweren Türme schiessen vor eine tief fliegende Rakete ins Meer. Wer in eine Säule fliegt, wird getroffen;
 * wer nach dem Mündungsfeuer wegdreht oder hochzieht, ist daran vorbei. Reine Rechnung.
 */
import type { Vec3 } from './flight.ts';
import type { TargetId, ShipPose } from './ships.ts';

/** Türme auf der Mittellinie: Drehpunkt x, Ruhelage (0 = Rohr zum Bug) */
export const BARRAGE: Partial<Record<TargetId, { from: readonly { x: number; rest: number }[]; every: number; shells: number }>> = {
  battleship: { from: [{ x: 74, rest: 0 }, { x: 52, rest: 0 }, { x: -66, rest: Math.PI }], every: 4.6, shells: 3 }
};
/** so weit und so schnell (rad, rad/s) drehen sie */
const ARC = 2.45;
const TRAIN = 0.4;
export const WALL = {
  far: 2100, near: 640,
  /** höher als das lohnt es sich nicht */
  top: 55,
  /** Sekunden, bis die Granaten einschlagen; so lange steht die Säule */
  flight: 1.75, stay: 2.6, rise: 0.45,
  /** so viel früher als die Rakete stehen die Säulen: man sieht sie kommen */
  ahead: 1.05,
  height: 48, radius: 7, gap: 18, damage: 24
};
export interface Column { x: number; z: number; /** < 0 = Granate noch unterwegs */ age: number; hit: boolean }
export interface Barrage { wait: number; turn: number; aims: number[]; out: Column[] }
export interface BarrageEvents { fire(turret: number, to: readonly Column[]): void; splash(at: Column): void; hit(damage: number): void }
export const newBarrage = (id: TargetId): Barrage => ({ wait: 1.5, turn: 0, aims: (BARRAGE[id]?.from ?? []).map((t) => t.rest), out: [] });
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** so hoch steht die Säule jetzt */
export function wallHeight(age: number): number {
  if (age < 0 || age > WALL.stay) return 0;
  const up = Math.min(1, age / WALL.rise);
  const fall = Math.max(0, (age - WALL.rise) / (WALL.stay - WALL.rise));
  return WALL.height * (1 - (1 - up) ** 2) * (1 - fall ** 2);
}
export function stepBarrage(b: Barrage, id: TargetId, ship: ShipPose, target: { pos: Vec3; vel: Vec3; soft?: number } | null, dt: number, rnd: () => number, on: BarrageEvents, hurry = 1): void {
  const guns = BARRAGE[id];
  if (!guns) return;
  b.wait -= dt * hurry;
  // alle Türme drehen mit, soweit der Aufbau sie lässt
  const ready = guns.from.map((t, i) => {
    const want = target ? wrap(Math.atan2(ship.z - Math.sin(ship.heading) * t.x - target.pos.z, target.pos.x - ship.x - Math.cos(ship.heading) * t.x) - ship.heading) : t.rest;
    const goal = Math.abs(wrap(want - t.rest)) <= ARC ? want : t.rest + Math.sign(wrap(want - t.rest)) * ARC;
    const off = wrap(goal - b.aims[i]!);
    b.aims[i] = wrap(b.aims[i]! + Math.max(-TRAIN * dt, Math.min(TRAIN * dt, off)));
    return !!target && Math.abs(wrap(want - b.aims[i]!)) < 0.1;
  });
  if (target && b.wait <= 0 && target.pos.y < WALL.top && ready.includes(true)) {
    const gap = Math.hypot(target.pos.x - ship.x, target.pos.z - ship.z);
    if (gap < WALL.far && gap > WALL.near) {
      b.wait = guns.every;
      do b.turn = (b.turn + 1) % guns.from.length; while (!ready[b.turn]);
      const wall: Column[] = [];
      // die ganze Salve liegt mal links, mal rechts
      const miss = (rnd() - 0.5) * 30;
      const time = WALL.flight + WALL.ahead;
      const speed = Math.hypot(target.vel.x, target.vel.z) || 1;
      // quer zur Flugbahn nebeneinander
      const [nx, nz] = [-target.vel.z / speed, target.vel.x / speed];
      for (let i = 0; i < guns.shells; i++) {
        const side = (i - (guns.shells - 1) / 2) * WALL.gap + (rnd() - 0.5) * 9 + miss;
        const long = (rnd() - 0.5) * 24;
        wall.push({
          x: target.pos.x + target.vel.x * time + nx * side + (target.vel.x / speed) * long,
          z: target.pos.z + target.vel.z * time + nz * side + (target.vel.z / speed) * long,
          age: -WALL.flight - i * 0.09, hit: false
        });
      }
      b.out.push(...wall);
      on.fire(b.turn, wall);
    }
  }
  for (const col of b.out) {
    const was = col.age;
    col.age += dt;
    if (was < 0 && col.age >= 0) on.splash(col);
    if (!target || col.hit || target.pos.y > wallHeight(col.age) || Math.hypot(target.pos.x - col.x, target.pos.z - col.z) > WALL.radius) continue;
    col.hit = true;
    on.hit(WALL.damage * (target.soft ?? 1));
  }
  b.out = b.out.filter((col) => col.age <= WALL.stay);
}
