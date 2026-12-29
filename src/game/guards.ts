/** Begleitschiffe: fahren neben dem Ziel her, schiessen mit und lassen sich ausschalten. */
import { Vector3, type Scene } from 'three';
import type { Fx, Ship } from '../contracts.ts';
import { newDamage, record, type Blow, type Damage, type ZoneHit } from '../core/damage.ts';
import { GUARDS, SILENT, type Guard } from '../core/escort.ts';
import { newFlak, resetFlak, stepFlak, type Body, type Flak, type FlakEvents } from '../core/flak.ts';
import { hitMargin, snapToBoxes, sweepBoxes, toShip } from '../core/flight.ts';
import { shipById, type ShipDef, type TargetId, type ShipPose } from '../core/ships.ts';
import { createShip } from '../models/ships.ts';

export interface Escort {
  def: ShipDef; ship: Ship; flak: Flak; damage: Damage;
  at: ShipPose; ahead: number; side: number;
  lost: number;
  /** ausser Gefecht, gesunken */
  quiet: boolean; sunk: boolean;
}
/** rad/s */
const FOLLOW = 0.012;
type Spot = { x: number; y: number; z: number };
type Target = Parameters<typeof stepFlak>[2];

export interface Guards {
  readonly list: readonly Escort[];
  /** toward = Peilung vom Ziel zum Schützen */
  begin(id: TargetId, main: ShipPose, toward: number, body: Body): void;
  /** neue Rakete */
  reset(): void;
  step(main: ShipPose, target: Target, dt: number, on: (ship: Ship, flak: Flak) => FlakEvents): void;
  /** Hat die Rakete auf dem Weg von a nach b eines getroffen? */
  sweep(a: Spot, b: Spot, gap: number): { escort: Escort; local: Spot } | null;
  strike(e: Escort, local: Spot, damage: number, fuze: number | undefined, fx: Fx, blow?: Blow): { hit: ZoneHit; silenced: boolean; sunk: boolean };
  update(time: number, dt: number, fx: Fx): void;
  clear(): void;
}
export function createGuards(scene: Scene): Guards {
  let list: Escort[] = [];
  /** 1 oder -1: auf welcher Seite des Ziels der Schütze ist */
  let near = 1;
  /** Kurs des Verbands: folgt einem hart abdrehenden Ziel nur langsam */
  let form = 0;
  const place = (e: Escort, main: ShipPose): void => {
    const [c, s] = [Math.cos(form), Math.sin(form)];
    const side = e.side * near;
    e.at.x = main.x + c * e.ahead + s * side;
    e.at.z = main.z - s * e.ahead + c * side;
    e.at.heading = form;
  };
  return {
    get list() { return list; },
    begin(id, main, toward, body) {
      form = main.heading;
      near = Math.sin(toward) * Math.sin(main.heading) + Math.cos(toward) * Math.cos(main.heading) >= 0 ? 1 : -1;
      list = (GUARDS[id] ?? []).map((g: Guard): Escort => {
        const def = shipById(g.id);
        const e: Escort = { def, ship: createShip(g.id), flak: newFlak(g.id, body), damage: newDamage(), at: { x: 0, z: 0, heading: 0 }, ahead: g.ahead, side: g.side, lost: 0, quiet: false, sunk: false };
        place(e, main);
        scene.add(e.ship.group);
        return e;
      });
    },
    reset() { for (const e of list) resetFlak(e.flak); },
    step(main, target, dt, on) {
      if (list.length) form += Math.max(-FOLLOW * dt, Math.min(FOLLOW * dt, Math.atan2(Math.sin(main.heading - form), Math.cos(main.heading - form))));
      for (const e of list) {
        // wer getroffen ist, fällt zurück
        if (e.quiet) e.ahead -= (e.sunk ? 9 : 4) * dt;
        place(e, main);
        e.damage.stun = Math.max(0, e.damage.stun - dt);
        stepFlak(e.flak, e.at, e.quiet || e.damage.stun ? null : e.damage.dark && target ? { ...target, jam: 0.8 } : target, dt, Math.random, on(e.ship, e.flak));
      }
    },
    sweep(a, b, gap) {
      for (const e of list) {
        if (e.sunk || Math.hypot(b.x - e.at.x, b.z - e.at.z) > e.def.length + 20 || b.y > e.ship.height + 12) continue;
        const pose = { x: e.at.x, y: e.ship.group.position.y, z: e.at.z, heading: e.at.heading };
        const hit = sweepBoxes(toShip(a, pose), toShip(b, pose), e.ship.boxes, hitMargin(e.def.length) + gap);
        if (hit) return { escort: e, local: snapToBoxes(hit, e.ship.boxes) };
      }
      return null;
    },
    strike(e, local, damage, fuze, fx, blow) {
      const hit = record(e.damage, e.def.id, local, damage, fuze, blow);
      e.lost += hit.damage;
      for (const i of e.damage.dead) if (e.flak.guns[i]) e.flak.guns[i].dead = true;
      const was = e.quiet;
      const at = new Vector3(local.x, local.y, local.z);
      e.ship.hit(at, Math.min(1, hit.damage / e.def.hp), fx);
      const sunk = e.lost >= e.def.hp;
      if (sunk) {
        e.sunk = true;
        e.ship.sink(at, fx);
      }
      e.quiet ||= e.lost >= e.def.hp * SILENT || e.flak.guns.every((g) => g.dead);
      return { hit, silenced: e.quiet && !was, sunk };
    },
    update(time, dt, fx) {
      for (const e of list) {
        e.ship.place(e.at.x, e.at.z, e.at.heading, time);
        e.flak.guns.forEach((g, i) => e.ship.aimGun(i, g.aim, g.lift));
        e.ship.update(time, dt, fx);
      }
    },
    clear() {
      for (const e of list) {
        scene.remove(e.ship.group);
        e.ship.dispose();
      }
      list = [];
    }
  };
}
