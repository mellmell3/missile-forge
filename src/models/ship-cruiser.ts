/** Kreuzer (186 m) nach dem sowjetischen Typ «Slava» von 1979: sechzehn schwere Startrohre, hoher Turmmast, Doppelschornstein, runde Startzellen, grosse Leitkuppel vor dem Hangar. */
import { Builder, mix, smooth, type P2, type V3 } from './ship-build.ts';
import { bilge, range, sail } from './ship-capital.ts';
import { boom, dish, drum, drumCell, netAerial, rocketRing, twinTurret } from './ship-gear.ts';
import { Hull, taper, tuck } from './ship-hull.ts';
import {
  anchors, array, bollards, breakwater, deckNets, door, floodlight, house, hullRail, louvre, onSide, pointGun, portholes, radome, raft, rail,
  staff, STEEL, tender, vent, whip, winch, yard, type HouseSpec
} from './ship-kit.ts';
import { GREEN, RED, WARM, WHITE, type ShipModel } from './ship-types.ts';

const HULL = 0x707b80;
const PLATE = 0x667176;

export function cruiser(): ShipModel {
  const b = new Builder(24);
  const sheer = (s: number): number => 6.4 + 1.1 * smooth(0.2, 0.36, s) + 0.5 * smooth(0.58, 0.78, s) + 4.4 * Math.max(0, (s - 0.62) / 0.38) ** 1.8;
  const deck = (s: number): number => sheer(s) - 1.05 * smooth(0.87, 0.92, s);
  const wide = (s: number): number => 10.4 * taper(0.42, 1.95)(s) * tuck(0.84, 0.26)(s);
  const knuckle = (s: number): number => mix(4.2, sheer(s) - 2.0, smooth(0.4, 1, s));
  const hull = new Hull({
    length: 186, stations: 104,
    nodes: [
      { y: (s) => -6.4 + 3.2 * smooth(0.32, 0, s) + 1.9 * smooth(0.88, 1, s) ** 1.5, w: () => 0.16 },
      { y: () => 0, w: (s) => 9.3 * taper(0.38, 1.55)(s) * tuck(0.76, 0.28)(s), rows: 9, curve: bilge(2.1) },
      { y: knuckle, w: wide, rows: 9, crease: true, curve: (t, s) => t ** (0.95 + 0.85 * smooth(0.5, 1, s)) },
      { y: sheer, w: (s) => wide(s) - 0.24 * smooth(1, 0.8, s), rows: 3 }
    ],
    stem: (y) => (y > 0 ? -17 * (1 - y / 12.8) ** 1.15 : -17 + y * 0.5),
    stern: (y) => -0.2 * y,
    decks: [{ s0: 0, s1: 1, y: deck, cells: 16, edge: 0.03, paint: () => b.paint(0x4f3832, { rough: 0.88, wear: 1, rust: 0.12, kind: 3 }) }]
  });
  const at = (x: number): number => deck(hull.station(x, 8));
  const deckPaint = (): unknown => b.paint(0x4f3832, { rough: 0.88, wear: 1, rust: 0.12 });
  const wall = (): void => { b.paint(0x7d878b, { rough: 0.5, wear: 0.75, panel: 0.8, rust: 0.14 }); };
  const trim = { rough: 0.55, wear: 0.7, rust: 0.14 } as const;
  const dark = (): unknown => b.paint(0x141618, { rough: 0.95, wear: 1 });
  hull.build(b, {
    side: () => b.paint(HULL, { rough: 0.45, wear: 0.85, panel: 1, rust: 0.26, kind: 1 }),
    inner: () => b.paint(PLATE, { rough: 0.6, wear: 0.8, panel: 0.4, rust: 0.2 }), deck: deckPaint
  });
  const pull = (foot: readonly P2[], k: number, cx: number, mid: number, kz = k): P2[] => foot.map((p) => [cx + (p[0] - mid) * k, p[1] * kz]);
  /** Achteck: halbe Länge, halbe Breite, Eckabschnitt */
  const eight = (x: number, l: number, w: number, c: number): P2[] => [[x - l + c, w], [x + l - c, w], [x + l, w - c], [x + l, c - w], [x + l - c, -w], [x - l + c, -w], [x - l, c - w], [x - l, w - c]];
  /** Plattform mit Geländer rundum */
  const platform = (x: number, y: number, l: number, w: number): void => {
    b.paint(PLATE, trim).prism(eight(x, l, w, Math.min(l, w) * 0.45), y, y + 0.2, { bottom: true });
    const e = eight(x, l - 0.1, w - 0.1, Math.min(l, w) * 0.45).map((p): V3 => [p[0], y + 0.2, p[1]]);
    rail(b, [...e, e[0]!], { h: 0.95, step: 1.7 });
  };

  // Hubschrauberdeck und niedriger Hangar
  const hangar: HouseSpec = { x0: -68, x1: -55, y0: 6.5, y1: 10.8, w: 6.2, side: 0.4, back: 0.2, cutBack: [0.8, 0.7], rows: 3, cols: 3 };
  house(b, { ...hangar, roof: deckPaint, win: { side: { y0: 2.5, y1: 3.0, w: 0.55, gap: 2.1, margin: 1.5, lit: 0.5 } } }, wall);
  b.at({ x: -68, y: 6.6, z: 0, ry: -Math.PI / 2, rx: -0.05 }, () => {
    b.paint(0x475054, { rough: 0.6 }).soft(0, 0, 0, 6.6, 3.9, 0.16, 0.05, 1);
    b.paint(0x5d676c, { rough: 0.5, wear: 0.9, rust: 0.16 });
    for (let i = 0; i < 7; i++) b.soft(0, 0.1 + i * 0.52, 0.06, 6.3, 0.47, 0.12, 0.05, 1);
  });
  // Leitkuppel für die weitreichenden Flugabwehrraketen
  const dome: HouseSpec = { x0: -55, x1: -45.6, y0: 6.7, y1: 13, w: 5.2, side: 0.6, front: 0.5, back: 0.3, cutBack: [1.4, 1.2], cutFront: [1.4, 1.2], rows: 3, cols: 2 };
  b.addHit([-68, 6.5, -6], [-45.6, 13, 6]);
  house(b, { ...dome, roof: deckPaint, win: { side: { y0: 3.7, y1: 4.2, w: 0.5, gap: 1.9, margin: 1.8, lit: 0.4 } } }, wall);
  b.whole(() => {
    b.paint(PLATE, trim).cyl([-50.3, 13, 0], [-50.3, 14.7, 0], 2.7, 2.35, 32);
    b.at({ x: -50.3, y: 14.7, z: 0, rz: 0.3 }, () => {
      b.paint(0x717b7f, { rough: 0.5, wear: 0.6 }).cyl([0, -0.3, 0], [0, 2.0, 0], 3.05, 3.05, 40);
      b.paint(0xb9bebb, { rough: 0.4, wear: 0.35 }).ball([0, 2.0, 0], 3.0, 3.0, 3.0, 36, 12, 90, 180);
      b.paint(0x596366, STEEL).cyl([0, 1.86, 0], [0, 2.08, 0], 3.12, 3.12, 40);
      b.both(() => b.soft(-0.4, 0, 3.0, 2.4, 1.5, 0.7, 0.14, 2));
    });
  }, -50.3);
  b.addShade([-53, 13, -2.8], [-47.6, 18.6, 2.8]);
  b.both(() => {
    // versenkbare Starter neben dem Hangar
    b.paint(0x59625f, STEEL).cyl([-61, at(-61), 8.05], [-61, at(-61) + 0.7, 8.05], 1.5, 1.45, 28);
    b.paint(0x7a8488, trim).cyl([-61, at(-61) + 0.7, 8.05], [-61, at(-61) + 0.86, 8.05], 1.34, 1.2, 28);
    b.at(onSide(hangar, -57.5, 6.6), () => door(b, 0, 0, 0, 0, PLATE));
    b.at(onSide(dome, -50.3, 8), () => louvre(b, 0, 0, 0, 0, 2.6, 1.6));
    whip(b, -54.4, 13.1, 4.1, 7, -1.1, 0.9);
  });

  // Runde Startzellen: acht Trommeln mit je acht Klappen
  const field: HouseSpec = { x0: -44.6, x1: -26.6, y0: 6.8, y1: 8.5, w: 6.5, side: 0.2, cutBack: [1, 1], cutFront: [1, 1], rows: 1, cols: 5, room: false };
  house(b, { ...field, roof: () => b.paint(0x5b6568, { rough: 0.7, wear: 1, rust: 0.14 }) }, wall);
  for (let i = 0; i < 4; i++) for (const z of [-3, 3]) drumCell(b, -41.9 + i * 4.2, 8.6, z, 1.86, 0x7d878a);

  // Doppelschornstein: links und rechts ein Schacht, dazwischen liegt der Kran
  const mid: HouseSpec = { x0: -26, x1: -7, y0: 7.2, y1: 11.4, w: 6.7, side: 0.3, hit: true, rows: 3, cols: 4 };
  house(b, { ...mid, roof: deckPaint, win: { side: { y0: 1.5, y1: 2.0, w: 0.55, gap: 2.2, margin: 1.4, lit: 0.45 } } }, wall);
  const shaft: HouseSpec = { x0: -24.4, x1: -9, y0: 11.4, y1: 20.2, w: 6.3, side: 0.8 };
  const foot: P2[] = [[-24.4, 5.3], [-23.2, 6.3], [-10.6, 6.3], [-9, 5.1], [-9, 2.1], [-24.4, 2.1]];
  const peak: P2[] = [[-23.8, 4.8], [-22.8, 5.5], [-12.4, 5.5], [-11.2, 4.6], [-11.2, 2.0], [-23.8, 2.0]];
  b.both(() => {
    wall();
    b.prism(foot, 11.4, 20.2, { top: peak, rows: 4, cols: 3, cap: false });
    dark();
    b.prism(peak, 20.2, 21.9, { top: peak.map((p): P2 => [p[0] - 0.25, p[1] + (p[1] > 3 ? 0.12 : -0.1)]) });
    b.paint(0x0a0c0d, { rough: 1 });
    for (const x of [-21.6, -17.9, -14.2]) b.cyl([x, 21.8, 3.7], [x - 0.35, 22.9, 3.75], 1.25, 1.2, 24);
    b.paint(PLATE, { ...trim, rust: 0.3 });
    for (const x of [-22.6, -12.6]) b.cyl([x, 12, 6.35 - 0.08], [x + (x < -18 ? 0.3 : -0.8), 20.2, 5.72], 0.16, 0.16, 8);
    // grosse Zuluftgitter aussen
    for (const x of [-20.6, -16.7, -12.9]) b.at(onSide(shaft, x, 13), () => louvre(b, 0, 0, 0, 0, 3.0, 4.2));
    for (const x of [-24, -15.5]) b.at(onSide(mid, x, 7.3), () => door(b, 0, 0, 0, 0, PLATE));
    platform(-25.6, 15.6, 1.5, 2.2);
  });
  b.addShade([-24, 11.4, 2.1], [-9.4, 20.2, 6]);
  b.addShade([-24, 11.4, -6], [-9.4, 20.2, -2.1]);
  b.addRoom([-23.6, 11.5, 2.4], [-10, 20, 5.2]);
  b.addRoom([-23.6, 11.5, -5.2], [-10, 20, -2.4]);
  b.addHit([-24.2, 11.4, -6.2], [-9.2, 22, 6.2]);
  b.whole(() => {
    b.paint(0x6d777b, { rough: 0.55, wear: 0.8, rust: 0.3 }).cyl([-8.2, 11.4, 0], [-8.2, 15.4, 0], 0.95, 0.8, 22);
    b.soft(-8.4, 15.2, 0, 2.6, 1.7, 2.1, 0.2, 2);
  }, -8.2);
  boom(b, [-9.2, 16.2, 0], [-36.5, 13.2, 0], 1.7, 0.8, 0x7a7f74, 10);
  b.paint(PLATE, trim).cyl([-34, 8.6, 0], [-34, 12.9, 0], 0.18, 0.18, 8);

  // Zweiter Mast vor den Schornsteinen, mit Rundsuchradar
  const waist: HouseSpec = { x0: -6.4, x1: 9.6, y0: 7.3, y1: 13.4, w: 6.3, side: 0.5, cutBack: [1, 0.9], hit: true, rows: 3, cols: 3 };
  house(b, { ...waist, roof: deckPaint, win: { side: [{ y0: 1.6, y1: 2.1, w: 0.55, gap: 2.2, margin: 1.4, lit: 0.45 }, { y0: 4.1, y1: 4.6, w: 0.55, gap: 2.2, margin: 1.4, lit: 0.35 }] } }, wall);
  const m0 = eight(1.4, 5.4, 3.7, 1.7);
  wall();
  b.prism(m0, 13.4, 20, { top: pull(m0, 0.72, 0.8, 1.4), cap: false, rows: 3, cols: 2 });
  b.prism(pull(m0, 0.72, 0.8, 1.4), 20, 26.4, { top: pull(m0, 0.44, 0.4, 1.4), rows: 3 });
  b.addShade([-3.4, 13.4, -3.2], [6, 20, 3.2]);
  b.addShade([-2.6, 20, -2], [4, 26.4, 2]);
  b.addRoom([-3, 13.5, -2.8], [5.4, 20, 2.8]);
  b.addHit([-4, 13.4, -3.6], [6.8, 26.6, 3.6]);
  b.whole(() => {
    platform(0.4, 26.4, 3.1, 2.4);
    platform(0.8, 20, 4.6, 3.6);
    b.paint(PLATE, trim).cyl([0.4, 26.6, 0], [0.4, 28.2, 0], 0.7, 0.55, 20);
    b.at({ x: 0.7, y: 30.0, z: 0 }, () => netAerial(b, 5.6, 2.9, 0xa3aaa8, 15, 6));
    b.at({ x: -0.5, y: 29.9, z: 0, ry: Math.PI }, () => netAerial(b, 4.4, 2.1, 0xa3aaa8, 11, 5));
    b.paint(PLATE, trim).cyl([-2.2, 26.6, 0], [-2.6, 35.6, 0], 0.2, 0.09, 8);
    yard(b, -2.4, 32.4, 3.4, 0.08);
  }, 0.4);
  b.both(() => {
    // Störsender in Kuppeln, übereinander am Mast
    for (const [x, y] of [[-1.2, 14.6], [2.6, 14.6], [-0.6, 21.2], [2.0, 21.2]] as const) b.at({ x, y, z: (y > 20 ? 2.5 : 3.55), ry: 0 }, () => {
      b.paint(PLATE, STEEL).soft(0, -0.1, 0, 1.0, 0.2, 1.6, 0.05, 1);
      b.paint(0xaab0ad, { rough: 0.4, wear: 0.35 }).ball([0, 0.75, 0.35], 0.68, 0.72, 0.68, 18, 10);
    });
    // Satellitenfunk: die beiden grossen Kugeln
    b.paint(PLATE, trim).cyl([7.2, 13.4, 5.1], [7.2, 14.9, 5.1], 1.1, 0.95, 20);
    b.paint(0xb4b9b6, { rough: 0.4, wear: 0.35 }).ball([7.2, 16.5, 5.1], 1.95, 1.95, 1.95, 28, 16);
    b.addShade([5.4, 13.4, 3.2], [9, 18.2, 7]);
    b.at(onSide(waist, 6, 7.4), () => door(b, 0, 0, 0, 0, PLATE));
    b.at(onSide(waist, -2, 9.7), () => louvre(b, 0, 0, 0, 0, 2.6, 1.5));
    tender(b, -17.4, 9.4, 8.35, 8.8);
    b.whole(() => {
      for (const x of [-20.6, -14.2]) {
        b.paint(PLATE, { ...trim, rust: 0.3 }).box(x, 7.4, 8.4, 0.34, 1.0, 1.5);
        b.tube([[x, 7.4, 6.8], [x, 11.0, 6.9], [x, 12, 7.5], [x, 12.05, 8.8]], 0.17, 8, { caps: true });
      }
    });
    for (let i = 0; i < 5; i++) raft(b, -5.4 + i * 1.8, at(0), 8.7, 0, 1.1);
  });

  // Vorderer Aufbau mit Brücke
  const h1: HouseSpec = { x0: 12, x1: 51, y0: 7.5, y1: 12.6, w: 5.7, side: 0.3, front: 1.6, cutFront: [4.5, 3], rows: 3, cols: 6 };
  house(b, { ...h1, roof: deckPaint, win: { side: { y0: 2.9, y1: 3.4, w: 0.55, gap: 2.0, margin: 2.4, lit: 0.45 } } }, wall);
  const h2: HouseSpec = { x0: 14, x1: 46, y0: 12.7, y1: 17.2, w: 6.4, side: 0.4, front: 1.6, back: 0.3, cutFront: [4.2, 3], cutBack: [1, 1], rows: 3, cols: 4 };
  house(b, { ...h2, roof: deckPaint, win: { side: { y0: 2.1, y1: 2.6, w: 0.5, gap: 2.4, margin: 2, lit: 0.35 } } }, wall);
  const h3: HouseSpec = { x0: 26, x1: 43, y0: 17.3, y1: 21.2, w: 6.7, side: 0.1, front: -0.2, back: 0.3, cutFront: [3.6, 3.2], cutBack: [1, 1], rows: 3, cols: 3, lip: 0.26 };
  house(b, {
    ...h3, roof: deckPaint,
    win: {
      front: { y0: 1.7, y1: 2.9, w: 1.1, gap: 0.14, margin: 0.05, lit: 0.1 }, corner: { y0: 1.7, y1: 2.9, w: 1.05, gap: 0.14, margin: 0.05 },
      side: { y0: 1.7, y1: 2.85, w: 1.15, gap: 0.16, margin: 1.2, lit: 0.1 }, back: { y0: 1.8, y1: 2.7, w: 0.9, gap: 0.6, margin: 1.2 }
    }
  }, wall);
  // Turmmast: breiter Fuss hinter der Brücke, in drei Stufen nach oben, zuoberst die beiden grossen Suchantennen
  const t0 = eight(23.6, 9.2, 4.3, 2);
  wall();
  b.prism(t0, 17.3, 25.6, { top: pull(t0, 0.76, 22.8, 23.6), cap: false, rows: 4, cols: 2 });
  b.prism(pull(t0, 0.76, 22.8, 23.6), 25.6, 33, { top: pull(t0, 0.52, 22.2, 23.6), cap: false, rows: 3, cols: 2 });
  b.prism(pull(t0, 0.52, 22.2, 23.6), 33, 39.6, { top: pull(t0, 0.34, 21.8, 23.6), rows: 3 });
  b.addShade([15.6, 17.3, -3.7], [31, 25.6, 3.7]);
  b.addShade([17, 25.6, -2.7], [28.6, 33, 2.7]);
  b.addShade([18.6, 33, -1.8], [26, 39.6, 1.8]);
  b.addRoom([15.4, 17.4, -3.6], [31, 25, 3.6]);
  b.addHit([14.6, 21.2, -4], [32.4, 39.6, 4]);
  b.whole(() => {
    platform(21.8, 39.6, 3.9, 2.7);
    platform(22.2, 33, 5.8, 3.6);
    platform(22.8, 25.6, 8, 4.6);
    b.paint(PLATE, trim).cyl([18.6, 39.8, 0], [18.0, 50.2, 0], 0.34, 0.12, 12);
    yard(b, 18.4, 44.4, 3.4, 0.09);
    yard(b, 18.2, 47.6, 2.2, 0.07);
    yard(b, 22, 36.6, 5.4, 0.12);
  }, 21.8);
  // Leitradar vorn am Turm und kleinere Schüsseln auf den Balkonen
  b.at({ x: 31.5, y: 21.9, z: 0, ry: Math.PI / 2, rx: -0.3 }, () => {
    b.paint(PLATE, trim).soft(0, -0.4, -0.3, 4.4, 4.8, 0.9, 0.3, 2);
    b.paint(0xa9b0ad, { rough: 0.4, wear: 0.35 }).ball([0, 2.0, 0.1], 1.85, 2.1, 0.75, 28, 14);
  });
  b.both(() => {
    array(b, { x: 23, y: 19.2, z: 4.12, rx: -0.12 }, 5.6, 4.4);
    for (const [x, y, z, r] of [[27.6, 25.8, 3.6, 0], [17.6, 25.8, 3.6, Math.PI], [25.6, 33.2, 2.7, 0.5]] as const) b.at({ x, y, z, ry: -r }, () => {
      b.paint(PLATE, STEEL).cyl([0, 0, 0], [0, 0.8, 0], 0.4, 0.34, 14);
      b.at({ x: 0.2, y: 1.4 }, () => dish(b, 1.7, 1.5, 0.35, 0xb1b6b3));
    });
    drum(b, 22, 36.7, 5.0, 0.62, 1.3, 0xa9afac, 3);
    // Störsender am Fuss des Turms
    for (const [x, y] of [[18.4, 26.4], [18.8, 29.4]] as const) {
      b.paint(PLATE, STEEL).soft(x, y - 0.1, y > 28 ? 2.75 : 3.1, 1.0, 0.2, 1.4, 0.05, 1);
      b.paint(0xaab0ad, { rough: 0.4, wear: 0.35 }).ball([x, y + 0.7, y > 28 ? 3.1 : 3.5], 0.68, 0.72, 0.68, 18, 10);
    }
    b.paint(PLATE, { ...trim, panel: 0.4 }).prism([[35, 9.3], [39.2, 9.3], [39.8, 6.3], [34.4, 6.3]], 17.3, 18.6, { bottom: true });
    radome(b, 39.4, 21.3, 3.4, 0.7);
    whip(b, 27.4, 21.3, 5.6, 8.5, -1.1, 0.7);
    rail(b, [[14.6, 17.3, 5.8], [26, 17.3, 5.8]], { step: 1.8 });
    b.at(onSide(h1, 20, 7.6), () => door(b, 0, 0, 0, 0, PLATE));
    b.at(onSide(h2, 27, 14.2), () => louvre(b, 0, 0, 0, 0, 2.4, 1.5));
  });

  // Schwere Startrohre, paarweise schräg nach vorn: das Erkennungszeichen
  b.both(() => {
    for (let i = 0; i < 4; i++) b.whole(() => {
      const x = 11.6 + i * 11.3;
      for (const z of [7.2, 9.25]) {
        const tip = (d: number): V3 => [x + d * 0.972, 8.95 + d * 0.235, z];
        b.paint(0x75817c, { rough: 0.5, wear: 0.7, rust: 0.14, panel: 0.3 }).cyl(tip(0), tip(12.6), 1.0, 1.0, 20);
        b.paint(0x505b5e, { rough: 0.55, wear: 0.6 });
        for (const d of [0.3, 3.2, 6.1, 9, 12.1]) b.cyl(tip(d), tip(d + 0.3), 1.08, 1.08, 18);
        b.paint(0x4d5754, { rough: 0.55, wear: 0.6 }).ball(tip(12.5), 0.5, 0.97, 0.97, 18, 7);
        b.paint(0x33393c, { rough: 0.6 }).ball(tip(0.1), 0.45, 0.97, 0.97, 16, 6);
      }
      b.paint(PLATE, { ...trim, rust: 0.24 });
      for (const d of [1.6, 8.6]) b.prism([[x + d - 0.3, 10.25], [x + d + 0.3, 10.25], [x + d + 0.3, 6.2], [x + d - 0.3, 6.2]], 7.4, 8.3 + d * 0.235);
      b.addShade([x, 8.4, 6.2], [x + 11.6, 11.4, 10.25]);
      b.addShade([x, 8.4, -10.25], [x + 11.6, 11.4, -6.2]);
    });
  });
  b.addHit([11, 7.4, -10.35], [58, 13, 10.35]);
  b.addHit([14, 12.7, -6.5], [45, 21.2, 6.5]);

  // Vordeck: Doppelturm, Raketenwerfer, Wellenbrecher
  const main = twinTurret(b, { x: 70.4, y: deck(0.878) - 0.05, z: 0, s: 1.75 }, 0x7a8488, 6.6, 0.06);
  b.both(() => rocketRing(b, 61.4, at(61.4), 4.0, -0.12, 0x747e82, 1.25));
  breakwater(b, 77.8, deck(0.916) - 0.02, 3.2, 1.1, PLATE);
  winch(b, 81.4, deck(0.936) - 0.03, 0, 2.2, 0.5, 0x646c70);
  const near = (z: number): ReturnType<typeof pointGun> => pointGun({ x: 48.8, y: 12.72, z, s: 1.2 }, 0x7d878b);
  const back = (z: number): ReturnType<typeof pointGun> => pointGun({ x: -58, y: 10.92, z, ry: Math.PI, s: 1.3 }, 0x7d878b);
  const guns = [main, near(3.1), near(-3.1), back(3.6), back(-3.6)];
  b.both(() => {
    for (const x of [84, 75, 64, -28, -66, -88]) {
      const s = hull.station(x, 8);
      bollards(b, x, deck(s), Math.max(0.5, hull.half(s, deck(s)) - 0.85), 1.25);
    }
    vent(b, 65.4, at(65.4), 5.6, 0.34, 1.05, HULL);
    for (const z of [2.2, 5]) floodlight(b, -67.8, 10.9, z, -Math.PI / 2, 0.85);
  });
  // Klappe des Schleppsonars und Öffnungen im Heckspiegel
  b.at({ x: hull.x(0, 3.4) - 0.02, y: 1.6, z: 0, ry: -Math.PI / 2 }, () => {
    b.paint(0x4c5659, { rough: 0.6, wear: 0.9, rust: 0.3 }).soft(0, 0, 0, 5.4, 3.0, 0.14, 0.05, 1);
    b.paint(0x5f6a6e, { rough: 0.5, wear: 0.9, rust: 0.24 });
    for (const x of [-1.35, 1.35]) b.soft(x, 0.12, 0.06, 2.55, 2.76, 0.12, 0.05, 1);
    for (const x of [-5.4, 5.4]) { dark(); b.cyl([x, 2.2, -0.05], [x, 2.2, 0.06], 0.62, 0.62, 20); b.paint(PLATE, STEEL).cyl([x, 2.2, -0.06], [x, 2.2, 0.04], 0.78, 0.78, 20); }
  });
  anchors(b, hull, 76, 7.6, 1.35);
  hullRail(b, hull, 0.765, 0.872, { in: 0.16, step: 2.2 });
  hullRail(b, hull, 0.18, 0.55, { in: 0.16, step: 2.4 });
  deckNets(b, hull, 0.01, 0.13, deck, 1.25);
  portholes(b, hull, 5.3, range(-46, 52, 28), 0.23, 0.42);
  staff(b, 90, deck(0.984) - 0.05, 3.4);
  staff(b, -91.6, deck(0), 3.8);
  hull.boxes(b, [0, 0.68, 1]);
  const spin = new Builder(5);
  sail(spin, 9.4, 4.4);
  spin.at({ ry: Math.PI, y: 0.3 }, () => sail(spin, 7.2, 3.2));
  return {
    build: b, hull, guns, floor: 2.8, skin: HULL, shade: 1.6,
    look: { bottom: 0x5a231b, bootTop: 1.0, frame: 1.5, tear: 2.2, pad: [-81, 6.4, 0.22, 1] },
    lamps: [
      { x: 18.0, y: 50.4, z: 0, color: WHITE, size: 3.0 }, { x: -2.6, y: 35.8, z: 0, color: WHITE, size: 2.4 },
      { x: 37.2, y: 18.9, z: 9.5, color: GREEN, size: 1.9 }, { x: 37.2, y: 18.9, z: -9.5, color: RED, size: 1.9 },
      ...[2.2, 5, -2.2, -5].map((z) => ({ x: -68.1, y: 11.2, z, color: WARM, size: 2.0 })),
      { x: 89.8, y: deck(0.984) + 3.45, z: 0, color: WHITE, size: 1.4 }, { x: -91.8, y: deck(0) + 3.9, z: 0, color: WHITE, size: 1.4 }
    ],
    spin: { build: spin, x: 22.6, y: 41.6, z: 0, speed: 0.9 }
  };
}
