/**
 * Wald auf den Küsten am Horizont. Aus der Ferne zählt die Fläche: ein geschlossenes, unruhiges Kronendach über dem Boden, dazwischen dicht stehende Bäume.
 * Einzelne Bäume auf kahlem Gras sähen aus wie Stecknadeln. Dieselbe Rechnung sagt auch dem Boden, wo er dunkel ist.
 */
import { BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { rise, ROCKS, type RegionId } from '../core/regions.ts';
import { hills } from '../core/shore.ts';
import { grainTile } from '../models/flora.ts';
import { palms } from '../models/shore.ts';
import { random, smooth } from '../models/ship-build.ts';

interface Kind {
  /** Kronendach über dem Boden, in m */
  roof: number;
  /** Bäume darin: kleinste und grösste Höhe, Anzahl */
  tree: readonly [number, number];
  trees: number;
  /** Maschenweite des Dachs */
  step: readonly [number, number];
  /** Wald beginnt so hoch über dem Meer */
  above: number;
  /** Grösse der Waldstücke, und ab wann einer steht: kleiner = mehr Wald */
  patch: number;
  from: number;
  leaf: number;
}
const KINDS: Partial<Record<RegionId, Kind>> = {
  home: { roof: 9, tree: [9, 14], trees: 800, step: [42, 50], above: 7, patch: 430, from: 0.42, leaf: 0x434e39 },
  reef: { roof: 5, tree: [7, 11], trees: 300, step: [20, 20], above: 2.6, patch: 170, from: 0.36, leaf: 0x3d4a31 }
};
/** Lichtung um den Leuchtturm */
export const TOWER = 620;

/** wie dicht der Wald an diesem Ort steht, 0…1; y = Boden dort */
export function woodAt(id: RegionId, x: number, z: number, y: number): number {
  const k = KINDS[id];
  if (!k || y < k.above) return 0;
  const n = hills(9, x / k.patch + 50, z / (k.patch * 0.7) + 50) * 0.72 + hills(12, x / (k.patch * 0.28) + 20, z / (k.patch * 0.24) + 20) * 0.28;
  const clear = id === 'home' ? smooth(90, 210, Math.abs(x - TOWER) + (hills(15, x / 70, z / 90) - 0.5) * 190) : 1;
  return smooth(k.from, k.from + 0.1, n) * smooth(k.above, k.above * 1.8, y) * clear;
}

/** Laub glänzt nicht: Ohne das würde der Wald gegen die tiefe Sonne grau statt dunkel. Und von unten bekommt es dasselbe Licht wie von oben, sonst sind Palmwedel schwarz */
const DULL = '#include <lights_physical_fragment>\n  material.specularColor = vec3(0.0);\n  material.specularColorBlended = vec3(0.0);\n  material.specularF90 = 0.0;';
function treeMaterial(): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 1, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>', DULL).replace('#include <normal_fragment_maps>', 'normal = normalize(vNormal);');
  };
  material.customProgramCacheKey = () => 'missile-forge-far-tree';
  return material;
}

/** Laub aus einem Rauschbild: Kronen hell, Lücken dunkel, am Waldrand ausgefranst. Weit weg wird es ruhig, sonst flimmert es im Gegenlicht */
function canopyMaterial(): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const tile = grainTile();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGrain = { value: tile };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float thick;\nvarying vec3 vRoof;\nvarying float vThick;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoof = position;\nvThick = thick;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uGrain;\nvarying vec3 vRoof;\nvarying float vThick;')
      .replace('#include <lights_physical_fragment>', DULL)
      .replace('#include <normal_fragment_maps>', `
  vec4 c1 = texture2D(uGrain, vRoof.xz / 52.0);
  vec4 c2 = texture2D(uGrain, vec2(vRoof.z, -vRoof.x) / 210.0 + 0.4);
  vec4 c3 = texture2D(uGrain, vRoof.zx / 23.0);
  float near = smoothstep(2600.0, 500.0, length(vViewPosition));
  float crown = c1.r * 0.6 + c3.r * 0.4;
  if (vThick < 0.06 + 0.5 * (c1.g * 0.5 + c2.g * 0.5)) discard;
  diffuseColor.rgb *= 0.46 + 0.36 * c2.g + 0.8 * near * (smoothstep(0.32, 0.72, crown) - 0.45);
  normal = normalize(normal + 0.8 * near * vec3(c1.r - 0.5, 0.0, c3.g - 0.5));`);
  };
  material.customProgramCacheKey = () => 'missile-forge-canopy';
  return material;
}

