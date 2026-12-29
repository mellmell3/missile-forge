/** Küste der Landziele: Strand, Heide, Fels, Bäume und Brandung. Die Form kommt aus core/shore.ts, damit Bild und Flug übereinstimmen. */
import {
  BufferAttribute, BufferGeometry, Color, ConeGeometry, DodecahedronGeometry, DoubleSide, FrontSide, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3
} from 'three';
import type { LandId } from '../core/ships.ts';
import { EXTENT, groundAt, hills, shoreAt, SHORES, type Spot } from '../core/shore.ts';
import { mix, random, smooth, type V3 } from './ship-build.ts';

export interface Coast {
  group: Group;
  update(time: number): void;
  dispose(): void;
}
/** Abstand zum Weg: von jedem Platz zum Tor hinter der Kuppe und weiter zum nächsten */
const wayOf = (id: LandId): readonly Spot[] => {
  const { spots } = SHORES[id];
  return id === 'base' ? [{ x: -240, z: -60 }, { x: -120, z: -32 }, { x: 0, z: -30 }, { x: 130, z: -34 }, { x: 260, z: -90 }, { x: 330, z: -260 }] : spots.flatMap((p, i) => {
    const next = spots[i + 1];
    return next ? [p, { x: mix(p.x, next.x, 0.35), z: p.z - 62 }, { x: mix(p.x, next.x, 0.72), z: next.z - 48 }] : [p, { x: p.x + 90, z: p.z - 130 }, { x: p.x + 130, z: p.z - 420 }];
  });
};
function toWay(way: readonly Spot[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < way.length - 1; i++) {
    const [a, b] = [way[i]!, way[i + 1]!];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
  }
  return best;
}
export const blend = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const SAND: V3 = [0.33, 0.295, 0.225];
export const HEATH: V3 = [0.105, 0.112, 0.062];
export const STRAW: V3 = [0.185, 0.165, 0.095];
export const ROCK: V3 = [0.165, 0.16, 0.15];
const SNOW: V3 = [0.41, 0.44, 0.47];
export const EARTH: V3 = [0.17, 0.135, 0.095];
const YARD: V3 = [0.235, 0.225, 0.2];

/** Boden mit Büscheln, Flecken und Brandung am Strand; Farben kommen aus den Ecken */
export function createSoil(): { material: MeshStandardMaterial; uniforms: { uTime: { value: number } } } {
  const uniforms = { uTime: { value: 0 } };
  const soil = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  soil.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSoil;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoil = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform float uTime; varying vec3 vSoil;
        float grid(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }
        float soft(vec2 p) {
          vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
          return mix(mix(grid(i), grid(i + vec2(1.0, 0.0)), f.x), mix(grid(i + vec2(0.0, 1.0)), grid(i + 1.0), f.x), f.y);
        }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float far = length(vViewPosition);
        // Büschel und Steine nah, grosse Flecken fern
        float tuft = soft(vSoil.xz * 1.9) * 0.55 + soft(vSoil.xz * 5.3 + 7.0) * 0.45;
        diffuseColor.rgb *= mix(1.0, 0.6 + 0.8 * tuft, 0.85 * exp(-far / 340.0));
        diffuseColor.rgb *= 0.86 + 0.28 * soft(vSoil.xz * 0.31 + 3.0);
        diffuseColor.rgb *= mix(1.0, 0.72 + 0.56 * soft(vSoil.xz * 13.0 + vSoil.y * 9.0), exp(-far / 120.0));
        // Brandung: zwei Säume laufen den Strand hinauf und zurück
        float run = soft(vSoil.xz * 0.045) * 6.28;
        float reach = 0.55 + 0.42 * sin(uTime * 0.62 + run);
        float lace = soft(vSoil.xz * 1.3 + uTime * 0.25) * 0.6 + soft(vSoil.xz * 3.7 - uTime * 0.4) * 0.4;
        float foam = smoothstep(reach + 0.25, reach - 0.12, vSoil.y) * smoothstep(-1.6, 0.1, vSoil.y) * smoothstep(0.36, 0.62, lace + 0.12);
        float wet = smoothstep(1.7, 0.7, vSoil.y);
        diffuseColor.rgb *= 1.0 - 0.45 * wet;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.65, 0.66), foam * 0.85);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(1.0, 0.42, wet * (1.0 - foam));');
  };
  soil.customProgramCacheKey = () => 'missile-forge-shore';
  return { material: soil, uniforms };
}

