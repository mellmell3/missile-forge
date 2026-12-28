/** Die Küstenbasis: Mole mit drehbarer Startrampe. Ursprung = Mitte der Rampe auf Meereshöhe. */
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, type Vector3 } from 'three';
import { RAMP } from '../core/flight.ts';

export interface Base {
  group: Group;
  /** Rampe in diese Richtung drehen, passend zur Länge der Rakete */
  aim(yaw: number, length: number): void;
  ignite(): void;
  /** Standort der Kamera beim Start; t = 0…1 bis zum Zünden */
  lookout(aspect: number, t: number, out: Vector3): void;
  update(time: number, dt: number): void;
}
export function createBase(): Base {
  const group = new Group();
  const grey = new MeshStandardMaterial({ color: 0x80807a, roughness: 0.9 });
  const deck = new Mesh(new BoxGeometry(24, 7, 24).translate(0, 0.5, 0), grey);
  const mount = new Group();
  const rail = new Mesh(new BoxGeometry(0.4, 0.3, 7), grey);
  rail.rotation.x = RAMP.pitch;
  rail.position.y = RAMP.height - 0.45;
  mount.add(rail);
  group.add(deck, mount);
  let facing = 0;
  return {
    group,
    aim(yaw) { mount.rotation.y = facing = yaw; },
    ignite() {},
    lookout(aspect, t, out) {
      const far = aspect < 1 ? 15 : 11;
      const a = facing + 0.95 - 0.25 * t;
      out.set(Math.sin(a) * far, RAMP.height - 0.6, Math.cos(a) * far);
    },
    update() {}
  };
}
