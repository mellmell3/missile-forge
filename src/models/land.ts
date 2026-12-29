/**
 * Ziele an Land: Radarstellung, Bunker, Marinebasis. Gleiche Schnittstelle wie ein Schiff, aber sie stehen still und stürzen ein statt zu sinken.
 * Örtlich: +X der Küste entlang, +Z zum Meer, y = Höhe über dem Meer (der Bauplatz liegt auf levelOf). Erfundene Anlagen.
 */
import { BufferGeometry, Group, Mesh, Vector3 } from 'three';
import type { Emitter, Fx, Ship } from '../contracts.ts';
import { shipById, type LandId } from '../core/ships.ts';
import { levelOf } from '../core/shore.ts';
import { Builder, clamp, mix, random, smooth, type P2, type Paint, type Place, type V3, type WindowRow } from './ship-build.ts';
import { mountGuns } from './ship-guns.ts';
import { door, gun, lattice, louvre, pointGun, rail, stairs, STEEL, vent, whip } from './ship-kit.ts';
import { createLamps, createShipMaterials, MAX_HITS, warmth, type Lamp } from './ship-material.ts';
import { RED, WARM, type Turret } from './ship-types.ts';

export interface Fort extends Ship {
  /** Strom weg: Antenne bleibt stehen, Lichter aus */
  stop(): void;
}
type Look = Partial<Omit<Paint, 'color'>>;
const CONCRETE: Look = { rough: 0.93, wear: 1, panel: 0.3, rust: 0.06 };
const PAINTED: Look = { rough: 0.66, metal: 0.08, wear: 0.9, rust: 0.28 };
const WOOD: Look = { rough: 0.95, wear: 1, panel: 0.9 };
const GRAY = 0x85847b;
const OLIVE = 0x4b5040;
const DARK = 0x272a27;
const EARTH = 0x5a4f3e;

interface Plan {
  /** bleibt stehen, wird getroffen und verschwindet, liegt danach da */
  stay: Builder; core: Builder; ruin: Builder;
  lamps: Lamp[];
  guns: Turret[];
  spin?: { build: Builder; x: number; y: number; z: number; speed: number };
  /** wo es nach dem Einsturz brennt und kracht */
  hearts: readonly V3[];
}

