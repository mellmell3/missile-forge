/** Raketen: was sich bewegt oder mehrfach gezeichnet wird */
import { BufferGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector4 } from 'three';
import { COLORS, partById, type PartId, type Trim, trimKey } from '../core/parts.ts';
import type { Ink } from './decals.ts';
import { flameGeometry } from './missile-engine.ts';
import type { FinPlan } from './missile-fins.ts';
import { Builder, dropGeometry, takeGeometry } from './missile-kit.ts';
import { acquireSkin } from './missile-skin.ts';

const MAX_DEFLECT = 0.42;
export const MAX_SWIVEL = 0.2;
/** Alle Ruder eines Kranzes als ein Zeichenaufruf */
export class Blades {
  readonly mesh: InstancedMesh;
  private m = new Matrix4();
  private turnY = new Matrix4();

  private angles: readonly number[];

  constructor(geometry: BufferGeometry, material: MeshStandardMaterial, angles: readonly number[]) {
    this.angles = angles;
    this.mesh = new InstancedMesh(geometry, material, angles.length);
    this.mesh.name = 'blades';
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.steer(0, 0);
    this.mesh.computeBoundingSphere();
    this.mesh.computeBoundingBox();
  }

  /** Hinterkante schlägt zur gewünschten Seite aus: rechts → +X, hoch → +Y */
  steer(x: number, y: number): void {
    for (const [i, a] of this.angles.entries()) {
      const d = Math.max(-1, Math.min(1, (x * Math.sin(a) - y * Math.cos(a)) * 1.2)) * MAX_DEFLECT;
      this.m.makeRotationZ(a - Math.PI / 2).multiply(this.turnY.makeRotationY(d));
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
/** Klappflügel: vier Blätter, die um ein Gelenk nach hinten schwenken */
export class Folding {
  readonly mesh: InstancedMesh;
  private hinge: readonly [number, number];
  private m = new Matrix4();
  private t = new Matrix4();

  private angles: readonly number[];
  private swing: FinPlan['swing'];
  /** Streben der Landebeine, je Bein eine, auf Länge gezogen */
  readonly struts: InstancedMesh | null = null;

  constructor(geometry: BufferGeometry, material: MeshStandardMaterial, hinge: readonly [number, number], angles: readonly number[], swing?: FinPlan['swing'], strut?: BufferGeometry) {
    this.hinge = hinge;
    this.swing = swing;
    if (strut) {
      this.struts = new InstancedMesh(strut, material, angles.length);
      this.struts.castShadow = true;
      this.struts.frustumCulled = false;
    }
    this.angles = angles;
    this.mesh = new InstancedMesh(geometry, material, angles.length);
    this.mesh.name = 'folding';
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.open(1);
    this.mesh.computeBoundingSphere();
    this.mesh.computeBoundingBox();
  }
  /** 0 = nach hinten gelegt … 1 = ausgeklappt */
  open(amount: number): void {
    const [y, z] = this.hinge;
    const { swing, struts } = this;
    const turn = swing ? swing.shut + (swing.open - swing.shut) * amount : ((1 - amount) * Math.PI) / 2;
    this.angles.forEach((a, i) => {
      this.m.makeRotationZ(a - Math.PI / 2).multiply(this.t.makeTranslation(0, y, z))
        .multiply(this.t.makeRotationX(turn)).multiply(this.t.makeTranslation(0, -y, -z));
      this.mesh.setMatrixAt(i, this.m);
      if (!swing || !struts) return;
      // von der Bordwand bis zum Bein: Das Rohr zieht sich dabei aus
      const [dy, dz] = [y + Math.cos(turn) * swing.out - swing.strut[0], z + Math.sin(turn) * swing.out - swing.strut[1]];
      this.m.makeRotationZ(a - Math.PI / 2).multiply(this.t.makeTranslation(0, ...swing.strut)).multiply(this.t.makeRotationX(Math.atan2(dz, dy)))
        .multiply(this.t.makeScale(1, Math.hypot(dy, dz), 1));
      struts.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    if (struts) struts.instanceMatrix.needsUpdate = true;
  }
}
const step = new Matrix4();
/** Lage der i-ten Kopie bei Winkel a, t Sekunden nach dem Abwurf: Nase zuerst nach aussen, dann taumeln. y = Abstand ihrer Achse */
export function flung(m: Matrix4, a: number, i: number, y: number, t: number): Matrix4 {
  const out = 2.6 * t + 3.2 * t * t;
  return m.makeRotationZ(a - Math.PI / 2).multiply(step.makeTranslation(0, y + out, t * t * 2.5))
    .multiply(step.makeRotationX(t * (1.5 + i * 0.13) + t * t * 0.7)).multiply(step.makeRotationZ(t * (0.8 + i * 0.3))).multiply(step.makeTranslation(0, -y, 0));
}
/** Zusatzraketen und Abwurftanks: hängen am Rumpf und fliegen beim Abwerfen einzeln weg */
export class Pods {
  readonly mesh: InstancedMesh;
  private angles: readonly number[];
  private y: number;
  private m = new Matrix4();

  constructor(geometry: BufferGeometry, material: MeshStandardMaterial, y: number, angles: readonly number[]) {
    this.angles = angles;
    this.y = y;
    this.mesh = new InstancedMesh(geometry, material, angles.length);
    this.mesh.name = 'pods';
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.fling(0);
    this.mesh.computeBoundingSphere();
    this.mesh.computeBoundingBox();
  }
  /** t = Sekunden seit dem Abwurf: Nase zuerst nach aussen, dann taumeln */
  fling(t: number): void {
    this.angles.forEach((a, i) => this.mesh.setMatrixAt(i, flung(this.m, a, i, this.y, t)));
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.frustumCulled = t === 0;
  }
}
/** Hält Material und Geometrien einer Rakete fest und gibt sie einmal frei */
export class Kit {
  readonly skin = acquireSkin();
  private keys: string[] = [];

  mesh(key: string, make: (b: Builder) => void, trim?: Trim): Mesh {
    const mesh = new Mesh(this.geometry(key, make, trim), this.skin.material);
    mesh.name = key;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  geometry(key: string, make: (b: Builder) => void, trim: Trim = {}): BufferGeometry {
    const full = `${key}|${trimKey(trim)}`;
    this.keys.push(full);
    return takeGeometry(full, make, trim);
  }
  dispose(): void {
    for (const key of this.keys) dropGeometry(key);
    this.keys.length = 0;
    this.skin.release();
  }
}
/** Flamme hinter einem Antrieb */
export function addFlame(id: PartId, kit: Kit, group: Group, z: number, y = 0): { set(amount: number, time: number): void; dispose(): void } {
  const flame = new Mesh(flameGeometry(id), kit.skin.flame);
  flame.name = 'flame';
  flame.position.set(0, y, z);
  flame.renderOrder = 5;
  flame.visible = false;
  group.add(flame);
  // Schub und Zeit gehören zur Rakete, das Material teilen sich alle
  const flow = new Vector4();
  flame.onBeforeRender = () => {
    (flame.material.uniforms.uFlow!.value as Vector4).copy(flow);
    flame.material.uniformsNeedUpdate = true;
  };
  return {
    set(amount, time) {
      const a = Math.max(0, Math.min(1, amount));
      flame.visible = a > 0.01;
      // Zeit klein halten, sonst ruckelt das Flackern bei wenig Genauigkeit
      flow.set(a, time % 1000, 0, 0);
    },
    dispose: () => flame.geometry.dispose()
  };
}
/** auf hellem Lack oder blankem Metall ist die Aufschrift dunkel */
export const inkOn = (id: PartId, { color, metal }: Trim): Ink => {
  if (!color) return metal === 'steel' || metal === 'titan' ? 'dark' : partById(id)!.space ? 'red' : 'light';
  const [r, g, b] = new Color(COLORS[color]!.hex).toArray() as [number, number, number];
  return r * 0.21 + g * 0.72 + b * 0.07 > 0.3 ? 'dark' : 'light';
};
