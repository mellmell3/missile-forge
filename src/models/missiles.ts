/**
 * Raketenteile und zusammengebaute Rakete. Alles erfunden, alles im Code erzeugt.
 * Achsen: -Z Spitze, Ursprung in der Mitte. Flügel und Ruder stehen im X (45°),
 * damit unten Platz für den Ständer und dazwischen für die Lufteinläufe bleibt.
 */
import { spoilShapes } from './spoils.ts';
import { rocketShapes } from './rockets.ts';
import { cargoShapes, createSpread, SHROUD, spanOpen, type Spread } from './cargo.ts';
import {
  AddEquation, BufferAttribute, BufferGeometry, Color, CustomBlending, DataTexture, DoubleSide, Group,
  InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh,
  MeshStandardMaterial, OneFactor, Quaternion, RepeatWrapping, RGBAFormat, ShaderMaterial, Sphere, UniformsLib, UniformsUtils,
  Vector3, Vector4, ZeroFactor, type Object3D
} from 'three';
import type { CreateMissile, CreateModule, CreatePart, Glow, Module, Shed } from '../contracts.ts';
import { crownAt, kitEnd, layout, legsOf, sameSpot, stagesOf, type Design, type Fin, type Spot } from '../core/design.ts';
import { busOf } from '../core/bus.ts';
import { rides } from '../core/cargo.ts';
import { SCALE } from '../core/rocket.ts';
import { rackLength, racksOf, stackOf } from '../core/racks.ts';
import { createDecal, type Ink } from './decals.ts';
import { angleOf, COLORS, finPart, isFin, partById, ringOf, sectionOf, sectionPart, spanOf, trimKey, type FinId, type PartId, type SectionId, type Trim } from '../core/parts.ts';

/** Radius des Körpers = Anschluss aller Teile */
export const RADIUS = 0.225;
/** Achse eines Seitenstapels, in Metern neben der Rumpfachse */
export const RACK_AXIS = 2 * RADIUS + 0.07;
/** So weit stehen Seitenstapel oben und unten über den Rumpf hinaus: Flugzeug und Startschiene halten so viel Abstand */
export function jutOf(design: Design): { over: number; under: number } {
  const out = { over: 0, under: 0 };
  for (const f of design.flatMap((s) => s.fins)) {
    if (!stackOf(f).length) continue;
    const n = ringOf(f);
    for (let i = 0; i < n; i++) {
      const up = Math.sin(angleOf(f) + (i / n) * 2 * Math.PI) * RACK_AXIS;
      out.over = Math.max(out.over, up);
      out.under = Math.max(out.under, -up);
    }
  }
  return out;
}
const R = RADIUS;
const GIRTH = 2 * Math.PI * R;
/** Länge einer Kachel der Blechtextur in Metern (Umfang × HULL_V) */
const HULL_V = 1.6;

const lengthOf = (id: SectionId): number => sectionPart(id).length;

// ───────────────────────────── Farbtöne ─────────────────────────────

/** Oberfläche: Farbe (linear), Metall, Rauheit, Kantenabrieb, Blechfugen (negativ = im Schatten) */
export interface Tone { c: readonly [number, number, number]; m: number; r: number; w: number; h: number; /** blankes Metall, das sich trotzdem lackieren lässt */ bare?: true }
export function tone(hex: number, m: number, r: number, w = 0, h = 0): Tone {
  const c = new Color(hex);
  return { c: [c.r, c.g, c.b], m, r, w, h };
}
const paint = (hex: number, r = 0.52, h = 0): Tone => tone(hex, 0, r, 0.95, h);

const STEEL = tone(0xa9adb0, 1, 0.34);
const IRON = tone(0x64686c, 1, 0.44);
const DARK_IRON = tone(0x3a3d41, 1, 0.5);
const RUBBER = tone(0x191b1d, 0, 0.82);
const VOID = tone(0x0a0b0c, 0, 0.95, 0, -1);
const SOOT = tone(0x1b1a1a, 0.6, 0.75, 0, -0.8);
const GLASS = tone(0x4b6478, 0.95, 0.05);
const IRIS = tone(0x8f9498, 1, 0.2);
const PUPIL = tone(0x7c2c16, 0.9, 0.07);
const BRASS = tone(0x9a8042, 1, 0.34);
/** Kriegsjahre: stumpfes Oliv, Blechüberlappung etwas dunkler, gelber Ring = scharf geladen */
const OLIVE = paint(0x595d48, 0.66, 1);
const LAP = paint(0x4f5440, 0.62, 0.8);
const YELLOW = paint(0xa98a2e, 0.62, 0.7);
const RED = paint(0x521f19, 0.6);
const MARK = paint(0x8d8b80, 0.6);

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

type P = readonly [number, number, Tone?];
type V = readonly [number, number, number];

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

const ATLAS_W = 1024;
const ATLAS_H = 512;
/** Felder im Atlas [x, y, Breite, Höhe]; x ab 768 wird rot gedruckt */
const DECALS = {
  panel: [16, 16, 240, 176], hatch: [272, 16, 368, 112], port: [656, 16, 104, 104],
  lines: [16, 208, 240, 80], center: [272, 144, 104, 104], bars: [392, 144, 176, 72], arrow: [584, 144, 168, 64],
  chevrons: [16, 304, 480, 56], dashes: [16, 376, 480, 40], navy: [16, 428, 480, 76], star: [512, 424, 160, 80],
  warn: [784, 16, 112, 112], stop: [784, 144, 224, 48], redbars: [784, 208, 200, 72]
} as const;
export type DecalName = keyof typeof DECALS;

function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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

const PLAIN = `|${trimKey({})}`;
const geometries = new Map<string, { geometry: BufferGeometry; users: number }>();
function takeGeometry(key: string, make: (b: Builder) => void, trim?: Trim): BufferGeometry {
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
function dropGeometry(key: string): void {
  const entry = geometries.get(key);
  if (!entry || --entry.users > 0) return;
  entry.geometry.dispose();
  // Teile ab Werk bleiben zum Wiederverwenden; Angepasstes gibt es zu oft, um alles zu behalten
  if (!key.endsWith(PLAIN)) geometries.delete(key);
}

// ───────────────────────────── Teile ─────────────────────────────

/** Fuge am Anschluss: beide Seiten tauchen leicht ein, es bleibt eine dunkle Linie */
const JOINT_IN: readonly P[] = [[R - 0.012, -0.012], [R - 0.012, 0.003], [R, 0.003]];
const jointOut = (z: number): P[] => [[R, z - 0.003], [R - 0.012, z - 0.003], [R - 0.012, z + 0.012]];

/** Bogen als Profilpunkte: f(0…1) → [r, z] */
const curve = (n: number, f: (t: number) => P): P[] =>
  Array.from({ length: n + 1 }, (_, i) => f(i / n));

/** Aufgesetzter Ring */
const hoop = (b: Builder, t: Tone, r: number, z: number, width: number, height: number, seg = 64): void =>
  b.turn([t, [r - 0.004, z - width / 2], [r + height, z - width / 2], [r + height, z + width / 2], [r - 0.004, z + width / 2]], seg, Math.min(0.005, height * 0.5), z - width / 2 - height);

const NOSE: Record<string, (b: Builder) => void> = {
  // Bombenkopf der Kriegsjahre: gegossener Stahl, gelber Ring, Zünder mit Flügelrad, unten das Fernsehauge
  'nose-1': (b) => {
    const base = OLIVE;
    const L = lengthOf('nose-1');
    const long = 0.45;
    const cast = (t: number): readonly [number, number] => [0.034 + (R - 0.034) * Math.sin((t * Math.PI) / 2) ** 0.8, 0.075 + t * (long - 0.075)];
    b.turn([
      STEEL, [0, 0.016], [0.013, 0.018], [0.018, 0.03], BRASS, [0.03, 0.034], [0.033, 0.075], IRON, [0.046, 0.075], [0.05, 0.083],
      base, ...curve(7, (t) => cast(0.035 + t * 0.38)), YELLOW, ...curve(2, (t) => cast(0.415 + t * 0.085)), base, ...curve(8, (t) => cast(0.5 + t * 0.5)),
      IRON, [R + 0.005, long], [R + 0.005, long + 0.03], base, [R, long + 0.03], ...jointOut(L)
    ], 72);
    // Flügelrad: dreht den Zünder scharf
    b.around(2, 0.5, () => b.at(new Matrix4().makeRotationY(0.6).setPosition(0, 0.043, 0.012), () => b.box(0, 0, 0, 0.034, 0.062, 0.003, STEEL, 0.001)));
    b.around(6, 0, () => b.bolt(0, 0.0405, 0.079, 0.0042));
    b.around(20, Math.PI / 20, () => b.bolt(0, R + 0.004, long + 0.015, 0.0062));
    // Kamera im Kinn: Gehäuse, Glasscheibe schräg nach vorn
    b.around(1, Math.PI, () => {
      b.box(0, R - 0.012, 0.36, 0.13, 0.1, 0.2, base, 0.018);
      b.box(0, R - 0.004, 0.262, 0.1, 0.07, 0.012, RUBBER, 0.004);
      b.box(0, R - 0.004, 0.256, 0.082, 0.052, 0.006, GLASS, 0.002);
      for (const x of [-0.055, 0.055]) for (const z of [0.29, 0.43]) b.bolt(x * 0.8, R + 0.038, z, 0.005);
    });
  },
  // leere Spitze: gedrücktes Blech, eine Naht, eine Reihe Nieten
  'nose-14': (b) => {
    const L = lengthOf('nose-14');
    const skin = OLIVE;
    const long = L - 0.06;
    const cone = (t: number): readonly [number, number] => [R * Math.sin((t * Math.PI) / 2) ** 0.86, 0.012 + t * (long - 0.012)];
    b.turn([STEEL, [0, 0], [0.012, 0.004], ...curve(4, (t) => cone(0.015 + t * 0.085)), skin, ...curve(16, (t) => cone(0.1 + t * 0.9)), IRON, [R + 0.004, long], [R + 0.004, long + 0.022], skin, [R, long + 0.022], ...jointOut(L)], 72);
    b.around(16, 0, () => b.bolt(0, R + 0.003, long + 0.011, 0.0065));
  },
  'nose-2': (b) => {
    const L = lengthOf('nose-2');
    const radome = tone(0x85877f, 0, 0.44, 0.7);
    const base = paint(0x474d50, 0.5, 0.4);
    const z0 = 0.1;
    const long = 0.9;
    const rho = (R * R + long * long) / (2 * R);
    const ogive = (z: number): readonly [number, number] => [Math.sqrt(rho * rho - (long - z) ** 2) + R - rho, z0 + z];
    b.turn([
      STEEL, [0, 0], [0.007, 0.006], [0.009, 0.1], ...curve(4, (t) => ogive(0.02 + t * 0.09)),
      radome, ...curve(16, (t) => ogive(0.11 + t * 0.47)), DARK_IRON, ...curve(2, (t) => ogive(0.58 + t * 0.03)),
      base, ...curve(10, (t) => ogive(0.61 + t * 0.29)), ...jointOut(L)
    ], 72);
    b.around(4, Math.PI / 4, () => {
      b.fin([[0.16, 0.66, 1.0, 0.026], [0.225, 0.7, 1.0, 0.022], [0.4, 0.88, 1.01, 0.012]], paint(0x363b3e), 0.05, 0.02);
      b.box(0, 0.213, 0.92, 0.045, 0.03, 0.17, IRON);
    });
    b.around(12, 0, () => b.bolt(0, R - 0.004, 1.05, 0.007));
  },
  'nose-3': (b) => {
    const L = lengthOf('nose-3');
    const armour = paint(0x4a4e4b, 0.56, 0);
    b.turn([
      STEEL, [0, 0], [0.075, 0], [0.092, 0.016], [0.092, 0.05], armour, [0.125, 0.05],
      [0.235, 0.056], [0.3, 0.115], [0.318, 0.16], [0.318, 0.4], DARK_IRON, [0.292, 0.4], [0.292, 0.428],
      IRON, [0.345, 0.428], [0.345, 0.55], DARK_IRON, [0.3, 0.55], [0.3, 0.572], armour, [0.31, 0.572],
      ...curve(10, (t) => [0.268 + 0.042 * Math.cos(t * Math.PI), 0.6 + t * 0.2] as const), [R, 0.8], ...jointOut(L)
    ], 72, 0.007);
    b.around(16, 0, () => b.bolt(0, 0.345, 0.489, 0.0165));
    b.around(8, Math.PI / 8, () => {
      b.box(0, 0.322, 0.282, 0.075, 0.03, 0.215, armour, 0.008);
      b.bolt(0, 0.337, 0.21, 0.011);
      b.bolt(0, 0.337, 0.354, 0.011);
    });
    b.around(8, 0, () => b.at(new Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.18, 0.054), () => b.bolt(0, 0, 0, 0.015)));
    b.around(4, 0, () => b.box(0, 0.243, 0.7, 0.045, 0.1, 0.2, IRON, 0.008));
  },
  'nose-4': (b) => {
    const L = lengthOf('nose-4');
    const skin = paint(0x363b3e, 0.46, 0.8);
    const B = 0.42;
    const dome = (z: number): readonly [number, number] => [B * Math.sqrt(Math.max(0, 1 - ((0.56 - z) / 0.51) ** 2)), z];
    const by = (a: number, c: number, n: number) => curve(n, (t) => dome(a + (c - a) * t));
    b.turn([
      STEEL, [0, 0], [0.03, 0], [0.046, 0.014], [0.046, 0.05], IRON, [0.085, 0.052], [0.1, 0.064],
      skin, [dome(0.066)[0], 0.066],
      ...curve(8, (t) => dome(0.07 + 0.1 * t * t)), IRON, [dome(0.17)[0] + 0.009, 0.172], [dome(0.2)[0] + 0.009, 0.198], skin, dome(0.2),
      ...by(0.205, 0.295, 6), MARK, ...by(0.3, 0.312, 1), RED, ...by(0.312, 0.41, 4), MARK, ...by(0.41, 0.422, 1),
      skin, ...by(0.43, 0.56, 5), [B, 0.66], DARK_IRON, [B + 0.008, 0.66], [B + 0.008, 0.7], skin, [B, 0.7],
      ...curve(14, (t) => [B - (B - 0.245) * (0.5 - 0.5 * Math.cos(t * Math.PI)), 0.72 + t * 0.34] as const),
      IRON, [0.262, 1.06], [0.262, 1.13], skin, [R, 1.13], ...jointOut(L)
    ], 80, 0.005);
    b.around(20, 0, () => b.at(new Matrix4().makeRotationX(-0.72).setPosition(0, dome(0.185)[0] + 0.009, 0.185), () => b.bolt(0, 0, 0, 0.008)));
    // versenkte Fenster der Zünder
    b.around(6, Math.PI / 6, () => b.at(new Matrix4().makeRotationX(-0.36).setPosition(0, dome(0.252)[0], 0.252), () => {
      b.box(0, 0, 0, 0.09, 0.016, 0.05, DARK_IRON, 0.005);
      b.box(0, 0.004, 0, 0.066, 0.012, 0.028, GLASS, 0.002);
    }));
    b.around(12, 0, () => b.bolt(0, 0.262, 1.095, 0.012));
    b.around(24, 0, () => b.bolt(0, B + 0.007, 0.68, 0.008));
    // Streben am Hals
    b.around(8, 0, () => {
      b.fin([[0.22, 0.8, 1.05, 0.03], [0.3, 0.8, 0.99, 0.03], [0.385, 0.8, 0.86, 0.03]], IRON, 0.004, 0.004);
    });
    b.around(4, Math.PI / 4, () => b.box(0, 0.424, 0.585, 0.06, 0.02, 0.09, DARK_IRON));
  }
};

Object.assign(NOSE, {
  // Nadel: Messlanze, dann ein sehr langer schlanker Kegel mit Leisten
  'nose-5': (b: Builder) => {
    const L = lengthOf('nose-5');
    const skin = paint(0x6c7376, 0.42, 0.5);
    const dark = paint(0x2f3538, 0.5);
    const cone = (t: number): readonly [number, number] => [0.034 + (R - 0.034) * Math.sin((t * Math.PI) / 2) ** 1.12, 0.36 + t * 0.94];
    const part = (a: number, c: number, n: number) => curve(n, (t) => cone(a + (c - a) * t));
    b.turn([
      STEEL, [0, 0], [0.006, 0.003], [0.008, 0.02], [0.009, 0.13], IRON, [0.015, 0.136], [0.015, 0.16], STEEL, [0.012, 0.165], [0.016, 0.3], IRON, [0.03, 0.312], [0.034, 0.35],
      STEEL, ...part(0, 0.09, 3), DARK_IRON, ...part(0.095, 0.105, 1), skin, ...part(0.11, 0.38, 8), dark, ...part(0.385, 0.45, 2), skin, ...part(0.455, 1, 12), [R, 1.38], ...jointOut(L)
    ], 72, 0.003);
    b.around(4, 0, () => b.box(0, 0.013, 0.09, 0.0035, 0.006, 0.02, DARK_IRON, 0.0008));
    // Leisten, die in den Rumpf auslaufen
    b.around(4, Math.PI / 4, () => b.fin([[0.13, 0.74, 1.44, 0.024], [0.2, 0.92, 1.44, 0.018], [0.262, 1.2, 1.43, 0.01]], dark, 0.05, 0.02));
    b.around(4, 0, () => {
      b.at(new Matrix4().makeRotationX(-0.2).setPosition(0, cone(0.62)[0] + 0.001, cone(0.62)[1]), () => {
        b.box(0, 0, 0, 0.044, 0.012, 0.13, DARK_IRON, 0.004);
        b.box(0, 0.003, 0, 0.026, 0.01, 0.1, GLASS, 0.002);
      });
      b.bolt(0, R - 0.001, 1.42, 0.0085);
    });
    b.around(12, 0.26, () => b.bolt(0, R - 0.002, 1.36, 0.0065));
  },
  // Meissel: geschliffene Stahlspitze mit acht Flächen, dahinter ein verschraubter Kragen
  'nose-6': (b: Builder) => {
    const L = lengthOf('nose-6');
    const skin = paint(0x4b4a44, 0.52, 0.5);
    const blade = tone(0x8d9297, 1, 0.25);
    const dull = tone(0x74797e, 1, 0.36);
    const rows = [[0.012, 0], [0.105, 0.24], [0.19, 0.52], [0.205, 0.6]] as const;
    const sides = 8;
    const corner = (r: number, z: number, i: number): V => {
      const a = ((i + 0.5) / sides) * 2 * Math.PI;
      return [r * Math.cos(a), r * Math.sin(a), z];
    };
    for (let i = 0; i < sides; i++) {
      const a = ((i + 1) / sides) * 2 * Math.PI;
      for (let k = 0; k < rows.length - 1; k++) {
        const [r0, z0] = rows[k]!;
        const [r1, z1] = rows[k + 1]!;
        const slope = (r1 - r0) / (z1 - z0);
        b.poly([corner(r0, z0, i), corner(r0, z0, i + 1), corner(r1, z1, i + 1), corner(r1, z1, i)], [Math.cos(a), Math.sin(a), -slope], k === 1 ? dull : blade);
      }
    }
    b.poly(Array.from({ length: sides }, (_, i) => corner(0.012, 0, i)), [0, 0, -1], blade);
    b.turn([
      DARK_IRON, [0.16, 0.585], [0.24, 0.585], [0.258, 0.6], IRON, [0.262, 0.61], [0.262, 0.7], DARK_IRON, [0.24, 0.7], [0.24, 0.72], skin, [0.25, 0.72], [0.25, 0.86], STEEL, [0.257, 0.86], [0.257, 0.9],
      skin, [0.25, 0.9], [0.25, 0.94], STEEL, [0.257, 0.94], [0.257, 0.98], skin, [0.25, 0.98], ...curve(6, (t) => [0.25 - (0.25 - R) * (0.5 - 0.5 * Math.cos(t * Math.PI)), 1.02 + t * 0.14] as const), ...jointOut(L)
    ], 72, 0.005);
    b.around(16, 0, () => {
      b.bolt(0, 0.262, 0.655, 0.0135);
      b.at(new Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.224, 0.585), () => b.bolt(0, 0, 0, 0.0095));
    });
    b.around(4, Math.PI / 4, () => b.box(0, 0.25, 0.79, 0.075, 0.018, 0.09, DARK_IRON, 0.006));
    for (const a of [0, Math.PI]) b.decal('redbars', a, 1.21, 0.16, skin);
  }
});

Object.assign(NOSE, {
  // Tandem: kleine Vorladung auf einem Rohr, dahinter der dicke Hauptkopf
  'nose-7': (b: Builder) => {
    const L = lengthOf('nose-7');
    const skin = paint(0x4d5450, 0.5, 0.5);
    const dark = paint(0x2d3336, 0.52);
    const B = 0.305;
    b.turn([
      STEEL, [0, 0], ...curve(6, (t) => [0.075 * Math.sin((t * Math.PI) / 2), 0.09 * (1 - Math.cos((t * Math.PI) / 2))] as const), dark, [0.082, 0.1], [0.086, 0.3], IRON, [0.096, 0.3], [0.096, 0.325], dark, [0.07, 0.33], [0.064, 0.4],
      IRON, [0.092, 0.42], [0.1, 0.44], skin, ...curve(12, (t) => [0.1 + (B - 0.1) * Math.sin((t * Math.PI) / 2) ** 0.9, 0.442 + t * 0.4] as const),
      [B, 0.9], IRON, [B + 0.008, 0.9], [B + 0.008, 0.94], skin, [B, 0.94], [B, 1.12], IRON, [B + 0.008, 1.12], [B + 0.008, 1.16], skin, [B, 1.16],
      ...curve(8, (t) => [B - (B - R) * (0.5 - 0.5 * Math.cos(t * Math.PI)), 1.18 + t * 0.18] as const), ...jointOut(L)
    ], 72, 0.004);
    // Streben halten das Vorderteil
    b.around(4, Math.PI / 4, () => strut(b, 0.084, 0.31, 0.15, 0.5, 0.016, STEEL));
    b.around(20, 0, () => { b.bolt(0, B + 0.008, 0.92, 0.0085); b.bolt(0, B + 0.008, 1.14, 0.0085); });
    b.around(6, 0, () => b.box(0, B + 0.004, 1.03, 0.07, 0.016, 0.1, DARK_IRON, 0.005));
    b.around(8, 0.2, () => b.bolt(0, 0.086, 0.27, 0.0055));
  },
  // Dolch: flache Flächen von der Spitze bis zum Kragen, nichts Rundes, das ein Radar trifft
  'nose-8': (b: Builder) => {
    const L = lengthOf('nose-8');
    const skin = paint(0x33393c, 0.62);
    const light = paint(0x454c50, 0.62);
    const sides = 6;
    const rows = [[0.01, 0], [0.12, 0.46], [0.232, 0.94], [0.254, 1.1]] as const;
    const corner = (r: number, z: number, i: number, turn: number): V => {
      const a = ((i + turn) / sides) * 2 * Math.PI;
      return [r * Math.cos(a), r * Math.sin(a), z];
    };
    const face = (points: readonly V[], t: Tone) => {
      const [p, q, o] = [points[0]!, points[1]!, points[2]!];
      const [ux, uy, uz, vx, vy, vz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2], o[0] - p[0], o[1] - p[1], o[2] - p[2]];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const;
      const long = Math.hypot(...n) * (n[0] * p[0] + n[1] * p[1] < 0 ? -1 : 1);
      b.poly(points, [n[0] / long, n[1] / long, n[2] / long], t, 0.25);
    };
    // Dreiecke im Wechsel, jede Reihe um eine halbe Fläche gedreht
    for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < sides; i++) {
      const [r0, z0] = rows[k]!;
      const [r1, z1] = rows[k + 1]!;
      const half = k * 0.5;
      face([corner(r0, z0, i, half), corner(r0, z0, i + 1, half), corner(r1, z1, i, half + 0.5)], light);
      face([corner(r0, z0, i + 1, half), corner(r1, z1, i + 1, half + 0.5), corner(r1, z1, i, half + 0.5)], skin);
    }
    b.turn([DARK_IRON, [0.15, 1.02], [R - 0.004, 1.02], [R + 0.004, 1.06], skin, [R + 0.004, 1.12], [R, 1.14], ...jointOut(L)], 72, 0.003);
    b.around(6, 0, () => b.at(new Matrix4().makeRotationX(-0.1).setPosition(0, 0.2, 0.94), () => { b.box(0, 0, 0, 0.05, 0.01, 0.07, DARK_IRON, 0.003); b.box(0, 0.003, 0, 0.034, 0.008, 0.05, GLASS, 0.002); }));
    b.around(12, 0.26, () => b.bolt(0, R - 0.001, 1.2, 0.0065));
  }
});