/** used = Platz des echten Ziels: dort ist der Boden zerfahren */
export function createCoast(id: LandId, used = 0): Coast {
  const shore = SHORES[id];
  const way = wayOf(id);
  const [nx, nz] = [200, 168];
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
  const color = new Float32Array(pos.length);
  const index: number[] = [];
  const n = (scale: number, x: number, z: number, shift = 0): number => hills(shore.seed + 1, x / scale + shift, z / scale + shift);
  const middle = 40;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    // in der Mitte feiner
    const [s, t] = [(i / nx) * 2 - 1, (j / nz) * 2 - 1];
    const x = EXTENT.x * s * (0.42 + 0.58 * Math.abs(s));
    const z = t < 0 ? middle + (middle - EXTENT.back) * t * (0.24 + 0.76 * -t) : middle + (EXTENT.front - middle) * t * (0.75 + 0.25 * t);
    const { y, inland } = shoreAt(id, x, z);
    const k = (j * (nx + 1) + i) * 3;
    pos.set([x, y, z], k);
    const steep = Math.hypot(groundAt(id, x + 3, z) - y, groundAt(id, x, z + 3) - y) / 3;
    let c = blend(HEATH, STRAW, smooth(0.35, 0.75, n(34, x, z) * 0.6 + n(7, x, z, 3) * 0.4));
    c = blend(c, ROCK, Math.max(smooth(0.42, 0.75, steep), smooth(60, 120, y) * n(26, x, z, 7)));
    c = blend(SAND, c, smooth(16, 34, inland + (n(11, x, z, 5) - 0.5) * 16));
    // der Bunker liegt im Eismeer: Schnee, wo es flach ist, in Mulden und weiter oben mehr
    if (id === 'bunker') c = blend(c, SNOW, smooth(0.34, 0.6, n(48, x, z, 11) * 0.62 + n(9, x, z, 12) * 0.38 + smooth(10, 90, y) * 0.3) * smooth(0.85, 0.4, steep) * smooth(10, 34, inland) * 0.9);
    // Bauplätze, Wege und beim echten Ziel Fahrspuren
    const nearest = Math.min(...shore.spots.map((p) => Math.hypot(x - p.x, z - p.z)));
    const yard = id === 'base' ? smooth(200, 175, Math.abs(x)) * smooth(-62, -46, z) : smooth(shore.room - 2, shore.room - 14, nearest + (n(6, x, z) - 0.5) * 8);
    c = blend(c, YARD, yard * 0.85);
    c = blend(c, EARTH, smooth(5.5, 2.2, toWay(way, x, z) + (n(5, x, z, 2) - 0.5) * 2.2) * smooth(6, 24, inland) * 0.9);
    const own = shore.spots[used]!;
    const worn = id === 'base' ? 0 : smooth(6, 0, Math.abs(Math.hypot(x - own.x, z - own.z) - shore.room * 0.86)) * 0.75;
    c = blend(c, EARTH, worn);
    const tint = (0.78 + 0.44 * n(3.4, x, z)) * (0.9 + 0.2 * n(90, x, z, 4)) * (1 - 0.5 * smooth(9, 2, inland));
    color.set([c[0] * tint, c[1] * tint, c[2] * tint], k);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i;
    // Meeresgrund weit draussen sieht niemand
    if (Math.max(pos[a * 3 + 1]!, pos[(a + nx + 2) * 3 + 1]!, pos[(a + 1) * 3 + 1]!, pos[(a + nx + 1) * 3 + 1]!) < -9) continue;
    index.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('color', new BufferAttribute(color, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const { material: soil, uniforms } = createSoil();
  const land = new Mesh(g, soil);
  land.receiveShadow = true;
  const group = new Group();
  group.name = 'coast';
  group.add(land);

  // Bewuchs und Steine
  const rnd = random(shore.seed * 13);
  const owned: { dispose(): void }[] = [g, soil];
  const [m4, at, turn, size, up, tone] = [new Matrix4(), new Vector3(), new Quaternion(), new Vector3(), new Vector3(0, 1, 0), new Color()];
  const strew = (shape: BufferGeometry, count: number, hex: number, big: number, fits: (x: number, y: number, z: number, inland: number) => boolean, place: (s: number) => void, back = EXTENT.back, thin = false) => {
    const material = new MeshStandardMaterial({ color: hex, roughness: 1, flatShading: true, side: thin ? DoubleSide : FrontSide });
    const mesh = new InstancedMesh(shape, material, count);
    let k = 0;
    for (let i = 0; i < count * 14 && k < count; i++) {
      const x = (rnd() * 2 - 1) * (EXTENT.x - 90);
      const z = back + rnd() ** 0.8 * (EXTENT.front - back);
      const { y, inland } = shoreAt(id, x, z);
      if (y < 0.5 || toWay(way, x, z) < 8 || !fits(x, y, z, inland)) continue;
      if (id === 'base' ? Math.abs(x) < 200 && z > -58 : shore.spots.some((p) => Math.hypot(x - p.x, z - p.z) < shore.room + 5)) continue;
      const s = big * (0.6 + 0.8 * rnd());
      place(s);
      at.set(x, y - 0.15 * s, z);
      turn.setFromAxisAngle(up, rnd() * 6.28);
      mesh.setMatrixAt(k, m4.compose(at, turn, size));
      mesh.setColorAt(k++, tone.setHSL(0, 0, 0.62 + 0.38 * rnd()));
    }
    mesh.count = k;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    owned.push(shape, material, mesh);
  };
  // Fichten in Gruppen, Gebüsch, Felsblöcke am Strand und an den Hängen
  // die Basis liegt in den Tropen
  const tropic = id === 'base';
  strew(tropic ? palms() : spruce(), 900, id === 'bunker' ? 0x3d4a3c : 0x46533a, tropic ? 10 : 8.5, (x, y, z, inland) => inland > 95 && y < 105 && n(85, x, z, 6) > 0.5, (s) => (tropic ? size.set(s, s, s) : size.set(s * 0.42, s, s * 0.42)), EXTENT.back, tropic);
  strew(new IcosahedronGeometry(1, 0).scale(1, 0.62, 1), 900, 0x5c6140, 1.5, (x, _y, z, inland) => inland > 32 && inland < 420 && n(30, x, z, 2) > 0.42, (s) => size.set(s * (0.8 + rnd() * 0.7), s, s), -380);
  strew(new DodecahedronGeometry(1, 0), 420, 0x6b675e, 1.7, (_x, _y, _z, inland) => inland < 30 || rnd() < 0.12, (s) => size.set(s * (0.7 + rnd() * 0.9), s * (0.45 + rnd() * 0.5), s * (0.7 + rnd() * 0.7)), -420);
  return {
    group,
    update(time) { uniforms.uTime.value = time; },
    dispose() {
      group.removeFromParent();
      for (const x of owned) x.dispose();
    }
  };
}

/** Fichte: drei Kegel übereinander, Höhe 1 */
export function spruce(): BufferGeometry {
  const list = [[0.5, 0.46, 0.3], [0.38, 0.42, 0.56], [0.24, 0.34, 0.83]].map(([r, h, y]) => new ConeGeometry(r, h, 7, 1, true).translate(0, y!, 0).toNonIndexed());
  const pos = new Float32Array(list.reduce((sum, c) => sum + c.getAttribute('position').array.length, 0));
  let k = 0;
  for (const c of list) {
    pos.set(c.getAttribute('position').array, k);
    k += c.getAttribute('position').array.length;
    c.dispose();
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Palme, Höhe 1: dünner Stamm und sieben hängende Wedel */
export function palms(): BufferGeometry {
  const pos: number[] = [];
  const tri = (a: V3, b: V3, c: V3) => pos.push(...a, ...b, ...c);
  tri([-0.018, 0, 0], [0.018, 0, 0], [0.05, 0.84, 0]);
  tri([0, 0, -0.018], [0, 0, 0.018], [0.05, 0.84, 0]);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const mid: V3 = [0.05 + c * 0.2, 0.93, s * 0.2];
    const tip: V3 = [0.05 + c * 0.4, 0.74, s * 0.4];
    tri([0.05, 0.84, 0], [mid[0] - s * 0.06, mid[1], mid[2] + c * 0.06], [mid[0] + s * 0.06, mid[1], mid[2] - c * 0.06]);
    tri(tip, [mid[0] - s * 0.06, mid[1], mid[2] + c * 0.06], [mid[0] + s * 0.06, mid[1], mid[2] - c * 0.06]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}
