/** Wiederkehrende Einzelteile in echter Grösse: Türen, Relings, Boote, Masten, Winden. */
import { Builder, mix, mix3, type P2, type Place, type V3, type WindowRow } from './ship-build.ts';
import type { Hull } from './ship-hull.ts';
import type { Turret } from './ship-types.ts';

export interface HouseSpec {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** halbe Breite unten */
  w: number;
  /** Einzug oben in Metern (negativ = Überhang) */
  front?: number;
  back?: number;
  side?: number;
  /** Eckabschnitt vorn und hinten: [längs, quer] */
  cutFront?: P2;
  cutBack?: P2;
  win?: { front?: WindowRow | readonly WindowRow[]; side?: WindowRow | readonly WindowRow[]; back?: WindowRow | readonly WindowRow[]; corner?: WindowRow };
  rows?: number;
  cols?: number;
  /** Farbe des Dachs */
  roof?: () => void;
  lip?: number;
  hit?: boolean;
  room?: boolean;
}

const plan = (x0: number, x1: number, w: number, f: P2, k: P2): P2[] => [
  [x0 + k[0], w], [x1 - f[0], w], [x1, w - f[1]], [x1, -(w - f[1])], [x1 - f[0], -w], [x0 + k[0], -w], [x0, -(w - k[1])], [x0, w - k[1]]
];

/** Aufbau mit schrägen Wänden, Fenstern und Dachkante */
export function house(b: Builder, h: HouseSpec, wall: () => void): void {
  const f: P2 = h.cutFront ?? [0, 0];
  const k: P2 = h.cutBack ?? [0, 0];
  const [sf, sb, ss] = [h.front ?? 0, h.back ?? 0, h.side ?? 0];
  const foot = plan(h.x0, h.x1, h.w, f, k);
  const top = plan(h.x0 + sb, h.x1 - sf, h.w - ss, f, k);
  wall();
  b.prism(foot, h.y0, h.y1, {
    top, cap: false, rows: h.rows ?? (h.y1 - h.y0 > 1.6 ? 3 : 1), cols: h.cols ?? Math.max(1, Math.round((h.x1 - h.x0) / 6)),
    windows: (i) => (i === 0 || i === 4 ? h.win?.side : i === 2 ? h.win?.front : i === 6 ? h.win?.back : i === 1 || i === 3 ? h.win?.corner : undefined)
  });
  const lip = h.lip ?? 0.07;
  let roofY = h.y1;
  if (lip > 0) {
    const e = plan(h.x0 + sb - lip, h.x1 - sf + lip, h.w - ss + lip, f, k);
    b.prism(e, h.y1 - 0.02, h.y1 + 0.1, { cap: false });
    b.fan(e.map((p): V3 => [p[0], h.y1 - 0.02, p[1]]).reverse(), [0, -1, 0]);
    roofY = h.y1 + 0.1;
    h.roof?.();
    cap(b, e, roofY);
  } else {
    h.roof?.();
    cap(b, top, roofY);
  }
  b.addShade([Math.min(h.x0, h.x0 + sb), h.y0, -Math.max(h.w, h.w - ss)], [Math.max(h.x1, h.x1 - sf), h.y1, Math.max(h.w, h.w - ss)]);
  if (h.room !== false) b.addRoom([h.x0 + 0.05, h.y0, -h.w + ss * 0.5 + 0.05], [h.x1 - 0.05, h.y1, h.w - ss * 0.5 - 0.05]);
  if (h.hit) b.addHit([h.x0 + Math.max(0, sb) * 0.4, h.y0, -h.w + ss * 0.4], [h.x1 - Math.max(0, sf) * 0.4, h.y1, h.w - ss * 0.4]);
}

/** Dachfläche in Streifen, damit die weichen Schatten der Aufbauten darauf sichtbar sind */
function cap(b: Builder, e: readonly P2[], y: number): void {
  const [x0, x1] = [Math.min(...e.map((p) => p[0])), Math.max(...e.map((p) => p[0]))];
  const w = Math.max(...e.map((p) => p[1]));
  const n = Math.max(1, Math.min(14, Math.round((x1 - x0) / 1.6)));
  const m = Math.max(1, Math.min(8, Math.round((w * 2) / 1.6)));
  // Randkurve quer: Breite an der Stelle x aus dem Umriss
  const half = (x: number): number => {
    const s = e.slice(0, 3);
    const back = e[7]!;
    if (x < s[0]![0]) return mix(back[1], w, (x - back[0]) / Math.max(1e-4, s[0]![0] - back[0]));
    if (x > s[1]![0]) return mix(w, s[2]![1], (x - s[1]![0]) / Math.max(1e-4, s[2]![0] - s[1]![0]));
    return w;
  };
  const xs = new Set<number>([x0, x1, e[0]![0], e[1]![0]]);
  for (let i = 1; i < n; i++) xs.add(mix(x0, x1, i / n));
  const line = [...xs].sort((p, q) => p - q);
  const rows: V3[][] = [];
  for (let j = 0; j <= m; j++) rows.push(line.map((x): V3 => [x, y, mix(half(x), -half(x), j / m)]));
  b.surface(rows, { uv: (p) => [p[0], p[2]] });
}

