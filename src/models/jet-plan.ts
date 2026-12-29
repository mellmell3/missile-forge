/** Gemeinsames Gerüst der Flugzeuge: Sammler, Knochen, übliche Fugenmuster und Lichter. */
import type { Glow } from './jet-glow.ts';
import type { Field, JetPaint, Sheet } from './jet-material.ts';
import { DARK, hingeOf, look, type Flap, type Mesher, type Plan, type Shape, type V } from './jet-kit.ts';

/** Drehpunkt in Rumpfkoordinaten (x, y, s) und Achse */
export interface Joint { at: V; axis: V }

export interface Build {
  skin: Mesher;
  glass: Mesher;
  glow: Glow;
  sheet: Sheet;
  joints: Joint[];
}
export interface JetDesign {
  length: number;
  span: number;
  /** Schwerpunkt: Abstand von der Nasenspitze */
  origin: number;
  /** x, y, s der Raketenoberseite */
  hardpoint: V;
  paint: JetPaint;
  /** Bordnummer am Bug, Kennung am Heck, Abschüsse unter der Kanzel: s, y der Mitte und Höhe */
  spots: Record<'number' | 'tail' | 'kills', V>;
  seed: number;
  /** Propeller: Gelenk und Drehzahl in rad/s bei vollem Schub */
  spin?: { joint: number; rate: number; /** zweiter Propeller */ also?: number };
  build(b: Build): void;
  /** Winkel der Knochen aus Rollen, Nicken (je -1…1) und Schacht (0…1) */
  pose(roll: number, pitch: number, bay: number, set: (joint: number, angle: number) => void, lift: (joint: number, y: number) => void): void;
}

/** Klappenachse einer Fläche, die um roll gekippt bei (x, y) sitzt; side -1 = gespiegelt */
export function flapJoint(plan: Plan, flap: Flap, x: number, y: number, roll: number, side: 1 | -1): Joint {
  const h = hingeOf(plan, flap);
  const [c, s] = [Math.cos(roll), Math.sin(roll)];
  const spin = (v: V): V => [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]];
  const a = spin(h.at);
  const d = spin(h.axis);
  return { at: [side * (a[0] + x), a[1] + y, a[2]], axis: [side * d[0], d[1], d[2]] };
}
/** Rumpf aus Sicht einer senkrechten Fläche (lokale +X = oben) */
export const upright = (b: Shape): Shape => ({ cy: () => 0, r: (c, sn, s) => b.r(-sn, c, s) });

/** Winkel um den Rumpf (0 = rechts, π/2 = oben) → Lage im Feld 0…1 */
export const around = (a: number): number => 0.75 + a / (2 * Math.PI);

/** Spanten und Längsnähte; longs = Winkel in Grad für beide Seiten */
export function hullSeams(f: Field, frames: readonly number[], longs: readonly (readonly [number, number, number])[], quilt = 0.1): void {
  const rings = [...longs.map(([deg]) => pair(deg)).flat(), 0, 1].sort((a, b) => a - b);
  f.quilt([f.s[0], ...frames, f.s[1]], rings, quilt);
  for (const s of frames) f.joint([[s, 0], [s, 1]], 0.6, 6);
  for (const [deg, s0, s1] of longs) {
    for (const t of pair(deg)) f.joint([[s0, t], [s1, t]], 0.5, 5);
  }
}
/** Beide Seiten eines Rumpfwinkels in Grad: rechts und links */
export const pair = (deg: number): readonly [number, number] => {
  const t = around((deg * Math.PI) / 180);
  const m = around(Math.PI - (deg * Math.PI) / 180);
  return [t, m > 1 ? m - 1 : m];
};

/** Fugen einer Tragfläche: Holme (Tiefe) und Rippen (Spannweite) samt Klappen */
export function wingSeams(f: Field, plan: Plan, spars: readonly number[], ribs: readonly number[], quilt = 0.1): void {
  const at = (x: number, c: number): readonly [number, number] => [plan.le(x) + (plan.te(x) - plan.le(x)) * c, x];
  const xs = Array.from({ length: 25 }, (_, i) => plan.from + ((plan.to - plan.from) * i) / 24);
  const [cs, bs] = [[0, ...spars, 1], [plan.from, ...ribs, plan.to]];
  for (let i = 0; i < cs.length - 1; i++) for (let j = 0; j < bs.length - 1; j++) {
    const k = (f.random() - 0.62) * 2 * quilt;
    f.tone([at(bs[j]!, cs[i]!), at(bs[j]!, cs[i + 1]!), at(bs[j + 1]!, cs[i + 1]!), at(bs[j + 1]!, cs[i]!)], k * (k > 0 ? 0.5 : 1));
  }
  for (const c of spars) f.joint(xs.map((x) => at(x, c)), 0.45, 5);
  for (const x of ribs) f.joint([at(x, 0.05), at(x, 0.97)], 0.42, 5);
  for (const q of plan.flaps ?? []) {
    f.seam([at(q.from, 1), at(q.from, q.hinge), at(q.to, q.hinge), at(q.to, 1)], 0.5, 1.6);
    // Klappenlager
    for (let i = 0; i < 3; i++) {
      const x = q.from + ((q.to - q.from) * (i + 0.5)) / 3;
      const [s] = at(x, q.hinge);
      f.hatch(s - 0.1, x - 0.05, s + 0.05, x + 0.05, 3, 0.6);
    }
  }
}

const LAMP_RED: V = [1, 0.03, 0.01];
const LAMP_GREEN: V = [0.02, 0.9, 0.2];
const LAMP_WHITE: V = [1, 0.86, 0.66];
/** Positionslichter: links rot, rechts grün, hinten weiss; kleine Glaskappe und Schein */
export function navLights(b: Build, tip: V, tail: V, size = 0.3): void {
  const cap = (at: V, c: V, r: number) => {
    b.skin.blob(at[0], at[1], at[2], r * 0.7, r * 0.7, r * 1.5, {
      look: { c, m: 0, r: 0.2, p: 0 }, each: (p) => { p.glow = -2.2; }
    }, 10);
    b.glow.lamp(at[0], at[1], at[2], c, size, 0.75);
  };
  cap(tip, LAMP_GREEN, 0.035);
  cap([-tip[0], tip[1], tip[2]], LAMP_RED, 0.035);
  cap(tail, LAMP_WHITE, 0.026);
}

/** Hutze oder Lufteinlass: kleiner Buckel mit dunkler Öffnung nach vorn */
export function scoop(m: Mesher, x: number, y: number, s: number, w: number, h: number, l: number, roll: number): void {
  m.place(x, y, s, roll, () => {
    const n = 12;
    const at = (i: number, t: number, k: number): V => {
      const a = (i / n) * Math.PI;
      const f = 1 - t ** 2.2;
      return [Math.cos(a) * w * 0.5 * k * (0.4 + 0.6 * f), Math.sin(a) ** 0.8 * h * k * f - 0.004, t * l - (1 - k) * 0.01];
    };
    m.grid(n, 6, (i, j) => at(i, j / 6, 1), { look: { c: [1, 1, 1], m: 0, r: 0.55, p: 1 }, edge: 0.1 });
    m.grid(n, 1, (i, j) => { const v = at(i, 0, j ? 1 : 0.8); return [v[0], v[1], 0.001 * (1 - j)]; }, { look: look(0x55595b, 0.6, 0.5) });
    m.grid(n, 1, (i, j) => { const v = at(i, 0, 0.8 * j); return [v[0], v[1], 0.05]; }, { look: DARK, ao: 0.3 });
  });
}
