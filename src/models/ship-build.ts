/** Baukasten für Schiffe: schreibt Dreiecke direkt in Felder, damit am Schluss ein einziges Netz bleibt. */
import { BufferAttribute, BufferGeometry, Color, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Box } from '../core/flight.ts';

export type V3 = readonly [number, number, number];
export type P2 = readonly [number, number];

/** 0 normal · 1 Rumpf (Wasserpass, nass) · 2 kein Russ · 3 Deck (Landemarke) · 4 Inneres an der Bruchstelle */
export type Kind = 0 | 1 | 2 | 3 | 4;

export interface Paint {
  color: number;
  rough: number;
  metal: number;
  /** Schmutz und Farbunterschiede 0…1 */
  wear: number;
  /** Plattennähte und Beulen 0…1 */
  panel: number;
  rust: number;
  /** eigenes Licht 0…1 */
  glow: number;
  kind: Kind;
}
const BASE: Paint = { color: 0x808080, rough: 0.7, metal: 0, wear: 0.5, panel: 0, rust: 0, glow: 0, kind: 0 };

export interface Place { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; s?: number }

export interface WindowRow {
  /** Unter- und Oberkante über dem Wandfuss */
  y0: number;
  y1: number;
  /** Scheibenbreite und Steg */
  w: number;
  gap: number;
  /** Abstand zu den Wandenden */
  margin?: number;
  /** Anteil erleuchteter Scheiben */
  lit?: number;
  inset?: number;
}

export interface TubeOptions { closed?: boolean; caps?: boolean; thin?: boolean; radius?: (t: number) => number }

