/** Die schweren Türme in der Szene: Mündungsfeuer, Leuchtspur und Wassersäulen. Die Rechnung steht in core/barrage.ts. */
import { Vector3 } from 'three';
import type { Fx, Ship } from '../contracts.ts';
import { BARRAGE, newBarrage, stepBarrage, WALL, type Barrage } from '../core/barrage.ts';
import { GUNS } from '../core/flak.ts';
import type { Vec3 } from '../core/flight.ts';
import type { TargetId, ShipPose } from '../core/ships.ts';

export interface Broadside {
  begin(id: TargetId | null): void;
  /** neue Rakete: alles wieder still */
  reset(): void;
  /** hurry < 1 = die Mannschaft lädt langsamer */
  step(ship: ShipPose, boat: Ship, target: { pos: Vec3; vel: Vec3; soft?: number } | null, dt: number, hurry: number): void;
  /** Rohre im Bild drehen */
  aim(boat: Ship): void;
  /** Säule steht oder fällt gleich vor der Rakete */
  ahead(pos: Vec3, vel: { x: number; z: number }): boolean;
}
export function createBroadside(fx: Fx, heard: (what: 'big' | 'splash', at: Vector3) => void, hurt: (damage: number) => void): Broadside {
  let id: TargetId | null = null;
  let state: Barrage | null = null;
  const [from, way, at] = [new Vector3(), new Vector3(), new Vector3()];
  return {
    begin(ship) {
      id = ship && BARRAGE[ship] ? ship : null;
      state = id && newBarrage(id);
    },
    reset() { if (id && state) state = { ...newBarrage(id), aims: state.aims }; },
    step(ship, boat, target, dt, hurry) {
      if (!id || !state) return;
      const first = GUNS[id]?.length ?? 0;
      stepBarrage(state, id, ship, target, dt, Math.random, {
        fire(turret, columns) {
          boat.muzzle(first + turret, from);
          for (const [i, c] of columns.entries()) {
            way.set(c.x, 0, c.z).sub(from);
            const far = way.length();
            // die drei Rohre stehen nebeneinander
            at.set(-way.z, 0, way.x).multiplyScalar(((i - 1) * 3.1) / far).add(from);
            fx.tracer(at, way.divideScalar(-c.age), -c.age, true);
            way.normalize();
            fx.muzzle(at, way, true);
            fx.explosion(at.addScaledVector(way, 2.5), 2.6, { brief: true });
          }
          heard('big', from);
        },
        splash(c) {
          fx.splash(at.set(c.x, 0, c.z), WALL.height * 0.85);
          heard('splash', at);
        },
        hit: hurt
      }, hurry);
    },
    aim(boat) {
      const first = id ? GUNS[id]?.length ?? 0 : 0;
      state?.aims.forEach((a, i) => boat.aimGun(first + i, a, 0.09));
    },
    ahead(pos, vel) {
      return !!state?.out.some((c) => {
        const [dx, dz] = [c.x - pos.x, c.z - pos.z];
        return c.age < 1.4 && dx * vel.x + dz * vel.z > 0 && Math.hypot(dx, dz) < 560 && pos.y < WALL.height + 6;
      });
    }
  };
}