// ───────────── Einzelteile ─────────────
/** Quader mit geböschten Wänden, Fenster je Seite: vorn, rechts, hinten, links */
function block(b: Builder, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, o: { in?: number; win?: readonly (WindowRow | readonly WindowRow[] | undefined)[]; hit?: boolean } = {}): void {
  const k = o.in ?? 0;
  b.prism([[x0, z1], [x1, z1], [x1, z0], [x0, z0]], y0, y1, {
    top: [[x0 + k, z1 - k], [x1 - k, z1 - k], [x1 - k, z0 + k], [x0 + k, z0 + k]], rows: Math.max(1, Math.round((y1 - y0) / 2.6)), cols: Math.max(1, Math.round((x1 - x0) / 5)), windows: (i) => o.win?.[i]
  });
  b.addShade([x0 + k * 0.5, y0, z0 + k * 0.5], [x1 - k * 0.5, y1, z1 - k * 0.5]);
  if (o.hit !== false) b.addHit([x0 + k * 0.5, y0, z0 + k * 0.5], [x1 - k * 0.5, y1, z1 - k * 0.5]);
}
const strip = (y0: number, y1: number, w = 1.1, gap = 0.9, lit = 0.3): WindowRow => ({ y0, y1, w, gap, margin: 0.8, lit, inset: 0.18 });
/** Dachplatte mit Überstand */
function slab(b: Builder, x0: number, x1: number, y: number, z0: number, z1: number, over: number, thick: number): void {
  b.box((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0 + over * 2, thick, z1 - z0 + over * 2, { bottom: true, shade: true });
}
/** Wellblechhütte: halbes Rohr, Länge entlang x */
export function hut(b: Builder, p: Place & { x: number; y: number; z: number }, long: number, r: number, color: number): void {
  b.at(p, () => {
    b.paint(color, { ...PAINTED, panel: 0.6, rust: 0.4 });
    const arc = Array.from({ length: 13 }, (_, i) => (i / 12) * Math.PI);
    b.surface([long / 2, long / 4, 0, -long / 4, -long / 2].map((x) => arc.map((a): V3 => [x, Math.sin(a) * r, Math.cos(a) * r])));
    b.paint(OLIVE, PAINTED);
    for (const e of [-1, 1]) b.fan((e > 0 ? arc : [...arc].reverse()).map((a): V3 => [(e * long) / 2, Math.sin(a) * r, Math.cos(a) * r]).reverse(), [e, 0, 0]);
    b.paint(DARK, PAINTED).box(long / 2 + 0.04, 0, 0, 0.1, 2.1, 1.1);
  });
}
/** Lastwagen mit Kofferaufbau */
export function truck(b: Builder, x: number, y: number, z: number, ry: number, box = OLIVE): void {
  b.at({ x, y, z, ry }, () => {
    b.paint(0x1b1c1a, { rough: 0.95 });
    for (const k of [-2.5, -1.3, 2.3]) for (const s of [-1, 1]) b.cyl([k, 0.52, s * 0.82], [k, 0.52, s * 1.18], 0.52, 0.52, 14);
    b.paint(0x2d302b, PAINTED).box(0, 0.75, 0, 7, 0.25, 1.3, { bottom: true });
    b.paint(box, PAINTED).soft(-1.2, 1, 0, 4.5, 2.35, 2.35, 0.08, 1);
    b.soft(2.35, 0.95, 0, 2.1, 1.75, 2.2, 0.16, 2);
    b.glass().box(3.42, 1.85, 0, 0.04, 0.65, 1.8);
    b.paint(0x2d302b, PAINTED).box(3.55, 0.7, 0, 0.18, 0.5, 2.2, { bottom: true });
  });
  b.addShade([x - 2.6, y + 0.4, z - 1.6], [x + 2.6, y + 3, z + 1.6]);
}
/** Fahrspuren: zwei dunkle Rinnen auf dem Hof, dicht über dem Boden */
export function ruts(b: Builder, y: number, way: readonly P2[]): void {
  b.paint(0x5e5240, { rough: 1, wear: 1 });
  b.fine(() => {
    // Ecken runden
    const line: P2[] = [];
    for (let i = 0; i < way.length - 1; i++) {
      const [p0, p1, p2, p3] = [way[Math.max(0, i - 1)]!, way[i]!, way[i + 1]!, way[Math.min(way.length - 1, i + 2)]!];
      for (let k = 0; k < 8; k++) {
        const t = k / 8;
        const f = (a: number, c: number, d: number, e: number): number => 0.5 * (2 * c + (d - a) * t + (2 * a - 5 * c + 4 * d - e) * t * t + (3 * c - a - 3 * d + e) * t ** 3);
        line.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    line.push(way.at(-1)!);
    for (const side of [-1.05, 1.05]) {
      const edge = (i: number, w: number): V3 => {
        const [a, c] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
        const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
        return [line[i]![0] - ((c[1] - a[1]) / l) * (side + w), y, line[i]![1] + ((c[0] - a[0]) / l) * (side + w)];
      };
      for (let i = 0; i < line.length - 1; i++) b.quad(edge(i, 0.3), edge(i + 1, 0.3), edge(i + 1, -0.3), edge(i, -0.3));
    }
  });
}
/** Ring aus Sandsäcken, hinten offen */
export function pit(b: Builder, x: number, y: number, z: number, r: number): void {
  const count = Math.round(r * 7.4);
  for (let k = 0; k < 3; k++) for (let i = 0; i < count; i++) {
    const a = ((i + (k % 2) * 0.5) / count) * Math.PI * 2;
    if (Math.sin(a) < -0.86) continue;
    b.paint([0x7d735b, 0x716850, 0x857b64][Math.floor(b.rnd() * 3)]!, { rough: 1, wear: 1 });
    b.at({ x: x + Math.cos(a) * (r - k * 0.1), y: y + k * 0.34, z: z + Math.sin(a) * (r - k * 0.1), ry: -a + (b.rnd() - 0.5) * 0.12 }, () => b.box(0, 0, 0, 0.52, 0.36, 0.92, { bottom: true }));
  }
  b.paint(0x6f6c62, CONCRETE).cyl([x, y - 0.6, z], [x, y + 0.02, z], r - 0.3, r - 0.3, 28);
}
/** Zaun mit Pfosten und Drähten */
const fence = (b: Builder, y: number, x: number, z0: number, z1: number): void => {
  const line = (list: readonly P2[]): void => rail(b, list.map((p): V3 => [p[0], y, p[1]]), { h: 2.3, step: 3.4, wires: 4, r: 0.045, color: 0x55584f });
  line([[4, z0], [-x, z0], [-x, z1], [x, z1], [x, z0], [10, z0]]);
};
/** Stromaggregat mit Auspuff */
export function genset(b: Builder, x: number, y: number, z: number): void {
  b.paint(0x5a5f50, { ...PAINTED, panel: 0.4 }).soft(x, y + 0.35, z, 7.6, 3, 3, 0.12, 1);
  b.addShade([x - 3.8, y, z - 1.5], [x + 3.8, y + 3.3, z + 1.5]);
  b.addHit([x - 3.8, y, z - 1.5], [x + 3.8, y + 3.4, z + 1.5]);
  b.paint(0x2d302b, PAINTED).box(x, y, z, 7.2, 0.4, 2.4);
  louvre(b, x - 1.6, y + 0.9, z + 1.52, 0, 2.6, 1.7);
  louvre(b, x + 1.9, y + 0.9, z + 1.52, 0, 2, 1.7);
  b.paint(0x34302b, { ...STEEL, rust: 0.7 }).cyl([x + 2.6, y + 3.2, z], [x + 2.6, y + 4.9, z], 0.2, 0.2, 10);
}
/** stehender oder liegender Tank */
function tank(b: Builder, x: number, y: number, z: number, r: number, h: number, color = 0x8f8f84): void {
  b.paint(color, { rough: 0.55, metal: 0.15, wear: 0.9, panel: 0.8, rust: 0.4 }).cyl([x, y, z], [x, y + h, z], r, r, 36);
  b.ball([x, y + h, z], r, r * 0.16, r, 36, 4, 90, 180);
  b.addShade([x - r * 0.8, y, z - r * 0.8], [x + r * 0.8, y + h, z + r * 0.8]);
  b.addHit([x - r * 0.88, y, z - r * 0.88], [x + r * 0.88, y + h, z + r * 0.88]);
  rail(b, Array.from({ length: 17 }, (_, i): V3 => [x + Math.cos((i / 16) * 6.283) * (r - 0.3), y + h, z + Math.sin((i / 16) * 6.283) * (r - 0.3)]), { step: 2.4, wires: 2, r: 0.03 });
  stairs(b, x + r + 0.5, y, z, y + h, r * 0.9, 0.7);
}
/** Startgestell mit einer Abfangrakete */
function launcher(b: Builder, x: number, y: number, z: number): void {
  b.paint(0x44493c, PAINTED).cyl([x, y, z], [x, y + 1.1, z], 1.3, 1.1, 18);
  b.at({ x, y: y + 1.5, z, ry: Math.PI / 2 - 0.12, rz: 0.6 }, () => {
    b.paint(0x3a3f35, STEEL).box(0, -0.35, 0, 6.4, 0.3, 0.5, { bottom: true });
    b.paint(0xb3b3aa, { rough: 0.45, wear: 0.5 }).cyl([-3.2, 0.3, 0], [2.6, 0.3, 0], 0.26, 0.26, 14);
    b.cyl([2.6, 0.3, 0], [3.9, 0.3, 0], 0.26, 0.03, 14);
    for (const a of [0.8, 2.36, 3.92, 5.5]) b.at({ x: -2.7, y: 0.3, rx: a }, () => b.box(0, 0.2, 0, 0.8, 0.75, 0.04, { bottom: true }));
  });
}
/** gebogener Gitterspiegel, Brennpunkt vorn (+z); Ursprung auf der Drehachse */
function reflector(b: Builder, half: number, tall: number, wood: boolean): void {
  const at = (u: number, v: number): V3 => [u, v, (u * u) / (half * 3.6) + ((v - tall * 0.1) ** 2) / (tall * 3) - 0.6];
  const line = (n: number, f: (t: number) => V3): V3[] => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  b.paint(wood ? 0x8a7a5c : 0x77796f, wood ? WOOD : STEEL);
  b.fine(() => {
    for (let k = 0; k <= 8; k++) b.tube(line(12, (t) => at(mix(-half, half, t), mix(-tall / 2, tall / 2, k / 8))), k % 8 ? 0.055 : 0.1, 5);
    for (let k = 0; k <= 12; k++) b.tube(line(5, (t) => at(mix(-half, half, k / 12), mix(-tall / 2, tall / 2, t))), k % 12 ? 0.05 : 0.1, 5);
  });
  // Rückgrat dahinter
  for (const v of [-tall * 0.24, tall * 0.26]) b.tube(line(8, (t) => { const p = at(mix(-half * 0.92, half * 0.92, t), v); return [p[0], p[1], p[2] - 1.1]; }), 0.13, 6);
  for (let k = 0; k <= 8; k++) {
    const u = mix(-half * 0.92, half * 0.92, k / 8);
    for (const v of [-tall * 0.24, tall * 0.26]) {
      const p = at(u, v);
      b.cyl([p[0], p[1], p[2] - 1.1], p, 0.06, 0.06, 5, 0);
    }
    const [lo, hi] = [at(u, -tall * 0.24), at(u, tall * 0.26)];
    b.cyl([lo[0], lo[1], lo[2] - 1.1], [hi[0], hi[1], hi[2] - 1.1], 0.06, 0.06, 5, 0);
  }
  b.paint(wood ? 0x7a6b50 : 0x50554b, wood ? WOOD : PAINTED).cyl([0, -tall / 2 - 1.6, 0], [0, tall * 0.3, -1.4], 0.42, 0.3, 14);
  if (wood) return;
  // Strahler auf einem Ausleger
  b.cyl([0, -tall / 2 - 0.9, 0.2], [0, -tall * 0.14, half * 0.74], 0.12, 0.1, 8);
  b.paint(0x35392f, PAINTED).soft(0, -tall * 0.16, half * 0.76, 1.3, 0.8, 0.8, 0.08, 1);
}
/** Trümmer eines Gebäudes: Mauerreste, Schutt, verbogene Träger */
function rubble(b: Builder, x0: number, x1: number, z0: number, z1: number, y: number, h: number, wood = false): void {
  const rnd = b.rnd;
  const stone = [0x4a4843, 0x3a3936, 0x5a5750, 0x2c2b29];
  const planks = [0x6b5c44, 0x4a3f30, 0x7a6b50, 0x2f2922];
  const pick = (): void => void b.paint((wood ? planks : stone)[Math.floor(rnd() * 4)]!, wood ? WOOD : { ...CONCRETE, wear: 1 });
  const side = (ax: number, az: number, bx: number, bz: number): void => {
    const n = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / 2.6));
    for (let i = 0; i < n; i++) {
      const tall = h * (0.1 + 0.75 * rnd() ** 1.7);
      if (wood && rnd() < 0.5) continue;
      pick();
      const [t0, t1] = [i / n, (i + 1) / n];
      const [ex, ez] = [Math.abs(bx - ax) > 0.1 ? 0 : 0.35, Math.abs(bx - ax) > 0.1 ? 0.35 : 0];
      const [px, pz, qx, qz] = [mix(ax, bx, t0), mix(az, bz, t0), mix(ax, bx, t1), mix(az, bz, t1)];
      b.box((px + qx) / 2, y - 0.2, (pz + qz) / 2, Math.abs(qx - px) + ex * 2, tall, Math.abs(qz - pz) + ez * 2);
    }
  };
  side(x0, z1, x1, z1);
  side(x1, z1, x1, z0);
  side(x1, z0, x0, z0);
  side(x0, z0, x0, z1);
  const area = (x1 - x0) * (z1 - z0);
  for (let i = 0; i < Math.min(90, 14 + area / 6); i++) {
    pick();
    const s = 0.5 + rnd() ** 2 * 2.6;
    const [u, v] = [rnd() * 1.24 - 0.12, rnd() * 1.24 - 0.12];
    const heap = Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 1.6) * h * 0.22;
    b.at({ x: mix(x0, x1, u), y: y + heap * rnd(), z: mix(z0, z1, v), rx: rnd() * 0.9, ry: rnd() * 6.3, rz: rnd() * 0.9 }, () => b.box(0, -s * 0.2, 0, s * (0.8 + rnd()), s * (wood ? 0.12 : 0.45), s * (0.6 + rnd() * 0.6), { bottom: true }));
  }
  b.paint(wood ? 0x54482f : 0x3b2d22, wood ? WOOD : { ...STEEL, rust: 1 });
  for (let i = 0; i < 6 + area / 60; i++) {
    const [px, pz, a] = [mix(x0, x1, rnd()), mix(z0, z1, rnd()), rnd() * 6.3];
    const l = 2 + rnd() * h * 0.9;
    b.cyl([px, y, pz], [px + Math.cos(a) * l * 0.7, y + l * (0.2 + rnd() * 0.7), pz + Math.sin(a) * l * 0.7], 0.12, 0.12, 6);
  }
}

