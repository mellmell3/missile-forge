/** Kreuzer (186 m) und Flugzeugträger (302 m). Erfundene Entwürfe im Stil der Siebziger, ohne Kennungen. */
import { Builder, mix, smooth, type P2, type V3 } from './ship-build.ts';
import { Hull, taper, tuck } from './ship-hull.ts';
import {
  anchors, array, bollards, breakwater, deckNets, door, floodlight, gun, hatchField, house, hullRail, lattice, louvre, onSide,
  pointGun, portholes, radome, raft, rail, staff, STEEL, tender, vent, whip, winch, yard, type HouseSpec
} from './ship-kit.ts';
import { GREEN, RED, WARM, WHITE, type ShipModel } from './ship-types.ts';

export const bilge = (mid: number) => (t: number, s: number): number => {
  const n = 1.3 + mid * smooth(0, 0.28, s) * smooth(1, 0.5, s);
  return (1 - (1 - t) ** n) ** (1 / n);
};
export const range = (from: number, to: number, count: number): number[] => Array.from({ length: count }, (_, i) => mix(from, to, i / Math.max(1, count - 1)));
/** Gitterantenne: gewölbtes Feld aus Stäben, dreht um den Ursprung */
export function sail(b: Builder, wide: number, tall: number): void {
  b.paint(0x5b6468, STEEL).cyl([0, -1.6, 0], [0, 0, 0], 0.42, 0.36, 16);
  b.soft(-0.2, -0.3, 0, 1.3, 0.7, 1.5, 0.1, 2);
  const at = (u: number, v: number): V3 => [0.9 - 1.5 * u * u, 0.4 + v * tall, (u * wide) / 2];
  b.paint(0x8c9498, { rough: 0.45, metal: 0.5, wear: 0.3 });
  b.fine(() => {
    for (let i = 0; i <= 6; i++) b.tube(range(-1, 1, 9).map((u) => at(u, i / 6)), i % 6 ? 0.05 : 0.09, 5);
    for (let i = 0; i <= 14; i++) b.tube([at(i / 7 - 1, 0), at(i / 7 - 1, 0.5), at(i / 7 - 1, 1)], i % 7 ? 0.035 : 0.08, 5);
  });
  b.paint(0x5b6468, STEEL);
  for (const z of [-1, 1]) b.cyl([0, 0.1, 0.4 * z], [0.3, 0.6 + tall * 0.4, wide * 0.27 * z], 0.07, 0.06, 6);
  b.cyl([0.2, 0.2, 0], [2.6, 0.7, 0], 0.09, 0.07, 6);
  b.soft(2.6, 0.45, 0, 0.5, 0.6, 0.8, 0.08, 1);
}

