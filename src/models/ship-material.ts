/** Oberfläche aller Schiffe: PBR mit Schmutz, Rost, Plattennähten, Brandspuren und Bruchkante. */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, BackSide, LinearFilter, LinearMipmapLinearFilter,
  MeshDepthMaterial, MeshStandardMaterial, Points, RepeatWrapping, RGBAFormat, ShaderMaterial, UniformsLib, UniformsUtils,
  Vector2, Vector3, Vector4, type WebGLProgramParametersWithUniforms
} from 'three';
import { planOf } from '../core/damage.ts';
import type { TargetId } from '../core/ships.ts';
import { random } from './ship-build.ts';

const N = 256;
/** Kachelgrösse der Plattennähte in Metern */
const PLATE_U = 14.4;
const PLATE_V = 9.6;

/** Weiches, kachelndes Rauschen */
function noise(size: number, cells: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(size * size);
  const rnd = random(seed);
  let amp = 1;
  let sum = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o;
    const grid = new Float32Array(n * n).map(() => rnd());
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * n;
      const y0 = Math.floor(fy);
      const ty = (fy - y0) ** 2 * (3 - 2 * (fy - y0));
      const r0 = (y0 % n) * n;
      const r1 = ((y0 + 1) % n) * n;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n;
        const x0 = Math.floor(fx);
        const tx = (fx - x0) ** 2 * (3 - 2 * (fx - x0));
        const c0 = x0 % n;
        const c1 = (x0 + 1) % n;
        const a = grid[r0 + c0]! + (grid[r0 + c1]! - grid[r0 + c0]!) * tx;
        const b = grid[r1 + c0]! + (grid[r1 + c1]! - grid[r1 + c0]!) * tx;
        out[y * size + x]! += (a + (b - a) * ty) * amp;
      }
    }
    sum += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i]! /= sum;
  return out;
}

