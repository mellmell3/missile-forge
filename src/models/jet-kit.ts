/**
 * Baukasten für die Flugzeuge. Masse in Metern, s = Abstand von der Nase nach hinten (wird zu +Z),
 * x = rechts, y = oben. Alle Flächen landen in einer einzigen Geometrie; bewegliche Teile hängen
 * über «bone» an je einem starren Knochen.
 */
import { BufferAttribute, BufferGeometry, Color, Matrix4, Sphere, Vector3 } from 'three';

export type V = readonly [number, number, number];

/** Oberfläche: Farbe (linear), Metall, Rauheit, Anteil Tarnlack (1 = Farbe kommt aus dem Lack des Flugzeugs) */
export interface Look { c: V; m: number; r: number; p: number }
const tmpColor = new Color();
export function look(hex: number, m: number, r: number, p = 0): Look {
  tmpColor.setHex(hex);
  return { c: [tmpColor.r, tmpColor.g, tmpColor.b], m, r, p };
}
export const PAINT: Look = { c: [1, 1, 1], m: 0, r: 0.55, p: 1 };
export const ALU = look(0xb4b6b8, 1, 0.42);
export const STEEL = look(0x85888b, 1, 0.42);
export const IRON = look(0x4c4e51, 1, 0.5);
export const DARK = look(0x1c1e20, 0, 0.7);
export const BLACK = look(0x0b0c0d, 0, 0.85);
export const SOOT = look(0x1a1817, 0.4, 0.8);

/** Anlassfarben von heissem Blech: 0 grau, 0.35 strohgelb, 0.6 purpur, 1 blau */
export function heat(t: number, r = 0.4): Look {
  const stops: readonly V[] = [[0.42, 0.41, 0.39], [0.44, 0.34, 0.22], [0.27, 0.17, 0.15], [0.15, 0.15, 0.22]];
  const x = Math.min(2.999, Math.max(0, t * 3));
  const i = Math.floor(x);
  const k = x - i;
  const [a, b] = [stops[i]!, stops[i + 1]!];
  return { c: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], m: 1, r, p: 0 };
}

/** Dunkles Düsenblech, zum Ende hin angelaufen */
export function burnt(t: number, r = 0.46): Look {
  const h = heat(0.3 + 0.65 * t, r);
  const k = 0.3 + 0.3 * t;
  const [a, b, c] = [mix(0.14, h.c[0], k), mix(0.135, h.c[1], k), mix(0.13, h.c[2], k)];
  return { ...h, c: [a, b, c] };
}

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Weiche Kurven ohne Überschwingen durch Stützstellen [s, Wert, Wert …] */
export function table(rows: readonly (readonly number[])[]): (s: number) => readonly number[] {
  const n = rows.length;
  const width = rows[0]!.length - 1;
  const slope = rows.map(() => new Array<number>(width).fill(0));
  for (let k = 0; k < width; k++) {
    const d = (i: number) => (rows[i + 1]![k + 1]! - rows[i]![k + 1]!) / (rows[i + 1]![0]! - rows[i]![0]!);
    for (let i = 0; i < n; i++) {
      if (i === 0) slope[i]![k] = d(0);
      else if (i === n - 1) slope[i]![k] = d(n - 2);
      else {
        const [a, b] = [d(i - 1), d(i)];
        const [h0, h1] = [rows[i]![0]! - rows[i - 1]![0]!, rows[i + 1]![0]! - rows[i]![0]!];
        slope[i]![k] = a * b <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b);
      }
    }
  }
  let last = NaN;
  const out = new Array<number>(width).fill(0);
  return (s) => {
    if (s === last) return out;
    last = s;
    const x = clamp(s, rows[0]![0]!, rows[n - 1]![0]!);
    let i = 0;
    while (i < n - 2 && x > rows[i + 1]![0]!) i++;
    const [p, q] = [rows[i]!, rows[i + 1]!];
    const h = q[0]! - p[0]!;
    const t = (x - p[0]!) / h;
    const u = 1 - t;
    for (let k = 0; k < width; k++) {
      out[k] = (1 + 2 * t) * u * u * p[k + 1]! + t * u * u * h * slope[i]![k]! + t * t * (3 - 2 * t) * q[k + 1]! - t * t * u * h * slope[i + 1]![k]!;
    }
    return out;
  };
}
export const curve = (rows: readonly (readonly [number, number])[]): ((s: number) => number) => {
  const f = table(rows);
  return (s) => f(s)[0]!;
};
/** Geraden zwischen den Stützstellen */
export const line = (rows: readonly (readonly [number, number])[]) => (x: number): number => {
  let i = 0;
  while (i < rows.length - 2 && x > rows[i + 1]![0]) i++;
  const [p, q] = [rows[i]!, rows[i + 1]!];
  return p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]);
};

// ───────────────────────────── Rumpf: Querschnitte in Polarform ─────────────────────────────

/** Abstand der Haut von der Achse, Richtung (cos, sin), an der Stelle s; cy = Höhe der Achse */
export interface Shape { cy(s: number): number; r(c: number, sn: number, s: number): number }

/** Superellipse mit eigener Höhe oben/unten; n = 2 rund, 4 und mehr kastig */
export function oval(c: number, sn: number, w: number, up: number, down: number, nUp: number, nDown = nUp): number {
  if (w < 1e-6) return 0;
  const h = sn >= 0 ? up : down;
  const n = sn >= 0 ? nUp : nDown;
  return (Math.pow(Math.abs(c) / w, n) + Math.pow(Math.abs(sn) / h, n)) ** (-1 / n);
}
/** Kreis (Ellipse) neben der Achse: hinterer Schnittpunkt des Strahls, 0 = verfehlt */
export function beside(c: number, sn: number, x: number, y: number, a: number, b: number): number {
  const px = Math.abs(c);
  const A = (px * px) / (a * a) + (sn * sn) / (b * b);
  const B = (px * x) / (a * a) + (sn * y) / (b * b);
  const C = (x * x) / (a * a) + (y * y) / (b * b) - 1;
  const d = B * B - A * C;
  return d <= 0 ? 0 : Math.max(0, (B + Math.sqrt(d)) / A);
}
/** Vereinigung mit Hohlkehle der Breite k */
export function join(a: number, b: number, k: number): number {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}
/** Schnitt mit gerundeter Kante */
export const cut = (a: number, b: number, k: number): number => -join(-a, -b, k);

/** Halbe Rumpfbreite auf der Höhe y */
export function sideX(b: Shape, y: number, s: number): number {
  const dy = y - b.cy(s);
  let lo = 0;
  let hi = Math.PI / 2;
  const g = Math.sign(dy) || 1;
  for (let i = 0; i < 22; i++) {
    const a = (lo + hi) / 2;
    if (b.r(Math.cos(a), g * Math.sin(a), s) * Math.sin(a) < Math.abs(dy)) lo = a;
    else hi = a;
  }
  return b.r(Math.cos(lo), g * Math.sin(lo), s) * Math.cos(lo);
}
/** Winkel, bei dem die Haut den seitlichen Abstand x hat (oben oder unten) */
export function angleAt(b: Shape, x: number, s: number, up = 1): number {
  let lo = 0;
  let hi = Math.PI / 2;
  for (let i = 0; i < 24; i++) {
    const a = (lo + hi) / 2;
    if (b.r(Math.cos(a), up * Math.sin(a), s) * Math.cos(a) > x) lo = a;
    else hi = a;
  }
  return (lo + hi) / 2;
}
export function skinY(b: Shape, x: number, s: number, up = 1): number {
  const a = angleAt(b, Math.abs(x), s, up);
  return b.cy(s) + up * b.r(Math.cos(a), up * Math.sin(a), s) * Math.sin(a);
}

