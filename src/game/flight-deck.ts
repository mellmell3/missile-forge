/** Vom Flugzeugträger starten während des Angriffs Jets: über das Katapult, dann steigend davon. */
import { Euler, Quaternion, Vector3, type Scene } from 'three';
import type { Emitter, Fx, Jet, Ship } from '../contracts.ts';
import type { TargetId } from '../core/ships.ts';
import { createJet } from '../models/jets.ts';
import { CATAPULT } from '../models/ship-capital.ts';

/** Sekunden am Katapult, in der Luft, Pause bis zum nächsten */
const RUN = 2.3;
const AWAY = 9;
const PAUSE = 5;
export interface FlightDeck {
  begin(id: TargetId): void;
  /** open = Deck frei; ein brennendes startet nichts mehr */
  update(ship: Ship, heading: number, time: number, dt: number, open: boolean): void;
  clear(): void;
}
export function createFlightDeck(scene: Scene, fx: Fx): FlightDeck {
  let jet: Jet | null = null;
  let steam: Emitter | null = null;
  let on = false;
  /** < 0 = wartet */
  let clock = -3;
  const pos = new Vector3();
  const vel = new Vector3();
  const quat = new Quaternion();
  const euler = new Euler(0, 0, 0, 'YXZ');
  const [x0, z0] = CATAPULT.from;
  const [x1, z1] = CATAPULT.to;
  const slant = Math.atan2(-(z1 - z0), x1 - x0);
  const rest = (): void => {
    steam?.stop();
    steam = null;
    if (jet) jet.group.visible = false;
  };
  return {
    begin(id) {
      rest();
      on = id === 'carrier';
      clock = -2.5;
      if (on && !jet) scene.add((jet = createJet(4, { paint: 'sea', number: '', tail: '', kills: 0 })).group);
      if (jet) jet.group.visible = false;
    },
    update(ship, heading, time, dt, open) {
      if (!on || !jet) return;
      if (clock < 0 && (!open || (clock += dt) < 0)) return;
      const was = clock;
      clock += dt;
      jet.group.visible = true;
      // Kurs über dem Schiff: Bug zeigt nach (cos h, 0, -sin h), Jet nach -Z
      const yaw = heading + slant - Math.PI / 2;
      if (clock < RUN) {
        const k = (clock / RUN) ** 2;
        pos.set(x0 + (x1 - x0) * k, CATAPULT.y + 2.5, z0 + (z1 - z0) * k);
        ship.group.children[0]!.localToWorld(pos);
        quat.setFromEuler(euler.set(0.03, yaw, 0));
        steam ??= fx.emitter('steam', 1.6);
        steam.position.copy(pos);
        steam.position.y -= 2;
        jet.setThrottle(1.9, time);
      } else {
        if (was < RUN) {
          vel.set(-Math.sin(yaw), 0.05, -Math.cos(yaw)).multiplyScalar(78);
          steam?.stop();
          steam = null;
        }
        const t = clock - RUN;
        const bank = Math.min(1, Math.max(0, (t - 1.8) / 1.2)) * 0.95;
        vel.applyAxisAngle(UP, bank * 0.32 * dt);
        vel.y += (t < 0.6 ? -1 : 7.5) * dt;
        vel.multiplyScalar(1 + 0.14 * dt);
        pos.addScaledVector(vel, dt);
        quat.setFromEuler(euler.set(Math.atan2(vel.y, Math.hypot(vel.x, vel.z)) + 0.1, Math.atan2(-vel.x, -vel.z), bank));
        jet.setThrottle(Math.max(1, 1.9 - t * 0.2), time);
        if (t > AWAY) {
          rest();
          clock = -PAUSE;
          return;
        }
      }
      jet.group.position.copy(pos);
      jet.group.quaternion.copy(quat);
    },
    clear() {
      on = false;
      rest();
    }
  };
}
const UP = new Vector3(0, 1, 0);