export function cruiser(): ShipModel {
  const b = new Builder(24);
  const sheer = (s: number): number => 6.4 + 1.1 * smooth(0.2, 0.36, s) + 0.5 * smooth(0.58, 0.78, s) + 4.0 * Math.max(0, (s - 0.62) / 0.38) ** 1.9;
  const deck = (s: number): number => sheer(s) - 1.05 * smooth(0.87, 0.92, s);
  const wide = (s: number): number => 10.4 * taper(0.42, 2.0)(s) * tuck(0.86, 0.24)(s);
  const knuckle = (s: number): number => mix(4.2, sheer(s) - 2.0, smooth(0.4, 1, s));
  const hull = new Hull({
    length: 186, stations: 104,
    nodes: [
      { y: (s) => -6.4 + 3.2 * smooth(0.32, 0, s) + 1.9 * smooth(0.88, 1, s) ** 1.5, w: () => 0.16 },
      { y: () => 0, w: (s) => 9.3 * taper(0.38, 1.65)(s) * tuck(0.78, 0.26)(s), rows: 9, curve: bilge(2.1) },
      { y: knuckle, w: wide, rows: 8, crease: true, curve: (t, s) => t ** (0.95 + 0.6 * smooth(0.5, 1, s)) },
      { y: sheer, w: (s) => wide(s) - 0.24 * smooth(1, 0.8, s), rows: 3 }
    ],
    stem: (y) => (y > 0 ? -15 * (1 - y / 12.4) ** 1.12 : -15 + y * 0.5),
    stern: (y) => -0.2 * y,
    decks: [{ s0: 0, s1: 1, y: deck, cells: 16, edge: 0.03, paint: () => b.paint(0x4a3a34, { rough: 0.88, wear: 1, rust: 0.12, kind: 3 }) }]
  });
  const grey = 0x6d7678;
  const plate = 0x646d70;
  const deckPaint = (): unknown => b.paint(0x4a3a34, { rough: 0.88, wear: 1, rust: 0.12 });
  const wall = (): void => { b.paint(0x778082, { rough: 0.5, wear: 0.75, panel: 0.8, rust: 0.14 }); };
  const trim = { rough: 0.55, wear: 0.7, rust: 0.14 } as const;
  const dark = (): unknown => b.paint(0x141618, { rough: 0.95, wear: 1 });
  hull.build(b, {
    side: () => b.paint(grey, { rough: 0.45, wear: 0.85, panel: 1, rust: 0.26, kind: 1 }),
    inner: () => b.paint(plate, { rough: 0.6, wear: 0.8, panel: 0.4, rust: 0.2 }), deck: deckPaint
  });

  // Hangar und hinterer Aufbau
  const hangar: HouseSpec = { x0: -58, x1: -42, y0: 6.6, y1: 12.2, w: 6.6, side: 0.5, back: 0.3, cutBack: [0.8, 0.7], hit: true, rows: 3, cols: 4 };
  house(b, { ...hangar, roof: deckPaint, win: { side: { y0: 3.3, y1: 3.8, w: 0.55, gap: 2.1, margin: 1.5, lit: 0.5 } } }, wall);
  b.at({ x: -58, y: 6.7, z: 0, ry: -Math.PI / 2, rx: -0.05 }, () => {
    b.paint(0x475054, { rough: 0.6 }).soft(0, 0, 0, 7.2, 4.9, 0.16, 0.05, 1);
    b.paint(0x5d676c, { rough: 0.5, wear: 0.9, rust: 0.16 });
    for (let i = 0; i < 9; i++) b.soft(0, 0.12 + i * 0.52, 0.06, 6.9, 0.47, 0.12, 0.05, 1);
  });
  const aft: HouseSpec = { x0: -42, x1: -24, y0: 7.2, y1: 13.4, w: 7.4, side: 0.7, front: 0.4, hit: true, rows: 3, cols: 4 };
  house(b, { ...aft, roof: deckPaint, win: { side: { y0: 3.9, y1: 4.4, w: 0.55, gap: 2, margin: 1.4, lit: 0.4 } } }, wall);
  // hinterer Mast: Stumpf mit grosser Kuppelantenne
  const stump: P2[] = [[-39, 2.6], [-31, 2.6], [-29.6, 1.2], [-29.6, -1.2], [-31, -2.6], [-39, -2.6], [-40.4, -1.2], [-40.4, 1.2]];
  const pull = (foot: P2[], k: number, cx: number, mid: number): P2[] => foot.map((p) => [cx + (p[0] - mid) * k, p[1] * k]);
  wall();
  b.prism(stump, 13.4, 24.5, { top: pull(stump, 0.62, -35, -35), rows: 4 });
  b.addShade([-39.6, 13.4, -2.2], [-30.4, 24.5, 2.2]);
  b.addRoom([-39, 13.5, -2], [-31, 21, 2]);
  b.addHit([-40.4, 12.2, -3], [-29.6, 24.5, 3]);
  b.whole(() => {
    b.paint(plate, trim).soft(-35, 24.4, 0, 6, 0.24, 5, 0.08, 1);
    rail(b, [[-32.2, 24.6, 2.3], [-37.8, 24.6, 2.3], [-37.8, 24.6, -2.3], [-32.2, 24.6, -2.3], [-32.2, 24.6, 2.3]], { h: 0.95, step: 1.4 });
    b.paint(0x9aa2a4, { rough: 0.45, wear: 0.4 }).cyl([-35, 24.6, 0], [-35, 26.2, 0], 1.5, 1.7, 28);
    b.ball([-35, 28.1, 0], 2.5, 2.5, 2.5, 28, 16);
    yard(b, -35, 22.2, 4.4, 0.09);
  }, -35);
  b.both(() => array(b, { x: -35, y: 14.6, z: 2.35, rx: -0.1 }, 3.6, 3.2));

  // Schornsteine: breiter Block, zwei Auslässe nebeneinander
  const mid: HouseSpec = { x0: -24, x1: 6, y0: 7.35, y1: 11.6, w: 6.4, side: 0.3, hit: true, rows: 3, cols: 6 };
  house(b, { ...mid, roof: deckPaint, win: { side: { y0: 1.5, y1: 2.0, w: 0.55, gap: 2.2, margin: 1.4, lit: 0.45 } } }, wall);
  const funnel: HouseSpec = { x0: -20, x1: -4, y0: 11.7, y1: 20.2, w: 5.3, side: 0.9, front: 1.8, back: 0.8, cutFront: [1.8, 1.4], cutBack: [1.4, 1.2], hit: true, rows: 4, cols: 3, lip: 0.14 };
  house(b, { ...funnel, roof: dark as () => void }, wall);
  b.both(() => {
    dark();
    b.prism([[-17.9, 3.95], [-7.6, 3.95], [-7.2, 3.5], [-7.2, 0.7], [-17.9, 0.7]], 20.2, 21.5, {});
    b.paint(0x0c0e0f, { rough: 0.95 });
    for (const x of [-16, -12.6, -9.2]) b.cyl([x, 21.4, 2.3], [x - 0.3, 22.3, 2.3], 1.15, 1.15, 22);
    for (const x of [-15.6, -11.8, -8]) b.at(onSide(funnel, x, 13.2), () => louvre(b, 0, 0, 0, 0, 2.7, 3.2));
    for (const x of [-21.5, -13, 3]) b.at(onSide(mid, x, 7.4), () => door(b, 0, 0, 0, 0, plate));
    tender(b, -18, 9.4, 8.15, 8.8);
    b.whole(() => {
      for (const x of [-21.2, -14.8]) {
        b.paint(plate, { ...trim, rust: 0.3 }).box(x, 7.4, 8.2, 0.34, 1.0, 1.5);
        b.tube([[x, 7.4, 6.6], [x, 11.0, 6.7], [x, 12, 7.3], [x, 12.05, 8.6]], 0.17, 8, { caps: true });
      }
    });
    for (let i = 0; i < 5; i++) raft(b, -4 + i * 1.8, 11.7, 5.6, 0, 1.1);
    whip(b, -22.5, 11.7, 5.4, 8, -0.8, 0.6);
  });

  // Vorderer Aufbau mit Brücke
  const h1: HouseSpec = { x0: 8, x1: 50, y0: 7.5, y1: 12.6, w: 5.7, side: 0.3, front: 1.6, cutFront: [4.5, 3], rows: 3, cols: 6 };
  house(b, { ...h1, roof: deckPaint, win: { side: { y0: 2.9, y1: 3.4, w: 0.55, gap: 2.0, margin: 2.4, lit: 0.45 } } }, wall);
  const h2: HouseSpec = { x0: 13, x1: 46, y0: 12.7, y1: 17.2, w: 6.4, side: 0.5, front: 1.4, back: 0.3, cutFront: [4.2, 3], cutBack: [1, 1], rows: 3, cols: 4 };
  house(b, { ...h2, roof: deckPaint, win: { side: { y0: 2.1, y1: 2.6, w: 0.5, gap: 2.4, margin: 2, lit: 0.35 } } }, wall);
  const h3: HouseSpec = { x0: 24, x1: 42.6, y0: 17.3, y1: 21.2, w: 6.7, side: 0.1, front: -0.15, back: 0.3, cutFront: [3.4, 3.1], cutBack: [1, 1], rows: 3, cols: 3, lip: 0.24 };
  house(b, {
    ...h3, roof: deckPaint,
    win: {
      front: { y0: 1.7, y1: 2.9, w: 1.1, gap: 0.14, margin: 0.05, lit: 0.1 }, corner: { y0: 1.7, y1: 2.9, w: 1.05, gap: 0.14, margin: 0.05 },
      side: { y0: 1.7, y1: 2.85, w: 1.15, gap: 0.16, margin: 1.2, lit: 0.1 }, back: { y0: 1.8, y1: 2.7, w: 0.9, gap: 0.6, margin: 1.2 }
    }
  }, wall);
  // Turmmast, oben das grosse Gitterradar
  const t0: P2[] = [[17, 3.6], [30.5, 3.6], [33, 1.8], [33, -1.8], [30.5, -3.6], [17, -3.6], [15, -1.8], [15, 1.8]];
  wall();
  b.prism(t0, 17.3, 28.5, { top: pull(t0, 0.72, 22.6, 24), cap: false, rows: 4, cols: 2 });
  b.prism(pull(t0, 0.72, 22.6, 24), 28.5, 38.5, { top: pull(t0, 0.36, 21.6, 24), rows: 3 });
  b.addShade([16.2, 17.3, -3.2], [31.6, 28.5, 3.2]);
  b.addShade([18, 28.5, -2], [27, 38.5, 2]);
  b.addRoom([16, 17.4, -3], [31, 28, 3]);
  b.addHit([15, 21.2, -3.4], [32.5, 38.5, 3.4]);
  b.both(() => {
    array(b, { x: 23, y: 22.4, z: 3.28, rx: -0.09 }, 5.2, 4.2);
    b.paint(plate, { ...trim, panel: 0.4 }).prism([[34.2, 9.3], [38.4, 9.3], [39, 6.3], [33.6, 6.3]], 17.3, 18.6, { bottom: true });
    radome(b, 16.5, 17.3, 4.9, 1.05);
    radome(b, 38.6, 21.3, 3.4, 0.7);
    whip(b, 20.8, 17.3, 5.6, 8.5, -1.1, 0.7);
    rail(b, [[13.6, 17.3, 5.8], [24, 17.3, 5.8]], { step: 1.8 });
    b.at(onSide(h1, 18, 7.6), () => door(b, 0, 0, 0, 0, plate));
    b.at(onSide(h2, 26, 14.2), () => louvre(b, 0, 0, 0, 0, 2.4, 1.5));
  });
  b.at({ x: 31.2, y: 22.6, z: 0, ry: Math.PI / 2, rx: -0.335 }, () => array(b, { y: 0, z: -0.02 }, 2.8, 3.8));
  b.whole(() => {
    b.paint(plate, trim).soft(21.6, 38.45, 0, 7.4, 0.26, 4.6, 0.08, 1);
    rail(b, [[25, 38.7, 2.1], [18.2, 38.7, 2.1], [18.2, 38.7, -2.1], [25, 38.7, -2.1], [25, 38.7, 2.1]], { h: 1, step: 1.3 });
    b.paint(plate, trim).cyl([18.4, 38.6, 0], [17.8, 49.2, 0], 0.34, 0.12, 12);
    yard(b, 18.2, 43.2, 3.2, 0.09);
    yard(b, 18.0, 46.4, 2.1, 0.07);
    yard(b, 22, 34.4, 5.4, 0.12);
  }, 21.6);

  // Schwere Startrohre, paarweise schräg nach vorn: das Erkennungszeichen
  b.both(() => {
    for (let i = 0; i < 4; i++) b.whole(() => {
      const x = 12.5 + i * 11.2;
      for (const [z, up] of [[7.35, 0], [9.35, 0.0]] as const) {
        const tip = (d: number): V3 => [x + d * 0.968, 8.9 + up + d * 0.25, z];
        b.paint(0x6f7a72, { rough: 0.52, wear: 0.7, rust: 0.14, panel: 0.3 }).cyl(tip(0), tip(12.4), 0.98, 0.98, 24);
        b.paint(0x4b5558, { rough: 0.55, wear: 0.6 });
        for (const d of [0.4, 4.3, 8.4, 11.8]) b.cyl(tip(d), tip(d + 0.36), 1.07, 1.07, 24);
        b.paint(0x33393c, { rough: 0.6 }).ball(tip(12.3), 0.95, 0.95, 0.95, 20, 8);
      }
      b.paint(plate, { ...trim, rust: 0.24 });
      for (const d of [1.6, 8.2]) b.prism([[x + d - 0.3, 10.2], [x + d + 0.3, 10.2], [x + d + 0.3, 6.4], [x + d - 0.3, 6.4]], 7.4, 8.4 + d * 0.25);
      b.addShade([x, 8.4, 6.4], [x + 11.5, 11.2, 10.2]);
      b.addShade([x, 8.4, -10.2], [x + 11.5, 11.2, -6.4]);
    });
  });
  b.addHit([8, 7.4, -10.35], [58, 13, 10.35]);
  b.addHit([13.1, 12.7, -6.5], [45, 21.2, 6.5]);

  // Vordeck
  hatchField(b, 59.6, deck(0.82) - 0.05, 0, 3, 5, 1.5, 0.7, plate);
  const main = gun(b, { x: 70.4, y: deck(0.878) - 0.05, z: 0, s: 1.75 }, 0x737d80, 6.2, 0.06);
  breakwater(b, 77.4, deck(0.916) - 0.02, 3.2, 1.1, plate);
  winch(b, 81, deck(0.936) - 0.03, 0, 2.2, 0.5, 0x646c70);
  const near = (z: number): ReturnType<typeof pointGun> => pointGun({ x: 48.5, y: 12.72, z, s: 1.2 }, 0x778082);
  const back = (z: number): ReturnType<typeof pointGun> => pointGun({ x: -48, y: 12.3, z, ry: Math.PI, s: 1.3 }, 0x778082);
  const guns = [main, near(3.1), near(-3.1), back(3.4), back(-3.4)];
  b.both(() => {
    for (const x of [84, 75, 64, -26, -61, -88]) {
      const s = hull.station(x, 8);
      bollards(b, x, deck(s), Math.max(0.5, hull.half(s, deck(s)) - 0.85), 1.25);
    }
    vent(b, 64.8, deck(hull.station(64.8, 8)), 4.2, 0.34, 1.05, grey);
    for (const z of [2.4, 5.2]) floodlight(b, -57.8, 12.3, z, -Math.PI / 2, 0.85);
  });
  anchors(b, hull, 76, 7.4, 1.35);
  hullRail(b, hull, 0.765, 0.872, { in: 0.16, step: 2.2 });
  hullRail(b, hull, 0.2, 0.55, { in: 0.16, step: 2.4 });
  deckNets(b, hull, 0.01, 0.17, deck, 1.25);
  portholes(b, hull, 5.3, range(-50, 52, 30), 0.23, 0.42);

  staff(b, 90, deck(0.984) - 0.05, 3.4);
  staff(b, -91.6, deck(0), 3.8);
  hull.boxes(b, [0, 0.68, 1]);
  const spin = new Builder(5);
  sail(spin, 9.4, 4.4);
  return {
    build: b, hull, guns, floor: 2.8, skin: grey, shade: 1.6,
    look: { bottom: 0x5a231b, bootTop: 1.0, frame: 1.5, tear: 2.2, pad: [-75, 6.4, 0.22, 1] },
    lamps: [
      { x: 17.8, y: 49.4, z: 0, color: WHITE, size: 3.0 }, { x: -35, y: 31, z: 0, color: WHITE, size: 2.4 },
      { x: 36.4, y: 18.9, z: 9.5, color: GREEN, size: 1.9 }, { x: 36.4, y: 18.9, z: -9.5, color: RED, size: 1.9 },
      ...[2.4, 5.2, -2.4, -5.2].map((z) => ({ x: -58.1, y: 12.6, z, color: WARM, size: 2.0 })),
      { x: 89.8, y: deck(0.984) + 3.45, z: 0, color: WHITE, size: 1.4 }, { x: -91.8, y: deck(0) + 3.9, z: 0, color: WHITE, size: 1.4 }
    ],
    spin: { build: spin, x: 22.4, y: 40.4, z: 0, speed: 0.9 }
  };
}