export const STEEL = { rough: 0.62, metal: 0.35, wear: 0.6, rust: 0.18 } as const;

/** Reling: Stützen und Drähte entlang einer Linie auf Deckshöhe */
export function rail(b: Builder, points: readonly V3[], o: { h?: number; step?: number; wires?: number; r?: number; color?: number } = {}): void {
  const h = o.h ?? 1.05;
  const r = o.r ?? 0.022;
  b.paint(o.color ?? 0x8b9194, { rough: 0.5, metal: 0.4, wear: 0.3 });
  b.fine(() => {
    for (let k = 1; k <= (o.wires ?? 3); k++) {
      const y = (h * k) / (o.wires ?? 3);
      const top = k === (o.wires ?? 3);
      b.tube(points.map((p): V3 => [p[0], p[1] + y, p[2]]), top ? r * 1.25 : r * 0.7, top ? 5 : 3, {});
    }
    for (let i = 0; i < points.length - 1; i++) {
      const [p, q] = [points[i]!, points[i + 1]!];
      const l = Math.hypot(q[0] - p[0], q[2] - p[2]);
      const n = Math.max(1, Math.round(l / (o.step ?? 1.6)));
      for (let k = i === 0 ? 0 : 1; k <= n; k++) {
        const c = mix3(p, q, k / n);
        b.cyl(c, [c[0], c[1] + h, c[2]], r, r, 4, 0);
      }
    }
  });
}

/** Reling entlang der Bordwand von s0 bis s1, beidseits */
export function hullRail(b: Builder, hull: Hull, s0: number, s1: number, o: { h?: number; step?: number; wires?: number; r?: number; in?: number; n?: number; y?: (s: number) => number } = {}): void {
  const n = o.n ?? Math.max(4, Math.round((s1 - s0) * hull.spec.length / 3.2));
  b.both(() => {
    const line: V3[] = [];
    for (let i = 0; i <= n; i++) {
      const s = mix(s0, s1, i / n);
      const y = o.y ? o.y(s) : hull.sheer(s);
      line.push([hull.x(s, y), y, Math.max(0, hull.half(s, y) - (o.in ?? 0.12))]);
    }
    rail(b, line, o);
  });
}

/** Scheuerleiste oder Wulst auf der Bordwand */
export function strake(b: Builder, hull: Hull, y: (s: number) => number, r: number, s0: number, s1: number, n = 36, seg = 6): void {
  b.both(() => {
    const line: V3[] = [];
    for (let i = 0; i <= n; i++) {
      const s = mix(s0, s1, i / n);
      line.push([hull.x(s, y(s)), y(s), hull.half(s, y(s)) + r * 0.25]);
    }
    b.tube(line, r, seg, { caps: true });
  });
}

/** Querwand an einer Decksstufe; dir = 1 schaut zum Bug, -1 zum Heck */
export function stepWall(b: Builder, hull: Hull, s: number, y0: number, y1: number, dir: 1 | -1, edge = 0.02): void {
  const n = Math.max(2, Math.ceil((y1 - y0) / 0.6));
  for (let j = 0; j < n; j++) {
    const [ya, yb] = [mix(y0, y1, j / n), mix(y0, y1, (j + 1) / n)];
    const [wa, wb] = [(hull.half(s, ya) - edge) * dir, (hull.half(s, yb) - edge) * dir];
    b.quad([hull.x(s, ya), ya, wa], [hull.x(s, ya), ya, -wa], [hull.x(s, yb), yb, -wb], [hull.x(s, yb), yb, wb], 6, 1);
  }
}

/** Tür, Front zeigt nach +Z des eigenen Raums */
export function door(b: Builder, x: number, y: number, z: number, ry: number, color: number): void {
  b.at({ x, y, z, ry }, () => {
    b.paint(0x24282a, { rough: 0.8 }).box(0, 0.12, 0.015, 0.94, 1.9, 0.05);
    b.paint(color, { rough: 0.55, wear: 0.7, rust: 0.35 }).soft(0, 0.2, 0.05, 0.78, 1.74, 0.09, 0.04, 1);
    b.fine(() => {
      b.paint(0x2a2d2e, { rough: 0.4, metal: 0.6 });
      b.cyl([0.26, 0.98, 0.1], [0.26, 1.26, 0.13], 0.018, 0.018, 4);
      for (const h of [0.45, 1.05, 1.65]) b.box(-0.4, h, 0.07, 0.07, 0.1, 0.08);
    });
  });
}

