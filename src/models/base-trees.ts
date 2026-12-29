/** Bäume und Büsche der Basis: wenige Formen, tausendfach gestellt, jede etwas anders gross, gedreht und gefärbt. */
import { BufferAttribute, BufferGeometry, Color, type DataTexture, Group, IcosahedronGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { mix, random, smooth } from './ship-build.ts';

interface Shape { pos: number[]; nor: number[]; col: number[] }

/** Laubballen: verbeulte Kugel, unten und innen dunkel */
function clump(s: Shape, rnd: () => number, cx: number, cy: number, cz: number, r: number, flat: number, low: number, high: number, tone: number): void {
  const ball = new IcosahedronGeometry(1, 1);
  const p = ball.getAttribute('position');
  const bumps = Array.from({ length: 7 }, () => new Vector3(rnd() - 0.5, rnd() - 0.4, rnd() - 0.5).normalize());
  const at = (i: number): Vector3 => {
    const v = new Vector3().fromBufferAttribute(p, i);
    let k = 0.80;
    for (const b of bumps) k += 0.34 * Math.max(0, v.dot(b)) ** 5;
    k += 0.10 * Math.sin(v.x * 9 + cx) * Math.sin(v.y * 8 + cz) * Math.sin(v.z * 9);
    return v.multiplyScalar(k * r);
  };
  const c = new Vector3(cx, cy, cz);
  for (let i = 0; i < p.count; i += 3) {
    const t = [0, 1, 2].map((n) => at(i + n));
    if (t.every((v) => v.y < -r * 0.62)) continue;
    for (const v of t) {
      const n = v.clone().normalize();
      const y = v.y * flat;
      s.pos.push(c.x + v.x, c.y + y, c.z + v.z);
      s.nor.push(n.x, n.y * 1.25, n.z);
      const h = smooth(low, high, c.y + y);
      const shade = mix(0.36, 1.12, h) * mix(0.72, 1.08, smooth(-0.6, 0.7, n.y)) * tone * (0.88 + 0.24 * (v.length() / r - 0.7));
      s.col.push(shade, shade, shade);
    }
  }
  ball.dispose();
}
function trunk(s: Shape, h: number, r: number): void {
  for (let i = 0; i < 5; i++) {
    const [a, b] = [(i / 5) * Math.PI * 2, ((i + 1) / 5) * Math.PI * 2];
    const [p, q] = [[Math.cos(a), Math.sin(a)], [Math.cos(b), Math.sin(b)]] as const;
    for (const [u, y] of [[q, 0], [p, 0], [p, h], [q, 0], [p, h], [q, h]] as const) {
      const k = y ? 0.6 : 1;
      s.pos.push(u[0]! * r * k, y, u[1]! * r * k);
      s.nor.push(u[0]!, 0, u[1]!);
      s.col.push(0.85, 0.62, 0.48);
    }
  }
}
function broad(seed: number): Shape {
  const s: Shape = { pos: [], nor: [], col: [] };
  const rnd = random(seed);
  trunk(s, 2.6, 0.3);
  clump(s, rnd, 0, 4.6, 0, 1.9, 0.9, 1.8, 7.4, 0.9);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + rnd() * 0.6;
    const y = mix(2.7, 6.5, i / (n - 1)) + rnd() * 0.5;
    const out = 2.2 * Math.sin(Math.PI * mix(0.32, 0.94, i / (n - 1))) * (0.8 + rnd() * 0.35);
    clump(s, rnd, Math.cos(a) * out, y, Math.sin(a) * out, 1.15 + rnd() * 0.6, 0.85, 1.6, 7.4, 0.85 + rnd() * 0.3);
  }
  return s;
}
/** Kiefer: ausgefranste Lagen */
function pine(seed: number): Shape {
  const s: Shape = { pos: [], nor: [], col: [] };
  const rnd = random(seed);
  trunk(s, 2.4, 0.26);
  const layers = 6;
  for (let l = 0; l < layers; l++) {
    const t = l / (layers - 1);
    const [y0, y1] = [mix(1.5, 8.4, t), mix(4.4, 11, t)];
    const r = mix(2.7, 0.75, t);
    const n = 12;
    const rim = Array.from({ length: n }, (_, i) => {
      const a = ((i + rnd() * 0.5) / n) * Math.PI * 2 + l;
      const q = r * (i % 2 ? 1.12 : 0.66) * (0.88 + rnd() * 0.24);
      return [Math.cos(a) * q, y0 - (i % 2 ? 0.45 : 0), Math.sin(a) * q] as const;
    });
    for (let i = 0; i < n; i++) {
      const [a, b] = [rim[i]!, rim[(i + 1) % n]!];
      for (const [p, k] of [[b, 0], [a, 0], [[0, y1, 0], 1]] as const) {
        s.pos.push(p[0], p[1], p[2]);
        const m = [a[0] + b[0], a[2] + b[2]];
        const len = Math.hypot(m[0]!, m[1]!) || 1;
        s.nor.push((m[0]! / len) * 0.8, 0.75, (m[1]! / len) * 0.8);
        const tone = (k ? 0.55 : 0.98) * mix(0.62, 1.1, t);
        s.col.push(tone, tone, tone);
      }
    }
  }
  return s;
}
function shrub(seed: number): Shape {
  const s: Shape = { pos: [], nor: [], col: [] };
  const rnd = random(seed);
  for (let i = 0; i < 3; i++) clump(s, rnd, (rnd() - 0.5) * 2, 0.5 + rnd() * 0.4, (rnd() - 0.5) * 2, 0.9 + rnd() * 0.5, 0.8, -0.3, 2, 0.95);
  return s;
}
function build(s: Shape): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(s.pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(s.nor), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(s.col), 3));
  return g;
}

