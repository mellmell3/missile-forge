/** Verbogene Bleche und Träger, die taumelnd im Bogen fliegen. Ein Zeichenaufruf für alle drei Formen. */
import {
  BoxGeometry, BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial,
  Quaternion, Vector3, type BufferGeometry
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { waveHeight } from '../core/waves.ts';

const CAPACITY = 96;

/** Verbeulen: gleiche Ecken bekommen die gleiche Verschiebung, damit nichts aufreisst */
function crumple(g: BufferGeometry, shape: number, twist: number, bend: number, rough: number): BufferGeometry {
  const p = g.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const h = (k: number): number => {
      const v = Math.sin(Math.round(x * 50) * 12.99 + Math.round(z * 50) * 78.23 + k * 37.7) * 43758.5;
      return v - Math.floor(v) - 0.5;
    };
    const dx = h(1) * rough, dy = h(2) * rough * 0.6, dz = h(3) * rough;
    x += dx; y += dy + bend * x * x; z += dz;
    const a = twist * x;
    const c = Math.cos(a), s = Math.sin(a);
    p.setXYZ(i, x, y * c - z * s, y * s + z * c);
  }
  const flat = g.toNonIndexed();
  g.dispose();
  flat.deleteAttribute('uv');
  flat.computeVertexNormals();
  flat.setAttribute('aShape', new BufferAttribute(new Float32Array(flat.getAttribute('position').count).fill(shape), 1));
  return flat;
}

function buildGeometry(): BufferGeometry {
  // Blech · Winkelträger · eingerolltes Blech
  const web = new BoxGeometry(2, 0.05, 0.34, 6, 1, 1);
  const side = new BoxGeometry(2, 0.34, 0.05, 6, 1, 1).translate(0, 0.17, 0.17);
  const parts = [
    crumple(new BoxGeometry(1.5, 0.045, 1.1, 5, 1, 4), 0, 0.5, 0.28, 0.24),
    crumple(web, 1, 0.55, 0.16, 0.05),
    crumple(side, 1, 0.55, 0.16, 0.05),
    crumple(new BoxGeometry(1.7, 0.05, 0.6, 7, 1, 2), 2, 1.5, 0.75, 0.13)
  ];
  const merged = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return merged;
}

interface Piece {
  p: Vector3; v: Vector3; axis: Vector3;
  turn: number; angle: number; size: number; shape: number; long: number; wide: number;
  age: number; life: number; heat: number;
  /** 0 = ohne Spur, 1 = Rauch, 2 = brennender Brocken (selbst unsichtbar) */
  trail: number;
  left: Vector3;
}
export interface DebrisEvents {
  trail(from: Vector3, to: Vector3, size: number, burning: boolean, part: number): void;
  hitWater(x: number, z: number, size: number, speed: number): void;
}

export class Debris {
  readonly mesh: InstancedMesh<BufferGeometry, MeshStandardMaterial>;
  private readonly pieces: Piece[] = [];
  private readonly look = new InstancedBufferAttribute(new Float32Array(CAPACITY * 2), 2).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
  private live = 0;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly s = new Vector3();
  private readonly random: () => number;
  private readonly events: DebrisEvents;
  /** harter Boden bei 0 statt Wasser */
  private readonly hard: boolean;

