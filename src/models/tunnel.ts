/**
 * Windkanal in der Werkstatt: Düse links, Fänger rechts, ein Rechen bläst Rauchfäden in den Wind.
 * Jeder Faden besteht aus Punkten, die mit der Strömung treiben; schwingt die Rakete, wandern die Wellen mit dem Wind davon.
 * Die Strömung ist eine einfache Rechnung um einen schlanken Körper: Quellen entlang der Achse und ein Zylinder quer dazu.
 */
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial,
  PlaneGeometry, ShaderMaterial, Vector2, type Object3D
} from 'three';
import { SOUND, STOP } from '../core/tunnel.ts';

/** Umriss der Rakete, gemessen vom Gelenk nach hinten in Schritten von step */
export interface Outline {
  from: number;
  step: number;
  /** Halbmesser des Rumpfs und Rand oben und unten, samt Seitenstapeln */
  core: Float32Array;
  top: Float32Array;
  low: Float32Array;
  /** wie stark die Luft hier verwirbelt, und bis zu welchem Abstand von der Achse */
  rough: Float32Array;
  reach: Float32Array;
}
export const newOutline = (from: number, to: number, step = 0.1): Outline => {
  const n = Math.max(2, Math.ceil((to - from) / step) + 1);
  const row = () => new Float32Array(n);
  return { from, step, core: row(), top: row(), low: row(), rough: row(), reach: row() };
};
export interface Wind {
  /** m/s */
  speed: number;
  /** Nase hoch = plus */
  angle: number;
  /** Achse der Rakete über dem Gelenk */
  x: number; y: number;
  /** Höhe der Mitte des Luftstroms und halbe Breite des freien Bilds */
  mid: number; half: number;
  /** Abstand der Raketenenden vom Gelenk, für den Winkelbogen */
  arc: number;
}
export interface Tunnel {
  readonly root: Group;
  shape(o: Outline): void;
  update(dt: number, w: Wind): void;
  /** Fäden löschen, neu anfangen */
  clear(): void;
  dispose(): void;
}

/** Fäden: Höhe über der Mitte und Tiefe (vorn = plus) */
const LINES: readonly (readonly [number, number])[] = [
  ...[-1.22, -1.0, -0.8, -0.62, -0.46, -0.32, -0.2, -0.09, 0.02, 0.13, 0.24, 0.36, 0.5, 0.66, 0.84, 1.04, 1.26].map((y) => [y, 0] as const),
  ...[-0.42, -0.16, 0.1, 0.36].map((y) => [y, 0.34] as const)
];
const N = LINES.length;
const M = 132;
const PI = Math.PI;

const SMOKE_VERTEX = /* glsl */ `
attribute vec4 aLook;
varying vec4 vLook;
varying float vHigh;
void main() {
  vLook = aLook;
  vHigh = position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SMOKE_FRAGMENT = /* glsl */ `