/** Rettungsinsel im Behälter */
export function raft(b: Builder, x: number, y: number, z: number, ry = 0, s = 1): void {
  b.whole(() => b.at({ x, y, z, ry, s }, () => {
    b.paint(0xb9bab2, { rough: 0.45, wear: 0.6, rust: 0.1 });
    b.tube([[-0.72, 0.5, 0], [-0.68, 0.5, 0], [-0.55, 0.5, 0], [0, 0.5, 0], [0.55, 0.5, 0], [0.68, 0.5, 0], [0.72, 0.5, 0]], 0.33, 14,
      { caps: true, radius: (t) => (t < 0.01 || t > 0.99 ? 0.6 : t < 0.2 || t > 0.8 ? 0.9 : 1) });
    b.paint(0x33383a, STEEL);
    for (const k of [-0.4, 0, 0.4]) b.cyl([k - 0.025, 0.5, 0], [k + 0.025, 0.5, 0], 0.345, 0.345, 14);
    b.box(-0.4, 0, 0, 0.08, 0.28, 0.62);
    b.box(0.4, 0, 0, 0.08, 0.28, 0.62);
  }));
}

export function bollards(b: Builder, x: number, y: number, z: number, s = 1): void {
  b.at({ x, y, z, s }, () => {
    b.paint(0x2b2f31, STEEL).box(0, 0, 0, 1.1, 0.05, 0.4);
    for (const k of [-0.32, 0.32]) {
      b.cyl([k, 0.04, 0], [k, 0.46, 0], 0.13, 0.13, 10);
      b.cyl([k, 0.42, 0], [k, 0.5, 0], 0.17, 0.17, 10);
    }
  });
}

export function vent(b: Builder, x: number, y: number, z: number, r = 0.22, h = 0.7, color = 0x7c8284): void {
  b.paint(color, { rough: 0.6, wear: 0.6, rust: 0.25 });
  b.cyl([x, y, z], [x, y + h, z], r * 0.6, r * 0.6, 10, 0);
  b.cyl([x, y + h * 0.82, z], [x, y + h, z], r * 1.15, r, 12);
}

/** Lüftungsgitter an der Wand, Front +Z */
export function louvre(b: Builder, x: number, y: number, z: number, ry: number, w: number, h: number): void {
  b.at({ x, y, z, ry }, () => {
    b.paint(0x1c2022, { rough: 0.85 }).box(0, 0, 0.01, w, h, 0.05);
    b.paint(0x6a7174, { rough: 0.6, rust: 0.2 });
    const n = Math.max(2, Math.round(h / 0.22));
    for (let i = 0; i < n; i++) b.quad([-w * 0.46, (h * (i + 0.15)) / n, 0.1], [w * 0.46, (h * (i + 0.15)) / n, 0.1], [w * 0.46, (h * (i + 0.75)) / n, 0.04], [-w * 0.46, (h * (i + 0.75)) / n, 0.04]);
  });
}

export function whip(b: Builder, x: number, y: number, z: number, h: number, lean = 0, leanZ = 0): void {
  b.fine(() => {
    b.paint(0x2c3032, { rough: 0.6 }).cyl([x, y, z], [x + lean * 0.12, y + h * 0.12, z + leanZ * 0.12], 0.06, 0.05, 6);
    b.paint(0x9aa09f, { rough: 0.6 }).cyl([x + lean * 0.12, y + h * 0.12, z + leanZ * 0.12], [x + lean, y + h, z + leanZ], 0.03, 0.012, 5);
  });
}

/** Kuppel für Satellitenfunk */
export function radome(b: Builder, x: number, y: number, z: number, r: number, color = 0xb4b8b6): void {
  b.whole(() => {
    b.paint(0x5c6467, STEEL).cyl([x, y, z], [x, y + r * 0.75, z], r * 0.55, r * 0.45, 12, 0);
    b.paint(color, { rough: 0.4, wear: 0.35 }).ball([x, y + r * 1.5, z], r, r, r, 20, 12);
  });
}

export function lifebuoy(b: Builder, x: number, y: number, z: number, ry: number): void {
  b.at({ x, y, z, ry }, () => ring(b, [0, 0, 0.06], 0.3, 0.07, 0x9c4a26));
}

/** Ring in der x-y-Ebene (Rettungsring, Reifen) */
export function ring(b: Builder, c: V3, radius: number, r: number, color: number, seg = 16, tubeSeg = 8): void {
  const pts: V3[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = (i / seg) * Math.PI * 2;
    pts.push([c[0] + Math.cos(t) * radius, c[1] + Math.sin(t) * radius, c[2]]);
  }
  b.paint(color, { rough: 0.85, wear: 0.8 }).tube(pts, r, tubeSeg, { closed: true });
}

/** Durchhängendes Seil */
export function rope(b: Builder, a: V3, c: V3, sag: number, r = 0.02, color = 0x2a2b2a, n = 8): void {
  b.paint(color, { rough: 0.9 });
  const pts: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = mix3(a, c, t);
    pts.push([p[0], p[1] - sag * 4 * t * (1 - t), p[2]]);
  }
  b.tube(pts, r, 4, { thin: true });
}

