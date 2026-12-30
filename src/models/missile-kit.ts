/** Raketen: Farbtöne und der Baukasten, der aus Drehkörpern, Platten und Rohren eine Form macht */
import { BufferAttribute, BufferGeometry, Color, Matrix4, Quaternion, Vector3 } from 'three';
import { COLORS, type SectionId, sectionPart, type Trim, trimKey } from '../core/parts.ts';

/** Radius des Körpers = Anschluss aller Teile */
export const RADIUS = 0.225;
/** Achse eines Seitenstapels, in Metern neben der Rumpfachse */
export const RACK_AXIS = 2 * RADIUS + 0.07;
export const R = RADIUS;
export const GIRTH = 2 * Math.PI * R;
/** Länge einer Kachel der Blechtextur in Metern (Umfang × HULL_V) */
export const HULL_V = 1.6;
export const lengthOf = (id: SectionId): number => sectionPart(id).length;
// ───────────────────────────── Farbtöne ─────────────────────────────

/** Oberfläche: Farbe (linear), Metall, Rauheit, Kantenabrieb, Blechfugen (negativ = im Schatten) */
export interface Tone { c: readonly [number, number, number]; m: number; r: number; w: number; h: number; /** blankes Metall, das sich trotzdem lackieren lässt */ bare?: true }
export function tone(hex: number, m: number, r: number, w = 0, h = 0): Tone {
  const c = new Color(hex);
  return { c: [c.r, c.g, c.b], m, r, w, h };
}
export const paint = (hex: number, r = 0.52, h = 0): Tone => tone(hex, 0, r, 0.95, h);
export const STEEL = tone(0xa9adb0, 1, 0.34);
export const IRON = tone(0x64686c, 1, 0.44);
export const DARK_IRON = tone(0x3a3d41, 1, 0.5);
export const RUBBER = tone(0x191b1d, 0, 0.82);
export const VOID = tone(0x0a0b0c, 0, 0.95, 0, -1);
export const SOOT = tone(0x1b1a1a, 0.6, 0.75, 0, -0.8);
export const GLASS = tone(0x4b6478, 0.95, 0.05);
export const IRIS = tone(0x8f9498, 1, 0.2);
export const PUPIL = tone(0x7c2c16, 0.9, 0.07);
export const BRASS = tone(0x9a8042, 1, 0.34);
/** Kriegsjahre: stumpfes Oliv, Blechüberlappung etwas dunkler, gelber Ring = scharf geladen */
export const OLIVE = paint(0x595d48, 0.66, 1);
export const LAP = paint(0x4f5440, 0.62, 0.8);
export const YELLOW = paint(0xa98a2e, 0.62, 0.7);
export const RED = paint(0x521f19, 0.6);
export const MARK = paint(0x8d8b80, 0.6);
/** Zweite Farbe der Streifen und Karos, passend zu COLORS */
const ACCENTS = [0xb9bcb8, 0x86281e, 0x33291d, 0xa3966b, 0xb9bcb8, 0xb9bcb8, 0x1d2023, 0xb08a1e].map((hex) => tone(hex, 0, 0.5).c);
/** Muster im Shader: 1 Tarnung, 2 Streifen, 3 Karo, + 4 Kohlefaser */
const WEAVE = 4;
/** Lack eines Teils: färbt die lackierten Töne um, Schrauben, Ringe und Warnzeichen bleiben */
class Coat {
  private trim: Trim;
  private main = 0;
  private done = new Map<Tone, Tone>();
  readonly accent: readonly [number, number, number];
  readonly code: number;

