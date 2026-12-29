/** Drehbare Geschütze: im Modellraum gebaut, gedreht um ihren Drehpunkt. Für Schiffe und Stellungen an Land. */
import { Group, Mesh, Object3D, Vector3 } from 'three';
import type { Builder } from './ship-build.ts';
import type { Turret } from './ship-types.ts';

export interface Mounted { def: Turret; base: Group; meshes: readonly Mesh[]; aim(aim: number, lift: number): void; muzzle(out: Vector3): Vector3 }

export function mountGuns(defs: readonly Turret[], parent: Object3D, make: (part: Builder) => Mesh): Mounted[] {
  return defs.map((def) => {
    const [base, tilt] = [new Group(), new Group()];
    const [mount, tube] = [make(def.mount), make(def.tube)];
    const [ax, az] = [Math.cos(def.rest), -Math.sin(def.rest)];
    base.position.set(def.x, def.y, def.z);
    mount.position.copy(base.position).negate();
    tilt.position.set(ax * def.lead, 0, az * def.lead);
    tube.position.copy(mount.position).sub(tilt.position);
    const end = new Vector3(ax * def.length, Math.sin(def.tilt) * def.length, az * def.length);
    // Kippachse quer zum Rohr
    const axis = new Vector3(-az, 0, ax);
    const along = Math.abs(az) < 0.01;
    const up = Math.sign(ax) || 1;
    tilt.add(tube);
    base.add(mount, tilt);
    parent.add(base);
    return {
      def, base, meshes: [mount, tube],
      aim(aim, lift) {
        base.rotation.y = aim - def.rest;
        if (along) tilt.rotation.z = (lift - def.tilt) * up;
        else tilt.quaternion.setFromAxisAngle(axis, lift - def.tilt);
      },
      muzzle: (out) => tilt.localToWorld(out.copy(end))
    };
  });
}
