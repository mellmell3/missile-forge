/** Angriff: Kamera im Flug, nach dem Einschlag und Zeitlupe */
import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { direction, hitMargin, isFree, sweepBoxes, toShip } from '../core/flight.ts';
import type { ShipDef } from '../core/ships.ts';
import type { Cam, Now, Readout } from './battle-types.ts';
import type { createCarrier } from './carrier.ts';

export const smooth = (t: number) => t * t * (3 - 2 * t);
export const UP = new Vector3(0, 1, 0);
/** Kamera im Flug, nach dem Einschlag und in der Zeitlupe */
export function createCameras({ camera, cam, watch, marked, now, readout, carrier, surface, pos, dir, quat, look, roll, turned, m4, v, w }: {
  camera: PerspectiveCamera; cam: Cam; watch: { at: Vector3; angle: number; radius: number; lift: number; ship: boolean }; marked: { y: number }; now(): Now; readout: Readout;
  carrier: ReturnType<typeof createCarrier>; surface(x: number, z: number): number;
  /** Lage der Rakete aus readPose, und Zwischenspeicher, die sich alle teilen */
  pos: Vector3; dir: Vector3; quat: Quaternion; look: Quaternion; roll: Quaternion; turned: Quaternion; m4: Matrix4; v: Vector3; w: Vector3;
}) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const from = new Vector3();
  /** Abstand, bei dem das ganze Schiff ins Bild passt, auch im Hochformat */
  const halfWidth = () => Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
  const watchRadius = (type: ShipDef, size: number, heading: number) => {
    const half = type.length * (0.44 * Math.abs(Math.cos(heading - watch.angle)) + 0.1) + 3;
    const depth = type.length * 0.55 * Math.abs(Math.sin(heading - watch.angle));
    return Math.max(size * 3.6, half / Math.min(0.62, halfWidth()) + type.length * 0.12 + depth);
  };

  // im Hochformat mehr Höhe, damit die Breite nicht zu eng wird
  const lens = () => (camera.aspect < 1 ? 74 : 56);
  /** nach der Drohne wieder das normale Objektiv */
  const useLens = () => {
    if (camera.fov === lens()) return;
    camera.fov = lens();
    camera.updateProjectionMatrix();
  };
  /** Abstand und Bildmitte passend zum Format; auch beim Drehen des Handys */
  const frameWatch = () => {
    const { phase, def, track, height, width, tape } = now();
    if (phase === 'impact' && watch.ship && def && track) {
      watch.radius = watchRadius(def, cam.blast, track.heading);
      watch.lift = marked.y + watch.radius * 0.24 + 3;
    }
    if (cam.card && height <= 480 && camera.aspect > 1) camera.setViewOffset(width, height, width * 0.213, 0, width, height);
    // der Streifen ist breit und deckt die untere Hälfte zu: alles nach oben rücken
    else if (cam.card && tape) camera.setViewOffset(width, height, 0, height * 0.24, width, height);
    else if (camera.view?.enabled) camera.clearViewOffset();
  };
  const flyCamera = (dt: number) => {
    const { flight, missile, swim, stats, whole, rail, carry, own, time } = now();
    if (!flight || !missile) return;
    const close = readout.distance < flight.speed * 2.6;
    const nose = !swim && isFree(flight) && !flight.loose && (cam.view === 'nose' || (cam.view === 'auto' && close && !stats.bus && !whole));
    readout.nose = nose;
    cam.blend += Math.sign((nose ? 1 : 0) - cam.blend) * Math.min(Math.abs((nose ? 1 : 0) - cam.blend), dt / 0.5);
    const b = smooth(cam.blend);

    // Verfolger: dreht etwas verzögert nach
    look.slerp(quat, 1 - Math.exp(-dt / 0.13));
    cam.dip += ((swim ? 1 : 0) - cam.dip) * (1 - Math.exp(-dt * 3));
    // mehrere Köpfe: etwas zurückbleiben, damit alle ins Bild passen
    cam.fanned += ((whole ? 1 : 0) - cam.fanned) * (1 - Math.exp(-dt * 2.4));
    from.set(0, 2.5 + 8.5 * cam.dip + 1.4 * cam.fanned, missile.length * 0.5 + 7.5 + 19 * cam.dip + 7 * cam.fanned).applyQuaternion(look);
    let side = 0;
    // erst Flugzeug und Rakete zeigen, nach der Zündung aufschliessen
    if (rail ? flight.time > 0.55 : flight.phase !== 'drop') cam.wide = Math.max(0, cam.wide - dt / 1.4);
    const { jet } = carrier;
    if (cam.wide > 0 && jet && !rail) {
      const far = Math.max(15, (jet.span * 0.5 + 2.2) / halfWidth()) + jet.length * 0.3;
      side = cam.swing.from * smooth(Math.min(1, Math.max(0, (carry - cam.swing.hold) / (cam.swing.time - cam.swing.hold))));
      // um die Rumpfmitte drehen (Horizont bleibt gerade), am Anfang tiefer, damit man unter den Flügel sieht
      const x = -jet.hardpoint.x;
      v.set((camera.aspect < 1 ? 0 : 2.6) - x, 1.1 - side * 1.6, far).applyQuaternion(look).applyAxisAngle(UP, side);
      v.add(w.set(x, 0, 0).applyQuaternion(look));
      from.lerp(v, smooth(cam.wide));
    }
    from.add(pos);
    // Nase: fest an der Rakete
    roll.setFromAxisAngle(v.set(0, 0, 1), flight.roll * 0.55);
    w.copy(missile.noseCamera).applyQuaternion(quat).add(pos);
    camera.position.lerpVectors(from, w, b);
    // im Bogen über die Rakete, nie hindurch
    camera.position.add(v.set(0, Math.sin(Math.PI * b) * 2.3, 0).applyQuaternion(quat));
    // knapp über den Wellen nicht untertauchen
    camera.position.y = Math.max(camera.position.y, surface(camera.position.x, camera.position.z) + 0.9);
    camera.quaternion.copy(look).slerp(quat, b);
    if (side) camera.quaternion.premultiply(turned.setFromAxisAngle(UP, side));
    camera.quaternion.multiply(roll.slerp(IDENTITY, 1 - (0.25 + 0.75 * b)));
    if (cam.dip > 0.01) camera.rotateX(-0.17 * cam.dip);
    if (rail && own && cam.wide > 0) {
      // vom Achterdeck aus zusehen, dann der Rakete nachfliegen
      const k = smooth(cam.wide);
      own.lookout(camera.aspect, carry > 0 ? 1 - carry / cam.swing.time : 1, w);
      camera.position.lerp(w, k);
      m4.lookAt(camera.position, v.copy(pos).addScaledVector(dir, 1.5), UP);
      camera.quaternion.slerp(turned.setFromRotationMatrix(m4), k);
    }
    missile.group.visible = b < 0.9 && !swim;
    const rumble = 0.0016 * flight.speed / 130 * (0.4 + b);
    // Treffer der Flak rütteln
    const jolt = cam.shake * cam.shake * 0.045;
    camera.rotateX(Math.sin(time * 71) * rumble + Math.sin(time * 43) * jolt);
    camera.rotateY(Math.sin(time * 57 + 1) * rumble + Math.sin(time * 37 + 2) * jolt * 0.7);
    camera.rotateZ(Math.sin(time * 31 + 1) * jolt * 0.6);
  };

  /** Zeitlupe: die letzten Meter vor dem Schiff und der Moment danach */
  const slowDown = (dt: number) => {
    const { phase, flight, ship, track, def, carry } = now();
    let near = false;
    if (phase === 'fly' && flight && ship && track && def && carry <= 0 && isFree(flight) && !calm.matches) {
      const d = direction(flight);
      const ahead = flight.speed * 0.16;
      if (Math.hypot(flight.pos.x - track.x, flight.pos.z - track.z) < def.length + ahead + 10) {
        const pose = { x: track.x, y: ship.group.position.y, z: track.z, heading: track.heading };
        const to = { x: flight.pos.x + d.x * ahead, y: flight.pos.y + d.y * ahead - flight.fall * 0.16, z: flight.pos.z + d.z * ahead };
        near = !!sweepBoxes(toShip(flight.pos, pose), toShip(to, pose), ship.boxes, hitMargin(def.length));
      }
    }
    cam.tempo = near ? 0.32 : Math.min(1, cam.tempo + dt * 5);
  };

  const watchCamera = (dt: number) => {
    const { track, def, land, time } = now();
    watch.angle += dt * 0.055;
    if (watch.ship && track && def) {
      // dem Schiff langsam nachführen
      v.set(track.x, marked.y + Math.min(8, def.length * 0.06), track.z);
      watch.at.lerp(v, 1 - Math.exp(-dt / 1.4));
    }
    camera.position.set(
      watch.at.x + Math.sin(watch.angle) * watch.radius,
      0,
      watch.at.z + Math.cos(watch.angle) * watch.radius
    );
    camera.position.y = Math.max(watch.lift, surface(camera.position.x, camera.position.z) + (land ? 5 : 2.5));
    v.copy(watch.at);
    v.y += watch.radius * (camera.aspect < 1 ? -0.12 : 0.1);
    camera.lookAt(v);
    const s = cam.shake * cam.shake * 0.03;
    camera.rotateX(Math.sin(time * 47) * s);
    camera.rotateZ(Math.sin(time * 39 + 2) * s * 0.6);
  };

  const project = (p: Vector3, out: { x: number; y: number }): boolean => {
    const { width, height } = now();
    w.copy(p).applyMatrix4(camera.matrixWorldInverse);
    const behind = w.z > -0.01;
    w.applyMatrix4(camera.projectionMatrix);
    out.x = (w.x * 0.5 + 0.5) * width;
    out.y = (-w.y * 0.5 + 0.5) * height;
    return behind;
  };
  return { halfWidth, watchRadius, lens, useLens, frameWatch, flyCamera, slowDown, watchCamera, project };
}
const IDENTITY = new Quaternion();