uniform float uLight;
varying vec4 vLook; // quer, längs in m, wirbelig, dicht
varying float vHigh;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float q = vLook.x;
  float edge = 1.0 - q * q;
  edge *= edge;
  float w = vLook.z;
  float veil = noise(vec2(vLook.y * 5.0, q * 1.4 + 7.0)) * 0.6 + noise(vec2(vLook.y * 13.0, q * 2.8)) * 0.4;
  float a = vLook.w * edge * mix(0.86 + 0.28 * veil, smoothstep(0.22, 0.78, veil) * 1.25, w);
  vec3 c = vec3(0.78, 0.85, 0.9) * uLight * (0.82 + 0.18 * edge);
  gl_FragColor = vec4(c * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const ARC_FRAGMENT = /* glsl */ `
uniform float uArc;
uniform float uAngle;
varying vec2 vP;
void main() {
  float r = length(vP);
  // links ist oben positiv, rechts zeigt das Heck nach unten: beide Seiten lesen denselben Winkel
  float a = vP.x < 0.0 ? atan(vP.y, -vP.x) : atan(-vP.y, vP.x);
  float px = fwidth(r);
  float deg = degrees(a);
  float inside = smoothstep(${(STOP * 180 / PI + 0.6).toFixed(1)}, ${(STOP * 180 / PI).toFixed(1)}, abs(deg));
  float line = smoothstep(px * 1.6, 0.0, abs(r - uArc)) * 0.8;
  float five = abs(fract(deg / 5.0 + 0.5) - 0.5) * 5.0;
  float ten = abs(fract(deg / 10.0 + 0.5) - 0.5) * 10.0;
  float zero = abs(deg);
  float wide = degrees(px / r);
  float marks = smoothstep(wide * 1.5, 0.0, five) * step(uArc, r) * step(r, uArc + 0.05) * 0.7;
  marks = max(marks, smoothstep(wide * 1.6, 0.0, ten) * step(uArc, r) * step(r, uArc + 0.1));
  marks = max(marks, smoothstep(wide * 2.4, 0.0, zero) * step(uArc - 0.05, r) * step(r, uArc + 0.16));
  float stop = smoothstep(wide * 2.6, 0.0, abs(abs(deg) - ${(STOP * 180 / PI).toFixed(1)})) * step(uArc - 0.1, r) * step(r, uArc + 0.18);
  vec3 c = vec3(0.62, 0.74, 0.82) * max(line, marks) * inside * 0.34;
  c += vec3(0.95, 0.42, 0.2) * stop * 0.7;
  // wohin sie gerade zeigt
  float off = abs(deg - degrees(uAngle));
  float tip = uArc + 0.03 + off * 0.022;
  c += vec3(1.0, 0.72, 0.3) * smoothstep(px, 0.0, tip - r) * step(r, uArc + 0.15) * 0.95;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Stosswellen wie auf einem Schlierenbild: an der Spitze, am Heck schwächer; vor einer stumpfen Stirn steht sie ab und krümmt sich */
const SHOCK_FRAGMENT = /* glsl */ `
uniform float uMach;
uniform float uBlunt;
uniform vec2 uTip;
uniform vec2 uTail;
uniform float uMid;
varying vec2 vP;
float shock(vec2 from, float bend, float gap) {
  float t = 1.0 / sqrt(max(uMach * uMach - 1.0, 0.004));
  vec2 p = vP - from;
  float s = sqrt(bend * bend + (p.y / t) * (p.y / t));
  float f = (p.x + gap + bend - s) * t / sqrt(1.0 + t * t);
  float px = fwidth(f);
  float line = smoothstep(px * 2.2 + 0.006, 0.0, abs(f));
  float glow = step(0.0, f) * exp(-f * 9.0) * 0.32;
  return (line + glow) * exp(-abs(p.y) * 0.55);
}
void main() {
  float on = smoothstep(1.0, 1.12, uMach) * smoothstep(1.52, 0.9, abs(vP.y - uMid));
  float a = shock(uTip, 0.012 + 0.3 * uBlunt, 0.01 + 0.1 * uBlunt) * 0.5 + shock(uTail, 0.03, 0.0) * 0.26;
  gl_FragColor = vec4(vec3(0.74, 0.84, 0.92) * a * on, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createTunnel(): Tunnel {
  const root = new Group();
  root.name = 'tunnel';
  const trash: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T): T => { trash.push(x); return x; };
  const add = <T extends Object3D>(x: T): T => { root.add(x); return x; };

  // ───────────── Düse, Fänger, Rechen ─────────────
  const paint = own(new MeshStandardMaterial({ color: 0x3f4a49, roughness: 0.55, metalness: 0.35 }));
  const dark = own(new MeshStandardMaterial({ color: 0x15191b, roughness: 0.7, metalness: 0.3 }));
  const brass = own(new MeshStandardMaterial({ color: 0xa88a4a, roughness: 0.35, metalness: 0.9 }));
  const solid = (g: BufferGeometry, m: MeshStandardMaterial): Mesh => {
    const mesh = new Mesh(own(g), m);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  /** Mündung: Halbmesser über die Länge, Achse in x; way = in welche Richtung das Rohr wegführt */
  const mouth = (way: -1 | 1, flare: number): Group => {
    const g = new Group();
    const points = [[1.5, 0], [1.56 + flare * 0.5, 0.0], [1.6 + flare, -0.05], [1.62 + flare, 0.02], [1.6 + flare * 0.7, 0.12], [1.63, 0.5], [1.63, 2.6]] as const;
    const shell = solid(new LatheGeometry(points.map(([r, l]) => new Vector2(r, l)), 72), paint);
    const inside = solid(new LatheGeometry([[1.5, 0], [1.46, 0.5], [1.42, 2.6]].map(([r, l]) => new Vector2(r, l)).reverse(), 72), dark);
    for (const m of [shell, inside]) { m.rotation.z = way < 0 ? PI / 2 : -PI / 2; g.add(m); }
    // Spanten und Füsse
    for (const l of [0.55, 1.5]) {
      const rib = solid(new CylinderGeometry(1.69, 1.69, 0.07, 72, 1, true), paint);
      rib.rotation.z = PI / 2;
      rib.position.x = way * l;
      g.add(rib);
    }
    const foot = solid(new BoxGeometry(0.34, 3, 1.9), dark);
    foot.position.set(way * 1.0, -2.95, 0);
    g.add(foot);
    return add(g);
  };
  const nozzle = mouth(-1, 0.02);
  const collector = mouth(1, 0.22);
  // Rechen: ein flaches Profil mit einem Röhrchen je Faden
  const rake = add(new Group());
  const strut = solid(new CylinderGeometry(0.052, 0.052, 1, 24), paint);
  strut.scale.z = 0.42;
  const tubes = new InstancedMesh(own(new CylinderGeometry(0.009, 0.011, 0.16, 10).rotateZ(PI / 2)), brass, N);
  const arms = new InstancedMesh(own(new CylinderGeometry(0.012, 0.012, 0.34, 8).rotateX(PI / 2)), paint, N);
  const m4 = new Matrix4();
  LINES.forEach(([y, z], i) => {
    tubes.setMatrixAt(i, m4.makeTranslation(0.1, y, z));
    arms.setMatrixAt(i, z ? m4.makeTranslation(0.02, y, z / 2) : m4.makeScale(0, 0, 0));
  });
  tubes.frustumCulled = arms.frustumCulled = false;
  rake.add(strut, tubes, arms);

  // ───────────── Winkelbogen hinter der Rakete ─────────────
  const arcSkin = own(new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uArc: { value: 2 }, uAngle: { value: 0 } },
    vertexShader: 'varying vec2 vP;\nvoid main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: ARC_FRAGMENT
  }));
  const arc = add(new Mesh(own(new PlaneGeometry(2, 2)), arcSkin));
  arc.renderOrder = 1;

  const shockSkin = own(new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uMach: { value: 0 }, uBlunt: { value: 0 }, uTip: { value: new Vector2() }, uTail: { value: new Vector2() }, uMid: { value: 0 } },
    vertexShader: 'varying vec2 vP;\nvoid main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: SHOCK_FRAGMENT
  }));
  const shock = add(new Mesh(own(new PlaneGeometry(1, 1)), shockSkin));
  shock.renderOrder = 2;

  // ───────────── Rauch ─────────────
  const pos = new Float32Array(N * M * 2 * 3);
  const look = new Float32Array(N * M * 2 * 4);
  const index: number[] = [];
  for (let f = 0; f < N; f++) for (let i = 0; i < M - 1; i++) {
    const a = (f * M + i) * 2;
    index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const smoke = own(new BufferGeometry());
  smoke.setIndex(index);
  const aPos = new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage);
  const aLook = new BufferAttribute(look, 4).setUsage(DynamicDrawUsage);
  smoke.setAttribute('position', aPos);
  smoke.setAttribute('aLook', aLook);
  const haze = own(new ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, uniforms: { uLight: { value: 0.62 } }, vertexShader: SMOKE_VERTEX, fragmentShader: SMOKE_FRAGMENT }));
  const cloud = add(new Mesh(smoke, haze));
  cloud.frustumCulled = false;
  cloud.renderOrder = 5;

  // je Punkt: Ort, Verwirbelung, Alter in Metern Weg
  const X = new Float32Array(N * M);
  const Y = new Float32Array(N * M);
  const Z = new Float32Array(N * M);
  const W = new Float32Array(N * M);
  const A = new Float32Array(N * M);
  /** Punkte je Faden, die schon geblasen sind */
  let filled = 0;
  let owed = 0;
  let born = 0;
  let time = 0;
  let shape = newOutline(-1, 1);
  let lastAngle = 0;
  /** 0 = spitz … 1 = flache Stirn */
  let blunt = 0;

  const at = (row: Float32Array, k: number): number => {
    if (k <= 0) return row[0]!;
    const i = Math.floor(k);
    if (i >= row.length - 1) return row[row.length - 1]!;
    return row[i]! + (row[i + 1]! - row[i]!) * (k - i);
  };

  /** Quellen: wo der Rumpf dicker wird, drängt er die Luft weg; hinten bleibt ein Nachlauf */
  const sources: { s: number; q: number; off: number; x: number; y: number }[] = [];
  /** Quellen an ihren Platz in der Luft */
  const settle = (c: number, sn: number) => {
    for (const q of sources) {
      q.x = c * q.s + sn * q.off;
      q.y = c * q.off - sn * q.s;
    }
  };
  const v = { x: 0, y: 0, z: 0, wild: 0 };
  /** Luft an einem Punkt, relativ zum Gelenk; Tempo weit weg = 1 */
  function flow(x: number, y: number, z: number, c: number, sn: number): void {
    // Achse nach hinten (c, -sn), oben der Rakete (sn, c)
    let vx = 1;
    let vy = 0;
    let vz = 0;
    for (let i = 0; i < sources.length; i++) {
      const { q, x: sx, y: sy } = sources[i]!;
      const dx = x - sx;
      const dy = y - sy;
      const d2 = dx * dx + dy * dy + z * z + 0.012;
      const k = (q * c) / (d2 * Math.sqrt(d2));
      vx += dx * k;
      vy += dy * k;
      vz += z * k;
    }
    const s = x * c - y * sn;
    const up = x * sn + y * c;
    const k = (s - shape.from) / shape.step;
    const last = shape.core.length - 1;
    const core = at(shape.core, k);
    const top = at(shape.top, k);
    const low = at(shape.low, k);
    const mid = (top - low) / 2;
    const rad = Math.max(core, (top + low) / 2);
    const u = up - mid;
    const r2 = Math.max(rad * rad * 0.6, u * u + z * z);
    // über die Enden hinaus läuft der Zylinder aus
    const past = k < 0 ? -k * shape.step : k > last ? (k - last) * shape.step : 0;
    const fade = Math.exp(-(past * past) / (rad * rad * 1.4 + 0.004));
    // Querwind, in Richtung oben der Rakete
    const cross = sn;
    const lee = u * cross > 0 ? 0.45 : 1;
    const g = ((rad * rad) / r2) * fade * lee;
    const nu = u / Math.sqrt(r2);
    const nz = z / Math.sqrt(r2);
    const du = g * cross * (1 - 2 * nu * nu);
    vx += du * sn;
    vy += du * c;
    vz += g * cross * -2 * nu * nz;
    // hinter tragenden Flächen fliesst die Luft schräg weiter
    if (k > last * 0.5) {
      const down = 0.5 * cross * Math.exp(-(u * u + z * z) / 0.5) * Math.min(1, (k - last * 0.5) / (last * 0.5)) * Math.exp(-past * 0.35);
      vx -= down * sn;
      vy -= down * c;
    }
    // Wirbel: an rauen Stellen, im Nachlauf und auf der abgewandten Seite
    const r = Math.sqrt(u * u + z * z);
    const near = Math.exp(-Math.max(0, r - rad) * 9);
    const wide = at(shape.reach, k);
    const slant = Math.max(0, Math.abs(cross) - 0.2);
    let wild = past ? 0 : at(shape.rough, k) * (r < wide ? 1 : Math.exp(-(r - wide) * 10));
    if (k > last) wild = (0.9 * near + slant * 2) * Math.exp(-past * 1.2);
    else if (!past && lee < 1) wild += slant * 4.5 * near;
    v.x = vx;
    v.y = vy;
    v.z = vz;
    v.wild = wild;
  }
  /** Punkt, der in den Rumpf geraten ist, wieder an die Oberfläche setzen */
  function outside(i: number, ox: number, oy: number, c: number, sn: number): void {
    const x = X[i]! - ox;
    const y = Y[i]! - oy;
    const z = Z[i]!;
    const s = x * c - y * sn;
    const k = (s - shape.from) / shape.step;
    if (k < 0 || k > shape.core.length - 1) return;
    const up = x * sn + y * c;
    const flat = Math.abs(z) < 0.2;
    const lim = (up > 0 ? (flat ? at(shape.top, k) : at(shape.core, k)) : flat ? at(shape.low, k) : at(shape.core, k)) + 0.014;
    const r = Math.hypot(up, z);
    if (r >= lim) return;
    const f = r > 1e-3 ? lim / r : 0;
    const nu = f ? up * f : (i % 2 ? lim : -lim);
    const nz = z * f;
    X[i] = ox + c * s + sn * nu;
    Y[i] = oy - sn * s + c * nu;
    Z[i] = nz;
  }

  const clear = () => { filled = 0; owed = 0; };
  return {
    root,
    shape(o) {
      shape = o;
      sources.length = 0;
      blunt = Math.min(1, Math.max(0, (o.core[1]! / Math.max(0.05, ...o.core) - 0.3) / 0.6));
      const n = o.core.length;
      const area = (i: number) => (i < 0 || i >= n ? 0 : (Math.max(o.core[i]!, (o.top[i]! + o.low[i]!) / 2)) ** 2);
      let grow = 0;
      for (let i = 0; i <= n; i++) {
        // kleine Stufen sammeln: weniger Quellen, gleiches Bild
        grow += area(i) - area(i - 1);
        if (Math.abs(grow) < (i === n ? 1e-5 : 1.5e-3)) continue;
        sources.push({ s: o.from + (i - 0.5) * o.step, q: (grow / 4) * (grow < 0 ? 0.5 : 1.15), off: (at(o.top, i) - at(o.low, i)) / 2, x: 0, y: 0 });
        grow = 0;
      }
    },
    update(dt, w) {
      time += dt;
      const start = w.x - w.half + 0.24;
      const long = w.half * 2 + 0.5;
      const gap = long / (M - 1);
      const V = 0.5 + w.speed * 0.0175;
      const calm = Math.min(1, w.speed / 40);
      nozzle.position.set(w.x - w.half - 0.16, w.mid, 0);
      collector.position.set(w.x + w.half + 0.1, w.mid, 0);
      rake.position.set(start - 0.18, w.mid, 0);
      const tall = w.mid + 1.42;
      strut.scale.y = tall;
      strut.position.y = tall / 2 - w.mid;
      arc.position.set(w.x, w.y, -0.42);
      const size = w.arc + 0.6;
      arc.scale.set(size, size, 1);
      arcSkin.uniforms.uArc!.value = w.arc;
      arcSkin.uniforms.uAngle!.value = w.angle;
      const mach = w.speed / SOUND;
      shock.visible = mach > 1;
      if (shock.visible) {
        shock.position.set(w.x, w.mid, -0.02);
        shock.scale.set(w.half * 2, 3.1, 1);
        const u = shockSkin.uniforms;
        const [cn, sa] = [Math.cos(w.angle), Math.sin(w.angle)];
        const back = shape.from + (shape.core.length - 1) * shape.step;
        u.uMach!.value = mach;
        u.uBlunt!.value = blunt;
        u.uMid!.value = w.mid;
        (u.uTip!.value as Vector2).set(w.x + cn * shape.from, w.y - sa * shape.from);
        (u.uTail!.value as Vector2).set(w.x + cn * back, w.y - sa * back);
      }
      cloud.visible = w.speed > 1 || filled > 1;
      if (!cloud.visible) return;
      const steps = Math.min(5, Math.max(1, Math.ceil((V * dt) / 0.1)));
      const h = dt / steps;
      for (let k = 0; k < steps; k++) {
        // die Rakete schwenkt auch zwischen zwei Bildern
        const angle = lastAngle + ((w.angle - lastAngle) * (k + 1)) / steps;
        const [c, sn] = [Math.cos(angle), Math.sin(angle)];
        settle(c, sn);
        // neue Punkte an den Röhrchen, solange der Wind bläst
        owed += (V * h) / gap;
        while (owed >= 1) {
          owed -= 1;
          born++;
          filled = Math.min(M, filled + 1);
          for (let f = 0; f < N; f++) {
            const a = f * M;
            for (const row of [X, Y, Z, W, A]) row.copyWithin(a + 1, a, a + M - 1);
            X[a] = start + owed * gap;
            Y[a] = w.mid + LINES[f]![0];
            Z[a] = LINES[f]![1];
            W[a] = 0;
            A[a] = 0;
          }
        }
        for (let f = 0; f < N; f++) for (let j = 0; j < filled; j++) {
          const i = f * M + j;
          const x = X[i]!;
          if (x > start + long + 1) continue;
          flow(x - w.x, Y[i]! - w.y, Z[i]!, c, sn);
          const wild = W[i]!;
          // Wirbelstrasse: rollt mit dem Wind davon, über und unter der Rakete versetzt
          const roll = 7.5 * (x - 0.8 * V * time) + f * 0.35;
          const fine = 17 * (x - 0.7 * V * time) + Y[i]! * 11 + f;
          const kick = wild * wild * V;
          X[i] = x + (v.x * V + kick * 0.3 * Math.cos(fine)) * h;
          Y[i] = Y[i]! + (v.y * V + kick * (0.2 * Math.sin(roll) + 0.26 * Math.sin(fine))) * h;
          Z[i] = Z[i]! + (v.z * V + kick * 0.25 * Math.cos(roll * 1.3)) * h;
          W[i] = Math.min(1, wild + (v.wild * 2.4 * calm - wild * 0.1) * V * h);
          A[i] = A[i]! + V * h;
          outside(i, w.x, w.y, c, sn);
        }
        // Rauch verschmiert: scharfe Knicke glätten sich
        const soft = Math.min(0.34, 9 * h);
        for (let f = 0; f < N; f++) for (let j = 1; j < filled - 1; j++) {
          const i = f * M + j;
          Y[i] = Y[i]! + ((Y[i - 1]! + Y[i + 1]!) / 2 - Y[i]!) * soft;
          X[i] = X[i]! + ((X[i - 1]! + X[i + 1]!) / 2 - X[i]!) * soft * W[i]!;
        }
      }
      lastAngle = w.angle;
      // Bänder daraus machen
      for (let f = 0; f < N; f++) {
        const front = LINES[f]![1] ? 0.55 : 1;
        for (let j = 0; j < M; j++) {
          const i = f * M + Math.min(j, Math.max(0, filled - 1));
          const a = f * M + Math.max(0, Math.min(j, filled - 1) - 1);
          const b = f * M + Math.min(Math.max(0, filled - 1), j + 1);
          const tx = X[a]! - X[b]!;
          const ty = Y[a]! - Y[b]!;
          const l = Math.hypot(tx, ty) || 1;
          const wild = W[i]!;
          const age = A[i]!;
          const thick = 0.0105 + 0.0016 * age + 0.095 * wild * wild;
          const out = (start + long - X[i]!) / 0.9;
          const dense = (j < filled ? 1 : 0) * front * Math.min(1, Math.max(0, out)) * (0.78 / (1 + 2.6 * wild * wild + 0.05 * age)) * Math.min(1, age / 0.05 + 0.4);
          for (const side of [0, 1]) {
            const p = (f * M + j) * 2 + side;
            const o = side ? thick : -thick;
            pos[p * 3] = X[i]! - (ty / l) * o;
            pos[p * 3 + 1] = Y[i]! + (tx / l) * o;
            pos[p * 3 + 2] = Z[i]!;
            look[p * 4] = side ? 1 : -1;
            look[p * 4 + 1] = (born - j) * gap + f * 3.7;
            look[p * 4 + 2] = wild;
            look[p * 4 + 3] = dense;
          }
        }
      }
      aPos.needsUpdate = aLook.needsUpdate = true;
    },
    clear,
    dispose() {
      for (const x of trash) x.dispose();
      tubes.dispose();
      arms.dispose();
      root.clear();
    }
  };
}
