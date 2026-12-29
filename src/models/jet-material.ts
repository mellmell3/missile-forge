/**
 * Haut der Flugzeuge: Tarnlack aus dem Schattierer, Blechfugen, Flicken und Russ aus einem
 * gezeichneten Musterbogen je Flugzeug, Körnung aus der gemeinsamen Rauschtextur der Raketen.
 */
import {
  CanvasTexture, Color, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, NoColorSpace, Vector4,
  type Texture, type WebGLProgramParametersWithUniforms
} from 'three';
import type { Sheeted } from './jet-kit.ts';

export const SHEET = 2048;
/** Rand um jedes Feld, damit beim Verkleinern nichts übergreift */
const PAD = 6;

/**
 * Musterbogen. R = Fugen und Nieten, G = Farbton (128 = neutral, heller = Kennzeichnung,
 * dunkler = Flicken), B = Russ und Öl. Jeder Kanal wird für sich gemischt.
 */
export class Sheet {
  readonly canvas: HTMLCanvasElement;
  private c: CanvasRenderingContext2D;
  private seed: number;
  /** Deutlichkeit der Nieten */
  rivet = 1;

  constructor(seed: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = SHEET;
    this.c = this.canvas.getContext('2d', { alpha: false })!;
    this.c.fillStyle = 'rgb(0,128,0)';
    this.c.fillRect(0, 0, SHEET, SHEET);
    this.c.lineCap = this.c.lineJoin = 'round';
    this.seed = seed;
  }
  random(): number {
    this.seed = (this.seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Feld in Pixeln, das s0…s1 × t0…t1 Meter zeigt */
  field(x: number, y: number, w: number, h: number, s0: number, s1: number, t0: number, t1: number): Field {
    return new Field(this, this.c, [x, y, w, h], [s0, s1, t0, t1]);
  }
  texture(): CanvasTexture {
    const t = new CanvasTexture(this.canvas);
    t.flipY = false;
    t.colorSpace = NoColorSpace;
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.anisotropy = 8;
    return t;
  }
}

type Pt = readonly [number, number];

export class Field {
  readonly map: Sheeted;
  readonly s: Pt;
  readonly t: Pt;
  private sheet: Sheet;
  private c: CanvasRenderingContext2D;
  private px: readonly [number, number, number, number];
  private kx: number;
  private ky: number;

  constructor(sheet: Sheet, c: CanvasRenderingContext2D, px: readonly [number, number, number, number], m: readonly [number, number, number, number]) {
    this.sheet = sheet;
    this.c = c;
    this.px = px;
    this.s = [m[0], m[1]];
    this.t = [m[2], m[3]];
    this.kx = (px[2] - 2 * PAD) / (m[1] - m[0]);
    this.ky = (px[3] - 2 * PAD) / (m[3] - m[2]);
    const [ox, oy, kx, ky] = [px[0] + PAD, px[1] + PAD, this.kx, this.ky];
    this.map = (s, t) => [(ox + (s - m[0]) * kx) / SHEET, (oy + (t - m[2]) * ky) / SHEET];
  }
  random(): number { return this.sheet.random(); }
  private x(s: number): number { return this.px[0] + PAD + (s - this.s[0]) * this.kx; }
  private y(t: number): number { return this.px[1] + PAD + (t - this.t[0]) * this.ky; }

  /** Zeichnet nur in diesem Feld */
  draw(paint: () => void): void {
    const { c } = this;
    c.save();
    c.beginPath();
    c.rect(...(this.px as unknown as [number, number, number, number]));
    c.clip();
    paint();
    c.restore();
  }
  private path(points: readonly Pt[], close = false): void {
    const { c } = this;
    c.beginPath();
    points.forEach(([s, t], i) => (i ? c.lineTo(this.x(s), this.y(t)) : c.moveTo(this.x(s), this.y(t))));
    if (close) c.closePath();
  }
  /** Blechfuge; depth 0…1 */
  seam(points: readonly Pt[], depth = 0.8, width = 1.5, close = false): void {
    const { c } = this;
    c.globalCompositeOperation = 'lighten';
    this.path(points, close);
    c.lineWidth = width * 2.6;
    c.strokeStyle = `rgb(${depth * 70},0,0)`;
    c.stroke();
    c.lineWidth = width;
    c.strokeStyle = `rgb(${depth * 255},0,0)`;
    c.stroke();
  }
  /** Nietenreihe */
  rivets(points: readonly Pt[], gap = 7, depth = 0.34, size = 2): void {
    const { c } = this;
    c.globalCompositeOperation = 'lighten';
    this.path(points);
    c.lineWidth = size;
    c.setLineDash([0.1, gap]);
    c.strokeStyle = `rgb(${depth * 255 * this.sheet.rivet},0,0)`;
    c.stroke();
    c.setLineDash([]);
  }
  /** Fuge mit Nieten auf beiden Seiten */
  joint(points: readonly Pt[], depth = 0.8, off = 6, width = 1.5): void {
    this.seam(points, depth, width);
    const [a, b] = [points[0]!, points.at(-1)!];
    const [dx, dy] = [(b[0] - a[0]) * this.kx, (b[1] - a[1]) * this.ky];
    const l = Math.hypot(dx, dy) || 1;
    const [ox, oy] = [((-dy / l) * off) / this.kx, ((dx / l) * off) / this.ky];
    for (const g of [-1, 1]) this.rivets(points.map(([s, t]) => [s + ox * g, t + oy * g] as const));
  }
  private round(s0: number, t0: number, s1: number, t1: number, r: number): void {
    const { c } = this;
    c.beginPath();
    c.roundRect(this.x(s0), this.y(t0), (s1 - s0) * this.kx, (t1 - t0) * this.ky, r);
  }
  /** Wartungsklappe mit runden Ecken und Schrauben */
  hatch(s0: number, t0: number, s1: number, t1: number, r = 6, depth = 0.7): void {
    const { c } = this;
    c.globalCompositeOperation = 'lighten';
    this.round(s0, t0, s1, t1, r);
    c.lineWidth = 1.8;
    c.strokeStyle = `rgb(${depth * 255},0,0)`;
    c.stroke();
    const [a, b] = [4 / this.kx, 4 / this.ky];
    if ((s1 - s0) * this.kx > 26 && (t1 - t0) * this.ky > 20) {
      this.round(s0 + a, t0 + b, s1 - a, t1 - b, r * 0.7);
      c.setLineDash([0.1, 8]);
      c.lineWidth = 2;
      c.strokeStyle = 'rgb(90,0,0)';
      c.stroke();
      c.setLineDash([]);
    }
  }
  /** Jedes Blech eine Spur anders: Felder zwischen den Linien s und t */
  quilt(s: readonly number[], t: readonly number[], amount: number): void {
    for (let i = 0; i < s.length - 1; i++) for (let j = 0; j < t.length - 1; j++) {
      const k = (this.sheet.random() - 0.62) * 2 * amount;
      if (Math.abs(k) > 0.015) this.toneRect(s[i]!, t[j]!, s[i + 1]!, t[j + 1]!, k * (k > 0 ? 0.5 : 1), 0);
    }
  }
  /** Farbton: tone > 0 zur Kennzeichnungsfarbe, < 0 dunkler */
  tone(points: readonly Pt[], tone: number): void {
    const { c } = this;
    this.path(points, true);
    this.toned(tone);
    c.fill();
  }
  toneRect(s0: number, t0: number, s1: number, t1: number, tone: number, r = 3): void {
    this.round(s0, t0, s1, t1, r);
    this.toned(tone);
    this.c.fill();
  }
  toneLine(points: readonly Pt[], tone: number, width: number, dash?: readonly number[]): void {
    const { c } = this;
    this.path(points);
    this.toned(tone);
    c.lineWidth = width;
    c.lineCap = 'butt';
    if (dash) c.setLineDash(dash as number[]);
    c.stroke();
    c.setLineDash([]);
    c.lineCap = 'round';
  }
  private toned(tone: number): void {
    const { c } = this;
    c.globalCompositeOperation = tone > 0 ? 'lighter' : 'multiply';
    c.fillStyle = c.strokeStyle = tone > 0 ? `rgb(0,${tone * 127},0)` : `rgb(255,${255 * (1 + tone)},255)`;
  }
  /** Unlesbare Wartungshinweise */
  script(s: number, t: number, length: number, size: number, tone: number, rows = 1): void {
    const { c, sheet } = this;
    this.toned(tone);
    const h = size * this.ky;
    for (let k = 0; k < rows; k++) {
      let x = this.x(s);
      const end = this.x(s + length * (0.6 + 0.4 * sheet.random()));
      const y = this.y(t) + k * h * 1.7;
      while (x < end) {
        const w = h * (0.4 + sheet.random() * 0.5);
        if (sheet.random() > 0.18) {
          c.fillRect(x, y, w * 0.4, h);
          if (sheet.random() > 0.4) c.fillRect(x, y, w, h * 0.3);
          if (sheet.random() > 0.5) c.fillRect(x, y + h * 0.7, w, h * 0.3);
        }
        x += w + h * 0.3;
      }
    }
  }
  /** Schliere nach hinten: beginnt schmal und kräftig, läuft breit aus */
  streak(s: number, t: number, length: number, width: number, power: number, spread = 1.6): void {
    const { c } = this;
    const [x0, x1, y] = [this.x(s), this.x(s + length), this.y(t)];
    const w = width * this.ky * 0.5;
    const g = c.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, `rgb(0,0,${power * 255})`);
    g.addColorStop(0.3, `rgb(0,0,${power * 130})`);
    g.addColorStop(1, 'rgb(0,0,0)');
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x0, y - w);
    c.quadraticCurveTo(mix(x0, x1, 0.4), y - w * spread, x1, y - w * spread * 0.4);
    c.lineTo(x1, y + w * spread * 0.4);
    c.quadraticCurveTo(mix(x0, x1, 0.4), y + w * spread, x0, y + w);
    c.fill();
  }
  /** Weicher Russfleck */
  soot(s: number, t: number, rs: number, rt: number, power: number): void {
    const { c } = this;
    c.save();
    c.translate(this.x(s), this.y(t));
    c.scale(rs * this.kx, rt * this.ky);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgb(0,0,${power * 255})`);
    g.addColorStop(0.45, `rgb(0,0,${power * 130})`);
    g.addColorStop(1, 'rgb(0,0,0)');
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  /** Russ von s0 (nichts) bis s1 (voll) über das ganze Feld */
  sootRamp(s0: number, s1: number, power: number): void {
    const { c } = this;
    const g = c.createLinearGradient(this.x(s0), 0, this.x(s1), 0);
    g.addColorStop(0, 'rgb(0,0,0)');
    g.addColorStop(0.6, `rgb(0,0,${power * 80})`);
    g.addColorStop(1, `rgb(0,0,${power * 255})`);
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = g;
    const a = this.x(Math.min(s0, s1));
    c.fillRect(a, this.px[1], this.x(Math.max(s0, s1)) - a, this.px[3]);
  }
  /** Gezackte Fuge quer zur Flugrichtung */
  saw(s: number, t0: number, t1: number, teeth: number, depth: number): Pt[] {
    const out: Pt[] = [];
    for (let i = 0; i <= teeth * 2; i++) out.push([s + (i % 2 ? depth : 0), mix(t0, t1, i / (teeth * 2))]);
    return out;
  }
}
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

// ───────────────────────────── Material ─────────────────────────────

export interface JetPaint {
  /** Oberseite, zweiter Tarnton, Unterseite, Kennzeichnung (Farben in sRGB) */
  top: number; second: number; belly: number; mark: number;
  /** Tarnflecken: Grösse 1/m längs und quer, Schwelle (> 2 = keine) */
  camo: readonly [number, number, number];
  /** Weichheit der Farbgrenze oben/unten in Metern */
  soft: number;
  rough: number;
  metal: number;
  /** 0 = fabrikneu, 1 = abgewetzt */
  wear: number;
  /** Farbe der Grundierung unter abgeplatztem Lack */
  primer: number;
  /** Farbe des blanken Untergrunds, Metallanteil */
  bare: number; bareMetal: number;
}

export interface JetUniforms {
  uSheet: { value: Texture | null };
  uGrunge: { value: Texture | null };
  uTop: { value: Color }; uSecond: { value: Color }; uBelly: { value: Color }; uMark: { value: Color };
  uPrimer: { value: Color }; uBare: { value: Color };
  /** Tarnung: Grösse längs, quer, Schwelle, Weichheit der Farbgrenze */
  uCamo: { value: Vector4 };
  /** Rauheit, Metall, Abnutzung, Metallanteil des Untergrunds */
  uCoat: { value: Vector4 };
  /** Glut der Düse (0…2), Flackern */
  uHeat: { value: Vector4 };
  /** Schablone mit Bordnummer, Heck und Abschüssen; Plätze: z, y der Mitte, Breite, Höhe */
  uStencil: { value: Texture | null };
  uSpots: { value: readonly Vector4[] };
  uInk: { value: Color };
}

const FRAGMENT_HEAD = /* glsl */ `
uniform sampler2D uSheet;
uniform sampler2D uGrunge;
uniform vec3 uTop;
uniform vec3 uSecond;
uniform vec3 uBelly;
uniform vec3 uMark;
uniform vec3 uPrimer;
uniform vec3 uBare;
uniform vec4 uCamo;
uniform vec4 uCoat;
uniform vec4 uHeat;
uniform sampler2D uStencil;
uniform vec4 uSpots[3];
uniform vec3 uInk;
varying vec4 vSurf;
varying vec3 vMark;
varying vec2 vSheet;
varying vec3 vRest;
varying vec3 vRestN;
float jetRough;
float jetMetal;
vec3 jetGlow;
float jetCamo(vec2 p) {
  vec2 w = p + vec2(sin(p.y * 0.83 + 1.2), sin(p.x * 0.71 + 2.1)) * 0.9;
  w += vec2(sin(p.y * 2.3 + 0.4), sin(p.x * 1.9 + 0.7)) * 0.28;
  return sin(w.x * uCamo.x + 0.6) + sin(w.y * uCamo.y + w.x * 0.42 + 0.9);
}
// Beschriftung von der Seite aufgespritzt, auf beiden Seiten von vorn nach hinten lesbar
float jetInk(vec3 p, float nx) {
  float on = 0.0;
  for (int i = 0; i < 3; i++) {
    vec4 s = uSpots[i];
    vec2 at = vec2((p.z - s.x) * (nx < 0.0 ? 1.0 : -1.0) / s.z, (s.y - p.y) / s.w) + 0.5;
    vec4 cell = i == 0 ? vec4(0.0, 0.0, 0.5, 0.5) : i == 1 ? vec4(0.5, 0.0, 0.5, 0.5) : vec4(0.0, 0.5, 1.0, 0.5);
    vec2 inside = step(vec2(0.0), at) * step(at, vec2(1.0));
    on = max(on, texture2D(uStencil, cell.xy + clamp(at, 0.0, 1.0) * cell.zw).r * inside.x * inside.y);
  }
  return on * smoothstep(0.3, 0.5, abs(nx));
}
`;

const FRAGMENT_COLOR = /* glsl */ `
#include <color_fragment>
vec3 restN = normalize(vRestN);
vec2 q = mix(vRest.zy, vRest.zx, smoothstep(0.35, 0.75, abs(restN.y)));
vec4 g1 = texture2D(uGrunge, q * 0.105 + 0.13);
vec4 g2 = texture2D(uGrunge, q * vec2(0.31, 0.47) + 0.51);
vec4 g3 = texture2D(uGrunge, q * 1.55 + 0.27);
vec4 sheet = texture2D(uSheet, vSheet);
float nearSeam = texture2D(uSheet, vSheet, 3.0).r;
float isPaint = vSurf.z;
float worn = uCoat.z;

// Tarnung im Raum des Flugzeugs, läuft über alle Teile durch
float camo = jetCamo(vec2(vRest.z, vRest.x + sign(vRest.x + 0.001) * (0.6 - vRest.y) * 0.8)) - uCamo.z;
float fuzz = max(fwidth(camo), 0.05);
vec3 upper = mix(uTop, uSecond, smoothstep(-fuzz, fuzz, camo));
vec3 coat = mix(uBelly, upper, smoothstep(-uCamo.w, uCamo.w, vMark.z + (g2.r - 0.5) * uCamo.w * 1.5));
// Ausbleichen: grossflächig fleckig, oben stärker
float fade = (g1.r - 0.5) * 0.9 + (g2.a - 0.5) * 0.35;
coat *= 1.0 + fade * mix(0.14, 0.42, worn);
coat = mix(coat, vec3(dot(coat, vec3(0.33))) * 1.12, 0.22 * worn * clamp(restN.y, 0.0, 1.0));
float tint = sheet.g * 2.0 - 1.004;
coat = tint > 0.0 ? mix(coat, uMark, tint * smoothstep(0.1, 0.45, g3.b + 0.3 * (1.0 - worn))) : coat * (1.0 + tint * 0.95);
float ink = jetInk(vRest, restN.x) * smoothstep(0.0, 0.3, g3.b + 0.4 * (1.0 - worn)) * 0.94;
coat = mix(coat, uInk, ink);
vec3 base = mix(diffuseColor.rgb, coat * diffuseColor.rgb, isPaint);
jetRough = mix(vSurf.y, uCoat.x, isPaint);
jetMetal = mix(vSurf.x, uCoat.y * (1.0 - ink), isPaint);
float vary = smoothstep(0.08, 0.3, jetRough);
jetRough += ((g2.r - 0.5) * 0.22 + (g3.b - 0.5) * 0.1) * vary;

// Schmutz: Russ und Öl vom Bogen, dunkle Höfe an Fugen
float grime = sheet.b * (0.55 + 0.9 * g2.a) + nearSeam * (0.12 + 0.55 * worn) * (0.2 + g2.r) * isPaint;
grime = clamp(grime, 0.0, 1.0);
base = mix(base, vec3(0.021, 0.019, 0.017), grime * 0.86);
jetRough = mix(jetRough, 0.82, grime * 0.6);
jetMetal *= 1.0 - 0.6 * grime;

// Abgeplatzter Lack an Kanten und Fugen: erst Grundierung, dann Blech
float grain = g3.b * 0.55 + g2.a * 0.45;
float rub = vMark.y * (0.35 + worn) + nearSeam * worn * 0.55 + (g2.g + g3.g * 0.5) * worn * 0.12;
float chip = rub - 0.3 - grain * 0.86;
float prime = smoothstep(0.0, 0.05, chip) * isPaint;
float bare = smoothstep(0.07, 0.13, chip) * isPaint;
base = mix(base, uPrimer, prime * 0.85);
base = mix(base, uBare, bare);
jetMetal = mix(jetMetal, uCoat.w, bare);
jetRough = mix(jetRough, 0.42, bare);
base *= 1.0 - 0.55 * sheet.r * isPaint;
diffuseColor.rgb = base;

float hot = max(vMark.x, 0.0) * (0.075 * uHeat.x + 1.3 * smoothstep(0.95, 1.6, uHeat.x));
jetGlow = mix(vec3(0.9, 0.085, 0.008), vec3(3.4, 1.35, 0.42), clamp(hot * 0.55, 0.0, 1.0)) * hot * uHeat.y;
jetGlow += vColor.rgb * max(-vMark.x, 0.0);
`;

const FRAGMENT_NORMAL = /* glsl */ `
{
  // Höhe in Metern: eingelassene Fugen und leicht welliges Blech
  vec2 dx = dFdx(vSheet);
  vec2 dy = dFdy(vSheet);
  vec2 qx = dFdx(q);
  vec2 qy = dFdy(q);
  float wave = mix(0.0008, 0.0034, uCoat.z);
  float h0 = -0.0032 * sheet.r;
  float w0 = texture2D(uGrunge, q * 0.55 + 0.7).r;
  vec2 dh = vec2(-0.0032 * texture2D(uSheet, vSheet + dx).r - h0, -0.0032 * texture2D(uSheet, vSheet + dy).r - h0);
  dh += wave * vec2(texture2D(uGrunge, (q + qx) * 0.55 + 0.7).r - w0, texture2D(uGrunge, (q + qy) * 0.55 + 0.7).r - w0);
  dh *= isPaint;
  vec3 px = dFdx(-vViewPosition);
  vec3 py = dFdy(-vViewPosition);
  vec3 r1 = cross(py, normal);
  vec3 r2 = cross(normal, px);
  float det = dot(px, r1);
  vec3 bent = abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2);
  float size = length(bent);
  if (size > 1e-12) normal = bent / size;
}
`;

function patchSkin(s: WebGLProgramParametersWithUniforms, own: JetUniforms): void {
  Object.assign(s.uniforms, own);
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>
attribute vec4 surf;
attribute vec3 mark;
varying vec4 vSurf;
varying vec3 vMark;
varying vec2 vSheet;
varying vec3 vRest;
varying vec3 vRestN;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
vSurf = surf;
vMark = mark;
vSheet = uv;
vRest = position;
vRestN = normal;`);
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
    .replace('#include <color_fragment>', FRAGMENT_COLOR)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(jetRough, 0.05, 1.0);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(jetMetal, 0.0, 1.0);')
    .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL)
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += jetGlow;')
    .replace('#include <aomap_fragment>', `
float shade = vSurf.w * (1.0 - 0.5 * sheet.r * isPaint);
reflectedLight.indirectDiffuse *= shade;
reflectedLight.indirectSpecular *= shade * mix(shade, 1.0, 0.3);
// tief im Innern kommt keine Sonne an
float sunny = smoothstep(0.35, 0.85, vSurf.w) * (1.0 - 0.3 * sheet.r * isPaint);
reflectedLight.directDiffuse *= sunny;
reflectedLight.directSpecular *= sunny;`);
}

