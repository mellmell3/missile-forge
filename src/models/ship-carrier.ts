/** Flugzeugträger (302 m) nach dem sowjetischen Typ «Kusnezow»: Sprungschanze am Bug, schräges Landedeck, grosse Insel mit flachen Radarfeldern und Trommelantenne. */
import { Builder, mix, smooth, type P2, type V3 } from './ship-build.ts';
import { bilge, range, sail } from './ship-capital.ts';
import { drum, netAerial } from './ship-gear.ts';
import { Hull, taper, tuck } from './ship-hull.ts';
import {
  anchors, array, door, hatchField, house, louvre, onSide, pointGun, portholes, radome, raft, rail, staff, STEEL, tender, whip, yard, type HouseSpec
} from './ship-kit.ts';
import { GREEN, RED, WARM, WHITE, type ShipModel } from './ship-types.ts';

/** Höhe des Flugdecks; ab RAMP steigt es zur Schanze an */
const TOP = 18.4;
const RAMP = 92;
const RISE = 7.4;
export const deckAt = (x: number): number => TOP + RISE * Math.max(0, (x - RAMP) / (151 - RAMP)) ** 2;
const THICK = 1.8;
const line = (points: readonly P2[]) => (x: number): number => {
  for (let i = 1; i < points.length; i++) {
    const [a, c] = [points[i - 1]!, points[i]!];
    if (x <= c[0]) return mix(a[1], c[1], Math.max(0, (x - a[0]) / (c[0] - a[0])));
  }
  return points.at(-1)![1];
};
/** Kante des Flugdecks: Steuerbord und Backbord (Schrägdeck) */
const right = line([[-151, 16], [-146, 20.5], [-70, 22.5], [-54, 33.5], [30, 33.5], [44, 26.5], [92, 19.5], [132, 14.8], [146, 11.6], [150, 8.4], [151, 6.4]]);
const left = line([[-151, 16], [-146, 23], [-70, 33.5], [28, 33.5], [58, 25], [92, 19.5], [132, 14.8], [146, 11.6], [150, 8.4], [151, 6.4]]);
/** Landebahn schräg über das Deck: Mitte bei x */
const lane = (x: number): number => -1.5 - (x + 151) * 0.108;

/** Startplatz und Ende der Schanze, für die startenden Flugzeuge */
export const CATAPULT = { from: [42, -7.4], to: [149.5, -3.2], at: deckAt } as const;

const GREY = 0x6e797e;
const PLATE = 0x657075;
const SIDE = { rough: 0.48, wear: 0.85, panel: 0.9, rust: 0.24 } as const;