// ───────────── Radarstellung ─────────────
function station(L: number, mock: number): Plan {
  const [stay, core, ruin] = [new Builder(11), new Builder(12), new Builder(13)];
  const lamps: Lamp[] = [];
  const spin = new Builder(14);
  reflector(spin, 9.4, 7, !!mock);
  if (mock) {
    // Bretter, Zeltplane und Leisten: von weitem gleich, von nahem leer
    core.paint(0x8b8a7e, WOOD);
    block(core, -11, 9, L, L + 6.2, -8, 6);
    core.paint(0x6e6350, WOOD);
    for (const x of [-9, -3, 3, 8]) core.cyl([x, L, -11.5], [x, L + 5.6, -8.1], 0.12, 0.12, 5);
    core.paint(0x77705c, WOOD).cyl([-1, L + 6.2, -1], [-1, L + 10.6, -1], 1.7, 1.2, 10);
    core.paint(0x646552, WOOD).box(22, L, 0, 7.6, 3.4, 3);
    core.box(22, L, -5.4, 7.6, 3.4, 3);
    core.addHit([18, L, -7], [26, L + 3.4, 1.6]);
    // Mast und Antenne wie beim echten
    core.addHit([-3.6, L + 6.4, -3.6], [1.6, L + 10.7, 1.6]);
    core.addHit([-7, L + 11, -4], [5, L + 19, 3.5]);
    core.paint(0x85806c, WOOD).cyl([-29, L + 2.1, 0], [-19, L + 2.1, 0], 1.9, 1.9, 12);
    core.addHit([-29, L, -1.9], [-19, L + 4, 1.9]);
    // die eine hat einen Zaun, die andere Lastwagen aus Kisten
    if (mock === 1) fence(stay, L, 34, -25, 25);
    else for (const [x, z, ry] of [[7, 13.5, 0.25], [-7, 15, -0.1]] as const) stay.at({ x, y: L, z, ry }, () => {
      stay.paint(0x5a5c48, WOOD).box(-1.2, 0, 0, 4.5, 3.2, 2.3);
      stay.box(2.3, 0, 0, 2.1, 2.5, 2.2);
    });
    stay.paint(0x6a6450, WOOD).box(mock === 1 ? -21 : 22, L, -17.5, 12, 2.7, 5.4);
    for (const x of [-22, 24]) {
      pit(stay, x, L, x < 0 ? 16 : 17, 3.4);
      stay.paint(0x5d5341, WOOD).box(x, L, 16.5, 1.5, 1.4, 1.5);
      stay.cyl([x, L + 1.5, 16.6], [x, L + 2.3, 20.4], 0.13, 0.1, 7);
    }
    rubble(ruin, -11, 9, -8, 6, L, 5, true);
    rubble(ruin, 18, 26, -7, 2, L, 2.6, true);
    return { stay, core, ruin, lamps, guns: [], spin: { build: spin, x: -1, y: L + 15.8, z: -1, speed: 0 }, hearts: [[-1, L + 3, 0]] };
  }
  fence(stay, L, 34, -25, 25);
  ruts(stay, L + 0.05, [[7, -44], [7, -27], [13, -17], [16, -4], [14, 10], [5, 19.5], [-10, 22], [-26, 22], [-31.5, 12], [-31.5, -8], [-22, -11.5], [-4, -12], [6, -20], [7, -36]]);
  ruts(stay, L + 0.045, [[5, -46], [6, -26], [15.5, -11], [15, 12], [7, 13.5]]);
  hut(stay, { x: -21, y: L, z: -17 }, 13, 3, 0x5d6253);
  hut(stay, { x: 22, y: L, z: -18 }, 11, 2.8, 0x5d6253);
  truck(stay, 8, L, 13, 0.3);
  truck(stay, -6, L, 15.5, -0.1, 0x55594a);
  truck(stay, 12, L, -13, 1.4);
  launcher(stay, 0, L, -19);
  // Kabel über den Hof und Fässer
  stay.paint(0x1c1d1b, { rough: 0.9 });
  for (const k of [0, 0.5, 1]) stay.tube([[18, L + 0.12, k * 1.4 - 2], [14, L + 0.1, 1 + k], [9.4, L + 0.14, 1.4 + k * 0.6]], 0.09, 6);
  for (let i = 0; i < 9; i++) stay.paint([0x5e3b2c, 0x4b5040, 0x3c4a50][i % 3]!, PAINTED).cyl([-15.5 + (i % 5) * 0.75, L, 8.5 + Math.floor(i / 5) * 0.8], [-15.5 + (i % 5) * 0.75, L + 0.92, 8.5 + Math.floor(i / 5) * 0.8], 0.3, 0.3, 12);
  // Betriebsgebäude
  core.paint(GRAY, CONCRETE);
  block(core, -11, 9, L, L + 6.2, -8, 6, { in: 0.25, win: [[strip(1.1, 2.2), strip(4, 5)], strip(4, 5), undefined, strip(4, 5)] });
  core.paint(0x5b5a53, CONCRETE);
  slab(core, -11, 9, L + 6.2, -8, 6, 0.35, 0.45);
  door(core, 6.6, L + 0.05, 5.86, 0, 0x3f4438);
  for (const [x, z] of [[-8.5, 3], [6, -5], [6.5, 2.5]] as const) vent(core, x, L + 6.6, z, 0.34, 1);
  whip(core, -10, L + 6.6, -6.5, 8, 0.05);
  whip(core, 8, L + 6.6, -6.5, 6.5, -0.05);
  rail(core, [[-11, L + 6.65, 6], [9, L + 6.65, 6], [9, L + 6.65, -8]], {});
  // Drehstand
  core.paint(0x5d6253, PAINTED).cyl([-1, L + 6.5, -1], [-1, L + 8.9, -1], 3, 2.6, 28);
  core.paint(0x44493c, STEEL).cyl([-1, L + 8.9, -1], [-1, L + 10.7, -1], 1.5, 1.15, 24);
  core.addHit([-3.6, L + 6.4, -3.6], [1.6, L + 10.7, 1.6]);
  core.addHit([-7, L + 11, -4], [5, L + 19, 3.5]);
  // schmaler Höhenfinder daneben
  core.at({ x: -7.6, y: L + 8.2, z: -4.6, ry: 0.5, rx: -0.25 }, () => {
    core.paint(0x6f7166, STEEL);
    core.fine(() => { for (let k = -3; k <= 3; k++) core.tube([-1, -0.5, 0, 0.5, 1].map((t): V3 => [k * 0.34, t * 3, t * t * 0.9]), 0.05, 5); });
    core.cyl([0, -1.8, -0.4], [0, 1.4, -0.3], 0.16, 0.12, 8);
  });
  genset(core, 22, L, 0);
  genset(core, 22, L, -5.4);
  // liegender Treibstofftank auf Böcken
  core.paint(0x7b7c70, { rough: 0.55, metal: 0.15, wear: 1, panel: 0.6, rust: 0.5 }).cyl([-29, L + 2.5, 0], [-19, L + 2.5, 0], 1.9, 1.9, 28);
  core.paint(0x5b5a53, CONCRETE);
  for (const x of [-27, -21]) core.box(x, L, 0, 0.7, 1.2, 3.2);
  core.addShade([-29, L + 0.6, -1.6], [-19, L + 4.4, 1.6]);
  core.addHit([-29, L + 0.4, -1.9], [-19, L + 4.4, 1.9]);
  const guns = [[-22, 16], [24, 17]].map(([x, z]) => {
    pit(stay, x!, L, z!, 3.4);
    stay.addHit([x! - 2.2, L, z! - 2.2], [x! + 2.2, L + 3.6, z! + 2.2]);
    return pointGun({ x: x!, y: L + 0.4, z: z!, ry: -Math.PI / 2, s: 1.6 }, 0x555a49);
  });
  lamps.push({ x: -1, y: L + 20, z: -1, color: RED, size: 1.6 }, { x: 6.6, y: L + 2.9, z: 6.4, color: WARM, size: 1.6 }, { x: -34, y: L + 3, z: 25, color: WARM, size: 1.4 }, { x: 34, y: L + 3, z: 25, color: WARM, size: 1.4 }, { x: 22, y: L + 3.8, z: 2, color: WARM, size: 1.2 });
  rubble(ruin, -11, 9, -8, 6, L, 5.4);
  rubble(ruin, 18, 26, -7, 1.6, L, 2.2);
  rubble(ruin, -29, -19, -2, 2, L, 1.4);
  return { stay, core, ruin, lamps, guns, spin: { build: spin, x: -1, y: L + 15.8, z: -1, speed: 0.75 }, hearts: [[-1, L + 4, 0], [22, L + 2, -2], [-24, L + 2, 0]] };
}