/** Stützstellen von a bis b mit höchstens «step» Abstand, durch alle Knoten */
export function steps(knots: readonly number[], step: number): number[] {
  const k = [...new Set(knots)].sort((p, q) => p - q);
  const out: number[] = [k[0]!];
  for (let i = 1; i < k.length; i++) {
    const n = Math.max(1, Math.ceil((k[i]! - k[i - 1]!) / step - 1e-6));
    for (let j = 1; j <= n; j++) out.push(mix(k[i - 1]!, k[i]!, j / n));
  }
  return out;
}

// ───────────────────────────── Flächensammler ─────────────────────────────

const CAP = 52000;

/** Eigenschaften eines Punktes; wird für jeden Punkt neu auf die Vorgaben gesetzt */
export interface Point {
  u: number; v: number;
  look: Look;
  /** Verschattung 0…1 */
  ao: number;
  /** Abrieb an Kanten 0…1 */
  edge: number;
  /** Abstand zur Farbgrenze: > 0 = Oberseitenfarbe */
  up: number;
  /** > 0 glüht mit dem Schub, < 0 leuchtet immer */
  glow: number;
}
export interface GridOptions {
  look?: Look;
  ao?: number;
  up?: number;
  edge?: number;
  flip?: boolean;
  /** i läuft rundherum */
  closed?: boolean;
  /** erste/letzte Reihe fällt in einem Punkt zusammen */
  poles?: readonly [boolean, boolean];
  /** Reihen am Anfang/Ende, die nur für weiche Normalen gerechnet werden */
  ghost?: readonly [number, number];
  skip?: (i: number, j: number) => boolean;
  /** Reihen, die auf der Mittellinie enden: 1 = erste Spalte, 2 = letzte, 3 = beide */
  seam?: (j: number) => number;
  /** eigene Normale statt der gemittelten */
  normal?: (i: number, j: number) => V;
  each?: (p: Point, i: number, j: number, x: number, y: number, s: number) => void;
}

export class Mesher {
  private pos = new Float32Array(CAP * 3);
  private nor = new Float32Array(CAP * 3);
  private uv = new Float32Array(CAP * 2);
  private col = new Float32Array(CAP * 3);
  private surf = new Float32Array(CAP * 4);
  private mark = new Float32Array(CAP * 3);
  private bones = new Uint8Array(CAP * 4);
  private idx = new Uint32Array(CAP * 6);
  private n = 0;
  private k = 0;
  private m = new Matrix4();
  private mirrored = false;
  private p: Point = { u: 0, v: 0, look: DARK, ao: 1, edge: 0, up: 1, glow: 0 };
  /** Knochen, an dem die nächsten Flächen hängen */
  bone = 0;
  /** Nase liegt bei z = -origin */
  readonly origin: number;
  /** Punkt im Musterbogen für Teile ohne Zeichnung */
  readonly plain: readonly [number, number];

  constructor(origin: number, plain: readonly [number, number]) {
    this.origin = origin;
    this.plain = plain;
  }

  get triangles(): number { return this.k / 3; }

  at(m: Matrix4, draw: () => void): void {
    const old = this.m.clone();
    this.m.multiply(m);
    draw();
    this.m.copy(old);
  }
  /** Verschieben und um die Längsachse kippen */
  place(x: number, y: number, s: number, roll: number, draw: () => void): void {
    this.at(new Matrix4().makeRotationZ(roll).setPosition(x, y, s), draw);
  }
  /** Rechte Seite wie gezeichnet, linke Seite gespiegelt */
  both(draw: (side: 1 | -1) => void): void {
    draw(1);
    this.left(() => draw(-1));
  }
  left(draw: () => void): void {
    this.mirrored = !this.mirrored;
    draw();
    this.mirrored = !this.mirrored;
  }