/** Punkt in der Schiffsmitte gebaut, um z versetzt: auch Schatten, Räume und Trefferkästen */
function shifted(b: Builder, z: number, fn: () => void): void {
  const lists = [b.shade, b.rooms, b.hits] as const;
  const from = lists.map((l) => l.length);
  b.at({ z }, fn);
  lists.forEach((l, i) => {
    for (const box of l.slice(from[i])) {
      (box.min as number[])[2]! += z;
      (box.max as number[])[2]! += z;
    }
  });
}
/** Abgestelltes Jagdflugzeug nach der Su-33, Nase +X: hängende Nase, breiter Rücken, zwei Leitwerke; spread = Flügel ausgeklappt */
function flanker(b: Builder, x: number, z: number, turn: number, spread = false): void {
  b.whole(() => b.at({ x, y: TOP, z, ry: turn, s: 0.94 }, () => {
    const skin = { rough: 0.5, wear: 0.45, panel: 0.4 } as const;
    const [light, blue] = [0x8b9ba4, 0x6d818c];
    // Rumpf: schlank vorn, hinten nur noch der Stachel zwischen den Triebwerken
    b.paint(light, skin).tube([[11.0, 1.95, 0], [9.6, 2.15, 0], [7.6, 2.45, 0], [5.2, 2.62, 0], [2, 2.7, 0], [-3, 2.6, 0], [-7.4, 2.45, 0], [-10.2, 2.4, 0]], 0.86, 12, {
      caps: true, radius: (t) => (t < 0.03 ? 0.08 : t < 0.12 ? 0.55 : t < 0.3 ? 0.95 : t < 0.6 ? 1 : mix(1, 0.3, (t - 0.6) / 0.4))
    });
    b.glass().ball([5.9, 3.2, 0], 1.75, 0.7, 0.52, 14, 6, 80, 180);
    b.paint(blue, skin).both(() => {
      // Triebwerksgondel mit keilförmigem Einlauf
      b.prism([[-7.6, 1.95], [2.4, 1.95], [3.2, 1.7], [3.2, 0.72], [-7.6, 0.72]], 1.0, 2.35, { bottom: true });
      // Flügel mit Wurzelverlängerung
      b.prism([[-4.4, 3.5], [-0.8, 3.5], [1.9, 1.6], [6.4, 0.75], [6.4, 0.3], [-5.4, 0.3], [-5.4, 1.6]], 2.36, 2.56, { bottom: true });
      if (spread) b.prism([[-4.6, 7.0], [-3.1, 7.0], [-0.8, 3.5], [-4.4, 3.5]], 2.4, 2.52, { bottom: true });
      else {
        b.quad([-4.3, 2.5, 3.52], [-0.9, 2.5, 3.52], [-3.0, 5.6, 2.98], [-4.5, 5.6, 2.98]);
        b.quad([-0.9, 2.5, 3.44], [-4.3, 2.5, 3.44], [-4.5, 5.6, 2.9], [-3.0, 5.6, 2.9]);
      }
      // Kopfflügel, Höhen- und Seitenleitwerk
      b.prism([[3.4, 2.3], [4.2, 2.3], [5.6, 0.8], [4.0, 0.8]], 2.58, 2.68, { bottom: true });
      b.prism([[-10.4, 3.6], [-9.2, 3.6], [-6.6, 1.7], [-9.2, 1.7]], 2.0, 2.12, { bottom: true });
      b.quad([-8.4, 2.4, 1.72], [-4.9, 2.4, 1.72], [-7.4, 5.7, 1.85], [-8.9, 5.7, 1.85]);
      b.quad([-4.9, 2.4, 1.64], [-8.4, 2.4, 1.64], [-8.9, 5.7, 1.77], [-7.4, 5.7, 1.77]);
      b.paint(0x2c3133, { rough: 0.6, metal: 0.4 }).cyl([-7.6, 1.75, 1.32], [-9.0, 1.75, 1.32], 0.62, 0.5, 14);
      b.paint(0x24282a, { rough: 0.8 }).cyl([-2, 0, 1.75], [-1.8, 1.1, 1.6], 0.12, 0.12, 6);
      b.cyl([-2, 0.45, 1.6], [-2, 0.45, 1.95], 0.46, 0.46, 12);
      b.paint(blue, skin);
    });
    b.paint(0x24282a, { rough: 0.8 }).cyl([5.6, 0, 0], [5.4, 1.9, 0], 0.1, 0.1, 6);
    for (const k of [-0.2, 0.2]) b.cyl([5.6, 0.32, k - 0.08], [5.6, 0.32, k + 0.08], 0.32, 0.32, 12);
    b.paint(0x3a4043, { rough: 0.7 }).cyl([11.0, 1.95, 0], [11.9, 1.88, 0], 0.05, 0.02, 5);
  }), x);
}
/** Hubschrauber mit zwei Rotoren übereinander, Blätter nach hinten gefaltet */
function helix(b: Builder, x: number, z: number, turn: number): void {
  b.whole(() => b.at({ x, y: TOP, z, ry: turn }, () => {
    // Rumpf wie ein Kasten mit schräger Nase, Bauch dunkler
    const body = { rough: 0.5, wear: 0.6, panel: 0.5 };
    b.paint(0x66757d, body).soft(0.3, 1.35, 0, 7.2, 1.75, 2.2, 0.45, 3, (p) => [p[0] - Math.max(0, p[1] - 2.3) * Math.max(0, p[0]) * 0.22, p[1], p[2]]);
    b.paint(0x4b575d, body).soft(0.2, 0.62, 0, 6.6, 1.0, 1.9, 0.35, 2);
    b.paint(0x5a6970, body).soft(-0.4, 3.0, 0, 4.6, 0.85, 1.7, 0.3, 2);
    b.tube([[-2.9, 2.1, 0], [-5, 2.25, 0], [-6.6, 2.35, 0]], 0.75, 10, { caps: true, radius: (t) => 1 - 0.5 * t });
    // Triebwerke, Radarnase, Türen und Fenster
    b.both(() => { b.cyl([0.4, 3.45, 0.55], [2.2, 3.4, 0.55], 0.42, 0.38, 12); b.paint(0x14181a, { rough: 0.7 }).cyl([2.2, 3.4, 0.55], [2.24, 3.4, 0.55], 0.3, 0.3, 12); });
    b.paint(0xaab2b2, { rough: 0.4 }).ball([3.3, 0.95, 0], 1.15, 0.5, 0.85, 14, 8);
    b.both(() => {
      b.paint(0x55636a, STEEL).soft(-0.6, 1.0, 1.12, 1.7, 1.75, 0.08, 0.04, 1);
      b.paint(0x151b1f, { rough: 0.3 });
      for (const q of [-2.3, -0.9, -0.3, 1.0]) b.soft(q, 2.05, 1.13, 0.4, 0.5, 0.06, 0.05, 1);
      b.soft(2.35, 1.75, 1.1, 1.0, 1.0, 0.08, 0.08, 1);
    });
    b.paint(0x5a6970, body);
    b.prism([[-7.2, 1.9], [-6.0, 1.9], [-6.0, -1.9], [-7.2, -1.9]], 2.3, 2.42, { bottom: true });
    b.both(() => { b.at({ x: -6.6, y: 1.7, z: 1.9 }, () => b.soft(-0.2, 0, 0, 1.5, 2.0, 0.12, 0.05, 1)); });
    b.glass().ball([3.05, 2.2, 0], 1.0, 0.78, 0.98, 14, 8);
    b.paint(0x2a2f31, { rough: 0.7 }).cyl([0.2, 3.8, 0], [0.2, 5.4, 0], 0.2, 0.16, 10);
    for (const [y, k] of [[4.2, 0.5], [4.2, 0], [4.2, -0.5], [5.2, 0.35], [5.2, 0], [5.2, -0.35]] as const) b.box(-3.2, y, k, 7.2, 0.07, 0.3);
    b.both(() => { b.cyl([-1.2, 0.35, 1.3], [-1.2, 0.35, 1.6], 0.4, 0.4, 10); b.cyl([2.6, 0.3, 0.6], [2.6, 0.3, 0.8], 0.28, 0.28, 10); });
  }), x);
}
/** Ziffern aus Strichen, liegend gelesen; n zweistellig, h = Höhe quer zum Schiff */
const SEGMENTS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
function digits(n: string, put: (u: number, v: number, w: number, h: number) => void): void {
  [...n].forEach((c, i) => {
    const u = i * 1.4;
    const bars: Record<string, readonly [number, number, number, number]> = {
      a: [u, 1.82, 1, 0.18], b: [u + 0.8, 1, 0.2, 1], c: [u + 0.8, 0, 0.2, 1], d: [u, 0, 1, 0.18], e: [u, 0, 0.2, 1], f: [u, 1, 0.2, 1], g: [u, 0.91, 1, 0.18]
    };
    for (const k of SEGMENTS[Number(c)]!) put(...bars[k]!);
  });
}

