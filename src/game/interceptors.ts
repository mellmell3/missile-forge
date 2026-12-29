/** Abfangraketen in der Szene: gebaut aus echten Raketenteilen, mit Rauchspur. Die Rechnung steht in core/sam.ts. */
import { Quaternion, Vector3, type Scene } from 'three';
import type { Emitter, Fx, Missile } from '../contracts.ts';
import { design } from '../core/blueprint.ts';
import type { Sam } from '../core/sam.ts';
import { createMissile } from '../models/missiles.ts';

const PLAN = design('nose-2 body-1 body-1 engine-2 | fin-1@1.1 fin-1@3.1');
const NOSE = new Vector3(0, 0, -1);

export interface Interceptors {
  launch(sam: Sam): void;
  end(sam: Sam): void;
  /** ahead = Bruchteil des Rechenschritts, damit nichts ruckelt */
  update(ahead: number, time: number): void;
  clear(): void;
}
export function createInterceptors(scene: Scene, fx: Fx): Interceptors {
  /** fertig gebaute warten auf den nächsten Start */
  const spare: Missile[] = [];
  const live = new Map<Sam, { body: Missile; trail: Emitter }>();
  const dir = new Vector3();
  const quat = new Quaternion();
  const end = (sam: Sam): void => {
    const x = live.get(sam);
    if (!x) return;
    x.trail.stop();
    scene.remove(x.body.group);
    spare.push(x.body);
    live.delete(sam);
  };
  return {
    end,
    launch(sam) {
      const body = spare.pop() ?? createMissile(PLAN);
      body.group.scale.setScalar(1.25);
      scene.add(body.group);
      live.set(sam, { body, trail: fx.emitter('trail', 1.5) });
    },
    update(ahead, time) {
      for (const [sam, { body, trail }] of live) {
        dir.set(sam.vel.x, sam.vel.y, sam.vel.z);
        body.group.position.set(sam.pos.x, sam.pos.y, sam.pos.z).addScaledVector(dir, ahead);
        body.group.quaternion.copy(quat.setFromUnitVectors(NOSE, dir.normalize()));
        body.setThrust(1, time);
        trail.position.copy(body.nozzle).multiplyScalar(1.25).applyQuaternion(quat).add(body.group.position);
        trail.strength = 1;
      }
    },
    clear() { for (const sam of [...live.keys()]) end(sam); }
  };
}