function finish(data: Uint8Array, size: number): DataTexture {
  const t = new DataTexture(data, size, size, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** R grob, G fein, B Schlieren nach unten, A Flecken */
function makeGrime(): DataTexture {
  const [r, g, a] = [noise(N, 4, 4, 11), noise(N, 32, 2, 12), noise(N, 8, 4, 13)];
  const run = new Float32Array(N * N);
  const rnd = random(14);
  for (let i = 0; i < 95; i++) {
    const x0 = rnd() * N;
    const top = rnd() * N;
    const length = 30 + rnd() * 150;
    const width = 0.7 + rnd() * rnd() * 4;
    const power = 0.35 + rnd() * 0.65;
    for (let j = 0; j < length; j++) {
      const t = j / length;
      const y = (Math.floor(top - j) + 2 * N) % N;
      const x = x0 + Math.sin(j * 0.05 + i) * 0.8;
      const w = width * (0.6 + 0.7 * t);
      for (let k = Math.floor(x - w * 2); k <= x + w * 2; k++) {
        const e = Math.max(0, 1 - Math.abs(k - x) / (w * 1.6));
        const at = y * N + ((k + N) % N);
        run[at] = Math.max(run[at]!, e * power * (1 - t) ** 1.3 * Math.min(1, j / 3));
      }
    }
  }
  const data = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    data[i * 4] = Math.min(255, Math.max(0, (r[i]! - 0.5) * 1.7 + 0.5) * 255);
    data[i * 4 + 1] = Math.min(255, Math.max(0, (g[i]! - 0.5) * 1.4 + 0.5) * 255);
    data[i * 4 + 2] = Math.min(255, run[i]! * 255);
    data[i * 4 + 3] = Math.min(255, Math.max(0, (a[i]! - 0.5) * 2.1 + 0.5) * 255);
  }
  return finish(data, N);
}

/** Normalen der Bordwand: Schweissnähte und leichte Beulen zwischen den Spanten. A = Naht */
function makePlates(): DataTexture {
  const S = 512;
  const h = new Float32Array(S * S);
  const seam = new Float32Array(S * S);
  const soft = noise(S, 8, 3, 21);
  const rnd = random(22);
  const rows = 4;
  const butts = Array.from({ length: rows }, () => {
    const start = rnd();
    return [start, (start + 0.3 + rnd() * 0.08) % 1, (start + 0.64 + rnd() * 0.08) % 1];
  });
  const frames = 18;
  // jedes Feld ist anders verbeult
  const dent = Array.from({ length: frames * rows }, () => 0.2 + rnd() ** 2 * 1.7);
  for (let y = 0; y < S; y++) {
    const row = Math.floor((y / S) * rows);
    const fy = ((y / S) * rows) % 1;
    const dy = Math.min(fy, 1 - fy) * (S / rows);
    for (let x = 0; x < S; x++) {
      const u = x / S;
      let dx = 99;
      for (const b of butts[row]!) dx = Math.min(dx, Math.min(Math.abs(u - b), 1 - Math.abs(u - b)) * S);
      const d = Math.min(dx, dy);
      const line = Math.max(0, 1 - d / 1.6);
      const i = y * S + x;
      seam[i] = line;
      const bay = Math.sin(u * frames * Math.PI) ** 2 * Math.sin(fy * Math.PI);
      h[i] = -bay * dent[row * frames + Math.floor(u * frames)]! + soft[i]! * 3.2 + line * 0.6;
    }
  }
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const gx = (h[y * S + ((x + 1) % S)]! - h[y * S + ((x + S - 1) % S)]!) * 0.5;
      const gy = (h[((y + 1) % S) * S + x]! - h[((y + S - 1) % S) * S + x]!) * 0.5;
      const l = Math.hypot(gx, gy, 1);
      const i = (y * S + x) * 4;
      data[i] = (-gx / l) * 127 + 128;
      data[i + 1] = (-gy / l) * 127 + 128;
      data[i + 2] = (1 / l) * 127 + 128;
      data[i + 3] = seam[y * S + x]! * 255;
    }
  }
  const t = finish(data, S);
  t.repeat.set(1 / PLATE_U, 1 / PLATE_V);
  return t;
}

let shared: { grime: DataTexture; plates: DataTexture } | null = null;
let users = 0;
function takeTextures(): { grime: DataTexture; plates: DataTexture } {
  shared ??= { grime: makeGrime(), plates: makePlates() };
  users++;
  return shared;
}

export const MAX_HITS = 4;

export interface ShipLook {
  /** Rostschutzfarbe unter Wasser und Oberkante des Wasserpasses */
  bottom: number;
  bootTop: number;
  /** Landemarke: x, Radius, Strichbreite, Sichtbarkeit */
  pad?: readonly [number, number, number, number];
  /** Spantenabstand für die Innenseite der Bordwand */
  frame: number;
  /** Zackenweite der Bruchkante in Metern */
  tear: number;
}

/** Wärmebild aus der Raketenspitze, für alle Schiffe gemeinsam: Stärke 0…1 und Helligkeit (gleicht die Belichtung aus) */
export const thermal = { value: new Vector3(0, 1, 0) };

/** wärmste Stelle aus dem Schadenplan */
export function warmth(id: TargetId, out: Vector4, cold = false): void {
  const e = planOf(id).engine;
  if (e) out.set((e.x0 + e.x1) / 2, Math.max(2, (e.y0 + e.y1) / 2), 0, 1);
  if (cold) out.w = 0.16;
}