  constructor(trim: Trim) {
    this.trim = trim;
    this.accent = trim.tint ? (new Color(COLORS[trim.tint]!.hex).toArray() as [number, number, number]) : ACCENTS[trim.color ?? 0]!;
    this.code = (trim.wrap ?? 0) + (trim.metal === 'carbon' && !trim.color ? WEAVE : 0);
  }
  static covers(t: Tone): boolean {
    return (t.bare || (t.m === 0 && t.w > 0.5)) && t !== RED && t !== MARK && t !== OCHRE;
  }
  over(t: Tone): Tone {
    const { color, metal } = this.trim;
    if ((!color && !metal) || !Coat.covers(t)) return t;
    let out = this.done.get(t);
    if (!out) {
      const light = (c: Tone['c']) => c[0] * 0.21 + c[1] * 0.72 + c[2] * 0.07;
      // erster lackierter Ton = Hauptton; dunklere und hellere Felder bleiben erkennbar
      this.main ||= light(t.c);
      const k = Math.min(1.3, Math.max(0.68, Math.sqrt(light(t.c) / this.main)));
      const by = (c: Tone['c'], f: number): Tone['c'] => [c[0] * f, c[1] * f, c[2] * f];
      if (color) out = { ...t, c: by(new Color(COLORS[color]!.hex).toArray() as [number, number, number], k), m: 0, w: 0.95, r: Math.min(t.r, 0.5) };
      else if (metal === 'steel') out = { ...t, c: by([0.4, 0.405, 0.42], k), m: 1, r: 0.4, w: 0 };
      else if (metal === 'titan') out = { ...t, c: by([0.25, 0.228, 0.2], k), m: 1, r: 0.36, w: 0 };
      // Tarnhaut: matt, fast ohne Glanz und Abrieb
      else if (metal === 'stealth') out = { ...t, c: by([0.03, 0.033, 0.038], k), m: 0, r: 0.86, w: 0.6, h: 0 };
      else out = { ...t, c: by([0.021, 0.022, 0.024], k), r: 0.34, w: 0.95, h: 0 };
      this.done.set(t, out);
    }
    return out;
  }
}
// ───────────────────────────── Geometrie-Baukasten ─────────────────────────────

export type P = readonly [number, number, Tone?];
export type V = readonly [number, number, number];
/** Sammelt Flächen für eine einzige Geometrie (ein Zeichenaufruf). */
export class Builder {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private dec: number[] = [];
  private col: number[] = [];
  private pbr: number[] = [];
  private idx: number[] = [];
  private dye: number[] = [];
  private m = new Matrix4();
  private p = new Vector3();
  private coat: Coat | null;
  /** Abwicklung des letzten langen Drehteils: z → Texturlage, damit Muster unter Aufdrucken weiterlaufen */
  private trail: [number, number][] = [];

  /** trägt eine Aufschrift: ohne Kabelkanal und Hinweisschilder darunter */
  readonly clean: boolean;

  constructor(trim?: Trim) {
    this.clean = !!trim?.decal;
    this.coat = trim && (trim.color || trim.metal || trim.wrap) ? new Coat(trim) : null;
  }

  get count(): number { return this.pos.length / 3; }

  /** Zeichnet innerhalb von draw um m verschoben/gedreht */
  at(m: Matrix4, draw: () => void): void {
    const old = this.m.clone();
    this.m.multiply(m);
    draw();
    this.m.copy(old);
  }

