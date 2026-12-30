/** U-Boot-Jäger von 1948 (48 m), Geleitschiff von 1956 (92 m) und Raketenzerstörer von 1964 (142 m), nach sowjetischen Vorbildern. */
import { Builder, mix, smooth, type P2 } from './ship-build.ts';
import { aaTwin, cowl, depthRack, eggGun, fixedGun, launcherArm, lights, locker, netAerial, parapet, peelGroup, shieldGun, stack, torpedoTubes, tripod, tub, twinTurret } from './ship-gear.ts';
import { Hull, taper, tuck } from './ship-hull.ts';
import {
  anchors, bollards, breakwater, davit, deckNets, director, door, floodlight, house, hullRail, lattice, louvre, onSide, portholes, radarBar, raft, rail,
  staff, stairs, STEEL, stepWall, strake, tender, vent, whaler, whip, winch, yard, type HouseSpec
} from './ship-kit.ts';
import { GREEN, RED, WARM, WHITE, type ShipModel } from './ship-types.ts';

/** Runde Kimm: Mitte kastig, Enden schlank */
const bilge = (mid: number) => (t: number, s: number): number => {
  const n = 1.3 + mid * smooth(0, 0.28, s) * smooth(1, 0.5, s);
  return (1 - (1 - t) ** n) ** (1 / n);
};
const range = (from: number, to: number, count: number): number[] => Array.from({ length: count }, (_, i) => mix(from, to, i / Math.max(1, count - 1)));
/** Tür auf der schrägen Seitenwand */
const sideDoor = (b: Builder, h: HouseSpec, x: number, color: number): void => b.at(onSide(h, x, h.y0), () => door(b, 0, 0, 0, 0, color));
const sideVent = (b: Builder, h: HouseSpec, x: number, y: number, w: number, tall: number): void => b.at(onSide(h, x, y), () => louvre(b, 0, 0, 0, 0, w, tall));
/** rostbraunes Deck, wie es die Vorbilder hatten */
const DECK = 0x4e3a34;
const grille = (y0: number, w: number, margin: number) => ({ y0, y1: y0 + 0.85, w, gap: 0.14, margin });

