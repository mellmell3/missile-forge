/** Kamera am Feuerleitgerät über der Brücke: zeigt einen Kontakt, wie er gerade dort draussen liegt. */
import { PerspectiveCamera, Vector3, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import type { Environment, Fx, Ship } from '../contracts.ts';
import type { Dress } from '../core/dress.ts';
import { shipById, type ShipId } from '../core/ships.ts';
import { createSignal, type SignalLamp } from '../models/ship-dress.ts';
import { createShip } from '../models/ships.ts';
import type { Mood } from '../world/moods.ts';
import type { Battle } from './battle.ts';

export interface Sight {
  /** wechselt der Kontakt, kommt ein neues Schiff ins Bild */
  key: string;
  ship: ShipId;
  dress: Dress;
  x: number; z: number; heading: number;
  /** Fahrt 0…1 */
  way: number;
  time: number;
  mood: Mood;
  /** Einschläge früherer Raketen */
  hits: readonly { x: number; y: number; z: number }[];
  /** Lampe drüben an */
  lamp: boolean;
}
/** Höhe der Kamera über Wasser */
const HEIGHT = 24;
/** Bildwinkel: enger geht das Objektiv nicht, darum erkennt man Fernes nur schlecht */
const NARROW = 1.5;
const WIDE = 15;
/** Verstärkung, damit das Bild bei jedem Licht etwa gleich hell ist */
const GAIN: Record<Mood, number> = { clear: 1, dawn: 1.35, day: 1, dusk: 2.3, night: 14, storm: 2.9 };

export interface Lookout {
  /** false, solange die Welt für einen Flug gebraucht wird */
  show(target: WebGLRenderTarget, sight: Sight | null, dt: number): boolean;
  /** Verstärkung der Kamera bei diesem Licht */
  gain(mood: Mood): number;
  /** Schiff wegräumen, bevor ein Flug beginnt */
  clear(): void;
}
const quiet: Fx = {
  explosion() {}, splash() {}, debris() {}, sparks() {}, tracer() {}, muzzle() {}, flak() {}, chaff() {},
  emitter: () => ({ position: new Vector3(), strength: 0, soot: 0, stop() {} })
} as unknown as Fx;

export function createLookout(renderer: WebGLRenderer, stage: Battle['stage'], idle: () => boolean): Lookout {
  const { scene, light } = stage;
  const env: Environment = stage.env;
  const camera = new PerspectiveCamera(4, 4 / 3, 5, 14000);
  const at = new Vector3();
  let boat: Ship | null = null;
  let lamp: SignalLamp | null = null;
  let key = '';
  let fov = 0;
  const clear = () => {
    if (!boat) return;
    scene.remove(boat.group);
    boat.dispose();
    boat = null;
    lamp = null;
    key = '';
    env.setWake(0, 0, 0, 1, 1, 0);
  };
  return {
    clear,
    gain: (mood) => GAIN[mood],
    show(target, sight, dt) {
      if (!idle()) return false;
      if (!sight) return clear(), true;
      light(sight.mood);
      const { length, beam } = shipById(sight.ship);
      if (key !== sight.key) {
        clear();
        boat = createShip(sight.ship, sight.dress);
        for (const h of sight.hits) boat.hit(at.set(h.x, h.y, h.z), 0.4, quiet);
        lamp = createSignal(sight.ship, boat);
        scene.add(boat.group);
        key = sight.key;
        fov = 0;
      }
      const ship = boat!;
      ship.place(sight.x, sight.z, sight.heading, sight.time);
      ship.update(sight.time, dt, quiet);
      ship.group.updateMatrixWorld(true);
      env.setWake(sight.x, sight.z, sight.heading, length, beam, sight.way);
      const far = Math.max(60, Math.hypot(sight.x, sight.z));
      // bequem im Bild: das Schiff nimmt gut die halbe Breite ein
      const wish = (2 * Math.atan((Math.max(length, ship.height * 1.5) * 0.92) / camera.aspect / far) * 180) / Math.PI;
      const next = Math.min(WIDE, Math.max(NARROW, wish));
      fov = fov ? fov + (next - fov) * (1 - Math.exp(-dt * 2.5)) : next;
      camera.fov = fov;
      camera.position.set(0, HEIGHT, 0);
      const sway = fov * 0.0006;
      at.set(sight.x, ship.height * 0.36, sight.z);
      camera.lookAt(at);
      camera.rotateX(Math.sin(sight.time * 0.9) * sway);
      camera.rotateY(Math.sin(sight.time * 0.63 + 1) * sway);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      lamp?.set(sight.lamp, far, fov, GAIN[sight.mood]);
      env.focusShadow(ship.group.position, length * 0.7 + 10);
      env.update(sight.time, dt, camera);
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(before);
      return true;
    }
  };
}