export function floodlight(b: Builder, x: number, y: number, z: number, ry: number, lit = 0): void {
  b.at({ x, y, z, ry }, () => {
    b.paint(0x303537, STEEL).soft(0, 0, 0, 0.3, 0.26, 0.18, 0.04, 1);
    b.glass(lit).quad([-0.12, 0.04, 0.095], [0.12, 0.04, 0.095], [0.12, 0.22, 0.095], [-0.12, 0.22, 0.095]);
  });
}

/** Winde mit zwei Trommeln quer zum Schiff */
export function winch(b: Builder, x: number, y: number, z: number, width: number, r: number, color = 0x4c5a52): void {
  b.at({ x, y, z }, () => {
    b.paint(color, { rough: 0.6, wear: 0.9, rust: 0.6 });
    for (const k of [-0.5, 0, 0.5]) {
      b.cyl([0, r * 1.15, k * width - 0.05], [0, r * 1.15, k * width + 0.05], r, r, 18);
      b.box(0, 0, k * width, r * 0.9, r * 1.2, 0.12);
    }
    b.soft(-r * 1.1, 0, 0, r * 0.8, r * 1.5, width * 0.4, 0.05, 1);
    b.paint(0x2c2520, { rough: 0.8, metal: 0.3, rust: 0.7, wear: 1 });
    b.cyl([0, r * 1.15, -0.44 * width], [0, r * 1.15, 0.44 * width], r * 0.62, r * 0.62, 16, 0);
  });
}

/** Beiboot mit Schläuchen und Plane, Bug +X */
export function tender(b: Builder, x: number, y: number, z: number, length: number, ry = 0): void {
  const s = length / 6;
  b.whole(() => b.at({ x, y, z, ry, s }, () => {
    b.paint(0x4a5155, { rough: 0.7, wear: 0.4 });
    b.both(() => b.tube(boatLine(0.95, 0), 0.26, 10, { caps: true }));
    // Rumpf
    b.paint(0x6f767a, { rough: 0.45, wear: 0.5 });
    b.both(() => {
      const xs = [-2.6, -1.4, 0, 1.2, 2.0, 2.6, 2.95];
      const w = [0.9, 0.92, 0.92, 0.82, 0.6, 0.3, 0.02];
      const keel = [-0.55, -0.55, -0.55, -0.5, -0.36, -0.12, 0.15];
      b.surface([xs.map((q, i): V3 => [q, keel[i]!, 0]), xs.map((q, i): V3 => [q, keel[i]! * 0.35, w[i]! * 0.8]), xs.map((q, i): V3 => [q, 0.05 + i * 0.02, w[i]!])]);
    });
    b.quad([-2.6, 0.08, 0.9], [2.2, 0.12, 0.55], [2.2, 0.12, -0.55], [-2.6, 0.08, -0.9]);
    b.quad([-2.6, -0.5, -0.4], [-2.6, -0.5, 0.4], [-2.6, 0.2, 0.9], [-2.6, 0.2, -0.9]);
    b.paint(0x596065, { rough: 0.8, wear: 0.6 }).soft(-0.3, 0.1, 0, 1.3, 0.85, 0.8, 0.12, 2);
    b.paint(0x202426, { rough: 0.35 }).soft(-2.7, 0.1, 0, 0.5, 0.75, 0.5, 0.12, 2);
  }));
}
function boatLine(w: number, y: number): V3[] {
  const out: V3[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const q = Math.min(1, t / 0.62);
    const e = Math.max(0, (t - 0.62) / 0.38) * Math.PI * 0.5;
    out.push(e === 0 ? [mix(-2.9, 1.35, q), y + 0.12, w] : [1.35 + Math.sin(e) * 1.65, y + 0.12 + 0.22 * Math.sin(e), Math.cos(e) * w]);
  }
  return out;
}