Object.assign(NOSE, {
  // Motte: helle, stumpfe Kuppel, dahinter vier Lauschantennen in Flügelform und ein Kranz kleiner Fenster
  'nose-9': (b: Builder) => {
    const L = lengthOf('nose-9');
    const skin = paint(0x5d666a, 0.46, 0.5);
    const dome = tone(0xb9b6a8, 0, 0.42);
    const pad = tone(0x24282a, 0, 0.7);
    const H = 0.42;
    b.turn([
      dome, [0, 0], ...curve(14, (t) => [0.196 * Math.sin((t * Math.PI) / 2) ** 0.82, H * (1 - Math.cos((t * Math.PI) / 2))] as const),
      IRON, [0.206, H], [0.21, H + 0.012], [0.21, H + 0.05], DARK_IRON, [0.2, H + 0.056], [0.2, H + 0.07], skin, [0.208, H + 0.07],
      ...curve(8, (t) => [0.208 + (R - 0.208) * (0.5 - 0.5 * Math.cos(t * Math.PI)), H + 0.08 + t * 0.5] as const), [R, 1.12], ...jointOut(L)
    ], 72, 0.004);
    // spiralförmige Horchplatten
    b.around(4, Math.PI / 4, () => {
      b.at(new Matrix4().makeRotationX(-0.07).setPosition(0, 0.222, H + 0.3), () => {
        b.box(0, 0, 0, 0.13, 0.016, 0.2, pad, 0.02);
        for (const [w, l] of [[0.1, 0.165], [0.068, 0.12], [0.036, 0.07]] as const) b.box(0, 0.0085, 0, w, 0.006, l, w === 0.068 ? pad : STEEL, 0.01);
      });
    });
    b.around(4, 0, () => b.fin([[0.2, 0.62, 1.12, 0.02], [0.262, 0.78, 1.12, 0.014], [0.292, 0.92, 1.11, 0.008]], paint(0x3a4245, 0.5), 0.05, 0.02));
    b.around(16, 0, () => b.bolt(0, 0.21, H + 0.031, 0.0075));
    b.around(12, 0.26, () => b.bolt(0, R - 0.001, 1.07, 0.0065));
  },
  // Streuung: stumpfe Kappe, dahinter offene Waben voller kleiner Ladungen
  'nose-10': (b: Builder) => {
    const L = lengthOf('nose-10');
    const skin = paint(0x545b50, 0.5, 0.5);
    const cage = paint(0x343a3c, 0.52);
    const bomb = paint(0x6c6a58, 0.5, 0.3);
    const B = 0.298;
    b.turn([
      STEEL, [0, 0], [0.02, 0.004], [0.026, 0.05], IRON, [0.04, 0.056], [0.044, 0.085], skin, ...curve(12, (t) => [0.044 + (B - 0.044) * Math.sin((t * Math.PI) / 2) ** 0.8, 0.09 + t * 0.29] as const),
      IRON, [B + 0.007, 0.38], [B + 0.007, 0.415], cage, [B - 0.004, 0.42], [B - 0.036, 0.43], [B - 0.036, 0.95], [B - 0.004, 0.96], IRON, [B + 0.007, 0.965], [B + 0.007, 1.0], skin, [B, 1.0],
      ...curve(8, (t) => [B - (B - R) * (0.5 - 0.5 * Math.cos(t * Math.PI)), 1.01 + t * 0.18] as const), ...jointOut(L)
    ], 72, 0.004);
    // drei Reihen Rohre, darin die Bomblets mit rotem Ring
    for (const [k, z] of [0.515, 0.69, 0.865].entries()) b.around(14, (k % 2) * (Math.PI / 14), () => {
      b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, B - 0.05, z), () => {
        b.turn([cage, [0.052, -0.0], [0.058, 0], [0.058, -0.056], [0.05, -0.058], [0.05, -0.03], bomb, [0.044, -0.03], [0.044, -0.05], [0.03, -0.064], STEEL, [0.012, -0.068], [0, -0.07]], 14, 0.002);
      });
    });
    b.around(7, Math.PI / 14, () => b.box(0, B - 0.012, 0.69, 0.012, 0.03, 0.52, cage, 0.003));
    b.around(20, 0, () => { b.bolt(0, B + 0.007, 0.398, 0.0075); b.bolt(0, B + 0.007, 0.983, 0.0075); });
  },
  // Torpedo: schwarze Gummikappe mit dem Horchkopf, Messingring, Stahlleib in zwei Schellen, die beim Eintauchen aufgehen
  'nose-12': (b: Builder) => {
    const L = lengthOf('nose-12');
    const skin = paint(0x4d5650, 0.5, 0.45);
    const body = tone(0x3a4247, 0.75, 0.42);
    const cap = tone(0x17191a, 0, 0.62);
    const brass = tone(0x8d7440, 1, 0.36);
    const T = 0.262;
    b.turn([
      cap, [0, 0], [0.1, 0.004], ...curve(12, (t) => [0.1 + (T - 0.108) * Math.sin((t * Math.PI) / 2) ** 0.75, 0.006 + t ** 1.6 * 0.17] as const), [T - 0.008, 0.21],
      brass, [T, 0.214], [T + 0.004, 0.222], [T + 0.004, 0.252], [T, 0.26], body, [T - 0.003, 0.262], [T - 0.003, 1.16],
      IRON, [T + 0.006, 1.164], [T + 0.012, 1.18], [T + 0.012, 1.22], skin, [T + 0.004, 1.226], ...curve(8, (t) => [T + 0.004 + (R - T - 0.004) * (0.5 - 0.5 * Math.cos(t * Math.PI)), 1.23 + t * 0.28] as const), ...jointOut(L)
    ], 72, 0.004);
    // Horchplättchen in der Kappe
    b.around(6, 0, () => b.at(new Matrix4().makeRotationX(-0.62).setPosition(0, 0.212, 0.075), () => b.box(0, 0, 0, 0.05, 0.008, 0.05, IRON, 0.008)));
    // Schellen mit Spannschlössern
    for (const z of [0.46, 0.94]) {
      b.turn([STEEL, [T - 0.004, z - 0.034], [T + 0.012, z - 0.032], [T + 0.012, z + 0.032], [T - 0.004, z + 0.034]], 72, 0.002);
      b.around(2, Math.PI / 2, () => { b.box(0, T + 0.02, z, 0.05, 0.024, 0.09, DARK_IRON, 0.005); b.bolt(0, T + 0.032, z - 0.024, 0.009); b.bolt(0, T + 0.032, z + 0.024, 0.009); });
    }
    // Längsträger der Schellen, dazwischen kurze Leitflossen des Torpedos
    b.around(4, Math.PI / 4, () => b.box(0, T + 0.005, 0.7, 0.032, 0.014, 0.72, DARK_IRON, 0.004));
    b.around(12, 0.26, () => b.bolt(0, T + 0.012, 1.2, 0.0075));
    b.around(10, 0, () => b.bolt(0, T + 0.004, 0.237, 0.005));
  },
  // Störstoss: kein Sprengstoff, nur Spulen und eine Keramikkappe
  'nose-11': (b: Builder) => {
    const L = lengthOf('nose-11');
    const skin = paint(0x3b4246, 0.5, 0.4);
    const cap = tone(0xc7c3b6, 0, 0.36);
    const coil = tone(0x8a5a38, 1, 0.34);
    b.turn([
      cap, [0, 0], ...curve(12, (t) => [0.142 * Math.sin((t * Math.PI) / 2) ** 0.9, 0.26 * (1 - Math.cos((t * Math.PI) / 2))] as const), IRON, [0.152, 0.262], [0.156, 0.275], [0.156, 0.3],
      DARK_IRON, [0.12, 0.306], [0.12, 0.64], IRON, [0.19, 0.646], [0.2, 0.66], [0.2, 0.69], skin, [0.196, 0.695], ...curve(8, (t) => [0.196 + (R - 0.196) * (0.5 - 0.5 * Math.cos(t * Math.PI)), 0.7 + t * 0.27] as const), ...jointOut(L)
    ], 72, 0.004);
    // Kupferspulen, nach hinten dicker
    for (let i = 0; i < 6; i++) {
      const r = 0.142 + i * 0.006;
      const z = 0.335 + i * 0.053;
      b.turn([coil, [0.118, z - 0.019], [r - 0.008, z - 0.019], [r, z - 0.01], [r, z + 0.01], [r - 0.008, z + 0.019], [0.118, z + 0.019]], 56, 0.002);
    }
    b.around(4, Math.PI / 4, () => strut(b, 0.158, 0.288, 0.194, 0.668, 0.011, STEEL));
    b.around(16, 0, () => b.bolt(0, 0.2, 0.675, 0.0065));
    b.around(4, 0, () => b.at(new Matrix4().makeRotationX(-0.16).setPosition(0, 0.226, 0.84), () => { b.box(0, 0, 0, 0.07, 0.014, 0.11, DARK_IRON, 0.004); for (const q of [-0.03, 0, 0.03]) b.box(0, 0.007, q, 0.05, 0.006, 0.012, IRON, 0.002); }));
  }
});

const lugs = (b: Builder, zs: readonly number[]): void => {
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
const duct = (b: Builder, angle: number, z0: number, z1: number, t: Tone): void => {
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
const studs = (b: Builder, z: number, count: number, size = 0.0085, t: Tone = IRON): void => b.around(count, Math.PI / count, () => b.bolt(0, R - 0.001, z, size, t));
const OCHRE = paint(0x7d6426, 0.6);

/** Rumpfteile: Vorderkante bei z = 0 */
/** Stelle z eines Teils in seiner Grundlänge → bei Länge L */
type Along = (z: number) => number;
const BODY: Record<string, (b: Builder, L: number, at: Along) => void> = {
  // genieteter Tank: überlappende Bleche, Längsnaht, Tankdeckel
  'body-1': (b, L, at) => {
    const skin = OLIVE;
    const lap = LAP;
    b.turn([lap, ...JOINT_IN, [R + 0.003, 0.004], [R + 0.003, 0.055], skin, [R, 0.056],
      [R, L - 0.056], lap, [R + 0.003, L - 0.055], [R + 0.003, L - 0.004], ...jointOut(L)]);
    for (const z of [0.018, 0.041, L - 0.041, L - 0.018]) b.around(28, 0, () => b.bolt(0, R + 0.0025, z, 0.0055));
    // Mittelspant: nur seine Nietreihe ist zu sehen
    b.around(28, 0, () => b.bolt(0, R - 0.0005, at(0.45), 0.005));
    const rows = Math.max(4, Math.round((L - 0.14) / 0.042));
    for (const a of [Math.PI / 2, -Math.PI / 2]) b.around(1, a, () => {
      b.box(0, R + 0.0005, L / 2, 0.052, 0.006, L - 0.12, lap, 0.002);
      for (let i = 0; i <= rows; i++) for (const x of [-0.016, 0.016]) b.bolt(x, R + 0.0035, 0.075 + (i / rows) * (L - 0.15), 0.0048);
    });
    b.around(1, 0.42, () => b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, R, at(0.22)), () => b.turn([BRASS, [0, -0.012], [0.021, -0.012], [0.026, -0.006], IRON, [0.036, -0.005], [0.04, 0.004]], 22, 0.002)));
    for (const a of [0, Math.PI]) {
      b.decal('warn', a - 0.8, at(0.32), 0.12, skin);
      b.decal('center', a + 0.72, at(0.66), 0.11, skin);
    }
  },
  // Minitank: ein Fass zwischen zwei Spannringen
  'body-6': (b, L) => {
    const skin = OLIVE;
    b.turn([skin, ...JOINT_IN, [R, 0.06], IRON, [R + 0.006, 0.06], [R + 0.006, 0.085], skin, [R, 0.085], ...curve(8, (t) => [R + 0.012 * Math.sin(t * Math.PI), 0.1 + t * (L - 0.2)] as const),
      IRON, [R + 0.006, L - 0.085], [R + 0.006, L - 0.06], skin, [R, L - 0.06], ...jointOut(L)]);
    for (const a of [0, Math.PI]) b.around(1, a, () => { b.box(0, R + 0.014, L / 2, 0.06, 0.016, 0.06, DARK_IRON, 0.004); b.bolt(0, R + 0.022, L / 2, 0.014); });
  },
  // heikler Treibstoff: Kühlrippen vorne und hinten, rote Bänder, zwei Entlüfter
  'body-7': (b, L, at) => {
    const skin = paint(0x6c6f68, 0.5, 1);
    const red = paint(0x6d2a22, 0.6, 0.2);
    const ribs = (z0: number): (P | Tone)[] => Array.from({ length: 5 }, (_, i): (P | Tone)[] => {
      const z = z0 + i * 0.032;
      return [DARK_IRON, [R - 0.008, z], [R + 0.014, z + 0.003], [R + 0.014, z + 0.011], [R - 0.008, z + 0.014]];
    }).flat();
    b.turn([IRON, ...JOINT_IN, [R + 0.004, 0.006], [R + 0.004, 0.04], ...ribs(0.05), red, [R, 0.215], [R, 0.27], skin, [R, 0.27],
      [R, L - 0.27], red, [R, L - 0.27], [R, L - 0.215], ...ribs(L - 0.21), IRON, [R + 0.004, L - 0.04], [R + 0.004, L - 0.006], ...jointOut(L)], 64, 0.002);
    for (const a of [0, Math.PI]) {
      b.decal('warn', a - 0.5, at(0.55), 0.17, skin);
      b.decal('port', a + 0.6, at(0.9), 0.12, skin);
      b.around(1, a, () => {
        b.box(0, R + 0.01, at(0.75), 0.09, 0.026, 0.13, IRON, 0.006);
        for (const z of [-0.03, 0.03]) b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, R + 0.02, at(0.75) + z), () => b.turn([STEEL, [0, -0.03], [0.012, -0.03], [0.018, -0.022], [0.018, 0.004]], 18, 0.002));
      });
    }
  },
  // hauchdünn: blankes Blech, das zwischen den Nähten einfällt
  'body-8': (b, L) => {
    const foil: Tone = { ...tone(0x8d9396, 0.9, 0.34, 0.95, 1), bare: true };
    const n = Math.max(3, Math.round(L / 0.3));
    const step = (L - 0.12) / n;
    b.turn([IRON, ...JOINT_IN, [R + 0.005, 0.006], [R + 0.005, 0.045], ...Array.from({ length: n }, (_, i): (P | Tone)[] => {
      const z = 0.06 + i * step;
      return [foil, ...curve(7, (t) => [R - 0.011 * Math.sin(t * Math.PI) ** 0.8, z + 0.006 + t * (step - 0.018)] as const), STEEL, [R + 0.003, z + step - 0.009], [R + 0.003, z + step - 0.003]];
    }).flat(), IRON, [R + 0.005, L - 0.045], [R + 0.005, L - 0.006], ...jointOut(L)], 72, 0.0015);
    b.around(2, 0, () => b.box(0, R - 0.002, L / 2, 0.012, 0.012, L - 0.14, STEEL, 0.002));
    for (const a of [Math.PI / 2, -Math.PI / 2]) b.decal('center', a, L / 2, 0.1, foil);
  },
  'body-2': (b, L, at) => {
    const skin = paint(0x58636a, 0.5, 1);
    const light = paint(0x7b8383, 0.52, 0);
    b.turn([skin, ...JOINT_IN, [R, 0.08], light, [R, 0.19], skin, [R, 0.23], light, [R, 0.255], skin,
      [R, L - 0.12], IRON, [R + 0.005, L - 0.12], [R + 0.005, L - 0.07], skin, [R, L - 0.07], ...jointOut(L)], 64, 0.004, 0.62);
    // Schelle mit Schrauben
    const belt = at(0.42);
    hoop(b, IRON, R, belt, 0.13, 0.014);
    hoop(b, STEEL, R + 0.012, belt, 0.03, 0.008);
    b.around(12, 0.13, () => { b.bolt(0, R + 0.014, belt - 0.043, 0.01); b.bolt(0, R + 0.014, belt + 0.043, 0.01); });
    for (const a of [0, Math.PI]) {
      duct(b, a, belt + 0.16, L - 0.22, paint(0x454e54, 0.55));
      b.decal('lines', a - 0.62, at(0.72), 0.26, skin);
      b.decal('panel', a + 0.72, at(0.94), 0.28, skin);
      b.decal('center', a - 0.62, at(1.12), 0.1, skin);
      b.decal('arrow', a + 0.72, at(1.24), 0.15, skin);
    }
  },
  'body-3': (b, L, at) => {
    const skin = paint(0x50575c, 0.46, 1);
    const pale = paint(0x747a78, 0.5, 1);
    const cuts = [at(0.34), at(1.0), at(1.84)] as const;
    b.turn([skin, ...JOINT_IN, [R, cuts[0]], pale, [R, cuts[1]], skin, [R, cuts[2]],
      skin, [R, L - 0.12], IRON, [R + 0.005, L - 0.12], [R + 0.005, L - 0.07], skin, [R, L - 0.07], ...jointOut(L)], 64, 0.004, 0.3);
    for (const z of cuts) {
      hoop(b, STEEL, R, z, 0.075, 0.016);
      hoop(b, DARK_IRON, R, z - 0.052, 0.028, 0.009);
      hoop(b, DARK_IRON, R, z + 0.052, 0.028, 0.009);
      b.around(16, 0, () => b.bolt(0, R + 0.016, z, 0.0085, IRON));
    }
    for (const a of [0, Math.PI]) {
      duct(b, a, cuts[1] + 0.12, cuts[2] - 0.11, paint(0x33383c, 0.5));
      b.decal('hatch', a, at(0.67), 0.42, pale);
      b.decal('redbars', a + 0.72, at(0.64), 0.24, pale);
      b.decal('chevrons', a - 0.62, at(0.67), 0.42, pale);
      b.decal('panel', a + 0.75, at(1.3), 0.29, skin);
      b.decal('lines', a - 0.68, at(1.36), 0.3, skin);
      b.decal('center', a - 0.68, at(1.62), 0.1, skin);
      b.decal('port', a + 0.7, at(2.02), 0.12, skin);
      b.decal('bars', a - 0.66, at(2.04), 0.18, skin);
    }
  },
  // Ladungen: dunkel, mit ockerfarbenem Ring und kräftigen Schraubkränzen
  'charge-1': (b, L, at) => {
    const skin = paint(0x3d4340, 0.58, 0.4);
    b.turn([IRON, ...JOINT_IN, [R + 0.006, 0.006], [R + 0.006, 0.05], skin, [R, 0.05], [R, 0.13], OCHRE, [R, 0.13], [R, 0.185], skin, [R, 0.185],
      [R, L - 0.05], IRON, [R + 0.006, L - 0.05], [R + 0.006, L - 0.006], ...jointOut(L)]);
    studs(b, 0.032, 16); studs(b, L - 0.026, 16);
    for (const a of [0, Math.PI]) {
      b.decal('warn', a, at(0.27), 0.12, skin);
      b.decal('stop', a + 0.85, at(0.27), 0.17, skin);
    }
  },
  'charge-2': (b, L, at) => {
    const skin = paint(0x3a3f3e, 0.56, 0.4);
    const rib = 0.009;
    b.turn([IRON, ...JOINT_IN, [R + 0.008, 0.006], [R + 0.008, 0.06], skin, [R, 0.06], [R, 0.12], OCHRE, [R, 0.12], [R, 0.17], skin, [R, 0.17], [R, 0.2],
      OCHRE, [R, 0.2], [R, 0.225], skin, [R, 0.225], [R, L - 0.06], IRON, [R + 0.008, L - 0.06], [R + 0.008, L - 0.006], ...jointOut(L)]);
    // Rippen im gleichen Abstand, bei längeren Teilen mehr davon
    const end = L - 0.17;
    const ribs = Math.round((end - 0.36) / 0.09);
    const mid = (0.36 + end) / 2;
    for (let i = 0; i <= ribs; i++) hoop(b, skin, R, 0.36 + ((end - 0.36) * i) / ribs, 0.036, rib);
    studs(b, 0.036, 20, 0.0095); studs(b, L - 0.032, 20, 0.0095);
    b.around(4, 0, () => {
      b.box(0, R + 0.006, mid, 0.09, 0.022, end - 0.3, DARK_IRON, 0.006);
      for (const z of [0.36, end]) for (const x of [-0.032, 0.032]) b.bolt(x, R + 0.017, z, 0.007);
      b.box(0, R + 0.016, mid, 0.045, 0.012, 0.09, RED, 0.003);
    });
    for (const a of [Math.PI / 4, (5 * Math.PI) / 4]) b.decal('warn', a, 0.29, 0.1, skin);
  },
  // Ladung L: grob gewickelter Mantel, Spannbänder längs
  'charge-3': (b, L, at) => {
    const skin = paint(0x45413a, 0.6, 0.3);
    const collar = 0.016;
    b.turn([IRON, ...JOINT_IN, [R + collar, 0.012], [R + collar, 0.09], DARK_IRON, [R + 0.004, 0.09], [R + 0.004, 0.13], OCHRE, [R, 0.13], [R, 0.2], skin, [R, 0.2], [R, 0.24],
      OCHRE, [R, 0.24], [R, 0.275], skin, [R, 0.275], [R, L - 0.16], OCHRE, [R, L - 0.16], [R, L - 0.125], DARK_IRON, [R + 0.004, L - 0.125], [R + 0.004, L - 0.09],
      IRON, [R + collar, L - 0.09], [R + collar, L - 0.012], ...jointOut(L)], 72);
    b.around(24, 0, () => { b.bolt(0, R + collar, 0.052, 0.0105); b.bolt(0, R + collar, L - 0.052, 0.0105); });
    const rows = Math.round((L - 0.56) / 0.105);
    for (let i = 0; i <= rows; i++) hoop(b, skin, R, 0.35 + ((L - 0.58) * i) / rows, 0.062, 0.011);
    b.around(8, Math.PI / 8, () => {
      b.box(0, R + 0.012, (L + 0.05) / 2, 0.034, 0.018, L - 0.5, IRON, 0.004);
      for (const z of [0.32, L - 0.27]) b.box(0, R + 0.016, z, 0.056, 0.026, 0.07, STEEL, 0.006);
    });
    for (const a of [0, Math.PI]) {
      b.box(0, a ? -R - 0.012 : R + 0.012, at(0.6), 0.1, 0.02, 0.17, DARK_IRON, 0.006);
      b.decal('warn', a + Math.PI / 2, at(0.6), 0.13, skin, R + 0.0205);
      b.decal('stop', a, at(0.88), 0.17, skin, R + 0.0115);
    }
  },
  // Ballast: Scheiben aus blankem Metall, verschraubt
  'ballast-1': (b, L) => {
    const slab: Tone = { ...tone(0x6f7479, 1, 0.36), bare: true };
    const lead: Tone = { ...tone(0x4a4f56, 1, 0.55), bare: true };
    const discs: (P | Tone)[] = [IRON, ...JOINT_IN, [R + 0.004, 0.006], [R + 0.004, 0.022]];
    for (let i = 0; i < 3; i++) {
      const z = 0.026 + i * 0.05;
      discs.push(i % 2 ? lead : slab, [R - 0.004, z], [R + 0.013, z + 0.002], [R + 0.013, z + 0.044], [R - 0.004, z + 0.046]);
    }
    b.turn([...discs, IRON, [R + 0.004, L - 0.022], [R + 0.004, L - 0.006], ...jointOut(L)], 72, 0.004);
    b.around(6, 0, () => {
      b.box(0, R + 0.012, L / 2, 0.05, 0.024, 0.165, DARK_IRON, 0.006);
      for (const z of [0.05, L - 0.05]) b.bolt(0, R + 0.026, z, 0.0125);
    });
    b.around(6, Math.PI / 6, () => b.box(0, R + 0.01, L / 2, 0.02, 0.01, 0.13, OCHRE, 0.002));
  },
  // Elektronik: helles Blech, Deckel mit Schrauben, Antennen und Stecker
  'brain-1': (b, L, at) => {
    const skin: Tone = { ...tone(0x8a9092, 1, 0.42, 0, 0.25), bare: true };
    b.turn([DARK_IRON, ...JOINT_IN, [R + 0.004, 0.006], [R + 0.004, 0.035], skin, [R, 0.035], [R, L - 0.035], DARK_IRON, [R + 0.004, L - 0.035], [R + 0.004, L - 0.006], ...jointOut(L)]);
    b.around(4, 0, () => {
      b.box(0, R - 0.004, L / 2, 0.15, 0.03, 0.2, paint(0x2f3639, 0.5), 0.006);
      for (const x of [-0.06, 0.06]) for (const z of [-0.082, 0.082]) b.bolt(x, R + 0.011, L / 2 + z, 0.0065);
      b.box(0, R + 0.012, L / 2 - 0.035, 0.07, 0.008, 0.05, GLASS, 0.002);
      for (let i = 0; i < 4; i++) b.box(0, R + 0.014, L / 2 + 0.03 + i * 0.016, 0.085, 0.012, 0.006, STEEL, 0.001);
    });
    // Blattantennen zwischen den Deckeln
    b.around(4, Math.PI / 4, () => {
      b.fin([[R - 0.01, L / 2 - 0.075, L / 2 + 0.075, 0.016], [R + 0.075, L / 2 - 0.005, L / 2 + 0.075, 0.009]], paint(0x23282a, 0.6), 0.02, 0.015);
    });
  }
};