/** Uniforms eines Schiffs; beide Hälften teilen alles ausser uCut */
export interface ShipUniforms {
  uGrime: { value: DataTexture };
  uTime: { value: number };
  uPower: { value: number };
  uHits: { value: Vector4[] };
  uHeat: { value: Vector4 };
  uBottom: { value: Color };
  uPad: { value: Vector4 };
  /** Wasserpass, Spantenabstand, Zackenweite, Kachel des Risses */
  uShape: { value: Vector4 };
  /** wärmste Stelle (Maschine) und Wärme des Ganzen: Sperrholz bleibt kalt */
  uWarm: { value: Vector4 };
}
export interface HalfMaterial {
  material: MeshStandardMaterial;
  depth: MeshDepthMaterial;
  /** x der Bruchstelle, Seite (0 = ganz, 1 = vorn, -1 = hinten), Glut */
  cut: { value: Vector4 };
}

const TEAR = /* glsl */ `
uniform sampler2D uGrime;
uniform vec4 uCut;
uniform vec4 uShape;
// Abstand zur Bruchkante, positiv = bleibt stehen
float tearAt(vec2 cutX, vec3 p) {
  float j = uShape.z * cutX.y;
  if (j <= 0.0) return (cutX.x - uCut.x) * uCut.y > 0.0 ? 1e3 : -1e3;
  vec2 q = p.yz * uShape.w;
  float a = textureLod(uGrime, q + vec2(0.13, 0.31), 0.0).r - 0.5;
  float b = textureLod(uGrime, q * 2.7 + vec2(0.6, 0.2 * uCut.y), 0.0).a - 0.5;
  float c = textureLod(uGrime, q * 1.3 + vec2(0.0, 0.5), 1.0).g - 0.5;
  return (cutX.x - uCut.x - a * j * 2.1) * uCut.y - (0.18 + b * 0.9 + c * 0.5) * j;
}
`;

const VERTEX_HEAD = /* glsl */ `
attribute vec4 aSurf;
attribute vec4 aExtra;
attribute vec2 aCut;
varying vec4 vSurf;
varying vec4 vExtra;
varying vec2 vMetres;
varying vec2 vCut;
varying vec3 vShip;
varying float vUpright;
`;

const VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
vSurf = aSurf;
vExtra = vec4(aExtra.xyz, floor(aExtra.w * 4.0 + 0.5));
vMetres = uv;
vCut = aCut;
vShip = position;
vUpright = 1.0 - smoothstep(0.5, 0.85, abs(normal.y));
if (uCut.y != 0.0 && aCut.y > 0.0) {
  // Blech ist an der Bruchstelle verbogen
  float near = clamp(1.0 - abs(position.x - uCut.x) / (uShape.z * 3.5), 0.0, 1.0);
  float bend = textureLod(uGrime, position.yz * uShape.w * 0.8 + 0.4 + 0.2 * uCut.y, 1.0).r - 0.42;
  transformed.yz += normalize(position.yz + 1e-3) * bend * near * near * uShape.z * 1.5;
}
`;

const FRAGMENT_HEAD = /* glsl */ `
varying vec4 vSurf;
varying vec4 vExtra;
varying vec2 vMetres;
varying vec2 vCut;
varying vec3 vShip;
varying float vUpright;
uniform float uTime;
uniform float uPower;
uniform vec4 uHits[${MAX_HITS}];
uniform vec4 uHeat;
uniform vec3 uBottom;
uniform vec4 uPad;
uniform vec3 uThermal;
uniform vec4 uWarm;
${TEAR}
vec3 ember(float t) {
  return mix(vec3(0.7, 0.045, 0.004), vec3(2.3, 0.72, 0.11), t * t) * t;
}
float shipRough;
float shipMetal;
vec3 shipGlow;
`;

const FRAGMENT_COLOR = /* glsl */ `
vec4 big = texture2D(uGrime, vMetres * 0.043);
vec4 mid = texture2D(uGrime, vMetres * 0.23 + 0.37);
vec4 run = texture2D(uGrime, vMetres * vec2(0.085, 0.062) + 0.11);
float isHull = 1.0 - step(0.5, abs(vExtra.w - 1.0));
float isWhole = 1.0 - step(0.5, abs(vExtra.w - 2.0));
float isDeck = 1.0 - step(0.5, abs(vExtra.w - 3.0));
float isInner = step(3.5, vExtra.w);
bool inside = !gl_FrontFacing;
shipGlow = vec3(0.0);
float flicker = 0.75 + 0.25 * sin(uTime * 11.0 + vShip.y * 1.7) * sin(uTime * 7.3 + vShip.z);