  /** Netz aus (nu+1)×(nv+1) Punkten; aussen ist dort, wo i × j hinzeigt */
  grid(nu: number, nv: number, at: (i: number, j: number) => V, o: GridOptions = {}): void {
    const W = nu + 1;
    const H = nv + 1;
    const P = new Float64Array(W * H * 3);
    const N = new Float64Array(W * H * 3);
    for (let j = 0, q = 0; j < H; j++) for (let i = 0; i < W; i++, q += 3) {
      const v = at(i, j);
      P[q] = v[0]; P[q + 1] = v[1]; P[q + 2] = v[2];
    }
    if (o.normal) {
      for (let j = 0, q = 0; j < H; j++) for (let i = 0; i < W; i++, q += 3) {
        const v = o.normal(i, j);
        N[q] = v[0]; N[q + 1] = v[1]; N[q + 2] = v[2];
      }
    } else {
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = (j * W + i) * 3;
        const b = a + 3;
        const d = a + W * 3;
        const c = d + 3;
        const ex = P[c]! - P[a]!, ey = P[c + 1]! - P[a + 1]!, ez = P[c + 2]! - P[a + 2]!;
        const fx = P[d]! - P[b]!, fy = P[d + 1]! - P[b + 1]!, fz = P[d + 2]! - P[b + 2]!;
        const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
        for (const q of [a, b, c, d]) { N[q]! += nx; N[q + 1]! += ny; N[q + 2]! += nz; }
      }
      const merge = (list: number[]) => {
        const t = [0, 0, 0];
        for (const q of list) for (let k = 0; k < 3; k++) t[k]! += N[q * 3 + k]!;
        for (const q of list) for (let k = 0; k < 3; k++) N[q * 3 + k] = t[k]!;
      };
      if (o.closed) for (let j = 0; j < H; j++) merge([j * W, j * W + nu]);
      if (o.poles?.[0]) merge(Array.from({ length: W }, (_, i) => i));
      if (o.poles?.[1]) merge(Array.from({ length: W }, (_, i) => nv * W + i));
    }
    const [g0, g1] = o.ghost ?? [0, 0];
    const first = this.n - g0 * W;
    if (this.n + W * H > CAP) throw new Error('Flugzeug: zu viele Punkte');
    const e = this.m.elements;
    const sx = this.mirrored ? -1 : 1;
    const turn = o.flip ? -1 : 1;
    const p = this.p;
    for (let j = g0; j < H - g1; j++) {
      const seam = o.seam?.(j) ?? 0;
      for (let i = 0; i < W; i++) {
        const q = (j * W + i) * 3;
        const x = P[q]!, y = P[q + 1]!, z = P[q + 2]!;
        let nx = N[q]!, ny = N[q + 1]!, nz = N[q + 2]!;
        if ((i === 0 && seam & 1) || (i === nu && seam & 2)) nx = 0;
        const X = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
        const Y = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
        const Z = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
        const NX = e[0]! * nx + e[4]! * ny + e[8]! * nz;
        const NY = e[1]! * nx + e[5]! * ny + e[9]! * nz;
        const NZ = e[2]! * nx + e[6]! * ny + e[10]! * nz;
        const l = turn / (Math.hypot(NX, NY, NZ) || 1);
        const t = this.n++;
        this.pos[t * 3] = X * sx; this.pos[t * 3 + 1] = Y; this.pos[t * 3 + 2] = Z - this.origin;
        this.nor[t * 3] = NX * l * sx; this.nor[t * 3 + 1] = NY * l; this.nor[t * 3 + 2] = NZ * l;
        p.u = this.plain[0]; p.v = this.plain[1];
        p.look = o.look ?? DARK;
        p.ao = o.ao ?? 1;
        p.edge = o.edge ?? 0;
        p.up = o.up ?? 1;
        p.glow = 0;
        o.each?.(p, i, j, x, y, z);
        this.uv[t * 2] = p.u; this.uv[t * 2 + 1] = p.v;
        const c = p.look.c;
        this.col[t * 3] = c[0]; this.col[t * 3 + 1] = c[1]; this.col[t * 3 + 2] = c[2];
        this.surf[t * 4] = p.look.m; this.surf[t * 4 + 1] = p.look.r; this.surf[t * 4 + 2] = p.look.p; this.surf[t * 4 + 3] = p.ao;
        this.mark[t * 3] = p.glow; this.mark[t * 3 + 1] = p.edge; this.mark[t * 3 + 2] = p.up;
        this.bones[t * 4] = this.bone;
      }
    }
    const flip = (o.flip === true) !== this.mirrored;
    const same = (a: number, b: number) => {
      const [q, r] = [(a - first) * 3, (b - first) * 3];
      return Math.abs(P[q]! - P[r]!) + Math.abs(P[q + 1]! - P[r + 1]!) + Math.abs(P[q + 2]! - P[r + 2]!) < 1e-7;
    };
    const tri = (a: number, b: number, c: number) => {
      if (same(a, b) || same(b, c) || same(a, c)) return;
      this.idx[this.k++] = a;
      this.idx[this.k++] = flip ? c : b;
      this.idx[this.k++] = flip ? b : c;
    };
    for (let j = g0; j < nv - g1; j++) for (let i = 0; i < nu; i++) {
      if (o.skip?.(i, j)) continue;
      const a = first + j * W + i;
      // kürzere Diagonale: ruhigere Flächen bei schrägen Netzen
      const [qa, qb, qd] = [(j * W + i) * 3, (j * W + i + 1) * 3, ((j + 1) * W + i) * 3];
      const qc = qd + 3;
      const d1 = (P[qa]! - P[qc]!) ** 2 + (P[qa + 1]! - P[qc + 1]!) ** 2 + (P[qa + 2]! - P[qc + 2]!) ** 2;
      const d2 = (P[qb]! - P[qd]!) ** 2 + (P[qb + 1]! - P[qd + 1]!) ** 2 + (P[qb + 2]! - P[qd + 2]!) ** 2;
      if (d1 <= d2) { tri(a, a + 1, a + W + 1); tri(a, a + W + 1, a + W); }
      else { tri(a, a + 1, a + W); tri(a + 1, a + W + 1, a + W); }
    }
  }

  /** Ebenes, konvexes Vieleck; die Normale zeigt zur Seite von «out» */
  poly(points: readonly V[], out: V, o: GridOptions = {}): void {
    const [a, b, c] = [points[0]!, points[1]!, points[2]!];
    const [e, f] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]] as const;
    let n: V = [e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!];
    const flip = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0;
    if (flip) n = [-n[0], -n[1], -n[2]];
    const list = flip ? [...points].reverse() : points;
    // als Fächer aus Zweierreihen: i entlang der Kante, j quer
    const half = Math.ceil(list.length / 2);
    const at = (i: number, j: number): V => (j === 0 ? list[Math.min(i, half - 1)]! : list[Math.max(half, list.length - 1 - i)]!);
    this.grid(half - 1, 1, at, { ...o, normal: () => n });
  }

  /** Quader mit gebrochenen Kanten */
  box(x: number, y: number, s: number, sx: number, sy: number, sl: number, o: GridOptions = {}, bevel = 0.012): void {
    const h = [sx / 2, sy / 2, sl / 2] as const;
    const b = Math.min(bevel, h[0] * 0.7, h[1] * 0.7, h[2] * 0.7);
    const at = (v: readonly number[]): V => [x + v[0]!, y + v[1]!, s + v[2]!];
    for (let k = 0; k < 3; k++) {
      const [l, m] = [(k + 1) % 3, (k + 2) % 3];
      for (const g of [-1, 1]) {
        const p = (a: number, c: number): V => {
          const v = [0, 0, 0];
          v[k] = g * h[k]!; v[l] = a * (h[l]! - b); v[m] = c * (h[m]! - b);
          return at(v);
        };
        const n = [0, 0, 0];
        n[k] = g;
        this.poly([p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)], n as unknown as V, o);
        for (const q of [-1, 1]) {
          const r = (face: number, c: number): V => {
            const v = [0, 0, 0];
            v[k] = g * (h[k]! - (face === k ? 0 : b)); v[l] = q * (h[l]! - (face === l ? 0 : b)); v[m] = c * (h[m]! - b);
            return at(v);
          };
          const e = [0, 0, 0];
          e[k] = g; e[l] = q;
          this.poly([r(k, -1), r(k, 1), r(l, 1), r(l, -1)], e as unknown as V, { ...o, edge: o.edge ?? 0.6 });
        }
      }
    }
  }

  /** Drehkörper entlang s: Profil [Radius, s, Look?]; Knicke bleiben scharf. sx/sy strecken den Querschnitt. */
  turn(profile: readonly (readonly [number, number, Look?])[], o: GridOptions & { seg?: number; x?: number; y?: number; sx?: number; sy?: number; crease?: number } = {}): void {
    const { seg = 32, x = 0, y = 0, sx = 1, sy = 1, crease = 0.8 } = o;
    let cur = o.look ?? DARK;
    const pts = profile.map(([r, s, l]) => ({ r, s, l: (cur = l ?? cur) }));
    const dir = (i: number) => {
      const [a, b] = [pts[i]!, pts[i + 1]!];
      const l = Math.hypot(b.r - a.r, b.s - a.s) || 1;
      return [(b.r - a.r) / l, (b.s - a.s) / l] as const;
    };
    let from = 0;
    for (let i = 1; i < pts.length; i++) {
      const end = i === pts.length - 1;
      if (!end) {
        const [a, b] = [dir(i - 1), dir(i)];
        if (a[0] * b[0] + a[1] * b[1] > crease && pts[i]!.l === pts[i + 1]!.l) continue;
      }
      const run = pts.slice(from, i + 1);
      // Der Look eines Abschnitts steht an seinem Ende
      const l0 = run[1]!.l;
      this.grid(seg, run.length - 1, (a, j) => {
        const w = (a / seg) * 2 * Math.PI;
        const q = run[j]!;
        return [x + Math.cos(w) * q.r * sx, y + Math.sin(w) * q.r * sy, q.s];
      }, {
        ...o, look: l0, closed: true, poles: [run[0]!.r < 1e-5, run.at(-1)!.r < 1e-5],
        each: (p, a, j, X, Y, S) => { p.look = j === 0 ? l0 : run[j]!.l; o.each?.(p, a, j, X, Y, S); }
      });
      from = i;
    }
  }

  /** Ellipsoid */
  blob(x: number, y: number, s: number, rx: number, ry: number, rs: number, o: GridOptions = {}, seg = 16): void {
    const rows = Math.max(6, seg >> 1);
    this.grid(seg, rows, (i, j) => {
      const a = (i / seg) * 2 * Math.PI;
      const b = (j / rows) * Math.PI;
      return [x + Math.cos(a) * Math.sin(b) * rx, y + Math.sin(a) * Math.sin(b) * ry, s - Math.cos(b) * rs];
    }, { ...o, closed: true, poles: [true, true] });
  }

  /** Rohr mit rundem Querschnitt durch die Punkte */
  pipe(points: readonly V[], radius: number | ((t: number) => number), o: GridOptions = {}, seg = 8): void {
    const n = points.length - 1;
    const frames = points.map((_, i) => {
      const a = points[Math.max(0, i - 1)]!;
      const b = points[Math.min(n, i + 1)]!;
      const t = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const u = new Vector3(0, 1, 0);
      if (Math.abs(t.y) > 0.95) u.set(0, 0, -1);
      const x = new Vector3().crossVectors(u, t).normalize();
      return [x, new Vector3().crossVectors(t, x)] as const;
    });
    this.grid(seg, n, (i, j) => {
      const a = (i / seg) * 2 * Math.PI;
      const r = typeof radius === 'number' ? radius : radius(j / n);
      const [x, y] = frames[j]!;
      const c = points[j]!;
      const [ca, sa] = [Math.cos(a) * r, Math.sin(a) * r];
      return [c[0] + x.x * ca + y.x * sa, c[1] + x.y * ca + y.y * sa, c[2] + x.z * ca + y.z * sa];
    }, { ...o, closed: true });
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    const n = this.n;
    const f32 = (a: Float32Array, size: number) => new BufferAttribute(a.slice(0, n * size), size);
    g.setAttribute('position', f32(this.pos, 3));
    g.setAttribute('normal', f32(this.nor, 3));
    g.setAttribute('uv', f32(this.uv, 2));
    g.setAttribute('color', f32(this.col, 3));
    g.setAttribute('surf', f32(this.surf, 4));
    g.setAttribute('mark', f32(this.mark, 3));
    g.setAttribute('skinIndex', new BufferAttribute(this.bones.slice(0, n * 4), 4));
    const w = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) w[i * 4] = 255;
    g.setAttribute('skinWeight', new BufferAttribute(w, 4, true));
    g.setIndex(new BufferAttribute(n > 65535 ? this.idx.slice(0, this.k) : Uint16Array.from(this.idx.subarray(0, this.k)), 1));
    g.computeBoundingBox();
    g.boundingSphere = g.boundingBox!.getBoundingSphere(new Sphere());
    return g;
  }
}