  /** draw rundherum, z = Drehung um die Längsachse; lokale +Y zeigt nach aussen */
  around(count: number, start: number, draw: (i: number) => void): void {
    for (let i = 0; i < count; i++) {
      this.at(new Matrix4().makeRotationZ(start + (i / count) * 2 * Math.PI - Math.PI / 2), () => draw(i));
    }
  }

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, t: Tone, wear = 0, du = 0, dv = 0): number {
    const p = this.p.set(x, y, z).applyMatrix4(this.m);
    this.pos.push(p.x, p.y, p.z);
    p.set(nx, ny, nz).transformDirection(this.m);
    this.nor.push(p.x, p.y, p.z);
    this.uv.push(u, v);
    this.dec.push(du, dv);
    const { coat } = this;
    if (coat) {
      const covered = coat.code > 0 && Coat.covers(t);
      t = coat.over(t);
      if (covered) this.dye.push(...coat.accent.map((c) => Math.round(Math.sqrt(c) * 255)), coat.code);
      else this.dye.push(0, 0, 0, 0);
    } else this.dye.push(0, 0, 0, 0);
    this.col.push(t.c[0], t.c[1], t.c[2]);
    this.pbr.push(t.m, t.r, wear * t.w, t.h);
    return this.count - 1;
  }

  tri(a: number, b: number, c: number): void { this.idx.push(a, b, c); }

  /** Ebenes Vieleck; dreht sich selbst nach aussen (normal). Punkte im Kreis. */
  poly(points: readonly V[], normals: V | readonly V[], t: Tone, wear: number | readonly number[] = 0): void {
    const each = Array.isArray(normals[0]) ? (normals as readonly V[]) : null;
    const n = each ? each[0]! : (normals as V);
    const [a, b, c] = [points[0]!, points[1]!, points[2]!];
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const s = each ? each.reduce((q, k) => [q[0] + k[0], q[1] + k[1], q[2] + k[2]], [0, 0, 0]) : n;
    const flip = (e[1] * f[2] - e[2] * f[1]) * s[0]! + (e[2] * f[0] - e[0] * f[2]) * s[1]! + (e[0] * f[1] - e[1] * f[0]) * s[2]! < 0;
    // Texturachsen nach der grössten Richtung der Normale
    const ax = Math.abs(n[0]);
    const ay = Math.abs(n[1]);
    const az = Math.abs(n[2]);
    const ids = points.map((p, i) => {
      const k = each ? each[i]! : n;
      const uv: [number, number] = ax >= ay && ax >= az ? [p[1], p[2]] : ay >= az ? [p[0], p[2]] : [p[0], p[1]];
      return this.vertex(p[0], p[1], p[2], k[0], k[1], k[2], uv[0] + 0.31, uv[1] + 0.17, t, typeof wear === 'number' ? wear : wear[i]!);
    });
    for (let i = 1; i < ids.length - 1; i++) {
      if (flip) this.tri(ids[0]!, ids[i + 1]!, ids[i]!);
      else this.tri(ids[0]!, ids[i]!, ids[i + 1]!);
    }
  }

  /**
   * Drehteil: Profil [Radius, z] von vorn nach hinten (und innen wieder nach vorn).
   * Ein Tone in der Liste gilt ab dort; ein Tone am Punkt gibt weiche Übergänge.
   * Knicke nach aussen werden fein gerundet und reiben sich ab, damit Kanten Licht fangen.
   */
  turn(items: readonly (P | Tone)[], seg = 64, bevel = 0.004, v0 = 0): void {
    interface Pt { r: number; z: number; a: Tone; b: Tone; round?: boolean }
    let cur = STEEL;
    let pts: Pt[] = [];
    for (const it of items) {
      if (!Array.isArray(it)) {
        cur = it as Tone;
        const last = pts.at(-1);
        if (last) last.b = cur;
      } else {
        const [r, z, own] = it as P;
        pts.push({ r, z, a: own ?? cur, b: own ?? cur });
      }
    }
    pts = pts.filter((p, i) => i === 0 || Math.hypot(p.r - pts[i - 1]!.r, p.z - pts[i - 1]!.z) > 1e-6);
    const dir = (p: Pt, q: Pt): [number, number, number] => {
      const l = Math.hypot(q.r - p.r, q.z - p.z);
      return [(q.r - p.r) / l, (q.z - p.z) / l, l];
    };
    const out: Pt[] = [];
    pts.forEach((p, i) => {
      const before = pts[i - 1];
      const after = pts[i + 1];
      if (before && after) {
        const d1 = dir(before, p);
        const d2 = dir(p, after);
        const cos = d1[0] * d2[0] + d1[1] * d2[1];
        const convex = d2[0] * d1[1] - d2[1] * d1[0] < 0;
        const c = Math.min(bevel, d1[2] * 0.3, d2[2] * 0.3);
        if (cos < 0.85 && convex && c > 0.0004) {
          out.push({ r: p.r - d1[0] * c, z: p.z - d1[1] * c, a: p.a, b: p.a, round: true });
          out.push({ r: p.r + d2[0] * c, z: p.z + d2[1] * c, a: p.b, b: p.b });
          return;
        }
      }
      out.push(p);
    });

    const n = out.length - 1;
    const normals = Array.from({ length: n }, (_, i) => {
      const d = dir(out[i]!, out[i + 1]!);
      return [d[1], -d[0]] as [number, number];
    });
    const joint = (i: number): [number, number] => {
      // gemeinsame Normale am Punkt i, falls der Übergang weich ist
      const a = normals[i - 1]!;
      const b = normals[i]!;
      const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
      return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
    };
    const soft = (i: number) => i > 0 && i < n && normals[i - 1]![0] * normals[i]![0] + normals[i - 1]![1] * normals[i]![1] >= 0.85;

    let prev = '';
    let ring = -1;
    const emit = (r: number, z: number, nr: number, nz: number, t: Tone, wear: number, v: number): number => {
      const key = `${r.toFixed(5)},${z.toFixed(5)},${nr.toFixed(3)},${nz.toFixed(3)},${wear},${t.c.join()},${t.m},${t.r},${t.h}`;
      if (key === prev) return ring;
      prev = key;
      ring = this.count;
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * 2 * Math.PI - Math.PI / 2;
        const cs = Math.cos(a);
        const sn = Math.sin(a);
        this.vertex(r * cs, r * sn, z, nr * cs, nr * sn, nz, (i / seg) * GIRTH, v, t, wear);
      }
      return ring;
    };
    const join = (a: number, b: number, tipA: boolean, tipB: boolean) => {
      for (let i = 0; i < seg; i++) {
        if (!tipA) this.tri(a + i, a + i + 1, b + i);
        if (!tipB) this.tri(a + i + 1, b + i + 1, b + i);
      }
    };
    let v = v0;
    const whole = out[n]!.z - out[0]!.z > 0.15;
    if (whole) this.trail = [];
    for (let i = 0; i < n; i++) {
      if (whole) this.trail.push([out[i]!.z, v]);
      const p = out[i]!;
      const q = out[i + 1]!;
      const [dr, dz, len] = dir(p, q);
      const flat = normals[i]!;
      const bev = p.round === true;
      const n0 = bev ? normals[i - 1]! : soft(i) && !out[i - 1]?.round ? joint(i) : flat;
      const n1 = bev ? normals[i + 1]! : soft(i + 1) && !q.round ? joint(i + 1) : flat;
      const w0 = p.b.w > 0 && (bev || out[i - 1]?.round) ? 1 : 0;
      const w1 = q.a.w > 0 && (bev || q.round) ? 1 : 0;
      let a = emit(p.r, p.z, n0[0], n0[1], p.b, w0, v);
      let tip = p.r < 1e-5;
      // Abrieb bleibt nahe an der Kante
      const near = Math.min(0.016, len * 0.3);
      if (!bev && w0 && p.b.w > 0 && len > 0.012) {
        const b = emit(p.r + dr * near, p.z + dz * near, n0[0], n0[1], p.b, 0, v + near);
        join(a, b, tip, false);
        a = b;
        tip = false;
      }
      if (!bev && w1 && q.a.w > 0 && len > 0.012) {
        const b = emit(q.r - dr * near, q.z - dz * near, n1[0], n1[1], q.a, 0, v + len - near);
        join(a, b, tip, false);
        a = b;
        tip = false;
      }
      v += len;
      const b = emit(q.r, q.z, n1[0], n1[1], q.a, w1, v);
      join(a, b, tip, q.r < 1e-5);
    }
  }

  /** Quader mit gefasten, abgeriebenen Kanten (Mitte und volle Masse) */
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, t: Tone, bevel = 0.004): void {
    const c = [cx, cy, cz];
    const h = [sx / 2, sy / 2, sz / 2];
    const e = Math.min(bevel, h[0]! * 0.6, h[1]! * 0.6, h[2]! * 0.6);
    const point = (v: readonly number[]): V => [c[0]! + v[0]!, c[1]! + v[1]!, c[2]! + v[2]!];
    const axis = (k: number, s: number): V => [k === 0 ? s : 0, k === 1 ? s : 0, k === 2 ? s : 0];
    for (let k = 0; k < 3; k++) {
      const l = (k + 1) % 3;
      const m = (k + 2) % 3;
      for (const s of [-1, 1]) {
        const corner = (a: number, b: number): V => {
          const v = [0, 0, 0];
          v[k] = s * h[k]!;
          v[l] = a * (h[l]! - e);
          v[m] = b * (h[m]! - e);
          return point(v);
        };
        this.poly([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], axis(k, s), t);
        // Kante zwischen den Seiten k und l, längs m
        for (const q of [-1, 1]) {
          const on = (face: number, b: number): V => {
            const v = [0, 0, 0];
            v[k] = s * (h[k]! - (face === k ? 0 : e));
            v[l] = q * (h[l]! - (face === l ? 0 : e));
            v[m] = b * (h[m]! - e);
            return point(v);
          };
          const nk = axis(k, s);
          const nl = axis(l, q);
          this.poly([on(k, -1), on(k, 1), on(l, 1), on(l, -1)], [nk, nk, nl, nl], t, 1);
        }
      }
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      const v = (k: number): V => point([x * (h[0]! - (k === 0 ? 0 : e)), y * (h[1]! - (k === 1 ? 0 : e)), z * (h[2]! - (k === 2 ? 0 : e))]);
      this.poly([v(0), v(1), v(2)], [axis(0, x), axis(1, y), axis(2, z)], t, 1);
    }
  }

  /**
   * Flosse: Spannweite +Y, Tiefe Z (vorn = kleines z), Dicke X.
   * stations von innen nach aussen: [y, z vorn, z hinten, Dicke]; le/te = Breite der Schneiden
   */
  fin(stations: readonly (readonly [number, number, number, number])[], t: Tone, le = 0.05, te = 0.03): void {
    const s = stations.slice();
    // Zusatzstreifen, damit der Abrieb nur an der Aussenkante liegt
    const [p, q] = [s.at(-2)!, s.at(-1)!];
    const k = 1 - Math.min(0.5, 0.022 / Math.max(0.001, q[0] - p[0]));
    s.splice(-1, 0, [0, 1, 2, 3].map((i) => p[i]! + (q[i]! - p[i]!) * k) as [number, number, number, number]);
    const blunt = 0.0022;
    const row = (st: readonly [number, number, number, number], side: number): V[] => {
      const [y, z0, z1, d] = st;
      const c = z1 - z0;
      const l = Math.min(le, c * 0.4);
      const m = Math.min(te, c * 0.3);
      return [[side * blunt, y, z0], [(side * d) / 2, y, z0 + l], [(side * d) / 2, y, z1 - m], [side * blunt, y, z1]];
    };
    for (let i = 0; i < s.length - 1; i++) {
      const tipA = i === s.length - 1 ? 1 : 0;
      const tipB = i + 1 === s.length - 1 ? 1 : 0;
      for (const side of [-1, 1]) {
        const a = row(s[i]!, side);
        const b = row(s[i + 1]!, side);
        for (let j = 0; j < 3; j++) {
          const e = [a[j + 1]![0] - a[j]![0], a[j + 1]![1] - a[j]![1], a[j + 1]![2] - a[j]![2]] as const;
          const f = [b[j]![0] - a[j]![0], b[j]![1] - a[j]![1], b[j]![2] - a[j]![2]] as const;
          const g = [b[j + 1]![0] - a[j]![0], b[j + 1]![1] - a[j]![1], b[j + 1]![2] - a[j]![2]] as const;
          const w = Math.hypot(...f) > 1e-6 ? f : g;
          let nx = e[1] * w[2] - e[2] * w[1];
          let ny = e[2] * w[0] - e[0] * w[2];
          let nz = e[0] * w[1] - e[1] * w[0];
          const l = Math.hypot(nx, ny, nz) * Math.sign(nx * side || 1) || 1;
          nx /= l; ny /= l; nz /= l;
          const edge = (at: number, tip: number) => Math.max(tip, at === 0 ? 1 : at === 3 ? 0.8 : 0.12);
          this.poly([a[j]!, a[j + 1]!, b[j + 1]!, b[j]!], [nx, ny, nz], t,
            [edge(j, tipA), edge(j + 1, tipA), edge(j + 1, tipB), edge(j, tipB)]);
        }
      }
      const [l1, r1, l2, r2] = [row(s[i]!, -1), row(s[i]!, 1), row(s[i + 1]!, -1), row(s[i + 1]!, 1)];
      this.poly([l1[0]!, r1[0]!, r2[0]!, l2[0]!], [0, 0.2, -0.98], t, 1);
      this.poly([l1[3]!, r1[3]!, r2[3]!, l2[3]!], [0, 0.1, 0.99], t, 1);
    }
    const [l, r] = [row(s.at(-1)!, -1), row(s.at(-1)!, 1)];
    this.poly([l[0]!, l[1]!, l[2]!, l[3]!, r[3]!, r[2]!, r[1]!, r[0]!], [0, 1, 0], t, 0.8);
  }

  /** Kleine Schraube nach +Y */
  bolt(x: number, y: number, z: number, size: number, t: Tone = STEEL): void {
    const m = new Matrix4().makeRotationX(Math.PI / 2).setPosition(x, y, z);
    // turn dreht um Z; nach der Drehung zeigt -Z nach +Y
    this.at(m, () => this.turn([t, [0, -size * 0.62], [size * 0.74, -size * 0.6], [size, -size * 0.32], [size, size * 0.2]], 8, 0));
  }

  /** Blechfeld oder Zeichen aus dem Abziehbild-Atlas, auf den Zylinder gelegt. angle = Mitte, z = Mitte */
  decal(cell: DecalName, angle: number, z: number, length: number, t: Tone, r = R): void {
    if (this.clean) return;
    const [x, y, w, h] = DECALS[cell];
    const arc = (length * h) / w / r;
    const n = Math.max(2, Math.ceil(arc / 0.1));
    const first = this.count;
    const base = this.trail.findLast(([q]) => q <= z);
    const shift = base ? base[1] - base[0] : 0;
    for (let i = 0; i <= n; i++) {
      const a = angle + (i / n - 0.5) * arc;
      const u = (((a + Math.PI / 2) / (2 * Math.PI)) % 1) * GIRTH;
      for (let j = 0; j <= 1; j++) {
        const zz = z + (j - 0.5) * length;
        this.vertex((r + 0.0012) * Math.cos(a), (r + 0.0012) * Math.sin(a), zz, Math.cos(a), Math.sin(a), 0, u, zz + shift, t, 0,
          (x + 1 + j * (w - 2)) / ATLAS_W, (y + 1 + (i / n) * (h - 2)) / ATLAS_H);
      }
    }
    for (let i = 0; i < n; i++) {
      const a = first + i * 2;
      this.tri(a, a + 2, a + 1);
      this.tri(a + 2, a + 3, a + 1);
    }
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    const f32 = (a: number[], n: number) => new BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f32(this.pos, 3));
    g.setAttribute('normal', f32(this.nor, 3));
    g.setAttribute('uv', f32(this.uv, 2));
    g.setAttribute('decal', f32(this.dec, 2));
    g.setAttribute('color', f32(this.col, 3));
    g.setAttribute('pbr', f32(this.pbr, 4));
    // zweite Farbe (Wurzel) und Muster, klein verpackt
    g.setAttribute('dye', new BufferAttribute(new Uint8Array(this.dye), 4, true));
    g.setIndex(new BufferAttribute(this.count > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}
// ───────────────────────────── Texturen ─────────────────────────────

export const ATLAS_W = 1024;
export const ATLAS_H = 512;
/** Felder im Atlas [x, y, Breite, Höhe]; x ab 768 wird rot gedruckt */
export const DECALS = {
  panel: [16, 16, 240, 176], hatch: [272, 16, 368, 112], port: [656, 16, 104, 104],
  lines: [16, 208, 240, 80], center: [272, 144, 104, 104], bars: [392, 144, 176, 72], arrow: [584, 144, 168, 64],
  chevrons: [16, 304, 480, 56], dashes: [16, 376, 480, 40], navy: [16, 428, 480, 76], star: [512, 424, 160, 80],
  warn: [784, 16, 112, 112], stop: [784, 144, 224, 48], redbars: [784, 208, 200, 72]
} as const;
export type DecalName = keyof typeof DECALS;
export function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const PLAIN = `|${trimKey({})}`;
export const geometries = new Map<string, { geometry: BufferGeometry; users: number }>();
export function takeGeometry(key: string, make: (b: Builder) => void, trim?: Trim): BufferGeometry {
  let entry = geometries.get(key);
  if (!entry) {
    const b = new Builder(trim);
    make(b);
    entry = { geometry: b.build(), users: 0 };
    geometries.set(key, entry);
  }
  entry.users++;
  return entry.geometry;
}
export function dropGeometry(key: string): void {
  const entry = geometries.get(key);
  if (!entry || --entry.users > 0) return;
  entry.geometry.dispose();
  // Teile ab Werk bleiben zum Wiederverwenden; Angepasstes gibt es zu oft, um alles zu behalten
  if (!key.endsWith(PLAIN)) geometries.delete(key);
}
// ───────────────────────────── Teile ─────────────────────────────

/** Fuge am Anschluss: beide Seiten tauchen leicht ein, es bleibt eine dunkle Linie */
export const JOINT_IN: readonly P[] = [[R - 0.012, -0.012], [R - 0.012, 0.003], [R, 0.003]];
export const jointOut = (z: number): P[] => [[R, z - 0.003], [R - 0.012, z - 0.003], [R - 0.012, z + 0.012]];
/** Bogen als Profilpunkte: f(0…1) → [r, z] */
export const curve = (n: number, f: (t: number) => P): P[] =>
  Array.from({ length: n + 1 }, (_, i) => f(i / n));
/** Aufgesetzter Ring */
export const hoop = (b: Builder, t: Tone, r: number, z: number, width: number, height: number, seg = 64): void =>
  b.turn([t, [r - 0.004, z - width / 2], [r + height, z - width / 2], [r + height, z + width / 2], [r - 0.004, z + width / 2]], seg, Math.min(0.005, height * 0.5), z - width / 2 - height);
export const lugs = (b: Builder, zs: readonly number[]): void => {
  for (const z of zs) {
    b.at(new Matrix4(), () => {
      b.box(0, R + 0.004, z, 0.075, 0.018, 0.15, IRON, 0.005);
      b.box(0, R + 0.026, z, 0.026, 0.04, 0.085, STEEL, 0.006);
      b.bolt(0.024, R + 0.012, z - 0.058, 0.008);
      b.bolt(-0.024, R + 0.012, z - 0.058, 0.008);
      b.bolt(0.024, R + 0.012, z + 0.058, 0.008);
      b.bolt(-0.024, R + 0.012, z + 0.058, 0.008);
    });
  }
};
/** Kabelkanal auf der Seite angle */
export const duct = (b: Builder, angle: number, z0: number, z1: number, t: Tone): void => {
  if (b.clean) return;
  b.at(new Matrix4().makeRotationZ(angle - Math.PI / 2), () => {
    const mid = (z0 + z1) / 2;
    b.box(0, R + 0.012, mid, 0.07, 0.036, z1 - z0, t, 0.009);
    for (const [z, s] of [[z0, -1], [z1, 1]] as const) b.box(0, R + 0.004, z + s * 0.03, 0.05, 0.024, 0.08, DARK_IRON, 0.008);
    const n = Math.max(2, Math.round((z1 - z0) / 0.42));
    for (let i = 0; i <= n; i++) {
      const z = z0 + 0.05 + ((z1 - z0 - 0.1) * i) / n;
      b.box(0, R + 0.009, z, 0.105, 0.05, 0.03, IRON, 0.005);
      b.bolt(0.043, R + 0.034, z, 0.006);
      b.bolt(-0.043, R + 0.034, z, 0.006);
    }
  });
};
/** Schraubenkranz neben einer Naht */
export const studs = (b: Builder, z: number, count: number, size = 0.0085, t: Tone = IRON): void => b.around(count, Math.PI / count, () => b.bolt(0, R - 0.001, z, size, t));
export const OCHRE = paint(0x7d6426, 0.6);
/** Rumpfteile: Vorderkante bei z = 0 */
/** Stelle z eines Teils in seiner Grundlänge → bei Länge L */
export type Along = (z: number) => number;
/** Rundstab von Punkt zu Punkt */
export function rod(b: Builder, t: Tone, a: V, c: V, size: number): void {
  const d = new Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
  const m = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), d.clone().normalize()));
  m.setPosition((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2);
  b.at(m, () => b.box(0, 0, 0, size, size, d.length(), t, size * 0.3));
}
/** Anlassfarben von Stahl: vom heissen Hals (Stroh, Purpur, Blau) zum kühlen Rand */
const HEAT = [
  tone(0x7d766c, 1, 0.38), tone(0x94805e, 1, 0.35), tone(0x776068, 1, 0.34),
  tone(0x56617a, 1, 0.34), tone(0x65707a, 1, 0.37), tone(0x74777a, 1, 0.38)
] as const;
export function heat(t: number): Tone {
  const x = Math.max(0, Math.min(0.9999, t)) * (HEAT.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  const a = HEAT[i]!;
  const b = HEAT[i + 1]!;
  const mix = (p: number, q: number) => p + (q - p) * f;
  return { c: [mix(a.c[0], b.c[0]), mix(a.c[1], b.c[1]), mix(a.c[2], b.c[2])], m: 1, r: mix(a.r, b.r), w: 0, h: 0 };
}
/** Stab in der Ebene y/z von Punkt zu Punkt */
export function strut(b: Builder, y0: number, z0: number, y1: number, z1: number, size: number, t: Tone): void {
  const m = new Matrix4().makeRotationX(-Math.atan2(y1 - y0, z1 - z0)).setPosition(0, (y0 + y1) / 2, (z0 + z1) / 2);
  b.at(m, () => b.box(0, 0, 0, size, size, Math.hypot(y1 - y0, z1 - z0), t, size * 0.28));
}