export function patrol(): ShipModel {
  const b = new Builder(21);
  const sheer = (s: number): number => 2.3 + 2.5 * Math.max(0, (s - 0.3) / 0.7) ** 2.1;
  const deck = (s: number): number => sheer(s) - 0.12 - 0.5 * smooth(0.87, 0.91, s);
  const wide = (s: number): number => 4.25 * taper(0.4, 2.0)(s) * tuck(0.78, 0.26)(s);
  const hull = new Hull({
    length: 48, stations: 70,
    nodes: [
      { y: (s) => -2.3 + 1.1 * smooth(0.3, 0, s) + 1.3 * smooth(0.86, 1, s) ** 1.5, w: () => 0.07 },
      { y: () => 0, w: (s) => 3.75 * taper(0.34, 1.6)(s) * tuck(0.68, 0.28)(s), rows: 9, curve: bilge(1.5) },
      { y: (s) => 0.62 * sheer(s), w: (s) => wide(s) * mix(0.985, 0.9, smooth(0.6, 1, s)), rows: 6, curve: (t, s) => t ** (0.8 + 0.6 * smooth(0.5, 1, s)) },
      { y: sheer, w: wide, rows: 4, curve: (t, s) => t ** (1 + 0.5 * smooth(0.6, 1, s)) }
    ],
    stem: (y) => (y > 0 ? -2.6 * (1 - y / 4.8) ** 1.25 : -2.6 + y * 0.9),
    stern: (y) => 0.35 * smooth(0, 2.3, y) - 0.35,
    decks: [{ s0: 0, s1: 1, y: deck, cells: 14, edge: 0.05, paint: () => b.paint(DECK, { rough: 0.9, wear: 1, rust: 0.12, kind: 0 }) }]
  });
  const grey = 0x7d8a92;
  const steel = 0x73808a;
  const at = (x: number): number => deck(hull.station(x, 3));
  const deckPaint = (): unknown => b.paint(DECK, { rough: 0.9, wear: 0.9, rust: 0.12, kind: 0 });
  const wall = (): void => { b.paint(0x87949b, { rough: 0.5, wear: 0.75, panel: 0.45, rust: 0.2 }); };
  hull.build(b, {
    side: () => b.paint(grey, { rough: 0.46, wear: 0.85, panel: 0.9, rust: 0.3, kind: 1 }),
    inner: () => b.paint(0x7d8a92, { rough: 0.6, wear: 0.8, panel: 0.4, rust: 0.25 }), deck: deckPaint
  });
  b.paint(0x2c3134, { rough: 0.8, wear: 0.7 });
  strake(b, hull, (s) => sheer(s) - 0.12, 0.05, 0.004, 0.97, 56);

  // ── Deckshaus, Brücke, offener Fahrstand darüber ──
  const h1: HouseSpec = { x0: -9.5, x1: 9.6, y0: 2.1, y1: 4.9, w: 2.45, side: 0.06, front: 0.12, back: 0.06, cutFront: [1.5, 1.35], cutBack: [0.5, 0.5], hit: true, rows: 3 };
  house(b, { ...h1, roof: deckPaint }, wall);
  lights(b, h1, 3.85, [-8.2, -5.4, -2.6, -0.8, 1.0, 5.2, 7.0], 0.17, 0.4);
  const h2: HouseSpec = { x0: 1.6, x1: 8.4, y0: 5.0, y1: 7.3, w: 2.15, side: 0.05, front: 0.1, back: 0.05, cutFront: [1.7, 1.45], cutBack: [0.4, 0.4], hit: true, lip: 0.1 };
  const wins = grille(1.05, 0.62, 0.12);
  house(b, { ...h2, roof: deckPaint, win: { front: { ...wins, margin: 0.05 }, corner: { ...wins, margin: 0.07 }, side: { ...wins, w: 0.6, gap: 0.3, margin: 2.2, lit: 0.2 } } }, wall);
  const open: P2[] = [[1.8, 2.15], [6.7, 2.15], [8.4, 0.75], [8.4, -0.75], [6.7, -2.15], [1.8, -2.15]];
  parapet(b, open, 7.36, 8.42, wall);
  b.addShade([1.8, 7.36, -2.1], [8.2, 8.2, 2.1]);
  // Windschutz, Kompass, Entfernungsmesser
  b.paint(0x46545e, { rough: 0.1, metal: 0.8, wear: 0.2 });
  b.both(() => b.quad([6.7, 8.42, 2.13], [8.38, 8.42, 0.75], [8.18, 8.86, 0.72], [6.6, 8.86, 2.02]));
  b.quad([8.38, 8.42, 0.75], [8.38, 8.42, -0.75], [8.18, 8.86, -0.72], [8.18, 8.86, 0.72]);
  b.paint(0x50585c, STEEL).cyl([6.4, 7.4, 0], [6.4, 8.35, 0], 0.16, 0.13, 12);
  b.paint(0x8a6a2e, { rough: 0.35, metal: 0.7 }).ball([6.4, 8.42, 0], 0.19, 0.16, 0.19, 14, 8);
  director(b, 3.3, 7.4, 0, 0.5, 1.15, steel);
  b.both(() => {
    // Brückennock auf Stützen, Suchscheinwerfer
    b.paint(steel, { rough: 0.55, wear: 0.8, rust: 0.25 }).prism([[3.4, 3.5], [5.6, 3.5], [6.0, 2.1], [3.0, 2.1]], 4.98, 5.08, { bottom: true });
    b.prism([[3.4, 3.52], [5.6, 3.52], [5.6, 3.44], [3.4, 3.44]], 5.08, 6.05);
    b.cyl([4.5, 2.6, 3.2], [4.5, 5.0, 3.35], 0.07, 0.07, 8);
    b.paint(0x50585c, STEEL).cyl([4.6, 5.08, 3.0], [4.6, 6.1, 3.0], 0.07, 0.07, 8);
    b.cyl([4.45, 6.3, 3.0], [4.85, 6.3, 3.0], 0.27, 0.3, 18);
    b.glass(0.15).cyl([4.8, 6.3, 3.0], [4.87, 6.3, 3.0], 0.26, 0.26, 18, 2);
    sideDoor(b, h1, -6.8, 0x75828a);
    sideDoor(b, h1, 3.1, 0x75828a);
    rail(b, [[-9.3, 5.0, 2.3], [1.4, 5.0, 2.3]], { step: 1.5 });
    raft(b, -8.3, 5.0, 1.75, 0, 0.85);
    vent(b, -0.2, 5.0, 1.75, 0.2, 0.7, steel);
    cowl(b, 0.6, 5.0, 1.55, 0.22, 1.5, 0.15, steel);
    // Boote in Davits
    whaler(b, -4.0, 5.35, 2.7, 4.9, 0, 0x8f999d);
    for (const x of [-6.0, -2.0]) davit(b, x, 5.0, 2.15, 2.5, 0.75);
  });
  rail(b, [[-9.4, 5.0, 2.2], [-9.4, 5.0, -2.2]], { step: 1.1 });
  door(b, -9.5, 2.15, 0.9, -Math.PI / 2, 0x75828a);
  stairs(b, -11.6, 2.2, -1.4, 5.0, 2.0, 0.65);

  // ── Dreibeinmast hinter der Brücke, Schornstein ──
  tripod(b, 1.0, 5.0, 16.4, 1.9, 1.05, 0.17, steel);
  b.whole(() => {
    b.paint(steel, STEEL).cyl([0.8, 11.3, 0], [0.8, 11.42, 0], 0.85, 0.85, 20);
    b.cyl([0.75, 13.9, 0], [0.75, 14.0, 0], 0.55, 0.55, 18);
    yard(b, 0.8, 12.6, 2.5, 0.07);
    yard(b, 0.75, 15.2, 1.3, 0.05);
    whip(b, 2.2, 7.4, 1.9, 5.4, -0.7);
    whip(b, 2.2, 7.4, -1.9, 5.4, -0.7);
  }, 1);
  b.fine(() => { for (const z of [-2.2, -1.4, 1.4, 2.2]) b.paint(0x2a2b2a, { rough: 0.8 }).cyl([0.8, 12.6, z], [-9.0, 5.8, z * 0.8], 0.014, 0.014, 4, 0); });
  stack(b, { x: -3.6, y0: 5.0, y1: 8.8, l: 3.3, w: 1.75, lean: 0.55, color: grey, cap: 0.2 });

  // ── Waffen: 85 mm vorn, Zwillings-Flak achtern, Wasserbomben ──
  const guns = [shieldGun(b, { x: 15.0, y: at(15) - 0.03, z: 0, s: 0.84 }, 0x7f8c93, 5.6)];
  tub(b, -7.6, 5.05, 0, 1.35, 0.95, steel);
  fixedGun(b, () => aaTwin({ x: -7.6, y: 5.05, z: 0, ry: Math.PI }, 0x7f8c93));
  b.paint(steel, { rough: 0.55, wear: 0.8, panel: 0.3, rust: 0.25 }).cyl([-14.2, 2.1, 0], [-14.2, 3.2, 0], 1.0, 1.35, 24, 0);
  tub(b, -14.2, 3.2, 0, 1.45, 0.95, steel);
  fixedGun(b, () => aaTwin({ x: -14.2, y: 3.2, z: 0, ry: Math.PI }, 0x7f8c93));
  b.both(() => {
    depthRack(b, -21.2, at(-21), 1.55, 4.0);
    // Wurfgeräte und Reserve
    for (const x of [-11.4, -17.2]) {
      b.paint(0x5b6467, STEEL).cyl([x, 2.15, 2.5], [x, 2.95, 2.95], 0.16, 0.16, 12);
      b.paint(0x4c5a48, { rough: 0.55, wear: 0.9, rust: 0.35 }).cyl([x - 0.36, 3.12, 3.05], [x + 0.36, 3.12, 3.05], 0.23, 0.23, 14);
      for (const k of [0, 0.5]) b.cyl([x + 1 + k, 2.15, 2.6], [x + 1 + k, 2.9, 2.6], 0.23, 0.23, 14);
    }
    b.paint(0x8c979b, { rough: 0.5, wear: 0.8, rust: 0.3 }).cyl([-23.3, 2.35, 0.5], [-22.2, 2.35, 0.5], 0.24, 0.24, 16);
    bollards(b, 20.0, at(20), 1.0, 0.75);
    bollards(b, 10.8, at(10.8), 3.2, 0.75);
    bollards(b, -12.6, at(-12.6), 3.35, 0.75);
    bollards(b, -19.2, at(-19), 2.9, 0.75);
    vent(b, 12.0, at(12), 1.6, 0.2, 0.7, steel);
    locker(b, 11.3, at(11.3), 1.0, 1.0, 0.75, 0.7, steel);
    locker(b, -16.0, 2.18, 1.1, 1.1, 0.7, 0.7, steel);
  });
  breakwater(b, 17.9, at(17.9), 1.75, 0.5, steel);
  winch(b, 19.4, at(19.4), 0, 1.0, 0.24, 0x6f777a);
  hullRail(b, hull, 0.03, 0.86, { in: 0.1, step: 1.7 });
  anchors(b, hull, 19.2, 3.1, 0.55);
  portholes(b, hull, 1.35, [...range(-15, -10, 3), ...range(3, 14, 5)], 0.15, 0.35);
  staff(b, 22.9, at(22.9), 1.6);
  staff(b, -23.2, at(-23), 2.2);

  hull.boxes(b, [0, 0.33, 0.6, 0.8, 0.92, 1]);
  b.addHit([-0.2, 9, -0.7], [1.6, 15.5, 0.7]);
  b.addHit([13.6, 3, -1.1], [16.3, 5.2, 1.1]);
  const spin = new Builder(5);
  radarBar(spin, 1.9);
  return {
    build: b, hull, guns, floor: 2.0, skin: grey, shade: 0.7,
    look: { bottom: 0x4b231c, bootTop: 0.45, frame: 0.9, tear: 1.1 },
    lamps: [
      { x: 0.72, y: 16.5, z: 0, color: WHITE, size: 1.6 }, { x: 5.0, y: 6.3, z: 3.6, color: GREEN, size: 1.0 }, { x: 5.0, y: 6.3, z: -3.6, color: RED, size: 1.0 },
      { x: -9.65, y: 4.5, z: 1.5, color: WARM, size: 1.3 }, { x: -9.65, y: 4.5, z: -1.5, color: WARM, size: 1.3 }, { x: 22.8, y: at(22.9) + 1.68, z: 0, color: WHITE, size: 0.9 }
    ],
    spin: { build: spin, x: 0.75, y: 14.4, z: 0, speed: 1.6 },
    trim: { angle: 0.008, pivot: -8, lift: 0 }
  };
}