// ───────────────────────────── Tragflächen ─────────────────────────────

/** Feld im Musterbogen: Meter → Texturkoordinaten */
export type Sheeted = (s: number, t: number) => readonly [number, number];

export interface Flap {
  /** Spannweite von/bis und Drehachse in Anteilen der Tiefe */
  from: number; to: number; hinge: number;
  /** eigener Knochen; ohne Angabe fest (Landeklappe) */
  bone?: number;
}
export interface Plan {
  /** Spannweitenrichtung = lokale +X, Dicke = Y, Tiefe = s */
  from: number; to: number;
  le(x: number): number;
  te(x: number): number;
  y?(x: number): number;
  /** grösste Dicke in Metern */
  thick(x: number): number;
  /** Form der Nase: 0.5 rund, 0.75 schlank */
  nose?: number;
  /** Rundung am Ende */
  tip?: number;
  /** zusätzliche Stützstellen (Sägezahn, Knick) */
  knots?: readonly number[];
  step?: number;
  /** Punkte von der Nase bis zur Hinterkante, je Seite */
  chord?: number;
  flaps?: readonly Flap[];
  look?: Look;
  /** Felder im Bogen für Ober- und Unterseite */
  over?: Sheeted; under?: Sheeted;
  /** Farbgrenze: Oberseite, Unterseite */
  tone?: readonly [number, number];
  /** Abrieb der Vorderkante */
  wear?: number;
  ao?(x: number, s: number): number;
}

const profile = (c: number, a: number): number => {
  const b = 0.92;
  const m = a / (a + b);
  return Math.pow(c / m, a) * Math.pow((1 - c) / (1 - m), b);
};
/** Halbe Dicke an der Stelle x und Tiefe c 0…1 */
function half(plan: Plan, x: number, c: number): number {
  let t = plan.thick(x) / 2;
  const tip = plan.tip ?? 0;
  if (tip > 0 && x > plan.to - tip) t *= Math.sqrt(Math.max(0, 1 - ((x - plan.to + tip) / tip) ** 2));
  return t * profile(clamp(c, 0, 1), plan.nose ?? 0.5) + 0.0035 * c * Math.min(1, t * 40);
}
const midY = (plan: Plan, x: number): number => plan.y?.(x) ?? 0;
/** Vorder- und Hinterkante mit runden Ecken am Ende */
function span(plan: Plan, x: number): readonly [number, number] {
  const [a, b] = [plan.le(x), plan.te(x)];
  const tip = plan.tip ?? 0;
  if (tip <= 0 || x <= plan.to - tip) return [a, b];
  const q = 1 - Math.sqrt(Math.max(0, 1 - ((x - plan.to + tip) / tip) ** 2));
  return [a + q * Math.min(tip * 1.1, (b - a) * 0.4), b - q * Math.min(tip * 0.55, (b - a) * 0.3)];
}
/** Punkt der Haut; w = -1 Hinterkante unten … 0 Nase … 1 Hinterkante oben */
function skinAt(plan: Plan, x: number, w: number): V {
  const c = w * w;
  const [le, te] = span(plan, x);
  return [x, midY(plan, x) + Math.sign(w) * half(plan, x, c), le + (te - le) * c];
}
/** Höhe der Haut an der Stelle (x, s) */
export function wingY(plan: Plan, x: number, s: number, side: number): number {
  const le = plan.le(x);
  const c = (s - le) / (plan.te(x) - le);
  return midY(plan, x) + (c <= 0 || c >= 1 ? 0 : side * half(plan, x, c));
}
/** Drehachse einer Klappe: Mitte und Richtung im Raum der Fläche */
export function hingeOf(plan: Plan, f: Flap): { at: V; axis: V } {
  const p = (x: number): V => [x, midY(plan, x), mix(plan.le(x), plan.te(x), f.hinge)];
  const [a, b] = [p(f.from), p(f.to)];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  return { at: a, axis: [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l] };
}