/** Kronen fangen das Licht von oben: Sonst sähe man die Buckel des Netzes, und die Bäume am Rand stünden im Gegenlicht schwarz davor */
function skyward(g: BufferGeometry): void {
  const nor = g.getAttribute('normal');
  const v = new Vector3();
  for (let i = 0; i < nor.count; i++) {
    v.fromBufferAttribute(nor, i).multiplyScalar(0.4);
    v.y += 0.65;
    v.normalize();
    nor.setXYZ(i, v.x, v.y, v.z);
  }
}

/** null = hier wächst nichts */
export function createWoods(id: RegionId): Group | null {
  const kind = KINDS[id];
  if (!kind) return null;
  const { roof, step: [sx, sz] } = kind;
  const group = new Group();
  const rnd = random(77);
  const leaf = new Color(kind.leaf);
  const pos: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const thin: number[] = [];
  /** Plätze für Bäume: am Waldrand, dort sieht man sie einzeln */
  const spots: (readonly [number, number])[] = [];
  for (const k of ROCKS[id]) {
    const [x0, x1, z0, z1] = k.kind === 'coast' ? [-5400, 5400, k.z - 1700, k.z + 620] : [k.x - k.r, k.x + k.r, k.z - k.r, k.z + k.r];
    const [nx, nz] = [Math.ceil((x1 - x0) / sx), Math.ceil((z1 - z0) / sz)];
    const base = pos.length / 3;
    const thick: number[] = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      // versetzt, sonst sieht man das Gitter
      const [x, z] = [x0 + (i + (rnd() - 0.5) * 0.7) * sx, z0 + (j + (rnd() - 0.5) * 0.7) * sz];
      const y = rise(id, x, z);
      const w = woodAt(id, x, z, y);
      thick.push(w);
      // der Rand liegt knapp über dem Boden, sonst blitzt auf den Kämmen der Himmel darunter durch; wo der Wald aufhört, entscheidet das Laub, nicht das Netz
      pos.push(x, y + 0.2 + roof * smooth(0.2, 0.75, w) * (0.8 + 0.3 * rnd()), z);
      thin.push(w);
      const tone = 0.82 + rnd() * 0.3;
      color.push(leaf.r * tone, leaf.g * tone, leaf.b * tone);
      if (w > 0.35 && w < 0.95) spots.push([x, z]);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const [b, c, d] = [a + 1, a + nx + 1, a + nx + 2];
      if (Math.max(thick[a]!, thick[b]!, thick[c]!, thick[d]!) < 0.03) continue;
      index.push(base + a, base + c, base + b, base + b, base + c, base + d);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
  g.setAttribute('thick', new BufferAttribute(new Float32Array(thin), 1));
  g.setIndex(index);
  g.computeVertexNormals();
  skyward(g);
  group.add(new Mesh(g, canopyMaterial()));

  const shape = id === 'reef' ? palms() : new ConeGeometry(0.36, 1, 6, 1, true).translate(0, 0.5, 0);
  skyward(shape);
  const trees = new InstancedMesh(shape, treeMaterial(), kind.trees);
  const [m4, at, turn, size, up, tint] = [new Matrix4(), new Vector3(), new Quaternion(), new Vector3(), new Vector3(0, 1, 0), new Color()];
  let n = 0;
  for (let i = 0; i < kind.trees * 4 && n < kind.trees && spots.length; i++) {
    const [sx0, sz0] = spots[Math.floor(rnd() * spots.length)]!;
    const [x, z] = [sx0 + (rnd() - 0.5) * sx, sz0 + (rnd() - 0.5) * sz];
    const y = rise(id, x, z);
    if (woodAt(id, x, z, y) < 0.38) continue;
    const s = kind.tree[0] + rnd() * (kind.tree[1] - kind.tree[0]);
    turn.setFromAxisAngle(up, rnd() * 6.28);
    trees.setMatrixAt(n, m4.compose(at.set(x, y - 0.4, z), turn, size.set(s, s, s)));
    trees.setColorAt(n++, tint.copy(leaf).multiplyScalar(0.55 + rnd() * 0.25));
  }
  trees.count = n;
  group.add(trees);
  return group;
}