// ───────────── Bunker ─────────────
export function net(b: Builder, x: number, y: number, z: number, w: number, d: number, h: number): void {
  const rows = 7;
  const cols = 9;
  b.paint(0x474b36, { rough: 1, wear: 1, panel: 0.2 });
  const at = (i: number, j: number): V3 => {
    const [u, v] = [i / cols, j / rows];
    const edge = Math.min(u, 1 - u, v, 1 - v);
    return [x + (u - 0.5) * w, y + h * smooth(0, 0.24, edge) * (0.86 + 0.14 * Math.sin(u * 14 + v * 9)), z + (v - 0.5) * d];
  };
  b.surface(Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => at(i, rows - j))));
  b.addShade([x - w * 0.35, y, z - d * 0.35], [x + w * 0.35, y + h * 0.8, z + d * 0.35]);
}
function bunker(L: number, mock: number): Plan {
  const [stay, core, ruin] = [new Builder(21), new Builder(22), new Builder(23)];
  const lamps: Lamp[] = [];
  const shape = (look: Look, color: number): void => {
    core.paint(color, look);
    block(core, -17, 15, L, L + 8.4, -12, 11, { in: 2.2, win: mock ? [] : [{ y0: 4.6, y1: 5.7, w: 5.4, gap: 2.8, margin: 4, inset: 1 }, { y0: 4.6, y1: 5.6, w: 4, gap: 3, margin: 5, inset: 1 }] });
    slab(core, -14.8, 12.8, L + 8.4, -9.8, 8.8, 0.7, 1.7);
    core.addHit([-15.4, L + 8.4, -10.4], [13.4, L + 10.1, 9.4]);
  };
  if (mock) {
    shape(WOOD, 0x8a877a);
    core.paint(DARK, WOOD);
    for (const x of [-9.5, -1, 7.5]) core.at({ x, y: L + 4.5, z: 9.8, rx: -0.26 }, () => core.box(0, 0, 0, 5.2, 1, 0.12, { bottom: true }));
    core.paint(0x6e6350, WOOD);
    for (const x of [-12, -4, 4, 11]) core.cyl([x, L, -16], [x, L + 6, -10.4], 0.13, 0.13, 5);
    core.paint(0x7a7768, WOOD).cyl([-4, L + 10, 0], [-4, L + 12.2, 0], 2.4, 2.2, 14);
    core.paint(0x646552, WOOD).box(20.4, L, 0, 5, 3.4, 8);
    core.addHit([17.9, L, -4], [22.9, L + 3.4, 4]);
    if (mock === 1) net(stay, 30, L, -4, 13, 11, 3.6);
    else {
      core.paint(0x7a7768, WOOD).box(-21, L, -3, 6, 3.6, 7.6);
      core.at({ z: -4 }, () => lattice(core, 9, L + 10, L + 24, 1.1, 0.35, 0x7a6b50, 4));
    }
    for (const x of [-21, 20]) {
      pit(stay, x, L, 17, 3.6);
      stay.paint(0x5d5341, WOOD).box(x, L, 17, 1.8, 1.5, 1.8);
      stay.cyl([x, L + 1.6, 17], [x, L + 2.6, x < 0 ? 20.6 : 24], 0.16, 0.11, 7);
    }
    rubble(ruin, -17, 15, -12, 11, L, 6, true);
    return { stay, core, ruin, lamps, guns: [], hearts: [[-1, L + 4, 0]] };
  }
  shape({ ...CONCRETE, panel: 0.55 }, 0x7d7b71);
  // Erde angeschüttet
  stay.paint(EARTH, { rough: 1, wear: 1 });
  stay.prism([[-24, -11], [22, -11], [28, -30], [-30, -30]], L - 0.5, L + 6.4, { top: [[-15, -11.5], [13, -11.5], [12, -15], [-14, -15]], rows: 3, cols: 8 });
  // Schartenbänke, Beobachtungskuppel, Sehrohre, Mast
  core.paint(0x696760, CONCRETE);
  for (const x of [-9.2, -1, 7.2]) core.at({ x, y: L + 3.7, z: 10.1, rx: -0.26 }, () => core.box(0, 0, 0, 6.6, 0.5, 0.9, { bottom: true }));
  core.paint(0x5a5c50, { ...STEEL, rust: 0.4 }).cyl([-4, L + 10, 0], [-4, L + 11.7, 0], 2.7, 2.5, 26);
  core.ball([-4, L + 11.7, 0], 2.5, 1.1, 2.5, 26, 5, 90, 180);
  core.addHit([-6.6, L + 10, -2.6], [-1.4, L + 12.8, 2.6]);
  core.glass(0.25);
  for (let i = 0; i < 7; i++) core.at({ x: -4, y: L + 10.9, z: 0, ry: -0.9 + i * 0.3 }, () => core.box(0, 0, 2.6, 0.55, 0.26, 0.1));
  core.paint(0x44493c, STEEL);
  for (const x of [1.2, 2.6]) core.cyl([x, L + 10, 3], [x, L + 12.6, 3], 0.12, 0.12, 10);
  core.at({ z: -4 }, () => lattice(core, 9, L + 10, L + 27, 1.1, 0.35, 0x5b5f55, 7));
  core.at({ z: -4 }, () => { for (const k of [18, 22, 26]) core.fine(() => core.cyl([7.4, L + k, 0], [10.6, L + k, 0], 0.05, 0.05, 6)); });
  whip(core, -12, L + 10, -6, 9, 0.06);
  whip(core, 4, L + 10, -7, 7, -0.05);
  for (const [x, z] of [[-11, 4], [7, 5], [10.5, 1]] as const) vent(core, x, L + 10.1, z, 0.42, 1.1, 0x5f6258);
  // Eingang mit Flügelmauern
  core.paint(GRAY, CONCRETE).box(15.8, L, 6.4, 2.4, 3.6, 0.6);
  core.box(15.8, L, 1.4, 2.4, 3.6, 0.6);
  core.paint(0x4a5040, { ...PAINTED, rust: 0.6 }).box(15.2, L, 3.9, 0.3, 3, 3.6);
  // Kraftwerk und Munition, halb eingegraben
  core.paint(0x74726a, CONCRETE);
  block(core, 17.8, 23, L, L + 3.4, -6, 0, { in: 0.4 });
  louvre(core, 20.4, L + 0.9, -0.16, 0, 3, 1.6);
  core.paint(0x34302b, { ...STEEL, rust: 0.7 }).cyl([21.6, L + 3.3, -4], [21.6, L + 5.6, -4], 0.24, 0.24, 10);
  core.paint(0x74726a, CONCRETE);
  block(core, -24, -18, L, L + 3.8, -7, 1, { in: 0.7 });
  core.paint(0x3d3f36, { ...PAINTED, rust: 0.5 }).box(-21, L, 0.7, 2.6, 2.4, 0.3);
  ruts(stay, L + 0.05, [[44, -30], [38, -14], [33, 2], [29, 9], [27.5, 18], [18, 25.5], [-10, 26.5], [-26, 23], [-28, 8], [-29, -4]]);
  ruts(stay, L + 0.045, [[42, -32], [36, -10], [30, -4]]);
  truck(stay, 30.5, L, -4, 0.15);
  net(stay, 30, L, -4, 13, 11, 4.4);
  truck(stay, 27, L, 9, -1.2, 0x55594a);
  hut(stay, { x: -31, y: L, z: -12, ry: 0.5 }, 12, 2.9, 0x5d6253);
  // Panzersperren am Hang
  stay.paint(0x77756c, CONCRETE);
  for (let i = 0; i < 15; i++) stay.prism([[-32 + i * 4.6 - 0.9, 30.9], [-32 + i * 4.6 + 0.9, 30.9], [-32 + i * 4.6 + 0.9, 29.1], [-32 + i * 4.6 - 0.9, 29.1]], L - 1, L + 1.1, { top: [[-32 + i * 4.6 - 0.25, 30.25], [-32 + i * 4.6 + 0.25, 30.25], [-32 + i * 4.6 + 0.25, 29.75], [-32 + i * 4.6 - 0.25, 29.75]] });
  const guns: Turret[] = [];
  pit(stay, 20, L, 17, 4.6);
  stay.addHit([17, L, 14], [23, L + 4, 20]);
  guns.push(gun(stay, { x: 20, y: L + 0.4, z: 17, ry: -Math.PI / 2, s: 1.2 }, 0x555a49, 5.5));
  for (const [x, z] of [[-21, 17], [-2, 21]] as const) {
    pit(stay, x, L, z, 3.4);
    stay.addHit([x - 2.2, L, z - 2.2], [x + 2.2, L + 3.6, z + 2.2]);
    guns.push(pointGun({ x, y: L + 0.4, z, ry: -Math.PI / 2, s: 1.6 }, 0x555a49));
  }
  lamps.push({ x: 9, y: L + 27.4, z: -4, color: RED, size: 1.6 }, { x: 16, y: L + 3.8, z: 3.9, color: WARM, size: 1.6 }, { x: 20.4, y: L + 3.7, z: 0.4, color: WARM, size: 1.1 });
  rubble(ruin, -16, 14, -11, 10, L, 8);
  rubble(ruin, 18, 23, -6, 0, L, 2.4);
  rubble(ruin, -24, -18, -7, 1, L, 2.6);
  return { stay, core, ruin, lamps, guns, hearts: [[-1, L + 5, 0], [-21, L + 2, -3], [20.5, L + 2, -3], [6, L + 7, 3]] };
}

