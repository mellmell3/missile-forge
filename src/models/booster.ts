/** Startstufe für den Start von der Rampe: hängt hinter der Düse, brennt kurz und fällt ab. */
import { ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, AdditiveBlending, type Object3D, type Scene, Vector3 } from 'three';

export interface Booster {
  group: Group;
  length: number;
  setThrust(amount: number, time: number): void;
  /** Vom Heck lösen und fallen lassen; dir und speed der Rakete */
  drop(scene: Scene, dir: { x: number; y: number; z: number }, speed: number): void;
  update(dt: number, sea: (at: Vector3) => number): void;
  dispose(): void;
}
const LENGTH = 1.5;

export function createBooster(): Booster {
  const group = new Group();
  const steel = new MeshStandardMaterial({ color: 0x6d7477, roughness: 0.5, metalness: 0.6 });
  const tube = new Mesh(new CylinderGeometry(0.21, 0.23, LENGTH - 0.3, 24).rotateX(Math.PI / 2).translate(0, 0, (LENGTH - 0.3) / 2), steel);
  const bell = new Mesh(new CylinderGeometry(0.11, 0.2, 0.3, 24, 1, true).rotateX(-Math.PI / 2).translate(0, 0, LENGTH - 0.15), steel);
  const fire = new MeshBasicMaterial({ color: 0xffb060, transparent: true, blending: AdditiveBlending, depthWrite: false });
  const flame = new Mesh(new ConeGeometry(0.24, 3.4, 20, 1, true).rotateX(Math.PI / 2).translate(0, 0, LENGTH + 1.7), fire);
  flame.visible = false;
  group.add(tube, bell, flame);
  let free: Object3D | null = null;
  const vel = new Vector3();
  return {
    group, length: LENGTH,
    setThrust(amount, time) {
      flame.visible = amount > 0.01;
      flame.scale.set(1, 1, amount * (0.9 + 0.1 * Math.sin(time * 61)));
    },
    drop(scene, dir, speed) {
      flame.visible = false;
      scene.attach(group);
      free = group;
      vel.set(dir.x, dir.y, dir.z).multiplyScalar(speed * 0.8);
    },
    update(dt, sea) {
      if (!free) return;
      vel.y -= 9.81 * dt;
      vel.multiplyScalar(1 - 0.35 * dt);
      group.position.addScaledVector(vel, dt);
      group.rotateX(1.7 * dt);
      if (group.position.y < sea(group.position) - 1) group.visible = false;
    },
    dispose() {
      group.removeFromParent();
      for (const m of [tube, bell, flame]) m.geometry.dispose();
      steel.dispose();
      fire.dispose();
    }
  };
}
