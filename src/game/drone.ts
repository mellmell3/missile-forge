/** Aufklärungsdrohne: fliegt vor dem Schuss einmal der Küste entlang und schaut senkrecht hinunter. */
import { MathUtils, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { Spot } from '../core/shore.ts';

export const DRONE = { above: 215, speed: 74, drift: 46, frames: 5, fov: 31 };
export interface Drone {
  readonly at: Vector3;
  /** Bilder, die noch auf dem Film sind */
  readonly frames: number;
  readonly done: boolean;
  begin(spots: readonly Spot[], level: number): void;
  /** side = Steuern quer zum Weg, -1…1 (rechts = aufs Meer hinaus) */
  step(side: number, dt: number): void;
  pose(camera: PerspectiveCamera, time: number): void;
  /** ein Bild verbrauchen; site = Platz darauf (null = nur Landschaft), off = Meter neben der Bildmitte */
  snap(): { site: number | null; off: number } | null;
  finish(): void;
}
export function createDrone(): Drone {
  const at = new Vector3();
  const down = new Quaternion();
  const turn = new Quaternion();
  let spots: readonly Spot[] = [];
  let drift = 0;
  let frames = 0;
  let end = 0;
  return {
    at,
    get frames() { return frames; },
    get done() { return at.x >= end || frames <= 0; },
    begin(list, level) {
      spots = list;
      const xs = list.map((p) => p.x);
      const mean = list.reduce((n, p) => n + p.z, 0) / list.length;
      at.set(Math.min(...xs) - 210, level + DRONE.above, mean + (Math.random() < 0.5 ? -1 : 1) * (30 + Math.random() * 25));
      end = Math.max(...xs) + 120;
      drift = 0;
      frames = DRONE.frames;
    },
    step(side, dt) {
      drift += (side * DRONE.drift - drift) * (1 - Math.exp(-dt * 2.6));
      at.x = Math.min(end, at.x + DRONE.speed * dt);
      at.z += drift * dt;
    },
    pose(camera, time) {
      camera.position.copy(at);
      // oben im Bild ist vorn (+x), rechts das Meer (+z)
      down.setFromAxisAngle(AXIS, -Math.PI / 2);
      camera.quaternion.copy(turn.setFromAxisAngle(UP, -Math.PI / 2)).multiply(down);
      camera.rotateX(Math.sin(time * 1.3) * 0.007 + Math.sin(time * 23) * 0.0006);
      camera.rotateY(-drift * 0.0011 + Math.sin(time * 0.9 + 1) * 0.008);
      camera.rotateZ(MathUtils.degToRad(Math.sin(time * 0.6) * 1.2));
    },
    snap() {
      if (frames <= 0) return null;
      frames--;
      let [site, off] = [null as number | null, Infinity];
      spots.forEach((p, i) => {
        const d = Math.hypot(p.x - at.x, p.z - at.z);
        if (Math.abs(p.x - at.x) < 52 && Math.abs(p.z - at.z) < 70 && d < off) [site, off] = [i, d];
      });
      return { site, off };
    },
    finish() { at.x = end; }
  };
}
const AXIS = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