// Bruchkante
float edge = 1e3;
if (uCut.y != 0.0) {
  edge = tearAt(vCut, vShip);
  if (edge < 0.0) discard;
}

vec3 base = vColor.rgb;
// Feuerschein im Innern: beleuchtet Bleche, statt selbst zu leuchten
float fireLight = 0.0;
float wear = vSurf.z;
float seam = texture2D(normalMap, vNormalMapUv).a * vSurf.w;
shipRough = vSurf.x;
shipMetal = vSurf.y;
float streak = run.b * vUpright;

// Farbunterschiede, Schmutz in Nähten, dunkle Läufer
base *= 1.0 + ((big.r - 0.5) * 0.5 + (mid.g - 0.5) * 0.3 + (mid.r - 0.5) * 0.25) * wear;
base = mix(base, base * vec3(0.44, 0.44, 0.43), clamp(seam * 0.75 + streak * wear * 0.75, 0.0, 0.85));
shipRough = clamp(shipRough + (mid.r - 0.5) * 0.3 * wear + streak * 0.15, 0.04, 1.0);

// Rost: Flecken, Nähte und Fahnen
float rust = vExtra.z;
if (rust > 0.0) {
  vec4 tiny = texture2D(uGrime, vMetres * 0.9 + 0.2);
  float r = mid.a * 0.5 + big.a * 0.3 + tiny.a * 0.2 + streak * 0.7 + seam * 0.2;
  float m = smoothstep(1.08 - rust * 0.6, 1.3 - rust * 0.55, r);
  vec3 tone = mix(vec3(0.03, 0.011, 0.006), vec3(0.135, 0.05, 0.019), mid.g);
  base = mix(base, tone, m * 0.88);
  shipRough = mix(shipRough, 0.92, m);
  shipMetal *= 1.0 - m;
}

if (isHull > 0.0) {
  // Wasserpass, Unterwasserfarbe, nasse Zone mit Salzrand
  float line = vShip.y + (mid.r - 0.5) * 0.05;
  float under = 1.0 - smoothstep(-0.02, 0.02, line - uShape.x);
  float red = 1.0 - smoothstep(-0.03, 0.03, line - uShape.x * 0.12);
  base = mix(base, mix(vec3(0.011, 0.012, 0.013), uBottom * (0.7 + 0.5 * mid.r), red), under);
  float wet = 1.0 - smoothstep(0.0, 1.0, (vShip.y - 0.25 - (big.r - 0.4) * 1.1) / (0.5 + uShape.x));
  base *= 1.0 - 0.38 * wet;
  shipRough = mix(mix(shipRough, 0.2, wet * 0.8), 0.5, red);
  float salt = smoothstep(0.55, 0.9, mid.a) * smoothstep(0.1, 0.5, wet) * (1.0 - wet);
  base += vec3(0.05, 0.053, 0.055) * salt * wear;
}
if (isDeck > 0.0 && uPad.w > 0.0) {
  // Landemarke: Kreis und Kreuzstriche, abgewetzt
  vec2 q = vec2(vShip.x - uPad.x, vShip.z);
  float soft = max(fwidth(q.x) + fwidth(q.y), 0.02);
  float d = abs(length(q) - uPad.y);
  float inner = step(abs(q.x), uPad.y * 1.5);
  d = min(d, abs(length(q) - uPad.y * 0.35));
  d = min(d, max(abs(q.y), abs(q.x) - uPad.y * 1.5));
  d = min(d, max(abs(abs(q.x) - uPad.y * 1.5), abs(q.y) - uPad.y * 1.25));
  float mark = (1.0 - smoothstep(uPad.z - soft, uPad.z + soft, d)) * smoothstep(0.2, 0.42, mid.a + 0.25 * mid.g);
  base = mix(base, vec3(0.5, 0.5, 0.47), mark * 0.8 * min(1.0, uPad.z * 2.0 / soft));
}

