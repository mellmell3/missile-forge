/** Startstufe für den Start von der Rampe: aus echten Raketenteilen, hängt hinter der Düse, brennt kurz und fällt ab. */
import { Group, Vector3, type Scene } from 'three';
import { sectionOf } from '../core/parts.ts';
import { createModule } from './missiles.ts';

export interface Booster {
  group: Group;
  /** bis zur Düse */
  length: number;
  setThrust(amount: number, time: number): void;
  /** Vom Heck lösen und fallen lassen; dir und speed der Rakete */
  drop(scene: Scene, dir: { x: number; y: number; z: number }, speed: number): void;
  /** true, wenn sie gerade ins Wasser fällt */
  update(dt: number, sea: (at: Vector3) => number): boolean;
  dispose(): void;
}

export function createBooster(): Booster {
  const group = new Group();
  const tank = createModule('body-1', { size: -2, color: 1, wrap: 2 });
  const engine = createModule('engine-2', { color: 6 });
  const front = sectionOf({ id: 'body-1', size: -2 }).length;
  const length = front + sectionOf({ id: 'engine-2' }).length;
  engine.group.position.z = front;
  // etwas dicker als die Rakete
  group.add(tank.group, engine.group);
  group.scale.set(1.12, 1.12, 1);
  let falling = false;
  const vel = new Vector3();
  const middle = new Vector3();
  return {
    group, length,
    setThrust: (amount, time) => engine.setThrust(amount, time),
    drop(scene, dir, speed) {
      engine.setThrust(0, 0);
      scene.attach(group);
      falling = true;
      vel.set(dir.x, dir.y, dir.z).multiplyScalar(speed * 0.8);
    },
    update(dt, sea) {
      if (!falling) return false;
      vel.y -= 9.81 * dt;
      vel.multiplyScalar(1 - 0.35 * dt);
      group.position.addScaledVector(vel, dt);
      // um die Mitte taumeln, nicht um das vordere Ende
      middle.set(0, 0, length / 2).applyQuaternion(group.quaternion);
      group.position.add(middle);
      group.rotateX(1.9 * dt);
      group.rotateY(0.5 * dt);
      group.position.sub(middle.set(0, 0, length / 2).applyQuaternion(group.quaternion));
      if (group.position.y > sea(group.position)) return false;
      falling = group.visible = false;
      return true;
    },
    dispose() {
      group.removeFromParent();
      tank.dispose();
      engine.dispose();
    }
  };
}