/** Rettungsboot aus Holz in Klampen, mit Plane darüber; Kiel bei y */
export function whaler(b: Builder, x: number, y: number, z: number, length: number, ry = 0, color = 0x9a9c94): void {
  b.whole(() => b.at({ x, y, z, ry, s: length / 7 }, () => {
    const half = (t: number): number => 1.02 * Math.max(0.02, 1 - Math.abs(t) ** 2.6);
    const top = (t: number): number => 0.95 + 0.28 * t * t;
    const row = (k: number): V3[] => Array.from({ length: 19 }, (_, i): V3 => {
      const t = mix(-1, 1, i / 18);
      const foot = 0.42 * Math.abs(t) ** 3;
      return [3.5 * t * mix(0.9, 1, k), mix(foot, top(t), k), half(t) * Math.sin(Math.min(1, k * 1.05) * Math.PI * 0.5) ** 0.7];
    });
    b.paint(color, { rough: 0.6, wear: 1 }).both(() => b.surface([0, 0.15, 0.32, 0.5, 0.7, 0.86, 1].map(row)));
    b.paint(0x6f5a3e, { rough: 0.75, wear: 0.9 }).both(() => b.tube(row(1), 0.045, 7, {}));
    b.paint(0x74745f, { rough: 0.95, wear: 0.8 });
    b.surface(Array.from({ length: 9 }, (_, j) => Array.from({ length: 19 }, (_, i): V3 => {
      const [t, q] = [mix(-1, 1, i / 18), mix(1, -1, j / 8)];
      return [3.5 * t, top(t) + 0.34 * (1 - q * q) * (1 - t ** 4), q * half(t)];
    })), { uv: (p) => [p[0], p[2]] });
    b.paint(0x3f474a, STEEL);
    for (const k of [-1.9, 1.9]) b.prism([[k - 0.09, 0.75], [k + 0.09, 0.75], [k + 0.09, -0.75], [k - 0.09, -0.75]], -0.28, 0.24);
  }));
}
/** Davit: gebogener Kran für ein Rettungsboot, nach aussen (Vorzeichen von out) */
export function davit(b: Builder, x: number, y: number, z: number, h: number, out: number): void {
  b.paint(0x6d7678, STEEL).tube([[x, y, z], [x, y + h * 0.62, z], [x, y + h * 0.88, z + out * 0.22], [x, y + h, z + out * 0.62], [x, y + h * 0.97, z + out]], h * 0.03, 9, { caps: true });
  b.fine(() => b.cyl([x, y + h * 0.97, z + out], [x, y + h * 0.5, z + out], 0.02, 0.02, 5, 0));
}
/** Entfernungsmesser oder Feuerleitstand: Trommel mit zwei Armen, quer */
export function director(b: Builder, x: number, y: number, z: number, r: number, arm: number, color: number): void {
  b.paint(color, { rough: 0.5, wear: 0.8, rust: 0.25 }).cyl([x, y, z], [x, y + r * 1.15, z], r, r * 0.96, 26);
  b.cyl([x, y + r * 1.15, z], [x, y + r * 1.3, z], r * 0.96, r * 0.55, 26);
  b.cyl([x + r * 0.15, y + r * 0.72, z - arm], [x + r * 0.15, y + r * 0.72, z + arm], r * 0.17, r * 0.17, 12);
  b.paint(0x23282a, STEEL);
  for (const s of [-1, 1]) b.cyl([x + r * 0.15, y + r * 0.72, z + s * arm - 0.12 * r], [x + r * 0.15, y + r * 0.72, z + s * arm + 0.12 * r], r * 0.24, r * 0.24, 12);
  b.box(x + r * 0.9, y + r * 0.55, z, r * 0.24, r * 0.3, r * 0.8);
}

/** Treppe zwischen zwei Decks, läuft längs nach +X hoch */
export function stairs(b: Builder, x: number, y0: number, z: number, y1: number, run: number, w = 0.7): void {
  b.fine(() => {
    b.paint(0x596063, STEEL);
    for (const k of [-w / 2, w / 2]) {
      b.cyl([x, y0, z + k], [x + run, y1, z + k], 0.05, 0.05, 4);
      b.cyl([x, y0 + 0.95, z + k], [x + run, y1 + 0.95, z + k], 0.025, 0.025, 4);
      b.cyl([x, y0, z + k], [x, y0 + 0.95, z + k], 0.025, 0.025, 4);
      b.cyl([x + run, y1, z + k], [x + run, y1 + 0.95, z + k], 0.025, 0.025, 4);
    }
    const n = Math.round((y1 - y0) / 0.26);
    for (let i = 1; i < n; i++) b.box(x + (run * i) / n, y0 + ((y1 - y0) * i) / n, z, 0.22, 0.03, w, { bottom: true });
  });
}

/** Drehbarer Radarbalken, um den Ursprung */
export function radarBar(b: Builder, width: number, color = 0xaeb3b1): void {
  b.whole(() => {
    b.paint(0x4b5255, STEEL).cyl([0, -0.35, 0], [0, 0, 0], 0.12, 0.1, 10);
    b.paint(color, { rough: 0.45, wear: 0.3, kind: 2 }).soft(0, 0, 0, 0.24, 0.24, width, 0.08, 2);
  });
}

/** Punkt auf der schrägen Seitenwand eines Aufbaus, samt Neigung (Steuerbord) */
export function onSide(h: HouseSpec, x: number, y: number): Place {
  const k = (h.side ?? 0) / (h.y1 - h.y0);
  return { x, y, z: h.w - k * (y - h.y0), rx: -Math.atan(k) };
}

