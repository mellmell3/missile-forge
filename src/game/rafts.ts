/** Rettungsinseln: gehen auf, wenn ein grösseres Schiff sinkt, und treiben mit den Wellen. */
import { Color, InstancedMesh, LatheGeometry, Matrix4, MeshStandardMaterial, Quaternion, Vector2, Vector3, type Scene } from 'three';
import type { ShipPose } from '../core/ships.ts';
import { waveHeight } from '../core/waves.ts';

const MOST = 12;
/** kleinere Schiffe haben nur ein Schlauchboot */
const SMALLEST = 45;
interface Raft { x: number; z: number; vx: number; vz: number; turn: number; born: number; size: number }
export interface Rafts {
  open(ship: ShipPose, length: number, beam: number, away: number): void;
  update(time: number, dt: number): void;
  clear(): void;
}
/** Doppelter Schlauch mit Zeltdach, Durchmesser 1 */
function shape(): LatheGeometry {
  const at = (r: number, y: number): Vector2 => new Vector2(r, y);
  return new LatheGeometry([
    at(0.001, -0.02), at(0.4, -0.03), at(0.47, 0), at(0.5, 0.05), at(0.47, 0.1), at(0.45, 0.11), at(0.49, 0.15), at(0.46, 0.21), at(0.42, 0.22),
    at(0.36, 0.33), at(0.24, 0.43), at(0.1, 0.48), at(0.001, 0.49)
  ], 20);
}
export function createRafts(scene: Scene): Rafts {
  const mesh = new InstancedMesh(shape(), new MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }), MOST);
  const tint = new Color();
  for (let i = 0; i < MOST; i++) mesh.setColorAt(i, tint.setHex(i % 3 === 1 ? 0x60331f : 0x733d25));
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.visible = false;
  scene.add(mesh);
  let list: Raft[] = [];
  let age = 0;
  const m = new Matrix4();
  const at = new Vector3();
  const up = new Vector3();
  const q = new Quaternion();
  const spin = new Quaternion();
  const scale = new Vector3();
  const UP = new Vector3(0, 1, 0);
  return {
    open(ship, length, beam, away) {
      if (length < SMALLEST) return;
      age = 0;
      const [c, s] = [Math.cos(ship.heading), Math.sin(ship.heading)];
      // auf der Seite, die man sieht
      const side = Math.sin(away) * s + Math.cos(away) * c >= 0 ? 1 : -1;
      const count = Math.min(MOST, Math.round(3 + length / 26));
      list = Array.from({ length: count }, (_, i) => {
        const dir = i % 4 === 3 ? -side : side;
        const x = (((i + 0.5) / count) * 2 - 1) * length * 0.42 + (Math.random() - 0.5) * 12;
        const z = dir * (beam * 0.6 + 4 + Math.random() * 6);
        const out = 3.2 + Math.random() * 3;
        return {
          x: ship.x + c * x + s * z, z: ship.z - s * x + c * z,
          vx: s * dir * out + (Math.random() - 0.5), vz: c * dir * out + (Math.random() - 0.5),
          turn: Math.random() * 6, born: 0.9 + i * 0.32 + Math.random() * 0.4, size: 3.8 + Math.random() * 0.8
        };
      });
      mesh.visible = true;
    },
    update(time, dt) {
      if (!list.length) return;
      age += dt;
      const slow = Math.exp(-dt * 0.11);
      list.forEach((r, i) => {
        r.x += r.vx * dt;
        r.z += r.vz * dt;
        r.vx *= slow;
        r.vz *= slow;
        const y = waveHeight(r.x, r.z, time);
        const [dx, dz] = [waveHeight(r.x + 2, r.z, time) - y, waveHeight(r.x, r.z + 2, time) - y];
        q.setFromUnitVectors(UP, up.set(-dx, 2, -dz).normalize()).multiply(spin.setFromAxisAngle(UP, r.turn + age * 0.12));
        const k = Math.min(1, Math.max(0, (age - r.born) / 0.7));
        mesh.setMatrixAt(i, m.compose(at.set(r.x, y, r.z), q, scale.setScalar(Math.max(1e-4, r.size * k * (2 - k)))));
      });
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
    },
    clear() {
      list = [];
      mesh.visible = false;
    }
  };
}