Object.assign(BODY, {
  // Verbundtank: gewickelte Hülle mit schmalen Titanringen
  'body-4': (b: Builder, L: number, at: Along) => {
    const skin = paint(0x2f3437, 0.36);
    const band = paint(0x3a4043, 0.4);
    const ring: Tone = tone(0x8b857c, 1, 0.34);
    const n = Math.round((L - 0.3) / 0.075);
    b.turn([ring, ...JOINT_IN, [R + 0.004, 0.006], [R + 0.004, 0.05], skin, [R - 0.004, 0.06], ...curve(5, (t) => [R - 0.004 + 0.012 * Math.sin((t * Math.PI) / 2), 0.07 + t * 0.08] as const),
      ...Array.from({ length: n }, (_, i): (P | Tone)[] => { const z = 0.15 + ((L - 0.3) * i) / n; return [i % 2 ? skin : band, [R + 0.008, z], [R + 0.008, z + (L - 0.3) / n]]; }).flat(),
      skin, ...curve(5, (t) => [R - 0.004 + 0.012 * Math.cos((t * Math.PI) / 2), L - 0.15 + t * 0.08] as const), ring, [R + 0.004, L - 0.05], [R + 0.004, L - 0.006], ...jointOut(L)], 64, 0.003);
    studs(b, 0.028, 18, 0.0065); studs(b, L - 0.028, 18, 0.0065);
    for (const a of [0, Math.PI]) {
      b.at(new Matrix4().makeRotationZ(a), () => b.box(0, R + 0.012, L / 2, 0.05, 0.016, L - 0.34, skin, 0.006));
      b.decal('lines', a + Math.PI / 2 - 0.62, at(0.5), 0.24, skin);
      b.decal('center', a + Math.PI / 2 + 0.62, at(0.94), 0.1, skin);
    }
  },
  // Sucher: schmale Kragen direkt hinter der Spitze, je Generation andere Augen
  'seek-1': (b: Builder, L: number) => {
    const skin = paint(0x4a5052, 0.5, 0.2);
    b.turn([IRON, ...JOINT_IN, [R + 0.008, 0.006], [R + 0.008, 0.035], skin, [R + 0.002, 0.04], [R + 0.002, L - 0.04], IRON, [R + 0.008, L - 0.035], [R + 0.008, L - 0.006], ...jointOut(L)]);
    b.around(4, Math.PI / 4, () => b.at(new Matrix4().makeRotationX(Math.PI / 2 - 0.5).setPosition(0, R - 0.006, L * 0.52), () => {
      b.turn([GLASS, ...curve(7, (t) => [0.066 * Math.sin((t * Math.PI) / 2), -0.034 - 0.05 * Math.cos((t * Math.PI) / 2)] as const), STEEL, [0.076, -0.034], DARK_IRON, [0.086, -0.02], [0.09, 0.03]], 28, 0.002);
      b.turn([PUPIL, [0, -0.0855], [0.03, -0.0835]], 20, 0);
    }));
    b.around(4, 0, () => { b.box(0, R + 0.004, L / 2, 0.08, 0.014, 0.13, DARK_IRON, 0.004); for (const x of [-0.028, 0.028]) b.bolt(x, R + 0.011, L / 2, 0.0065); });
  },
  'seek-2': (b: Builder, L: number) => {
    const radome = paint(0x85877f, 0.44);
    const skin = paint(0x474d50, 0.5, 0.3);
    b.turn([DARK_IRON, ...JOINT_IN, [R + 0.006, 0.006], [R + 0.006, 0.05], radome, ...curve(10, (t) => [R + 0.004 + 0.02 * Math.sin(t * Math.PI), 0.055 + t * 0.24] as const), DARK_IRON, [R + 0.008, 0.3], [R + 0.008, 0.325],
      skin, [R, 0.33], [R, L - 0.03], IRON, [R + 0.005, L - 0.03], [R + 0.005, L - 0.006], ...jointOut(L)], 72, 0.003);
    b.around(8, 0, () => b.box(0, R + 0.0235, 0.175, 0.012, 0.007, 0.15, IRON, 0.002));
    b.around(16, 0, () => b.bolt(0, R + 0.008, 0.312, 0.0065));
    b.around(4, Math.PI / 4, () => b.box(0, R + 0.006, 0.372, 0.1, 0.016, 0.05, DARK_IRON, 0.004));
  },
  'seek-3': (b: Builder, L: number) => {
    const skin = paint(0x3b4144, 0.48);
    b.turn([DARK_IRON, ...JOINT_IN, [R + 0.003, 0.006], [R + 0.003, 0.03], skin, [R, 0.032], [R, L - 0.03], DARK_IRON, [R + 0.003, L - 0.028], [R + 0.003, L - 0.006], ...jointOut(L)]);
    // schräge Fenster, dahinter die Kamera
    b.around(4, Math.PI / 4, () => {
      b.box(0, R + 0.002, L / 2 + 0.03, 0.16, 0.05, 0.2, skin, 0.01);
      b.at(new Matrix4().makeRotationX(-0.52).setPosition(0, R + 0.018, L / 2 - 0.062), () => {
        b.box(0, 0, 0, 0.142, 0.012, 0.1, IRON, 0.003);
        b.box(0, 0.004, 0, 0.122, 0.01, 0.08, GLASS, 0.002);
        b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0.01, 0), () => b.turn([IRIS, [0.026, -0.001], [0.02, -0.002], PUPIL, [0.018, -0.002], [0, -0.0035]], 24, 0));
      });
      for (const x of [-0.064, 0.064]) b.bolt(x, R + 0.027, L / 2 + 0.105, 0.0055);
    });
  },
  'seek-4': (b: Builder, L: number) => {
    const skin = paint(0x353b3e, 0.5);
    const tile = tone(0x6f7468, 0, 0.6);
    b.turn([IRON, ...JOINT_IN, [R + 0.002, 0.006], [R + 0.002, 0.025], skin, [R, 0.026], [R, L - 0.026], IRON, [R + 0.002, L - 0.025], [R + 0.002, L - 0.006], ...jointOut(L)]);
    // Antennenkacheln rundum
    b.around(8, Math.PI / 8, () => {
      b.box(0, R - 0.002, L / 2, 0.142, 0.022, 0.17, skin, 0.005);
      for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) b.box(-0.045 + i * 0.03, R + 0.009, L / 2 - 0.06 + k * 0.03, 0.022, 0.006, 0.022, tile, 0.0015);
    });
  },
  // Störsender: vier flache Buckel mit Lamellen und Stabantennen
  'jam-1': (b: Builder, L: number) => {
    const skin = paint(0x43494a, 0.52, 0.3);
    const pod = paint(0x565c58, 0.5);
    b.turn([IRON, ...JOINT_IN, [R + 0.006, 0.006], [R + 0.006, 0.04], skin, [R, 0.042], [R, L - 0.042], IRON, [R + 0.006, L - 0.04], [R + 0.006, L - 0.006], ...jointOut(L)]);
    b.around(4, Math.PI / 4, () => {
      b.box(0, R + 0.012, L / 2, 0.13, 0.055, 0.27, pod, 0.018);
      for (let i = 0; i < 6; i++) b.box(0, R + 0.041, L / 2 - 0.085 + i * 0.034, 0.09, 0.012, 0.014, DARK_IRON, 0.002);
    });
    b.around(4, 0, () => {
      b.box(0, R + 0.006, L / 2, 0.06, 0.02, 0.09, DARK_IRON, 0.005);
      b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, R + 0.014, L / 2), () => b.turn([STEEL, [0, -0.1], [0.007, -0.092], RUBBER, [0.005, -0.09], [0.007, -0.014], STEEL, [0.013, -0.012], [0.013, 0.004]], 14, 0.001));
    });
    for (const a of [0, Math.PI]) b.decal('warn', a + 0.4, L - 0.075, 0.05, skin);
  },
  // Trennring: Spannband mit Sprengbolzen, vorne zu, damit die abgeworfene Stufe nicht hohl aussieht
  'split-1': (b: Builder, L: number) => {
    const skin = paint(0x33383b, 0.55, 0.4);
    b.turn([VOID, [0, 0.012], [R - 0.03, 0.012], IRON, [R - 0.03, 0.002], [R - 0.012, -0.004], [R, 0.003], [R + 0.014, 0.01], [R + 0.014, 0.045], skin, [R, 0.045], [R, 0.062],
      OCHRE, [R, 0.062], [R, 0.092], skin, [R, 0.092], [R, L - 0.02], ...jointOut(L)], 72, 0.003);
    b.around(8, Math.PI / 8, () => {
      b.box(0, R + 0.02, 0.028, 0.05, 0.022, 0.03, DARK_IRON, 0.004);
      b.bolt(-0.016, R + 0.031, 0.028, 0.0075); b.bolt(0.016, R + 0.031, 0.028, 0.0075);
    });
    for (const a of [0, Math.PI]) b.decal('warn', a + 0.4, L - 0.032, 0.05, skin);
  },
  // offener Gitterring
  'split-2': (b: Builder, L: number) => {
    const bar: Tone = { ...tone(0x6d7377, 1, 0.4), bare: true };
    b.turn([VOID, [0, 0.016], [R - 0.03, 0.016], IRON, [R - 0.03, 0.002], [R - 0.012, -0.004], [R, 0.003], [R + 0.01, 0.008], [R + 0.01, 0.036], [R - 0.03, 0.036], [R - 0.03, 0.02], VOID, [0, 0.02]], 64, 0.003);
    b.turn([VOID, [0, L - 0.05], [R - 0.03, L - 0.05], IRON, [R - 0.03, L - 0.054], [R, L - 0.054], ...jointOut(L)], 64, 0.003);
    const n = 8;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const a0 = (i / n) * 2 * Math.PI;
      rod(b, bar, [(R - 0.014) * Math.cos(a0), (R - 0.014) * Math.sin(a0), 0.03], [(R - 0.014) * Math.cos(a0 + (s * Math.PI) / n), (R - 0.014) * Math.sin(a0 + (s * Math.PI) / n), L - 0.05], 0.017);
    }
    b.around(n, 0, () => b.bolt(0, R + 0.008, 0.022, 0.009));
  },
  // Gitterstück: vier Holme mit Kreuzstreben, man sieht hindurch
  'truss-1': (b: Builder, L: number) => lattice(b, L, { ...tone(0x7a8083, 1, 0.4), bare: true }, 0.026, 0.015),
  // Kastenträger: dicke Holme, gelochte Bleche
  'truss-2': (b: Builder, L: number) => {
    const plate = paint(0x565d58, 0.55, 0.3);
    lattice(b, L, { ...tone(0x5c6164, 1, 0.45), bare: true }, 0.046, 0);
    const n = Math.max(2, Math.round((L - 0.1) / 0.2));
    const step = (L - 0.1) / n;
    b.around(4, 0, () => {
      b.box(0, BEAM, L / 2, 2 * BEAM - 0.03, 0.012, L - 0.09, plate, 0.003);
      for (let i = 0; i < n; i++) b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, BEAM + 0.004, 0.05 + (i + 0.5) * step), () =>
        b.turn([IRON, [0.072, 0.004], [0.072, -0.008], [0.056, -0.008], VOID, [0.052, -0.003], [0, -0.003]], 28, 0.002));
      for (const x of [-0.12, 0.12]) for (const z of [0.09, L - 0.09]) b.bolt(x, BEAM + 0.007, z, 0.009);
    });
  },
  // Heckkegel: läuft spitz zu, mit kleinem Auslass
  'tail-1': (b: Builder, L: number) => {
    const skin = paint(0x656a66, 0.52, 0.5);
    b.turn([IRON, ...JOINT_IN, [R + 0.004, 0.006], [R + 0.004, 0.034], skin, ...curve(14, (t) => [0.045 + (R - 0.045) * Math.cos((t * Math.PI) / 2) ** 0.8, 0.036 + t * (L - 0.06)] as const),
      STEEL, [0.047, L - 0.022], [0.047, L], [0.034, L], VOID, [0.032, L - 0.03], [0, L - 0.03]], 64, 0.003);
    studs(b, 0.02, 14, 0.0065);
    b.around(2, 0, () => strut(b, R + 0.004, 0.07, 0.15, L * 0.66, 0.012, skin));
  },
  // Prallblech: ausgestellter Kragen mit Hitzespuren vorne, Rippen dahinter
  'shield-1': (b: Builder, L: number) => {
    const wide = R + 0.15;
    b.turn([IRON, ...JOINT_IN, [R + 0.006, 0.006], heat(0.2), [R + 0.05, 0.01], heat(0.5), [R + 0.1, 0.026], heat(0.8), [wide, 0.056], STEEL, [wide + 0.006, 0.062], [wide + 0.002, 0.07], DARK_IRON, [R + 0.1, 0.044], [R + 0.05, 0.03], [R + 0.01, 0.028], IRON, [R + 0.01, L - 0.006], ...jointOut(L)], 72, 0.003);
    b.around(12, 0, () => { strut(b, R + 0.012, L - 0.016, wide - 0.012, 0.066, 0.014, IRON); b.bolt(0, R + 0.02, 0.012, 0.007); });
  },
  // Kreiselblock: blankes Schwungrad in einem offenen Ring, dazu drei Motoren
  'gyro-1': (b: Builder, L: number) => {
    const skin = paint(0x3f474a, 0.5, 0.3);
    const wheel: Tone = tone(0xa58a55, 1, 0.3);
    const [a, c] = [0.085, L - 0.085];
    b.turn([IRON, ...JOINT_IN, [R + 0.006, 0.006], [R + 0.006, 0.03], skin, [R, 0.032], [R, a], IRON, [R - 0.05, a + 0.004], VOID, [R - 0.06, a + 0.01], [R - 0.06, c - 0.01], IRON, [R - 0.05, c - 0.004], [R, c], skin, [R, c], [R, L - 0.032], IRON, [R + 0.006, L - 0.03], [R + 0.006, L - 0.006], ...jointOut(L)], 72, 0.003);
    const mid = L / 2;
    b.turn([wheel, [R - 0.058, mid - 0.05], [R - 0.012, mid - 0.05], [R - 0.004, mid - 0.04], STEEL, [R - 0.004, mid - 0.012], DARK_IRON, [R - 0.014, mid - 0.008], [R - 0.014, mid + 0.008], STEEL, [R - 0.004, mid + 0.012], wheel, [R - 0.004, mid + 0.04], [R - 0.012, mid + 0.05], [R - 0.058, mid + 0.05]], 72, 0.002);
    b.around(3, Math.PI / 2, () => {
      b.box(0, R + 0.012, mid, 0.09, 0.05, L - 0.06, skin, 0.008);
      b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, R + 0.036, mid), () => b.turn([OCHRE, [0, -0.012], [0.024, -0.012], IRON, [0.03, -0.008], [0.032, 0.006]], 20, 0.002));
      for (const x of [-0.032, 0.032]) for (const z of [0.045, L - 0.045]) b.bolt(x, R + 0.037, z, 0.0065);
    });
  },
  // Gelenk: Faltenbalg zwischen zwei Flanschen, vier Stellzylinder
  'joint-1': (b: Builder, L: number) => {
    const skin = paint(0x474f50, 0.5, 0.3);
    const [a, c] = [0.075, L - 0.075];
    const folds = 5;
    b.turn([IRON, ...JOINT_IN, [R + 0.008, 0.006], [R + 0.008, 0.028], skin, [R, 0.03], [R, a], ...Array.from({ length: folds }, (_, i): (P | Tone)[] => {
      const z = a + (i * (c - a)) / folds;
      const w = (c - a) / folds;
      return [RUBBER, [R - 0.042, z + 0.002], [R - 0.008, z + w * 0.42], [R - 0.008, z + w * 0.58], [R - 0.042, z + w - 0.002]];
    }).flat(), skin, [R, c], [R, L - 0.03], IRON, [R + 0.008, L - 0.028], [R + 0.008, L - 0.006], ...jointOut(L)], 64, 0.003);
    b.around(4, Math.PI / 4, () => {
      for (const z of [a - 0.022, c + 0.022]) { b.box(0, R + 0.016, z, 0.056, 0.04, 0.04, IRON, 0.006); b.bolt(0, R + 0.036, z, 0.01); }
      rod(b, DARK_IRON, [0, R + 0.018, a - 0.01], [0, R + 0.018, L / 2 + 0.015], 0.03);
      rod(b, STEEL, [0, R + 0.018, L / 2], [0, R + 0.018, c + 0.01], 0.016);
    });
    b.around(12, 0.13, () => { b.bolt(0, R + 0.008, 0.017, 0.006); b.bolt(0, R + 0.008, L - 0.017, 0.006); });
  },
  'mount-2': (b: Builder, L: number) => spread(b, L, 2, 0x5a5f58),
  'mount-3': (b: Builder, L: number) => spread(b, L, 3, 0x50585b),
  'mount-4': (b: Builder, L: number) => spread(b, L, 4, 0x4a5054),
  'bus-1': (b: Builder, L: number) => tray(b, L, 2, 0x6b6a5c),
  'bus-2': (b: Builder, L: number) => tray(b, L, 3, 0x5c6262)
});
/** Mehrfachträger: der gleiche Kegel nach vorn gedreht, darauf Klammern und Kabel, die sich lösen */
function tray(b: Builder, L: number, n: number, hex: number): void {
  const [scale, off] = SEATS[n]!;
  const r = R * scale;
  const cone = 0.26;
  // halbe Drehung um die Hochachse: Die Plätze bleiben links und rechts gleich
  b.at(new Matrix4().makeRotationY(Math.PI).setPosition(0, 0, cone), () => spread(b, cone, n, hex));
  // dahinter das Gerät, das im richtigen Moment loslässt
  b.turn([IRON, ...JOINT_IN.map(([q, z]) => [q, z + cone] as const), [R + 0.004, cone + 0.012], paint(hex, 0.5, 0.35), [R, cone + 0.014], [R, L - 0.03], IRON, [R + 0.006, L - 0.028], [R + 0.006, L - 0.006], ...jointOut(L)], 72, 0.003);
  b.around(6, 0.3, () => b.box(0, R + 0.006, (cone + L) / 2, 0.075, 0.016, 0.075, DARK_IRON, 0.006));
  b.around(6, 0.3, () => { for (const x of [-0.026, 0.026]) b.bolt(x, R + 0.015, (cone + L) / 2, 0.005); });
  b.around(n, n === 2 ? 0 : Math.PI / 2, () => {
    // Klammer über die Naht zum Kopf, daneben das Kabel
    b.at(new Matrix4().setPosition(0, off, 0), () => {
      for (const x of [-0.05, 0.05]) b.box(x, r + 0.012, 0.018, 0.022, 0.02, 0.058, STEEL, 0.004);
    });
    rod(b, DARK_IRON, [0.03, off + r + 0.012, 0.02], [0.03, R + 0.012, cone + 0.03], 0.008);
  });
}
/** halbe Breite eines Gitterstücks */
const BEAM = 0.148;
/** Endringe, vier Holme und dazwischen Kreuze (size 0 = keine) */
function lattice(b: Builder, L: number, bar: Tone, beam: number, size: number): void {
  for (const [z, s] of [[0, 1], [L, -1]] as const) b.turn([VOID, ...((s > 0 ? [[0, z + 0.016], [R - 0.03, z + 0.016], IRON, ...JOINT_IN, [R + 0.006, 0.008], [R + 0.006, 0.036], [R - 0.04, 0.036], VOID, [0, 0.03]]
    : [[0, z - 0.03], [R - 0.04, z - 0.036], IRON, [R - 0.04, z - 0.036], [R + 0.006, z - 0.036], [R + 0.006, z - 0.008], ...jointOut(L), VOID, [0, z - 0.012]]) as (P | Tone)[])], 64, 0.003);
  for (const x of [-BEAM, BEAM]) for (const y of [-BEAM, BEAM]) b.box(x, y, L / 2, beam, beam, L - 0.05, bar, beam * 0.2);
  b.around(12, 0.13, () => { b.bolt(0, R + 0.005, 0.022, 0.0075); b.bolt(0, R + 0.005, L - 0.022, 0.0075); });
  if (!size) return;
  const n = Math.max(2, Math.round((L - 0.08) / 0.21));
  const step = (L - 0.08) / n;
  b.around(4, 0, () => {
    for (let i = 0; i < n; i++) {
      const [z0, z1] = [0.04 + i * step, 0.04 + (i + 1) * step];
      rod(b, bar, [-BEAM, BEAM, z0], [BEAM, BEAM, z1], size);
      rod(b, bar, [BEAM, BEAM, z0], [-BEAM, BEAM, z1], size);
      if (i) rod(b, bar, [-BEAM, BEAM, z0], [BEAM, BEAM, z0], size);
    }
  });
}
/** Plätze der Antriebe hinter einem Halter oder der Köpfe vor einem Mehrfachträger: Verkleinerung und Abstand von der Achse */
const SEATS: Record<number, readonly [scale: number, off: number]> = { 1: [1, 0], 2: [0.68, 0.172], 3: [0.6, 0.188], 4: [0.55, 0.2] };
export const seatsOf = (holder: SectionId | undefined): { x: number; y: number; scale: number }[] => {
  const n = (holder && ['mount', 'bus'].includes(sectionPart(holder).kind) && sectionPart(holder).count) || 1;
  const [scale, off] = SEATS[n]!;
  const from = n === 2 ? 0 : n === 3 ? Math.PI / 2 : Math.PI / 4;
  return Array.from({ length: n }, (_, i) => ({ x: Math.cos(from + (i / n) * 2 * Math.PI) * off, y: Math.sin(from + (i / n) * 2 * Math.PI) * off, scale }));
};
/** Halter: eine Hülle, die sich auf mehrere Anschlüsse verteilt */
function spread(b: Builder, L: number, n: number, hex: number): void {
  const [scale, off] = SEATS[n]!;
  const skin = paint(hex, 0.52, 0.3);
  const r = R * scale;
  b.turn([IRON, ...JOINT_IN, [R + 0.008, 0.006], [R + 0.008, 0.038], skin, [R, 0.04], ...curve(5, (t) => [R - 0.05 * t * t, 0.05 + t * 0.09] as const), VOID, [0, 0.15]], 72, 0.003);
  b.around(n, n === 2 ? 0 : n === 3 ? Math.PI / 2 : Math.PI / 4, () => {
    // schief gezogener Kegel vom Rumpf zum Anschluss
    const slide = (z: number) => off * Math.min(1, Math.max(0, (z - 0.05) / (L - 0.09)));
    const rows = curve(7, (t) => { const s = t * t * (3 - 2 * t); return [R * 0.93 + (r + 0.006 - R * 0.93) * s, 0.05 + t * (L - 0.09)]; });
    for (let i = 0; i + 1 < rows.length; i++) {
      const [p, q] = [rows[i]!, rows[i + 1]!];
      const [y0, y1] = [slide(p[1]), slide(q[1])];
      const m = new Matrix4().set(1, 0, 0, 0, 0, 1, (y1 - y0) / (q[1] - p[1]), y0 - ((y1 - y0) / (q[1] - p[1])) * p[1], 0, 0, 1, 0, 0, 0, 0, 1);
      b.at(m, () => b.turn([skin, p, q], 40, 0));
    }
    b.at(new Matrix4().setPosition(0, off, 0), () => {
      b.turn([IRON, [r + 0.006, L - 0.04], [r + 0.012, L - 0.036], [r + 0.012, L - 0.006], [r - 0.01, L - 0.002], DARK_IRON, [r - 0.02, L - 0.004], [0, L - 0.004]], 48, 0.002);
      b.around(10, 0.2, () => b.bolt(0, r + 0.012, L - 0.021, 0.0065));
    });
  });
  studs(b, 0.022, 14, 0.0065);
}
/** Rundstab von Punkt zu Punkt */
function rod(b: Builder, t: Tone, a: V, c: V, size: number): void {
  const d = new Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
  const m = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), d.clone().normalize()));
  m.setPosition((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2);
  b.at(m, () => b.box(0, 0, 0, size, size, d.length(), t, size * 0.3));
}
/** Verkleidung zwischen Antrieb und Trennring: so lang, vorne so weit, dazwischen so dick, dass die Düse hineinpasst */
const SKIRTS: Record<string, readonly [length: number, front: number, wide: number]> = {
  'engine-1': [0.46, R, R], 'engine-2': [0.6, R, R + 0.058], 'engine-3': [0.3, 0.286, 0.27], 'engine-4': [0.25, 0.244, 0.236], 'engine-5': [0.42, 0.262, 0.275],
  'engine-6': [0.55, 0.2, R], 'engine-7': [0.44, R, R + 0.03], 'engine-8': [0.34, 0.27, 0.285], 'engine-9': [0.46, R, R + 0.036],
  'bell-1': [0.32, R, R], 'bell-2': [0.35, 0.249, 0.249], 'bell-3': [0.25, 0.237, 0.237], 'bell-4': [0.47, R, R], 'bell-5': [0.57, R, R],
  'bell-6': [0.35, 0.236, 0.236], 'bell-7': [0.31, R, R], 'can-1': [0.24, R, R], 'can-2': [0.24, R, R]
};
export const skirtOf = (id: SectionId | undefined) => (id ? SKIRTS[id] : undefined);
/** endet hinten bei z = 0 am Trennring */
function skirt(open: boolean, long: number, front: number, wide: number, space = false): (b: Builder) => void {
  const skin = space ? paint(0xb3b4ac, 0.5, 0.45) : paint(0x4a5054, 0.52, 0.6);
  const at = (t: number) => (t < 0.35 ? front + (wide - front) * (t / 0.35) : t < 0.72 ? wide : wide + (R - wide) * ((t - 0.72) / 0.28)) + 0.003;
  if (!open) return (b) => {
    b.turn([IRON, [front - 0.006, -long], [front + 0.012, -long], [front + 0.012, -long + 0.03], skin, ...curve(16, (t) => [at(t), -long + 0.032 + t * (long - 0.06)] as const),
      IRON, [R + 0.012, -0.026], [R + 0.012, -0.002], [R - 0.02, -0.002], VOID, ...curve(8, (t) => [at(1 - t) - 0.012, -0.01 - t * (long - 0.02)] as const)], 72, 0.003, 0.2);
    const n = 12;
    // Längsspanten und Entlüftung für den Start der oberen Stufe
    b.around(n, 0, () => {
      for (let k = 0; k < 4; k++) {
        const t0 = 0.06 + k * 0.22;
        const t1 = t0 + 0.215;
        strut(b, at(t0) + 0.003, -long + 0.032 + t0 * (long - 0.06), at(t1) + 0.003, -long + 0.032 + t1 * (long - 0.06), 0.011, skin);
      }
    });
    b.around(4, Math.PI / 4, () => b.box(0, wide + 0.001, -long * 0.5, 0.07, 0.012, 0.09, VOID, 0.003));
    b.around(16, 0.1, () => b.bolt(0, front + 0.012, -long + 0.015, 0.007));
  };
  const bar: Tone = { ...tone(0x6d7377, 1, 0.4), bare: true };
  return (b) => {
    b.turn([IRON, [front - 0.012, -long], [front + 0.012, -long], [front + 0.012, -long + 0.03], [front - 0.012, -long + 0.03], [front - 0.012, -long]], 64, 0.003);
    const n = 8;
    const wideOf = Math.max(wide, R) + 0.004;
    b.turn([IRON, [wideOf - 0.01, -long * 0.5 - 0.01], [wideOf + 0.008, -long * 0.5 - 0.01], [wideOf + 0.008, -long * 0.5 + 0.01], [wideOf - 0.01, -long * 0.5 + 0.01], [wideOf - 0.01, -long * 0.5 - 0.01]], 64, 0.002);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const p = (q: number, rr: number, z: number): V => [rr * Math.cos((q * Math.PI) / n), rr * Math.sin((q * Math.PI) / n), z];
      rod(b, bar, p(2 * i, front, -long + 0.02), p(2 * i + s, wideOf, -long * 0.5), 0.017);
      rod(b, bar, p(2 * i + s, wideOf, -long * 0.5), p(2 * i, R - 0.01, 0.01), 0.017);
    }
  };
}

