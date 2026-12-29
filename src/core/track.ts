import type { ShipDef, ShipPose } from './ships.ts';

/** Fahrender Kurs eines Schiffs, Schritt für Schritt (gleichmässig, ohne Ruckeln) */
export interface Track extends ShipPose {
  course: number;
  time: number;
  speed: number;
}

/** side 1 = nach rechts, -1 = nach links (vom Schützen aus); base = Schräglage des Kurses in rad */
export function startTrack(def: ShipDef, side: number, base: number): Track {
  const course = side > 0 ? base : Math.PI - base;
  return { x: 0, z: 0, heading: course, course, time: 0, speed: def.speed };
}

export function stepTrack(t: Track, def: ShipDef, dt: number, sinking = false, way = 1, steer = true): void {
  if (steer || sinking) t.time += dt;
  if (sinking) t.speed *= Math.exp(-dt / 1.6);
  else if (steer) t.heading = t.course + def.weave * Math.sin(0.35 * t.time);
  t.x += Math.cos(t.heading) * t.speed * way * dt;
  t.z -= Math.sin(t.heading) * t.speed * way * dt;
}
