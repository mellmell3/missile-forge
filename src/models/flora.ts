/** Bäume, Palmen, Büsche und Felsen: wenige Formen, vielfach gestellt. Masse in Metern, Farbe über die Instanz. */
import { BufferAttribute, BufferGeometry, type DataTexture, DoubleSide, IcosahedronGeometry, MeshStandardMaterial, Vector3 } from 'three';
import { grain } from './base-ground.ts';
import { mix, random, smooth, type V3 } from './ship-build.ts';

let shared: DataTexture | null = null;
/** gemeinsames Rauschbild; bleibt für das ganze Spiel geladen */
export const grainTile = (): DataTexture => (shared ??= grain());

interface Shape { pos: number[]; nor: number[]; col: number[] }

function build(s: Shape): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(s.pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(s.nor), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(s.col), 3));
  return g;
}

/** Laubballen: verbeulte Kugel, unten und innen dunkel */
function clump(s: Shape, rnd: () => number, cx: number, cy: number, cz: number, r: number, flat: number, low: number, high: number, tone: number, round = 1): void {
  const ball = new IcosahedronGeometry(1, round);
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
/** fine = viele kleine Ballen, für Bäume, an denen man nah vorbeikommt; far = grobe Ballen, für den Blick von weit oben */
export function broad(seed: number, fine = false, far = false): BufferGeometry {
  const s: Shape = { pos: [], nor: [], col: [] };
  const rnd = random(seed);
  trunk(s, 2.6, 0.3);
  clump(s, rnd, 0, 4.6, 0, 1.9, 0.9, 1.8, 7.4, 0.9);
  const n = fine ? 17 : 6;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + rnd() * 0.6;
    const y = mix(2.7, 6.5, i / (n - 1)) + rnd() * 0.5;
    const out = 2.2 * Math.sin(Math.PI * mix(0.32, 0.94, i / (n - 1))) * (0.8 + rnd() * 0.35);
    clump(s, rnd, Math.cos(a) * out, y, Math.sin(a) * out, (1.15 + rnd() * 0.6) * (fine ? 0.72 : far ? 1.12 : 1), 0.85, 1.6, 7.4, 0.85 + rnd() * 0.3, far ? 0 : 1);
  }
  return build(s);
}
/** Kiefer: ausgefranste Lagen */
export function pine(seed: number): BufferGeometry {
  const s: Shape = { pos: [], nor: [], col: [] };
  const rnd = random(seed);
  trunk(s, 2.4, 0.26);
  const layers = 9;
  for (let l = 0; l < layers; l++) {
    const t = l / (layers - 1);
    const [y0, y1] = [mix(1.5, 8.4, t), mix(4.4, 11, t)];
    const r = mix(2.7, 0.6, t);
    const n = 16;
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
  return build(s);
}
export function shrub(seed: number, fine = false, far = false): BufferGeometry {
  const s: Shape = { pos: [], nor: [], col: [] };
  const rnd = random(seed);
  const n = fine ? 6 : 3;
  for (let i = 0; i < n; i++) clump(s, rnd, (rnd() - 0.5) * 2.2, 0.4 + rnd() * 0.5, (rnd() - 0.5) * 2.2, (0.9 + rnd() * 0.5) * (fine ? 0.66 : far ? 1.12 : 1), 0.8, -0.3, 1.9, 0.85 + rnd() * 0.25, far ? 0 : 1);
  return build(s);
}

const SNOWY = 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.43, 0.46), smoothstep(0.62, 1.02, vUp + (l1.g - 0.5) * 1.3) * 0.9);';
/** Laub: Rauschen macht aus glatten Ballen Blätter, am Rand fransen sie aus. thin = Wedel, von beiden Seiten zu sehen und nicht ausgefranst; snow = Schnee auf den Ästen */
export function leafMaterial(tile: DataTexture, thin = false, snow = false): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1, ...(thin && { side: DoubleSide }) });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGrain = { value: tile };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLeaf;\nvarying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = position + instanceMatrix[3].xyz * 0.37;\nvUp = normal.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uGrain;\nvarying vec3 vLeaf;\nvarying float vUp;')
      .replace('#include <normal_fragment_maps>', `
  vec4 l1 = texture2D(uGrain, vLeaf.xy * 0.13 + vLeaf.z * 0.05);
  vec4 l2 = texture2D(uGrain, vLeaf.zy * 0.11 + vLeaf.x * 0.07);
  float leaf = l1.r * 0.5 + l2.g * 0.5;
  float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
  ${thin ? '' : 'if (facing < 0.62 * smoothstep(0.30, 0.72, leaf)) discard;'}
  normal = normalize(normal + 1.1 * vec3(l1.r - 0.5, l2.r - 0.5, l1.g - 0.5));
  diffuseColor.rgb *= 0.42 + 1.05 * leaf;
  ${snow ? SNOWY : ''}`);
  };
  material.customProgramCacheKey = () => `forest${thin ? '-thin' : ''}${snow ? '-snow' : ''}`;
  return material;
}

