/** Raketen: gemeinsame Oberfläche mit Blech, Nieten, Beschriftung, Lack und Schmutz */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, RGBAFormat, ShaderMaterial } from 'three';
import { flameMaterial } from './missile-engine.ts';
import { ATLAS_H, ATLAS_W, DECALS, GIRTH, HULL_V, random } from './missile-kit.ts';

/** Kachelbares Wolkenrauschen 0…1 */
export function clouds(size: number, freq: number, octaves: number, seed: number, gain = 0.5): Float32Array {
  const out = new Float32Array(size * size);
  const rnd = random(seed);
  let amp = 1;
  let sum = 0;
  for (let o = 0; o < octaves; o++, freq *= 2, amp *= gain) {
    sum += amp;
    const lattice = Float32Array.from({ length: freq * freq }, rnd);
    const row = new Float32Array(freq + 1);
    const step = freq / size;
    for (let y = 0; y < size; y++) {
      const fy = y * step;
      const y0 = Math.floor(fy);
      const ty = fy - y0;
      const sy = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
      const a = y0 * freq;
      const b = ((y0 + 1) % freq) * freq;
      for (let i = 0; i <= freq; i++) row[i] = lattice[a + (i % freq)]! * (1 - sy) + lattice[b + (i % freq)]! * sy;
      for (let x = 0; x < size; x++) {
        const fx = x * step;
        const x0 = Math.floor(fx);
        const tx = fx - x0;
        const sx = tx * tx * tx * (tx * (tx * 6 - 15) + 10);
        out[y * size + x]! += amp * (row[x0]! * (1 - sx) + row[x0 + 1]! * sx);
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i]! /= sum;
  return out;
}
function sheet(w: number, h: number, fill: string): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.fillStyle = fill;
  c.fillRect(0, 0, w, h);
  return c;
}
export function dataTexture(data: Uint8Array<ArrayBuffer>, w: number, h: number): DataTexture {
  const t = new DataTexture(data, w, h, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
/** R Wolken, G Kratzer, B feines Korn, A mittlere Flecken. Kachelt. */
function bakeGrunge(): DataTexture {
  const n = 512;
  const soft = clouds(n, 4, 5, 11, 0.55);
  const grain = clouds(n, 32, 3, 23, 0.7);
  const spots = clouds(n, 12, 3, 37);
  const c = sheet(n, n, '#000');
  const rnd = random(5);
  c.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const a = (rnd() < 0.7 ? Math.PI / 2 : 0) + (rnd() - 0.5) * 0.9;
    const l = 8 + rnd() ** 3 * 150;
    const x = rnd() * n;
    const y = rnd() * n;
    c.strokeStyle = `rgba(255,255,255,${0.15 + rnd() ** 2 * 0.75})`;
    c.lineWidth = 0.5 + rnd() * 0.8;
    for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) {
      c.beginPath();
      c.moveTo(x + ox, y + oy);
      c.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l);
      c.stroke();
    }
  }
  const scratch = c.getImageData(0, 0, n, n).data;
  const out = new Uint8Array(n * n * 4);
  const spread = (v: number, k: number) => Math.max(0, Math.min(255, (0.5 + (v - 0.5) * k) * 255));
  for (let i = 0; i < n * n; i++) {
    out[i * 4] = spread(soft[i]!, 2.1);
    out[i * 4 + 1] = scratch[i * 4]!;
    out[i * 4 + 2] = spread(grain[i]!, 1.9);
    out[i * 4 + 3] = spread(spots[i]!, 2);
  }
  return dataTexture(out, n, n);
}
/** Höhenbild + Zeichenbild → RG Normale, B Fuge (dunkel), A Farbe des Zeichens */
function bakeRelief(height: CanvasRenderingContext2D, marks: CanvasRenderingContext2D, wave: Float32Array | null, strength: number): DataTexture {
  const w = height.canvas.width;
  const h = height.canvas.height;
  const src = height.getImageData(0, 0, w, h).data;
  const ink = marks.getImageData(0, 0, w, h).data;
  const at = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) at[i] = src[i * 4]! / 255 + (wave ? wave[i]! : 0);
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const up = ((y + h - 1) % h) * w;
    const down = ((y + 1) % h) * w;
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const nx = (at[row + ((x + w - 1) % w)]! - at[row + ((x + 1) % w)]!) * strength;
      const ny = (at[up + x]! - at[down + x]!) * strength;
      const l = 127 / Math.sqrt(nx * nx + ny * ny + 1);
      const i = row + x;
      out[i * 4] = 128 + nx * l;
      out[i * 4 + 1] = 128 + ny * l;
      out[i * 4 + 2] = Math.max(0, 128 - src[i * 4]!) * 2;
      out[i * 4 + 3] = ink[i * 4]!;
    }
  }
  return dataTexture(out, w, h);
}
const GREY = '#808080';
function groove(c: CanvasRenderingContext2D, width: number, path: () => void): void {
  c.beginPath();
  path();
  c.strokeStyle = 'rgba(0,0,0,0.3)';
  c.lineWidth = width * 2.4;
  c.stroke();
  c.strokeStyle = '#1c1c1c';
  c.lineWidth = width;
  c.stroke();
}
function rivet(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.fillStyle = 'rgba(0,0,0,0.42)';
  c.beginPath();
  c.arc(x, y, r + 1, 0, 7);
  c.fill();
  c.fillStyle = '#a4a4a4';
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
}
function screw(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.fillStyle = '#404040';
  c.beginPath();
  c.arc(x, y, r + 1.2, 0, 7);
  c.fill();
  c.fillStyle = '#8c8c8c';
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
  c.strokeStyle = '#303030';
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(x - r * 0.7, y - r * 0.5);
  c.lineTo(x + r * 0.7, y + r * 0.5);
  c.stroke();
}
/** Blechhaut: u = Umfang, v = HULL_V Meter. Kachelt in beide Richtungen. */
function bakeHull(): DataTexture {
  const n = 1024;
  const c = sheet(n, n, GREY);
  const seamsV = [40, 552];
  const seamsU = [[0.14, 0.64], [0.36, 0.86]];
  for (const y of seamsV) {
    groove(c, 2.2, () => { c.moveTo(-9, y); c.lineTo(n + 9, y); });
    for (let x = 11; x < n; x += 21.333) {
      rivet(c, x, y - 13, 2.3);
      rivet(c, x, y + 13, 2.3);
    }
  }
  seamsU.forEach((list, k) => {
    const y0 = seamsV[k]!;
    const y1 = k ? n + seamsV[0]! : seamsV[1]!;
    for (const u of list) {
      const x = u * n;
      for (const o of k ? [0, -n] : [0]) {
        groove(c, 1.8, () => { c.moveTo(x, y0 + o); c.lineTo(x, y1 + o); });
        for (let y = y0 + 34; y < y1 - 26; y += 21) {
          rivet(c, x - 11, y + o, 2.1);
          rivet(c, x + 11, y + o, 2.1);
        }
      }
    }
  });
  // sanfte Dellen brechen die Spiegelung
  const wave = clouds(n, 7, 2, 71);
  for (let i = 0; i < wave.length; i++) wave[i]! *= 1.5;
  return bakeRelief(c, sheet(n, n, '#000'), wave, 1.6);
}
function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function bakeDecals(): DataTexture {
  const c = sheet(ATLAS_W, ATLAS_H, GREY);
  const k = sheet(ATLAS_W, ATLAS_H, '#000');
  const rnd = random(9);
  k.fillStyle = k.strokeStyle = '#fff';
  /** Zeilen wie Schrift, aber ohne lesbare Wörter */
  const script = (x: number, y: number, w: number, h: number, size: number) => {
    let cx = x;
    while (cx < x + w - size) {
      const l = size * (0.35 + rnd() * 0.5);
      if (rnd() > 0.16) {
        k.fillRect(cx, y, l * 0.32, h);
        if (rnd() > 0.35) k.fillRect(cx, y, l, h * 0.24);
        if (rnd() > 0.4) k.fillRect(cx, y + h * 0.76, l, h * 0.24);
        if (rnd() > 0.6) k.fillRect(cx + l * 0.68, y, l * 0.32, h);
      }
      cx += l + size * 0.22;
    }
  };
  {
    const [x, y, w, h] = DECALS.panel;
    groove(c, 3, () => roundRect(c, x + 14, y + 14, w - 28, h - 28, 18));
    for (let i = 0; i < 4; i++) for (const yy of [y + 29, y + h - 29]) screw(c, x + 32 + (i * (w - 64)) / 3, yy, 5);
    for (const xx of [x + 32, x + w - 32]) screw(c, xx, y + h / 2, 5);
    script(x + 62, y + 66, 120, 12, 13);
    script(x + 62, y + 88, 80, 12, 13);
  }
  {
    const [x, y, w, h] = DECALS.hatch;
    groove(c, 3, () => roundRect(c, x + 12, y + 12, w - 24, h - 24, 12));
    for (let i = 0; i < 7; i++) for (const yy of [y + 25, y + h - 25]) screw(c, x + 28 + (i * (w - 56)) / 6, yy, 4.4);
    groove(c, 2.4, () => roundRect(c, x + w - 118, y + 42, 72, 28, 8));
    script(x + 44, y + 48, 150, 14, 15);
  }
  {
    const [x, y, w] = DECALS.port;
    const m = w / 2;
    groove(c, 3, () => { c.moveTo(x + m + 38, y + m); c.arc(x + m, y + m, 38, 0, 7); });
    groove(c, 2, () => { c.moveTo(x + m + 20, y + m); c.arc(x + m, y + m, 20, 0, 7); });
    for (let i = 0; i < 8; i++) screw(c, x + m + Math.cos((i * Math.PI) / 4) * 29, y + m + Math.sin((i * Math.PI) / 4) * 29, 3.2);
  }
  {
    const [x, y, w] = DECALS.lines;
    script(x + 8, y + 6, w - 16, 22, 22);
    script(x + 8, y + 38, w * 0.6, 12, 12);
    script(x + 8, y + 58, w * 0.75, 12, 12);
  }
  {
    // geviertelter Kreis: Schwerpunkt
    const [x, y, w] = DECALS.center;
    const m = w / 2;
    k.lineWidth = 5;
    k.beginPath();
    k.arc(x + m, y + m, 40, 0, 7);
    k.stroke();
    for (const a of [0, Math.PI]) {
      k.beginPath();
      k.moveTo(x + m, y + m);
      k.arc(x + m, y + m, 40, a, a + Math.PI / 2);
      k.fill();
    }
  }
  {
    const [x, y, w, h] = DECALS.bars;
    for (let i = 0, cx = x + 8; cx < x + w - 14; i++) {
      const b = 3 + rnd() * 9;
      if (i % 2 === 0) k.fillRect(cx, y + 8, b, h - 16);
      cx += b;
    }
  }
  {
    const [x, y, w, h] = DECALS.arrow;
    k.fillRect(x + 50, y + h / 2 - 7, w - 62, 14);
    k.beginPath();
    k.moveTo(x + 8, y + h / 2);
    k.lineTo(x + 56, y + 8);
    k.lineTo(x + 56, y + h - 8);
    k.fill();
  }
  {
    const [x, y, w, h] = DECALS.chevrons;
    for (let i = 0; i < 9; i++) {
      const cx = x + 10 + i * 51;
      k.beginPath();
      k.moveTo(cx, y + 6);
      k.lineTo(cx + 25, y + 6);
      k.lineTo(Math.min(x + w - 4, cx + 49), y + h - 6);
      k.lineTo(cx + 24, y + h - 6);
      k.fill();
    }
  }
  {
    const [x, y, w, h] = DECALS.dashes;
    for (let i = 0; i < 12; i++) k.fillRect(x + 8 + i * ((w - 16) / 12), y + h / 2 - 5, 24, 10);
  }
  {
    const [x, y, w, h] = DECALS.navy;
    k.font = `800 ${h - 6}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
    k.textAlign = 'center';
    k.textBaseline = 'middle';
    k.fillText('U.S. NAVY', x + w / 2, y + h / 2 + 3, w - 16);
  }
  {
    // Stern im Kreis mit zwei Balken
    const [x, y, w, h] = DECALS.star;
    const [mx, my] = [x + w / 2, y + h / 2];
    k.fillRect(x + 4, my - 13, w - 8, 26);
    k.beginPath();
    k.arc(mx, my, 37, 0, 7);
    k.fill();
    k.fillStyle = '#000';
    k.fillRect(x + 9, my - 8, 32, 16);
    k.fillRect(x + w - 41, my - 8, 32, 16);
    k.beginPath();
    for (let i = 0; i < 10; i++) {
      // im Atlas liegt die Raketenspitze links: der Stern zeigt dorthin
      const a = Math.PI + (i * Math.PI) / 5;
      const r = i % 2 ? 13.5 : 35;
      k.lineTo(mx + r * Math.cos(a), my + r * Math.sin(a));
    }
    k.fill();
    k.fillStyle = '#fff';
  }
  {
    const [x, y, w, h] = DECALS.warn;
    k.lineWidth = 9;
    k.lineJoin = 'round';
    k.beginPath();
    k.moveTo(x + w / 2, y + 14);
    k.lineTo(x + w - 14, y + h - 18);
    k.lineTo(x + 14, y + h - 18);
    k.closePath();
    k.stroke();
    k.fillRect(x + w / 2 - 5, y + 44, 10, 26);
    k.fillRect(x + w / 2 - 5, y + 76, 10, 9);
  }
  {
    const [x, y, w, h] = DECALS.stop;
    k.fillRect(x + 6, y + 6, w - 12, 8);
    k.fillRect(x + 6, y + h - 14, w - 12, 8);
    script(x + 14, y + 20, w - 30, 9, 11);
  }
  {
    const [x, y, w] = DECALS.redbars;
    script(x + 8, y + 8, w - 16, 26, 26);
    script(x + 8, y + 46, w * 0.7, 14, 14);
  }
  return bakeRelief(c, k, null, 1.5);
}
// ───────────────────────────── Gemeinsame Bestände (gezählt) ─────────────────────────────

interface Shared {
  grunge: DataTexture;
  skin: MeshStandardMaterial;
  /** eine Flamme für alle Raketen, sonst würde bei jedem Abschuss neu übersetzt */
  flame: ShaderMaterial;
  free(): void;
}
let shared: Shared | null = null;
let users = 0;
function makeShared(): Shared {
  const grunge = bakeGrunge();
  const hull = bakeHull();
  const decals = bakeDecals();
  const skin = new MeshStandardMaterial({ vertexColors: true });
  skin.name = 'skin';
  skin.onBeforeCompile = (s) => {
    s.uniforms.uGrunge = { value: grunge };
    s.uniforms.uHull = { value: hull };
    s.uniforms.uDecal = { value: decals };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 decal;
attribute vec4 pbr;
attribute vec4 dye;
varying vec4 vDye;
varying vec2 vSkin;
varying vec2 vDecal;
varying vec4 vPbr;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vSkin = uv;
vDecal = decal;
vPbr = pbr;
vDye = vec4(dye.rgb * dye.rgb, dye.a * 255.0);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uGrunge;
uniform sampler2D uHull;
uniform sampler2D uDecal;
varying vec2 vSkin;
varying vec2 vDecal;
varying vec4 vPbr;
varying vec4 vDye;
// weiche Kante, ein Bildpunkt breit
float skEdge(float at, float x) {
  float w = max(fwidth(x), 0.0005);
  return clamp((x - at) / w + 0.5, 0.0, 1.0);
}
// Tangenten aus den Ableitungen, wie in three
mat3 skinFrame(vec3 p, vec3 n, vec2 q) {
  vec3 q0 = dFdx(p);
  vec3 q1 = dFdy(p);
  vec2 s0 = dFdx(q);
  vec2 s1 = dFdy(q);
  vec3 a = cross(q1, n);
  vec3 b = cross(n, q0);
  vec3 t = a * s0.x + b * s1.x;
  vec3 u = a * s0.y + b * s1.y;
  float d = max(dot(t, t), dot(u, u));
  float k = d == 0.0 ? 0.0 : inversesqrt(d);
  return mat3(t * k, u * k, n);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec4 skA = texture2D(uGrunge, vSkin * ${(2 / GIRTH).toFixed(5)});
vec4 skB = texture2D(uGrunge, vSkin * ${(1 / GIRTH).toFixed(5)} + vec2(0.0, 0.37));
vec4 skH = texture2D(uHull, vSkin * vec2(${(1 / GIRTH).toFixed(5)}, ${(1 / HULL_V).toFixed(5)}));
vec4 skD = texture2D(uDecal, vDecal);
float skHull = max(vPbr.w, 0.0);
float skOpen = 1.0 + min(vPbr.w, 0.0);
float skPaint = 1.0 - vPbr.x;
float skVary = smoothstep(0.08, 0.3, vPbr.y);
float skGroove = max(skH.b * skHull, skD.b);
float skNoise = skA.b * 0.6 + skB.a * 0.4;
// Lack: Kohlefaser, Tarnung, Streifen, Karo
float skWear = 1.0;
float skGloss = 0.0;
float skInk = smoothstep(0.27, 0.36, dot(diffuseColor.rgb, vec3(0.21, 0.72, 0.07)));
if (vDye.a > 0.5) {
  float skCode = floor(vDye.a + 0.5);
  float skCloth = step(3.5, skCode);
  skCode -= 4.0 * skCloth;
  if (skCloth > 0.5) {
    // Köper: Bündel laufen abwechselnd längs und quer
    vec2 q = vSkin * vec2(${(224 / GIRTH).toFixed(4)}, ${(224 / GIRTH).toFixed(4)});
    float over = step(0.5, fract((floor(q.x) + floor(q.y)) * 0.25));
    float bow = over > 0.5 ? fract(q.x) : fract(q.y);
    float seen = 1.0 - smoothstep(0.25, 0.9, fwidth(q.x) + fwidth(q.y));
    diffuseColor.rgb *= 1.0 + seen * ((over - 0.5) * 1.5 + (bow - 0.5) * (0.5 - bow) * 2.4);
    skWear = 0.35;
    skGloss = 1.0;
  }
  if (skCode > 0.5) {
    float skMix;
    vec3 skSecond = vDye.rgb;
    if (skCode < 1.5) {
      vec2 q = vSkin * ${(1 / GIRTH).toFixed(5)};
      float a = texture2D(uGrunge, q + vec2(0.0, 0.21)).r;
      float b = texture2D(uGrunge, q.xy + vec2(0.5, 0.63)).r;
      float bright = dot(diffuseColor.rgb, vec3(0.21, 0.72, 0.07));
      vec3 dark = bright > 0.05 ? diffuseColor.rgb * 0.36 : diffuseColor.rgb * 2.6 + 0.03;
      vec3 pale = bright > 0.3 ? diffuseColor.rgb * 0.62 : diffuseColor.rgb * 1.5 + 0.05;
      diffuseColor.rgb = mix(diffuseColor.rgb, pale, skEdge(0.6, b));
      skMix = skEdge(0.56, a);
      skSecond = dark;
    } else if (skCode < 2.5) {
      float t = abs(fract(vSkin.y / 0.36) - 0.5);
      skMix = 1.0 - skEdge(0.2, t);
    } else {
      vec2 q = vSkin * ${(6 / GIRTH).toFixed(5)};
      vec2 t = abs(fract(q) - 0.5) - 0.25;
      vec2 e = clamp(t / max(fwidth(q), 0.0005) + 0.5, 0.0, 1.0);
      skMix = mix(e.x, 1.0 - e.x, e.y);
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, skSecond, skMix);
    skInk = mix(skInk, smoothstep(0.27, 0.36, dot(skSecond, vec3(0.21, 0.72, 0.07))), skMix);
    skPaint = max(skPaint, skMix);
    skGloss *= 1.0 - skMix;
  }
}
// Schmutz, Zeichen, Kratzer, abgeriebene Kanten
diffuseColor.rgb *= mix(1.0, 0.74 + 0.5 * skB.r, skVary);
diffuseColor.rgb = mix(diffuseColor.rgb, vDecal.x > 0.75 && !(vColor.r > 0.2 && vColor.g < 0.04) ? vec3(0.27, 0.045, 0.03) : mix(vec3(0.44, 0.44, 0.40), vec3(0.035), skInk),
  skD.a * 0.9 * smoothstep(0.12, 0.42, skNoise));
float skChip = smoothstep(0.0, 0.14, vPbr.z - 0.42 - skNoise * 0.72);
float skBare = skPaint * skWear * max(skChip, skA.g * 0.34 * skVary);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.305, 0.31), skBare);
diffuseColor.rgb *= 1.0 - 0.72 * skGroove;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vPbr.y + skVary * ((skA.r - 0.5) * 0.2 + (skB.r - 0.5) * 0.24 + skGroove * 0.3);
roughnessFactor = clamp(mix(roughnessFactor, 0.36, skBare) - skGloss * 0.06, 0.045, 1.0);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(1.0 - skPaint, 1.0, skBare * 0.85);')
      .replace('#include <normal_fragment_maps>', `{
  vec2 k = (skH.rg * 2.0 - 1.004) * skHull + (skD.gr * 2.0 - 1.004);
  normal = normalize(skinFrame(-vViewPosition, normal, vSkin) * vec3(k, 1.0));
}`)
      .replace('#include <aomap_fragment>', `float skAo = (1.0 - 0.6 * skGroove) * skOpen;
reflectedLight.indirectDiffuse *= skAo;
reflectedLight.indirectSpecular *= skAo;
reflectedLight.directDiffuse *= mix(skAo, 1.0, 0.4);
reflectedLight.directSpecular *= skAo;`);
  };
  skin.customProgramCacheKey = () => 'missile-skin';
  const flame = flameMaterial(grunge);
  return {
    grunge, skin, flame,
    free() {
      // Prozessorseite bleibt; three lädt bei Bedarf wieder hoch
      for (const t of [grunge, hull, decals]) t.dispose();
      skin.dispose();
      flame.dispose();
    }
  };
}
/** Material mit Lack, Metall, Kratzern; braucht Geometrie aus dem Builder */
export function acquireSkin(): { material: MeshStandardMaterial; flame: ShaderMaterial; grunge: DataTexture; release(): void } {
  shared ??= makeShared();
  users++;
  let held = true;
  const s = shared;
  return {
    material: s.skin,
    flame: s.flame,
    grunge: s.grunge,
    release() {
      if (!held) return;
      held = false;
      if (--users === 0) s.free();
    }
  };
}