export function corvette(): ShipModel {
  const b = new Builder(22);
  const step = 0.385;
  const sheer = (s: number): number => 3.25 + 2.15 * smooth(step - 0.012, step + 0.012, s) + 2.3 * Math.max(0, (s - 0.5) / 0.5) ** 2;
  const fore = (s: number): number => 5.28 + 2.3 * Math.max(0, (s - 0.5) / 0.5) ** 2 - 0.65 * smooth(0.89, 0.93, s);
  const wide = (s: number): number => 6.25 * taper(0.42, 1.95)(s) * tuck(0.72, 0.28)(s);
  const hull = new Hull({
    length: 92, stations: 92,
    nodes: [
      { y: (s) => -3.6 + 1.9 * smooth(0.3, 0, s) + 1.7 * smooth(0.88, 1, s) ** 1.5, w: () => 0.1 },
      { y: () => 0, w: (s) => 5.55 * taper(0.36, 1.6)(s) * tuck(0.62, 0.3)(s), rows: 9, curve: bilge(1.9) },
      { y: (s) => 0.62 * sheer(s), w: (s) => wide(s) * mix(0.985, 0.86, smooth(0.6, 1, s)), rows: 7, curve: (t, s) => t ** (0.8 + 0.6 * smooth(0.5, 1, s)) },
      { y: sheer, w: wide, rows: 5, curve: (t, s) => t ** (1 + 0.6 * smooth(0.6, 1, s)) }
    ],
    stem: (y) => (y > 0 ? -5.4 * (1 - Math.min(1, y / 7.7)) ** 1.3 : -5.4 + y * 0.9),
    stern: (y) => 0.6 * smooth(0, 3.2, y) - 0.6,
    decks: [
      { s0: 0, s1: step, y: () => 3.12, cells: 12, edge: 0.05 },
      { s0: step, s1: 1, y: fore, cells: 14, edge: 0.05 }
    ]
  });
  const grey = 0x6f7d86;
  const steel = 0x687680;
  const at = (x: number): number => (hull.station(x, 4) < step ? 3.12 : fore(hull.station(x, 6)));
  const deckPaint = (): unknown => b.paint(DECK, { rough: 0.9, wear: 0.95, rust: 0.12, kind: 0 });
  const wall = (): void => { b.paint(0x7a8790, { rough: 0.48, wear: 0.7, panel: 0.55, rust: 0.16 }); };
  hull.build(b, {
    side: () => b.paint(grey, { rough: 0.44, wear: 0.8, panel: 1, rust: 0.24, kind: 1 }),
    inner: () => b.paint(grey, { rough: 0.6, wear: 0.8, panel: 0.4, rust: 0.2 }), deck: deckPaint
  });
  b.paint(grey, { rough: 0.5, wear: 0.8, panel: 0.5, rust: 0.25 });
  stepWall(b, hull, step, 3.12, fore(step), -1, 0.05);
  const xs = hull.x(step, 4);
  b.both(() => door(b, xs - 0.02, 3.14, 2.4, -Math.PI / 2, steel));
  door(b, xs - 0.02, 3.14, 0, -Math.PI / 2, steel);
  b.paint(0x2c3134, { rough: 0.8, wear: 0.7 });
  strake(b, hull, (s) => sheer(s) - 0.1, 0.05, step + 0.02, 0.97, 50);

  // ── Aufbau vorn: Deckshaus mit überhöhtem Geschütz, Brücke in zwei Stufen ──
  const h1: HouseSpec = { x0: -9.5, x1: 25.4, y0: 5.25, y1: 7.8, w: 3.7, side: 0.05, front: 0.1, back: 0.05, cutFront: [2.2, 1.9], cutBack: [0.6, 0.6], hit: true, rows: 3, cols: 7 };
  house(b, { ...h1, roof: deckPaint }, wall);
  lights(b, h1, 6.95, [...range(-7.5, 7.5, 8), ...range(11, 22.5, 6)], 0.18, 0.4);
  const h2: HouseSpec = { x0: 5.6, x1: 18.6, y0: 7.9, y1: 10.2, w: 3.3, side: 0.05, front: 0.1, back: 0.05, cutFront: [2.4, 2.0], cutBack: [0.5, 0.5], hit: true, rows: 3, cols: 3 };
  house(b, { ...h2, roof: deckPaint }, wall);
  lights(b, h2, 9.35, [7.2, 9.0, 12.4, 14.2], 0.18, 0.4);
  const h3: HouseSpec = { x0: 8.4, x1: 18.0, y0: 10.3, y1: 12.7, w: 3.1, side: 0.04, front: 0.08, back: 0.05, cutFront: [2.6, 1.95], cutBack: [0.5, 0.5], hit: true, rows: 3, lip: 0.14 };
  const wins = grille(1.1, 0.78, 0.1);
  house(b, {
    ...h3, roof: deckPaint,
    win: { front: { ...wins, margin: 0.05, lit: 0.1 }, corner: { ...wins, margin: 0.06 }, side: { ...wins, gap: 0.35, margin: 2.7, lit: 0.2 } }
  }, wall);
  parapet(b, [[10.6, 3.05], [15.4, 3.05], [17.9, 1.1], [17.9, -1.1], [15.4, -3.05], [10.6, -3.05]], 12.82, 13.9, wall);
  b.addShade([10.6, 12.82, -3], [17.7, 13.7, 3]);
  // Feuerleitstand mit Schüssel, Sockel dazu
  b.paint(steel, { rough: 0.5, wear: 0.8, rust: 0.2 }).cyl([12.6, 12.8, 0], [12.6, 14.1, 0], 1.0, 0.95, 26);
  director(b, 12.6, 14.1, 0, 1.15, 2.1, 0x7a8790);
  b.whole(() => {
    b.paint(0xaeb3b1, { rough: 0.45, wear: 0.4 }).cyl([13.55, 15.0, 0], [13.85, 15.0, 0], 0.35, 0.62, 22);
    b.paint(0x4b5255, STEEL).cyl([13.6, 15.0, 0], [14.2, 15.0, 0], 0.05, 0.07, 8);
  });
  b.both(() => {
    b.paint(steel, { rough: 0.55, wear: 0.8, rust: 0.2 }).prism([[12.2, 5.6], [15.2, 5.6], [15.6, 3.0], [11.6, 3.0]], 10.24, 10.36, { bottom: true });
    b.prism([[12.2, 5.62], [15.2, 5.62], [15.2, 5.54], [12.2, 5.54]], 10.36, 11.4);
    b.prism([[15.2, 5.58], [15.6, 3.1], [15.54, 3.08], [15.13, 5.56]], 10.36, 11.4);
    b.cyl([13.7, 7.9, 3.6], [13.7, 10.24, 5.2], 0.09, 0.09, 8);
    b.paint(0x50585c, STEEL).cyl([13.4, 10.36, 4.9], [13.4, 11.5, 4.9], 0.08, 0.08, 8);
    b.cyl([13.2, 11.75, 4.9], [13.75, 11.75, 4.9], 0.36, 0.4, 20);
    b.glass(0.15).cyl([13.7, 11.75, 4.9], [13.77, 11.75, 4.9], 0.35, 0.35, 20, 2);
    for (const x of [-6.6, 4.2, 9.8, 23.2]) sideDoor(b, h1, x, steel);
    sideDoor(b, h2, 10.7, steel);
    rail(b, [[-9.2, 7.9, 3.55], [5.4, 7.9, 3.55]], { step: 1.8 });
    rail(b, [[18.8, 7.9, 3.4], [23.0, 7.9, 3.55], [25.1, 7.9, 1.8]], { step: 1.5 });
    whip(b, 9.0, 12.8, 2.7, 6.2, -0.8, 0.4);
    raft(b, 6.6, 10.3, 2.6, 0, 0.95);
    raft(b, 3.6, 7.9, 3.0, 0, 0.95);
    raft(b, 2.0, 7.9, 3.0, 0, 0.95);
    cowl(b, 4.6, 7.9, 1.9, 0.3, 2.0, 0.2, steel);
    // Boote
    whaler(b, -4.4, 8.3, 4.05, 6.6, 0, 0x87949b);
    for (const x of [-7.0, -1.8]) davit(b, x, 7.9, 3.35, 3.2, 0.95);
  });
  stairs(b, 3.0, 7.9, -2.6, 10.3, 2.4, 0.7);

  // ── Gittermast mit Suchradar ──
  lattice(b, 6.6, 10.3, 20.4, 1.35, 0.5, steel, 6);
  b.whole(() => {
    b.paint(steel, STEEL).soft(6.6, 20.35, 0, 1.9, 0.14, 1.9, 0.05, 1);
    b.cyl([6.0, 20.4, 0], [5.9, 26.0, 0], 0.12, 0.05, 10);
    yard(b, 6.6, 17.6, 3.3, 0.08);
    yard(b, 5.95, 23.6, 1.6, 0.05);
    b.soft(7.6, 15.0, 0, 1.6, 0.12, 1.2, 0.04, 1);
    b.paint(0xaeb3b1, { rough: 0.45, wear: 0.4 }).soft(7.9, 15.35, 0, 0.3, 0.4, 1.7, 0.08, 2);
    b.cyl([6.6, 19.0, 1.1], [6.6, 19.55, 1.1], 0.24, 0.24, 14);
    b.cyl([6.6, 19.0, -1.1], [6.6, 19.55, -1.1], 0.24, 0.24, 14);
  }, 6.6);
  b.fine(() => { for (const z of [-3.1, -1.9, 1.9, 3.1]) b.paint(0x2a2b2a, { rough: 0.8 }).cyl([6.6, 17.6, z], [-14, 8.8, z * 0.7], 0.018, 0.018, 4, 0); });

  // ── Schornstein, Mittelschiff, achtere Flak auf dem Deckshaus ──
  stack(b, { x: -2.6, y0: 7.85, y1: 13.8, l: 5.2, w: 2.7, lean: 1.35, color: grey, cap: 0.2 });
  b.both(() => { for (const x of [-4.4, -0.6]) vent(b, x, 7.9, 1.95, 0.26, 0.8, steel); });
  const h4: HouseSpec = { x0: -20.6, x1: -13.2, y0: 3.1, y1: 5.7, w: 2.4, side: 0.05, cutBack: [0.5, 0.5], cutFront: [0.5, 0.5], hit: true, rows: 3 };
  house(b, { ...h4, roof: deckPaint }, wall);
  b.paint(steel, { rough: 0.55, wear: 0.8, panel: 0.3, rust: 0.2 }).cyl([-17.6, 5.75, 0], [-17.6, 9.0, 0], 1.05, 1.0, 26, 0);
  b.cyl([-17.6, 8.3, 0], [-17.6, 9.0, 0], 1.0, 1.75, 26, 0);
  tub(b, -17.6, 9.05, 0, 1.85, 0.75, steel);
  b.addShade([-18.6, 5.75, -1], [-16.6, 9, 1]);
  const rear = aaTwin({ x: -17.6, y: 9.07, z: 0, ry: Math.PI, s: 1.12 }, 0x7a8790);
  b.both(() => {
    sideDoor(b, h4, -15.0, steel);
    tub(b, -7.6, 7.95, 2.0, 1.25, 0.9, steel);
    fixedGun(b, () => aaTwin({ x: -7.6, y: 7.95, z: 2.0, ry: Math.PI - 0.5, s: 0.9 }, 0x7a8790));
  });
  torpedoTubes(b, -25.0, 3.13, 0, Math.PI, 3, 0x75838c, 1.02);

  // ── Drei Geschütze: A dreht mit, B und C stehen fest ──
  const guns = [shieldGun(b, { x: 30.4, y: at(30.4) - 0.03, z: 0, s: 1.1 }, 0x7a8790, 5.8), rear];
  fixedGun(b, (into) => shieldGun(into, { x: 22.2, y: 7.88, z: 0, s: 1.1 }, 0x7a8790, 5.8));
  fixedGun(b, (into) => shieldGun(into, { x: -32.6, y: 3.1, z: 0, s: 1.1, ry: Math.PI }, 0x7a8790, 5.8));
  b.addHit([28.6, 5.6, -1.4], [32, 8.4, 1.4]);
  breakwater(b, 35.2, at(35.2), 2.2, 0.7, steel);
  winch(b, 38.4, at(38.4), 0, 1.5, 0.34, 0x626b70);
  b.both(() => {
    depthRack(b, -42.2, 3.12, 2.1, 5.0);
    for (const x of [40.4, 33.4, 26.8, -11.6, -22, -38.4]) bollards(b, x, at(x), Math.max(0.6, hull.half(hull.station(x, 5), at(x)) - 0.7));
    vent(b, 33.2, at(33.2), 2.2, 0.24, 0.8, steel);
    vent(b, -29.2, 3.12, 2.9, 0.26, 0.8, steel);
    locker(b, 27.2, at(27.2), 1.9, 1.3, 0.8, 0.8, steel);
    locker(b, -28.6, 3.12, 1.5, 1.4, 0.8, 0.8, steel);
    // Minenschienen
    b.paint(0x454d50, STEEL);
    for (const z of [3.35, 3.95]) b.box(-31, 3.12, z, 20, 0.08, 0.1);
    b.paint(0x5b6467, STEEL).cyl([-36.8, 3.12, 2.6], [-36.8, 4.1, 3.0], 0.18, 0.18, 12);
    floodlight(b, -13.0, 5.75, 1.6, -Math.PI / 2, 0.8);
  });
  anchors(b, hull, 36.8, 5.1, 0.8);
  hullRail(b, hull, step + 0.02, 0.885, { in: 0.1, step: 1.9 });
  hullRail(b, hull, 0.02, step - 0.02, { in: 0.1, step: 1.9 });
  portholes(b, hull, 4.3, range(-8, 24, 14), 0.18, 0.4);
  portholes(b, hull, 1.9, [...range(-34, -12, 8), ...range(6, 28, 8)], 0.18, 0.3);
  staff(b, 44.4, at(44.4), 2.3);
  staff(b, -45.2, 3.1, 2.8);

  hull.boxes(b, [0, step, 0.65, 0.88, 1]);
  const spin = new Builder(5);
  netAerial(spin, 3.6, 1.5, 0xa4aba9, 11, 4);
  return {
    build: b, hull, guns, floor: 2.5, skin: grey, shade: 1.05,
    look: { bottom: 0x47211b, bootTop: 0.65, frame: 1.2, tear: 1.35 },
    lamps: [
      { x: 5.9, y: 26.2, z: 0, color: WHITE, size: 2.2 }, { x: 14, y: 11.6, z: 5.7, color: GREEN, size: 1.3 }, { x: 14, y: 11.6, z: -5.7, color: RED, size: 1.3 },
      { x: -13.0, y: 6.0, z: 1.6, color: WARM, size: 1.8 }, { x: -13.0, y: 6.0, z: -1.6, color: WARM, size: 1.8 }, { x: 44.26, y: at(44.4) + 2.4, z: 0, color: WHITE, size: 1.1 }
    ],
    spin: { build: spin, x: 7.1, y: 21.5, z: 0, speed: 1.3 }
  };
}