/** Kränze um den eigenen Mittelpunkt; blade = ein bewegliches Ruder oder ein Zusatz, radial +Y */
export interface FinPlan {
  /** y(m) = Abstand von der Achse mit angepasster Spannweite; ring zeichnet rundherum */
  fixed?(b: Builder, y: Along, ring: Ring): void;
  blade?(b: Builder, y: Along): void;
  /** Klappflügel: blade liegt eingeklappt nach hinten, Gelenk bei [y, z] */
  hinge?: readonly [number, number];
  /** Bremsklappe: am gleichen Gelenk, aber nur auf Befehl offen und nicht ganz senkrecht */
  flap?: true;
  /** Landebeine: Winkel ums Gelenk angelegt und ausgeklappt (0 = quer weg, minus = nach vorn), dazu eine Strebe von [y, z] am Rumpf bis so weit draussen am Bein */
  swing?: { shut: number; open: number; strut: readonly [number, number]; out: number };
  /** Zusätze, die abfallen: Abstand ihrer Achse und Lage der Düse */
  pod?: readonly [number, number];
}
type Ring = (draw: (i: number) => void) => void;
const WING_TONES = { klein: paint(0x363c3f, 0.66), delta: paint(0x4d5453, 0.66, 0.55), kreuz: paint(0x434944, 0.66, 0.5) };
const PLY = paint(0x8f7850, 0.62, 0.5);
const PLY_EDGE = paint(0x6b5636, 0.66);
const boss = (b: Builder, ring: Ring, z: number, size = 0.055): void => {
  ring(() => {
    const m = new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, R, z);
    b.at(m, () => b.turn([IRON, [0, -0.02], [size * 0.8, -0.02], [size, -0.006], [size, 0.02]], 24, 0.003));
  });
};
const FINS: Record<Exclude<FinId, 'strap-1' | 'strap-2' | 'strap-3' | 'vane-1' | 'vane-2' | 'wing-6' | 'sun-1' | 'sun-2' | 'dish-1' | 'leg-1'>, FinPlan> = {
  // Leitwerk aus Blech: Holm, Rippen, Nieten, am Ende eine kleine Endscheibe
  'fin-1': {
    fixed: (b, _y, ring) => {
      hoop(b, OLIVE, R, -0.01, 0.38, 0.006);
      for (const z of [-0.18, 0.16]) { hoop(b, IRON, R + 0.004, z, 0.022, 0.005); }
      boss(b, ring, 0, 0.045);
      ring(() => { for (const x of [-0.026, 0.026]) for (const z of [-0.14, -0.07, 0.07, 0.13]) b.bolt(x, R + 0.006, z, 0.0055); });
    },
    blade: (b, y) => {
      const tip = y(0.36);
      b.fin([[R + 0.018, -0.17, 0.17, 0.022], [tip, -0.09, 0.18, 0.018]], OLIVE, 0.02, 0.016);
      b.box(0, tip, 0.045, 0.1, 0.007, 0.27, OLIVE, 0.002);
      for (const u of [0.32, 0.62]) for (const s of [-1, 1]) b.box(s * 0.0105, R + 0.018 + (tip - R) * u, 0.035, 0.005, 0.012, 0.25, LAP, 0.0015);
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.box(s * 0.0125, R + 0.05 + (tip - R - 0.08) * (i / 5), 0.0, 0.004, 0.006, 0.006, STEEL, 0.001);
      b.box(0, R + 0.03, -0.01, 0.036, 0.026, 0.16, IRON, 0.006);
    }
  },
  'fin-2': {
    fixed: (b, y, ring) => {
      hoop(b, WING_TONES.delta, R, 0.01, 0.26, 0.008);
      boss(b, ring, 0, 0.05);
    },
    blade: (b, y) => {
      b.fin([[R + 0.025, -0.1, 0.15, 0.028], [y(0.5), -0.1, 0.1, 0.012]], paint(0x3b4143, 0.5), 0.03, 0.03);
      b.box(0, R + 0.03, 0, 0.045, 0.03, 0.12, IRON, 0.006);
    }
  },
  // Sperrholz: heller Lack auf Birke, mit Leisten und Nägeln
  'fin-6': {
    fixed: (b, _y, ring) => {
      hoop(b, OLIVE, R, 0, 0.3, 0.007);
      ring(() => { for (const x of [-0.024, 0.024]) b.box(x, R + 0.02, 0, 0.022, 0.034, 0.4, PLY_EDGE, 0.004); });
    },
    blade: (b, y) => {
      b.fin([[R + 0.012, -0.28, 0.24, 0.024], [y(0.2), -0.17, 0.24, 0.022], [y(0.38), -0.02, 0.23, 0.018]], PLY, 0.02, 0.014);
      for (const z of [0.02, 0.14]) for (const s of [-1, 1]) b.box(s * 0.013, (R + y(0.36)) / 2 + 0.01, z, 0.008, y(0.33) - R, 0.022, PLY_EDGE, 0.002);
      for (const z of [-0.12, -0.02, 0.08, 0.18]) for (const s of [-1, 1]) b.box(s * 0.036, R + 0.024, z, 0.004, 0.009, 0.009, STEEL, 0.001);
    }
  },
  // Entenflügel: kleine Dreiecke, die ganz schwenken
  'fin-4': {
    fixed: (b, y, ring) => {
      hoop(b, WING_TONES.klein, R, 0.01, 0.2, 0.007);
      boss(b, ring, 0.01, 0.046);
    },
    blade: (b, y) => {
      b.fin([[R + 0.022, -0.11, 0.12, 0.024], [y(0.16), -0.02, 0.11, 0.017], [y(0.33), 0.065, 0.115, 0.009]], paint(0x3b4144, 0.5), 0.03, 0.02);
      b.box(0, R + 0.03, 0.01, 0.04, 0.026, 0.1, IRON, 0.006);
    }
  },
  // Klappruder: liegen flach nach hinten am Rumpf, bis die Rakete unterwegs ist
  'fin-5': {
    hinge: [R + 0.04, 0.0],
    fixed: (b, y, ring) => {
      const skin = WING_TONES.klein;
      const long = y(0.5) - R;
      hoop(b, skin, R, -0.05, 0.13, 0.009);
      hoop(b, IRON, R, long + 0.03, 0.03, 0.009);
      ring(() => {
        // Mulde, Gelenkbock und Feder
        b.box(0, R + 0.002, long / 2 + 0.02, 0.075, 0.02, long + 0.03, skin, 0.006);
        b.box(0, R + 0.0125, long / 2 + 0.04, 0.034, 0.003, long - 0.06, VOID, 0.001);
        for (const x of [-0.03, 0.03]) {
          b.box(x, R + 0.032, 0, 0.018, 0.06, 0.13, IRON, 0.006);
          b.at(new Matrix4().makeRotationZ(x > 0 ? -Math.PI / 2 : Math.PI / 2).setPosition(x + Math.sign(x) * 0.009, R + 0.04, 0), () => b.bolt(0, 0, 0, 0.014));
        }
      });
    },
    blade: (b, y) => {
      const y0 = R + 0.04;
      const top = y(0.5);
      b.fin([[y0 - 0.022, -0.075, 0.05, 0.028], [y0 + 0.07, -0.11, 0.075, 0.024], [top, -0.06, 0.06, 0.012]], paint(0x4a5256, 0.5, 0.2), 0.04, 0.03);
      b.box(0, y0 + 0.002, -0.005, 0.036, 0.045, 0.12, IRON, 0.007);
    }
  },
  'fin-3': {
    fixed: (b, y, ring) => {
      hoop(b, WING_TONES.kreuz, R, 0, 0.2, 0.01);
      boss(b, ring, 0, 0.06);
    },
    blade: (b, y) => {
      // Gitterruder: Rahmen mit Rautengitter
      const y0 = R + 0.1;
      const h = y(0.46) - y0;
      const w = 0.3;
      const d = 0.085;
      const bar = 0.012;
      const lattice: Tone = { ...tone(0x3b4043, 0.8, 0.62), bare: true };
      const frame: Tone = { ...tone(0x44494c, 0.85, 0.6), bare: true };
      const mid = y0 + h / 2;
      b.box(0, R + 0.05, 0, 0.055, 0.13, 0.07, IRON, 0.008);
      for (const s of [-1, 1]) {
        b.box((s * w) / 2, mid, 0, bar * 1.5, h + bar, d + 0.012, frame, 0.004);
        b.box(0, mid + (s * h) / 2, 0, w, bar * 1.5, d + 0.012, frame, 0.004);
      }
      const step = 0.12;
      for (const s of [-1, 1]) {
        for (let k = -h; k < w + h; k += step) {
          // Gerade x = -w/2 + k ± y, auf den Rahmen gekürzt
          const y1 = Math.max(0, -k);
          const y2 = Math.min(h, w - k);
          if (y2 - y1 < 0.02) continue;
          const c = (y1 + y2) / 2;
          const m = new Matrix4().makeRotationZ((-s * Math.PI) / 4).setPosition(s * (-w / 2 + k + c), y0 + c, 0);
          b.at(m, () => b.box(0, 0, 0, bar * 0.55, (y2 - y1) * Math.SQRT2, d, lattice, 0.001));
        }
      }
    }
  },
  'wing-1': {
    fixed: (b, y, ring) => {
      hoop(b, IRON, R, -0.55, 0.05, 0.009);
      hoop(b, IRON, R, 0.55, 0.05, 0.009);
      ring(() => {
        b.fin([[R - 0.02, -0.6, 0.6, 0.034], [y(0.13), -0.42, 0.58, 0.016]], OLIVE, 0.05, 0.03);
        b.box(0, R + 0.008, 0, 0.07, 0.026, 1.0, LAP, 0.007);
        for (let i = 0; i < 5; i++) for (const x of [-0.026, 0.026]) b.bolt(x, R + 0.021, -0.42 + i * 0.21, 0.0055);
      });
    }
  },
  'wing-2': {
    fixed: (b, y, ring) => {
      const root = 1.5;
      const z0 = -root / 2;
      const z1 = root / 2;
      hoop(b, WING_TONES.delta, R, z0 + 0.09, 0.06, 0.01);
      hoop(b, IRON, R, z1 - 0.03, 0.05, 0.01);
      ring(() => {
        // langer Vorläufer, dann die grosse Fläche
        b.fin([[R - 0.02, z0, z1, 0.05], [R + 0.05, z0 + 0.24, z1, 0.04], [y(0.26), z0 + root * 0.52, z1, 0.028], [y(0.52), z0 + root * 0.8, z1, 0.014]],
          WING_TONES.delta, 0.07, 0.03);
        b.box(0, R + 0.008, 0.1, 0.085, 0.03, root - 0.24, paint(0x4a5150), 0.008);
        for (let i = 0; i < 6; i++) for (const x of [-0.033, 0.033]) b.bolt(x, R + 0.023, z0 + 0.32 + (i * (root - 0.46)) / 5, 0.006);
      });
    }
  },
  'wing-3': {
    fixed: (b, y, ring) => {
      for (const z of [-0.36, 0.36]) {
        hoop(b, IRON, R, z, 0.07, 0.014);
        b.around(12, 0.13, () => b.bolt(0, R + 0.014, z, 0.009));
      }
      hoop(b, WING_TONES.kreuz, R, 0, 0.62, 0.007);
      ring(() => {
        b.fin([[R - 0.01, -0.42, 0.4, 0.052], [y(0.3), -0.2, 0.4, 0.036], [y(0.8), 0.14, 0.42, 0.014]], WING_TONES.kreuz, 0.075, 0.04);
        b.box(0, R + 0.018, 0.01, 0.1, 0.05, 0.66, paint(0x363b3a), 0.012);
        for (let i = 0; i < 4; i++) for (const x of [-0.036, 0.036]) b.bolt(x, R + 0.043, -0.25 + i * 0.17, 0.008);
        b.box(0, y(0.8), 0.28, 0.022, 0.022, 0.32, IRON, 0.006);
      });
    }
  },
  // Ringflügel auf vier Stegen
  'wing-4': {
    fixed: (b, y) => {
      const r = y(0.36);
      const skin = paint(0x4a5257, 0.5, 0.3);
      const thick = 0.013;
      hoop(b, IRON, R, -0.1, 0.05, 0.011);
      hoop(b, IRON, R, 0.1, 0.05, 0.011);
      b.around(12, 0.13, () => { b.bolt(0, R + 0.011, -0.1, 0.0075); b.bolt(0, R + 0.011, 0.1, 0.0075); });
      // Querschnitt wie ein Tragflügel: vorn rund, hinten spitz
      b.turn([STEEL, [r, -0.18], [r + thick * 0.8, -0.165], skin, [r + thick * 0.8, -0.165], [r + thick, -0.12], [r + thick * 0.7, 0.05], IRON, [r + thick * 0.4, 0.12], [r + 0.002, 0.18]], 72, 0.002);
      b.turn([IRON, [r + 0.002, 0.18], [r - thick * 0.4, 0.12], skin, [r - thick * 0.5, 0.05], [r - thick * 0.7, -0.12], STEEL, [r - thick * 0.6, -0.165], [r, -0.18]], 72, 0.002);
      b.around(4, Math.PI / 4, () => {
        b.fin([[R - 0.01, -0.15, 0.15, 0.03], [(R + r) / 2, -0.11, 0.13, 0.02], [r - 0.004, -0.12, 0.12, 0.022]], paint(0x363c3f, 0.6), 0.05, 0.03);
        b.box(0, r + thick, 0, 0.05, 0.012, 0.16, IRON, 0.004);
        for (const z of [-0.055, 0.055]) b.bolt(0, r + thick + 0.006, z, 0.007);
      });
    }
  },
  // Klappflügel: lange schmale Flügel, die unter dem Jet nach hinten liegen
  'wing-5': {
    hinge: [R + 0.045, 0.03],
    fixed: (b, _, ring) => {
      const skin = paint(0x3f464a, 0.55, 0.3);
      hoop(b, IRON, R, -0.2, 0.06, 0.012);
      hoop(b, IRON, R, 0.76, 0.05, 0.01);
      ring(() => {
        // Mulde und Gelenkbock
        b.box(0, R + 0.008, 0.28, 0.1, 0.024, 0.94, skin, 0.007);
        b.box(0, R + 0.0205, 0.38, 0.04, 0.003, 0.7, VOID, 0.001);
        for (const x of [-0.034, 0.034]) {
          b.box(x, R + 0.04, -0.05, 0.02, 0.07, 0.22, IRON, 0.006);
          b.at(new Matrix4().makeRotationZ(x > 0 ? -Math.PI / 2 : Math.PI / 2).setPosition(x + Math.sign(x) * 0.01, R + 0.045, 0.03), () => b.bolt(0, 0, 0, 0.017));
          for (let i = 0; i < 6; i++) b.bolt(Math.sign(x) * 0.041, R + 0.02, 0.14 + i * 0.115, 0.006);
        }
      });
    },
    blade: (b, y) => {
      const top = y(0.8);
      const skin = paint(0x565e61, 0.5, 0.2);
      const y0 = R + 0.045;
      b.fin([[y0 - 0.03, -0.14, 0.05, 0.03], [y0 + 0.08, -0.17, 0.0, 0.026], [top, -0.135, -0.035, 0.012]], skin, 0.05, 0.03);
      b.box(0, y0 + 0.005, -0.045, 0.04, 0.05, 0.16, IRON, 0.008);
      b.box(0, top - 0.004, -0.085, 0.018, 0.018, 0.12, DARK_IRON, 0.004);
    }
  },
  // Bremsklappen wie an den alten Sturzkampfbombern: gelochte Bleche, innen rot
  'brake-1': {
    hinge: [R + 0.024, 0],
    flap: true,
    fixed: (b, y, ring) => {
      const long = y(0.31) - R;
      hoop(b, IRON, R, -0.06, 0.07, 0.012);
      ring(() => {
        b.box(0, R - 0.008, long / 2 + 0.02, 0.17, 0.036, long + 0.05, paint(0x33393c, 0.6), 0.008);
        for (const x of [-0.062, 0.062]) {
          b.box(x, R + 0.02, -0.012, 0.026, 0.036, 0.06, IRON, 0.006);
          b.at(new Matrix4().makeRotationZ(x > 0 ? -Math.PI / 2 : Math.PI / 2).setPosition(x + Math.sign(x) * 0.013, R + 0.024, 0), () => b.bolt(0, 0, 0, 0.012));
        }
        // Zylinder, der die Klappe drückt
        b.at(new Matrix4().makeRotationX(0).setPosition(0, R + 0.012, 0), () => b.turn([STEEL, [0, 0.03], [0.011, 0.03], [0.011, 0.15], IRON, [0.007, 0.152], [0.007, 0.2], [0, 0.2]], 16, 0.002));
      });
    },
    blade: (b, y) => {
      const y0 = R + 0.024;
      const top = y(0.31);
      const skin = paint(0x4c5458, 0.55, 0.4);
      const h = top - y0;
      b.box(0, y0 + h / 2 + 0.01, -0.006, 0.172, h - 0.02, 0.01, skin, 0.003);
      b.box(0, y0 + h / 2 + 0.01, 0.002, 0.166, h - 0.026, 0.008, RED, 0.002);
      b.box(0, y0, 0, 0.09, 0.022, 0.022, IRON, 0.006);
      // Rippen und Löcher
      for (const x of [-0.076, 0, 0.076]) b.box(x, y0 + h / 2 + 0.008, 0.011, 0.008, h - 0.04, 0.014, RED, 0.002);
      const rows = Math.max(3, Math.round((h - 0.05) / 0.062));
      for (let i = 0; i < rows; i++) for (const x of [-0.038, 0.038]) {
        const at = y0 + 0.05 + ((h - 0.08) * i) / (rows - 1);
        b.at(new Matrix4().setPosition(x, at, 0), () => {
          b.turn([VOID, [0, -0.0125], [0.0185, -0.0125], IRON, [0.0185, -0.0125], [0.0225, -0.011]], 20, 0.001);
          b.turn([IRON, [0.0225, 0.0065], [0.0185, 0.0075], VOID, [0.0185, 0.0075], [0, 0.0075]], 20, 0.001);
        });
      }
    }
  },
  // Zusatzraketen: eigener kleiner Körper auf zwei Haltern
  'boost-1': { pod: [R + 0.155, 0.45], blade: (b) => strapOn(b, 0.115, 0.92, 0x5b6052) },
  'boost-2': { pod: [R + 0.2, 0.69], blade: (b) => strapOn(b, 0.16, 1.4, 0x6b6f6a) },
  // Abwurftank: Tropfen mit kleinen Flossen
  'pod-1': {
    pod: [R + 0.2, 0.52],
    blade: (b) => {
      const r = 0.15;
      const skin = paint(0x7b8383, 0.5, 0.7);
      const y = R + 0.2;
      const out = (t: number) => r * Math.sqrt(Math.max(0, 1 - ((t - 0.42) / (t < 0.42 ? 0.42 : 0.6)) ** 2)) ** (t < 0.42 ? 1 : 1.25);
      b.at(new Matrix4().makeTranslation(0, y, 0), () => {
        b.turn([STEEL, ...curve(5, (t) => [out(t * 0.05), -0.52 + t * 0.052] as const), skin, ...curve(26, (t) => [out(0.05 + t * 0.95), -0.52 + (0.05 + t * 0.95) * 1.04] as const)], 48, 0.002);
        for (const z of [-0.2, 0.12]) hoop(b, IRON, r * 0.985, z, 0.026, 0.006, 48);
        b.around(3, Math.PI / 2, () => b.fin([[0.03, 0.26, 0.5, 0.014], [0.15, 0.4, 0.52, 0.008]], paint(0x4a5054), 0.03, 0.02));
        b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, r - 0.004, -0.3), () => b.turn([DARK_IRON, [0, -0.014], [0.026, -0.014], [0.03, 0], [0.03, 0.02]], 16, 0.001));
      });
      saddle(b, y - r, [-0.15, 0.1]);
    }
  },
  // Pylon: fest verschraubter Holm mit zwei Spanten
  'arm-1': { pod: [RACK_AXIS, 0], fixed: (b, _y, ring) => ring(() => foot(b, IRON)), blade: (b) => pylon(b, paint(0x4d5453, 0.6, 0.5)) },
  // Seitentrenner: gleicher Holm mit Warnband und Trennladungen, die Platte am Rumpf bleibt zurück
  'arm-2': {
    pod: [RACK_AXIS, 0],
    fixed: (b, _y, ring) => ring(() => { foot(b, DARK_IRON); for (const z of [-0.13, 0.13]) b.box(0, R + 0.012, z, 0.15, 0.018, 0.035, OCHRE, 0.004); }),
    blade: (b) => {
      pylon(b, paint(0x33383b, 0.55, 0.4));
      b.box(0, R + 0.036, 0, 0.082, 0.024, 0.342, OCHRE, 0.004);
      for (const x of [-0.05, 0.05]) for (const z of [-0.1, 0.1]) b.box(x, R + 0.036, z, 0.034, 0.04, 0.07, IRON, 0.006);
    }
  },
  // für Trägerraketen: gleicher Holm, heller, der Trenner mit rotem Band
  'arm-3': { pod: [RACK_AXIS, 0], fixed: (b, _y, ring) => ring(() => foot(b, IRON)), blade: (b) => pylon(b, paint(0x8d918c, 0.6, 0.35)) },
  'arm-4': {
    pod: [RACK_AXIS, 0],
    fixed: (b, _y, ring) => ring(() => { foot(b, DARK_IRON); for (const z of [-0.13, 0.13]) b.box(0, R + 0.012, z, 0.15, 0.018, 0.035, paint(0x7a2f26, 0.6, 0.2), 0.004); }),
    blade: (b) => {
      pylon(b, paint(0x5b605e, 0.55, 0.4));
      b.box(0, R + 0.036, 0, 0.082, 0.024, 0.342, paint(0x7a2f26, 0.6, 0.2), 0.004);
      for (const x of [-0.05, 0.05]) for (const z of [-0.1, 0.1]) b.box(x, R + 0.036, z, 0.034, 0.04, 0.07, IRON, 0.006);
    }
  },
  'line-1': { fixed: (b, _y, ring) => ring(() => hose(b)) },
  'strut-1': { fixed: (b, _y, ring) => ring(() => brace(b)) },
  // Drallraketen: vier kurze Rohre, schräg auf dem Rumpf
  'spin-1': {
    fixed: (b, _y, ring) => ring(() => {
      const skin = paint(0x7d7a66, 0.55, 0.3);
      b.box(0, R + 0.004, 0, 0.13, 0.016, 0.15, IRON, 0.004);
      for (const x of [-0.05, 0.05]) for (const z of [-0.055, 0.055]) b.bolt(x, R + 0.012, z, 0.0075);
      b.at(new Matrix4().makeRotationY(0.75).setPosition(0, R + 0.046, 0), () => {
        b.turn([skin, [0, -0.112], [0.012, -0.11], [0.026, -0.098], [0.032, -0.08], [0.032, 0.05], IRON, [0.036, 0.05], [0.036, 0.066], DARK_IRON, [0.016, 0.068], ...curve(5, (t) => [0.016 + 0.014 * t, 0.07 + t * 0.03, heat(0.2 + t * 0.7)] as const), SOOT, [0.026, 0.1], VOID, [0.012, 0.072], [0, 0.072]], 28, 0.002);
        for (const z of [-0.05, 0.02]) b.turn([DARK_IRON, [0.03, z - 0.01], [0.037, z - 0.01], [0.037, z + 0.01], [0.03, z + 0.01]], 28, 0.001);
      });
    })
  },
  // Lenkdüsen: vier kleine Blöcke mit je vier Düsen
  'rcs-1': {
    fixed: (b, _y, ring) => ring(() => {
      const skin = paint(0x6a6f6a, 0.5, 0.3);
      b.box(0, R + 0.004, 0, 0.13, 0.016, 0.17, IRON, 0.004);
      b.box(0, R + 0.038, 0, 0.085, 0.07, 0.1, skin, 0.014);
      b.box(0, R + 0.076, 0, 0.05, 0.012, 0.06, OCHRE, 0.004);
      const bell = () => b.turn([IRON, [0.011, 0], ...curve(6, (t) => [0.011 + 0.021 * t ** 0.7, 0.004 + t * 0.045, heat(0.15 + t * 0.8)] as const), SOOT, [0.029, 0.047], [0.012, 0.01], VOID, [0, 0.01]], 24, 0.001);
      const y = R + 0.04;
      for (const s of [-1, 1]) {
        b.at(new Matrix4().makeRotationY((s * Math.PI) / 2).setPosition(s * 0.04, y, 0), bell);
        b.at(new Matrix4().makeRotationY(s > 0 ? 0 : Math.PI).setPosition(0, y, s * 0.048), bell);
        for (const z of [-0.07, 0.07]) b.bolt(s * 0.05, R + 0.012, z, 0.0075);
      }
    })
  },
  'boost-3': { pod: [R + 0.105, 0.27], blade: (b) => strapOn(b, 0.065, 0.54, 0x7a4a1e, 0x8f8b7c) }
};
/** Platte am Rumpf unter einem Seitenträger */
function foot(b: Builder, t: Tone): void {
  b.box(0, R + 0.002, 0, 0.17, 0.016, 0.36, t, 0.005);
  for (const x of [-0.068, 0.068]) for (const z of [-0.155, 0, 0.155]) b.bolt(x, R + 0.008, z, 0.0085);
}
function pylon(b: Builder, skin: Tone): void {
  const top = RACK_AXIS - R;
  b.box(0, (R + top) / 2, 0, 0.072, top - R + 0.03, 0.34, skin, 0.008);
  b.box(0, top + 0.002, 0, 0.17, 0.016, 0.36, IRON, 0.005);
  for (const z of [-0.14, 0.14]) for (const s of [-1, 1]) rod(b, STEEL, [s * 0.15, 0.17, z], [s * 0.15, RACK_AXIS - 0.17, z], 0.026);
}
/** Gekreuzte Stäbe links und rechts, vom Rumpf zum Seitenstapel */
function brace(b: Builder): void {
  for (const s of [-1, 1]) {
    for (const way of [-1, 1]) rod(b, STEEL, [s * (R + 0.016 + (way > 0 ? 0.02 : 0)), 0.02, way * 0.34], [s * (R + 0.016 + (way > 0 ? 0.02 : 0)), RACK_AXIS - 0.02, -way * 0.34], 0.024);
    for (const y of [0.02, RACK_AXIS - 0.02]) for (const z of [-0.34, 0.34]) b.box(s * (R + 0.018), y, z, 0.045, 0.07, 0.07, DARK_IRON, 0.008);
    b.box(s * (R + 0.026), RACK_AXIS / 2, 0, 0.05, 0.05, 0.05, IRON, 0.01);
  }
}
/** Treibstoffleitungen links und rechts vom Träger, im Bogen vom Seitenstapel zum Rumpf */
function hose(b: Builder): void {
  for (const s of [-1, 1]) {
    const at = (t: number): V => [s * (0.198 + 0.115 * Math.sin(t * Math.PI)), RACK_AXIS - 0.1 - t * (RACK_AXIS - 0.2), -0.07 + t * 0.14];
    for (let i = 0; i < 10; i++) rod(b, OCHRE, at(i / 10), at((i + 1.12) / 10), 0.036);
    for (const [y, z] of [[RACK_AXIS - 0.1, -0.07], [0.1, 0.07]] as const) b.box(s * 0.206, y, z, 0.05, 0.085, 0.085, DARK_IRON, 0.008);
  }
}
/** Halter zwischen Rumpf und Zusatz */
function saddle(b: Builder, top: number, at: readonly number[]): void {
  for (const z of at) {
    b.box(0, (R + top) / 2, z, 0.05, top - R + 0.05, 0.1, IRON, 0.008);
    for (const x of [-0.034, 0.034]) b.box(x, R + 0.008, z, 0.03, 0.024, 0.13, DARK_IRON, 0.004);
  }
}
/** Feststoffrakete mit Achse bei +Y: Nase, Mantel mit Spannbändern, Düse */
function strapOn(b: Builder, r: number, long: number, hex: number, tip = 0x86281e): void {
  const y = R + 0.04 + r;
  const z0 = -long / 2;
  const z1 = long / 2;
  const skin = paint(hex, 0.55, 0.8);
  const nose = r * 2.6;
  b.at(new Matrix4().makeTranslation(0, y, 0), () => {
    b.turn([IRON, [0, z0], ...curve(3, (t) => [r * 0.12 * Math.sin(t * 1.4), z0 + t * 0.012] as const), paint(tip, 0.55), ...curve(12, (t) => [r * (0.12 + 0.88 * Math.sin((t * Math.PI) / 2) ** 0.82), z0 + 0.014 + t * nose] as const),
      IRON, [r + 0.005, z0 + nose + 0.016], [r + 0.005, z0 + nose + 0.036], skin, [r, z0 + nose + 0.036], [r, z1 - 0.2],
      IRON, [r + 0.005, z1 - 0.2], [r + 0.005, z1 - 0.17], DARK_IRON, [r - 0.004, z1 - 0.17], [r * 0.62, z1 - 0.115], [r * 0.4, z1 - 0.105],
      ...curve(8, (t) => [r * (0.4 + 0.42 * t ** 0.7), z1 - 0.1 + t * 0.1, heat(0.1 + t * 0.85)] as const), IRON, [r * 0.76, z1], SOOT, [r * 0.4, z1 - 0.09], VOID, [0, z1 - 0.09]], 48, 0.002);
    const rings = Math.round(long / 0.34);
    for (let i = 1; i < rings; i++) hoop(b, skin, r, z0 + nose + 0.03 + ((long - nose - 0.23) * i) / rings, 0.022, 0.005, 48);
    b.around(10, 0, () => b.bolt(0, r + 0.004, z1 - 0.185, 0.0065));
    // Kabelkanal aussen
    b.box(0, r + 0.004, 0.02, 0.028, 0.02, long - nose - 0.28, paint(0x33383b), 0.004);
  });
  saddle(b, y - r, [z0 + nose + 0.1, z1 - 0.3]);
}