/** Getönte Scheibe: Spiegelung in voller Stärke, Durchsicht nach Tönung */
function patchGlass(s: WebGLProgramParametersWithUniforms): void {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 surf;\nvarying float vTint;\nvarying float vHaze;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = surf.z;\nvHaze = step(0.95, surf.y);');
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vTint;\nvarying float vHaze;')
    .replace('#include <opaque_fragment>', `
// matt = Schleier hinter dem Propeller: spiegelt nicht
float rim = (1.0 - vHaze) * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
float cover = clamp(mix(vTint, 1.0, rim * 0.85), 0.0, 1.0);
gl_FragColor = vec4(totalSpecular * (1.0 - vHaze) + totalDiffuse * cover, cover);`)
    .replace('#include <premultiplied_alpha_fragment>', '');
}

export interface JetMaterials {
  skin: MeshStandardMaterial;
  glass: MeshStandardMaterial;
  uniforms: JetUniforms;
}
/** Freie Materialien: behalten ihr übersetztes Programm, geben aber alle Texturen ab */
const pool: JetMaterials[] = [];

export function takeMaterials(sheet: Texture, grunge: Texture, paint: JetPaint): JetMaterials {
  const set = pool.pop() ?? makeMaterials();
  const u = set.uniforms;
  u.uSheet.value = sheet;
  u.uGrunge.value = grunge;
  u.uHeat.value.set(0, 1, 0, 0);
  setPaint(u, paint);
  return set;
}
export function setPaint(u: JetUniforms, paint: JetPaint): void {
  u.uTop.value.setHex(paint.top);
  u.uSecond.value.setHex(paint.second);
  u.uBelly.value.setHex(paint.belly);
  u.uMark.value.setHex(paint.mark);
  u.uPrimer.value.setHex(paint.primer);
  u.uBare.value.setHex(paint.bare);
  u.uCamo.value.set(paint.camo[0], paint.camo[1], paint.camo[2], paint.soft);
  u.uCoat.value.set(paint.rough, paint.metal, paint.wear, paint.bareMetal);
}
export function giveMaterials(set: JetMaterials): void {
  set.uniforms.uSheet.value = null;
  set.uniforms.uGrunge.value = null;
  set.uniforms.uStencil.value = null;
  for (const spot of set.uniforms.uSpots.value) spot.set(1e6, 0, 1, 1);
  if (pool.length < 2) pool.push(set);
  else {
    set.skin.dispose();
    set.glass.dispose();
  }
}