export function frigate(): ShipModel {
  const b = new Builder(23);
  const sheer = (s: number): number => 5.1 + 0.9 * smooth(0.12, 0.5, s) + 4.4 * Math.max(0, (s - 0.45) / 0.55) ** 2;
  const deck = (s: number): number => sheer(s) - 0.12 - 0.8 * smooth(0.9, 0.94, s);
  const wide = (s: number): number => 8.5 * taper(0.4, 1.9)(s) * tuck(0.8, 0.26)(s);
  const hull = new Hull({
    length: 142, stations: 88,
    nodes: [
      { y: (s) => -5.2 + 2.8 * smooth(0.32, 0, s) + 2.2 * smooth(0.9, 1, s) ** 1.5, w: () => 0.14 },
      { y: () => 0, w: (s) => 7.5 * taper(0.36, 1.6)(s) * tuck(0.72, 0.28)(s), rows: 9, curve: bilge(2.1) },
      { y: (s) => 0.6 * sheer(s), w: (s) => wide(s) * mix(0.99, 0.82, smooth(0.6, 1, s)), rows: 7, curve: (t, s) => t ** (0.85 + 0.6 * smooth(0.5, 1, s)) },
      { y: sheer, w: wide, rows: 5, curve: (t, s) => t ** (1 + 0.7 * smooth(0.6, 1, s)) }
    ],
    stem: (y) => (y > 0 ? -10.5 * (1 - Math.min(1, y / 10.4)) ** 1.2 : -10.5 + y * 0.6),
    stern: (y) => 0.8 * smooth(0, 5, y) - 0.8,
    decks: [{ s0: 0, s1: 1, y: deck, cells: 16, edge: 0.05 }]
  });
  const grey = 0x6f7c84;
  const steel = 0x66737b;
  const at = (x: number): number => deck(hull.station(x, 6));
  const deckPaint = (): unknown => b.paint(DECK, { rough: 0.9, wear: 0.95, rust: 0.1, kind: 0 });
  const wall = (): void => { b.paint(0x7a878e, { rough: 0.47, wear: 0.7, panel: 0.7, rust: 0.14 }); };
  const trim = { rough: 0.55, wear: 0.7, rust: 0.15 } as const;
  hull.build(b, {
    side: () => b.paint(grey, { rough: 0.44, wear: 0.8, panel: 1, rust: 0.22, kind: 1 }),
    inner: () => b.paint(grey, { rough: 0.6, wear: 0.8, panel: 0.4, rust: 0.15 }), deck: deckPaint
  });

  // ── Durchgehendes Deckshaus ──
  const h1: HouseSpec = { x0: -43, x1: 42.6, y0: 5.4, y1: 8.9, w: 4.95, side: 0.12, front: 0.4, back: 0.2, cutFront: [9, 3.0], cutBack: [1.2, 1.1], hit: true, rows: 3, cols: 14 };
  house(b, { ...h1, roof: deckPaint }, wall);
  lights(b, h1, 7.9, [...range(-38, -24, 5), ...range(-14, 8, 6), ...range(16, 32, 5)], 0.2, 0.42);
  // ── Brückenblock ──
  const h2: HouseSpec = { x0: 12.5, x1: 31.5, y0: 9.0, y1: 12.2, w: 4.55, side: 0.1, front: 0.35, back: 0.2, cutFront: [3.6, 2.9], cutBack: [1, 1], hit: true, rows: 3, cols: 4 };
  house(b, { ...h2, roof: deckPaint }, wall);
  lights(b, h2, 11.1, [14.6, 16.6, 20.4, 22.4, 24.4], 0.2, 0.42);
  const h3: HouseSpec = { x0: 16.5, x1: 30.6, y0: 12.3, y1: 15.3, w: 4.2, side: 0.06, front: 0.12, back: 0.15, cutFront: [3.4, 2.7], cutBack: [0.9, 0.9], hit: true, rows: 3, cols: 3, lip: 0.18 };
  const wins = { y0: 1.35, y1: 2.35, w: 0.9, gap: 0.12, margin: 0.05 };
  house(b, {
    ...h3, roof: deckPaint,
    win: { front: { ...wins, lit: 0.1 }, corner: { ...wins, margin: 0.08 }, side: { ...wins, gap: 0.3, margin: 3.2 } }
  }, wall);
  const h4: HouseSpec = { x0: 18.4, x1: 26.4, y0: 15.4, y1: 17.2, w: 2.7, side: 0.1, front: 0.2, back: 0.1, cutFront: [1.2, 1], cutBack: [0.6, 0.6], rows: 2 };
  house(b, { ...h4, roof: deckPaint }, wall);
  b.both(() => {
    b.paint(steel, { ...trim, panel: 0.4 }).prism([[23.4, 8.0], [27.2, 8.0], [27.8, 4.1], [22.6, 4.1]], 12.24, 12.38, { bottom: true });
    b.prism([[23.4, 8.02], [27.2, 8.02], [27.2, 7.94], [23.4, 7.94]], 12.38, 13.45);
    b.prism([[27.2, 7.98], [27.8, 4.2], [27.74, 4.18], [27.12, 7.96]], 12.38, 13.45);
    b.cyl([25.2, 9.4, 4.5], [25.2, 12.24, 7.4], 0.12, 0.12, 8);
    b.paint(0x50585c, STEEL).cyl([25, 12.38, 7.2], [25, 13.6, 7.2], 0.09, 0.09, 8);
    b.cyl([24.7, 13.9, 7.2], [25.4, 13.9, 7.2], 0.44, 0.48, 20);
    b.glass(0.15).cyl([25.3, 13.9, 7.2], [25.43, 13.9, 7.2], 0.42, 0.42, 20, 2);
    for (const x of [-36, -19.5, -4, 10.5, 29]) sideDoor(b, h1, x, steel);
    sideDoor(b, h2, 18.4, steel);
    sideVent(b, h1, -12.6, 6.6, 2.4, 1.4);
    sideVent(b, h1, 12.6, 6.6, 2.4, 1.4);
    // Wasserbombenwerfer neben der Brücke: zwölf Rohre im Hufeisen
    b.whole(() => {
      b.paint(0x4a5155, STEEL).cyl([35.2, 8.95, 3.2], [35.2, 9.9, 3.2], 0.75, 0.6, 20);
      b.at({ x: 35.2, y: 10.5, z: 3.2, rz: 0.22 }, () => {
        b.paint(steel, trim).soft(-0.2, -0.6, 0, 1.1, 1.0, 1.5, 0.12, 2);
        for (let i = 0; i < 10; i++) {
          const a = -0.55 + (i / 9) * (Math.PI + 1.1);
          b.paint(0x7f8a8e, trim).cyl([-0.75, Math.sin(a) * 0.72, Math.cos(a) * 0.82], [1.0, Math.sin(a) * 0.72, Math.cos(a) * 0.82], 0.15, 0.15, 10);
          b.paint(0x0c0d0e, { rough: 1 }).cyl([0.99, Math.sin(a) * 0.72, Math.cos(a) * 0.82], [1.012, Math.sin(a) * 0.72, Math.cos(a) * 0.82], 0.12, 0.12, 10);
        }
      });
    });
    rail(b, [[-42.4, 9.0, 4.7], [12.2, 9.0, 4.7]], { step: 2.4 });
    rail(b, [[31.8, 9.0, 4.7], [33.6, 9.0, 4.7], [42.1, 9.0, 1.9]], { step: 1.9 });
    rail(b, [[13, 12.3, 4.35], [22.4, 12.3, 4.35]], { step: 1.8 });
    for (const x of [14.2, 15.9]) raft(b, x, 12.3, 3.5, 0, 1);
    for (const x of [5.6, 7.4]) raft(b, x, 9.0, 4.15, 0, 1);
    whip(b, 17.6, 15.4, 3.9, 8, -1.0, 0.5);
    whip(b, 29.2, 15.4, 3.4, 5.4, 0.5, 0.3);
    // Beiboote in Davits
    tender(b, -11.4, 9.75, 5.0, 7.6);
    for (const x of [-14.2, -8.6]) davit(b, x, 9.0, 3.8, 4.2, 1.35);
  });
  stairs(b, 9.6, 9.0, -3.8, 12.3, 3.0, 0.8);
  peelGroup(b, 22.2, 17.3, 0, 0, 0x7a878e, 1.15);

  // ── Zwei Gittermasten ──
  const mast = (x: number, y0: number, y1: number, r: number): void => {
    lattice(b, x, y0, y1, r, r * 0.42, steel, 7);
    b.whole(() => {
      b.paint(steel, trim).soft(x, y1 - 0.05, 0, r * 1.4, 0.18, r * 1.5, 0.06, 1);
      rail(b, [[x + r * 0.65, y1 + 0.12, r * 0.7], [x - r * 0.65, y1 + 0.12, r * 0.7], [x - r * 0.65, y1 + 0.12, -r * 0.7], [x + r * 0.65, y1 + 0.12, -r * 0.7]], { h: 0.9, step: 1.2 });
      yard(b, x, mix(y0, y1, 0.62), r * 1.75, 0.09);
      yard(b, x, mix(y0, y1, 0.84), r * 1.3, 0.07);
    }, x);
  };
  mast(10.6, 9.0, 28.5, 2.3);
  b.whole(() => {
    b.paint(steel, trim).cyl([9.3, 28.5, 0], [9.1, 36.6, 0], 0.2, 0.07, 12);
    yard(b, 9.2, 32.6, 2.2, 0.07);
    b.paint(0xa9b0ae, { rough: 0.45, wear: 0.4 });
    for (const z of [-1.1, 1.1]) b.cyl([10.6, 24.6, z * 1.6], [10.6, 25.5, z * 1.6], 0.4, 0.4, 18);
    b.paint(steel, trim).soft(12.4, 20.2, 0, 2.2, 0.14, 1.8, 0.05, 1);
    b.paint(0xaeb3b1, { rough: 0.45, wear: 0.4 }).soft(12.9, 20.7, 0, 0.35, 0.5, 2.4, 0.1, 2);
    b.cyl([12.9, 20.3, 0], [12.9, 20.7, 0], 0.16, 0.12, 12);
  }, 10.6);
  mast(-18.2, 9.0, 24.5, 2.2);
  b.whole(() => {
    b.paint(steel, trim).cyl([-18.0, 24.5, 0], [-18.0, 26.0, 0], 0.32, 0.22, 14);
    b.at({ x: -17.6, y: 27.3, z: 0, ry: 0.7 }, () => netAerial(b, 6.4, 2.5, 0x99a19f, 11, 5));
    b.paint(steel, trim).cyl([-19.4, 24.5, 0], [-19.5, 29.4, 0], 0.12, 0.05, 10);
  }, -18.2);
  b.fine(() => { for (const z of [-3.6, -1.8, 1.8, 3.6]) b.paint(0x2a2b2a, { rough: 0.8 }).cyl([10.6, 21.1, z], [-18.2, 18.6, z * 0.95], 0.022, 0.022, 4, 0); });

  // ── Vier Schornsteine: zwei Paare, nach aussen gekippt ──
  b.both(() => {
    stack(b, { x: 1.4, z: 2.75, y0: 8.95, y1: 16.4, l: 6.4, w: 3.0, lean: 1.5, out: 0.95, color: grey, cap: 0.16, n: 3, hit: false });
    stack(b, { x: -26.4, z: 2.75, y0: 8.95, y1: 16.0, l: 6.4, w: 3.0, lean: 1.5, out: 0.95, color: grey, cap: 0.16, n: 3, hit: false });
    for (const x of [-22.2, 5.6]) cowl(b, x, 9.0, 1.4, 0.34, 2.0, 0.1, steel);
  });
  for (const x of [1.4, -26.4]) b.addHit([x - 4.4, 9, -4.6], [x + 3, 16, 4.6]);
  torpedoTubes(b, -7.6, 9.02, 0, 0, 5, 0x75838b, 0.98);

  // ── Raketen, Leitstand achtern, Geschütze ──
  const mount = (x: number, y: number, r: number, h: number): void => {
    b.paint(0x7a878e, { rough: 0.5, wear: 0.7, panel: 0.4, rust: 0.12 }).cyl([x, y - 0.1, 0], [x, y + h, 0], r, r * 0.97, 34);
    b.addShade([x - r * 0.8, y, -r * 0.8], [x + r * 0.8, y + h, r * 0.8]);
  };
  mount(39.2, 8.95, 2.15, 0.8);
  launcherArm(b, 39.2, 9.75, 0, 0, 0x7a878e, 1.12);
  const h5: HouseSpec = { x0: -36.6, x1: -31.4, y0: 9.0, y1: 12.2, w: 2.7, side: 0.1, cutBack: [0.7, 0.7], cutFront: [0.7, 0.7], hit: true, rows: 3 };
  house(b, { ...h5, roof: deckPaint }, wall);
  peelGroup(b, -34.4, 12.3, 0, Math.PI, 0x7a878e, 1.1);
  mount(-40.2, 8.95, 2.1, 0.5);
  launcherArm(b, -40.2, 9.45, 0, Math.PI, 0x7a878e, 1.1);
  const guns = [
    twinTurret(b, { x: 52.2, y: at(52.2) - 0.04, z: 0, s: 1.3 }, 0x7a878e, 5.2),
    eggGun({ x: 29.4, y: 15.45, z: 0, s: 1.05 }, 0x7a878e),
    eggGun({ x: -28.8, y: 11.6, z: 0, ry: Math.PI, s: 1.15 }, 0x7a878e)
  ];
  b.paint(0x7a878e, { rough: 0.5, wear: 0.7, panel: 0.3, rust: 0.12 }).cyl([-28.8, 9.0, 0], [-28.8, 11.62, 0], 1.35, 1.2, 26);
  fixedGun(b, (into) => twinTurret(into, { x: -47.4, y: at(-47.4) - 0.04, z: 0, s: 1.3, ry: Math.PI }, 0x7a878e, 5.2));
  b.addHit([49.8, 7.4, -2.2], [54.6, 10.4, 2.2]);
  breakwater(b, 58.6, at(58.6), 2.7, 0.9, steel);
  winch(b, 62.0, at(62), 0, 1.8, 0.42, 0x646c70);
  b.both(() => {
    for (const x of [65, 55.0, -45, -53, -67.5]) bollards(b, x, at(x), Math.max(0.6, hull.half(hull.station(x, 7), at(x)) - 0.75), 1.1);
    for (const x of [46.6, 56.4]) vent(b, x, at(x), 3.0, 0.3, 0.95, steel);
    locker(b, 47.8, at(47.8), 3.6, 1.7, 0.8, 0.95, steel);
    for (const z of [1.7, 3.5]) floodlight(b, -42.9, 9.05, z, -Math.PI / 2, 0.85);
  });
  anchors(b, hull, 57.4, 6.6, 1.1);
  hullRail(b, hull, 0.17, 0.895, { in: 0.14, step: 2.4, n: 26 });
  deckNets(b, hull, 0.01, 0.155, deck, 1.3);
  portholes(b, hull, 4.0, range(-42, 40, 15), 0.21, 0.42);
  portholes(b, hull, 6.4, range(42, 56, 5), 0.2, 0.42);
  staff(b, 68.4, at(68.4), 3);
  staff(b, -69.6, at(-69), 3.4);

  hull.boxes(b, [0, 0.65, 0.88, 1]);
  const spin = new Builder(5);
  netAerial(spin, 7.4, 2.7, 0xa4aba9, 15, 6);
  return {
    build: b, hull, guns, floor: 2.7, skin: grey, shade: 1.4,
    look: { bottom: 0x47211b, bootTop: 0.85, frame: 1.4, tear: 1.9, pad: [-60, 5.4, 0.2, 1] },
    lamps: [
      { x: 9.1, y: 36.8, z: 0, color: WHITE, size: 2.8 }, { x: -19.5, y: 29.6, z: 0, color: WHITE, size: 2.4 },
      { x: 25.4, y: 13.7, z: 8.1, color: GREEN, size: 1.7 }, { x: 25.4, y: 13.7, z: -8.1, color: RED, size: 1.7 },
      ...[1.7, 3.5, -1.7, -3.5].map((z) => ({ x: -43.2, y: 9.35, z, color: WARM, size: 2.0 })), { x: 68.2, y: at(68.4) + 3.05, z: 0, color: WHITE, size: 1.3 }, { x: -69.8, y: at(-69) + 3.5, z: 0, color: WHITE, size: 1.3 }
    ],
    spin: { build: spin, x: 11.4, y: 30.4, z: 0, speed: 1.1 }
  };
}