export interface Forest { group: Group; dispose(): void }

/** free = darf hier etwas wachsen; height = Boden */
export function createForest(tile: DataTexture, free: (x: number, z: number, room: number) => boolean, height: (x: number, z: number) => number): Forest {
  const rnd = random(2024);
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  // Laub: Rauschen macht aus glatten Ballen Blätter, am Rand fransen sie aus
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGrain = { value: tile };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLeaf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = position + instanceMatrix[3].xyz * 0.37;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uGrain;\nvarying vec3 vLeaf;')
      .replace('#include <normal_fragment_maps>', `
  vec4 l1 = texture2D(uGrain, vLeaf.xy * 0.13 + vLeaf.z * 0.05);
  vec4 l2 = texture2D(uGrain, vLeaf.zy * 0.11 + vLeaf.x * 0.07);
  float leaf = l1.r * 0.5 + l2.g * 0.5;
  float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
  if (facing < 0.62 * smoothstep(0.30, 0.72, leaf)) discard;
  normal = normalize(normal + 1.1 * vec3(l1.r - 0.5, l2.r - 0.5, l1.g - 0.5));
  diffuseColor.rgb *= 0.42 + 1.05 * leaf;`);
  };
  material.customProgramCacheKey = () => 'forest';
  const kinds = [
    { shape: broad(1), tint: [0x3f4a27, 0x4c552c, 0x384324, 0x565830], list: [] as Matrix4[], room: 3 },
    { shape: broad(7), tint: [0x3b4726, 0x474f29, 0x5a5a35], list: [] as Matrix4[], room: 3 },
    { shape: pine(3), tint: [0x2f4028, 0x38492c, 0x2a3a27], list: [] as Matrix4[], room: 2.4 },
    { shape: pine(9), tint: [0x33452b, 0x2c3d28], list: [] as Matrix4[], room: 2.4 },
    { shape: shrub(5), tint: [0x3f482a, 0x4f5230, 0x323c25], list: [] as Matrix4[], room: 1 }
  ];
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const plant = (kind: number, x: number, z: number, size: number) => {
    const { list, room } = kinds[kind]!;
    if (!free(x, z, room)) return;
    q.setFromAxisAngle(up, rnd() * 7);
    list.push(new Matrix4().compose(new Vector3(x, height(x, z) - 0.15, z), q.clone(), new Vector3(size * (0.88 + rnd() * 0.24), size * (0.85 + rnd() * 0.36), size * (0.88 + rnd() * 0.24))));
  };
  // Wald: dichte Kerne, ausfransende Ränder
  const wood = (x: number, z: number) => {
    const wave = Math.sin(x * 0.013 + 1.3) * Math.sin(z * 0.017 + x * 0.004) + 0.6 * Math.sin(x * 0.031 + 4) * Math.sin(z * 0.037 + 2);
    const edge = Math.max(smooth(330, 460, Math.abs(x)), smooth(206, 262, z));
    return edge * 1.25 + wave * 0.55 - 0.62;
  };
  for (let i = 0; i < 4200; i++) {
    const [x, z] = [(rnd() - 0.5) * 1160, -90 + rnd() * 430];
    const w = wood(x, z);
    if (w < rnd() * 0.5) continue;
    const firs = Math.sin(x * 0.009) + Math.cos(z * 0.012 + 1) > 0.1;
    plant(firs ? (rnd() < 0.5 ? 2 : 3) : rnd() < 0.5 ? 0 : 1, x, z, 0.85 + rnd() * 0.75);
    if (rnd() < 0.3) plant(4, x + (rnd() - 0.5) * 14, z + (rnd() - 0.5) * 14, 0.8 + rnd() * 0.9);
  }
  // Baumreihen und kleine Gruppen in der Anlage
  const row = (x0: number, z0: number, x1: number, z1: number, n: number, kind: number) => {
    for (let i = 0; i < n; i++) plant(kind, mix(x0, x1, i / (n - 1)) + rnd(), mix(z0, z1, i / (n - 1)) + rnd(), 0.8 + rnd() * 0.3);
  };
  row(25, 48, 25, 150, 10, 0);
  row(30, 36, 112, 36, 8, 1);
  row(118, 84, 262, 84, 13, 0);
  row(-190, -12, -160, 44, 5, 1);
  row(-40, 60, 6, 60, 5, 0);
  for (let i = 0; i < 26; i++) {
    const [x, z] = [-330 + rnd() * 640, -20 + rnd() * 168];
    for (let n = 0; n < 3 + rnd() * 5; n++) plant(rnd() < 0.3 ? 4 : i % 3 ? i % 2 : 2, x + (rnd() - 0.5) * 24, z + (rnd() - 0.5) * 18, 0.6 + rnd() * 0.6);
  }
  for (let i = 0; i < 420; i++) plant(4, -430 + rnd() * 860, -50 + rnd() * 270, 0.45 + rnd() * 0.7);

  const group = new Group();
  group.name = 'forest';
  const tone = new Color();
  const meshes = kinds.map(({ shape, tint, list }) => {
    const mesh = new InstancedMesh(build(shape), material, list.length);
    list.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      tone.setHex(tint[Math.floor(rnd() * tint.length)]!).multiplyScalar(0.8 + rnd() * 0.5);
      mesh.setColorAt(i, tone);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  });
  return {
    group,
    dispose() {
      for (const m of meshes) {
        m.geometry.dispose();
        m.dispose();
      }
      material.dispose();
    }
  };
}