/** Anlassfarben von Stahl: vom heissen Hals (Stroh, Purpur, Blau) zum kühlen Rand */
const HEAT = [
  tone(0x7d766c, 1, 0.38), tone(0x94805e, 1, 0.35), tone(0x776068, 1, 0.34),
  tone(0x56617a, 1, 0.34), tone(0x65707a, 1, 0.37), tone(0x74777a, 1, 0.38)
] as const;
function heat(t: number): Tone {
  const x = Math.max(0, Math.min(0.9999, t)) * (HEAT.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  const a = HEAT[i]!;
  const b = HEAT[i + 1]!;
  const mix = (p: number, q: number) => p + (q - p) * f;
  return { c: [mix(a.c[0], b.c[0]), mix(a.c[1], b.c[1]), mix(a.c[2], b.c[2])], m: 1, r: mix(a.r, b.r), w: 0, h: 0 };
}

/** Stab in der Ebene y/z von Punkt zu Punkt */
function strut(b: Builder, y0: number, z0: number, y1: number, z1: number, size: number, t: Tone): void {
  const m = new Matrix4().makeRotationX(-Math.atan2(y1 - y0, z1 - z0)).setPosition(0, (y0 + y1) / 2, (z0 + z1) / 2);
  b.at(m, () => b.box(0, 0, 0, size, size, Math.hypot(y1 - y0, z1 - z0), t, size * 0.28));
}

const ENGINE: Record<string, (b: Builder) => void> = {
  // kleiner Feststoffmotor: genieteter Blechkegel, geschweisster Flansch, kurze Düse aus Stahlguss
  'engine-1': (b) => {
    const L = lengthOf('engine-1');
    const end = 0.33;
    const cone = (t: number): readonly [number, number] => [R - 0.085 * t ** 1.5, 0.06 + t * (end - 0.06)];
    b.turn([
      LAP, ...JOINT_IN, [R + 0.003, 0.004], [R + 0.003, 0.055], OLIVE, ...curve(9, cone),
      IRON, [0.182, end], [0.186, end + 0.004], [0.186, end + 0.03], [0.176, end + 0.034], DARK_IRON, [0.112, end + 0.036], [0.1, end + 0.044],
      ...curve(6, (t) => [0.1 + 0.03 * t, end + 0.046 + t * (L - end - 0.06), heat(0.15 + t * 0.5)] as const),
      IRON, [0.142, L - 0.014], [0.142, L], [0.122, L], SOOT, ...curve(4, (t) => [0.12 - 0.07 * t, L - t * 0.16] as const), VOID, [0, L - 0.16]
    ], 64, 0.003);
    b.around(24, 0, () => b.bolt(0, R + 0.0025, 0.03, 0.0055));
    b.around(8, Math.PI / 8, () => b.bolt(0, 0.186, end + 0.017, 0.0085));
    b.around(8, 0, () => { for (const t of [0.2, 0.42, 0.64, 0.86]) { const [r, z] = cone(t); b.bolt(0, r - 0.0005, z, 0.0045); } });
    // Zündkabel von aussen in die Düse
    b.around(1, 0.7, () => { b.box(0, 0.145, end + 0.07, 0.012, 0.09, 0.012, tone(0x7e6549, 1, 0.38), 0.004); b.box(0, 0.187, end - 0.01, 0.026, 0.02, 0.05, IRON, 0.005); });
  },
  'engine-2': (b) => {
    const L = lengthOf('engine-2');
    const skin = paint(0x41474c, 0.5, 0.3);
    const bell = (t: number): number => 0.082 + 0.176 * Math.pow(t, 0.62);
    const z0 = 0.31;
    b.turn([
      skin, ...JOINT_IN, [R, 0.13], IRON, [R + 0.012, 0.13], [R + 0.012, 0.175], DARK_IRON, [0.205, 0.175],
      ...curve(8, (t) => [0.205 - 0.11 * (1 - Math.cos((t * Math.PI) / 2)) - 0.014 * t, 0.18 + 0.1 * Math.sin((t * Math.PI) / 2)] as const), [0.082, 0.3],
      ...curve(20, (t) => [bell(t), z0 + t * (L - z0), heat(0.05 + t * 0.95)] as const),
      STEEL, [bell(1) + 0.008, L - 0.012], [bell(1) + 0.008, L], [bell(1) - 0.012, L],
      tone(0x4a4440, 0.9, 0.55, 0, -0.45), ...curve(8, (t) => [bell(1 - t) - 0.012, L - t * (L - z0) + 0.001] as const), VOID, [0, z0 + 0.04]
    ], 72, 0.004);
    // Verteilerring, Reifen, Streben und Leitungen
    hoop(b, STEEL, 0.13, 0.36, 0.04, 0.03);
    for (const t of [0.36, 0.56, 0.78]) hoop(b, IRON, bell(t), z0 + t * (L - z0), 0.014, 0.009);
    b.around(12, 0.13, () => b.bolt(0, R + 0.012, 0.152, 0.0095));
    b.around(4, 0, () => {
      strut(b, 0.196, 0.18, 0.152, 0.37, 0.024, STEEL);
      b.box(0, 0.196, 0.185, 0.045, 0.03, 0.03, IRON, 0.006);
    });
    b.around(4, Math.PI / 4, () => {
      strut(b, 0.172, 0.2, 0.148, 0.35, 0.036, tone(0x7e6549, 1, 0.38));
    });
  },
  'engine-3': (b) => {
    const L = lengthOf('engine-3');
    const skin = paint(0x3a4045, 0.44, 0.4);
    const dark = paint(0x2b3033, 0.5);
    b.turn([
      skin, ...JOINT_IN, [R, 0.06], ...curve(8, (t) => [R + 0.045 * (0.5 - 0.5 * Math.cos(t * Math.PI)), 0.07 + t * 0.12] as const),
      [0.27, 0.55], IRON, [0.284, 0.55], [0.284, 0.6], DARK_IRON, [0.255, 0.6], [0.255, 0.62],
      ...curve(10, (t) => [0.262 - 0.055 * t * t, 0.62 + t * (L - 0.62), heat(0.95 - t * 0.75)] as const),
      IRON, [0.194, L], tone(0x3a3230, 0.9, 0.5, 0, -0.55), ...curve(5, (t) => [0.194 + 0.012 * t, L - t * 0.16] as const),
      SOOT, [0.2, 0.7], VOID, [0.2, 0.62], [0, 0.62]
    ], 72, 0.004);
    // Lamellen der Schubdüse
    const lobes = 18;
    b.around(lobes, 0, () => {
      b.at(new Matrix4().makeRotationX(0.19).setPosition(0, 0.243, 0.755), () => b.box(0, 0, 0, 0.05, 0.012, 0.265, heat(0.42), 0.004));
    });
    // innen: Ringe und Kegel
    for (const r of [0.07, 0.125]) {
      b.turn([tone(0x5a4a40, 1, 0.45, 0, -0.35), [r, 0.76], [r + 0.012, 0.75], [r + 0.012, 0.79], [r, 0.79], [r, 0.76]], 40, 0.002);
    }
    b.turn([tone(0x3d3430, 1, 0.5, 0, -0.3), [0.05, 0.66], ...curve(6, (t) => [0.05 * (1 - t), 0.7 + t * 0.12] as const)], 32, 0);
    b.around(6, 0, () => b.box(0, 0.1, 0.77, 0.014, 0.19, 0.02, tone(0x4a3d36, 1, 0.5, 0, -0.35), 0.002));
    // vier Lufteinläufe zwischen den Rudern
    b.around(4, 0, () => intake(b, skin, dark));
    b.around(16, Math.PI / 16, () => b.bolt(0, 0.284, 0.575, 0.009));
  }
};

Object.assign(ENGINE, {
  // Feststoffdose: Mantel mit Spannbändern, kurze Düse
  'engine-10': (b: Builder) => {
    const L = lengthOf('engine-10');
    const skin = paint(0x7d7a66, 0.55, 0.9);
    const end = L - 0.34;
    b.turn([IRON, ...JOINT_IN, [R + 0.005, 0.006], [R + 0.005, 0.05], skin, [R, 0.052], [R, end - 0.03], IRON, [R + 0.007, end - 0.028], [R + 0.007, end + 0.012], DARK_IRON, ...curve(7, (t) => [R - 0.006 - 0.115 * Math.sin((t * Math.PI) / 2), end + 0.014 + 0.1 * (1 - Math.cos((t * Math.PI) / 2))] as const),
      [0.09, end + 0.13], ...curve(10, (t) => [0.09 + 0.075 * t ** 0.75, end + 0.135 + t * 0.2, heat(0.1 + t * 0.88)] as const), IRON, [0.171, L - 0.004], [0.168, L], [0.152, L], SOOT, ...curve(5, (t) => [0.15 - 0.075 * t, L - t * 0.19] as const), VOID, [0, L - 0.19]], 64, 0.003);
    for (const z of [0.3, 0.58]) { hoop(b, IRON, R, z, 0.03, 0.007); b.around(2, 0, () => b.box(0, R + 0.012, z, 0.05, 0.02, 0.05, DARK_IRON, 0.004)); }
    b.box(R + 0.006, 0, end / 2, 0.022, 0.036, end - 0.12, paint(0x33383b), 0.004);
    studs(b, 0.028, 16, 0.007); studs(b, end - 0.008, 16, 0.0075);
    b.decal('warn', 0.95, 0.44, 0.09, skin); b.decal('warn', 0.95 + Math.PI, 0.44, 0.09, skin);
  },
  // Staurohr: Stachel, offener Ringspalt, dahinter ein langes leeres Rohr
  'engine-11': (b: Builder) => {
    const L = lengthOf('engine-11');
    const skin = paint(0x5a615f, 0.5, 0.6);
    const pipe = (t: number): number => 0.212 + 0.014 * Math.sin(t * Math.PI) - 0.016 * t;
    b.turn([skin, ...JOINT_IN, [R, 0.05], IRON, [R + 0.005, 0.05], [R + 0.005, 0.08], DARK_IRON, ...curve(9, (t) => [0.2 - 0.135 * t ** 0.8, 0.085 + t * 0.2] as const), VOID, [0.05, 0.3], [0, 0.3]], 64, 0.003);
    b.turn([VOID, [0.17, 0.3], SOOT, [0.196, 0.24], STEEL, [0.203, 0.205], [0.212, 0.198], [0.22, 0.21], skin, ...curve(12, (t) => [pipe(t) + 0.006, 0.23 + t * (L - 0.5)] as const),
      ...curve(9, (t) => [pipe(1) + 0.006 + 0.012 * t * t, L - 0.27 + t * 0.255, heat(0.12 + t * 0.8)] as const), IRON, [0.222, L - 0.008], [0.22, L], [0.206, L], SOOT, ...curve(5, (t) => [0.204 - 0.014 * t, L - 0.01 - t * 0.3] as const), VOID, [0.19, L - 0.36], [0, L - 0.36]], 72, 0.003);
    // Flammenhalter: zwei Ringe an einem Kreuz, tief im Rohr
    for (const r of [0.075, 0.14]) b.turn([tone(0x5a4a40, 1, 0.45, 0, -0.35), [r, L - 0.3], [r + 0.014, L - 0.31], [r + 0.014, L - 0.27], [r, L - 0.27], [r, L - 0.3]], 40, 0.002);
    b.around(4, 0, () => b.box(0, 0.1, L - 0.285, 0.014, 0.18, 0.022, tone(0x4a3d36, 1, 0.5, 0, -0.35), 0.002));
    b.around(4, Math.PI / 4, () => { strut(b, 0.17, 0.09, 0.212, 0.3, 0.03, IRON); b.box(0, 0.226, 0.36, 0.06, 0.018, 0.16, DARK_IRON, 0.006); });
    for (const z of [0.52, 0.86]) { hoop(b, IRON, 0.226, z, 0.026, 0.006); b.around(12, 0.1, () => b.bolt(0, 0.23, z, 0.006)); }
    b.decal('warn', 0.95, 0.66, 0.1, skin, 0.231); b.decal('warn', 0.95 + Math.PI, 0.66, 0.1, skin, 0.231);
  },
  // Turbine: offener Ringspalt mit Schaufeln, dahinter eine dicke Gondel
  'engine-4': (b: Builder) => {
    const L = lengthOf('engine-4');
    const skin = paint(0x596166, 0.46, 0.4);
    const blade = tone(0x8b9196, 1, 0.3);
    b.turn([
      skin, ...JOINT_IN, [R, 0.07], IRON, [R, 0.07], [R + 0.004, 0.1], DARK_IRON, [0.15, 0.13], SOOT, [0.145, 0.33], VOID, [0.02, 0.34]
    ], 64, 0.004);
    // Gondel: Lippe, Mantel, Schubdüse
    b.turn([
      VOID, [0.15, 0.36], SOOT, [0.262, 0.35], STEEL, [0.27, 0.245], [0.285, 0.222], [0.3, 0.235], skin, [0.306, 0.262], ...curve(8, (t) => [0.306 - 0.07 * t * t, 0.27 + t * 0.4] as const),
      IRON, [0.242, 0.67], [0.242, 0.71], DARK_IRON, [0.212, 0.71], ...curve(5, (t) => [0.21 - 0.045 * t, 0.715 + t * (L - 0.735), heat(0.85 - t * 0.35)] as const),
      IRON, [0.158, L - 0.012], SOOT, [0.154, L - 0.01], [0.168, L - 0.12], VOID, [0.168, L - 0.17], [0.03, L - 0.17]
    ], 72, 0.004);
    b.turn([tone(0x4a403a, 1, 0.45, 0, -0.3), [0.085, L - 0.18], ...curve(6, (t) => [0.085 * (1 - t) ** 0.8, L - 0.17 + t * 0.155] as const)], 40, 0);
    // Schaufeln im Spalt, leicht verdreht
    b.around(26, 0, () => b.at(new Matrix4().makeRotationY(0.55).setPosition(0, 0.208, 0.27), () => b.box(0, 0, 0, 0.005, 0.122, 0.07, blade, 0.001)));
    b.around(4, 0, () => {
      b.fin([[0.14, 0.12, 0.34, 0.03], [0.292, 0.14, 0.34, 0.026]], IRON, 0.04, 0.01);
      b.box(0, 0.302, 0.42, 0.075, 0.02, 0.16, DARK_IRON, 0.006);
      for (let i = 0; i < 4; i++) b.box(0, 0.313, 0.37 + i * 0.033, 0.055, 0.008, 0.012, STEEL, 0.001);
    });
    b.around(16, Math.PI / 16, () => b.bolt(0, 0.242, 0.69, 0.0085));
    b.around(10, 0, () => b.box(0, 0.05, L - 0.13, 0.01, 0.23, 0.02, tone(0x4a3d36, 1, 0.5, 0, -0.35), 0.002));
  },
  // Schwenkdüse, fester Teil: Schürze und Stellmotoren
  'engine-5': (b: Builder) => {
    const skin = paint(0x43494d, 0.48, 0.3);
    b.turn([
      skin, ...JOINT_IN, [R, 0.12], IRON, [R + 0.013, 0.12], [R + 0.013, 0.17], DARK_IRON, [0.21, 0.17], [0.205, 0.3], IRON, [0.214, 0.3], [0.214, 0.33], DARK_IRON, [0.185, 0.33],
      RUBBER, ...curve(6, (t) => [0.185 - 0.06 * t + 0.008 * Math.sin(t * Math.PI * 3), 0.33 + 0.035 * Math.sin(t * Math.PI)] as const), VOID, [0.02, 0.33]
    ], 64, 0.004);
    b.around(12, 0.13, () => b.bolt(0, R + 0.013, 0.145, 0.0105));
    // vier Stellmotoren aussen
    b.around(4, 0, () => {
      b.box(0, 0.222, 0.235, 0.075, 0.05, 0.11, IRON, 0.01);
      b.box(0, 0.236, 0.35, 0.034, 0.034, 0.14, DARK_IRON, 0.01);
      b.box(0, 0.238, 0.42, 0.05, 0.05, 0.03, STEEL, 0.008);
      for (const x of [-0.026, 0.026]) b.bolt(x, 0.247, 0.205, 0.007);
    });
    b.around(4, Math.PI / 4, () => strut(b, 0.206, 0.18, 0.2, 0.31, 0.03, tone(0x7e6549, 1, 0.38)));
  }
});
Object.assign(ENGINE, {
  // Pulsrohr: Klappengitter hinter dem Rumpf, dann ein langes, verfärbtes Rohr
  'engine-6': (b: Builder) => {
    const L = lengthOf('engine-6');
    const skin = paint(0x545a4c, 0.55, 0.4);
    b.turn([skin, ...JOINT_IN, [R, 0.06], ...curve(6, (t) => [R - 0.075 * t * t, 0.07 + t * 0.12] as const), DARK_IRON, [0.14, 0.2], VOID, [0.06, 0.23], [0.06, 0.3]], 64, 0.004);
    // Brennkammer: weite Lippe, dann das Rohr
    b.turn([
      VOID, [0.17, 0.32], SOOT, [0.2, 0.27], STEEL, [0.206, 0.235], [0.218, 0.225], [0.226, 0.24], skin, [0.228, 0.26], ...curve(6, (t) => [0.228 - 0.012 * t, 0.27 + t * 0.2] as const),
      ...curve(10, (t) => [0.216 - 0.088 * (0.5 - 0.5 * Math.cos(t * Math.PI)), 0.48 + t * 0.2, heat(0.95 - t * 0.35)] as const),
      ...curve(8, (t) => [0.128, 0.69 + t * (L - 0.71), heat(0.6 - t * 0.55)] as const), IRON, [0.136, L - 0.014], [0.136, L], [0.118, L], SOOT, [0.114, L - 0.02], [0.114, L - 0.3], VOID, [0, L - 0.3]
    ], 64, 0.003);
    // Lamellen der Klappen
    b.around(20, 0, () => b.box(0, 0.165, 0.245, 0.006, 0.07, 0.05, tone(0x8b9196, 1, 0.32), 0.001));
    b.around(4, Math.PI / 4, () => { strut(b, 0.19, 0.1, 0.222, 0.3, 0.026, IRON); b.box(0, 0.226, 0.36, 0.05, 0.02, 0.13, DARK_IRON, 0.006); });
    for (const z of [0.62, 0.78, 0.94]) hoop(b, IRON, z < 0.7 ? 0.14 : 0.128, z, 0.022, 0.007);
    b.around(14, 0.1, () => b.bolt(0, 0.227, 0.43, 0.007));
  },
  // Zweipuls: glatter Mantel, kurze dunkle Glocke mit Graphitkehle
  'engine-7': (b: Builder) => {
    const L = lengthOf('engine-7');
    const skin = paint(0x3c4246, 0.44, 0.2);
    const pale = paint(0x757b7a, 0.46);
    const bell = (t: number): number => 0.095 + 0.15 * Math.pow(t, 0.58);
    const graphite = tone(0x2c2d2f, 0.4, 0.55);
    b.turn([
      skin, ...JOINT_IN, [R, 0.05], pale, [R, 0.05], [R, 0.075], skin, [R, 0.075], [R, 0.11], pale, [R, 0.11], [R, 0.135], skin, [R, 0.135], [R, 0.2], IRON, [R + 0.007, 0.2], [R + 0.007, 0.235], DARK_IRON, [0.2, 0.236], ...curve(5, (t) => [0.2 - 0.1 * Math.sin((t * Math.PI) / 2), 0.24 + 0.045 * t] as const),
      graphite, ...curve(16, (t) => [bell(t), 0.29 + t * (L - 0.3)] as const), IRON, [bell(1) + 0.006, L - 0.008], [bell(1) + 0.006, L], [bell(1) - 0.014, L],
      tone(0x3a3633, 0.6, 0.6, 0, -0.45), ...curve(8, (t) => [bell(1 - t) - 0.014, L - t * (L - 0.29) + 0.001] as const), VOID, [0, 0.33]
    ], 72, 0.003);
    b.around(18, 0, () => b.bolt(0, R + 0.007, 0.218, 0.007));
    b.around(4, Math.PI / 4, () => { b.box(0, 0.185, 0.27, 0.05, 0.06, 0.07, IRON, 0.008); strut(b, 0.19, 0.3, bell(0.55) + 0.01, 0.52, 0.018, STEEL); });
    for (const t of [0.5, 0.8]) hoop(b, DARK_IRON, bell(t), 0.29 + t * (L - 0.3), 0.02, 0.006);
  },
  // Überschallbrenner: vier flache Rampen führen Luft ein, hinten ein achteckiger Schacht
  'engine-8': (b: Builder) => {
    const L = lengthOf('engine-8');
    const skin = paint(0x34393c, 0.46, 0.2);
    const dark = paint(0x24282a, 0.5);
    b.turn([skin, ...JOINT_IN, [R, 0.12], ...curve(8, (t) => [R - 0.03 * t, 0.13 + t * 0.5] as const), DARK_IRON, [0.195, 0.66], VOID, [0.1, 0.67]], 64, 0.003);
    b.around(4, 0, () => {
      // Rampe, Lippe und Schacht einer Seite
      b.fin([[R - 0.03, 0.1, 0.8, 0.2], [R + 0.004, 0.16, 0.8, 0.2]], dark, 0.01, 0.01);
      for (const x of [-0.108, 0.108]) b.at(new Matrix4().makeTranslation(x, 0, 0), () => b.fin([[R - 0.06, 0.12, 0.86, 0.014], [R + 0.075, 0.27, 0.86, 0.012]], skin, 0.05, 0.02));
      b.box(0, R + 0.073, 0.58, 0.222, 0.018, 0.56, skin, 0.005);
      b.box(0, R + 0.07, 0.297, 0.216, 0.012, 0.03, STEEL, 0.004);
      b.box(0, R + 0.034, 0.46, 0.2, 0.058, 0.02, VOID, 0.001);
      for (const z of [0.42, 0.58, 0.74]) b.box(0, R + 0.083, z, 0.15, 0.01, 0.045, DARK_IRON, 0.003);
      for (const x of [-0.09, 0.09]) for (const z of [0.36, 0.5, 0.66, 0.8]) b.bolt(x, R + 0.082, z, 0.0062);
    });
    // Schubschacht aus acht Platten, aussen verfärbt
    const sides = 8;
    const c = (r: number, z: number, i: number): V => { const a = ((i + 0.5) / sides) * 2 * Math.PI; return [r * Math.cos(a), r * Math.sin(a), z]; };
    const out = [[0.262, 0.72], [0.27, 0.86], [0.236, 1.04], [0.262, L]] as const;
    for (let i = 0; i < sides; i++) {
      const a = ((i + 1) / sides) * 2 * Math.PI;
      for (let k = 0; k < 3; k++) {
        const [r0, z0] = out[k]!;
        const [r1, z1] = out[k + 1]!;
        const slope = (r1 - r0) / (z1 - z0);
        const long = Math.hypot(1, slope);
        const n: V = [Math.cos(a) / long, Math.sin(a) / long, -slope / long];
        b.poly([c(r0, z0, i), c(r0, z0, i + 1), c(r1, z1, i + 1), c(r1, z1, i)], n, k ? heat(k === 1 ? 0.75 : 0.35) : skin, 0.3);
        if (k) b.poly([c(r0 - 0.016, z0, i), c(r0 - 0.016, z0, i + 1), c(r1 - 0.016, z1, i + 1), c(r1 - 0.016, z1, i)], [-n[0], -n[1], -n[2]], tone(0x3a3230, 0.9, 0.5, 0, -0.5));
      }
      b.poly([c(0.262, L, i), c(0.262, L, i + 1), c(0.246, L, i + 1), c(0.246, L, i)], [0, 0, 1], IRON);
    }
    b.turn([DARK_IRON, [0.2, 0.7], [0.262, 0.7], [0.262, 0.73]], 48, 0.002);
    b.turn([VOID, [0.25, 0.88], [0, 0.88]], 32, 0);
    // Mittelkeil
    b.turn([tone(0x4a403a, 1, 0.45, 0, -0.3), [0.09, 0.885], ...curve(6, (t) => [0.09 * (1 - t), 0.89 + t * 0.22] as const)], 8, 0);
  }
});
/** Beweglicher Teil der Schwenkdüse, Drehpunkt im Ursprung */
const PIVOT = 0.36;
const SWIVEL = (b: Builder): void => {
  const L = lengthOf('engine-5') - PIVOT;
  const bell = (t: number): number => 0.088 + 0.152 * Math.pow(t, 0.6);
  b.turn([
    IRON, [0.05, -0.07], [0.15, -0.05], [0.158, -0.02], [0.158, 0.012], DARK_IRON, [0.12, 0.035], [0.09, 0.055],
    ...curve(18, (t) => [bell(t), 0.065 + t * (L - 0.065), heat(0.08 + t * 0.9)] as const),
    STEEL, [bell(1) + 0.008, L - 0.012], [bell(1) + 0.008, L], [bell(1) - 0.012, L],
    tone(0x4a4440, 0.9, 0.55, 0, -0.45), ...curve(8, (t) => [bell(1 - t) - 0.012, L - t * (L - 0.065) + 0.001] as const), VOID, [0, 0.1]
  ], 72, 0.004);
  for (const t of [0.3, 0.52, 0.76]) hoop(b, IRON, bell(t), 0.065 + t * (L - 0.065), 0.016, 0.01);
  // Schubstangen zu den Stellmotoren
  b.around(4, 0, () => {
    strut(b, 0.232, 0.07, 0.17, 0.2, 0.018, STEEL);
    b.box(0, 0.168, 0.205, 0.036, 0.03, 0.036, IRON, 0.006);
  });
};

/** Einlauf nach +Y: schräger Mund vorn, dunkles Inneres, läuft hinten in die Verkleidung */
function intake(b: Builder, skin: Tone, dark: Tone): void {
  const w = 0.085;
  const y0 = 0.2;
  const top = 0.4;
  const lip = 0.014;
  const mouth = (y: number) => 0.05 + (y - 0.236) * 0.55;
  const tail = 0.58;
  // Seiten und Decke mit schräger Vorderkante
  for (const s of [-1, 1]) {
    b.poly([[s * w, y0, mouth(y0)], [s * w, top - 0.02, mouth(top)], [s * w, top - 0.02, 0.4], [s * w, 0.27, tail], [s * w, y0, tail]], [s, 0, 0], skin);
    b.poly([[s * (w - lip), y0, mouth(y0) + 0.004], [s * (w - lip), top - 0.02 - lip, mouth(top) + 0.004], [s * (w - lip), top - 0.02 - lip, 0.36], [s * (w - lip), y0, 0.36]], [-s, 0, 0], VOID);
    b.poly([[s * w, y0, mouth(y0)], [s * w, top - 0.02, mouth(top)], [s * (w - lip), top - 0.02 - lip, mouth(top) + 0.004], [s * (w - lip), y0, mouth(y0) + 0.004]], [0, 0.4, -0.9], IRON);
    b.poly([[s * w, top - 0.02, mouth(top)], [s * (w - 0.02), top, mouth(top)], [s * (w - 0.02), top, 0.4], [s * w, top - 0.02, 0.4]], [[s, 0, 0], [0, 1, 0], [0, 1, 0], [s, 0, 0]], skin, 1);
    b.poly([[s * w, top - 0.02, 0.4], [s * (w - 0.02), top, 0.4], [s * (w - 0.02), 0.285, tail], [s * w, 0.27, tail]], [[s, 0, 0], [0, 0.85, 0.5], [0, 0.85, 0.5], [s, 0, 0]], skin, 0.7);
  }
  const x = w - 0.02;
  b.poly([[-x, top, mouth(top)], [x, top, mouth(top)], [x, top, 0.4], [-x, top, 0.4]], [0, 1, 0], skin);
  b.poly([[-x, top, 0.4], [x, top, 0.4], [x, 0.285, tail], [-x, 0.285, tail]], [0, 0.85, 0.5], dark);
  b.poly([[-x, top, mouth(top)], [x, top, mouth(top)], [w - lip, top - 0.02 - lip, mouth(top) + 0.004], [lip - w, top - 0.02 - lip, mouth(top) + 0.004]], [0, 0.4, -0.9], IRON);
  b.poly([[lip - w, top - 0.02 - lip, mouth(top)], [w - lip, top - 0.02 - lip, mouth(top)], [w - lip, top - 0.02 - lip, 0.36], [lip - w, top - 0.02 - lip, 0.36]], [0, -1, 0], VOID);
  b.poly([[lip - w, y0, 0.3], [w - lip, y0, 0.3], [w - lip, top, 0.3], [lip - w, top, 0.3]], [0, 0, -1], VOID);
  // Rampe
  b.fin([[0.2, 0.0, 0.3, 0.05], [0.285, 0.13, 0.3, 0.05]], DARK_IRON, 0.05, 0.01);
  for (const z of [0.2, 0.34]) b.box(0, top + 0.002, z, 0.1, 0.008, 0.022, dark, 0.003);
}

// Trägerraketen
const TOOLS = { R, paint, tone, curve, hoop, studs, strut, rod, heat, strapOn, lattice, JOINT_IN, jointOut, STEEL, IRON, DARK_IRON, VOID, SOOT, GLASS };
export type Tools = typeof TOOLS;
const SPACE = rocketShapes(TOOLS);
Object.assign(NOSE, SPACE.nose);
Object.assign(BODY, SPACE.body);
Object.assign(ENGINE, SPACE.engine);
// eigener Satellit
const CARGO = cargoShapes(TOOLS);
Object.assign(NOSE, CARGO.nose);
Object.assign(BODY, CARGO.body);
// Beute
const SPOILS = spoilShapes(TOOLS, lengthOf);
Object.assign(NOSE, SPOILS.nose);
Object.assign(BODY, SPOILS.body);
Object.assign(ENGINE, SPOILS.engine);
const RINGS_OF: Record<FinId, FinPlan> = { ...FINS, ...SPACE.fins, ...SPOILS.fins, ...CARGO.fins };

// ───────────────────────────── Flamme ─────────────────────────────

interface FlameLook {
  length: number;
  radius: number;
  diamonds: number;
  /** Farben: Hülle, Mitte, Kern */
  outer: readonly [number, number, number];
  inner: readonly [number, number, number];
  core: readonly [number, number, number];
}
const FLAMES: Record<string, FlameLook> = {
  'engine-11': { length: 3.2, radius: 0.17, diamonds: 3, outer: [0.85, 0.27, 0.11], inner: [0.8, 0.55, 0.42], core: [0.8, 0.86, 0.95] },
  'engine-10': { length: 2.6, radius: 0.15, diamonds: 2, outer: [1.0, 0.3, 0.05], inner: [1.0, 0.62, 0.22], core: [1.0, 0.86, 0.6] },
  'boost-3': { length: 1.3, radius: 0.06, diamonds: 1, outer: [1.0, 0.3, 0.05], inner: [1.0, 0.62, 0.22], core: [1.0, 0.86, 0.6] },
  'engine-1': { length: 1.7, radius: 0.12, diamonds: 0, outer: [1.0, 0.25, 0.035], inner: [1.0, 0.5, 0.11], core: [1.0, 0.8, 0.45] },
  'engine-2': { length: 3.1, radius: 0.21, diamonds: 4, outer: [1.0, 0.24, 0.035], inner: [1.0, 0.52, 0.13], core: [1.0, 0.86, 0.56] },
  'engine-3': { length: 4.1, radius: 0.2, diamonds: 6, outer: [0.85, 0.27, 0.11], inner: [0.72, 0.58, 0.55], core: [0.7, 0.88, 1.0] },
  'engine-4': { length: 1.25, radius: 0.12, diamonds: 0, outer: [0.5, 0.2, 0.09], inner: [0.42, 0.34, 0.36], core: [0.5, 0.6, 0.85] },
  'boost-1': { length: 1.9, radius: 0.1, diamonds: 2, outer: [1.0, 0.3, 0.05], inner: [1.0, 0.62, 0.22], core: [1.0, 0.86, 0.6] },
  'boost-2': { length: 2.7, radius: 0.14, diamonds: 3, outer: [1.0, 0.3, 0.05], inner: [1.0, 0.62, 0.22], core: [1.0, 0.86, 0.6] },
  'engine-5': { length: 3.6, radius: 0.2, diamonds: 5, outer: [1.0, 0.27, 0.05], inner: [1.0, 0.6, 0.24], core: [0.95, 0.92, 0.8] },
  'engine-6': { length: 1.1, radius: 0.1, diamonds: 0, outer: [1.0, 0.3, 0.04], inner: [1.0, 0.55, 0.16], core: [1.0, 0.78, 0.42] },
  'engine-7': { length: 3.4, radius: 0.19, diamonds: 5, outer: [1.0, 0.34, 0.08], inner: [1.0, 0.7, 0.36], core: [1.0, 0.94, 0.8] },
  'bell-1': { length: 4.4, radius: 0.17, diamonds: 3, outer: [1.0, 0.3, 0.05], inner: [1.0, 0.6, 0.2], core: [1.0, 0.9, 0.66] },
  'bell-2': { length: 5.4, radius: 0.27, diamonds: 3, outer: [1.0, 0.3, 0.05], inner: [1.0, 0.6, 0.2], core: [1.0, 0.9, 0.66] },
  'bell-3': { length: 5.8, radius: 0.26, diamonds: 4, outer: [1.0, 0.33, 0.08], inner: [1.0, 0.66, 0.3], core: [1.0, 0.92, 0.74] },
  'bell-4': { length: 2.6, radius: 0.19, diamonds: 0, outer: [0.42, 0.24, 0.16], inner: [0.6, 0.46, 0.36], core: [0.9, 0.8, 0.66] },
  'bell-5': { length: 2.8, radius: 0.2, diamonds: 2, outer: [0.16, 0.2, 0.34], inner: [0.3, 0.4, 0.62], core: [0.62, 0.76, 1.0] },
  'bell-6': { length: 5.0, radius: 0.22, diamonds: 3, outer: [1.0, 0.3, 0.05], inner: [1.0, 0.6, 0.2], core: [1.0, 0.9, 0.66] },
  'bell-7': { length: 1.4, radius: 0.1, diamonds: 0, outer: [0.42, 0.24, 0.16], inner: [0.6, 0.46, 0.36], core: [0.9, 0.8, 0.66] },
  'can-1': { length: 5.4, radius: 0.2, diamonds: 1, outer: [1.0, 0.36, 0.08], inner: [1.0, 0.74, 0.36], core: [1.0, 0.96, 0.8] },
  'can-2': { length: 2.8, radius: 0.17, diamonds: 0, outer: [0.7, 0.36, 0.14], inner: [0.9, 0.66, 0.36], core: [1.0, 0.92, 0.74] },
  'strap-3': { length: 2.0, radius: 0.07, diamonds: 1, outer: [1.0, 0.34, 0.06], inner: [1.0, 0.7, 0.3], core: [1.0, 0.94, 0.74] },
  'strap-1': { length: 3.0, radius: 0.1, diamonds: 1, outer: [1.0, 0.34, 0.06], inner: [1.0, 0.7, 0.3], core: [1.0, 0.94, 0.74] },
  'strap-2': { length: 4.6, radius: 0.16, diamonds: 1, outer: [1.0, 0.34, 0.06], inner: [1.0, 0.7, 0.3], core: [1.0, 0.94, 0.74] },
  'engine-9': { length: 3.9, radius: 0.21, diamonds: 6, outer: [1.0, 0.36, 0.1], inner: [1.0, 0.76, 0.46], core: [1.0, 0.97, 0.88] },
  'engine-8': { length: 4.6, radius: 0.22, diamonds: 7, outer: [0.5, 0.3, 0.3], inner: [0.45, 0.55, 0.75], core: [0.65, 0.85, 1.0] }
};

/**
 * Flamme aus weichen Leuchtkörpern (Gauss-Ellipsoide). Jeder wird zur Kamera gedreht und passend
 * verkürzt: Von der Seite entsteht ein Strahl, von hinten ein heller Kern.
 */
function flameGeometry(id: string): InstancedBufferGeometry {
  const f = FLAMES[id]!;
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const shape: number[] = [];
  const tint: number[] = [];
  const add = (z: number, sr: number, sz: number, c: readonly number[], power: number, seed: number) => {
    shape.push(z, sr, sz, seed);
    tint.push(c[0]! * power, c[1]! * power, c[2]! * power, 0);
  };
  const { length: L, radius: r } = f;
  // Schein um die Düse, Hülle, Strahl, Kern; Leuchtwerte klein, weil sich viele überlagern
  add(0.05, r * 3.2, r * 3.2, f.outer, 0.022, 0.5);
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const wide = 0.6 + 0.62 * Math.sin(Math.min(1, t * 1.7) * Math.PI * 0.5) - 0.35 * t * t;
    add(t * L * 0.9, r * wide * 0.66, L * 0.075, f.outer, 0.19 * (1 - t * 0.95) ** 1.15, i);
  }
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    add(t * L * 0.7, r * (0.42 - 0.17 * t), L * 0.062, f.inner, 0.2 * (1 - t * 0.95) ** 1.05, 20 + i);
  }
  for (let i = 0; i < 4; i++) add(i * L * 0.05, r * (0.3 - i * 0.045), L * 0.04, f.core, 0.3 - i * 0.06, 40 + i);
  const step = r * 2.15;
  for (let i = 0; i < f.diamonds; i++) {
    const fade = 1 - i / (f.diamonds + 0.4);
    add(step * (i + 1), r * 0.23 * (0.7 + fade * 0.45), r * 0.36, f.core, 0.36 * fade ** 1.5, 60 + i);
  }
  g.setAttribute('shape', new InstancedBufferAttribute(new Float32Array(shape), 4));
  g.setAttribute('tint', new InstancedBufferAttribute(new Float32Array(tint), 4));
  g.instanceCount = shape.length / 4;
  g.boundingSphere = new Sphere(new Vector3(0, 0, L / 2), L);
  return g;
}

