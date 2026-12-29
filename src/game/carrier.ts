import { Quaternion, Vector3, type Scene } from 'three';
import type { Jet } from '../contracts.ts';
import { STEP } from '../core/flight.ts';
import type { JetDef } from '../core/jets.ts';
import type { JetLook } from '../core/livery.ts';
import { createJet } from '../models/jets.ts';
import { RADIUS } from '../models/missiles.ts';

/** Lage im Raum: yaw > 0 = links, roll > 0 = linker Flügel tiefer */
export interface Pose { pos: Vector3; yaw: number; pitch: number; roll: number }

/** Das Trägerflugzeug: trägt die Rakete, lässt sie fallen und dreht nach links weg. */
export interface Carrier {
  readonly jet: Jet | null;
  /** Im Bild und nah genug für Schatten */
  readonly near: boolean;
  /** Flugzeug bauen, falls ein anderes gebraucht wird (dauert einen Moment, darum früh rufen) */
  prepare(def: JetDef, look?: JetLook): void;
  /** über die Rakete setzen, turn = deren ganze Lage */
  /** jut = so weit ragt die Rakete oben über den Rumpf hinaus */
  hold(pose: Pose, turn: Quaternion, speed: number, jut?: number): void;
  release(): void;
  step(): void;
  /** Bild setzen; rest = angebrochener Zeitschritt */
  show(rest: number, time: number): void;
  hide(): void;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const Z = new Vector3(0, 0, 1);
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);

export function createCarrier(scene: Scene): Carrier {
  let jet: Jet | null = null;
  let def: JetDef | null = null;
  let state: 'away' | 'hold' | 'free' = 'away';
  let speed = 0;
  let since = 0;
  let throttle = 0.8;
  let bay = 1;
  const now: Pose = { pos: new Vector3(), yaw: 0, pitch: 0, roll: 0 };
  const quat = new Quaternion();
  const q = new Quaternion();
  const v = new Vector3();

  const turn = () => quat.setFromAxisAngle(Y, now.yaw).multiply(q.setFromAxisAngle(X, now.pitch)).multiply(q.setFromAxisAngle(Z, now.roll));

  const carrier: Carrier = {
    get jet() { return jet; },
    get near() { return state === 'hold' || (state === 'free' && since < 2.5); },
    prepare(next, look) {
      if (def?.tier === next.tier) {
        if (look) jet?.dress(look);
        return;
      }
      if (jet) {
        scene.remove(jet.group);
        jet.dispose();
      }
      def = next;
      jet = createJet(next.tier, look);
      jet.group.visible = false;
      jet.group.rotation.order = 'YXZ';
      scene.add(jet.group);
    },
    hold(pose, facing, pace, jut = 0) {
      if (!jet) return;
      state = 'hold';
      since = 0;
      speed = pace;
      throttle = 0.8;
      now.yaw = pose.yaw;
      now.pitch = pose.pitch;
      now.roll = pose.roll;
      // Aufhängung liegt über der Mitte der Rakete
      const { hardpoint } = jet;
      v.set(hardpoint.x, hardpoint.y - RADIUS - jut, hardpoint.z).applyQuaternion(facing);
      now.pos.copy(pose.pos).sub(v);
      jet.group.visible = true;
      jet.group.position.copy(now.pos);
      jet.group.quaternion.copy(facing);
      // im geschlossenen Schacht hätte die grosse Rakete keinen Platz
      bay = 1;
    },
    release() {
      if (state === 'hold') state = 'free';
    },
    step() {
      if (state !== 'free' || !def) return;
      since += STEP;
      // kurz geradeaus, damit die Rakete frei fällt, dann Schräglage und hochziehen
      const go = smooth(clamp01((since - 0.35) / 0.8));
      now.roll += (1.12 * go - now.roll) * (1 - Math.exp(-STEP / 0.3));
      now.yaw += ((9.81 * Math.tan(now.roll)) / speed) * STEP;
      now.pitch += (0.3 - now.pitch) * go * 0.9 * STEP;
      const burner = def.tier >= 3;
      speed += (burner ? 16 : 5) * go * STEP;
      throttle += ((burner ? 1.7 : 1) - throttle) * go * 3 * STEP;
      if (since > 0.6) bay = 1 - smooth(clamp01((since - 0.6) / 0.8));
      v.set(0, 0, -speed * STEP).applyQuaternion(turn());
      now.pos.add(v);
      if (since > 9) carrier.hide();
    },
    show(rest, time) {
      if (!jet || state === 'away') return;
      if (state === 'free') {
        jet.group.quaternion.copy(turn());
        jet.group.position.copy(now.pos).add(v.set(0, 0, -speed * rest).applyQuaternion(quat));
      }
      const go = state === 'free' ? smooth(clamp01((since - 0.35) / 0.5)) * (1 - smooth(clamp01((since - 1.1) / 0.6))) : 0;
      const work = Math.sin(time * 2.3) * 0.06;
      jet.steer(-go * 0.8 + work, (state === 'free' ? smooth(clamp01((since - 0.4) / 0.6)) * 0.45 : 0) - work * 0.5);
      jet.setThrottle(throttle, time);
      jet.setBay(bay);
    },
    hide() {
      state = 'away';
      if (jet) jet.group.visible = false;
    }
  };
  return carrier;
}
