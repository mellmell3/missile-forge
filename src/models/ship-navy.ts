/** Patrouillenboot (48 m), Korvette (92 m) und Fregatte (142 m). Erfundene Entwürfe ohne Kennungen. */
import { Builder, mix, smooth, type P2, type V3 } from './ship-build.ts';
import { Hull, taper, tuck } from './ship-hull.ts';
import {
  anchors, array, bollards, breakwater, crane, deckNets, door, floodlight, gun, hatchField, house, hullRail, lattice, louvre, onSide,
  pointGun, portholes, radarBar, radome, raft, rail, ring, staff, stairs, STEEL, stepWall, strake, tender, tubes, vent, whip, winch, yard, type HouseSpec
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

export function patrol(): ShipModel {
  const b = new Builder(21);
  const sheer = (s: number): number => 2.75 + 1.05 * smooth(0.29, 0.355, s) + 1.75 * Math.max(0, (s - 0.36) / 0.64) ** 1.9;
  const main = (s: number): number => 3.68 + 1.2 * Math.max(0, (s - 0.36) / 0.64) ** 1.9;
  const chine = (s: number): number => 0.2 + 1.9 * smooth(0.45, 1, s) ** 1.5;
  const wide = (s: number): number => 4.25 * taper(0.5, 2.15)(s) * tuck(0.93, 0.2)(s);
  const hull = new Hull({
    length: 48, stations: 66,
    nodes: [
      { y: (s) => -2.3 + 0.9 * smooth(0.3, 0, s) + 1.7 * smooth(0.75, 1, s) ** 1.6, w: () => 0.06 },
      { y: chine, w: (s) => 3.75 * taper(0.42, 1.75)(s) * tuck(0.94, 0.2)(s), rows: 8, crease: true, curve: bilge(0.9) },
      { y: (s) => mix(chine(s), sheer(s), 0.62), w: wide, rows: 6, crease: true, curve: (t, s) => t ** (0.8 + 0.7 * smooth(0.5, 1, s)) },
      { y: sheer, w: (s) => wide(s) * (1 - 0.018 * smooth(1, 0.9, s)), rows: 3 }
    ],
    stem: (y) => -5.2 * (1 - Math.min(1, Math.max(-0.35, y / 5.5))) ** 1.15,
    stern: (y) => -0.12 * y,
    decks: [
      { s0: 0, s1: 0.33, y: () => 1.95, hole: 1.65, cells: 6, edge: 0.12 },
      { s0: 0.33, s1: 1, y: main, cells: 10, edge: 0.1 }
    ],
    gate: { half: 1.65, y: -0.35 }
  });
  const grey = 0x78838a;
  const deckPaint = (): unknown => b.paint(0x3d4548, { rough: 0.88, wear: 0.9, rust: 0.12, kind: 0 });
  const wall = (): void => { b.paint(0x828d94, { rough: 0.5, wear: 0.7, panel: 0.6, rust: 0.16 }); };
  hull.build(b, {
    side: () => b.paint(grey, { rough: 0.46, wear: 0.8, panel: 0.9, rust: 0.26, kind: 1 }),
    inner: () => b.paint(0x727c82, { rough: 0.6, wear: 0.8, panel: 0.4, rust: 0.25 }), deck: deckPaint
  });
  b.paint(0x2c3134, { rough: 0.8, wear: 0.7 });
  strake(b, hull, (s) => mix(chine(s), sheer(s), 0.62) - 0.02, 0.085, 0.004, 0.8, 48);

  // Stufe und Heckrampe
  b.paint(0x727c82, { rough: 0.6, wear: 0.8, panel: 0.4, rust: 0.25 });
  stepWall(b, hull, 0.33, 1.95, main(0.33), -1, 0.1);
  const [rx0, rx1] = [hull.x(0, 0), hull.x(0.33, 2)];
  const slope = (x: number): number => mix(-0.75, 1.95, smooth(0, 1, (x - rx0) / (rx1 - 2.2 - rx0)));
  const rampX = range(rx0, rx1, 13);
  b.paint(0x33393c, { rough: 0.7, wear: 1, rust: 0.4 });
  b.surface([rampX.map((x): V3 => [x, slope(x), 1.65]), rampX.map((x): V3 => [x, slope(x), 0]), rampX.map((x): V3 => [x, slope(x), -1.65])], { uv: (p) => [p[0], p[2]] });
  b.paint(0x6a7479, { rough: 0.6, wear: 0.9, rust: 0.35 });
  b.both(() => {
    b.surface([[...rampX].reverse().map((x): V3 => [x, slope(x), 1.65]), [...rampX].reverse().map((x): V3 => [x, 1.96, 1.65])]);
    for (const z of [0.55, 1.1]) b.cyl([rx0 + 0.3, slope(rx0 + 0.3) + 0.06, z], [rx0 + 8, slope(rx0 + 8) + 0.1, z], 0.06, 0.06, 6);
  });
  tender(b, -17.2, 1.55, 0, 7.4, 0);

  // Aufbauten
  const h1: HouseSpec = { x0: -8, x1: 10.8, y0: 3.62, y1: 6.2, w: 3.3, side: 0.22, front: 1.1, back: 0.1, cutFront: [1.7, 1.3], cutBack: [0.4, 0.4], hit: true };
  house(b, { ...h1, roof: deckPaint, win: { side: { y0: 1.35, y1: 1.85, w: 0.5, gap: 1.6, margin: 3.2, lit: 0.45 } } }, wall);
  const h2: HouseSpec = { x0: -0.6, x1: 8.6, y0: 6.3, y1: 9.0, w: 2.75, side: -0.12, front: -0.42, back: 0.15, cutFront: [1.3, 1.25], cutBack: [0.5, 0.5], hit: true, lip: 0.22 };
  house(b, {
    ...h2, roof: deckPaint,
    win: {
      front: { y0: 1.15, y1: 2.15, w: 0.86, gap: 0.12, margin: 0.06 }, corner: { y0: 1.15, y1: 2.15, w: 0.78, gap: 0.1, margin: 0.05 },
      side: { y0: 1.15, y1: 2.08, w: 0.95, gap: 0.14, margin: 0.2, lit: 0.12 }, back: { y0: 1.25, y1: 1.95, w: 0.8, gap: 0.4, margin: 0.4 }
    }
  }, wall);
  const h3: HouseSpec = { x0: -7.0, x1: -1.0, y0: 6.3, y1: 7.7, w: 1.9, side: 0.1, back: 0.25, front: 0.1, cutBack: [0.5, 0.5], hit: true };
  house(b, { ...h3, roof: deckPaint }, wall);
  b.both(() => {
    sideDoor(b, h1, -6.2, 0x727d83);
    sideDoor(b, h1, 4.6, 0x727d83);
    sideVent(b, h1, -3.4, 4.6, 1.5, 1.0);
    sideVent(b, h1, -1.4, 4.6, 1.5, 1.0);
    b.at({ x: 0.6, y: 6.3, z: 2.75 }, () => door(b, 0, 0, 0, 0, 0x727d83));
    // Schornsteine
    b.paint(0x687278, { rough: 0.55, wear: 0.8, panel: 0.3, rust: 0.25 }).soft(-4.8, 7.7, 0.95, 2.6, 1.7, 1.15, 0.22, 3, (p) => [p[0] - (p[1] - 7.7) * 0.22, p[1], p[2]]);
    b.paint(0x121415, { rough: 0.95, wear: 1 }).soft(-5.2, 9.2, 0.95, 2.4, 0.35, 1.05, 0.12, 2);
    b.cyl([-4.8, 9.4, 0.95], [-5.1, 9.95, 0.95], 0.26, 0.26, 14);
    b.cyl([-5.6, 9.4, 0.95], [-5.9, 9.95, 0.95], 0.26, 0.26, 14);
    b.addShade([-6.3, 7.7, 0.35], [-3.6, 9.4, 1.55]);
    // Brückennock
    b.paint(0x78838a, { rough: 0.55, wear: 0.7, rust: 0.2 }).soft(5.2, 6.35, 3.15, 2.4, 1.05, 0.9, 0.08, 1);
    raft(b, -6.6, 6.3, 2.55, 0, 0.95);
    raft(b, -4.9, 6.3, 2.55, 0, 0.95);
    rail(b, [[-7.7, 6.3, 3.0], [3.8, 6.3, 3.0]], { step: 1.6 });
    rail(b, [[6.6, 6.3, 3.0], [8.2, 6.3, 2.85], [9.3, 6.3, 1.9], [9.3, 6.3, 0]], { step: 1.4 });
  });
  rail(b, [[-7.75, 6.3, 3.0], [-7.75, 6.3, -3.0]], { step: 1.5 });
  door(b, -8.02, 3.68, 1.2, -Math.PI / 2, 0x727d83);
  stairs(b, -10.2, 1.95, -2.6, 3.68, 2.0, 0.7);

  // Mast mit Radar auf der Brücke
  lattice(b, 1.1, 9.1, 13.4, 0.95, 0.42, 0x727d83, 4);
  b.whole(() => {
    b.paint(0x7d868a, STEEL).soft(1.1, 13.35, 0, 1.6, 0.14, 1.7, 0.05, 1);
    b.cyl([1.1, 13.4, 0], [1.1, 16.6, 0], 0.09, 0.05, 10);
    yard(b, 1.1, 14.6, 1.7);
    yard(b, 1.1, 11.6, 1.9, 0.07);
    b.paint(0x596164, STEEL).box(1.9, 11.0, 0, 1.1, 0.1, 0.8, { bottom: true });
    radome(b, 1.0, 15.9, 0, 0.3);
    whip(b, -0.3, 9.1, 2.3, 5.2, -0.6);
    whip(b, -0.3, 9.1, -2.3, 5.2, -0.6);
    whip(b, 7.2, 9.1, 2.2, 3.4, 0.3);
  });
  radome(b, 3.8, 9.1, -1.3, 0.62);
  floodlight(b, 7.6, 9.1, 1.1, Math.PI / 2, 0.7);
  b.paint(0x50585c, STEEL).cyl([5.6, 9.1, 1.2], [5.6, 9.8, 1.2], 0.09, 0.09, 8);
  b.soft(5.6, 9.75, 1.2, 0.5, 0.45, 0.6, 0.1, 2);

  // Vordeck
  const guns = [gun(b, { x: 15.4, y: main(0.82) - 0.03, z: 0, s: 0.72 }, 0x7a858b, 5.0, 0.06)];
  breakwater(b, 18.2, main(0.88), 1.9, 0.55, 0x727c82);
  winch(b, 20.4, main(0.925) - 0.02, 0, 1.2, 0.28, 0x6f777a);
  b.both(() => {
    bollards(b, 19.2, main(0.9) - 0.01, 1.35, 0.8);
    bollards(b, 11.9, main(0.75), 3.1, 0.8);
    bollards(b, -10.4, 1.95, 3.5, 0.8);
    bollards(b, -22.4, 1.95, 3.1, 0.8);
    vent(b, 12.6, main(0.76), 1.9, 0.2, 0.75, 0x78838a);
    b.paint(0x687278, { rough: 0.6, wear: 0.8, rust: 0.3 }).soft(-13.5, 1.95, 3.1, 1.6, 0.75, 0.8, 0.06, 1);
    b.soft(-16, 1.95, 3.15, 1.2, 0.6, 0.7, 0.06, 1);
  });
  hatchField(b, 12.2, main(0.755) - 0.02, 0, 1, 1, 1.0, 0.25, 0x6a7479);
  hullRail(b, hull, 0.36, 0.8, { in: 0.1 });
  hullRail(b, hull, 0.01, 0.28, { in: 0.05, h: 0.85, step: 1.7 });
  crane(b, -9.5, 1.95, 3.0, 7.5, 0x747f86);
  anchors(b, hull, 18.2, 3.5, 0.62);
  portholes(b, hull, 2.75, range(-5, 12.5, 9), 0.16, 0.45);

  staff(b, 22.7, main(0.97) - 0.05, 1.7);
  hull.boxes(b, [0, 0.33, 0.6, 0.8, 0.92, 1]);
  b.addHit([0.2, 9, -0.9], [2, 15, 0.9]);
  b.addHit([13.8, 4, -1.2], [17, 6, 1.2]);
  const spin = new Builder(5);
  radarBar(spin, 2.5);
  return {
    build: b, hull, guns, floor: 2.1, skin: grey, shade: 0.7,
    look: { bottom: 0x4b231c, bootTop: 0.5, frame: 0.9, tear: 0.9 },
    lamps: [
      { x: 1.1, y: 16.7, z: 0, color: WHITE, size: 1.6 }, { x: 5.2, y: 7.55, z: 3.65, color: GREEN, size: 1.0 }, { x: 5.2, y: 7.55, z: -3.65, color: RED, size: 1.0 },
      { x: -8.15, y: 5.9, z: 2.0, color: WARM, size: 1.3 }, { x: -8.15, y: 5.9, z: -2.0, color: WARM, size: 1.3 }, { x: 22.6, y: main(0.97) + 1.74, z: 0, color: WHITE, size: 0.9 }
    ],
    spin: { build: spin, x: 2.05, y: 11.5, z: 0, speed: 2.1 },
    trim: { angle: 0.012, pivot: -8, lift: 0 }
  };
}

export function corvette(): ShipModel {
  const b = new Builder(22);
  const sheer = (s: number): number => 4.7 + 0.5 * smooth(0.55, 0.8, s) + 2.0 * Math.max(0, (s - 0.6) / 0.4) ** 1.9;
  const deck = (s: number): number => sheer(s) - 0.75 * smooth(0.84, 0.9, s);
  const wide = (s: number): number => 6.25 * taper(0.44, 2.1)(s) * tuck(0.9, 0.22)(s);
  const knuckle = (s: number): number => mix(2.5, sheer(s) - 1.15, smooth(0.35, 1, s));
  const hull = new Hull({
    length: 92, stations: 80,
    nodes: [
      { y: (s) => -3.8 + 1.9 * smooth(0.3, 0, s) + 1.6 * smooth(0.84, 1, s) ** 1.5, w: () => 0.1 },
      { y: () => 0, w: (s) => 5.5 * taper(0.4, 1.7)(s) * tuck(0.84, 0.24)(s), rows: 8, curve: bilge(1.9) },
      { y: knuckle, w: wide, rows: 7, crease: true, curve: (t, s) => t ** (0.95 + 0.35 * smooth(0.5, 1, s)) },
      { y: sheer, w: (s) => wide(s) - 0.36 * smooth(1, 0.8, s), rows: 3 }
    ],
    stem: (y) => (y > 0 ? -7.6 * (1 - y / 7.25) : -7.6 + y * 0.6),
    stern: (y) => -0.22 * y,
    decks: [{ s0: 0, s1: 1, y: deck, cells: 14, edge: 0.03, paint: () => b.paint(0x31383b, { rough: 0.88, wear: 1, rust: 0.08, kind: 3 }) }]
  });
  const grey = 0x66727a;
  const deckPaint = (): unknown => b.paint(0x31383b, { rough: 0.88, wear: 1, rust: 0.08 });
  const wall = (): void => { b.paint(0x6e7a81, { rough: 0.46, wear: 0.65, panel: 0.75, rust: 0.1 }); };
  hull.build(b, {
    side: () => b.paint(grey, { rough: 0.44, wear: 0.75, panel: 1, rust: 0.18, kind: 1 }),
    inner: () => b.paint(0x66727a, { rough: 0.6, wear: 0.8, panel: 0.4, rust: 0.15 }), deck: deckPaint
  });

  // Durchgehender Keil: Seiten setzen die Bordwand nach innen geneigt fort
  const h1: HouseSpec = { x0: -20.5, x1: 25.5, y0: 4.68, y1: 9.6, w: 5.86, side: 1.02, front: 4.2, back: 0.45, cutFront: [8.5, 3.2], cutBack: [1.2, 1.0], hit: true, rows: 4, lip: 0.04 };
  house(b, { ...h1, roof: deckPaint, win: { side: { y0: 2.95, y1: 3.4, w: 0.55, gap: 2.4, margin: 11, lit: 0.4 } } }, wall);
  const h2: HouseSpec = { x0: -2.5, x1: 17.4, y0: 9.62, y1: 13.1, w: 4.6, side: 0.72, front: 1.9, back: 0.5, cutFront: [3.2, 2.1], cutBack: [1, 0.9], hit: true, rows: 3, lip: 0.05 };
  house(b, {
    ...h2, roof: deckPaint,
    win: {
      front: { y0: 1.45, y1: 2.55, w: 1.02, gap: 0.12, margin: 0.05 }, corner: { y0: 1.45, y1: 2.55, w: 0.98, gap: 0.12, margin: 0.05 },
      side: { y0: 1.5, y1: 2.45, w: 1.05, gap: 0.14, margin: 5.4 }
    }
  }, wall);
  // Dunkles Band um die Brücke fasst die Fenster zusammen
  b.both(() => {
    sideDoor(b, h1, -14.5, 0x646f76);
    sideDoor(b, h1, 9.2, 0x646f76);
    sideVent(b, h1, -9.6, 7.3, 2.4, 1.3);
    sideVent(b, h1, -6.8, 7.3, 2.4, 1.3);
    // Bootstor in der Seite
    b.at(onSide(h1, 2.0, 5.05), () => {
      b.paint(0x434d52, { rough: 0.6, wear: 0.6, panel: 0.2 }).soft(0, 0, 0, 6.6, 2.9, 0.1, 0.04, 1);
      b.paint(0x525d63, { rough: 0.5, wear: 0.7, panel: 0.4 });
      for (let i = 0; i < 6; i++) b.soft(0, 0.12 + i * 0.45, 0.05, 6.3, 0.4, 0.08, 0.03, 1);
    });
  });
  // Hangartor
  b.at({ x: -20.5, y: 4.72, z: 0, ry: -Math.PI / 2, rx: -0.09 }, () => {
    b.paint(0x434d52, { rough: 0.6, wear: 0.6 }).soft(0, 0, 0.0, 7.0, 4.3, 0.14, 0.04, 1);
    b.paint(0x606b72, { rough: 0.5, wear: 0.8, rust: 0.12 });
    for (let i = 0; i < 8; i++) b.soft(0, 0.1 + i * 0.51, 0.06, 6.7, 0.46, 0.1, 0.04, 1);
  });
  // Turmmast: Pyramide mit flachen Antennenfeldern
  const t0: P2[] = [[3.0, 2.5], [9.2, 2.5], [11.6, 1.2], [11.6, -1.2], [9.2, -2.5], [3.0, -2.5], [1.2, -1.2], [1.2, 1.2]];
  const shrink = (k: number, cx: number): P2[] => t0.map((p) => [cx + (p[0] - 6.4) * k, p[1] * k]);
  wall();
  b.prism(t0, 13.1, 17.6, { top: shrink(0.72, 6.0), cap: false, rows: 3 });
  b.prism(shrink(0.72, 6.0), 17.6, 21.4, { top: shrink(0.42, 5.6), rows: 2 });
  b.addShade([2, 13.1, -2.2], [10.5, 17.6, 2.2]);
  b.addShade([3.6, 17.6, -1.4], [8, 21.4, 1.4]);
  b.addRoom([2.5, 13.2, -2], [10, 17.5, 2]);
  b.addHit([2, 13.1, -2.2], [10.4, 21.4, 2.2]);
  b.both(() => {
    array(b, { x: 5.95, y: 14.2, z: 2.28, rx: -0.155 }, 3.3, 2.7);
    b.at({ x: 9.75, y: 0, z: 1.62, ry: 1.1 }, () => array(b, { y: 14.2, z: -0.06, rx: -0.27 }, 1.9, 2.6));
  });
  b.whole(() => {
    b.paint(0x9aa3a7, { rough: 0.4, wear: 0.4 }).cyl([5.5, 21.4, 0], [5.5, 23.2, 0], 0.95, 0.82, 24, 0);
    b.ball([5.5, 23.2, 0], 0.82, 0.55, 0.82, 24, 6, 90, 180);
    b.paint(0x5f686c, STEEL).cyl([5.5, 23.6, 0], [5.5, 26.4, 0], 0.08, 0.04, 8);
    yard(b, 5.7, 19.4, 2.6, 0.07);
    whip(b, 1.0, 13.2, 3.1, 6.5, -0.9, 0.4);
    whip(b, 1.0, 13.2, -3.1, 6.5, -0.9, -0.4);
  });
  radome(b, 14.0, 13.1, 0, 0.75);
  b.both(() => radome(b, -0.6, 13.1, 2.7, 0.55));

  // Schornsteinblock mit seitlichen Auslässen, Startrohre dahinter
  const h3: HouseSpec = { x0: -14.6, x1: -6.4, y0: 9.62, y1: 13.0, w: 3.1, side: 0.7, front: 0.9, back: 1.1, cutFront: [1, 0.9], cutBack: [1, 0.9], hit: true, lip: 0.03, rows: 2 };
  house(b, { ...h3, roof: () => b.paint(0x15181a, { rough: 0.95, wear: 1 }) }, wall);
  b.both(() => {
    sideVent(b, h3, -11.9, 10.5, 1.9, 1.7);
    sideVent(b, h3, -9.3, 10.5, 1.9, 1.7);
  });
  b.paint(0x0d0f10, { rough: 0.95 });
  for (const x of [-11.8, -9.8]) for (const z of [-0.95, 0.95]) b.cyl([x, 13.0, z], [x - 0.25, 13.6, z], 0.55, 0.55, 18);
  tubes(b, -4.4, 9.62, 1, 2, 0x606b72);
  tubes(b, -4.4 + 0.01, 9.62, -1, 2, 0x606b72);
  const rear = pointGun({ x: -17.6, y: 9.65, z: 0, ry: Math.PI, s: 1.05 }, 0x6e7a81);

  // Vordeck
  const guns = [gun(b, { x: 30.4, y: deck(0.83) - 0.04, z: 0, s: 1.12 }, 0x6a767d, 6.2, 0.06), rear];
  breakwater(b, 36.4, deck(0.895) - 0.02, 2.4, 0.75, 0x606b72);
  hatchField(b, 26.6, deck(0.79) - 0.03, 0, 2, 3, 0.8, 0.35, 0x606b72);
  winch(b, 39.6, deck(0.93) - 0.03, 0, 1.6, 0.36, 0x626b70);
  b.both(() => {
    for (const x of [41.2, 33.2, -24, -43]) {
      const s = hull.station(x, 5);
      bollards(b, x, deck(s), Math.max(0.5, hull.half(s, deck(s)) - 0.65));
    }
    vent(b, 33.6, deck(0.865), 2.4, 0.24, 0.8, 0x646f76);
    vent(b, 22.4, 9.65, 3.1, 0.26, 0.8, 0x646f76);
    raft(b, 18.4, 9.65, 4.15, -0.2, 1.05);
    for (const x of [-19.2, 14.6]) raft(b, x, 9.7, 4.2, 0, 1.05);
    rail(b, [[-19.6, 9.65, 4.7], [20.4, 9.65, 4.7]], { step: 1.9, wires: 3 });
    floodlight(b, -20.0, 9.7, 3.0, -Math.PI / 2, 0.8);
  });
  anchors(b, hull, 36.2, 4.4, 0.85);
  hullRail(b, hull, 0.76, 0.845, { in: 0.12, step: 1.9 });
  hullRail(b, hull, 0.255, 0.285, { in: 0.12, step: 1.9 });
  deckNets(b, hull, 0.012, 0.25, deck, 1.25);
  portholes(b, hull, 3.75, [...range(-17, 20, 13)], 0.19, 0.4);
  b.paint(0x434d52, { rough: 0.5, wear: 0.8, rust: 0.4 });
  // Heckklappe
  b.at({ x: hull.x(0, 2.4), y: 0.9, z: 0, ry: -Math.PI / 2, rx: -0.2 }, () => {
    b.paint(0x5b656a, { rough: 0.55, wear: 0.8, rust: 0.2 }).soft(0, 0, 0.02, 4.6, 2.7, 0.12, 0.05, 1);
    b.paint(grey, { rough: 0.5, wear: 0.8, panel: 0.4, rust: 0.2 }).soft(0, 0.1, 0.07, 4.3, 2.5, 0.1, 0.05, 1);
  });

  staff(b, 44.2, deck(0.98) - 0.05, 2.4);
  hull.boxes(b, [0, 0.3, 0.62, 0.8, 0.92, 1]);
  const spin = new Builder(5);
  radarBar(spin, 3.0);
  return {
    build: b, hull, guns, floor: 2.5, skin: grey, shade: 1.05,
    look: { bottom: 0x47211b, bootTop: 0.7, frame: 1.2, tear: 1.35, pad: [-34.5, 4.6, 0.16, 1] },
    lamps: [
      { x: 5.5, y: 26.5, z: 0, color: WHITE, size: 2.2 }, { x: 13.4, y: 12.2, z: 4.35, color: GREEN, size: 1.3 }, { x: 13.4, y: 12.2, z: -4.35, color: RED, size: 1.3 },
      { x: -20.2, y: 9.9, z: 3.0, color: WARM, size: 1.8 }, { x: -20.2, y: 9.9, z: -3.0, color: WARM, size: 1.8 }, { x: 44.06, y: deck(0.98) + 2.44, z: 0, color: WHITE, size: 1.1 }
    ],
    spin: { build: spin, x: 8.6, y: 18.35, z: 0, speed: 1.8 }
  };
}

export function frigate(): ShipModel {
  const b = new Builder(23);
  const sheer = (s: number): number => 5.9 + 0.6 * smooth(0.2, 0.34, s) + 0.5 * smooth(0.6, 0.8, s) + 3.4 * Math.max(0, (s - 0.6) / 0.4) ** 1.9;
  const deck = (s: number): number => sheer(s) - 1.0 * smooth(0.86, 0.91, s);
  const wide = (s: number): number => 8.5 * taper(0.42, 2.05)(s) * tuck(0.88, 0.24)(s);
  const knuckle = (s: number): number => mix(3.9, sheer(s) - 1.7, smooth(0.4, 1, s));
  const hull = new Hull({
    length: 142, stations: 96,
    nodes: [
      { y: (s) => -5.5 + 2.8 * smooth(0.32, 0, s) + 1.6 * smooth(0.88, 1, s) ** 1.5, w: () => 0.14 },
      { y: () => 0, w: (s) => 7.6 * taper(0.38, 1.65)(s) * tuck(0.8, 0.26)(s), rows: 9, curve: bilge(2.1) },
      { y: knuckle, w: wide, rows: 8, crease: true, curve: (t, s) => t ** (0.95 + 0.5 * smooth(0.5, 1, s)) },
      { y: sheer, w: (s) => wide(s) - 0.22 * smooth(1, 0.8, s), rows: 3 }
    ],
    stem: (y) => (y > 0 ? -11.5 * (1 - y / 10.4) ** 1.12 : -11.5 + y * 0.5),
    stern: (y) => -0.2 * y,
    decks: [{ s0: 0, s1: 1, y: deck, cells: 16, edge: 0.03, paint: () => b.paint(0x363d40, { rough: 0.88, wear: 1, rust: 0.08, kind: 3 }) }]
  });
  const grey = 0x687277;
  const deckPaint = (): unknown => b.paint(0x363d40, { rough: 0.88, wear: 1, rust: 0.08 });
  const wall = (): void => { b.paint(0x727c81, { rough: 0.48, wear: 0.7, panel: 0.8, rust: 0.12 }); };
  const trim = { rough: 0.55, wear: 0.7, rust: 0.12 } as const;
  hull.build(b, {
    side: () => b.paint(grey, { rough: 0.45, wear: 0.8, panel: 1, rust: 0.2, kind: 1 }),
    inner: () => b.paint(0x687277, { rough: 0.6, wear: 0.8, panel: 0.4, rust: 0.15 }), deck: deckPaint
  });

  // Hangar achtern
  const hangar: HouseSpec = { x0: -44.5, x1: -26, y0: 5.85, y1: 13.2, w: 7.55, side: 0.95, back: 0.35, front: 0.6, cutBack: [0.8, 0.7], cutFront: [1.2, 1], hit: true, rows: 4, cols: 5 };
  house(b, { ...hangar, roof: deckPaint, win: { side: { y0: 5.3, y1: 5.8, w: 0.6, gap: 2.2, margin: 1.6, lit: 0.5 } } }, wall);
  for (const z of [-3.35, 3.35]) {
    b.at({ x: -44.5, y: 5.95, z, ry: -Math.PI / 2, rx: -0.048 }, () => {
      b.paint(0x475054, { rough: 0.6 }).soft(0, 0, 0, 5.6, 5.5, 0.16, 0.05, 1);
      b.paint(0x5d676c, { rough: 0.5, wear: 0.9, rust: 0.14 });
      for (let i = 0; i < 10; i++) b.soft(0, 0.12 + i * 0.53, 0.06, 5.3, 0.48, 0.12, 0.05, 1);
    });
  }
  // Leitstand über dem Landedeck
  const tower: HouseSpec = { x0: -44.9, x1: -40.8, y0: 13.3, y1: 15.7, w: 2.0, side: 0.12, back: -0.3, front: 0.3, hit: false };
  house(b, { ...tower, roof: deckPaint, win: { back: { y0: 0.95, y1: 1.85, w: 0.85, gap: 0.12, margin: 0.15, lit: 0.6 }, side: { y0: 0.95, y1: 1.8, w: 0.9, gap: 0.15, margin: 0.3, lit: 0.4 } } }, wall);
  const rear = pointGun({ x: -34, y: 13.32, z: 0, ry: Math.PI, s: 1.25 }, 0x727c81);

  // Mittelschiff schmaler: Seitendecks mit Beibooten
  const mid: HouseSpec = { x0: -26, x1: 6.5, y0: 6.45, y1: 10.9, w: 5.1, side: 0.2, hit: true, rows: 3, cols: 7, room: true };
  house(b, { ...mid, roof: deckPaint, win: { side: { y0: 1.4, y1: 1.9, w: 0.5, gap: 2.1, margin: 1.2, lit: 0.45 } } }, wall);
  b.both(() => {
    tender(b, -9.5, 8.05, 6.75, 8.6);
    tender(b, -20.2, 7.95, 6.75, 7.2);
    b.whole(() => {
      for (const x of [-12.6, -6.6, -22.6, -17.8]) {
        b.paint(0x5d676c, { ...trim, rust: 0.3 });
        b.box(x, 6.45, 6.75, 0.3, 0.95, 1.4);
        b.tube([[x, 6.45, 5.3], [x, 9.8, 5.35], [x, 10.7, 5.9], [x, 10.75, 7.1]], 0.15, 8, { caps: true });
        b.fine(() => b.cyl([x, 10.7, 6.8], [x, 8.6, 6.8], 0.03, 0.03, 4));
      }
    });
    for (const x of [-25, -14.9, -2.4, 3.6]) b.at({ x, y: 6.48, z: 5.1 }, () => door(b, 0, 0, 0, 0, 0x687277));
    for (const x of [-1, 0.9]) louvre(b, x, 8.6, 5.03, 0, 1.6, 1.3);
    rail(b, [[-25.6, 10.98, 4.8], [-15, 10.98, 4.8]], { step: 1.9 });
    for (let i = 0; i < 4; i++) raft(b, -4.6 + i * 1.75, 10.95, 4.25, 0, 1.05);
  });

  // Vorderer Aufbau in Stufen
  const h1: HouseSpec = { x0: 6.5, x1: 36.5, y0: 6.5, y1: 11.1, w: 7.85, side: 0.82, front: 2.8, back: 0.1, cutFront: [7.5, 3.6], hit: true, rows: 4, cols: 6 };
  house(b, { ...h1, roof: deckPaint, win: { side: { y0: 2.5, y1: 3.0, w: 0.55, gap: 1.9, margin: 2.4, lit: 0.45 } } }, wall);
  const h2: HouseSpec = { x0: 8, x1: 31.5, y0: 11.2, y1: 14.9, w: 6.6, side: 0.6, front: 1.5, back: 0.3, cutFront: [5, 3.1], cutBack: [1, 1], hit: true, rows: 3, cols: 5 };
  house(b, { ...h2, roof: deckPaint, win: { side: { y0: 1.7, y1: 2.2, w: 0.5, gap: 2.3, margin: 2, lit: 0.35 } } }, wall);
  const h3: HouseSpec = { x0: 14.5, x1: 28.8, y0: 15.0, y1: 18.3, w: 6.0, side: 0.12, front: -0.1, back: 0.3, cutFront: [3.2, 2.9], cutBack: [1, 1], hit: true, rows: 3, cols: 3, lip: 0.22 };
  house(b, {
    ...h3, roof: deckPaint,
    win: {
      front: { y0: 1.35, y1: 2.5, w: 1.05, gap: 0.13, margin: 0.05, lit: 0.1 }, corner: { y0: 1.35, y1: 2.5, w: 1.0, gap: 0.13, margin: 0.05 },
      side: { y0: 1.35, y1: 2.45, w: 1.1, gap: 0.15, margin: 1.1, lit: 0.1 }, back: { y0: 1.5, y1: 2.3, w: 0.9, gap: 0.6, margin: 1.2 }
    }
  }, wall);
  const h4: HouseSpec = { x0: 11.5, x1: 25, y0: 18.4, y1: 20.8, w: 4.1, side: 0.45, front: 1.1, back: 0.2, cutFront: [2, 1.6], cutBack: [1, 0.8], rows: 2, lip: 0.05 };
  house(b, { ...h4, roof: deckPaint }, wall);
  b.both(() => {
    // Brückennock mit eigenem Schanzkleid
    b.paint(0x687277, { ...trim, panel: 0.4 });
    b.prism([[21.2, 8.1], [24.6, 8.1], [25.2, 5.6], [20.6, 5.6]], 15.0, 16.15, { bottom: true });
    b.paint(0x687277, trim).cyl([22.8, 11.6, 6.2], [22.8, 15, 7.6], 0.12, 0.12, 8);
    b.paint(0x50585c, STEEL).cyl([23, 16.1, 7.4], [23, 16.8, 7.4], 0.08, 0.08, 8);
    b.soft(23, 16.75, 7.4, 0.45, 0.45, 0.55, 0.1, 2);
    sideDoor(b, h1, 9.2, 0x687277);
    sideDoor(b, h1, 17.5, 0x687277);
    sideDoor(b, h2, 12.4, 0x687277);
    sideVent(b, h1, 12.6, 9.0, 2.2, 1.3);
    sideVent(b, h1, 21.5, 9.0, 2.2, 1.3);
    // flache Antennenfelder an den Ecken
    b.at({ x: 29.05, y: 0, z: 4.65, ry: 0.98 }, () => array(b, { y: 11.75, z: -0.28, rx: -0.36 }, 3.3, 2.7));
    rail(b, [[7, 11.2, 6.75], [27.4, 11.2, 6.75], [33.2, 11.2, 3.8]], { step: 1.9 });
    rail(b, [[8.6, 15, 5.85], [14, 15, 5.85]], { step: 1.7 });
    for (const x of [9.6, 11.6]) raft(b, x, 11.2, 6.0, 0, 1.05);
    stairs(b, 6.8, 11.0, 5.6, 15, 3.6, 0.8);
    radome(b, 10.2, 15.0, 3.8, 0.85);
    radome(b, 23.4, 20.85, 2.1, 0.5);
    whip(b, 13.2, 20.8, 3.3, 7.5, -1.0, 0.5);
    whip(b, 27.8, 18.4, 4.4, 5.0, 0.4, 0.4);
  });

  // Hauptmast: kantiger Turm mit Antennenfeldern, Rahen und Drehradar
  const t0: P2[] = [[13.8, 2.6], [19.4, 2.6], [21.4, 1.2], [21.4, -1.2], [19.4, -2.6], [13.8, -2.6], [12.4, -1.2], [12.4, 1.2]];
  const shrink = (k: number, cx: number): P2[] => t0.map((p) => [cx + (p[0] - 16.9) * k, p[1] * k]);
  wall();
  b.prism(t0, 20.8, 26.2, { top: shrink(0.74, 16.5), cap: false, rows: 3 });
  b.prism(shrink(0.74, 16.5), 26.2, 31.2, { top: shrink(0.46, 16.1), rows: 2 });
  b.addShade([13.2, 20.8, -2.3], [20.4, 26.2, 2.3]);
  b.addShade([14, 26.2, -1.5], [18.6, 31.2, 1.5]);
  b.addRoom([13.4, 20.9, -2.1], [20, 26, 2.1]);
  b.addHit([12.2, 18.4, -3], [22, 31.2, 3]);
  b.both(() => array(b, { x: 16.4, y: 21.9, z: 2.4, rx: -0.125 }, 3.4, 3.4));
  b.at({ x: 21.1, y: 21.9, z: 0, ry: Math.PI / 2, rx: -0.24 }, () => array(b, { y: 0, z: -0.02 }, 2.0, 3.2));
  b.whole(() => {
    b.paint(0x5d676c, trim).soft(16.1, 31.15, 0, 3.6, 0.22, 3.8, 0.08, 1);
    rail(b, [[17.8, 31.35, 1.8], [14.4, 31.35, 1.8], [14.4, 31.35, -1.8], [17.8, 31.35, -1.8], [17.8, 31.35, 1.8]], { h: 0.95, step: 1.2 });
    b.paint(0x5d676c, trim).cyl([15.2, 31.3, 0], [15.0, 39.6, 0], 0.28, 0.1, 12);
    yard(b, 15.1, 34.6, 2.6, 0.08);
    yard(b, 15.05, 37.0, 1.7, 0.06);
    yard(b, 16.4, 28.2, 4.2, 0.1);
    b.paint(0xb9bdbb, { rough: 0.4, wear: 0.4 }).cyl([15.05, 36.0, 0], [15.05, 36.5, 0], 0.55, 0.55, 18);
    b.paint(0x596164, STEEL).box(19.2, 27.0, 0, 2.2, 0.14, 1.6, { bottom: true });
    radome(b, 19.6, 27.1, 0, 0.6);
  });

  // Schornstein, hinterer Mast, Startrohre
  const funnel: HouseSpec = { x0: -13.5, x1: -2.2, y0: 11.0, y1: 17.2, w: 3.3, side: 0.7, front: 1.3, back: 1.0, cutFront: [1.4, 1.2], cutBack: [1.2, 1.1], hit: true, rows: 3, cols: 2, lip: 0.12 };
  house(b, { ...funnel, roof: () => b.paint(0x141618, { rough: 0.95, wear: 1 }) }, wall);
  b.paint(0x202527, { rough: 0.9, wear: 1 });
  b.prism([[-12.75, 2.72], [-3.55, 2.72], [-3.2, 2.3], [-3.2, -2.3], [-3.55, -2.72], [-12.75, -2.72], [-12.95, -2.3], [-12.95, 2.3]], 16.1, 17.24, { cap: false });
  b.both(() => {
    sideVent(b, funnel, -9.8, 12.2, 2.2, 2.4);
    sideVent(b, funnel, -6.3, 12.2, 2.2, 2.4);
  });
  b.paint(0x0c0e0f, { rough: 0.95 });
  for (const x of [-10.6, -7.9, -5.3]) for (const z of [-1.15, 1.15]) b.cyl([x, 17.2, z], [x - 0.35, 18.1, z], 0.72, 0.72, 20);
  lattice(b, -17.0, 11.0, 20.5, 1.3, 0.6, 0x687277, 6);
  b.whole(() => {
    b.paint(0x5d676c, trim).soft(-17, 20.45, 0, 2.4, 0.18, 2.4, 0.06, 1);
    yard(b, -17, 18.0, 2.4, 0.07);
    b.paint(0x5f676a, STEEL).cyl([-17.6, 20.6, 0], [-17.7, 25.6, 0], 0.1, 0.05, 8);
  });
  tubes(b, -22.4, 11.0, 1, 3, 0x5d676c);
  tubes(b, -22.39, 11.0, -1, 3, 0x5d676c);

  // Vordeck: Lukenfeld, Geschütz, Wellenbrecher, Ankergeschirr
  hatchField(b, 42.6, deck(0.8) - 0.05, 0, 4, 6, 1.05, 0.85, 0x5d676c);
  const main = gun(b, { x: 52.2, y: deck(0.867) - 0.05, z: 0, s: 1.4 }, 0x6d777c, 6.4, 0.06);
  breakwater(b, 59.4, deck(0.918) - 0.02, 2.7, 0.95, 0x5d676c);
  winch(b, 62.4, deck(0.94) - 0.03, 0, 1.8, 0.42, 0x646c70);
  const guns = [main, pointGun({ x: 34, y: 11.2, z: 0, s: 1.1 }, 0x727c81), rear];
  b.both(() => {
    for (const x of [65, 57.8, 47.5, -24.4, -47, -67.5]) {
      const s = hull.station(x, 7);
      bollards(b, x, deck(s), Math.max(0.5, hull.half(s, deck(s)) - 0.75), 1.1);
    }
    for (const x of [47.4, 56.2]) vent(b, x, deck(hull.station(x, 8)), 3.4, 0.3, 0.95, 0x687277);
    b.paint(0x5d676c, trim).soft(48.4, deck(0.84) - 0.02, 4.4, 1.6, 0.7, 0.9, 0.07, 1);
    ring(b, [-3.6, 9.0, 5.25], 0.34, 0.07, 0x9c4a26);
    for (const z of [2.0, 5.6]) floodlight(b, -44.3, 13.35, z, -Math.PI / 2, 0.85);
  });
  anchors(b, hull, 57.6, 6.3, 1.1);
  hullRail(b, hull, 0.755, 0.865, { in: 0.14, step: 2.0 });
  hullRail(b, hull, 0.325, 0.54, { in: 0.14, step: 2.0 });
  deckNets(b, hull, 0.01, 0.185, deck, 1.45);
  portholes(b, hull, 4.75, range(-38, 34, 22), 0.21, 0.42);
  b.at({ x: hull.x(0, 2.6), y: 0.9, z: 0, ry: -Math.PI / 2, rx: -0.19 }, () => {
    b.paint(0x475054, { rough: 0.55, wear: 0.8, rust: 0.2 }).soft(0, 0, 0.02, 5.6, 3.5, 0.14, 0.05, 1);
    b.paint(grey, { rough: 0.5, wear: 0.8, panel: 0.4, rust: 0.2 }).soft(0, 0.12, 0.08, 5.2, 3.25, 0.12, 0.05, 1);
  });

  staff(b, 68.6, deck(0.983) - 0.05, 3);
  staff(b, -70.2, deck(0), 3.4);
  hull.boxes(b, [0, 0.65, 0.88, 1]);
  const spin = new Builder(5);
  radarBar(spin, 5.2);
  return {
    build: b, hull, guns, floor: 2.7, skin: grey, shade: 1.4,
    look: { bottom: 0x47211b, bootTop: 0.9, frame: 1.4, tear: 1.9, pad: [-57, 6.0, 0.2, 1] },
    lamps: [
      { x: 15, y: 39.8, z: 0, color: WHITE, size: 2.8 }, { x: -17.7, y: 25.8, z: 0, color: WHITE, size: 2.4 },
      { x: 23, y: 16.4, z: 8.3, color: GREEN, size: 1.7 }, { x: 23, y: 16.4, z: -8.3, color: RED, size: 1.7 },
      ...[2.0, 5.6, -2.0, -5.6].map((z) => ({ x: -44.6, y: 13.6, z, color: WARM, size: 2.0 })), { x: 68.4, y: deck(0.983) + 3.05, z: 0, color: WHITE, size: 1.3 }, { x: -70.4, y: deck(0) + 3.5, z: 0, color: WHITE, size: 1.3 }
    ],
    spin: { build: spin, x: 17.2, y: 32.6, z: 0, speed: 1.5 }
  };
}