function flameMaterial(grunge: DataTexture): ShaderMaterial {
  const material = new ShaderMaterial({
    name: 'flame', transparent: true, depthWrite: false, fog: true, side: DoubleSide,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
    blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
    uniforms: UniformsUtils.merge([UniformsLib.fog, { uFlow: { value: new Vector4() }, uNoise: { value: null } }]),
    vertexShader: `
attribute vec4 shape;
attribute vec4 tint;
uniform vec4 uFlow; // x Schub, y Zeit
varying vec2 vQ;
varying vec4 vFlow;
varying vec3 vTint;
#include <common>
#include <fog_pars_vertex>
void main() {
  float amount = uFlow.x;
  float t = uFlow.y;
  float seed = shape.w;
  float flick = 1.0 + 0.13 * sin(t * 41.0 + seed * 5.1) + 0.09 * sin(t * 67.0 + seed * 2.3);
  float reach = mix(0.35, 1.0, amount) * (1.0 + 0.05 * sin(t * 23.0) + 0.04 * sin(t * 57.0 + 1.0));
  float sr = shape.y * mix(0.7, 1.0, amount) * (1.0 + 0.05 * sin(t * 53.0 + seed * 3.7));
  float sz = shape.z * reach;
  vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, shape.x * reach, 1.0);
  vec3 axis = normalize((modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
  vec3 view = normalize(mvPosition.xyz);
  float along = dot(axis, view);
  vec3 flat3 = axis - view * along;
  float sine = length(flat3);
  vec3 e1 = sine > 0.02 ? flat3 / sine : normalize(cross(view, vec3(0.0, 1.0, 0.0)));
  vec3 e2 = cross(view, e1);
  float s1 = sqrt(sz * sz * sine * sine + sr * sr * along * along);
  // von hinten schaut man durch die ganze Länge: heller, aber gebremst
  float depth = pow(sz / s1, 0.35);
  vQ = position.xy;
  mvPosition.xyz += (e1 * position.x * s1 + e2 * position.y * sr) * 2.7;
  vFlow = vec4((position.x * s1 * 2.7 + shape.x * reach * sine) * 0.55 - t * 3.1, position.y * sr * 2.7 * 1.9 + seed * 0.013, sine, 0.0);
  vTint = tint.rgb * flick * depth * smoothstep(0.0, 0.25, amount) * mix(0.6, 1.0, amount);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `
uniform sampler2D uNoise;
varying vec2 vQ;
varying vec4 vFlow;
varying vec3 vTint;
#include <common>
#include <fog_pars_fragment>
void main() {
  float d = dot(vQ, vQ);
  if (d > 1.0) discard;
  float g = exp(-3.6 * d) - 0.0273;
  float n = texture2D(uNoise, vFlow.xy).r;
  g *= mix(1.0, 0.45 + 1.1 * n, 0.3 + 0.7 * vFlow.z * smoothstep(0.0, 0.5, d));
  gl_FragColor = vec4(vTint * g, 1.0);
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      gl_FragColor.rgb *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      gl_FragColor.rgb *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
  });
  material.uniforms.uNoise!.value = grunge;
  return material;
}

// ───────────────────────────── Zusammenbau ─────────────────────────────

/** Winkel rundherum */
const anglesOf = (id: FinId, trim: Trim): number[] => {
  const n = ringOf({ id, ...trim });
  const a = angleOf({ id, ...trim });
  return Array.from({ length: n }, (_, i) => a + (i / n) * 2 * Math.PI);
};
const MAX_DEFLECT = 0.42;
const MAX_SWIVEL = 0.2;

/** Alle Ruder eines Kranzes als ein Zeichenaufruf */
class Blades {
  readonly mesh: InstancedMesh;
  private m = new Matrix4();
  private turnY = new Matrix4();

  private angles: readonly number[];

  constructor(geometry: BufferGeometry, material: MeshStandardMaterial, angles: readonly number[]) {
    this.angles = angles;
    this.mesh = new InstancedMesh(geometry, material, angles.length);
    this.mesh.name = 'blades';
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.steer(0, 0);
    this.mesh.computeBoundingSphere();
    this.mesh.computeBoundingBox();
  }

  /** Hinterkante schlägt zur gewünschten Seite aus: rechts → +X, hoch → +Y */
  steer(x: number, y: number): void {
    for (const [i, a] of this.angles.entries()) {
      const d = Math.max(-1, Math.min(1, (x * Math.sin(a) - y * Math.cos(a)) * 1.2)) * MAX_DEFLECT;
      this.m.makeRotationZ(a - Math.PI / 2).multiply(this.turnY.makeRotationY(d));
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** ausziehbares Rohr von 0 bis 1 entlang +Y */
const LEG_STRUT = (b: Builder): void => {
  b.at(new Matrix4().makeRotationX(-Math.PI / 2), () => b.turn([paint(0x8d918c, 0.5, 0.35), [0, 0], [0.017, 0], [0.017, 0.52], STEEL, [0.012, 0.525], [0.012, 1], [0, 1]], 14, 0.001));
};
/** Klappflügel: vier Blätter, die um ein Gelenk nach hinten schwenken */
class Folding {
  readonly mesh: InstancedMesh;
  private hinge: readonly [number, number];
  private m = new Matrix4();
  private t = new Matrix4();

  private angles: readonly number[];
  private swing: FinPlan['swing'];
  /** Streben der Landebeine, je Bein eine, auf Länge gezogen */
  readonly struts: InstancedMesh | null = null;

  constructor(geometry: BufferGeometry, material: MeshStandardMaterial, hinge: readonly [number, number], angles: readonly number[], swing?: FinPlan['swing'], strut?: BufferGeometry) {
    this.hinge = hinge;
    this.swing = swing;
    if (strut) {
      this.struts = new InstancedMesh(strut, material, angles.length);
      this.struts.castShadow = true;
      this.struts.frustumCulled = false;
    }
    this.angles = angles;
    this.mesh = new InstancedMesh(geometry, material, angles.length);
    this.mesh.name = 'folding';
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.open(1);
    this.mesh.computeBoundingSphere();
    this.mesh.computeBoundingBox();
  }
  /** 0 = nach hinten gelegt … 1 = ausgeklappt */
  open(amount: number): void {
    const [y, z] = this.hinge;
    const { swing, struts } = this;
    const turn = swing ? swing.shut + (swing.open - swing.shut) * amount : ((1 - amount) * Math.PI) / 2;
    this.angles.forEach((a, i) => {
      this.m.makeRotationZ(a - Math.PI / 2).multiply(this.t.makeTranslation(0, y, z))
        .multiply(this.t.makeRotationX(turn)).multiply(this.t.makeTranslation(0, -y, -z));
      this.mesh.setMatrixAt(i, this.m);
      if (!swing || !struts) return;
      // von der Bordwand bis zum Bein: Das Rohr zieht sich dabei aus
      const [dy, dz] = [y + Math.cos(turn) * swing.out - swing.strut[0], z + Math.sin(turn) * swing.out - swing.strut[1]];
      this.m.makeRotationZ(a - Math.PI / 2).multiply(this.t.makeTranslation(0, ...swing.strut)).multiply(this.t.makeRotationX(Math.atan2(dz, dy)))
        .multiply(this.t.makeScale(1, Math.hypot(dy, dz), 1));
      struts.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    if (struts) struts.instanceMatrix.needsUpdate = true;
  }
}

const step = new Matrix4();
/** Lage der i-ten Kopie bei Winkel a, t Sekunden nach dem Abwurf: Nase zuerst nach aussen, dann taumeln. y = Abstand ihrer Achse */
function flung(m: Matrix4, a: number, i: number, y: number, t: number): Matrix4 {
  const out = 2.6 * t + 3.2 * t * t;
  return m.makeRotationZ(a - Math.PI / 2).multiply(step.makeTranslation(0, y + out, t * t * 2.5))
    .multiply(step.makeRotationX(t * (1.5 + i * 0.13) + t * t * 0.7)).multiply(step.makeRotationZ(t * (0.8 + i * 0.3))).multiply(step.makeTranslation(0, -y, 0));
}
/** Zusatzraketen und Abwurftanks: hängen am Rumpf und fliegen beim Abwerfen einzeln weg */
class Pods {
  readonly mesh: InstancedMesh;
  private angles: readonly number[];
  private y: number;
  private m = new Matrix4();

  constructor(geometry: BufferGeometry, material: MeshStandardMaterial, y: number, angles: readonly number[]) {
    this.angles = angles;
    this.y = y;
    this.mesh = new InstancedMesh(geometry, material, angles.length);
    this.mesh.name = 'pods';
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.fling(0);
    this.mesh.computeBoundingSphere();
    this.mesh.computeBoundingBox();
  }
  /** t = Sekunden seit dem Abwurf: Nase zuerst nach aussen, dann taumeln */
  fling(t: number): void {
    this.angles.forEach((a, i) => this.mesh.setMatrixAt(i, flung(this.m, a, i, this.y, t)));
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.frustumCulled = t === 0;
  }
}

/** Hält Material und Geometrien einer Rakete fest und gibt sie einmal frei */
class Kit {
  readonly skin = acquireSkin();
  private keys: string[] = [];

  mesh(key: string, make: (b: Builder) => void, trim?: Trim): Mesh {
    const mesh = new Mesh(this.geometry(key, make, trim), this.skin.material);
    mesh.name = key;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  geometry(key: string, make: (b: Builder) => void, trim: Trim = {}): BufferGeometry {
    const full = `${key}|${trimKey(trim)}`;
    this.keys.push(full);
    return takeGeometry(full, make, trim);
  }
  dispose(): void {
    for (const key of this.keys) dropGeometry(key);
    this.keys.length = 0;
    this.skin.release();
  }
}

function shape(id: SectionId, trim: Trim): (b: Builder) => void {
  const body = BODY[id];
  if (!body) return (NOSE[id] ?? ENGINE[id])!;
  const { length } = sectionOf({ id, ...trim });
  const k = length / lengthOf(id);
  return (b) => body(b, length, (z) => z * k);
}

/** Nur die Form eines Teils, ohne Material: für Prüfungen */
export function partShapes(id: PartId, trim: Trim = {}): BufferGeometry[] {
  const make = (draw: (b: Builder) => void) => {
    const b = new Builder(trim);
    draw(b);
    return b.build();
  };
  if (!isFin(id)) return [shape(id, trim), ...(id === 'engine-5' ? [SWIVEL] : [])].map(make);
  const plan = RINGS_OF[id];
  const y: Along = (m) => R + m * spanOf(trim.size);
  const [first = 0] = anglesOf(id, trim);
  const out: BufferGeometry[] = [];
  if (plan.fixed) out.push(make((b) => plan.fixed!(b, y, (draw) => b.around(ringOf({ id, ...trim }), first, draw))));
  if (plan.blade) out.push(make((b) => plan.blade!(b, y)));
  return out;
}
export const shapesKept = (): number => geometries.size;
export const hasFlame = (id: PartId): boolean => id in FLAMES;

/** Flamme hinter einem Antrieb */
function addFlame(id: PartId, kit: Kit, group: Group, z: number, y = 0): { set(amount: number, time: number): void; dispose(): void } {
  const flame = new Mesh(flameGeometry(id), kit.skin.flame);
  flame.name = 'flame';
  flame.position.set(0, y, z);
  flame.renderOrder = 5;
  flame.visible = false;
  group.add(flame);
  // Schub und Zeit gehören zur Rakete, das Material teilen sich alle
  const flow = new Vector4();
  flame.onBeforeRender = () => {
    (flame.material.uniforms.uFlow!.value as Vector4).copy(flow);
    flame.material.uniformsNeedUpdate = true;
  };
  return {
    set(amount, time) {
      const a = Math.max(0, Math.min(1, amount));
      flame.visible = a > 0.01;
      // Zeit klein halten, sonst ruckelt das Flackern bei wenig Genauigkeit
      flow.set(a, time % 1000, 0, 0);
    },
    dispose: () => flame.geometry.dispose()
  };
}

/** auf hellem Lack oder blankem Metall ist die Aufschrift dunkel */
const inkOn = (id: PartId, { color, metal }: Trim): Ink => {
  if (!color) return metal === 'steel' || metal === 'titan' ? 'dark' : partById(id)!.space ? 'red' : 'light';
  const [r, g, b] = new Color(COLORS[color]!.hex).toArray() as [number, number, number];
  return r * 0.21 + g * 0.72 + b * 0.07 > 0.3 ? 'dark' : 'light';
};

/** Ein Teil zum Zusammenstecken: Rumpfteile mit der Vorderkante bei z = 0, Flossen um ihre Mitte */
export const createModule: CreateModule = (id, look = {}, behind): Module => {
  const kit = new Kit();
  const group = new Group();
  group.name = id;
  // gedreht und verkehrt herum: gleiche Form, nur anders eingebaut
  const { turn: rolled, flip, ...form } = look;
  const trim: Trim = isFin(id) ? look : form;
  const roll = isFin(id) ? 0 : ((rolled ?? 0) * Math.PI) / 180;
  const body = roll || flip ? new Group() : group;
  if (body !== group) {
    group.add(body);
    if (flip) body.position.z = sectionOf({ id: id as SectionId, ...form }).length;
    body.rotation.set(0, flip ? Math.PI : 0, flip ? -roll : roll);
  }
  let blades: Blades | null = null;
  let folding: Folding | null = null;
  let flap = false;
  const swivels: Group[] = [];
  const pods: Pods[] = [];
  let decal: ReturnType<typeof createDecal> | null = null;
  const flames: ReturnType<typeof addFlame>[] = [];
  if (isFin(id)) {
    const plan = RINGS_OF[id];
    const span = spanOf(trim.size);
    const y: Along = (m) => R + m * span;
    const angles = anglesOf(id, trim);
    if (plan.fixed) group.add(kit.mesh(id, (b) => plan.fixed!(b, y, (draw) => b.around(angles.length, angles[0]!, draw)), trim));
    if (plan.blade) {
      const geometry = kit.geometry(`${id}/blade`, (b) => plan.blade!(b, y), trim);
      if (plan.hinge) {
        folding = new Folding(geometry, kit.skin.material, plan.hinge, angles, plan.swing, plan.swing && kit.geometry(`${id}/strut`, (b) => LEG_STRUT(b)));
        if (folding.struts) group.add(folding.struts);
        if ((flap = !!plan.flap)) folding.open(0);
      }
      else if (plan.pod) {
        pods.push(new Pods(geometry, kit.skin.material, plan.pod[0], angles));
        if (trim.feed) pods.push(new Pods(kit.geometry('line-1/hose', hose), kit.skin.material, plan.pod[0], angles));
        if (trim.brace) pods.push(new Pods(kit.geometry('strut-1/rods', brace), kit.skin.material, plan.pod[0], angles));
      }
      else blades = new Blades(geometry, kit.skin.material, angles);
      group.add(...(pods.length ? pods : [(folding ?? blades)!]).map((x) => x.mesh));
      if (id in FLAMES) for (const a of angles) {
        const arm = new Group();
        arm.rotation.z = a - Math.PI / 2;
        group.add(arm);
        flames.push(addFlame(id, kit, arm, plan.pod![1], plan.pod![0]));
      }
    }
  } else {
    // hinter einem Halter sitzt der Antrieb mehrfach, vor einem Mehrfachträger die Spitze, dafür kleiner
    const { kind: role } = sectionPart(id);
    const seats = (role === 'engine' || role === 'nose' ? seatsOf(behind) : [{ x: 0, y: 0, scale: 1 }]).map((seat) => {
      if (seat.scale === 1) return body;
      const own = new Group();
      const deep = 0.5 + seat.scale / 2;
      own.position.set(seat.x, seat.y, role === 'nose' ? lengthOf(id) * (1 - deep) : 0);
      own.scale.set(seat.scale, seat.scale, deep);
      body.add(own);
      return own;
    });
    for (const seat of seats) seat.add(kit.mesh(id, shape(id, trim), trim));
    if (trim.decal) {
      decal = createDecal(trim.decal, trim.serial ?? 1, id === 'body-4' ? R + 0.009 : R, sectionOf({ id, ...trim }).length, inkOn(id, trim));
      body.add(decal.group);
    }
    if (id === 'engine-5') for (const seat of seats) {
      const swivel = new Group();
      swivel.position.z = PIVOT;
      swivel.add(kit.mesh(`${id}/swivel`, SWIVEL, trim));
      flames.push(addFlame(id, kit, swivel, lengthOf(id) - PIVOT - 0.03));
      seat.add(swivel);
      swivels.push(swivel);
    } else if (sectionPart(id).kind === 'engine') for (const seat of seats) flames.push(addFlame(id, kit, seat, lengthOf(id) - 0.03));
    const cover = sectionPart(id).kind === 'split' && skirtOf(behind);
    if (cover) group.add(kit.mesh(`${id}/${behind}`, skirt(id === 'split-2' || id === 'ring-2', ...cover, id === 'ring-1'), trim));
  }
  let alive = true;
  return {
    group,
    setThrust: (amount, time) => flames.forEach((f) => f.set(amount, time)),
    steer(x, y) {
      blades?.steer(x, y);
      // Strahl zeigt zur gewünschten Seite, das Heck wird weggedrückt
      const [c, s] = [Math.cos(roll), Math.sin(roll)];
      for (const swivel of swivels) swivel.rotation.set(-(y * c - x * s) * MAX_SWIVEL, (x * c + y * s) * MAX_SWIVEL, 0);
    },
    unfold: (amount) => { if (!flap) folding?.open(amount); },
    brake: (amount) => { if (flap) folding?.open(isFin(id) && RINGS_OF[id].swing ? amount : amount * 0.76); },
    fling: (t) => pods.forEach((p) => p.fling(t)),
    scatter(t) {
      const mesh = (blades ?? folding)?.mesh;
      if (!mesh) return;
      const m = new Matrix4();
      anglesOf(id as FinId, trim).forEach((a, i) => mesh.setMatrixAt(i, flung(m, a, i, R + 0.15, t)));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
    },
    dispose() {
      if (!alive) return;
      alive = false;
      group.removeFromParent();
      flames.forEach((f) => f.dispose());
      decal?.dispose();
      pods.forEach((p) => p.mesh.dispose());
      blades?.mesh.dispose();
      folding?.mesh.dispose();
      kit.dispose();
    }
  };
};

/** Braucht vorn oder hinten keine Platte: Spitze, Antrieb und alles, was schon einen Deckel hat */
const closed = (id: SectionId, front: boolean): boolean => (front ? ['nose', 'frame', 'mount', 'bus', 'rescue'] : ['engine', 'tail', 'frame', 'mount', 'bus', 'rescue']).includes(sectionPart(id).kind);
/** Seitenträger mit seinem Stapel, rundherum gleich oft; motors = Antriebe im Stapel, die Treibstoff bekommen */
function createRack(arm: Fin, motors: readonly number[]): Module {
  const base = createModule(arm.id, arm);
  const stack = stackOf(arm);
  const long = rackLength(stack);
  const ends = [stack[0]!, stack.at(-1)!].filter((s, i) => !closed(s.id, s.flip ? !!i : !i));
  const plates: ReturnType<typeof createCaps>[] = [];
  const copies = anglesOf(arm.id, arm).map((angle, i) => {
    const group = new Group();
    group.matrixAutoUpdate = false;
    base.group.add(group);
    let z = -long / 2;
    const modules = stack.map((s) => {
      const m = createModule(s.id, s);
      m.group.position.set(0, RACK_AXIS, z);
      z += sectionOf(s).length;
      group.add(m.group);
      if (ends.includes(s)) {
        const plate = createCaps(s.id, s);
        plates.push(plate);
        m.group.add(plate.mesh);
      }
      return m;
    });
    return { group, modules, angle, i };
  });
  const fling = (t: number) => {
    base.fling(t);
    for (const { group, angle, i } of copies) {
      flung(group.matrix, angle, i, RACK_AXIS, t);
      group.matrixWorldNeedsUpdate = true;
    }
  };
  fling(0);
  return {
    ...base, fling,
    setThrust: (amount, time) => copies.forEach((c) => motors.forEach((k) => c.modules[k]!.setThrust(amount, time + c.i * 0.37))),
    // Schwenkdüsen drehen im eigenen, gedrehten Raum
    steer: (x, y) => copies.forEach(({ modules, angle }) => {
      const [c, s] = [Math.cos(angle - Math.PI / 2), Math.sin(angle - Math.PI / 2)];
      modules.forEach((m) => m.steer(x * c + y * s, y * c - x * s));
    }),
    dispose() {
      plates.forEach((p) => p.dispose());
      copies.forEach((c) => c.modules.forEach((m) => m.dispose()));
      base.dispose();
    }
  };
}

/** Teil, nach dem sich dieses richtet: das davor, bei einer Spitze der Mehrfachträger dahinter */
export const neighbor = (design: Design, i: number): SectionId | undefined => (i || !busOf(design) ? design[i - 1] : design[1])?.id;

export const createMissile: CreateMissile = (design) => {
  const group = new Group();
  group.name = 'missile';
  // rückt nach einer Trennung nach, damit der Rest wieder um den Ursprung liegt
  const stack = new Group();
  group.add(stack);
  const { length, starts, fins, hull } = layout(design);
  const front = -length / 2;
  interface Piece { id?: PartId; trim?: Trim; group: Object3D; module?: Module; /** Ruder vor dem Schwerpunkt schlagen umgekehrt aus */ way: number; z: number; section: number; kind: string; /** Seitenstapel: sein Platz */ rack?: Spot }
  let pieces: Piece[] = [];
  const place = (item: { readonly id: PartId } & Trim, z: number, section: number, behind?: SectionId) => {
    const module = createModule(item.id, item, behind);
    module.group.position.z = front + z;
    stack.add(module.group);
    pieces.push({ id: item.id, trim: item, group: module.group, module, way: 1, z, section, kind: partById(item.id)!.kind });
  };
  design.forEach((s, i) => place(s, starts[i]!, i, neighbor(design, i)));
  const racks = racksOf(design, starts);
  for (const f of fins) {
    const own = racks.find((r) => sameSpot(r.spot, f.spot));
    if (!own) {
      place(f.item, f.z, f.spot.section);
      continue;
    }
    const module = createRack(own.fin, own.motors);
    module.group.position.z = front + f.z;
    stack.add(module.group);
    pieces.push({ group: module.group, module, way: 1, z: f.z, section: f.spot.section, kind: 'arm', rack: f.spot });
  }
  // offene Enden bekommen eine Platte
  const plates = [0, design.length - 1].filter((i, k) => design[i] && !sectionPart(design[i]!.id).space && !closed(design[i]!.id, design[i]!.flip ? !!k : !k)).map((i) => {
    const plate = createCaps(design[i]!.id, design[i]!);
    pieces[i]!.group.add(plate.mesh);
    return plate;
  });
  // Ösen für den Träger, um die Mitte
  const kit = new Kit();
  const near = (z: number) => Math.min(hull[1] - 0.1, Math.max(hull[0] + 0.1, z));
  if (hull[1] - hull[0] > 0.4) {
    const lug = kit.geometry('lug', (b) => lugs(b, [0]));
    for (const z of [near(length / 2 - 0.45), near(length / 2 + 0.45)]) {
      const mesh = new Mesh(lug, kit.skin.material);
      mesh.position.z = front + z;
      mesh.castShadow = mesh.receiveShadow = true;
      stack.add(mesh);
      pieces.push({ group: mesh, way: 1, z, section: starts.findLastIndex((q) => q <= z), kind: 'lug' });
    }
  }
  const legs = legsOf(design);
  let leg = 0;
  /** Ende des Rests und um wie viel er nachgerückt ist */
  let tail = length;
  /** vorn abgetrennt bis hier */
  let head = 0;
  let shift = 0;
  const aim = () => {
    const { weight } = legs[leg]!.balance;
    for (const p of pieces) p.way = p.z < weight ? -1 : 1;
  };
  aim();
  const nozzle = new Vector3(0, 0, length / 2);
  const noseCamera = new Vector3(0, 0, front - 0.12);
  /** brennt gerade: nur die hinterste Stufe, Zusatzraketen und Seitenstapel nur in ihrem Abschnitt */
  let glow: Glow | null = null;
  const burns = (p: Piece) => {
    if (glow) {
      if (p.rack) return glow.racks.some((s) => sameSpot(s, p.rack));
      if (p.section < stagesOf(design)[legs[leg]!.stage]!.from) return false;
      return (glow.core && p.kind === 'engine') || (glow.boost && p.kind === 'boost');
    }
    const { stage, side, racks: sides, lit } = legs[leg]!;
    if (p.rack) return !!sides?.lit.some((s) => sameSpot(s, p.rack));
    if (sides && p.kind === 'engine') return lit.includes(p.section);
    return p.section >= stagesOf(design)[stage]!.from && (p.kind === 'engine' || (p.kind === 'boost' && side === 'boost'));
  };
  /** Teile in eine eigene Gruppe um z umhängen; sie fliegen danach für sich */
  const loosen = (gone: readonly Piece[], z: number, long: number, side: boolean): Shed => {
    const part = new Group();
    part.name = 'shed';
    part.position.z = z;
    stack.add(part);
    for (const p of gone) {
      p.module?.setThrust(0, 0);
      p.group.position.z -= z;
      part.add(p.group);
    }
    return {
      group: part, length: long, side,
      fling: (t) => gone.forEach((p) => p.module?.fling(t)),
      dispose() {
        part.removeFromParent();
        gone.forEach((p) => p.module?.dispose());
      }
    };
  };
  let alive = true;
  return {
    group,
    get length() { return tail; },
    nozzle,
    noseCamera,
    light: (now) => { glow = now; },
    setThrust: (amount, time) => pieces.forEach((p) => p.module?.setThrust(burns(p) ? amount : 0, time)),
    steer: (x, y) => pieces.forEach((p) => p.module?.steer(x * p.way, y * p.way)),
    unfold: (amount) => pieces.forEach((p) => p.module?.unfold(amount)),
    brake: (amount) => pieces.forEach((p) => p.module?.brake(amount)),
    shed() {
      const { stage, side: kind, racks: sides, cut } = legs[leg]!;
      if (leg + 1 >= legs.length) return null;
      // Folge von Hand: Seitenstapel und alles hinter dem Ring gehen in einem Stück
      if (cut !== undefined && !kind) {
        const gone = pieces.filter((p) => (cut !== null && p.section >= cut) || sides!.gone.some((s) => sameSpot(s, p.rack)));
        pieces = pieces.filter((p) => !gone.includes(p));
        leg++;
        aim();
        if (!gone.length) return null;
        const [z0, z1] = cut === null ? [gone[0]!.z, gone[0]!.z] : [starts[cut]!, tail];
        if (cut !== null) tail = z0;
        return loosen(gone, front + (z0 + z1) / 2, z1 - z0, cut === null);
      }
      const { from, to } = stagesOf(design)[stage]!;
      // Seitenstapel fallen einzeln ab; fest verschraubte bleiben dran, dann ändert sich nur, was brennt
      const beside = !!sides && !sides.last && !kind;
      const side = !!kind || beside;
      const gone = pieces.filter((p) => (beside ? sides.gone.some((s) => sameSpot(s, p.rack)) : p.section >= from && (!kind || p.kind === kind)));
      if (beside && !gone.length) {
        leg++;
        aim();
        return null;
      }
      pieces = pieces.filter((p) => !gone.includes(p));
      const z0 = side ? Math.min(...gone.map((p) => p.z)) : starts[from]!;
      const z1 = side ? z0 : starts[to]! + sectionOf(design[to]!).length;
      leg++;
      if (!side) tail = z0;
      aim();
      return loosen(gone, front + (z0 + z1) / 2, z1 - z0, side);
    },
    tear(spot) {
      const gone = pieces.filter((p) => sameSpot(p.rack, spot));
      if (!gone.length) return null;
      pieces = pieces.filter((p) => !gone.includes(p));
      return loosen(gone, front + gone[0]!.z, 0, true);
    },
    pluck(section, fins) {
      const lost = pieces.filter((p) => p.section === section && p.id === fins);
      if (!lost.length) return null;
      // der Beschlag bleibt am Rumpf, die Blätter fliegen als eigener Kranz davon
      const only = (module: Module, blades: boolean) => module.group.children.forEach((c) => { c.visible = ['blades', 'folding'].includes(c.name) === blades; });
      const loose = lost.map((p) => {
        only(p.module!, false);
        const module = createModule(p.id!, p.trim);
        only(module, true);
        module.group.position.copy(p.group.position);
        stack.add(module.group);
        return { group: module.group, module, way: 1, z: p.z, section, kind: p.kind };
      });
      return { ...loosen(loose, front + lost[0]!.z, 0, true), fling: (t) => loose.forEach((p) => p.module.scatter(t)) };
    },
    burst() {
      const all = pieces;
      pieces = [];
      // Seitenstapel fliegen für sich
      const parts = [...new Set(all.map((p) => p.section))].sort((a, b) => a - b).map((section) => all.filter((p) => p.section === section && !p.rack));
      return [...parts, ...all.filter((p) => p.rack).map((p) => [p])].filter((gone) => gone.length).map((gone) => {
        const { section } = gone[0]!;
        const { length: long } = sectionOf(design[section]!);
        const part = new Group();
        part.name = 'shed';
        part.position.z = front + starts[section]! + long / 2;
        stack.add(part);
        for (const p of gone) {
          p.module?.setThrust(0, 0);
          p.group.position.z -= part.position.z;
          part.add(p.group);
        }
        return {
          group: part, length: long, side: false,
          fling: (t) => { if (gone[0]!.rack) gone[0]!.module!.fling(t); },
          dispose() {
            part.removeFromParent();
            gone.forEach((p) => p.module?.dispose());
          }
        };
      });
    },
    settle(dt) {
      shift += ((length - tail - head) / 2 - shift) * (1 - Math.exp(-dt / 0.7));
      stack.position.z = shift;
      nozzle.z = front + tail + shift;
      noseCamera.z = front + head + shift - 0.12;
    },
    cut(lo, hi) {
      const gone = pieces.filter((p) => p.section >= lo && p.section <= hi);
      if (!gone.length) return null;
      pieces = pieces.filter((p) => !gone.includes(p));
      const [z0, z1] = [starts[lo]!, starts[hi]! + sectionOf(design[hi]!).length];
      if (!lo) head = z1;
      else tail = Math.min(tail, z0);
      return loosen(gone, front + (z0 + z1) / 2, z1 - z0, false);
    },
    clad() {
      const last = kitEnd(design);
      if (last < 0) return;
      const crown = crownAt(design);
      const inside = pieces.filter((p) => p.section >= crown && p.section <= last && !p.rack && !['boost', 'pod', 'lug'].includes(p.kind));
      pieces = pieces.filter((p) => !inside.includes(p));
      for (const p of inside) { p.group.removeFromParent(); p.module?.dispose(); }
      const long = starts[last]! + sectionOf(design[last]!).length - starts[crown]!;
      const cover = new Group();
      cover.name = 'shroud';
      cover.add(kit.mesh(`shroud/${long.toFixed(2)}`, (b) => SPACE.shroud(b, long, R + SHROUD)));
      cover.position.z = front + starts[crown]!;
      stack.add(cover);
      pieces.push({ group: cover, way: 1, z: starts[crown]!, section: crown, kind: 'nose' });
    },
    bare() {
      const crown = crownAt(design);
      const nose = pieces.find((p) => p.section === crown && p.kind === 'nose');
      if (!nose) return null;
      pieces = pieces.filter((p) => p !== nose);
      nose.group.removeFromParent();
      nose.module?.dispose();
      return { holder: stack, from: front + starts[crown]!, to: front + starts[Math.max(crown, kitEnd(design))]! + sectionOf(design[Math.max(crown, kitEnd(design))]!).length };
    },
    dispose() {
      if (!alive) return;
      alive = false;
      group.removeFromParent();
      pieces.forEach((p) => p.module?.dispose());
      plates.forEach((p) => p.dispose());
      kit.dispose();
    }
  };
};

/** Satellit ohne Verkleidung, in echten Metern um seine Mitte */
export function createSatellite(id: string, cells = 0): { group: Group; dispose(): void } {
  const kit = new Kit();
  const group = new Group();
  group.name = id;
  group.add(kit.mesh(`${id}/satellite${cells}`, (b) => SPACE.sats[id]!(b, cells)));
  return { group, dispose: () => { group.removeFromParent(); kit.dispose(); } };
}

/** Eigener Satellit ohne Verkleidung, in echten Metern; die Hinterkante liegt bei z = 0. open: 0 = gefaltet, 1 = offen */
export function createOwn(design: Design): { group: Group; long: number; /** so breit mit offenen Flügeln */ span: number; open(t: number): void; dispose(): void } {
  const [crown, last] = [crownAt(design), kitEnd(design)];
  const own = design.slice(crown, last + 1);
  const { length: long, starts, fins } = layout(own);
  const kit = new Kit();
  const group = new Group();
  group.name = 'sat-8';
  const inner = new Group();
  inner.scale.setScalar(SCALE);
  inner.position.z = -long * SCALE;
  group.add(inner);
  const modules = own.map((s, i) => {
    const m = createModule(s.id, s);
    m.group.position.z = starts[i]!;
    inner.add(m.group);
    return m;
  });
  const wings: Spread[] = [];
  for (const { item, z } of fins) {
    const { kind } = finPart(item.id);
    if (kind === 'panel' || kind === 'dish') wings.push({ id: item.id, z, angles: anglesOf(item.id, item) });
    else if (rides(kind)) {
      const m = createModule(item.id, item);
      m.group.position.z = z;
      inner.add(m.group);
      modules.push(m);
    }
  }
  const spread = createSpread(wings, CARGO, (key, draw) => kit.mesh(key, draw));
  inner.add(spread.group);
  return { group, long: long * SCALE, span: Math.max(R * 2, ...wings.map((w) => spanOpen(w.id))) * SCALE, open: spread.open, dispose: () => { group.removeFromParent(); modules.forEach((m) => m.dispose()); kit.dispose(); } };
}

/** Anschlussplatten, damit man nicht in ein einzelnes Rumpfteil hineinsieht */
function caps(kit: Kit, id: SectionId, long: number): Mesh {
  const { kind } = sectionPart(id);
  return kit.mesh(`${['nose', 'engine', 'split', 'frame', 'mount', 'bus', 'tail', 'rescue'].includes(kind) ? kind : 'body'}/${long.toFixed(2)}/cap`, (b) => {
    const plate = (z: number, s: number) => {
      const pts: P[] = [[0, z - s * 0.012], [R * 0.5, z - s * 0.012], [R * 0.55, z - s * 0.002], [R - 0.013, z - s * 0.002]];
      b.turn([DARK_IRON, ...(s < 0 ? pts : pts.reverse())], 48);
      b.around(8, 0, () => b.at(new Matrix4().makeRotationX(s < 0 ? -Math.PI / 2 : Math.PI / 2).setPosition(0, R * 0.75, z), () => b.bolt(0, 0, 0, 0.012)));
    };
    if (kind !== 'split' && !closed(id, true)) plate(0, -1);
    if (!closed(id, false)) plate(long, 1);
  });
}
/** Platten für ein Rumpfteil in seiner angepassten Länge */
export function createCaps(id: SectionId, trim: Trim): { mesh: Mesh; dispose(): void } {
  const kit = new Kit();
  const { length } = sectionOf({ id, ...trim });
  const mesh = caps(kit, id, length);
  if (trim.flip) {
    mesh.rotation.y = Math.PI;
    mesh.position.z = length;
  }
  return { mesh, dispose: () => { mesh.removeFromParent(); kit.dispose(); } };
}

/** Einzelteil um den Ursprung, fürs Vorschaubild. Freigeben mit part.userData.dispose(). */
export const createPart: CreatePart = (partId) => {
  const module = createModule(partId);
  // auf dem Bild halb offen, sonst erkennt man sie nicht
  module.brake(0.62);
  const kit = new Kit();
  const group: Object3D = new Group();
  group.name = partId;
  const inner = new Group();
  group.add(inner);
  inner.add(module.group);
  if (isFin(partId)) {
    // kurze Hülse, die die Flossen zusammenhält
    const [a, c] = finPart(partId).reach;
    const [z0, z1] = [-a - 0.1, c + 0.1];
    inner.add(kit.mesh(`${partId}/sleeve`, (b) => b.turn([DARK_IRON, [0, z0 + 0.03], [R - 0.05, z0 + 0.03], [R - 0.05, z0], [R, z0],
      paint(0x2c3134, 0.55, 0.4), [R, z1], [R - 0.05, z1], [R - 0.05, z1 - 0.03], [0, z1 - 0.03]], 64)));
    inner.position.z = -(z0 + z1) / 2;
  } else {
    const { length: long } = sectionPart(partId);
    inner.add(caps(kit, partId, long));
    inner.position.z = -long / 2;
  }
  group.userData.dispose = () => {
    module.dispose();
    kit.dispose();
  };
  return group;
};