/** Geschützturm mit Kanten, Rohr zeigt nach +X. Ursprung auf Deck. */
export function gun(b: Builder, p: Place & { x: number; y: number }, color: number, barrel = 5.2, lift = 0.07): Turret {
  const skin = { rough: 0.55, wear: 0.6, panel: 0.25, rust: 0.12 } as const;
  const [mount, tube] = [new Builder(3), new Builder(4)];
  mount.whole(() => mount.at(p, () => {
    mount.paint(0x4a5155, STEEL).cyl([0, 0, 0], [0, 0.42, 0], 1.75, 1.68, 28);
    mount.paint(color, skin);
    const foot: P2[] = [[-1.75, 1.25], [0.85, 1.55], [2.05, 0.72], [2.05, -0.72], [0.85, -1.55], [-1.75, -1.25], [-2.1, -0.7], [-2.1, 0.7]];
    const mid: P2[] = foot.map((q) => [q[0] * 1.02, q[1] * 1.04]);
    const top: P2[] = [[-1.35, 0.72], [0.2, 0.82], [0.72, 0.42], [0.72, -0.42], [0.2, -0.82], [-1.35, -0.72], [-1.55, -0.4], [-1.55, 0.4]];
    mount.prism(foot, 0.42, 1.05, { top: mid, cap: false });
    mount.prism(mid, 1.05, 2.35, { top, rows: 2 });
    mount.paint(0x4a5155, STEEL).soft(-0.9, 2.3, 0.3, 0.6, 0.16, 0.5, 0.05, 1);
    mount.soft(-1.85, 0.9, 0, 0.7, 0.7, 0.8, 0.06, 1);
  }), p.x);
  tube.whole(() => tube.at(p, () => tube.at({ x: 1.25, y: 1.42, z: 0, rz: lift }, () => {
    tube.paint(0x2f3437, { rough: 0.6, metal: 0.4 }).soft(0.1, -0.32, 0, 0.9, 0.64, 0.7, 0.12, 2);
    tube.paint(color, skin).cyl([0.3, 0, 0], [barrel * 0.36, 0, 0], 0.21, 0.17, 16);
    tube.paint(0x3b4144, { rough: 0.45, metal: 0.6, wear: 0.5 });
    tube.cyl([barrel * 0.34, 0, 0], [barrel, 0, 0], 0.12, 0.09, 14);
    tube.cyl([barrel * 0.93, 0, 0], [barrel * 1.01, 0, 0], 0.14, 0.14, 14);
  })), p.x);
  const s = p.s ?? 1;
  const z = p.z ?? 0;
  b.addShade([p.x - 1.9, p.y, z - 1.4], [p.x + 1.8, p.y + 2.2, z + 1.4]);
  return { mount, tube, x: p.x, y: p.y + 1.42 * s, z, rest: p.ry ?? 0, tilt: lift, lead: 1.25 * s, length: barrel * s };
}

/** Kleiner Abwehrturm mit Kuppel */
export function pointGun(p: Place & { x: number; y: number }, color: number): Turret {
  const [mount, tube] = [new Builder(3), new Builder(4)];
  mount.whole(() => mount.at(p, () => {
    mount.paint(0x474e52, STEEL).cyl([0, 0, 0], [0, 0.5, 0], 0.95, 0.85, 20);
    mount.paint(color, { rough: 0.5, wear: 0.5 });
    mount.soft(0, 0.5, 0, 1.3, 1.1, 1.35, 0.16, 3);
    mount.paint(0xc2c5c2, { rough: 0.4, wear: 0.4 }).cyl([-0.1, 1.55, 0], [-0.1, 2.35, 0], 0.46, 0.46, 20, 0);
    mount.ball([-0.1, 2.35, 0], 0.46, 0.46, 0.46, 20, 6, 90, 180);
  }), p.x);
  tube.whole(() => tube.at(p, () => {
    tube.paint(0x33393c, { rough: 0.45, metal: 0.6 });
    for (const [y, z] of [[1.0, 0.12], [1.0, -0.12], [1.2, 0]] as const) tube.cyl([0.4, y, z], [2.0, y + 0.1, z], 0.06, 0.05, 8);
  }), p.x);
  const s = p.s ?? 1;
  return { mount, tube, x: p.x, y: p.y + 1.1 * s, z: p.z ?? 0, rest: p.ry ?? 0, tilt: 0.06, lead: 0.4 * s, length: 1.65 * s };
}

/** Feld mit Startluken, in einen niedrigen Block eingelassen; Ursprung Mitte auf Deck */
export function hatchField(b: Builder, x: number, y: number, z: number, nx: number, nz: number, cell: number, h: number, color: number): void {
  const [lx, lz] = [nx * cell + 0.7, nz * cell + 0.7];
  b.paint(color, { rough: 0.6, wear: 0.7, panel: 0.3, rust: 0.15 });
  b.prism([[x - lx / 2, z + lz / 2], [x + lx / 2, z + lz / 2], [x + lx / 2, z - lz / 2], [x - lx / 2, z - lz / 2]], y, y + h);
  b.addShade([x - lx / 2, y, z - lz / 2], [x + lx / 2, y + h, z + lz / 2]);
  for (let i = 0; i < nx; i++) {
    for (let k = 0; k < nz; k++) {
      const [cx, cz] = [x + (i - (nx - 1) / 2) * cell, z + (k - (nz - 1) / 2) * cell];
      b.paint(0x23282b, { rough: 0.8 }).box(cx, y + h, cz, cell * 0.92, 0.03, cell * 0.92);
      b.paint(color, { rough: 0.55, wear: 0.8, rust: 0.2 }).soft(cx, y + h + 0.02, cz, cell * 0.8, 0.12, cell * 0.8, 0.05, 1);
    }
  }
}