// Licht hinter Scheiben und Lampen
shipGlow += vColor.rgb * vExtra.x * uPower * 1.5;

// Innenseite der Bordwand: russiges Blech mit Spanten
if (inside) {
  float rib = smoothstep(0.32, 0.5, abs(fract(vShip.x / uShape.y) - 0.5));
  float shelf = smoothstep(0.42, 0.5, abs(fract(vShip.y / 2.4) - 0.5));
  base = mix(vec3(0.05, 0.046, 0.042), vec3(0.018, 0.016, 0.015), max(rib, shelf)) * (0.6 + 0.8 * mid.r);
  shipRough = 0.85;
  shipMetal = 0.0;
  shipGlow = vec3(0.0);
}

// Einschläge: Russ mit ausgefransten Rändern, Loch, Glut
if (isWhole < 0.5) {
  for (int i = 0; i < ${MAX_HITS}; i++) {
    vec4 h = uHits[i];
    if (h.w <= 0.0) continue;
    vec3 away = vShip - h.xyz;
    float d = length(away) / h.w;
    if (d > 1.9) {
      if (inside) fireLight += uHeat[i] * exp(-d) * 0.9;
      continue;
    }
    float up = clamp(away.y / h.w, 0.0, 1.0) * vUpright;
    float n = mid.r * 0.5 + mid.a * 0.35 + big.a * 0.25;
    float rim = d * (1.0 - 0.28 * up) + (n - 0.55) * 0.75;
    float hole = d + (mid.a - 0.5) * 0.35 + (texture2D(uGrime, vMetres * 0.9).a - 0.5) * 0.18;
    // Loch: durchsichtig, knapp über Wasser nur schwarz (sonst sähe man das Meer im Rumpf)
    float open = 1.0 - smoothstep(0.27, 0.31, hole);
    if (open > 0.5 && !inside && vShip.y > 1.6) discard;
    float soot = 1.0 - smoothstep(0.55, 1.25, rim);
    base = mix(base, vec3(0.008, 0.0075, 0.007) * (0.7 + 0.9 * mid.g), soot * 0.95);
    shipRough = mix(shipRough, 0.95, soot);
    shipMetal *= 1.0 - soot;
    float hot = inside ? 0.0 : (1.0 - smoothstep(0.02, 0.24, hole - 0.3)) * (1.0 - open) * uHeat[i];
    float spots = smoothstep(0.62, 0.9, mid.a) * (1.0 - smoothstep(0.3, 0.85, d)) * (1.0 - open) * uHeat[i] * 0.45;
    shipGlow *= 1.0 - soot;
    shipGlow += ember(clamp(hot + spots, 0.0, 1.0)) * flicker;
    base *= 1.0 - 0.8 * open;
    if (inside) fireLight += uHeat[i] * (1.0 - smoothstep(0.0, 2.2, d)) * smoothstep(0.3, 0.8, big.a * 0.5 + mid.r * 0.5) * 0.9;
  }
}
if (uCut.y != 0.0 && edge < 900.0) {
  float j = uShape.z;
  float e = edge / j;
  float soot = 1.0 - smoothstep(0.6, 5.0, e + (mid.r - 0.5) * 4.5 + (big.a - 0.5) * 3.0);
  base = mix(base, vec3(0.009, 0.008, 0.0075) * (0.6 + mid.g), soot * 0.95);
  shipRough = mix(shipRough, 0.95, soot);
  shipMetal *= 1.0 - soot;
  // glüht nur stellenweise nach
  float patchy = smoothstep(0.42, 0.72, texture2D(uGrime, vMetres * 0.17 + vec2(uTime * 0.008, 0.6)).a);
  float hot = (1.0 - smoothstep(0.0, 0.1 + 0.4 * patchy, e + (mid.a - 0.5) * 0.3)) * uCut.w * (0.25 + 0.75 * patchy);
  shipGlow += ember(clamp(hot, 0.0, 1.0)) * flicker;
  if (inside) fireLight += uCut.w * exp(-e * 0.4) * (0.3 + big.r);
}
if (isInner > 0.0 && uCut.y != 0.0) fireLight += uCut.w * smoothstep(0.25, 0.75, big.a * 0.6 + mid.r * 0.4) * 0.5;
shipGlow += base * fireLight * flicker * vec3(9.0, 2.6, 0.45);
diffuseColor.rgb = base;
`;

function patch(shader: WebGLProgramParametersWithUniforms, own: Record<string, { value: unknown }>): void {
  Object.assign(shader.uniforms, own);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}\nuniform sampler2D uGrime;\nuniform vec4 uCut;\nuniform vec4 uShape;`)
    .replace('#include <begin_vertex>', VERTEX_BODY);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <normalmap_pars_fragment>', `#include <normalmap_pars_fragment>\n${FRAGMENT_HEAD}`)
    .replace('#include <color_fragment>', FRAGMENT_COLOR)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = shipRough;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = shipMetal;')
    .replace('#include <normal_fragment_maps>', `
      vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
      mapN.xy *= normalScale * vSurf.w;
      normal = normalize(tbn * mapN);`)
    .replace('#include <fog_fragment>', `#include <fog_fragment>
      if (uThermal.x > 0.0) {
        // Wärmebild: Maschine und Aufbauten heller als der Rumpf am Wasser, Kanten bleiben lesbar
        vec3 off = (vShip - uWarm.xyz) * vec3(0.045, 0.1, 0.1);
        float heat = 0.5 + 1.7 * exp(-dot(off, off)) + 0.22 * smoothstep(2.0, 9.0, vShip.y) - 0.24 * (1.0 - smoothstep(0.0, 2.2, vShip.y));
        heat *= (0.3 + 0.7 * clamp(vExtra.y, 0.0, 1.0)) * (0.45 + 0.55 * abs(normal.z)) * (0.8 + 0.4 * mid.r);
        heat = heat * uWarm.w + 3.0 * min(1.0, dot(shipGlow, vec3(0.3)));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(max(heat, 0.05) * uThermal.y), uThermal.x);
      } else if (uThermal.z > 0.0) {
        // Fernsehkopf bei wenig Licht: Der Rumpf hebt sich vom dunklen Wasser ab, Attrappen genauso
        gl_FragColor.rgb += (0.12 + diffuseColor.rgb) * uThermal.z * uThermal.y * (0.3 + 0.7 * abs(normal.z)) * (0.4 + 0.6 * vExtra.y);
      }`)
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += shipGlow;')
    .replace('#include <aomap_fragment>', `
      float shade = inside ? 0.35 : vExtra.y;
      reflectedLight.indirectDiffuse *= shade;
      reflectedLight.indirectSpecular *= shade * shade;
      reflectedLight.directDiffuse *= mix(1.0, shade, 0.4);`);
}