  constructor(random: () => number, events: DebrisEvents, hard = false) {
    this.hard = hard;
    this.random = random;
    this.events = events;
    const material = new MeshStandardMaterial({ color: 0x17191b, metalness: 0.55, roughness: 0.62, flatShading: true });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aShape;\nattribute vec2 aLook;\nvarying float vHeat;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= step(abs(aShape - aLook.x), 0.5);\nvHeat = aLook.y * max(0.0, 0.25 + 0.75 * sin(position.x * 5.0 + position.z * 6.0 + aLook.x * 2.0));');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vHeat;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.7, 0.42, 0.07) * vHeat * vHeat;');
    };
    material.customProgramCacheKey = () => 'fx-debris';
    const geometry = buildGeometry();
    geometry.setAttribute('aLook', this.look);
    this.mesh = new InstancedMesh(geometry, material, CAPACITY);
    this.mesh.name = 'fx-debris';
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.count = 0;
    for (let i = 0; i < CAPACITY; i++) {
      this.pieces.push({
        p: new Vector3(), v: new Vector3(), axis: new Vector3(), left: new Vector3(), turn: 0, angle: 0, size: 1, shape: 0,
        long: 1, wide: 1, age: 0, life: 0, heat: 0, trail: 0
      });
    }
  }

  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, trail: number, life: number): void {
    const r = this.random;
    // Ist alles belegt, weicht das älteste Stück
    let slot = this.live;
    if (slot < CAPACITY) this.live++;
    else {
      slot = 0;
      for (let i = 1; i < CAPACITY; i++) if (this.pieces[i]!.age > this.pieces[slot]!.age) slot = i;
    }
    const d = this.pieces[slot]!;
    d.p.set(x, y, z);
    d.left.copy(d.p);
    d.v.set(vx, vy, vz);
    d.axis.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
    d.turn = (3 + r() * 9) / Math.sqrt(1 + size);
    d.angle = r() * 6.28;
    d.size = size;
    d.shape = Math.floor(r() * 3);
    d.long = 0.7 + r() * 0.8;
    d.wide = 0.5 + r() * 0.8;
    d.age = 0;
    d.life = life;
    d.heat = 0.5 + r() * 0.6;
    d.trail = trail;
  }

  clear(): void {
    this.live = 0;
    this.mesh.count = 0;
  }

  update(time: number, dt: number): void {
    const matrices = this.mesh.instanceMatrix.array as Float32Array;
    const look = this.look.array as Float32Array;
    let shown = 0;
    for (let i = 0; i < this.live; i++) {
      const d = this.pieces[i]!;
      if (dt > 0) {
        d.age += dt;
        const drag = Math.exp(-(d.trail === 2 ? 0.55 : 0.28) * dt);
        d.v.multiplyScalar(drag);
        d.v.y -= 9.81 * dt;
        d.p.addScaledVector(d.v, dt);
        d.angle += d.turn * dt;
        if (d.trail > 0) {
          const step = d.size * (d.trail === 2 ? 0.8 : 1.1);
          if (d.p.distanceToSquared(d.left) > step * step) {
            this.events.trail(d.left, d.p, d.size, d.trail === 2, d.age / d.life);
            d.left.copy(d.p);
          }
        }
        if (this.hard && d.p.y < 0.04 && d.v.y < 0) {
          d.p.y = 0.04;
          d.v.set(d.v.x * 0.55, d.v.y < -1 ? d.v.y * -0.3 : 0, d.v.z * 0.55);
          d.turn *= 0.45;
        }
        const wet = !this.hard && d.p.y < 1.6 && d.p.y < waveHeight(d.p.x, d.p.z, time);
        if (wet || d.age > d.life) {
          if (wet) this.events.hitWater(d.p.x, d.p.z, d.size, d.v.length());
          // letztes Stück an diese Stelle, Objekte bleiben erhalten
          this.live--;
          this.pieces[i] = this.pieces[this.live]!;
          this.pieces[this.live] = d;
          i--;
          continue;
        }
      }
      if (d.trail === 2) continue;
      this.q.setFromAxisAngle(d.axis, d.angle);
      this.s.set(d.size * d.long, d.size, d.size * d.wide);
      this.m.compose(d.p, this.q, this.s).toArray(matrices, shown * 16);
      look[shown * 2] = d.shape;
      look[shown * 2 + 1] = d.heat * Math.exp(-d.age * 1.6);
      shown++;
    }
    this.mesh.count = shown;
    if (shown > 0) this.mesh.instanceMatrix.needsUpdate = this.look.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