/** Schräg gestellte Startrohre, quer zum Schiff; dir = Seite */
export function tubes(b: Builder, x: number, y: number, dir: 1 | -1, count: number, color: number): void {
  b.whole(() => b.at({ x, y, z: 0, ry: dir > 0 ? 0 : Math.PI }, () => {
    b.paint(0x3f474b, STEEL);
    for (const k of [-0.5, 0.5]) b.box(k * count * 0.5, 0, 0.4, 0.14, 1.5, 1.6);
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < 2; j++) {
        const cx = (i - (count - 1) / 2) * 0.86;
        const [ay, az] = [0.75 + j * 0.86, -1.9 - j * 0.3];
        b.paint(color, { rough: 0.55, wear: 0.6, rust: 0.12 }).cyl([cx, ay, az], [cx, ay + 1.75, az + 4.4], 0.37, 0.37, 16);
        b.paint(0x2a2f32, { rough: 0.6 }).cyl([cx, ay + 1.7, az + 4.3], [cx, ay + 1.79, az + 4.5], 0.41, 0.41, 16);
        b.cyl([cx, ay - 0.04, az - 0.1], [cx, ay + 0.06, az + 0.16], 0.41, 0.41, 16);
      }
    }
  }));
}

/** Wellenbrecher: flaches V auf dem Vordeck */
export function breakwater(b: Builder, x: number, y: number, w: number, h: number, color: number): void {
  b.paint(color, { rough: 0.6, wear: 0.7, rust: 0.2 });
  b.both(() => {
    b.quad([x - w * 0.42, y - 0.1, w], [x, y - 0.1, 0], [x + 0.25, y + h, 0], [x - w * 0.42 + 0.25, y + h, w], 4, 1);
    b.quad([x - 0.08, y - 0.1, 0], [x - w * 0.42 - 0.08, y - 0.1, w], [x - w * 0.42 + 0.19, y + h, w], [x + 0.19, y + h, 0], 4, 1);
    for (let i = 1; i < 5; i++) {
      const t = i / 5;
      b.quad([x - w * 0.42 * t - 0.7, y, w * t], [x - w * 0.42 * t, y, w * t], [x - w * 0.42 * t + 0.15, y + h * 0.9, w * t], [x - w * 0.42 * t + 0.05, y + h * 0.9, w * t]);
    }
  });
}

/** Anker in der Klüse auf beiden Seiten */
export function anchors(b: Builder, hull: Hull, x: number, y: number, s: number): void {
  b.both(() => b.whole(() => {
    const z = hull.half(hull.station(x, y), y);
    const lean = (hull.half(hull.station(x, y + 0.5), y + 0.5) - z) / 0.5;
    b.at({ x, y, z, s, rx: Math.atan(lean) }, () => {
      b.paint(0x14181a, { rough: 0.9 }).soft(0, -0.5, 0, 1.5, 1.35, 0.1, 0.05, 1);
      b.paint(0x33383a, { rough: 0.7, metal: 0.4, wear: 1, rust: 0.6 });
      b.cyl([0, 0.7, 0.05], [0, -0.7, 0.18], 0.11, 0.11, 10);
      b.soft(0, -0.95, 0.18, 1.3, 0.34, 0.26, 0.1, 2);
      for (const k of [-0.55, 0.55]) b.soft(k, -0.8, 0.2, 0.2, 0.75, 0.22, 0.07, 2);
    });
  }));
}

/** Bullaugen in der Bordwand, einige erleuchtet */
export function portholes(b: Builder, hull: Hull, y: number, xs: readonly number[], r: number, lit: number): void {
  b.both(() => {
    for (const x of xs) {
      const z = hull.half(hull.station(x, y), y);
      b.paint(0x3a4144, STEEL).cyl([x, y, z - 0.1], [x, y, z + 0.035], r * 1.28, r * 1.28, 14, 2);
      b.glass(b.rnd() < lit ? 0.6 + b.rnd() * 0.4 : 0).cyl([x, y, z - 0.1], [x, y, z + 0.05], r, r, 14, 2);
    }
  });
}

