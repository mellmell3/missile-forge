/** Fotomodus: Die Welt steht still, eine eigene Kamera kreist um die Rakete oder das Schiff. */
import { PerspectiveCamera, Vector3 } from 'three';
import type { Film } from './post.ts';

/** Was fotografiert wird: Mitte und Grösse in Metern */
export interface Subject { at: Vector3; size: number }
export interface Stage {
  subject(): Subject;
  /** höchstens so tief darf die Kamera; −Infinity = kein Boden */
  floor(x: number, z: number): number;
}
export type Tint = 'color' | 'mono' | 'faded';
export const TINTS: readonly { id: Tint; name: string; film: Partial<Film> }[] = [
  { id: 'color', name: 'Color', film: { color: 1.02, grain: 0.35, edge: 0.3 } },
  { id: 'mono', name: 'Black and white', film: { color: 0, grain: 0.95, edge: 0.5 } },
  { id: 'faded', name: 'Faded', film: { color: 0.52, grain: 0.8, edge: 0.2, exposure: 1.12 } }
];
export interface Photo {
  readonly active: boolean;
  readonly camera: PerspectiveCamera;
  tint: Tint;
  begin(stage: Stage, from: PerspectiveCamera): void;
  end(): void;
  drag(dx: number, dy: number): void;
  zoom(factor: number): void;
  key(code: string, down: boolean): boolean;
  release(): void;
  update(dt: number): void;
  film(base: Film): Film;
  resize(width: number, height: number): void;
}
const MOVES: Record<string, readonly [number, number, number]> = {
  KeyA: [-1, 0, 0], ArrowLeft: [-1, 0, 0], KeyD: [1, 0, 0], ArrowRight: [1, 0, 0], KeyW: [0, 1, 0], ArrowUp: [0, 1, 0], KeyS: [0, -1, 0], ArrowDown: [0, -1, 0], KeyQ: [0, 0, 1], KeyE: [0, 0, -1]
};
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export function createPhoto(): Photo {
  const camera = new PerspectiveCamera(34, 1.6, 0.2, 15_000);
  const keys = new Set<string>();
  const at = new Vector3();
  const home = new Vector3();
  const v = new Vector3();
  const [right, up] = [new Vector3(), new Vector3()];
  let stage: Stage | null = null;
  let size = 5;
  let [yaw, pitch, far, roll] = [0, 0, 20, 0];
  const photo: Photo = {
    camera,
    tint: 'color',
    get active() { return !!stage; },
    begin(next, from) {
      stage = next;
      const s = next.subject();
      size = Math.max(1.5, s.size);
      home.copy(s.at);
      at.copy(s.at);
      // anfangs dort, wo die Kamera gerade war, aber nah genug
      v.copy(from.position).sub(at);
      const dist = v.length() || 1;
      yaw = Math.atan2(v.x, v.z);
      pitch = clamp(Math.asin(clamp(v.y / dist, -1, 1)), -0.5, 1.2);
      far = clamp(dist * 1.25, size * 1.5, size * 5);
      roll = 0;
      keys.clear();
      photo.update(0);
    },
    end() {
      stage = null;
      keys.clear();
    },
    drag(dx, dy) {
      yaw -= dx * 0.0052;
      pitch = clamp(pitch + dy * 0.0042, -1.45, 1.45);
    },
    zoom(factor) { far = clamp(far * factor, size * 0.7, size * 26); },
    key(code, down) {
      if (!(code in MOVES)) return false;
      if (down) keys.add(code);
      else keys.delete(code);
      return true;
    },
    release: () => keys.clear(),
    update(dt) {
      if (!stage) return;
      const move = [0, 0, 0];
      for (const k of keys) MOVES[k]!.forEach((x, i) => { move[i]! += x; });
      right.set(1, 0, 0).applyQuaternion(camera.quaternion);
      up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      const step = far * 0.55 * dt;
      // die Mitte bleibt in der Nähe, sonst ist nur noch Meer zu sehen
      at.addScaledVector(right, move[0]! * step).addScaledVector(up, move[1]! * step);
      v.copy(at).sub(home);
      if (v.length() > size * 6) at.copy(home).add(v.setLength(size * 6));
      roll = clamp(roll + move[2]! * dt * 0.6, -0.8, 0.8);
      camera.up.set(0, 1, 0);
      camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(far).add(at);
      const low = stage.floor(camera.position.x, camera.position.z);
      if (camera.position.y < low) camera.position.y = low;
      camera.lookAt(at);
      camera.rotateZ(roll);
      camera.updateMatrixWorld();
    },
    film: (base) => ({ ...base, tv: 0, torn: 0, heat: 0, ...TINTS.find((t) => t.id === photo.tint)!.film, exposure: base.exposure * (TINTS.find((t) => t.id === photo.tint)!.film.exposure ?? 1) }),
    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
  };
  return photo;
}