/** weit weg vom Flugzeug: hier steht nichts */
const NOWHERE = () => new Vector4(1e6, 0, 1, 1);
function makeMaterials(): JetMaterials {
  const uniforms: JetUniforms = {
    uSheet: { value: null }, uGrunge: { value: null },
    uTop: { value: new Color() }, uSecond: { value: new Color() }, uBelly: { value: new Color() }, uMark: { value: new Color() },
    uPrimer: { value: new Color() }, uBare: { value: new Color() },
    uCamo: { value: new Vector4() }, uCoat: { value: new Vector4() }, uHeat: { value: new Vector4() },
    uStencil: { value: null }, uSpots: { value: [NOWHERE(), NOWHERE(), NOWHERE()] }, uInk: { value: new Color() }
  };
  const skin = new MeshStandardMaterial({ vertexColors: true });
  skin.name = 'jet';
  skin.onBeforeCompile = (s) => patchSkin(s, uniforms);
  skin.customProgramCacheKey = () => 'missile-forge-jet';
  const glass = new MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.045, transparent: true, depthWrite: false, envMapIntensity: 1.25 });
  glass.name = 'jet-glass';
  glass.premultipliedAlpha = true;
  glass.onBeforeCompile = patchGlass;
  glass.customProgramCacheKey = () => 'missile-forge-jet-glass';
  return { skin, glass, uniforms };
}