// ───────────── Marinebasis ─────────────
/** Lagerhaus mit Satteldach und Toren */
function shed(b: Builder, x0: number, x1: number, z0: number, z1: number, y: number, h: number, wall: number): void {
  b.paint(wall, { ...PAINTED, panel: 0.9, rust: 0.4 });
  block(b, x0, x1, y, y + h, z0, z1, { win: [strip(h - 2.2, h - 1.1, 1.8, 1.4, 0.2)] });
  const mid = (z0 + z1) / 2;
  const top = y + h + (z1 - z0) * 0.19;
  b.paint(0x4a4d4a, { ...PAINTED, panel: 0.7, rust: 0.5 });
  b.quad([x0 - 0.6, y + h - 0.1, z1 + 0.7], [x1 + 0.6, y + h - 0.1, z1 + 0.7], [x1 + 0.6, top, mid], [x0 - 0.6, top, mid], 8, 3);
  b.quad([x1 + 0.6, y + h - 0.1, z0 - 0.7], [x0 - 0.6, y + h - 0.1, z0 - 0.7], [x0 - 0.6, top, mid], [x1 + 0.6, top, mid], 8, 3);
  b.paint(wall, PAINTED);
  b.fan([[x1, y + h, z1], [x1, y + h, z0], [x1, top - 0.1, mid]], [1, 0, 0]);
  b.fan([[x0, y + h, z0], [x0, y + h, z1], [x0, top - 0.1, mid]], [-1, 0, 0]);
  b.paint(0x3c4038, { ...PAINTED, panel: 0.6 });
  const n = Math.max(1, Math.floor((x1 - x0) / 13));
  for (let i = 0; i < n; i++) b.box(mix(x0, x1, (i + 0.5) / n), y, z1 + 0.06, 5.4, 5.2, 0.16);
}
/** Portalkran am Kai, Ausleger zum Wasser */
function portal(b: Builder, x: number, y: number, z: number, turn: number): void {
  b.at({ x, y, z }, () => {
    b.paint(0x5f665f, { ...PAINTED, rust: 0.5 });
    for (const px of [-4, 4]) for (const pz of [-3.4, 3.4]) b.cyl([px, 0, pz], [px * 0.7, 11, pz * 0.8], 0.42, 0.34, 10);
    b.box(0, 10.6, 0, 7.4, 1.2, 7, { bottom: true });
    b.at({ y: 11.8, ry: turn }, () => {
      b.paint(0x6d7269, PAINTED).cyl([0, 0, 0], [0, 1, 0], 2, 2, 20);
      b.soft(-1.4, 1, 0, 7, 4, 4.4, 0.15, 1);
      b.glass(0.2).box(2.14, 2.6, 1.1, 0.06, 1.5, 1.8);
      b.paint(0x5f665f, { ...PAINTED, rust: 0.5 });
      const tip: V3 = [24, 20, 0];
      for (const s of [-1, 1]) {
        b.cyl([1.8, 2, s * 1.1], [tip[0], tip[1], s * 0.25], 0.18, 0.12, 7);
        b.cyl([0, 5, s * 0.9], [-0.5, 12, 0], 0.16, 0.14, 7);
      }
      b.cyl([1, 4.6, 0], [tip[0], tip[1] + 0.6, 0], 0.14, 0.1, 7);
      for (let k = 1; k < 9; k++) {
        const t = k / 9;
        b.cyl([mix(1.8, 24, t), mix(2, 20, t), mix(1.1, 0.25, t)], [mix(1, 24, t), mix(4.6, 20.6, t), 0], 0.07, 0.07, 5, 0);
        b.cyl([mix(1.8, 24, t), mix(2, 20, t), -mix(1.1, 0.25, t)], [mix(1, 24, t), mix(4.6, 20.6, t), 0], 0.07, 0.07, 5, 0);
      }
      b.fine(() => {
        b.cyl([-0.5, 12, 0], tip, 0.04, 0.04, 4, 0);
        b.cyl(tip, [tip[0], 3, 0], 0.035, 0.035, 4, 0);
      });
      b.paint(0x2c2f2b, STEEL).box(tip[0], 2, 0, 0.7, 1, 0.5, { bottom: true });
    });
  });
}
function base(L: number): Plan {
  const [stay, core, ruin] = [new Builder(31), new Builder(32), new Builder(33)];
  const lamps: Lamp[] = [];
  // Kaimauer mit Pfählen, Gleise, Poller
  stay.paint(0x6e6c64, { ...CONCRETE, panel: 0.6 }).box(0, -12, 49.5, 376, 12 + L + 0.12, 10);
  stay.paint(0x7a7870, { ...CONCRETE, panel: 0.8 }).box(0, L, 15, 376, 0.1, 60);
  stay.paint(0x35302a, { ...PAINTED, rust: 0.8 });
  for (let x = -184; x <= 184; x += 8) stay.cyl([x, -6, 55], [x, L + 0.4, 55], 0.5, 0.5, 8);
  stay.paint(0x3c3d3a, { ...STEEL, rust: 0.6 });
  for (const z of [38, 40.4, 48, 50.4]) stay.box(0, L + 0.1, z, 372, 0.14, 0.16);
  for (let x = -176; x <= 176; x += 16) stay.soft(x, L + 0.1, 53.4, 0.9, 0.8, 0.9, 0.2, 1);
  for (const [x, turn] of [[-68, 0.6], [8, -1.2], [66, -2]] as const) portal(stay, x, L + 0.1, 45, turn);
  // Kisten, Lastwagen, Lichtmasten
  const rnd = random(77);
  for (let i = 0; i < 34; i++) {
    const [x, z] = [-150 + rnd() * 300, 21 + rnd() * 12];
    if (Math.abs(x - 32) < 7 || Math.abs(x + 36) < 7) continue;
    stay.paint([0x6b5c44, 0x4b5040, 0x5a5f58, 0x57402f][Math.floor(rnd() * 4)]!, { ...PAINTED, panel: 0.5 }).box(x, L + 0.1, z, 2.4 + rnd() * 3.6, 1.6 + rnd() * 1.6, 2.4, { shade: true });
  }
  for (const [x, z, ry] of [[-86, 17, 0.1], [36, 30, 1.5], [72, 24, 0], [-12, 28, 3.1], [124, 18, 0.4]] as const) truck(stay, x, L + 0.1, z, ry, x > 0 ? OLIVE : 0x55594a);
  for (const x of [-140, -56, 38, 122]) {
    stay.at({ z: 33 }, () => lattice(stay, x, L, L + 20, 0.8, 0.4, 0x5b5f55, 8));
    stay.paint(0x30332f, STEEL).box(x, L + 20, 33, 3.4, 1.2, 0.6, { bottom: true });
    lamps.push({ x: x - 1, y: L + 20.6, z: 33.6, color: WARM, size: 3 }, { x: x + 1, y: L + 20.6, z: 33.6, color: WARM, size: 3 });
  }
  launcher(stay, 14, L, -26);
  launcher(stay, 20, L, -26);
  // Lagerhäuser
  shed(core, -80, -32, -14, 12, L, 10, 0x68695f);
  shed(core, -20, 28, -14, 12, L, 10, 0x6f6a5c);
  // Hafenkommando mit Turm
  core.paint(GRAY, CONCRETE);
  const floors = [strip(1.1, 2.6, 1.4, 1.2, 0.45), strip(4.9, 6.4, 1.4, 1.2, 0.35), strip(8.6, 10.1, 1.4, 1.2, 0.3)];
  block(core, 44, 68, L, L + 12, -12, 10, { win: [floors, floors, undefined, floors] });
  core.paint(0x5b5a53, CONCRETE);
  slab(core, 44, 68, L + 12, -12, 10, 0.4, 0.5);
  core.paint(GRAY, CONCRETE);
  block(core, 52, 60, L + 12.4, L + 21, -4, 4);
  core.paint(0x5b5a53, CONCRETE);
  slab(core, 51, 61, L + 21, -5, 5, 0.3, 0.4);
  core.paint(0x5d6253, PAINTED);
  block(core, 51.4, 60.6, L + 21.4, L + 24.6, -4.6, 4.6, { win: [strip(0.8, 2.6, 1.5, 0.2, 0.6), strip(0.8, 2.6, 1.5, 0.2, 0.6), undefined, strip(0.8, 2.6, 1.5, 0.2, 0.6)] });
  slab(core, 51.4, 60.6, L + 24.6, -4.6, 4.6, 0.5, 0.4);
  core.at({ z: 0 }, () => lattice(core, 56, L + 25, L + 34, 0.7, 0.2, 0x5b5f55, 4));
  whip(core, 46, L + 12.5, -9, 9, 0.05);
  whip(core, 66, L + 12.5, -9, 9, -0.05);
  lamps.push({ x: 56, y: L + 34.4, z: 0, color: RED, size: 2 });
  // Kraftwerk mit zwei Schloten
  core.paint(0x716152, { ...CONCRETE, panel: 0.7 });
  block(core, 82, 110, L, L + 13, -14, 8, { win: [strip(3, 9.5, 1.6, 2, 0.25), strip(3, 9.5, 1.6, 2, 0.25)] });
  core.paint(0x4a4d4a, PAINTED);
  slab(core, 82, 110, L + 13, -14, 8, 0.4, 0.5);
  core.paint(0x6b5a4c, CONCRETE);
  for (const x of [90, 102]) {
    core.cyl([x, L + 13, -6], [x, L + 33, -6], 2.1, 1.5, 24);
    core.addHit([x - 1.7, L + 13, -7.7], [x + 1.7, L + 33, -4.3]);
  }
  // Tanklager hinter einer Mauer
  core.paint(0x74726a, CONCRETE);
  for (const z of [-17, 13]) core.box(-108, L, z, 38, 1.6, 0.6, { shade: true });
  for (const x of [-127, -89]) core.box(x, L, -2, 0.6, 1.6, 30, { shade: true });
  for (const x of [-117, -99]) for (const z of [-9.5, 5.5]) tank(core, x, L, z, 6.6, 9.5);
  core.paint(0x6f7166, STEEL).tube([[-108, L + 0.6, 13], [-108, L + 0.6, 30], [-60, L + 0.6, 30], [-56, L + 0.6, 44]], 0.22, 8);
  const guns: Turret[] = [];
  for (const x of [104, -108]) {
    pit(stay, x, L, 40, 4.6);
    stay.addHit([x - 3, L, 37], [x + 3, L + 4, 43]);
    guns.push(gun(stay, { x, y: L + 0.4, z: 40, ry: -Math.PI / 2, s: 1.2 }, 0x555a49, 5.5));
  }
  for (const x of [32, -36]) {
    pit(stay, x, L, 42, 3.4);
    stay.addHit([x - 2.2, L, 39.8], [x + 2.2, L + 3.6, 44.2]);
    guns.push(pointGun({ x, y: L + 0.4, z: 42, ry: -Math.PI / 2, s: 1.6 }, 0x555a49));
  }
  for (const [x0, x1, z0, z1, h] of [[-80, -32, -14, 12, 8], [-20, 28, -14, 12, 8], [44, 68, -12, 10, 10], [82, 110, -14, 8, 10], [-124, -92, -16, 12, 3]] as const) rubble(ruin, x0, x1, z0, z1, L, h);
  return { stay, core, ruin, lamps, guns, hearts: [[-108, L + 6, -2], [-56, L + 6, 0], [4, L + 6, 0], [56, L + 8, 0], [96, L + 7, -3]] };
}