export interface ShipMaterials {
  uniforms: ShipUniforms;
  halves: readonly [HalfMaterial, HalfMaterial];
  dispose(): void;
}

export function createShipMaterials(look: ShipLook): ShipMaterials {
  const { grime, plates } = takeTextures();
  const uniforms: ShipUniforms = {
    uGrime: { value: grime },
    uTime: { value: 0 },
    uPower: { value: 1 },
    uHits: { value: Array.from({ length: MAX_HITS }, () => new Vector4(0, 0, 0, 0)) },
    uHeat: { value: new Vector4(0, 0, 0, 0) },
    uBottom: { value: new Color(look.bottom) },
    uPad: { value: new Vector4(...(look.pad ?? [0, 0, 0, 0])) },
    uShape: { value: new Vector4(look.bootTop, look.frame, look.tear, 1 / (look.tear * 13)) },
    uWarm: { value: new Vector4(0, 4, 0, 1) }
  };
  const half = (): HalfMaterial => {
    const cut = { value: new Vector4(0, 0, 0, 0) };
    const own = { ...uniforms, uCut: cut, uThermal: thermal };
    const material = new MeshStandardMaterial({
      vertexColors: true, normalMap: plates, normalScale: new Vector2(1, 1), side: DoubleSide, shadowSide: BackSide
    });
    material.onBeforeCompile = (shader) => patch(shader, own);
    material.customProgramCacheKey = () => 'missile-forge-ship';
    const depth = new MeshDepthMaterial({ side: DoubleSide });
    depth.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uGrime: uniforms.uGrime, uCut: cut, uShape: uniforms.uShape });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aCut;\nvarying vec2 vCut;\nvarying vec3 vShip;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = aCut;\nvShip = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vCut;\nvarying vec3 vShip;\n${TEAR}`)
        .replace('vec4 diffuseColor = vec4( 1.0 );', 'vec4 diffuseColor = vec4( 1.0 );\nif (uCut.y != 0.0 && tearAt(vCut, vShip) < 0.0) discard;');
    };
    depth.customProgramCacheKey = () => 'missile-forge-ship-depth';
    return { material, depth, cut };
  };
  const halves = [half(), half()] as const;
  return {
    uniforms, halves,
    dispose() {
      for (const h of halves) {
        h.material.dispose();
        h.depth.dispose();
      }
      if (--users === 0 && shared) {
        // Daten bleiben im Speicher, nur die Grafikkarte wird frei
        shared.grime.dispose();
        shared.plates.dispose();
      }
    }
  };
}

export interface Lamp { x: number; y: number; z: number; color: number; size: number }

/** Positions- und Decklichter als kleine weiche Lichtpunkte */
export function createLamps(lamps: readonly Lamp[], power: { value: number }): Points {
  const g = new BufferGeometry();
  const c = new Color();
  g.setAttribute('position', new BufferAttribute(new Float32Array(lamps.flatMap((l) => [l.x, l.y, l.z])), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(lamps.flatMap((l) => (c.setHex(l.color), [c.r, c.g, c.b]))), 3));
  g.setAttribute('aSize', new BufferAttribute(new Float32Array(lamps.map((l) => l.size)), 1));
  const m = new ShaderMaterial({
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), uPower: power, uHeight: { value: 800 } },
    vertexShader: /* glsl */ `
      attribute float aSize; attribute vec3 color; uniform float uHeight; varying vec3 vTint; varying float vCore;
      #include <fog_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float px = aSize * projectionMatrix[1][1] * uHeight * 0.5 / max(0.1, -mvPosition.z);
        // weit weg bleibt ein kleiner, klarer Punkt übrig
        gl_PointSize = clamp(px, 4.0, 90.0);
        vCore = mix(0.75, 0.22, smoothstep(4.0, 16.0, px));
        vTint = color * min(1.0, 0.45 + px / 6.0);
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uPower; varying vec3 vTint; varying float vCore;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float glow = max(0.0, 1.0 - d);
        glow = glow * glow * glow * 0.22 + smoothstep(vCore, 0.0, d) * 1.5;
        gl_FragColor = vec4(vTint * glow * uPower, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #ifdef USE_FOG
          #ifdef FOG_EXP2
            gl_FragColor.rgb *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
          #else
            gl_FragColor.rgb *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
          #endif
        #endif
      }`,
    blending: AdditiveBlending, transparent: true, depthWrite: false, fog: true
  });
  const points = new Points(g, m);
  points.onBeforeRender = (renderer) => {
    m.uniforms.uHeight!.value = renderer.getDrawingBufferSize(size).y;
  };
  return points;
}
const size = new Vector2();