/** Palme, rund 9 m: gebogener Stamm mit Ringen, hängende Wedel aus einzelnen Fiedern */
export function palm(seed: number): BufferGeometry {
  const s: Shape = { pos: [], nor: [], col: [] };
  const rnd = random(seed);
  const lean = 0.7 + rnd() * 1.1;
  const spine = (t: number): V3 => [lean * t * t, 7.6 * t, 0.25 * Math.sin(t * 3)];
  const [rings, sides] = [7, 6];
  for (let j = 0; j < rings; j++) for (let i = 0; i < sides; i++) {
    const quad = [[i + 1, j], [i, j], [i, j + 1], [i + 1, j], [i, j + 1], [i + 1, j + 1]] as const;
    for (const [u, v] of quad) {
      const t = v / rings;
      const [c, z] = [Math.cos((u / sides) * 6.2832), Math.sin((u / sides) * 6.2832)];
      const r = mix(0.24, 0.12, t) + (v === 0 ? 0.12 : 0) + (v % 2 ? 0.015 : 0);
      const p = spine(t);
      s.pos.push(p[0] + c * r, p[1], p[2] + z * r);
      s.nor.push(c, 0, z);
      const k = v % 2 ? 0.95 : 0.72;
      s.col.push(1.5 * k, 1.12 * k, 0.86 * k);
    }
  }
  const top = spine(1);
  const fronds = 13;
  for (let f = 0; f < fronds; f++) {
    const a = f * 2.4 + rnd() * 0.5;
    // innere Wedel stehen, äussere hängen; einer ist oft schon dürr
    const old = f / (fronds - 1);
    const [rise, long] = [mix(1.7, 0.35, old), mix(2.6, 3.5, rnd())];
    const [c, z] = [Math.cos(a), Math.sin(a)];
    const at = (t: number): V3 => [top[0] + c * long * t * (1 - 0.18 * t), top[1] + rise * t * (1 - t) * 2.2 - mix(0.5, 2.7, old) * t * t, top[2] + z * long * t * (1 - 0.18 * t)];
    const dry = f === fronds - 1 ? 1 : 0;
    const tone = mix(1.05, 0.72, old) * (0.9 + rnd() * 0.2);
    const n = 9;
    for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
      const t = (i + 0.35) / n;
      const [root, next] = [at(t), at(Math.min(1, t + 0.85 / n))];
      const w = 0.95 * Math.sin(Math.PI * mix(0.16, 0.95, t)) + 0.12;
      const tip: V3 = [root[0] - z * side * w + c * w * 0.55, root[1] - w * 0.55 - 0.1, root[2] + c * side * w + z * w * 0.55];
      for (const [p, k] of (side > 0 ? [[root, 1], [next, 1], [tip, 0.72]] : [[next, 1], [root, 1], [tip, 0.72]]) as [V3, number][]) {
        s.pos.push(...p);
        s.nor.push(c * 0.35 - z * side * 0.35, 0.86, z * 0.35 + c * side * 0.35);
        s.col.push(tone * k * (dry ? 1.9 : 1), tone * k * (dry ? 1.25 : 1), tone * k * (dry ? 0.9 : 0.9));
      }
    }
  }
  return build(s);
}

/** Felsblock, Radius rund 1: Kugel mit abgeschlagenen Flächen, unten dunkel */
export function boulder(seed: number): BufferGeometry {
  const rnd = random(seed);
  const cuts = Array.from({ length: 13 }, () => ({ n: new Vector3(rnd() - 0.5, (rnd() - 0.4) * 0.9, rnd() - 0.5).normalize(), d: 0.58 + rnd() * 0.3 }));
  const ball = new IcosahedronGeometry(1, 3);
  const p = ball.getAttribute('position');
  const v = new Vector3();
  const color = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const { n, d } of cuts) {
      const over = v.dot(n) - d;
      if (over > 0) v.addScaledVector(n, -over);
    }
    v.multiplyScalar(1 + 0.035 * Math.sin(v.x * 11 + seed) * Math.sin(v.y * 13) * Math.sin(v.z * 9 + 2));
    p.setXYZ(i, v.x, v.y * 0.86, v.z);
    const k = mix(0.45, 1.08, smooth(-0.45, 0.35, v.y));
    color.set([k, k, k], i * 3);
  }
  ball.setAttribute('color', new BufferAttribute(color, 3));
  ball.deleteAttribute('uv');
  ball.computeVertexNormals();
  return ball;
}
/** Fels: Risse und Flechten aus dem Rauschbild, von drei Seiten aufgelegt */
export function stoneMaterial(tile: DataTexture, snow = false): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGrain = { value: tile };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStone;\nvarying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStone = (instanceMatrix * vec4(position, 1.0)).xyz;\nvUp = normal.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uGrain;\nvarying vec3 vStone;\nvarying float vUp;')
      .replace('#include <normal_fragment_maps>', `
  vec4 s1 = texture2D(uGrain, vStone.xy * 0.21 + vStone.z * 0.11);
  vec4 s2 = texture2D(uGrain, vStone.zy * 0.19 + vStone.x * 0.13);
  vec4 s3 = texture2D(uGrain, vStone.xz * 0.05);
  float crack = smoothstep(0.60, 0.80, s1.g * 0.5 + s2.g * 0.5);
  diffuseColor.rgb *= (0.62 + 0.4 * s1.r + 0.4 * s2.r) * (1.0 - 0.6 * crack);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.80, 0.52), smoothstep(0.5, 0.75, s3.a) * 0.6);
  normal = normalize(normal + 0.7 * vec3(s1.r - 0.5, s2.r - 0.5, s1.b - 0.5));
  ${snow ? SNOWY.replaceAll('l1', 's1') : ''}`);
  };
  material.customProgramCacheKey = () => (snow ? 'stone-snow' : 'stone');
  return material;
}