const PLANS: Record<LandId, (level: number, mock: number) => Plan> = { station, bunker, base };
interface Fire { emitter: Emitter; base: number; born: number; until: number }
/** so lange dauert der Einsturz, in s */
const FALL = 7;
const tmp = new Vector3();

/** mock = 0 echt, 1 und 2 zwei verschieden sorgfältige Attrappen */
export function createFort(id: LandId, mock: 0 | 1 | 2 = 0): Fort {
  const def = shipById(id);
  const L = levelOf(id);
  const plan = PLANS[id](L, mock);
  const mats = createShipMaterials({ bottom: 0x6b675d, bootTop: -60, frame: 6, tear: 1 });
  const { uniforms } = mats;
  warmth(id, uniforms.uWarm.value, !!mock);
  const { material } = mats.halves[0];
  const group = new Group();
  const owned: BufferGeometry[] = [];
  const mesh = (b: Builder, shade = true): Mesh => {
    if (shade) b.bakeShade((_x, y) => Math.max(0, y - L), 3);
    const g = b.build();
    owned.push(g);
    const m = new Mesh(g, material);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const core = mesh(plan.core);
  const ruin = mesh(plan.ruin);
  ruin.visible = false;
  group.add(mesh(plan.stay), core, ruin);
  const height = core.geometry.boundingBox?.max.y ?? (core.geometry.computeBoundingBox(), core.geometry.boundingBox!.max.y);
  const lamps = createLamps(plan.lamps, uniforms.uPower);
  group.add(lamps);
  const spinner = plan.spin ? mesh(plan.spin.build, false) : null;
  if (spinner && plan.spin) {
    spinner.position.set(plan.spin.x, plan.spin.y, plan.spin.z);
    spinner.rotation.y = mock ? 0.7 : 0;
    group.add(spinner);
  }
  const turrets = mountGuns(plan.guns, group, (part) => mesh(part));
  const boxes = [...plan.core.hits, ...plan.stay.hits];
  const fires: Fire[] = [];
  const blasts: { at: number; local: V3; size: number }[] = [];
  const rnd = random(def.length * 17 + 3);
  const born = [-99, -99, -99, -99];
  let hits = 0;
  let now = 0;
  let down = -1;
  let turning = 0;
  let live = !mock;

  const burn = (fx: Fx, kind: 'fire' | 'smoke', size: number, base: number, local: V3, until = Infinity): void => {
    const emitter = fx.emitter(kind, size);
    emitter.strength = 0;
    group.localToWorld(emitter.position.set(...local));
    fires.push({ emitter, base, born: now, until });
  };
  return {
    group, boxes, height,
    place(x, z) {
      group.position.set(x, 0, z);
      group.updateMatrixWorld(true);
    },
    hit(local, power, fx) {
      const slot = hits++ % MAX_HITS;
      const strength = clamp(power, 0, 1);
      const radius = 2.4 + 3 * strength;
      uniforms.uHits.value[slot]!.set(local.x, local.y, local.z, radius);
      uniforms.uHeat.value.setComponent(slot, 1);
      born[slot] = now;
      if (mock) return burn(fx, 'smoke', 2, 0.6, [local.x, local.y, local.z], now + 9);
      burn(fx, 'fire', 2 + 1.6 * strength, 0.7 + 0.5 * strength, [local.x, local.y, local.z + 0.5]);
      burn(fx, 'smoke', 3 + 2.4 * strength, 0.7 + 0.5 * strength, [local.x, local.y + 1, local.z]);
    },
    sink(local, fx) {
      if (down >= 0) return;
      down = 0;
      live = false;
      const at = group.localToWorld(tmp.copy(local));
      fx.debris(at, mock ? 40 : 34, mock ? 0.5 : 1.1, mock ? 18 : 26);
      if (!mock) fx.sparks(at, 60, 26);
      const [near, ...others] = [...plan.hearts].sort((a, b) => Math.hypot(a[0] - local.x, a[2] - local.z) - Math.hypot(b[0] - local.x, b[2] - local.z));
      // vom Treffer aus springt es auf die übrigen Gebäude über
      if (!mock) blasts.push({ at: 0.35, local: near!, size: 13 }, ...others.map((p, i) => ({ at: 0.95 + i * 0.62 + rnd() * 0.3, local: p, size: (10 + rnd() * 6) * (def.length > 100 ? 1.6 : 1) })));
      for (const p of plan.hearts) {
        if (mock) {
          burn(fx, 'smoke', 3, 0.7, p, now + 14);
          continue;
        }
        burn(fx, 'fire', 4.2, 1.1, [p[0], L + 1.2, p[2]]);
        burn(fx, 'smoke', 6.4, 1.1, [p[0], L + 3.4, p[2]]);
      }
    },
    stop() { live = false; },
    aimGun: (i, aim, lift) => turrets[i]?.aim(aim, lift),
    muzzle: (i, out) => turrets[i]?.muzzle(out) ?? out,
    get sunk() { return down < 0 ? 0 : Math.min(1, down / FALL); },
    update(time, dt, fx) {
      const step = clamp(dt, 0, 0.25);
      now += step;
      uniforms.uTime.value = time % 1000;
      for (let i = 0; i < MAX_HITS; i++) {
        const age = now - born[i]!;
        uniforms.uHeat.value.setComponent(i, age > 90 ? 0 : 0.32 + 0.68 * Math.exp(-age / 4));
      }
      if (!live && uniforms.uPower.value > 0) uniforms.uPower.value = Math.max(0, uniforms.uPower.value - step * 1.6);
      if (spinner && plan.spin && down < 0) {
        turning += ((live ? plan.spin.speed : 0) - turning) * (1 - Math.exp(-step * 0.8));
        spinner.rotation.y += turning * step;
      }
      if (down >= 0) {
        down += step;
        if (down > 0.12 && core.visible) {
          core.visible = false;
          ruin.visible = true;
          lamps.visible = false;
        }
        if (spinner && plan.spin) {
          // Der Spiegel kippt nach vorn und schlägt auf
          const t = Math.min(1, (Math.max(0, down - 0.25) / 1.9) ** 2);
          spinner.rotation.x = t * 1.42;
          spinner.position.set(plan.spin.x + t * 2.5, mix(plan.spin.y, L + 2.6, t), plan.spin.z + t * 7.5);
        }
        while (blasts.length && blasts[0]!.at <= down) {
          const e = blasts.shift()!;
          group.localToWorld(tmp.set(...e.local));
          fx.explosion(tmp, e.size, { brief: true });
          fx.debris(tmp, 16, 0.9, 22);
          fx.sparks(tmp, 30, 20);
        }
      }
      for (let i = fires.length - 1; i >= 0; i--) {
        const f = fires[i]!;
        const fade = Math.min(1, Math.max(0, (f.until - now) / 3));
        f.emitter.strength = f.base * Math.min(1, (now - f.born) / 0.5) * fade;
        if (fade > 0) continue;
        f.emitter.stop();
        fires.splice(i, 1);
      }
    },
    dispose() {
      for (const f of fires) f.emitter.stop();
      fires.length = 0;
      for (const g of owned) g.dispose();
      lamps.geometry.dispose();
      (lamps.material as { dispose(): void }).dispose();
      mats.dispose();
      group.removeFromParent();
    }
  };
}
