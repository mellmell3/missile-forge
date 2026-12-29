/** Abgeworfene Stufen, Zusatzraketen und Tanks: taumeln hinter der Rakete her ins Meer */
import { Quaternion, Vector3, type Scene } from 'three';
import type { Shed } from '../contracts.ts';

interface Drop { piece: Shed; vel: Vector3; spin: Vector3; age: number }
export interface Falling {
  /** vel = Geschwindigkeit der Rakete, back = Richtung zum Heck; wild = durch eine Explosion weggeschleudert, in m/s */
  add(piece: Shed, vel: Vector3, back: Vector3, wild?: number): void;
  /** splash wird gerufen, wo etwas ins Wasser fällt */
  update(dt: number, sea: (x: number, z: number) => number, splash: (at: Vector3, size: number) => void): void;
  clear(): void;
}
export function createFalling(scene: Scene): Falling {
  let drops: Drop[] = [];
  const turn = new Quaternion();
  const axis = new Vector3();
  return {
    add(piece, vel, back, wild = 0) {
      scene.attach(piece.group);
      const r = () => Math.random() - 0.5;
      drops.push({
        piece, age: 0,
        // Trennladung stösst sie zurück
        vel: wild ? vel.clone().multiplyScalar(0.72).add(new Vector3(r(), r() + 0.25, r()).multiplyScalar(wild * 2)) : vel.clone().addScaledVector(back, piece.side ? 3 : 11),
        // Stufen kippen langsam quer, Zusätze machen das selbst
        spin: wild ? new Vector3(r() * 5, r() * 3, r() * 5) : piece.side ? new Vector3() : new Vector3(0.5 + Math.random() * 0.5, r() * 0.5, r() * 1.2)
      });
    },
    update(dt, sea, splash) {
      drops = drops.filter((d) => {
        const { group } = d.piece;
        d.age += dt;
        d.vel.y -= 9.81 * dt;
        // ohne Schub bremst die Luft
        d.vel.multiplyScalar(Math.exp(-0.42 * dt));
        group.position.addScaledVector(d.vel, dt);
        const speed = d.spin.length() * Math.min(1, d.age / 0.8);
        if (speed > 0) group.quaternion.multiply(turn.setFromAxisAngle(axis.copy(d.spin).normalize(), speed * 2 * dt));
        d.piece.fling(d.age);
        if (group.position.y > sea(group.position.x, group.position.z) && d.age < 40) return true;
        splash(group.position, d.piece.side ? 5 : 5 + d.piece.length * 1.5);
        d.piece.dispose();
        return false;
      });
    },
    clear() {
      drops.forEach((d) => d.piece.dispose());
      drops = [];
    }
  };
}
