/**
 * Wasserwand: Die schweren Türme schiessen vor eine tief fliegende Rakete ins Meer. Wer in eine Säule fliegt, wird getroffen;
 * wer nach dem Mündungsfeuer wegdreht oder hochzieht, ist daran vorbei. Reine Rechnung.
 */
import type { Vec3 } from './flight.ts';
import type { ShipId, ShipPose } from './ships.ts';

type Spot = readonly [number, number, number];
export const BARRAGE: Partial<Record<ShipId, { from: readonly Spot[]; every: number; shells: number }>> = {
  battleship: { from: [[74, 12.1, 0], [52, 15.5, 0], [-66, 11, 0]], every: 4.6, shells: 3 }
};
export const WALL = {
  far: 2100, near: 640,
  /** höher als das lohnt es sich nicht */
  top: 55,
  /** Sekunden, bis die Granaten einschlagen; so lange steht die Säule */
  flight: 1.75, stay: 2.3, rise: 0.4,
  height: 48, radius: 7, gap: 18, damage: 32
};
export interface Column { x: number; z: number; /** < 0 = Granate noch unterwegs */ age: number; hit: boolean }
export interface Barrage { wait: number; turn: number; out: Column[] }
export interface BarrageEvents { fire(from: Vec3, to: Column): void; splash(at: Column): void; hit(damage: number): void }
export const newBarrage = (): Barrage => ({ wait: 1.5, turn: 0, out: [] });

/** so hoch steht die Säule jetzt */
export function wallHeight(age: number): number {
  if (age < 0 || age > WALL.stay) return 0;
  const up = Math.min(1, age / WALL.rise);
  const fall = Math.max(0, (age - WALL.rise) / (WALL.stay - WALL.rise));
  return WALL.height * (1 - (1 - up) ** 2) * (1 - fall ** 2);
}
export function stepBarrage(b: Barrage, id: ShipId, ship: ShipPose, target: { pos: Vec3; vel: Vec3; soft?: number } | null, dt: number, rnd: () => number, on: BarrageEvents, hurry = 1): void {
  const guns = BARRAGE[id];
  if (!guns) return;
  b.wait -= dt * hurry;
  if (target && b.wait <= 0 && target.pos.y < WALL.top) {
    const gap = Math.hypot(target.pos.x - ship.x, target.pos.z - ship.z);
    if (gap < WALL.far && gap > WALL.near) {
      b.wait = guns.every;
      const [x, y, z] = guns.from[b.turn++ % guns.from.length]!;
      const [c, s] = [Math.cos(ship.heading), Math.sin(ship.heading)];
      const from = { x: ship.x + c * x + s * z, y, z: ship.z - s * x + c * z };
      const time = WALL.flight + WALL.rise;
      const speed = Math.hypot(target.vel.x, target.vel.z) || 1;
      // quer zur Flugbahn nebeneinander
      const [nx, nz] = [-target.vel.z / speed, target.vel.x / speed];
      for (let i = 0; i < guns.shells; i++) {
        const side = (i - (guns.shells - 1) / 2) * WALL.gap + (rnd() - 0.5) * 9;
        const long = (rnd() - 0.5) * 24;
        const col: Column = {
          x: target.pos.x + target.vel.x * time + nx * side + (target.vel.x / speed) * long,
          z: target.pos.z + target.vel.z * time + nz * side + (target.vel.z / speed) * long,
          age: -WALL.flight - i * 0.09, hit: false
        };
        b.out.push(col);
        on.fire(from, col);
      }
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