/** Netzrahmen aussen am Landedeck */
export function deckNets(b: Builder, hull: Hull, s0: number, s1: number, y: (s: number) => number, out = 1.2): void {
  const n = Math.round(((s1 - s0) * hull.spec.length) / 2.4);
  b.both(() => b.fine(() => {
    b.paint(0x5a6265, STEEL);
    let before: V3 | null = null;
    for (let i = 0; i <= n; i++) {
      const s = mix(s0, s1, i / n);
      const p: V3 = [hull.x(s, y(s)), y(s) + 0.05, hull.half(s, y(s))];
      const q: V3 = [p[0], p[1] + 0.14, p[2] + out];
      b.cyl(p, q, 0.035, 0.035, 5, 0);
      if (before) {
        b.cyl(before, q, 0.035, 0.035, 5, 0);
        for (const t of [0.33, 0.66]) b.cyl(mix3([before[0], before[1] - 0.14, before[2] - out], before, t), mix3(p, q, t), 0.015, 0.015, 3, 0);
      }
      before = q;
    }
  }));
}

/** Gittermast mit drei Beinen von y0 bis y1, verjüngt */
export function lattice(b: Builder, x: number, y0: number, y1: number, r0: number, r1: number, color: number, bays = 4): void {
  b.whole(() => {
    b.paint(color, { rough: 0.55, metal: 0.15, wear: 0.6, rust: 0.15 });
    const corner = (i: number, t: number): V3 => {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const r = mix(r0, r1, t) * Math.SQRT2;
      return [x + Math.cos(a) * r * 0.8, mix(y0, y1, t), Math.sin(a) * r];
    };
    const thick = r0 * 0.085;
    for (let i = 0; i < 4; i++) {
      b.cyl(corner(i, 0), corner(i, 1), thick, thick * 0.7, 8);
      for (let k = 0; k < bays; k++) {
        const [t0, t1] = [k / bays, (k + 1) / bays];
        b.cyl(corner(i, t0), corner(i + 1, t1), thick * 0.5, thick * 0.5, 5, 0);
        b.cyl(corner(i, t1), corner(i + 1, t1), thick * 0.6, thick * 0.6, 5, 0);
      }
    }
  });
}

/** Rahen mit kleinen Antennen */
export function yard(b: Builder, x: number, y: number, w: number, r = 0.06): void {
  b.paint(0x5f676a, STEEL).cyl([x, y, -w], [x, y, w], r, r, 8);
  b.fine(() => {
    for (const k of [-1, -0.62, 0.62, 1]) {
      b.cyl([x, y, k * w], [x, y + 0.9 + 0.5 * Math.abs(k), k * w], 0.025, 0.018, 5);
      b.cyl([x, y - 0.5, k * w * 0.9], [x, y, k * w * 0.9], 0.05, 0.05, 6);
    }
  });
}

/** Flaches Antennenfeld auf einer schrägen Wand, Front +Z des eigenen Raums */
export function array(b: Builder, p: Place, w: number, h: number): void {
  b.at(p, () => {
    b.paint(0x545c60, { rough: 0.5, wear: 0.3 }).soft(0, 0, 0.02, w, h, 0.14, 0.05, 1);
    b.paint(0x8a9195, { rough: 0.35, wear: 0.25 }).soft(0, h * 0.06, 0.08, w * 0.88, h * 0.88, 0.1, 0.03, 1);
  });
}

/** Drehkran, eingeklappt nach achtern */
export function crane(b: Builder, x: number, y: number, z: number, reach: number, color: number): void {
  b.whole(() => {
    b.paint(color, { rough: 0.55, wear: 0.8, rust: 0.3 });
    b.cyl([x, y, z], [x, y + reach * 0.36, z], reach * 0.05, reach * 0.045, 14);
    b.soft(x, y + reach * 0.34, z, reach * 0.14, reach * 0.12, reach * 0.12, 0.05, 1);
    b.at({ x, y: y + reach * 0.42, z, rz: 0.1 }, () => {
      b.soft(-reach * 0.32, -0.16, 0, reach * 0.64, 0.32, 0.26, 0.05, 1);
      b.soft(-reach * 0.72, -0.11, 0, reach * 0.4, 0.22, 0.18, 0.04, 1);
    });
    b.paint(0x8f9699, { rough: 0.25, metal: 0.8 }).cyl([x - 0.1, y + reach * 0.16, z], [x - reach * 0.3, y + reach * 0.36, z], 0.07, 0.07, 8);
    b.paint(0x1d2022, STEEL).cyl([x - reach * 0.9, y + reach * 0.3, z], [x - reach * 0.9, y + reach * 0.1, z], 0.02, 0.02, 5);
    b.soft(x - reach * 0.9, y + reach * 0.05, z, 0.16, 0.24, 0.12, 0.04, 1);
  });
}

/** Dünner Stock mit Topplicht */
export function staff(b: Builder, x: number, y: number, h: number): void {
  b.whole(() => {
    b.paint(0x6f777a, STEEL).cyl([x, y, 0], [x - h * 0.06, y + h, 0], 0.05, 0.03, 7);
    b.paint(0xc9ccc8, { rough: 0.35 }).cyl([x - h * 0.06, y + h, 0], [x - h * 0.06, y + h + 0.16, 0], 0.07, 0.07, 10);
  });
}