// ───────────── Flugzeugträger ─────────────

/** Höhe des Flugdecks und der Galerie darunter */
const TOP = 18.4;
const LIP = 16.6;
const line = (points: readonly P2[]) => (x: number): number => {
  for (let i = 1; i < points.length; i++) {
    const [a, c] = [points[i - 1]!, points[i]!];
    if (x <= c[0]) return mix(a[1], c[1], Math.max(0, (x - a[0]) / (c[0] - a[0])));
  }
  return points.at(-1)![1];
};
/** Kante des Flugdecks: Steuerbord und Backbord (Schrägdeck) */
const right = line([[-151, 15], [-140, 20.5], [-60, 21.5], [-46, 33.5], [16, 33.5], [28, 27], [92, 22.5], [140, 14.5], [151, 11.5]]);
const left = line([[-151, 15], [-138, 24], [-60, 33.5], [38, 33.5], [66, 27], [100, 19], [140, 14.5], [151, 11.5]]);
/** Landebahn schräg über das Deck: Mitte bei x */
const lane = (x: number): number => -1.5 - (x + 151) * 0.103;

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
/** abgestelltes Flugzeug mit hochgeklappten Flügeln, Nase +X; armed = Flügel ausgeklappt */
function parked(b: Builder, x: number, z: number, turn: number, spread = false, s = 1): void {
  b.whole(() => b.at({ x, y: TOP, z, ry: turn, s }, () => {
    const skin = { rough: 0.5, wear: 0.5, panel: 0.4 } as const;
    b.paint(0x8f989a, skin).tube([[8.6, 1.9, 0], [6.4, 2.0, 0], [3, 2.15, 0], [-2, 2.1, 0], [-6.4, 2.05, 0], [-7.6, 2.05, 0]], 0.95, 12, { caps: true, radius: (t) => (t < 0.05 ? 0.08 : t < 0.25 ? 0.62 : t < 0.9 ? 1 : 0.7) });
    b.glass().ball([4.0, 2.85, 0], 1.5, 0.62, 0.5, 14, 6, 80, 180);
    b.paint(0x7d8688, skin).both(() => {
      // Lufteinlauf, Flügel, Leitwerk
      b.soft(0.4, 1.35, 1.05, 5.4, 1.25, 0.8, 0.2, 2);
      b.prism([[-3.6, 3.6], [-0.6, 3.6], [2.4, 0.9], [-3.8, 0.9]], 1.95, 2.13, { bottom: true });
      if (spread) b.prism([[-3.4, 6.6], [-2.2, 6.6], [-0.6, 3.6], [-3.6, 3.6]], 1.97, 2.11, { bottom: true });
      else b.quad([-3.5, 2.1, 3.55], [-0.7, 2.1, 3.55], [-2.2, 4.9, 3.2], [-3.4, 4.9, 3.2]);
      if (!spread) b.quad([-0.7, 2.1, 3.62], [-3.5, 2.1, 3.62], [-3.4, 4.9, 3.27], [-2.2, 4.9, 3.27].map(Number) as unknown as V3);
      b.prism([[-7.9, 3.2], [-6.9, 3.2], [-5.0, 0.8], [-7.7, 0.8]], 1.9, 2.04, { bottom: true });
      b.quad([-7.4, 2.7, 0.8], [-4.4, 2.7, 0.8], [-6.6, 5.0, 1.1], [-7.7, 5.0, 1.1]);
      b.quad([-4.4, 2.7, 0.74], [-7.4, 2.7, 0.74], [-7.7, 5.0, 1.04], [-6.6, 5.0, 1.04]);
      b.paint(0x24282a, { rough: 0.8 }).cyl([-1.6, 0, 1.6], [-1.6, 1.5, 1.4], 0.12, 0.12, 6);
      b.cyl([-1.6, 0.4, 1.45], [-1.6, 0.4, 1.8], 0.42, 0.42, 12);
      b.paint(0x7d8688, skin);
    });
    b.paint(0x24282a, { rough: 0.8 }).cyl([5.2, 0, 0], [5.2, 1.5, 0], 0.1, 0.1, 6);
    b.cyl([5.2, 0.34, -0.2], [5.2, 0.34, 0.2], 0.34, 0.34, 12);
    b.paint(0x1a1c1e, { rough: 0.9 }).cyl([-7.6, 2.05, 0], [-8.3, 2.05, 0], 0.62, 0.55, 12);
  }), x);
}
/** Hubschrauber mit gefalteten Blättern */
function chopper(b: Builder, x: number, z: number, turn: number): void {
  b.whole(() => b.at({ x, y: TOP, z, ry: turn }, () => {
    b.paint(0x76807f, { rough: 0.5, wear: 0.5, panel: 0.4 }).soft(1.4, 0.7, 0, 7.6, 2.3, 2.2, 0.7, 3);
    b.tube([[-2, 2.2, 0], [-6, 2.4, 0], [-9.4, 2.9, 0]], 0.75, 10, { caps: true, radius: (t) => 1 - 0.6 * t });
    b.prism([[-10, 0.1], [-8.6, 0.1], [-8.6, -0.1], [-10, -0.1]], 2.8, 5.0);
    b.glass().ball([4.4, 1.9, 0], 1.3, 0.9, 0.95, 14, 8);
    b.paint(0x2a2f31, { rough: 0.7 }).cyl([1, 3, 0], [1, 3.8, 0], 0.3, 0.25, 10);
    for (const z2 of [-0.5, -0.2, 0.2, 0.5]) b.box(-3.4, 3.62, z2, 9, 0.07, 0.26);
    b.both(() => b.cyl([2.2, 0.35, 1], [2.2, 0.35, 1.3], 0.36, 0.36, 10));
  }), x);
}
/** Ziffern aus Strichen, liegend gelesen; n zweistellig, h = Höhe quer zum Schiff */
const SEGMENTS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
function digits(b: Builder, n: string, put: (u: number, v: number, w: number, h: number) => void): void {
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
  const L = 302;
  const half = (s: number): number => 19.5 * taper(0.55, 1.9)(s) * tuck(0.8, 0.16)(s);
  const gallery = (s: number): number => 11.6 + 1.4 * smooth(0.8, 1, s);
  const hull = new Hull({
    length: L, stations: 92,
    nodes: [
      { y: (s) => -9.5 + 4.4 * smooth(0.22, 0, s) + 2.4 * smooth(0.9, 1, s) ** 1.5, w: () => 0.2 },
      { y: () => 0, w: (s) => 18.6 * taper(0.5, 1.75)(s) * tuck(0.7, 0.2)(s), rows: 8, curve: bilge(2.4) },
      { y: (s) => mix(7, 9.5, smooth(0.6, 1, s)), w: half, rows: 7, crease: true, curve: (t, s) => t ** (1 + 0.9 * smooth(0.6, 1, s)) },
      { y: gallery, w: (s) => half(s) + 0.8 * smooth(0.8, 1, s), rows: 3 }
    ],
    stem: (y) => (y > 0 ? -24 * (1 - y / 13.2) ** 1.15 : -24 + y * 0.4),
    stern: (y) => 0.35 * Math.max(0, y),
    // das Flugdeck liegt darüber; dieses hier sieht man nur am Bruch
    decks: [{ s0: 0, s1: 1, y: gallery, cells: 4, edge: 0.05 }]
  });
  const grey = 0x6b757a;
  const plate = 0x626c71;
  const side = { rough: 0.48, wear: 0.85, panel: 0.9, rust: 0.24 } as const;
  const wall = (): void => { b.paint(0x737d82, { rough: 0.5, wear: 0.7, panel: 0.8, rust: 0.14 }); };
  const trim = { rough: 0.55, wear: 0.7, rust: 0.14 } as const;
  const tar = (): unknown => b.paint(0x33393b, { rough: 0.92, wear: 1, rust: 0.05 });
  const dark = (): unknown => b.paint(0x15181a, { rough: 0.95, wear: 0.6 });
  hull.build(b, {
    side: () => b.paint(grey, { ...side, kind: 1 }), inner: () => b.paint(plate, side), deck: tar as () => void
  });

  // Flugdeck: Fläche, Kante, schräge Unterseite bis zur Bordwand
  const xs = range(-151, 151, 87);
  tar();
  b.surface(Array.from({ length: 11 }, (_, j) => xs.map((x): V3 => [x, TOP, mix(right(x), -left(x), j / 10)])), { uv: (p) => [p[0], p[2]] });
  for (const dir of [1, -1] as const) {
    const edge = dir > 0 ? right : left;
    const run = dir > 0 ? xs : [...xs].reverse();
    b.paint(plate, side).surface([run.map((x): V3 => [x, LIP, dir * edge(x)]), run.map((x): V3 => [x, TOP, dir * edge(x)])], { uv: (p) => [p[0], p[1]] });
    const inner = (x: number): number => {
      const s = hull.station(Math.max(-150.5, Math.min(149, x)), 9);
      return Math.min(edge(x) - 0.2, hull.half(s, 9.2));
    };
    b.paint(plate, side).surface([0, 0.5, 1].map((t) => run.map((x): V3 => [x, mix(9.0, LIP, t), dir * mix(inner(x), edge(x), t ** 1.25)])), { uv: (p) => [p[0], p[1] + p[2]] });
  }
  for (const end of [-1, 1] as const) {
    const x = end * 151;
    b.paint(plate, side).quad([x, LIP, end * -left(x)].map((v, i) => (i === 2 ? (end > 0 ? right(x) : -left(x)) : v)) as unknown as V3, [x, LIP, end > 0 ? -left(x) : right(x)], [x, TOP, end > 0 ? -left(x) : right(x)], [x, TOP, end > 0 ? right(x) : -left(x)], 6, 1);
    // Unterseite am Überhang
    const back = end * 141;
    const [z0, z1] = [right(x), -left(x)];
    const rows: V3[][] = [[[Math.min(x, back), 11, z0], [Math.max(x, back), 11, z0]], [[Math.min(x, back), 11, z1], [Math.max(x, back), 11, z1]]];
    b.surface(rows.map((r) => r.map((p): V3 => [p[0], p[0] === x ? LIP : 11, p[2]])).reverse().map((r) => [...r]), { uv: (p) => [p[0], p[2]] });
  }

  // Zeichnung auf dem Deck, knapp darüber
  const strip = (x0: number, z0: number, x1: number, z1: number, w: number, lift = 0.07): void => {
    const d = Math.hypot(x1 - x0, z1 - z0);
    const [nx, nz] = [(-(z1 - z0) / d) * (w / 2), ((x1 - x0) / d) * (w / 2)];
    b.quad([x0 + nx, TOP + lift, z0 + nz], [x1 + nx, TOP + lift, z1 + nz], [x1 - nx, TOP + lift, z1 - nz], [x0 - nx, TOP + lift, z0 - nz]);
  };
  const [from, to] = [-149, 40];
  b.paint(0x262b2d, { rough: 0.95, wear: 1 });
  for (const k of [-3.4, 3.4]) strip(-128, lane(-128) + k, -20, lane(-20) + k * 0.8, 2.4, 0.04);
  const chalk = { rough: 0.8, wear: 0.9 } as const;
  b.paint(0xc9ccc4, chalk);
  for (const k of [-11.5, 11.5]) strip(from, lane(from) + k, to, lane(to) + k, 0.7);
  for (let x = from + 6; x < to - 8; x += 14) strip(x, lane(x), x + 8, lane(x + 8), 0.55);
  for (let i = -4; i <= 4; i++) if (i) strip(from + 1, lane(from) + i * 2.3, from + 12, lane(from + 12) + i * 2.3, 0.9);
  // Katapulte vorn und auf dem Schrägdeck
  const cats = [[44, 9.4, 148, 6.6], [44, -9.4, 148, -6.6], [-38, -20.2, 44, -28.7]] as const;
  for (const c of cats) {
    b.paint(0x1c2022, { rough: 0.7, metal: 0.4 });
    strip(c[0], c[1], c[2], c[3], 0.9, 0.09);
    b.paint(0xc9ccc4, chalk);
    for (const k of [-1.7, 1.7]) strip(c[0], c[1] + k, c[2], c[3] + k, 0.22);
  }
  b.paint(0xb08a3a, chalk);
  strip(-138, 13.5, -52, 13.5, 0.4);
  strip(-52, 13.5, 30, 11.4, 0.4);
  // Aufzüge
  for (const [x, z, w, d] of [[-92, 13.2, 17, 14.5], [27, 19.4, 19, 13], [68, 17.6, 17, 11], [-78, -25.5, 18, 13]] as const) {
    b.paint(0x2a3032, { rough: 0.9, wear: 0.8 }).quad([x - w / 2, TOP + 0.05, z + d / 2], [x + w / 2, TOP + 0.05, z + d / 2], [x + w / 2, TOP + 0.05, z - d / 2], [x - w / 2, TOP + 0.05, z - d / 2]);
    b.paint(0xb08a3a, chalk);
    for (const k of [-1, 1]) {
      strip(x - w / 2, z + (k * d) / 2, x + w / 2, z + (k * d) / 2, 0.34, 0.09);
      strip(x + (k * w) / 2, z - d / 2, x + (k * w) / 2, z + d / 2, 0.34, 0.09);
    }
    // Öffnung zum Hangar in der Bordwand
    const dir = Math.sign(z);
    const at = dir > 0 ? right(x) : left(x);
    b.at({ x, y: 9.6, z: dir * (at - 0.9), ry: dir > 0 ? 0 : Math.PI }, () => {
      b.paint(plate, side).soft(0, -0.6, 0, w + 2, 7.8, 1.6, 0.2, 1);
      dark();
      b.soft(0, 0, 0.72, w, 6.2, 0.2, 0.05, 1);
      b.paint(0xffb468, { rough: 0.5, glow: 0.5 }).soft(0, 5.4, 0.84, w * 0.8, 0.16, 0.06, 0.02, 1);
    });
  }
  // Fangseile
  b.fine(() => {
    b.paint(0x111415, STEEL);
    for (const x of [-112, -102, -92, -82]) b.cyl([x + 1.6, TOP + 0.14, lane(x) - 11], [x - 1.6, TOP + 0.14, lane(x) + 11], 0.09, 0.09, 5);
  });
  // Nummer am Bug, von vorn zu lesen
  b.paint(0xc9ccc4, chalk);
  digits(b, '37', (u, v, w, h) => {
    const k = 5.4;
    const [x0, x1] = [126 - v * k, 126 - (v + h) * k];
    const [z0, z1] = [(1.2 - u - w) * k * 0.9, (1.2 - u) * k * 0.9];
    b.quad([x1, TOP + 0.08, z1], [x0, TOP + 0.08, z1], [x0, TOP + 0.08, z0], [x1, TOP + 0.08, z0]);
  });
  // Strahlabweiser hinter den Katapulten, einer steht
  for (const [i, c] of cats.entries()) b.whole(() => b.at({ x: c[0] - 7, y: TOP, z: c[1], rz: i === 1 ? 0.95 : 0.03 }, () => {
    b.paint(0x4a5356, { rough: 0.6, wear: 1, rust: 0.2 });
    for (const z of [-2.6, 0, 2.6]) b.soft(2.2, 0.02, z, 4.4, 0.22, 2.4, 0.05, 1);
  }));

  // Insel an Steuerbord
  const Z = 26.4;
  shifted(b, Z, () => {
    const deckPaint = (): unknown => b.paint(0x3a4144, { rough: 0.88, wear: 1, rust: 0.08 });
    const h1: HouseSpec = { x0: -44, x1: 6, y0: TOP - 0.05, y1: 25.4, w: 5.4, side: 0.2, front: 0.5, cutFront: [2.4, 1.8], cutBack: [1.6, 1.4], hit: true, rows: 3, cols: 8 };
    house(b, { ...h1, roof: deckPaint, win: { side: { y0: 4.2, y1: 4.8, w: 0.6, gap: 2.6, margin: 2.4, lit: 0.5 } } }, wall);
    const h2: HouseSpec = { x0: -40, x1: 3, y0: 25.5, y1: 30.4, w: 5.0, side: 0.2, front: 0.4, back: 0.4, cutFront: [2.2, 1.6], cutBack: [1.4, 1.2], hit: true, rows: 3, cols: 7 };
    house(b, { ...h2, roof: deckPaint, win: { side: { y0: 2.1, y1: 2.7, w: 0.6, gap: 2.8, margin: 3, lit: 0.4 } } }, wall);
    const h3: HouseSpec = { x0: -17, x1: 3.6, y0: 30.5, y1: 34.8, w: 6.0, side: -0.1, front: -0.3, back: 0.3, cutFront: [2.8, 2.4], cutBack: [1, 1], hit: true, rows: 3, cols: 3, lip: 0.26 };
    const glass = { y0: 1.7, y1: 3.0, w: 1.15, gap: 0.14, margin: 0.06, lit: 0.12 } as const;
    house(b, { ...h3, roof: deckPaint, win: { front: glass, corner: glass, side: { ...glass, margin: 1.2 }, back: { ...glass, margin: 1 } } }, wall);
    const h4: HouseSpec = { x0: -13, x1: 0.6, y0: 35, y1: 38.6, w: 4.6, side: -0.1, front: -0.2, back: 0.2, cutFront: [2.2, 1.8], cutBack: [0.8, 0.8], rows: 2, lip: 0.2 };
    house(b, { ...h4, roof: deckPaint, win: { front: glass, corner: glass, side: { ...glass, margin: 0.8 } } }, wall);
    // Schornstein in der Insel, oben schwarz und nach aussen geneigt
    const f: HouseSpec = { x0: -37, x1: -22, y0: 30.5, y1: 40.5, w: 4.2, side: 0.5, front: 1, back: 0.6, cutFront: [1.6, 1.3], cutBack: [1.6, 1.3], hit: true, rows: 4, cols: 2, lip: 0.14 };
    house(b, { ...f, roof: dark as () => void }, wall);
    dark();
    b.prism([[-36.4, 3.78], [-22.9, 3.78], [-22.9, -3.78], [-36.4, -3.78]], 38.6, 40.7, { cap: false });
    b.paint(0x0c0e0f, { rough: 0.95 });
    for (const x of [-33.4, -29.6, -25.8]) for (const z of [-1.6, 1.6]) b.cyl([x, 40.5, z], [x - 0.4, 41.7, z + 0.3], 1.2, 1.2, 20);
    b.both(() => {
      for (const x of [-32.6, -26.4]) b.at(onSide(f, x, 32.2), () => louvre(b, 0, 0, 0, 0, 3.4, 3.6));
      for (const x of [-38, -20, -4]) b.at(onSide(h1, x, TOP), () => door(b, 0, 0, 0, 0, plate));
      rail(b, [[-39.6, 30.5, 4.7], [-17.6, 30.5, 4.7]], { step: 2 });
      radome(b, -18.6, 30.5, 3.4, 0.9);
      for (let i = 0; i < 2; i++) raft(b, -41.4, 25.5, 3.6 - i * 2.4, Math.PI / 2, 1);
    });
    // Mast auf dem Turm
    lattice(b, -8.4, 38.6, 55, 1.9, 0.8, plate, 7);
    b.whole(() => {
      b.paint(plate, trim).soft(-8.4, 54.9, 0, 3.6, 0.24, 3.8, 0.08, 1);
      yard(b, -8.4, 50.4, 5.2, 0.12);
      yard(b, -8.4, 46.2, 3.8, 0.1);
      b.paint(plate, trim).cyl([-8.8, 55, 0], [-9.1, 63, 0], 0.26, 0.1, 10);
      yard(b, -9, 59, 2.2, 0.07);
      radome(b, -7.2, 55.1, 0, 0.8);
    }, -8.4);
    b.at({ x: -14, y: 38.6, z: 0 }, () => { for (const z of [-3, 3]) whip(b, 0, 0, z, 9, -0.9, z * 0.15); });
    // Nummer an der Insel, beidseits
    b.both((dir) => b.at(onSide(h1, 0, 18.85), () => {
      b.paint(0xd4d6ce, { rough: 0.6, wear: 0.6 });
      digits(b, '37', (u, v, w, h) => {
        const k = 1.65;
        // gespiegelte Seite: von rechts nach links setzen, damit sie lesbar bleibt
        const a = dir > 0 ? u * k - 11 : -(u + w) * k - 5.4;
        b.quad([a, v * k, 0.06], [a + w * k, v * k, 0.06], [a + w * k, (v + h) * k, 0.06], [a, (v + h) * k, 0.06]);
      });
    }));
  });
  // Geschütze auf Auslegern an den vier Ecken
  const spots = [[104, 20.2, 0], [104, -20.2, 0], [-126, 22.6, Math.PI], [-126, -26.4, Math.PI]] as const;
  for (const [x, z] of spots) {
    const d = Math.sign(z);
    b.paint(plate, side).prism(d > 0 ? [[x - 3.4, z + 2.4], [x + 3.4, z + 2.4], [x + 4.4, z - 6], [x - 4.4, z - 6]] : [[x - 4.4, z + 6], [x + 4.4, z + 6], [x + 3.4, z - 2.4], [x - 3.4, z - 2.4]], 13.6, 14.6, { bottom: true });
    rail(b, [[x - 3.2, 14.6, z], [x - 3.1, 14.6, z + d * 2.2], [x + 3.1, 14.6, z + d * 2.2], [x + 3.2, 14.6, z]], { step: 1.6 });
  }
  const guns = spots.map(([x, z, ry]) => pointGun({ x, y: 14.6, z, ry, s: 1.5 }, 0x737d82));

  // Flugzeuge an Deck
  const fan = (list: readonly (readonly [number, number, number, boolean?])[]): void => { for (const [x, z, a, open] of list) parked(b, x, z, a, open); };
  fan([[-56, 15.6, 0.5], [-66, 15.6, 0.5], [-76, 15.4, 0.5], [-106, 15.0, 0.55], [-116, 14.8, 0.55], [-126, 14.2, 0.6], [-136, 13.4, 0.6]]);
  fan([[13, 25, 2.5], [40, 20.6, 2.5], [51, 20.2, 2.5], [84, 16.8, 2.4], [94, 15.8, 2.4]]);
  fan([[74, -18.6, -2.5], [86, -16.2, -2.5], [98, -13.4, -2.5]]);
  // zwei startklar auf dem Katapult
  fan([[48, 9.3, -0.03, true], [-32, -20.8, 0.104, true]]);
  chopper(b, -52, 27.5, 0.25);
  chopper(b, 16, 17.5, 0.9);
  // Schlepper
  for (const [x, z, a] of [[34, 5, 0.4], [-60, 6.4, 0.2], [2, 15.6, 1.2]] as const) b.at({ x, y: TOP, z, ry: a }, () => {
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
      const at = (i: number): V3 => { const x = mix(-146, 146, i / n); return [x, TOP - 0.55, dir * (edge(x) + 1.0)]; };
      b.tube(Array.from({ length: n + 1 }, (_, i) => at(i)), 0.05, 4);
      for (let i = 0; i <= n; i++) { const p = at(i); b.cyl([p[0], TOP - 0.2, dir * edge(p[0])], p, 0.05, 0.05, 4); }
    }
  });
  anchors(b, hull, 128, 8.6, 1.8);
  portholes(b, hull, 6.2, range(-120, 96, 34), 0.26, 0.4);
  staff(b, 149.5, TOP, 3.2);

  hull.boxes(b, [0, 0.72, 1]);
  // Flugdeck in drei Stücken, die Insel hat ihre eigenen
  b.addHit([-151, 11, -26], [-100, TOP, 22]);
  b.addHit([-100, 9, -34], [66, TOP, 34]);
  b.addHit([66, 11, -20], [151, TOP, 20]);
  const spin = new Builder(5);
  sail(spin, 7, 3.2);
  const lights = (x: number, z: number, color: number, size: number): { x: number; y: number; z: number; color: number; size: number } => ({ x, y: TOP + 0.4, z, color, size });
  return {
    build: b, hull, guns, floor: 3.0, skin: grey, shade: 2.0,
    look: { bottom: 0x47211b, bootTop: 1.3, frame: 1.8, tear: 2.8 },
    lamps: [
      { x: -9.1, y: 63.3, z: Z, color: WHITE, size: 3.4 }, { x: -2, y: 36.4, z: Z + 6.4, color: GREEN, size: 2 }, { x: 60, y: 15.6, z: -30, color: RED, size: 2 },
      ...range(-140, 40, 7).flatMap((x) => [lights(x, lane(x) - 11.5, WARM, 1.5), lights(x, lane(x) + 11.5, WARM, 1.5)]),
      { x: 149.3, y: TOP + 3.4, z: 0, color: WHITE, size: 1.6 }
    ],
    spin: { build: spin, x: -1.9, y: 40.4, z: Z, speed: 0.8 }
  };
}
/** für die startenden Flugzeuge: Bahn des Katapults auf dem Schrägdeck */
export const CATAPULT = { from: [-32, -20.8], to: [44, -28.7], y: TOP } as const;