export function wing(m: Mesher, plan: Plan): void {
  const { flaps = [], tip = 0, chord = 13, step = 0.35 } = plan;
  const paint = plan.look ?? PAINT;
  const [toneUp, toneDown] = plan.tone ?? [1, -1];
  const wear = plan.wear ?? 1;
  const knots = [plan.from, plan.to, ...(plan.knots ?? []), ...flaps.flatMap((f) => [f.from, f.to])];
  if (tip > 0) for (const t of [0, 0.4, 0.7, 0.9]) knots.push(plan.to - tip + tip * t);
  const xs = steps(knots, step);
  const E = 1e-3;
  const normal = (x: number, w: number): V => {
    const [x0, x1] = [Math.max(plan.from, x - E), Math.min(plan.to - tip * 0.02, x + E)];
    const a = skinAt(plan, Math.min(x0, x1 - E), w);
    const b = skinAt(plan, x1, w);
    const d = skinAt(plan, Math.min(x, plan.to - tip * 0.02), Math.max(-1, w - 0.004));
    const e = skinAt(plan, Math.min(x, plan.to - tip * 0.02), Math.min(1, w + 0.004));
    const [ux, uy, uz] = [e[0] - d[0], e[1] - d[1], e[2] - d[2]];
    const [vx, vy, vz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  };
  const dress = (p: Point, w: number, upper: boolean, x: number, s: number) => {
    const map = upper ? plan.over : plan.under;
    if (map) {
      const uv = map(s, x);
      p.u = uv[0]; p.v = uv[1];
    }
    const c = w * w;
    p.up = upper ? mix((toneUp + toneDown) / 2, toneUp, Math.min(1, c * 40)) : mix((toneUp + toneDown) / 2, toneDown, Math.min(1, c * 40));
    p.edge = wear * Math.max(0, 1 - c * 22) + (tip > 0 ? 0.6 * wear * smooth(plan.to - tip * 0.6, plan.to, x) : 0);
    if (plan.ao) p.ao = plan.ao(x, s);
  };
  /** Ober- und Unterseite zwischen den Tiefen c0…c1 */
  const shell = (rows: readonly number[], c0: number, c1: number) => {
    for (const side of [-1, 1]) {
      const [w0, w1] = [Math.sqrt(c0), Math.sqrt(c1)];
      const n = Math.max(2, Math.ceil(chord * (w1 - w0) + 0.5));
      // von unten nach oben um die Nase, damit die Aussenseite stimmt
      const w = (i: number) => (side < 0 ? -mix(w1, w0, i / n) : mix(w0, w1, i / n));
      m.grid(n, rows.length - 1, (i, j) => skinAt(plan, rows[j]!, w(i) || side * 1e-9), {
        look: paint,
        normal: (i, j) => normal(rows[j]!, w(i)),
        each: (p, i, _j, x, _y, s) => dress(p, w(i), side > 0, x, s)
      });
    }
  };
  /** Rippe: Schnittfläche bei x zwischen den Tiefen */
  const rib = (x: number, c0: number, c1: number, out: number) => {
    const n = 5;
    m.grid(n, 1, (i, j) => {
      const c = mix(c0, c1, i / n);
      return skinAt(plan, x, (j ? 1 : -1) * Math.sqrt(c));
    }, { look: DARK, ao: 0.6, flip: out > 0, normal: () => [-1, 0, 0] });
  };
  const wall = (rows: readonly number[], c: number, dark: boolean) => {
    m.grid(rows.length - 1, 1, (i, j) => skinAt(plan, rows[i]!, (j ? 1 : -1) * Math.sqrt(c)), {
      look: dark ? DARK : paint, ao: dark ? 0.45 : 1,
      each: (p, _i, j, x, _y, s) => { if (!dark) dress(p, j ? 1 : -1, j > 0, x, s); }
    });
  };
  const inFlap = (a: number, b: number) => flaps.find((f) => (a + b) / 2 > f.from && (a + b) / 2 < f.to);
  let i = 0;
  while (i < xs.length - 1) {
    const f = inFlap(xs[i]!, xs[i + 1]!);
    let e = i + 1;
    while (e < xs.length - 1 && inFlap(xs[e]!, xs[e + 1]!) === f) e++;
    const rows = xs.slice(i, e + 1);
    i = e;
    if (!f) {
      shell(rows, 0, 1);
      wall(rows, 1, false);
      continue;
    }
    // Spalt in Metern, nicht in Anteilen der Tiefe
    const slit = 0.007 / (plan.te((f.from + f.to) / 2) - plan.le((f.from + f.to) / 2));
    shell(rows, 0, f.hinge - slit);
    wall(rows, f.hinge - slit, true);
    rib(rows[0]!, f.hinge, 1, 1);
    rib(rows.at(-1)!, f.hinge, 1, -1);
    // bewegliche Klappe mit runder Nase
    const old = m.bone;
    m.bone = f.bone ?? old;
    const own = rows.slice();
    own[0]! += 0.009;
    own[own.length - 1]! -= 0.009;
    const c0 = f.hinge + slit;
    shell(own, c0, 1);
    wall(own, 1, false);
    const arc = 4;
    m.grid(arc, own.length - 1, (a, j) => {
      const x = own[j]!;
      const h = half(plan, x, c0);
      const w = (a / arc) * Math.PI - Math.PI / 2;
      return [x, midY(plan, x) + Math.sin(w) * h, mix(plan.le(x), plan.te(x), c0) - Math.cos(w) * Math.min(h, 0.009 * (plan.te(x) - plan.le(x)))];
    }, { look: paint, ao: 0.6 });
    rib(own[0]!, c0, 1, -1);
    rib(own.at(-1)!, c0, 1, 1);
    m.bone = old;
  }
}

/** Hohlkehle zwischen Fläche und Rumpf, läuft hinter der Hinterkante aus */
export function fillet(m: Mesher, plan: Plan, body: Shape, radius: number, tail: number, side: 1 | -1, opt: { map?: Sheeted; look?: Look; up?: (y: number, s: number) => number } = {}): void {
  const root = (s: number, y: number) => sideX(body, y, s);
  // Vorderkante dort, wo sie den Rumpf trifft
  let x0 = root(plan.le(plan.from + 0.2), midY(plan, plan.from + 0.2));
  for (let i = 0; i < 6; i++) x0 = root(plan.le(x0), midY(plan, x0));
  const [s0, s1] = [plan.le(x0), plan.te(x0)];
  const n = 30;
  const arc = 5;
  const rows: V[][] = [];
  for (let j = 0; j <= n; j++) {
    const t = j / n;
    const s = t < 0.12 ? mix(s0, s1, (t / 0.12) ** 2 * 0.05) : mix(s0 + (s1 - s0) * 0.05, s1 + tail, (t - 0.12) / 0.88);
    const c = (s - s0) / (s1 - s0);
    const R = Math.max(0.0015, radius * Math.pow(clamp(c / 0.2, 0, 1), 0.7) * (0.55 + 0.45 * clamp(c, 0, 1)) * (1 - smooth(s1 - 0.02, s1 + tail, s)));
    let xb = root(s, midY(plan, x0));
    const yc = wingY(plan, xb, s, side);
    xb = root(s, yc);
    const xa = xb + R;
    const ya = wingY(plan, xa, s, side) + side * 0.002;
    const yb = yc + side * R;
    const xbb = root(s, yb) + 0.002;
    const row: V[] = [];
    for (let i = 0; i <= arc; i++) {
      const u = i / arc;
      const v = 1 - u;
      row.push([v * v * xa + 2 * u * v * xb + u * u * xbb, v * v * ya + 2 * u * v * yc + u * u * yb, s]);
    }
    rows.push(row);
  }
  m.grid(arc, n, (i, j) => rows[j]![i]!, {
    look: opt.look ?? PAINT, up: side, flip: side < 0,
    each: (p, i, _j, x, y, s) => {
      if (opt.map) { const uv = opt.map(s, x); p.u = uv[0]; p.v = uv[1]; }
      // am Flügel dessen Farbe, am Rumpf die Farbgrenze des Rumpfs
      if (opt.up) p.up = i === 0 ? side : opt.up(y, s);
      p.ao = 0.9;
    }
  });
}

// ───────────────────────────── Rumpfhaut, Haube, Cockpit ─────────────────────────────

/** Kabinenhaube: Grundriss und Höhe über der Kante */
export interface Hood {
  from: number; to: number;
  /** halbe Breite an der Kante */
  half(s: number): number;
  /** Höhe über der Kante */
  rise(s: number): number;
  /** 2 = Ellipse, mehr = steilere Seiten */
  n: number;
}
/** Höhe über der Kante aus der Höhe des Scheitels */
export const crest = (body: Shape, half: (s: number) => number, top: (s: number) => number) => (s: number): number => {
  const a = angleAt(body, half(s), s);
  return Math.max(0, top(s) - body.cy(s) - body.r(Math.cos(a), Math.sin(a), s) * Math.sin(a));
};
/** Vorne und hinten gerundeter Verlauf 0…1 */
export const ends = (from: number, to: number, front: number, back: number, p = 2) => (s: number): number => {
  const a = clamp((s - from) / front, 0, 1);
  const b = clamp((to - s) / back, 0, 1);
  return Math.pow(1 - Math.pow(1 - a, p), 1 / p) * Math.pow(1 - Math.pow(1 - b, p), 1 / p);
};
export function hoodRows(h: Hood, front: number, back: number, count = 26): number[] {
  const out: number[] = [];
  for (let i = 0; i < 7; i++) out.push(h.from + front * (i / 7) ** 2);
  const mid = steps([h.from + front, h.to - back], (h.to - h.from) / count);
  out.push(...mid);
  for (let i = 6; i >= 0; i--) out.push(h.to - back * (i / 7) ** 2);
  return out;
}
export function sill(h: Hood, body: Shape, s: number): { x: number; y: number; a: number } {
  if (s <= h.from + 1e-6 || s >= h.to - 1e-6) return { x: 0, y: body.cy(s) + body.r(0, 1, s), a: Math.PI / 2 };
  const a = angleAt(body, h.half(s), s);
  const r = body.r(Math.cos(a), Math.sin(a), s);
  return { x: r * Math.cos(a), y: body.cy(s) + r * Math.sin(a), a };
}
/** Punkt der Haube; f = 0 rechte Kante … 0.5 Scheitel … 1 linke Kante; off = Abstand nach aussen */
export function hoodAt(h: Hood, body: Shape, s: number, f: number, off = 0): V {
  const e = sill(h, body, s);
  const c = Math.cos(f * Math.PI);
  const sn = Math.sin(f * Math.PI);
  const k = 2 / h.n;
  const rise = h.rise(s);
  return [
    (e.x + off) * Math.sign(c) * Math.pow(Math.abs(c), k),
    e.y + (rise + off) * Math.pow(Math.abs(sn), k),
    s
  ];
}
export function hoodGlass(m: Mesher, h: Hood, body: Shape, rows: readonly number[], glass: Look): void {
  const n = 28;
  m.grid(n, rows.length - 1, (i, j) => hoodAt(h, body, rows[j]!, i / n), { look: glass, poles: [true, true] });
}
/** Rahmen quer über die Haube */
export function hoodBow(m: Mesher, h: Hood, body: Shape, s: number, width: number, thick: number, o: GridOptions, lean = 0): void {
  const n = 28;
  const prof = [[-0.5, -0.004], [-0.46, thick], [0.46, thick], [0.5, -0.004]] as const;
  for (let k = 0; k < 3; k++) {
    m.grid(n, 1, (i, j) => {
      const [a, off] = prof[k + j]!;
      // geneigter Rahmen: oben weiter hinten
      const f = i / n;
      return hoodAt(h, body, s + a * width + lean * Math.sin(f * Math.PI), f, off);
    }, o);
  }
}
/** Rahmen längs (f fest) von s0 bis s1 */
export function hoodRail(m: Mesher, h: Hood, body: Shape, s0: number, s1: number, f: number, width: number, thick: number, o: GridOptions): void {
  const n = 14;
  const prof = [[0.5, -0.004], [0.46, thick], [-0.46, thick], [-0.5, -0.004]] as const;
  for (let k = 0; k < 3; k++) {
    m.grid(n, 1, (i, j) => {
      const s = mix(s0, s1, i / n);
      const [a, off] = prof[k + j]!;
      const span = Math.max(0.05, Math.PI * (h.half(s) + h.rise(s)) * 0.5);
      return hoodAt(h, body, s, clamp(f + (a * width) / span, 0, 1), off);
    }, o);
  }
}
/** Dichtungsrahmen entlang der Kante, rundherum */
export function hoodSill(m: Mesher, h: Hood, body: Shape, rows: readonly number[], width: number, height: number, o: GridOptions): void {
  m.both(() => {
    // aussen am Rumpf → über die Kante → an die Scheibe
    m.grid(4, rows.length - 1, (i, j) => {
      const s = rows[j]!;
      const e = sill(h, body, s);
      const out = Math.min(1, e.x / 0.06 + 0.25);
      if (i === 4) return hoodAt(h, body, s, 0.06, 0.002);
      if (i === 3) return hoodAt(h, body, s, 0.055, height);
      // der Haut entlang nach aussen, nicht nur seitlich
      const a = e.a - (width * out * [1, 0.92, 0.45][i]!) / body.r(Math.cos(e.a), Math.sin(e.a), s);
      const q = body.r(Math.cos(a), Math.sin(a), s) + [-0.004, height * 0.7, height][i]!;
      return [Math.cos(a) * q, body.cy(s) + Math.sin(a) * q, s];
    }, o);
  });
}

export interface HullSpec {
  body: Shape;
  rows: readonly number[];
  /** Winkel der Spalten von -3π/2 (oben links) bis π/2 (oben rechts) */
  angles: readonly number[];
  hood?: Hood;
  map: Sheeted;
  look?: Look;
  ghost?: readonly [number, number];
  /** schräge Reihen (Einlaufkante): Versatz in s je Winkel und Reihe */
  rake?(a: number, s: number): number;
  skip?: (i: number, j: number) => boolean;
  /** welche Spaltenenden oben (meet) und unten (below) auf der Mitte liegen */
  meet?: number;
  below?: number;
  each?: GridOptions['each'];
  up?(y: number, s: number): number;
}
/** Spaltenwinkel: dichter, wo weight gross ist (Winkel 0 = rechts, π/2 = oben; links gespiegelt) */
export function columns(count: number, weight: (a: number) => number = () => 1): number[] {
  const N = 720;
  const acc = [0];
  const at = (i: number) => -Math.PI * 1.5 + (i / N) * Math.PI * 2;
  for (let i = 0; i < N; i++) {
    let a = at(i + 0.5);
    if (a < -Math.PI / 2) a = -Math.PI - a;
    acc.push(acc[i]! + weight(a));
  }
  const out: number[] = [];
  for (let k = 0, i = 0; k <= count; k++) {
    const t = (k / count) * acc[N]!;
    while (i < N - 1 && acc[i + 1]! < t) i++;
    out.push(at(i + (t - acc[i]!) / (acc[i + 1]! - acc[i]! || 1)));
  }
  return out;
}
const KNEE = 0.35;
/** Rumpfhaut; unter der Haube bleibt ein passendes Loch */
export function hull(m: Mesher, spec: HullSpec): void {
  const { body, rows, angles, hood } = spec;
  const n = angles.length - 1;
  const edge = rows.map((s) => (hood ? sill(hood, body, s).a : Math.PI / 2));
  const angle = (i: number, j: number): number => {
    const e = edge[j]!;
    const a = angles[i]!;
    const left = a < -Math.PI / 2;
    const q = left ? -Math.PI - a : a;
    const w = q <= KNEE ? q : KNEE + ((q - KNEE) * (e - KNEE)) / (Math.PI / 2 - KNEE);
    return left ? -Math.PI - w : w;
  };
  m.grid(n, rows.length - 1, (i, j) => {
    const a = angle(i, j);
    const s = rows[j]! + (spec.rake?.(a, rows[j]!) ?? 0);
    const [c, sn] = [Math.cos(a), Math.sin(a)];
    const r = body.r(c, sn, s);
    return [c * r, body.cy(s) + sn * r, s];
  }, {
    look: spec.look ?? PAINT, ghost: spec.ghost, skip: spec.skip,
    seam: (j) => (edge[j]! > Math.PI / 2 - 1e-4 ? spec.meet ?? 3 : 0) | (spec.below ?? 0),
    each: (p, i, j, x, y, s) => {
      const uv = spec.map(s, (angle(i, j) + Math.PI * 1.5) / (Math.PI * 2));
      p.u = uv[0]; p.v = uv[1];
      if (spec.up) p.up = spec.up(y, s);
      spec.each?.(p, i, j, x, y, s);
    }
  });
}

/** Wanne, Gerätebrett, Schleudersitz und Pilot unter der Haube */
export function cockpit(m: Mesher, h: Hood, body: Shape, rows: readonly number[], o: { seat: number; panel: number; helmet: Look; hud?: boolean }): void {
  const inner = rows.filter((s) => h.half(s) > 0.02);
  m.grid(8, inner.length - 1, (i, j) => {
    const s = inner[j]!;
    const e = sill(h, body, s);
    const k = i <= 4 ? i : 8 - i;
    const g = i <= 4 ? 1 : -1;
    return [g * e.x * [1, 0.96, 0.9, 0.8, 0][k]!, e.y + 0.004 - [0, 0.02, 0.16, 0.36, 0.38][k]! * smooth(0, 0.3, e.x), s];
  }, { look: BLACK, ao: 0.5 });
  const y = sill(h, body, o.seat).y;
  const top = y + h.rise(o.seat);
  const w = h.half(o.seat);
  const cloth = look(0x3c4030, 0, 0.9);
  // Gerätebrettabdeckung
  m.blob(0, sill(h, body, o.panel).y - 0.02, o.panel, h.half(o.panel) * 0.82, Math.min(0.24, h.rise(o.panel) * 0.62), 0.34, { look: BLACK, ao: 0.8 });
  // Sitz: Kopfkasten, Lehne, Schienen
  m.box(0, top - 0.2, o.seat + 0.17, 0.3, 0.2, 0.16, { look: look(0x23262a, 0, 0.7) }, 0.03);
  m.box(0, y + 0.02, o.seat + 0.18, 0.44, 0.42, 0.14, { look: look(0x2c3034, 0, 0.75) }, 0.03);
  m.both(() => m.box(0.17, top - 0.3, o.seat + 0.29, 0.05, 0.5, 0.06, { look: STEEL }, 0.01));
  // Pilot: Helm, Visier, Schultern
  const head = top - 0.235;
  m.blob(0, head, o.seat - 0.03, 0.125, 0.14, 0.15, { look: o.helmet }, 18);
  m.blob(0, head - 0.005, o.seat - 0.085, 0.108, 0.085, 0.112, { look: look(0x120d08, 0.7, 0.08) }, 14);
  m.blob(0, head - 0.09, o.seat - 0.14, 0.05, 0.06, 0.08, { look: DARK }, 10);
  m.blob(0, head - 0.27, o.seat + 0.01, Math.min(0.25, w * 0.72), 0.13, 0.13, { look: cloth }, 16);
  if (o.hud) {
    m.both(() => m.box(0.055, sill(h, body, o.panel).y + 0.24, o.panel + 0.02, 0.012, 0.14, 0.02, { look: STEEL }, 0.003));
  }
}

// ───────────────────────────── Einläufe, Düsen, Träger ─────────────────────────────

/** Schacht von einer Öffnung (Punkte im Kreis) zu einer runden Verdichterscheibe */
export function duct(m: Mesher, mouth: readonly V[], end: { x: number; y: number; s: number; r: number }, inside: Look, o: { dark?: number; rows?: number } = {}): void {
  const n = mouth.length;
  const cx = mouth.reduce((a, p) => a + p[0], 0) / n;
  const cy = mouth.reduce((a, p) => a + p[1], 0) / n;
  const a0 = Math.atan2(mouth[0]![1] - cy, mouth[0]![0] - cx);
  // Umlaufsinn der Öffnung
  let area = 0;
  mouth.forEach((p, i) => { const q = mouth[(i + 1) % n]!; area += p[0] * q[1] - q[0] * p[1]; });
  const dir = Math.sign(area);
  const rows = o.rows ?? 9;
  m.grid(n, rows, (i, j) => {
    const p = mouth[i % n]!;
    const t = j / rows;
    const k = smooth(0, 1, t);
    const a = a0 + (dir * i * 2 * Math.PI) / n;
    return [mix(p[0], end.x + Math.cos(a) * end.r, k), mix(p[1], end.y + Math.sin(a) * end.r, k), mix(p[2], end.s, t)];
  }, {
    look: inside, closed: true, flip: dir > 0,
    each: (p, _i, j) => { p.ao = mix(0.8, o.dark ?? 0.05, Math.pow(j / rows, 0.6)); }
  });
  // Verdichter: Schaufeln als helle und dunkle Felder, Nabe
  const blades = 44;
  m.grid(blades, 1, (i, j) => {
    const a = (i / blades) * 2 * Math.PI + j * 0.22;
    const r = j ? end.r : end.r * 0.3;
    return [end.x + Math.cos(a) * r, end.y + Math.sin(a) * r, end.s - 0.005 - (i % 2) * 0.05];
  }, { look: IRON, ao: 0.3 });
  m.turn([[0, end.s - 0.3], [end.r * 0.13, end.s - 0.25], [end.r * 0.25, end.s - 0.12], [end.r * 0.32, end.s]], { x: end.x, y: end.y, seg: 20, look: STEEL, ao: 0.35 });
}

/** Düsenblätter rund um die Achse: Kranz aus überlappenden Lamellen mit runden Enden */
export function petals(m: Mesher, count: number, x: number, y: number, s0: number, s1: number, r0: number, r1: number, tint: (t: number) => Look, o: { gap?: number; bulge?: number; scallop?: number; thick?: number } = {}): void {
  const { gap = 0.05, bulge = 0.02, scallop = 0.05, thick = 0.018 } = o;
  const rows = 6;
  const radius = (t: number) => mix(r0, r1, t) + bulge * Math.sin(Math.PI * Math.min(1, t * 1.15));
  // dunkle Hülle darunter, damit man zwischen den Blättern nicht hindurchsieht
  m.turn(Array.from({ length: 6 }, (_, i) => { const t = (i / 5) * 0.86; return [radius(t) * 0.985 - thick, mix(s0 - 0.03, s1, t)] as const; }), { x, y, seg: 40, look: DARK, ao: 0.4, crease: 0.2 });
  for (let k = 0; k < count; k++) {
    const mid = (k / count) * 2 * Math.PI;
    const wide = (Math.PI / count) * (1 - gap);
    const at = (f: number, t: number, off: number): V => {
      const a = mid + f * wide;
      const r = (radius(t) + off) * (Math.cos(wide) / Math.cos(f * wide) * 0.45 + 0.55);
      return [x + Math.cos(a) * r, y + Math.sin(a) * r, mix(s0, s1, t) - scallop * f * f * t];
    };
    const shade = (p: Point, t: number) => { p.look = tint(t); p.ao = 0.75 + 0.25 * t; };
    // aussen, Seitenkanten, Endkante, innen
    m.grid(4, rows, (i, j) => at(i / 2 - 1, j / rows, 0), { each: (p, _i, j) => shade(p, j / rows) });
    for (const g of [-1, 1]) {
      m.grid(1, rows, (i, j) => at(g, j / rows, g > 0 ? -i * thick : (i - 1) * thick), { each: (p, _i, j) => { shade(p, j / rows); p.ao = 0.45; } });
    }
    m.grid(4, 1, (i, j) => at(i / 2 - 1, 1, -j * thick), { look: tint(1), edge: 0.4 });
  }
}

/** Unterflügelträger mit Abwurfschloss: hängt an der Flügelunterseite, Unterkante bei y */
export function pylon(m: Mesher, wingPlan: Plan, x: number, s0: number, s1: number, y: number, o: { width?: number; rake?: number; back?: number; map?: Sheeted; shoe?: readonly [number, number]; tone?: number }): void {
  const { width = 0.15, rake = 0.55, back = 0.25 } = o;
  const top = (s: number) => wingY(wingPlan, x, s, -1);
  // unterste Stelle des Flügels über dem Träger bestimmt den Anschluss
  const root = Math.max(top(s0), top((s0 + s1) / 2), top(s1)) + 0.07;
  const h = root - y;
  const plan: Plan = {
    from: 0, to: h, step: 0.14, chord: 11, nose: 0.55,
    le: (t) => s0 + rake * (t / h) ** 1.4,
    te: (t) => s1 - back * (t / h),
    thick: () => width,
    over: o.map, under: o.map, tone: [o.tone ?? -1, o.tone ?? -1], wear: 0.8
  };
  m.place(x, root, 0, -Math.PI / 2, () => {
    wing(m, plan);
    // Unterseite
    const n = 10;
    m.grid(n, 1, (i, j) => {
      const w = (j ? 1 : -1) * (i / n);
      return skinAt(plan, h, w || (j ? 1e-9 : -1e-9));
    }, { look: DARK, normal: () => [-1, 0, 0], flip: true });
  });
  // Schloss mit Haken und Stützarmen
  const [a, b] = o.shoe ?? [(s0 + s1) / 2 + rake * 0.3 - 0.55, (s0 + s1) / 2 + rake * 0.3 + 0.55];
  m.box(x, y + 0.028, (a + b) / 2, 0.1, 0.075, b - a, { look: look(0x34383a, 0.2, 0.6) }, 0.012);
  for (const s of [a + 0.14, b - 0.14]) {
    for (const g of [-1, 1]) {
      m.pipe([[x + g * 0.04, y + 0.045, s], [x + g * 0.1, y + 0.02, s], [x + g * 0.125, y - 0.05, s]], 0.014, { look: STEEL }, 6);
      m.blob(x + g * 0.125, y - 0.052, s, 0.024, 0.014, 0.024, { look: DARK }, 8);
    }
  }
}

/** Zusatztank mit Flossen; Oberkante liegt bei y */
export function dropTank(m: Mesher, x: number, y: number, mid: number, length: number, r: number, o: { map?: Sheeted; fins?: number; tone?: number }): void {
  const n = 18;
  const prof: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const front = t < 0.36 ? Math.sqrt(Math.max(0, 1 - ((0.36 - t) / 0.36) ** 2.1)) : 1;
    const back = t > 0.6 ? 1 - Math.pow((t - 0.6) / 0.4, 1.9) * 0.93 : 1;
    prof.push([r * front * back, mid + (t - 0.5) * length]);
  }
  prof.push([0, mid + length * 0.505]);
  m.turn(prof, {
    x, y: y - r, seg: 28, look: PAINT, crease: 0.3,
    each: (p, i, _j, _x, Y, s) => {
      p.up = o.tone ?? (Y - (y - r)) * 6;
      if (o.map) { const uv = o.map(s, i / 28); p.u = uv[0]; p.v = uv[1]; }
    }
  });
  const count = o.fins ?? 3;
  for (let k = 0; k < count; k++) {
    const a = count === 3 ? [0.0, Math.PI, -Math.PI / 2][k]! : Math.PI / 4 + (k * Math.PI) / 2;
    m.place(x, y - r, 0, a, () => wing(m, {
      from: r * 0.3, to: r * 1.5, le: (t) => mid + length * 0.36 + (t - r * 0.3) * 0.75, te: () => mid + length * 0.48,
      thick: () => 0.022, step: 0.3, chord: 5, tone: [o.tone ?? -1, o.tone ?? -1]
    }));
  }
}