const tmpColor = new Color();
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const mix3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Kleiner Zufall mit festem Anfang */
export const random = (seed: number): (() => number) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export class Builder {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];
  private readonly surf: number[] = [];
  private readonly extra: number[] = [];
  private readonly kind: number[] = [];
  private readonly cut: number[] = [];
  private readonly solid: number[] = [];
  private readonly thin: number[] = [];
  private paintNow: Paint = BASE;
  private rgb: V3 = [0.5, 0.5, 0.5];
  private matrix: Matrix4 | null = null;
  private flip = false;
  private isThin = false;
  private isWhole = false;
  /** Körper für die Verschattung in Ecken */
  readonly shade: Box[] = [];
  /** Räume für das Innere an der Bruchstelle */
  readonly rooms: Box[] = [];
  readonly hits: Box[] = [];
  readonly rnd: () => number;

  constructor(seed = 1) {
    this.rnd = random(seed);
  }

  paint(color: number, p: Partial<Omit<Paint, 'color'>> = {}): this {
    this.paintNow = { ...BASE, ...p, color };
    tmpColor.setHex(color);
    this.rgb = [tmpColor.r, tmpColor.g, tmpColor.b];
    return this;
  }

  /** Alles in fn verschoben und gedreht */
  at(p: Place, fn: () => void): void {
    const s = p.s ?? 1;
    const own = new Matrix4().compose(
      new Vector3(p.x ?? 0, p.y ?? 0, p.z ?? 0),
      new Quaternion().setFromEuler(new Euler(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0, 'YZX')),
      new Vector3(s, s, s)
    );
    const before = this.matrix;
    this.matrix = before ? before.clone().multiply(own) : own;
    fn();
    this.matrix = before;
  }

  /** Steuerbord und gespiegelt Backbord */
  both(fn: (side: 1 | -1) => void): void {
    fn(1);
    const before = this.matrix;
    const mirror = new Matrix4().makeScale(1, 1, -1);
    this.matrix = before ? before.clone().multiply(mirror) : mirror;
    this.flip = !this.flip;
    fn(-1);
    this.flip = !this.flip;
    this.matrix = before;
  }

  /** Teil geht beim Bruch als Ganzes in eine Hälfte; x = Ort, der darüber entscheidet (sonst seine Mitte) */
  whole(fn: () => void, x?: number): void {
    if (this.isWhole) return fn();
    const from = this.pos.length / 3;
    this.isWhole = true;
    fn();
    this.isWhole = false;
    const to = this.pos.length / 3;
    if (to === from) return;
    let sum = 0;
    for (let i = from; i < to; i++) sum += this.pos[i * 3]!;
    for (let i = from; i < to; i++) {
      this.cut[i * 2] = x ?? sum / (to - from);
      this.cut[i * 2 + 1] = 0;
    }
  }

  /** Dünnes wie Reling und Antennen: zählt nicht als Trefferfläche */
  fine(fn: () => void): void {
    const before = this.isThin;
    this.isThin = true;
    fn();
    this.isThin = before;
  }

  vertex(p: V3, n: V3, u: number, v: number): number {
    let [x, y, z] = p;
    let [nx, ny, nz] = n;
    if (this.matrix) {
      const e = this.matrix.elements;
      [x, y, z] = [
        e[0]! * x + e[4]! * y + e[8]! * z + e[12]!,
        e[1]! * x + e[5]! * y + e[9]! * z + e[13]!,
        e[2]! * x + e[6]! * y + e[10]! * z + e[14]!
      ];
      [nx, ny, nz] = norm([
        e[0]! * nx + e[4]! * ny + e[8]! * nz,
        e[1]! * nx + e[5]! * ny + e[9]! * nz,
        e[2]! * nx + e[6]! * ny + e[10]! * nz
      ]);
    }
    const q = this.paintNow;
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.uv.push(u, v);
    this.col.push(this.rgb[0], this.rgb[1], this.rgb[2]);
    this.surf.push(q.rough, q.metal, q.wear, q.panel);
    this.extra.push(q.glow, 1, q.rust, 0);
    this.kind.push(q.kind);
    this.cut.push(x, this.isThin ? 0.12 : 1);
    return this.pos.length / 3 - 1;
  }

  tri(a: number, b: number, c: number): void {
    const list = this.isThin ? this.thin : this.solid;
    if (this.flip) list.push(a, c, b);
    else list.push(a, b, c);
  }

  /** Masse in Metern je nach Blickrichtung der Fläche */
  private flatUv(p: V3, n: V3): P2 {
    if (Math.abs(n[1]) > 0.75) return [p[0], p[2]];
    return Math.abs(n[2]) >= Math.abs(n[0]) ? [p[0], p[1]] : [p[2], p[1]];
  }

  /** Ebenes Viereck, von aussen gegen den Uhrzeigersinn (a unten links) */
  quad(a: V3, b: V3, c: V3, d: V3, nu = 1, nv = 1): void {
    const n = norm(cross(sub(c, a), sub(d, b)));
    const first: number[] = [];
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const p = mix3(mix3(a, b, i / nu), mix3(d, c, i / nu), j / nv);
        const [u, v] = this.flatUv(p, n);
        first.push(this.vertex(p, n, u, v));
      }
    }
    const w = nu + 1;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const k = j * w + i;
        this.tri(first[k]!, first[k + 1]!, first[k + w + 1]!);
        this.tri(first[k]!, first[k + w + 1]!, first[k + w]!);
      }
    }
  }

  /** Ebenes Vieleck als Fächer (gegen den Uhrzeigersinn von aussen) */
  fan(points: readonly V3[], n: V3): void {
    const c: V3 = [
      points.reduce((s, p) => s + p[0], 0) / points.length,
      points.reduce((s, p) => s + p[1], 0) / points.length,
      points.reduce((s, p) => s + p[2], 0) / points.length
    ];
    const m = this.vertex(c, n, ...this.flatUv(c, n));
    const ids = points.map((p) => this.vertex(p, n, ...this.flatUv(p, n)));
    for (let i = 0; i < ids.length; i++) this.tri(m, ids[i]!, ids[(i + 1) % ids.length]!);
  }

  /**
   * Glatte Fläche aus einem Punktgitter rows[j][i]; i läuft nach rechts, j nach oben (von aussen gesehen).
   * uv optional, sonst Bogenlängen in Metern.
   */
  surface(rows: readonly (readonly V3[])[], o: { closed?: boolean; uv?: (p: V3, i: number, j: number) => P2 } = {}): void {
    const nj = rows.length;
    const ni = rows[0]!.length;
    const ids: number[][] = [];
    const vLen = new Float64Array(ni);
    for (let j = 0; j < nj; j++) {
      const line: number[] = [];
      let uLen = 0;
      for (let i = 0; i < ni; i++) {
        const p = rows[j]![i]!;
        const left = o.closed && i === 0 ? rows[j]![ni - 2]! : rows[j]![Math.max(0, i - 1)]!;
        const right = o.closed && i === ni - 1 ? rows[j]![1]! : rows[j]![Math.min(ni - 1, i + 1)]!;
        let du = sub(right, left);
        const dv = sub(rows[Math.min(nj - 1, j + 1)]![i]!, rows[Math.max(0, j - 1)]![i]!);
        if (len(du) < 1e-7) {
          // Pol: Richtung aus der Nachbarreihe
          const jj = j === 0 ? 1 : j - 1;
          const l2 = o.closed && i === 0 ? rows[jj]![ni - 2]! : rows[jj]![Math.max(0, i - 1)]!;
          const r2 = o.closed && i === ni - 1 ? rows[jj]![1]! : rows[jj]![Math.min(ni - 1, i + 1)]!;
          du = sub(r2, l2);
        }
        if (i > 0) uLen += len(sub(p, rows[j]![i - 1]!));
        if (j > 0) vLen[i]! += len(sub(p, rows[j - 1]![i]!));
        const n = norm(cross(du, dv));
        const [u, v] = o.uv ? o.uv(p, i, j) : [uLen, vLen[i]!];
        line.push(this.vertex(p, n, u, v));
      }
      ids.push(line);
    }
    for (let j = 0; j < nj - 1; j++) {
      for (let i = 0; i < ni - 1; i++) {
        const [a, b, c, d] = [rows[j]![i]!, rows[j]![i + 1]!, rows[j + 1]![i + 1]!, rows[j + 1]![i]!];
        if (len(sub(a, b)) > 1e-6) this.tri(ids[j]![i]!, ids[j]![i + 1]!, ids[j + 1]![i + 1]!);
        if (len(sub(c, d)) > 1e-6) this.tri(ids[j]![i]!, ids[j + 1]![i + 1]!, ids[j + 1]![i]!);
      }
    }
  }

  /** Einfacher Quader; ohne Boden, wenn er aufsteht */
  box(cx: number, y0: number, cz: number, sx: number, sy: number, sz: number, o: { bottom?: boolean; shade?: boolean } = {}): void {
    const [x0, x1, z0, z1, y1] = [cx - sx / 2, cx + sx / 2, cz - sz / 2, cz + sz / 2, y0 + sy];
    this.prism([[x0, z1], [x1, z1], [x1, z0], [x0, z0]], y0, y1, { bottom: o.bottom });
    if (o.shade) this.addShade([x0, y0, z0], [x1, y1, z1]);
  }

  /** Quader mit gebrochenen, weich glänzenden Kanten */
  soft(cx: number, y0: number, cz: number, sx: number, sy: number, sz: number, r: number, seg = 2, shape?: (p: V3) => V3): void {
    const h: V3 = [sx / 2, sy / 2, sz / 2];
    const cy = y0 + sy / 2;
    const steps = (half: number): number[] => {
      const out: number[] = [];
      for (let i = 0; i <= seg; i++) out.push(-half + r * (1 - Math.cos((i / seg) * Math.PI * 0.5)));
      for (let i = seg; i >= 0; i--) out.push(half - r * (1 - Math.cos((i / seg) * Math.PI * 0.5)));
      return out;
    };
    const at = (p: V3): V3 => {
      const q: V3 = [clamp(p[0], -h[0] + r, h[0] - r), clamp(p[1], -h[1] + r, h[1] - r), clamp(p[2], -h[2] + r, h[2] - r)];
      const n = norm(sub(p, q));
      const out: V3 = [cx + q[0] + n[0] * r, cy + q[1] + n[1] * r, cz + q[2] + n[2] * r];
      return shape ? shape(out) : out;
    };
    const [X, Y, Z] = [steps(h[0]), steps(h[1]), steps(h[2])];
    const back = (l: number[]): number[] => [...l].reverse();
    this.surface(Y.map((y) => X.map((x) => at([x, y, h[2]]))));
    this.surface(Y.map((y) => back(X).map((x) => at([x, y, -h[2]]))));
    this.surface(Y.map((y) => back(Z).map((z) => at([h[0], y, z]))));
    this.surface(Y.map((y) => Z.map((z) => at([-h[0], y, z]))));
    this.surface(back(Z).map((z) => X.map((x) => at([x, h[1], z]))));
    this.surface(Z.map((z) => X.map((x) => at([x, -h[1], z]))));
  }

  /** Körper aus Grundriss; foot und top gleich viele Punkte, Reihenfolge: Steuerbord nach vorn, dann rundum */
  prism(foot: readonly P2[], y0: number, y1: number, o: {
    top?: readonly P2[]; cap?: boolean; bottom?: boolean; rows?: number; cols?: number;
    windows?: (side: number) => WindowRow | readonly WindowRow[] | undefined; capY?: (x: number, z: number) => number;
  } = {}): void {
    const top = o.top ?? foot;
    const count = foot.length;
    for (let i = 0; i < count; i++) {
      const k = (i + 1) % count;
      const a: V3 = [foot[i]![0], y0, foot[i]![1]];
      const b: V3 = [foot[k]![0], y0, foot[k]![1]];
      if (len(sub(a, b)) < 1e-4) continue;
      const c: V3 = [top[k]![0], y1, top[k]![1]];
      const d: V3 = [top[i]![0], y1, top[i]![1]];
      const win = o.windows?.(i);
      if (win) this.wall(a, b, c, d, Array.isArray(win) ? win : [win as WindowRow]);
      else this.quad(a, b, c, d, o.cols ?? 1, o.rows ?? 1);
    }
    if (o.cap !== false) {
      const pts = top.map((p): V3 => [p[0], y1, p[1]]);
      if (pts.length === 4) this.quad(pts[0]!, pts[1]!, pts[2]!, pts[3]!);
      else this.fan(pts, [0, 1, 0]);
    }
    if (o.bottom) this.fan(foot.map((p): V3 => [p[0], y0, p[1]]).reverse(), [0, -1, 0]);
  }

  /** Wand mit eingelassenen Fenstern (keine übereinander liegenden Flächen, also kein Flimmern) */
  wall(a: V3, b: V3, c: V3, d: V3, wins: readonly WindowRow[]): void {
    const width = len(sub(b, a));
    const height = len(sub(mix3(d, c, 0.5), mix3(a, b, 0.5)));
    const n = norm(cross(sub(c, a), sub(d, b)));
    const at = (u: number, v: number, depth = 0): V3 => {
      const p = mix3(mix3(a, b, u), mix3(d, c, u), v);
      return [p[0] - n[0] * depth, p[1] - n[1] * depth, p[2] - n[2] * depth];
    };
    let low = 0;
    const wallPaint = this.paintNow;
    const plain = (v0: number, v1: number): void => {
      if (v1 - v0 > 1e-4) this.quad(at(0, v0), at(1, v0), at(1, v1), at(0, v1), 1, v0 === 0 && height > 1.6 ? 2 : 1);
    };
    for (const w of wins) {
      const margin = w.margin ?? 0.4;
      const count = Math.floor((width - 2 * margin + w.gap) / (w.w + w.gap));
      const [v0, v1] = [w.y0 / height, w.y1 / height];
      if (count < 1) continue;
      plain(low, v0);
      const used = count * w.w + (count - 1) * w.gap;
      let u = 0;
      const depth = w.inset ?? 0.06;
      for (let i = 0; i < count; i++) {
        const u0 = ((width - used) / 2 + i * (w.w + w.gap)) / width;
        const u1 = u0 + w.w / width;
        this.quad(at(u, v0), at(u0, v0), at(u0, v1), at(u, v1));
        const o = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)] as const;
        const q = [at(u0, v0, depth), at(u1, v0, depth), at(u1, v1, depth), at(u0, v1, depth)] as const;
        for (let e = 0; e < 4; e++) this.quad(o[e]!, o[(e + 1) % 4]!, q[(e + 1) % 4]!, q[e]!);
        const lit = this.rnd() < (w.lit ?? 0);
        this.glass(lit ? 0.5 + this.rnd() * 0.5 : 0);
        this.quad(q[0]!, q[1]!, q[2]!, q[3]!);
        this.paint(wallPaint.color, wallPaint);
        u = u1;
      }
      this.quad(at(u, v0), at(1, v0), at(1, v1), at(u, v1));
      low = v1;
    }
    plain(low, 1);
  }

  /** Dunkles Glas, wahlweise von innen beleuchtet */
  glass(glow = 0): this {
    return this.paint(glow > 0 ? 0xffb56a : 0x46545e, { rough: 0.07, metal: glow > 0 ? 0 : 1, wear: 0.15, glow });
  }

  /** Rohr zwischen zwei Punkten, auch konisch. caps: 1 = Ende a, 2 = Ende b, 3 = beide */
  cyl(a: V3, b: V3, r0: number, r1 = r0, seg = 10, caps = 3): void {
    const dir = norm(sub(b, a));
    const side = norm(cross(Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], dir));
    const up = cross(dir, side);
    const ring = (c: V3, r: number): V3[] => {
      const out: V3[] = [];
      for (let i = 0; i <= seg; i++) {
        const t = (i / seg) * Math.PI * 2;
        const [s, k] = [Math.cos(t) * r, Math.sin(t) * r];
        out.push([c[0] + side[0] * s + up[0] * k, c[1] + side[1] * s + up[1] * k, c[2] + side[2] * s + up[2] * k]);
      }
      return out;
    };
    const [ra, rb] = [ring(a, r0), ring(b, r1)];
    this.surface([ra, rb], { closed: true });
    if (caps & 2 && r1 > 1e-3) this.fan(rb.slice(0, seg), dir);
    if (caps & 1 && r0 > 1e-3) this.fan(ra.slice(0, seg).reverse(), [-dir[0], -dir[1], -dir[2]]);
  }

  /** Schlauch entlang einer Linie, ohne Verdrehen */
  tube(path: readonly V3[], r: number, seg = 8, o: TubeOptions = {}): void {
    const count = path.length;
    const rows: V3[][] = [];
    let side: V3 = [0, 0, 0];
    for (let j = 0; j < count; j++) {
      const before = o.closed && j === 0 ? path[count - 2]! : path[Math.max(0, j - 1)]!;
      const after = o.closed && j === count - 1 ? path[1]! : path[Math.min(count - 1, j + 1)]!;
      const dir = norm(sub(after, before));
      if (j === 0) side = norm(cross(Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], dir));
      else {
        const k = side[0] * dir[0] + side[1] * dir[1] + side[2] * dir[2];
        side = norm([side[0] - dir[0] * k, side[1] - dir[1] * k, side[2] - dir[2] * k]);
      }
      const up = cross(dir, side);
      const rr = r * (o.radius?.(j / (count - 1)) ?? 1);
      const row: V3[] = [];
      for (let i = 0; i <= seg; i++) {
        const t = (i / seg) * Math.PI * 2;
        const [s, k] = [Math.cos(t) * rr, Math.sin(t) * rr];
        const c = path[j]!;
        row.push([c[0] + side[0] * s + up[0] * k, c[1] + side[1] * s + up[1] * k, c[2] + side[2] * s + up[2] * k]);
      }
      rows.push(row);
    }
    const build = (): void => {
      this.surface(rows, { closed: true });
      if (o.caps) {
        const first = norm(sub(path[0]!, path[1]!));
        const last = norm(sub(path[count - 1]!, path[count - 2]!));
        this.fan(rows[0]!.slice(0, seg).reverse(), first);
        this.fan(rows[count - 1]!.slice(0, seg), last);
      }
    };
    if (o.thin) this.fine(build);
    else build();
  }

  /** Kugel oder Ellipsoid; from/to in Grad von unten (0) bis oben (180) */
  ball(c: V3, rx: number, ry = rx, rz = rx, seg = 16, rings = 10, from = 0, to = 180): void {
    const rows: V3[][] = [];
    for (let j = 0; j <= rings; j++) {
      const f = ((from + ((to - from) * j) / rings) * Math.PI) / 180;
      const row: V3[] = [];
      for (let i = 0; i <= seg; i++) {
        const t = -(i / seg) * Math.PI * 2;
        row.push([c[0] + Math.sin(f) * Math.cos(t) * rx, c[1] - Math.cos(f) * ry, c[2] + Math.sin(f) * Math.sin(t) * rz]);
      }
      rows.push(row);
    }
    this.surface(rows, { closed: true });
  }

  addShade(min: V3, max: V3): void {
    this.shade.push({ min: [...min], max: [...max] });
  }
  addRoom(min: V3, max: V3): void {
    this.rooms.push({ min: [...min], max: [...max] });
  }
  addHit(min: V3, max: V3): void {
    this.hits.push({ min: [...min], max: [...max] });
  }

  /**
   * Weiche Schatten in Ecken: tastet vor jeder Fläche ab, wie nah das nächste Hindernis ist.
   * ground = Abstand zu Deck und Schanzkleid.
   */
  bakeShade(ground: (x: number, y: number, z: number) => number, scale: number): void {
    const count = this.pos.length / 3;
    const isThin = new Uint8Array(count);
    for (const i of this.thin) isThin[i] = 1;
    const reach = [0.35 * scale, 1.0 * scale, 2.6 * scale];
    const weight = [0.3, 0.34, 0.3];
    const boxes = this.shade.flatMap((b) => [...b.min, ...b.max]);
    const far = reach[2]!;
    for (let i = 0; i < count; i++) {
      if (isThin[i] || this.kind[i] === 2) continue;
      const [x, y, z] = [this.pos[i * 3]!, this.pos[i * 3 + 1]!, this.pos[i * 3 + 2]!];
      const [nx, ny, nz] = [this.nor[i * 3]!, this.nor[i * 3 + 1]!, this.nor[i * 3 + 2]!];
      let open = 1;
      const near: number[] = [];
      for (let b = 0; b < boxes.length; b += 6) {
        const [dx, dy, dz] = [
          Math.max(boxes[b]! - x, x - boxes[b + 3]!), Math.max(boxes[b + 1]! - y, y - boxes[b + 4]!), Math.max(boxes[b + 2]! - z, z - boxes[b + 5]!)
        ];
        const gap = Math.max(dx, dy, dz);
        // was im Kasten selbst liegt, gehört zu ihm und beschattet sich nicht
        if (gap < 2 * far && gap > -0.004) near.push(b);
      }
      for (let k = 0; k < 3; k++) {
        const d = reach[k]!;
        const [px, py, pz] = [x + nx * d, y + ny * d, z + nz * d];
        let sd = Math.min(d, ground(px, py, pz));
        for (const b of near) {
          const dx = Math.max(boxes[b]! - px, px - boxes[b + 3]!);
          const dy = Math.max(boxes[b + 1]! - py, py - boxes[b + 4]!);
          const dz = Math.max(boxes[b + 2]! - pz, pz - boxes[b + 5]!);
          const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0));
          sd = Math.min(sd, outside + Math.min(Math.max(dx, dy, dz), 0));
        }
        open -= weight[k]! * clamp((d - sd) / d, 0, 1);
      }
      this.extra[i * 4 + 1] = clamp(open, 0.12, 1);
    }
  }

  /** nimmt das Netz eines anderen Baukastens auf */
  merge(o: Builder): void {
    const base = this.pos.length / 3;
    const add = (to: number[], from: readonly number[], shift = 0): void => { for (const v of from) to.push(v + shift); };
    add(this.pos, o.pos); add(this.nor, o.nor); add(this.uv, o.uv); add(this.col, o.col); add(this.surf, o.surf);
    add(this.extra, o.extra); add(this.kind, o.kind); add(this.cut, o.cut);
    add(this.solid, o.solid, base); add(this.thin, o.thin, base);
  }

  /** Feste Verschattung nach Ort (für das Innere der Bruchstelle) */
  shadeBy(f: (x: number, y: number, z: number) => number): void {
    for (let i = 0; i < this.pos.length / 3; i++) {
      this.extra[i * 4 + 1] = clamp(f(this.pos[i * 3]!, this.pos[i * 3 + 1]!, this.pos[i * 3 + 2]!), 0, 1);
    }
  }

  get triangles(): number {
    return (this.solid.length + this.thin.length) / 3;
  }
  /** Anzahl Indizes der festen Teile (stehen vorn im Netz) */
  get solidCount(): number {
    return this.solid.length;
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    const count = this.pos.length / 3;
    const bytes = (list: number[], size: number): BufferAttribute => {
      const out = new Uint8Array(list.length);
      for (let i = 0; i < list.length; i++) out[i] = Math.round(clamp(list[i]!, 0, 1) * 255);
      return new BufferAttribute(out, size, true);
    };
    const normals = new Int16Array(count * 4);
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) normals[i * 4 + k] = Math.round(this.nor[i * 3 + k]! * 32767);
    // 4. Wert = Art der Fläche
    for (let i = 0; i < count; i++) this.extra[i * 4 + 3] = this.kind[i]! / 4;
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(normals, 4, true));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.setAttribute('aSurf', bytes(this.surf, 4));
    g.setAttribute('aExtra', bytes(this.extra, 4));
    g.setAttribute('aCut', new BufferAttribute(new Float32Array(this.cut), 2));
    const all = this.solid.concat(this.thin);
    g.setIndex(new BufferAttribute(count > 65535 ? new Uint32Array(all) : new Uint16Array(all), 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}