export function carrier(): ShipModel {
  const b = new Builder(25);
  const half = (s: number): number => 19.5 * taper(0.5, 1.9)(s) * tuck(0.82, 0.14)(s);
  // am Bug zieht die Bordwand bis unter die Schanze hoch
  const along = (s: number): number => -151 + 302 * s;
  const gallery = (s: number): number => mix(11.6 + 1.0 * smooth(0.7, 0.86, s), deckAt(along(s)) - THICK - 0.3, smooth(0.78, 0.9, s));
  // oben fast so breit wie das Deck: der stark ausladende Bug
  const crown = (s: number): number => mix(half(s), (right(along(s)) - 0.7) * (s > 0.94 ? Math.sqrt(Math.max(0, 1 - ((s - 0.94) / 0.06) ** 2)) : 1), smooth(0.7, 0.86, s));
  const hull = new Hull({
    length: 302, stations: 96,
    nodes: [
      { y: (s) => -9.5 + 4.4 * smooth(0.22, 0, s) + 2.4 * smooth(0.9, 1, s) ** 1.5, w: () => 0.2 },
      { y: () => 0, w: (s) => 18.6 * taper(0.5, 1.6)(s) * tuck(0.72, 0.2)(s), rows: 8, curve: bilge(2.4) },
      { y: (s) => mix(7, 10.5, smooth(0.6, 1, s)), w: (s) => half(s) * (1 - 0.1 * smooth(0.6, 0.95, s)), rows: 7, crease: true, curve: (t, s) => t ** (1 + 0.9 * smooth(0.6, 1, s)) },
      { y: gallery, w: crown, rows: 6, curve: (t, s) => t ** (1 + 0.6 * smooth(0.7, 1, s)) }
    ],
    stem: (y) => (y > 0 ? -21 * Math.max(0, 1 - y / 23.7) ** 1.05 - 1.2 : -22.2 + y * 0.4),
    stern: (y) => 0.3 * Math.max(0, y),
    // das Flugdeck liegt darüber; dieses hier sieht man nur am Bruch
    decks: [{ s0: 0, s1: 1, y: gallery, cells: 4, edge: 0.05 }]
  });
  const wall = (): void => { b.paint(0x7b868b, { rough: 0.5, wear: 0.7, panel: 0.8, rust: 0.14 }); };
  const trim = { rough: 0.55, wear: 0.7, rust: 0.14 } as const;
  const tar = (): unknown => b.paint(0x3b4142, { rough: 0.92, wear: 1, rust: 0.05 });
  const dark = (): unknown => b.paint(0x15181a, { rough: 0.95, wear: 0.6 });
  hull.build(b, { side: () => b.paint(GREY, { ...SIDE, kind: 1 }), inner: () => b.paint(PLATE, SIDE), deck: tar as () => void });

  // Flugdeck: Fläche, Kante, Unterseite bis zur Bordwand; vorn als Schanze hochgezogen
  const xs = [...range(-151, RAMP, 70), ...range(RAMP, 146, 20).slice(1), 148, 149.4, 150.4, 151];
  tar();
  b.surface(Array.from({ length: 11 }, (_, j) => xs.map((x): V3 => [x, deckAt(x), mix(right(x), -left(x), j / 10)])), { uv: (p) => [p[0], p[2]] });
  for (const dir of [1, -1] as const) {
    const edge = dir > 0 ? right : left;
    const run = dir > 0 ? xs : [...xs].reverse();
    const low = (x: number): number => deckAt(x) - THICK;
    b.paint(PLATE, SIDE).surface([run.map((x): V3 => [x, low(x), dir * edge(x)]), run.map((x): V3 => [x, deckAt(x), dir * edge(x)])], { uv: (p) => [p[0], p[1]] });
    const foot = (x: number): number => mix(9, low(x) - 0.9, smooth(92, 128, x));
    const inner = (x: number): number => {
      const y = foot(x);
      return Math.min(edge(x) - 0.2, hull.half(hull.station(Math.max(-150.5, Math.min(149, x)), y), y + 0.2));
    };
    b.surface([0, 0.5, 1].map((t) => run.map((x): V3 => [x, mix(foot(x), low(x), t), dir * mix(inner(x), edge(x), t ** 1.25)])), { uv: (p) => [p[0], p[1] + p[2]] });
  }
  // vordere und hintere Stirn
  for (const end of [-1, 1] as const) {
    const x = end * 151;
    const [r, l, y] = [right(x), -left(x), deckAt(x)];
    b.paint(PLATE, SIDE);
    if (end > 0) {
      b.quad([x, y - THICK, r], [x, y - THICK, l], [x, y, l], [x, y, r], 6, 1);
      b.quad([x - 9, deckAt(x - 9) - THICK - 0.4, l], [x, y - THICK, l], [x, y - THICK, r], [x - 9, deckAt(x - 9) - THICK - 0.4, r], 2, 4);
    } else {
      b.quad([x, y - THICK, l], [x, y - THICK, r], [x, y, r], [x, y, l], 6, 1);
      // Heckwand bis unter das Deck, darunter der Absatz zum Rumpf
      const w = hull.half(hull.station(-150.5, 9), 9.2);
      b.quad([x, 9, -w], [x, 9, w], [x, y - THICK, r], [x, y - THICK, l], 6, 2);
      b.quad([x, 9, w], [x, 9, -w], [x + 3.4, 8.6, -w], [x + 3.4, 8.6, w], 4, 1);
    }
  }
  // offene Galerien im Heck, beleuchtet
  b.at({ x: -151.05, y: 10.6, z: 0, ry: -Math.PI / 2 }, () => {
    for (const [u, w] of [[-9.4, 6], [0, 8.4], [9.4, 6]] as const) {
      b.paint(PLATE, SIDE).soft(u, -0.3, -0.5, w + 0.8, 4.0, 1.2, 0.12, 1);
      dark();
      b.soft(u, 0, 0.02, w, 3.3, 0.2, 0.04, 1);
      b.paint(0xffb468, { rough: 0.5, glow: 0.4 }).soft(u, 2.8, 0.13, w * 0.7, 0.12, 0.05, 0.02, 1);
    }
  });

  // Zeichnung auf dem Deck, knapp darüber; auf der Schanze folgt sie der Steigung
  const strip = (x0: number, z0: number, x1: number, z1: number, w: number, lift = 0.07): void => {
    const d = Math.hypot(x1 - x0, z1 - z0);
    const [nx, nz] = [(-(z1 - z0) / d) * (w / 2), ((x1 - x0) / d) * (w / 2)];
    const n = Math.max(x0, x1) > RAMP ? Math.max(1, Math.ceil(d / 5)) : 1;
    for (let i = 0; i < n; i++) {
      const p = (t: number, k: number): V3 => { const x = mix(x0, x1, t) + nx * k; return [x, deckAt(x) + lift, mix(z0, z1, t) + nz * k]; };
      b.quad(p(i / n, 1), p((i + 1) / n, 1), p((i + 1) / n, -1), p(i / n, -1));
    }
  };
  const [from, to] = [-149, 26];
  b.paint(0x2a2f30, { rough: 0.95, wear: 1 });
  for (const k of [-3.4, 3.4]) strip(-128, lane(-128) + k, -20, lane(-20) + k * 0.8, 2.4, 0.04);
  const chalk = { rough: 0.8, wear: 0.9 } as const;
  b.paint(0xc9ccc4, chalk);
  for (const k of [-12.5, 12.5]) strip(from, lane(from) + k, to, lane(to) + k, 0.7);
  for (let x = from + 6; x < to - 8; x += 14) strip(x, lane(x), x + 8, lane(x + 8), 0.55);
  for (let i = -4; i <= 4; i++) if (i) strip(from + 1, lane(from) + i * 2.5, from + 12, lane(from + 12) + i * 2.5, 0.9);
  // drei Startbahnen laufen auf der Schanze zusammen
  const runs = [[42, 7.4, 150, 3.2], [42, -7.4, 150, -3.2], [-44, -13.2, 150, -3.2]] as const;
  for (const [i, r] of runs.entries()) {
    b.paint(i === 2 ? 0xb08a3a : 0xc9ccc4, chalk);
    strip(r[0], r[1], r[2], r[3], 0.5, i === 2 ? 0.075 : 0.085);
  }
  b.paint(0xc9ccc4, chalk);
  for (const k of [-1, 1]) strip(96, k * 11, 148, k * 7, 0.4);
  strip(147.6, -6.6, 147.6, 6.6, 0.8);
  b.paint(0xb08a3a, chalk);
  strip(-138, 13.5, -60, 13.5, 0.4);
  strip(-60, 13.5, 36, 12.2, 0.4);
  // Klappen der schweren Raketen im Vordeck
  for (let i = 0; i < 6; i++) for (const z of [-3.1, 3.1]) {
    b.paint(0x2e3436, { rough: 0.85, wear: 0.9 });
    strip(54 + i * 6, z, 58.6 + i * 6, z, 4.2, 0.05);
    b.paint(0x565e60, { rough: 0.7, wear: 0.9 });
    for (const k of [-1, 1]) strip(54 + i * 6, z + k * 2.1, 58.6 + i * 6, z + k * 2.1, 0.16, 0.065);
  }
  // Aufzüge an Steuerbord, vor und hinter der Insel
  for (const [x, z, w, d] of [[-72, 14.4, 16, 14], [38, 19.8, 16, 14]] as const) {
    b.paint(0x2a3032, { rough: 0.9, wear: 0.8 }).quad([x - w / 2, TOP + 0.05, z + d / 2], [x + w / 2, TOP + 0.05, z + d / 2], [x + w / 2, TOP + 0.05, z - d / 2], [x - w / 2, TOP + 0.05, z - d / 2]);
    b.paint(0xb08a3a, chalk);
    for (const k of [-1, 1]) {
      strip(x - w / 2, z + (k * d) / 2, x + w / 2, z + (k * d) / 2, 0.34, 0.09);
      strip(x + (k * w) / 2, z - d / 2, x + (k * w) / 2, z + d / 2, 0.34, 0.09);
    }
    // Öffnung zum Hangar in der Bordwand
    b.at({ x, y: 9.4, z: right(x) - 3.1 }, () => {
      b.paint(PLATE, SIDE).soft(0, -0.6, 0, w + 2, 7.4, 1.6, 0.2, 1);
      dark();
      b.soft(0, 0, 0.72, w, 6.0, 0.2, 0.05, 1);
      b.paint(0xffb468, { rough: 0.5, glow: 0.5 }).soft(0, 5.2, 0.84, w * 0.8, 0.16, 0.06, 0.02, 1);
    });
  }
  // Nischen für die Boote unter dem Flugdeck
  for (const [dir, list] of [[1, [-104, 76]], [-1, [-92, -34, 24]]] as const) for (const x of list) {
    const z = hull.half(hull.station(x, 10), 9.4);
    b.at({ x, y: 9.2, z: dir * (z - 0.1), ry: dir > 0 ? 0 : Math.PI }, () => {
      b.paint(PLATE, SIDE).soft(0, -0.4, 0, 17, 5.0, 1.0, 0.16, 1);
      dark();
      b.soft(0, 0, 0.45, 15.6, 4.2, 0.14, 0.04, 1);
    });
    tender(b, x, 10.2, dir * (z + 1.5), 9.6);
    b.paint(PLATE, SIDE).box(x, 9.3, dir * (z + 1.5), 13, 0.24, 3.2, { bottom: true });
  }
  // Fangseile
  b.fine(() => {
    b.paint(0x111415, STEEL);
    for (const x of [-116, -104, -92, -80]) b.cyl([x + 1.6, TOP + 0.14, lane(x) - 12], [x - 1.6, TOP + 0.14, lane(x) + 12], 0.09, 0.09, 5);
  });
  // Nummer vor der Schanze, von vorn zu lesen
  b.paint(0xc9ccc4, chalk);
  digits('37', (u, v, w, h) => {
    const k = 4.6;
    const [x0, x1] = [104 - v * k, 104 - (v + h) * k];
    const [z0, z1] = [(1.2 - u - w) * k * 0.9, (1.2 - u) * k * 0.9];
    b.quad([x1, deckAt(x1) + 0.08, z1], [x0, deckAt(x0) + 0.08, z1], [x0, deckAt(x0) + 0.08, z0], [x1, deckAt(x1) + 0.08, z0]);
  });
  // Strahlabweiser hinter den Startplätzen, einer steht
  for (const [i, r] of runs.entries()) b.whole(() => b.at({ x: r[0] - 9.5, y: TOP, z: r[1], rz: i === 1 ? 0.95 : 0.03 }, () => {
    b.paint(0x4a5356, { rough: 0.6, wear: 1, rust: 0.2 });
    for (const z of [-2.6, 0, 2.6]) b.soft(2.2, 0.02, z, 4.4, 0.22, 2.4, 0.05, 1);
  }));

  // Insel an Steuerbord
  const Z = 26.2;
  shifted(b, Z, () => {
    const deckPaint = (): unknown => b.paint(0x474340, { rough: 0.88, wear: 1, rust: 0.08 });
    const h1: HouseSpec = { x0: -50, x1: 9, y0: TOP - 0.05, y1: 25.2, w: 6.0, side: 0.3, front: 0.6, back: 0.4, cutFront: [3, 2.2], cutBack: [2, 1.8], hit: true, rows: 3, cols: 9 };
    house(b, { ...h1, roof: deckPaint, win: { side: [{ y0: 1.6, y1: 2.2, w: 0.6, gap: 3.0, margin: 3, lit: 0.45 }, { y0: 4.5, y1: 5.1, w: 0.6, gap: 2.6, margin: 2.4, lit: 0.5 }] } }, wall);
    const h2: HouseSpec = { x0: -47, x1: 7.4, y0: 25.3, y1: 31, w: 5.7, side: 0.3, front: 0.6, back: 0.6, cutFront: [2.8, 2.0], cutBack: [1.8, 1.6], hit: true, rows: 3, cols: 8 };
    house(b, { ...h2, roof: deckPaint, win: { side: { y0: 2.3, y1: 2.9, w: 0.6, gap: 2.8, margin: 3, lit: 0.4 } } }, wall);
    // Brücke mit Fensterband, darüber die Flugleitung
    const h3: HouseSpec = { x0: -15, x1: 7.6, y0: 31, y1: 35, w: 6.6, side: -0.1, front: -0.3, back: 0.3, cutFront: [3.2, 2.8], cutBack: [1, 1], rows: 3, cols: 3, lip: 0.28 };
    const glass = { y0: 1.5, y1: 2.8, w: 1.15, gap: 0.14, margin: 0.06, lit: 0.12 } as const;
    house(b, { ...h3, roof: deckPaint, win: { front: glass, corner: glass, side: { ...glass, margin: 1.2 }, back: { ...glass, margin: 1 } } }, wall);
    // Turm mit vier flachen Radarfeldern an den schrägen Ecken
    const t0: P2[] = [[-9.4, 5.2], [0.4, 5.2], [4.6, 1.8], [4.6, -1.8], [0.4, -5.2], [-9.4, -5.2], [-13.6, -1.8], [-13.6, 1.8]];
    const t1 = t0.map((p): P2 => [-4.5 + (p[0] + 4.5) * 0.86, p[1] * 0.86]);
    wall();
    b.prism(t0, 35, 43, { top: t1, rows: 4, cols: 2, cap: false });
    b.paint(PLATE, trim).prism(t1.map((p): P2 => [-4.5 + (p[0] + 4.5) * 1.06, p[1] * 1.06]), 43, 43.5, { bottom: true });
    b.addShade([-13, 35, -4.4], [4, 43, 4.4]);
    b.addRoom([-12.6, 31.1, -4.6], [3.6, 42.6, 4.6]);
    b.addHit([-15, 31, -6.6], [7.6, 43.5, 6.6]);
    for (const [x, z, a] of [[2.05, 3.05, 0.68], [2.05, -3.05, Math.PI - 0.68], [-11.05, 3.05, -0.68], [-11.05, -3.05, Math.PI + 0.68]] as const) {
      b.at({ x, y: 35.7, z: z * 1.03, ry: a, rx: -0.07 }, () => array(b, {}, 5.0, 6.4));
    }
    rail(b, [...t1, t1[0]!].map((p): V3 => [-4.5 + (p[0] + 4.5) * 1.04, 43.5, p[1] * 1.04]), { h: 1, step: 1.8 });
    // Trommelantenne auf kegeligem Fuss
    b.whole(() => {
      wall();
      b.cyl([-3.6, 43.5, 0], [-3.6, 46.6, 0], 3.3, 2.5, 32);
      drum(b, -3.6, 46.6, 0, 2.75, 5.2, 0xaab0ad, 6);
      b.paint(PLATE, trim).cyl([-3.6, 51.8, 0], [-3.6, 52.5, 0], 2.2, 1.7, 28);
      b.cyl([-3.6, 52.5, 0], [-3.9, 62.4, 0], 0.32, 0.1, 10);
      yard(b, -3.7, 55.4, 2.6, 0.08);
      yard(b, -3.8, 58.6, 1.8, 0.07);
    }, -3.6);
    // hinterer Mast mit Netzantenne
    const m0: P2[] = [[-22.4, 3], [-18.8, 3], [-17.4, 1.6], [-17.4, -1.6], [-18.8, -3], [-22.4, -3], [-23.8, -1.6], [-23.8, 1.6]];
    wall();
    b.prism(m0, 31, 43.6, { top: m0.map((p): P2 => [-20.6 + (p[0] + 20.6) * 0.5, p[1] * 0.5]), rows: 4, cols: 1 });
    b.addShade([-23, 31, -2.4], [-18.2, 43.6, 2.4]);
    b.whole(() => {
      b.paint(PLATE, trim).soft(-20.6, 43.5, 0, 4.2, 0.22, 4.4, 0.06, 1);
      b.at({ x: -20.4, y: 46.6, z: 0, ry: 2.5 }, () => netAerial(b, 5.4, 2.8, 0xa3aaa8, 13, 5));
      b.paint(PLATE, trim).cyl([-22.2, 43.6, 0], [-22.6, 53.4, 0], 0.18, 0.08, 8);
      yard(b, -22.4, 50.6, 3.0, 0.08);
      yard(b, -20.6, 38.6, 4.6, 0.1);
    }, -20.6);
    // grosser Schornstein, nach aussen geneigt
    const f: HouseSpec = { x0: -44, x1: -26, y0: 31, y1: 40.4, w: 5.0, side: 0.7, front: 1.4, back: 0.9, cutFront: [2, 1.7], cutBack: [2, 1.7], hit: true, rows: 4, cols: 3, lip: 0.16 };
    house(b, { ...f, roof: dark as () => void }, wall);
    dark();
    b.prism([[-42.4, 4.0], [-28.4, 4.0], [-27.6, 3.2], [-27.6, -3.2], [-28.4, -4.0], [-42.4, -4.0], [-42.9, -3.2], [-42.9, 3.2]], 40.4, 42.3);
    b.paint(0x0a0c0d, { rough: 1 });
    for (const x of [-39.8, -35.2, -30.6]) for (const z of [-1.9, 1.9]) b.cyl([x, 42.2, z], [x - 0.5, 43.3, z + 0.4], 1.35, 1.3, 22);
    b.both(() => {
      for (const x of [-39.4, -31.4]) b.at(onSide(f, x, 32.6), () => louvre(b, 0, 0, 0, 0, 4.4, 4.0));
      for (const x of [-42, -24, -8]) b.at(onSide(h1, x, TOP), () => door(b, 0, 0, 0, 0, PLATE));
      rail(b, [[-46, 31, 5.3], [-15.4, 31, 5.3]], { step: 2 });
      // Satellitenfunk in Kuppeln
      radome(b, -24.8, 31, 3.6, 1.5);
      radome(b, -16.6, 31, 4.2, 1.0);
      radome(b, 5.4, 35.1, 4.6, 0.85);
      for (let i = 0; i < 2; i++) raft(b, -48.6, 25.3, 4.2 - i * 2.4, Math.PI / 2, 1);
      whip(b, -12, 43.5, 4.0, 8, -0.8, 1.0);
      b.at(onSide(h2, -12, 27), () => louvre(b, 0, 0, 0, 0, 3.4, 2.4));
    });
    // Nummer an der Insel, beidseits
    b.both((dir) => b.at(onSide(h1, 0, 18.85), () => {
      b.paint(0xd4d6ce, { rough: 0.6, wear: 0.6 });
      digits('37', (u, v, w, h) => {
        const k = 1.65;
        // gespiegelte Seite: von rechts nach links setzen, damit sie lesbar bleibt
        const a = dir > 0 ? u * k - 11 : -(u + w) * k - 5.4;
        b.quad([a, v * k, 0.09], [a + w * k, v * k, 0.09], [a + w * k, (v + h) * k, 0.09], [a, (v + h) * k, 0.09]);
      });
    }));
  });
  // Geschütze und Startzellen auf Auslegern an den vier Ecken
  const spots = [[104, 19.4, 0], [104, -19.4, 0], [-126, 22.8, Math.PI], [-126, -26.8, Math.PI]] as const;
  for (const [x, z] of spots) {
    const d = Math.sign(z);
    const zz = (v: number): number => z + d * v;
    b.paint(PLATE, SIDE).prism(d > 0
      ? [[x - 9.4, zz(1.8)], [x + 3.4, zz(1.8)], [x + 4.8, zz(-7)], [x - 11, zz(-7)]]
      : [[x - 11, zz(-7)], [x + 4.8, zz(-7)], [x + 3.4, zz(1.8)], [x - 9.4, zz(1.8)]], 12.6, 13.8, { bottom: true });
    rail(b, [[x - 9.2, 13.8, zz(-1)], [x - 9.1, 13.8, zz(1.6)], [x + 3.1, 13.8, zz(1.6)], [x + 3.2, 13.8, zz(-1)]], { step: 1.8 });
    b.at({ x: x - 5.8, y: 13.75, z: zz(-0.6) }, () => hatchField(b, 0, 0, 0, 3, 2, 1.4, 0.5, PLATE));
  }
  const guns = spots.map(([x, z, ry]) => pointGun({ x, y: 13.8, z, ry, s: 1.5 }, 0x7b868b));

  // Flugzeuge an Deck
  const fan = (list: readonly (readonly [number, number, number, boolean?])[]): void => { for (const [x, z, a, open] of list) flanker(b, x, z, a, open); };
  fan([[-88, 14.8, 0.5], [-98, 14.6, 0.5], [-108, 14.4, 0.5], [-118, 14.0, 0.55], [-128, 13.4, 0.6], [-138, 12.6, 0.6]]);
  fan([[20, 24.6, 2.5], [54, 18.6, 2.4], [64, 17.2, 2.4], [74, 15.8, 2.4]]);
  fan([[62, -17.8, -2.5], [73, -15.8, -2.5]]);
  fan([[45, 7.3, -0.04, true], [-40, -13.4, 0.05, true]]);
  helix(b, -58, 27.2, 0.25);
  helix(b, 86, 12.6, 2.5);
  helix(b, 27, 14.6, 0.9);
  // Schlepper
  for (const [x, z, a] of [[34, 1, 0.4], [-60, 7.4, 0.2], [2, 15.6, 1.2]] as const) b.at({ x, y: TOP, z, ry: a }, () => {
    b.paint(0xa8843a, { rough: 0.6, wear: 0.8 }).soft(0, 0.25, 0, 3.2, 0.8, 1.6, 0.1, 1);
    b.paint(0x1c2022, { rough: 0.8 });
    for (const [q, r] of [[-1, 0.8], [1, 0.8], [-1, -0.8], [1, -0.8]] as const) b.cyl([q, 0.34, r - 0.12], [q, 0.34, r + 0.12], 0.34, 0.34, 10);
  });
  // Netze am Deckrand
  b.fine(() => {
    b.paint(0x3f474a, STEEL);
    for (const dir of [1, -1] as const) {
      const edge = dir > 0 ? right : left;
      const n = 60;
      const at = (i: number): V3 => { const x = mix(-142, 138, i / n); return [x, deckAt(x) - 0.55, dir * (edge(x) + 1.0)]; };
      b.tube(Array.from({ length: n + 1 }, (_, i) => at(i)), 0.05, 4);
      for (let i = 0; i <= n; i++) { const p = at(i); b.cyl([p[0], p[1] + 0.35, dir * edge(p[0])], p, 0.05, 0.05, 4); }
    }
  });
  anchors(b, hull, 126, 11, 1.9);
  portholes(b, hull, 6.0, range(-120, 96, 34), 0.26, 0.4);
  staff(b, 149.6, deckAt(149.6), 3.2);

  hull.boxes(b, [0, 0.72, 0.87, 1]);
  // Flugdeck in drei Stücken, die Insel hat ihre eigenen
  b.addHit([-151, 11, -26], [-100, TOP, 22]);
  b.addHit([-100, 9, -34], [66, TOP, 34]);
  b.addHit([66, 11, -20], [151, TOP + 3, 20]);
  const spin = new Builder(5);
  sail(spin, 7, 3.2);
  const lights = (x: number, z: number, color: number, size: number): { x: number; y: number; z: number; color: number; size: number } => ({ x, y: deckAt(x) + 0.4, z, color, size });
  return {
    build: b, hull, guns, floor: 3.0, skin: GREY, shade: 2.0,
    look: { bottom: 0x5a231b, bootTop: 1.3, frame: 1.8, tear: 2.8 },
    lamps: [
      { x: -3.9, y: 62.7, z: Z, color: WHITE, size: 3.4 }, { x: 2, y: 36.4, z: Z + 6.9, color: GREEN, size: 2 }, { x: 60, y: 15.6, z: -24.8, color: RED, size: 2 },
      ...range(-140, 24, 7).flatMap((x) => [lights(x, lane(x) - 12.5, WARM, 1.5), lights(x, lane(x) + 12.5, WARM, 1.5)]),
      { x: 149.3, y: deckAt(149) + 3.4, z: 0, color: WHITE, size: 1.6 }
    ],
    spin: { build: spin, x: -10.6, y: 45.1, z: Z, speed: 0.8 }
  };
}