/** Kleine Antenne, Zaun oder Strömungsblech, steht auf y (nach oben, oder nach unten mit up = -1) */
export function blade(m: Mesher, x: number, y: number, s: number, chord: number, height: number, sweep: number, o: { up?: number; thick?: number; look?: Look; taper?: number; roll?: number } = {}): void {
  const { up = 1, thick = 0.02, taper = 0.6 } = o;
  m.place(x, y, s, (o.roll ?? 0) + (up * Math.PI) / 2, () => wing(m, {
    from: -0.03, to: height, le: (t) => (sweep * t) / height, te: (t) => chord + (chord * (taper - 1) + sweep) * (t / height),
    thick: () => thick, tip: Math.min(0.02, height * 0.2), step: 0.4, chord: 6, look: o.look ?? PAINT, tone: [up, up], wear: 0.4
  }));
}

/** Seitlicher Einlauf: Rumpf «fore» springt bei s auf die breitere Form «full»; dazwischen liegt die Öffnung */
export interface Mouth {
  fore: Shape; full: Shape;
  s: number;
  rake(a: number, s: number): number;
  /** Abstand der Trennplatte vom Rumpf, Dicke der Lippe, Vorsprung der Platte */
  gap: number; lip: number; plate: number;
  end: { x: number; y: number; s: number; r: number };
  inside: Look;
  lipLook?: Look;
}
export function sideIntake(m: Mesher, o: Mouth): void {
  const at = (sh: Shape, a: number, ds: number, dr: number): V => {
    const s = o.s + o.rake(a, o.s);
    const r = sh.r(Math.cos(a), Math.sin(a), s) + dr;
    return [Math.cos(a) * r, sh.cy(s) + Math.sin(a) * r, s + ds];
  };
  const diff = (a: number) => {
    const s = o.s + o.rake(a, o.s);
    return o.full.r(Math.cos(a), Math.sin(a), s) - o.fore.r(Math.cos(a), Math.sin(a), s);
  };
  const range = (min: number): readonly [number, number] => {
    let mid = 0;
    for (let a = -1.4; a < 1.4; a += 0.02) if (diff(a) > diff(mid)) mid = a;
    let lo = mid;
    let hi = mid;
    while (lo > -1.55 && diff(lo) > min) lo -= 0.01;
    while (hi < 1.55 && diff(hi) > min) hi += 0.01;
    return [lo, hi];
  };
  const [a0, a1] = range(0.004);
  const n = 56;
  const ang = (i: number) => mix(a0, a1, i / n);
  const thin = (a: number) => Math.min(o.lip, Math.max(0, diff(a)) * 0.45);
  // Lippe: innen hinten → Kante → aussen
  const lipLook = o.lipLook ?? PAINT;
  m.grid(n, 4, (i, j) => {
    const a = ang(i);
    const w = thin(a);
    return at(o.full, a, [0.2, 0.03, -w * 0.35, 0.02, 0.06][j]!, [-w, -w, -w * 0.5, -0.0005, 0.0005][j]!);
  }, { look: lipLook, up: 1, edge: 0.55, each: (p, _i, j, _x, y) => { p.ao = j === 0 ? 0.5 : 1; p.up = y; } });
  // Öffnung als geschlossene Linie: aussen herum, an der Trennplatte zurück
  const [b0, b1] = range(o.lip + o.gap + 0.035);
  const loop: V[] = [];
  for (let i = 0; i < 30; i++) { const a = mix(b0, b1, i / 29); loop.push(at(o.full, a, 0.18, -thin(a))); }
  for (let i = 29; i >= 0; i--) loop.push(at(o.fore, mix(b0, b1, i / 29), 0.18, o.gap));
  duct(m, loop, o.end, o.inside);
  // Zwickel oben und unten, wo die Öffnung schmaler als die Lippe wird
  for (const [p, q] of [[a0, b0], [b1, a1]] as const) {
    m.grid(10, 1, (i, j) => {
      const a = mix(p, q, i / 10);
      return j ? at(o.full, a, 0.05, -thin(a)) : at(o.fore, a, 0.05, -0.002);
    }, { look: lipLook, ao: 0.55, normal: () => [0, 0, -1], each: (v, _i, _j, _x, y) => { v.up = y; } });
  }
  // Trennplatte mit scharfer Vorderkante
  const k = 24;
  m.grid(k, 4, (i, j) => {
    const a = mix(b0, b1, i / k);
    const q = Math.abs((2 * i) / k - 1);
    const f = -o.plate * (1 - 0.97 * q ** 4);
    return at(o.fore, a, [0.2, f + 0.03, f, f + 0.03, 0.2][j]!, o.gap - [0.024, 0.024, 0.012, 0, 0][j]!);
  }, { look: PAINT, edge: 0.3, each: (p, _i, j, _x, y) => { p.ao = j < 2 ? 0.35 : 0.9; p.up = y; } });
}
