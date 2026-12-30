/** Schlachtschiff (264 m) nach dem amerikanischen Typ «Iowa» von 1943 im Umbau der Achtziger: drei Drillingstürme, schlanker Feuerleitturm, zwei hohe Schornsteine, dazu Radar und Lenkwaffen in Startkästen. */
import { Builder, mix, smooth, type P2, type Place, type V3 } from './ship-build.ts';
import { bilge, range, sail } from './ship-capital.ts';
import { fixedGun, lathe, stack, tripod } from './ship-gear.ts';
import { Hull, taper, tuck } from './ship-hull.ts';
import {
  anchors, bollards, breakwater, door, floodlight, house, hullRail, louvre, onSide, pointGun, portholes, radome, raft,
  rail, staff, STEEL, strake, tender, vent, whip, winch, yard, type HouseSpec
} from './ship-kit.ts';
import { GREEN, RED, WARM, WHITE, type ShipModel, type Turret } from './ship-types.ts';

const GREY = 0x666f72;
const PLATE = 0x5d666a;

/** Drillingsturm: flaches, schräges Panzerhaus, drei lange Rohre */
function triple(b: Builder, p: Place & { x: number; y: number }): Turret {
  const [mount, tube] = [new Builder(3), new Builder(4)];
  const skin = { rough: 0.5, wear: 0.8, panel: 0.4, rust: 0.16 } as const;
  mount.whole(() => mount.at(p, () => {
    mount.paint(0x454d51, STEEL).cyl([0, -0.1, 0], [0, 0.7, 0], 5.5, 5.4, 44);
    const foot: P2[] = [[-8.6, 4.6], [-6.2, 5.6], [3.6, 5.5], [6.6, 4.3], [6.6, -4.3], [3.6, -5.5], [-6.2, -5.6], [-8.6, -4.6]];
    const top: P2[] = [[-8.4, 4.3], [-6.1, 5.2], [2.2, 5.0], [3.9, 3.8], [3.9, -3.8], [2.2, -5.0], [-6.1, -5.2], [-8.4, -4.3]];
    mount.paint(0x6c7578, skin).prism(foot, 0.6, 3.9, { top, rows: 3, cols: 3, bottom: true });
    // Entfernungsmesser: die «Ohren»
    mount.paint(PLATE, STEEL).cyl([-5.4, 3.0, -7.1], [-5.4, 3.0, 7.1], 0.5, 0.5, 14);
    for (const z of [-7.1, 7.1]) mount.soft(-5.4, 2.4, z, 1.3, 1.2, 0.6, 0.12, 2);
    mount.paint(0x4a5256, STEEL);
    for (const z of [-3.1, 0, 3.1]) mount.soft(5.0, 1.3, z, 2.2, 2.1, 1.75, 0.3, 2);
    for (const [x, z] of [[-1.6, 2.9], [-1.6, -2.9], [-6.6, 0]] as const) mount.soft(x, 3.85, z, 1.0, 0.36, 1.0, 0.08, 1);
    rail(mount, [[-7.9, 3.95, 3.9], [-7.9, 3.95, -3.9]], { h: 0.9, step: 1.5 });
  }), p.x);
  const lift = 0.045;
  tube.whole(() => tube.at(p, () => tube.at({ x: 5.2, y: 2.4, z: 0, rz: lift }, () => {
    for (const z of [-3.1, 0, 3.1]) {
      tube.paint(0x2d3235, { rough: 0.9 }).cyl([0.4, 0, z], [1.9, 0, z], 0.86, 0.7, 18);
      tube.paint(0x666f72, { rough: 0.45, wear: 0.6 });
      tube.cyl([1.5, 0, z], [6.4, 0, z], 0.62, 0.52, 20, 0);
      tube.cyl([6.4, 0, z], [17, 0, z], 0.47, 0.31, 20);
      tube.paint(0x2f3538, { rough: 0.6 }).cyl([16.7, 0, z], [17.3, 0, z], 0.36, 0.36, 18);
      tube.paint(0x0a0c0d, { rough: 1 }).cyl([17.28, 0, z], [17.34, 0, z], 0.22, 0.22, 14);
    }
  })), p.x);
  const s = Math.cos(p.ry ?? 0);
  b.addShade([p.x - 7, p.y, -5], [p.x + 7, p.y + 3.8, 5]);
  b.addHit([p.x - (s > 0 ? 8.5 : 6.6), p.y - 0.5, -5.5], [p.x + (s > 0 ? 6.6 : 8.5), p.y + 3.9, 5.5]);
  return { mount, tube, x: p.x, y: p.y + 2.4, z: 0, rest: p.ry ?? 0, tilt: lift, lead: 5.2, length: 17.3 };
}

/** Zwillingsturm der Mittelartillerie: kantiges Haus mit abgeschrägten Ecken, zwei Rohre */
function twin(b: Builder, p: Place & { x: number; y: number; z: number }): Turret {
  const [mount, tube] = [new Builder(3), new Builder(4)];
  mount.whole(() => mount.at(p, () => {
    mount.paint(0x454d51, STEEL).cyl([0, -0.05, 0], [0, 0.4, 0], 2.2, 2.1, 26);
    mount.paint(0x6c7578, { rough: 0.52, wear: 0.7, panel: 0.3, rust: 0.14 }).prism([[-2.7, 1.5], [-2.2, 1.95], [1.5, 1.95], [2.4, 1.2], [2.4, -1.2], [1.5, -1.95], [-2.2, -1.95], [-2.7, -1.5]], 0.4, 3.0,
      { top: [[-2.6, 1.3], [-2.1, 1.7], [0.9, 1.7], [1.5, 1.0], [1.5, -1.0], [0.9, -1.7], [-2.1, -1.7], [-2.6, -1.3]], bottom: true });
    mount.paint(PLATE, STEEL).soft(-1.2, 2.96, 0.8, 0.8, 0.4, 0.7, 0.08, 1);
    mount.soft(-1.2, 2.96, -0.8, 0.8, 0.4, 0.7, 0.08, 1);
    mount.paint(0x23282a, { rough: 0.9 });
    for (const q of [-0.62, 0.62]) mount.soft(1.9, 1.1, q, 0.7, 1.3, 0.6, 0.1, 1);
  }), p.x);
  const lift = 0.09;
  tube.whole(() => tube.at(p, () => tube.at({ x: 1.6, y: 1.75, z: 0, rz: lift }, () => {
    for (const q of [-0.62, 0.62]) {
      tube.paint(0x666f72, { rough: 0.45, wear: 0.6 }).cyl([0.3, 0, q], [2.4, 0, q], 0.24, 0.2, 14);
      tube.paint(0x3b4144, { rough: 0.45, metal: 0.6, wear: 0.5 }).cyl([2.3, 0, q], [5.9, 0, q], 0.16, 0.11, 12);
      tube.paint(0x0a0c0d, { rough: 1 }).cyl([5.89, 0, q], [5.93, 0, q], 0.08, 0.08, 10);
    }
  })), p.x);
  b.addShade([p.x - 2, p.y, p.z - 2], [p.x + 2, p.y + 2.9, p.z + 2]);
  return { mount, tube, x: p.x, y: p.y + 1.75, z: p.z, rest: p.ry ?? 0, tilt: lift, lead: 1.6, length: 5.9 };
}

export function battleship(): ShipModel {
  const b = new Builder(41);
  const sheer = (s: number): number => 7.2 + 0.5 * smooth(0.3, 0, s) + 5.4 * Math.max(0, (s - 0.6) / 0.4) ** 1.7;
  const deck = (s: number): number => sheer(s) - 0.95 * smooth(0.925, 0.955, s);
  // langer, schlanker Vorderleib; hinten rund wie ein Kreuzerheck
  const round = (s: number): number => (s < 0.085 ? 0.03 + 0.97 * Math.sqrt(1 - (1 - s / 0.085) ** 2) : 1);
  const wide = (s: number): number => 16.45 * taper(0.5, 1.3)(s) * tuck(0.8, 0.28)(s) * round(s);
  const hull = new Hull({
    length: 264, stations: 116,
    nodes: [
      { y: (s) => -9.6 + 4.6 * smooth(0.28, 0, s) + 2.4 * smooth(0.9, 1, s) ** 1.5, w: () => 0.2 },
      { y: () => 0, w: (s) => 16.2 * taper(0.46, 1.14)(s) * tuck(0.66, 0.3)(s) * round(s), rows: 9, curve: bilge(3.2) },
      { y: (s) => mix(4.4, sheer(s) - 1.6, smooth(0.45, 1, s)), w: wide, rows: 7, curve: (t, s) => t ** (0.95 + 0.75 * smooth(0.55, 1, s)) },
      { y: sheer, w: (s) => wide(s) - 0.12 * smooth(1, 0.85, s), rows: 3 }
    ],
    stem: (y) => (y > 0 ? -13 * Math.max(0, 1 - y / 12.7) ** 1.15 : -13 + y * 0.45),
    stern: (y) => 0.25 * y - 1.6,
    decks: [{ s0: 0, s1: 1, y: deck, cells: 18, edge: 0.04, paint: () => b.paint(0x776b57, { rough: 0.9, wear: 0.9, rust: 0.05, kind: 3 }) }]
  });
  const at = (x: number): number => deck(hull.station(x, 8));
  const steel = (): unknown => b.paint(0x3f474a, { rough: 0.85, wear: 0.9, rust: 0.1 });
  const wall = (): void => { b.paint(0x717a7c, { rough: 0.5, wear: 0.75, panel: 0.75, rust: 0.12 }); };
  const trim = { rough: 0.55, wear: 0.7, rust: 0.12 } as const;
  const dark = (): unknown => b.paint(0x131517, { rough: 0.95, wear: 1 });
  hull.build(b, {
    side: () => b.paint(GREY, { rough: 0.45, wear: 0.8, panel: 1, rust: 0.24, kind: 1 }),
    inner: () => b.paint(PLATE, { rough: 0.6, wear: 0.8, panel: 0.4, rust: 0.2 }), deck: () => b.paint(0x776b57, { rough: 0.9, wear: 0.9, rust: 0.05 })
  });
  // Kanten des Panzergürtels
  b.paint(0x535c60, { rough: 0.5, wear: 0.9, rust: 0.3 });
  strake(b, hull, () => 4.5, 0.26, 0.17, 0.85, 44);
  strake(b, hull, () => 1.5, 0.2, 0.17, 0.85, 44);

  // Türme auf ihren Panzerröhren
  const tower = (x: number, y0: number, y1: number): void => {
    b.paint(0x5f686b, { rough: 0.5, wear: 0.85, panel: 0.5, rust: 0.18 }).cyl([x, y0, 0], [x, y1, 0], 5.7, 5.6, 48);
  };
  tower(74, at(74) - 0.6, 9.7);
  tower(52, at(52) - 0.6, 13.1);
  tower(-66, at(-66) - 0.6, 8.6);
  const big = [triple(b, { x: 74, y: 9.7, z: 0 }), triple(b, { x: 52, y: 13.1, z: 0 }), triple(b, { x: -66, y: 8.6, z: 0, ry: Math.PI })];

  // Unterer Aufbau, von Turm zu Turm
  const low: HouseSpec = { x0: -54, x1: 42, y0: 7.1, y1: 11.6, w: 11.8, side: 0.15, front: 0.5, back: 0.3, cutFront: [8, 5.5], cutBack: [7, 5], hit: true, rows: 2, cols: 8 };
  house(b, { ...low, roof: steel as () => void, win: { side: { y0: 2.4, y1: 2.9, w: 0.5, gap: 2.6, margin: 10, lit: 0.4 } } }, wall);
  const mid: HouseSpec = { x0: -46, x1: 37, y0: 11.7, y1: 15.4, w: 7.2, side: 0.2, front: 0.5, back: 0.3, cutFront: [4.5, 3.2], cutBack: [3, 2.5], hit: true, rows: 2, cols: 7 };
  house(b, { ...mid, roof: steel as () => void, win: { side: { y0: 1.7, y1: 2.2, w: 0.5, gap: 2.2, margin: 5, lit: 0.45 } } }, wall);

  // Brückenturm: gepanzerter Leitstand, darum die runde Brücke, darüber der schlanke Feuerleitturm mit seinen Galerien
  const h3: HouseSpec = { x0: 9, x1: 35, y0: 15.5, y1: 19.4, w: 6.2, side: 0.2, front: 0.4, back: 0.3, cutFront: [4.6, 3.6], cutBack: [1.4, 1.2], rows: 3, cols: 3 };
  house(b, { ...h3, roof: steel as () => void, win: { side: { y0: 2, y1: 2.5, w: 0.5, gap: 2.0, margin: 3.6, lit: 0.35 } } }, wall);
  const h4: HouseSpec = { x0: 14, x1: 34, y0: 19.5, y1: 23.2, w: 5.9, side: 0.1, front: -0.1, back: 0.3, cutFront: [4.4, 3.8], cutBack: [1.6, 1.4], rows: 3, cols: 3, lip: 0.26 };
  house(b, {
    ...h4, roof: steel as () => void,
    win: {
      front: { y0: 1.6, y1: 2.6, w: 0.85, gap: 0.2, margin: 0.05, lit: 0.1 }, corner: { y0: 1.6, y1: 2.6, w: 0.85, gap: 0.2, margin: 0.1 },
      side: { y0: 1.6, y1: 2.55, w: 0.85, gap: 0.24, margin: 1.4, lit: 0.1 }, back: { y0: 1.7, y1: 2.5, w: 0.8, gap: 0.7, margin: 1.2 }
    }
  }, wall);
  b.whole(() => {
    b.paint(0x5f686c, { rough: 0.45, wear: 0.85, rust: 0.14 }).cyl([29.6, 23.2, 0], [29.6, 26.4, 0], 2.7, 2.6, 34);
    dark();
    b.cyl([29.6, 25.2, 0], [29.6, 25.5, 0], 2.72, 2.71, 34, 0);
    b.paint(PLATE, STEEL).cyl([29.6, 26.4, 0], [29.6, 26.7, 0], 2.85, 2.85, 34);
    b.cyl([28.9, 26.7, 0.8], [28.9, 27.5, 0.8], 0.22, 0.2, 10);
  }, 29.6);
  wall();
  lathe(b, 21, 0, [[4.3, 23.2], [3.75, 25.2], [3.55, 31], [3.3, 37.6]], 32, 1.12, 1);
  for (const [y, r] of [[27.2, 5.0], [31.4, 4.7], [35.2, 4.4]] as const) b.whole(() => {
    b.paint(PLATE, trim).cyl([21, y, 0], [21, y + 0.18, 0], r * 1.06, r * 1.06, 32);
    rail(b, Array.from({ length: 17 }, (_, i): V3 => [21 + Math.cos((i / 8) * Math.PI) * r, y + 0.18, Math.sin((i / 8) * Math.PI) * r]), { h: 0.95, step: 1.9 });
    // Sehschlitze unter der Galerie
    dark();
    for (let i = -3; i <= 3; i++) b.at({ x: 21, y: y - 1.5, z: 0, ry: i * 0.32 }, () => b.box(3.62 * 1.02, 0, 0, 0.3, 0.5, 0.62, { bottom: true }));
  }, 21);
  b.addShade([14, 15.5, -5], [32, 23.2, 5]);
  b.addShade([17.4, 23.2, -3.2], [24.6, 37.6, 3.2]);
  b.addRoom([12, 15.6, -5], [31, 23, 5]);
  b.addRoom([18, 23.3, -2.6], [24, 37, 2.6]);
  b.addHit([9, 15.4, -6.2], [35, 38, 6.2]);
  /** Feuerleitgerät: drehbarer Kasten mit langem Rohr quer */
  const director = (x: number, y: number, s: number, z = 0, ry = 0): void => b.whole(() => b.at({ x, y, z, s, ry }, () => {
    b.paint(PLATE, STEEL).cyl([0, 0, 0], [0, 1.1, 0], 1.7, 1.6, 26);
    b.paint(0x737c7f, trim).soft(0, 1.0, 0, 3.6, 2.2, 3.2, 0.2, 2);
    b.paint(PLATE, STEEL).cyl([-0.4, 2.2, -4.2], [-0.4, 2.2, 4.2], 0.42, 0.42, 14);
    for (const z of [-4.2, 4.2]) b.soft(-0.4, 1.7, z, 1.1, 1.0, 0.5, 0.1, 2);
    b.paint(0x9aa2a4, { rough: 0.45, wear: 0.4 }).cyl([1.7, 2.1, 0], [2.3, 2.3, 0], 0.5, 1.25, 24);
  }), x);
  b.paint(PLATE, trim).cyl([21, 37.5, 0], [21, 37.9, 0], 4.1, 4.1, 32);
  director(21.6, 37.9, 1.1);
  director(-46.5, 15.4, 1.05);
  b.both((dir) => director(12.6, 19.5, 0.72, 5.4, dir > 0 ? -Math.PI / 2 : -Math.PI / 2));
  b.whole(() => {
    // Mast hinter dem Turm mit dem grossen Luftraumradar
    b.paint(PLATE, trim).cyl([15.4, 23.2, 0], [15.0, 55.4, 0], 0.55, 0.14, 14);
    for (const z of [-1, 1]) b.cyl([12.4, 23.2, 2.8 * z], [15.0, 42.6, 0.25 * z], 0.26, 0.18, 8);
    b.soft(14.6, 42.6, 0, 4.4, 0.24, 4.6, 0.06, 1);
    yard(b, 15.1, 48.2, 4.8, 0.1);
    yard(b, 15.05, 51.6, 3.0, 0.07);
    yard(b, 15.2, 38.4, 6.4, 0.12);
    b.paint(0x8f979a, { rough: 0.5 }).cyl([15, 55.2, 0], [15, 56.4, 0], 0.5, 0.5, 16);
  }, 15);
  b.both(() => {
    // Brückennock mit Signalscheinwerfer
    b.paint(PLATE, { ...trim, panel: 0.4 }).prism([[24.6, 10], [28.6, 10], [29.2, 6.2], [23.8, 6.2]], 19.7, 21.0, { bottom: true });
    floodlight(b, 26.6, 21.0, 9.4, 0.3, 0.2);
    radome(b, 17.6, 23.3, 4.4, 0.8);
    whip(b, 11.6, 15.4, 5.6, 9, -1.1, 0.8);
    rail(b, [[36, 15.4, 5.0], [12, 15.4, 6.8]], { step: 2 });
    rail(b, [[30, 11.7, 11.4], [-46, 11.7, 11.4]], { step: 2.6 });
    for (const x of [28, 4, -24, -40]) b.at(onSide(low, x, 7.3), () => door(b, 0, 0, 0, 0, PLATE));
    for (const x of [20, -4, -30]) b.at(onSide(mid, x, 11.8), () => door(b, 0, 0, 0, 0, PLATE));
    for (const x of [14, -14, -34]) b.at(onSide(low, x, 8.2), () => louvre(b, 0, 0, 0, 0, 3, 1.7));
    // Podest der Nahabwehr
    b.paint(0x69726f, trim).prism([[3.4, 11.2], [8.6, 11.2], [8.6, 7.6], [3.4, 7.6]], 11.7, 13.6);
    // gepanzerte Startkästen für Lenkwaffen, schräg nach aussen
    b.whole(() => {
      for (const x of [-12, -19.6]) b.at({ x, y: 11.7, z: 9.6 }, () => {
        b.paint(0x5b645f, { rough: 0.5, wear: 0.8, panel: 0.5, rust: 0.12 }).soft(0, 0.5, 0, 6.4, 1.9, 3.2, 0.14, 2);
        b.paint(0x434b4e, STEEL);
        for (const q of [-2.2, 2.2]) b.box(q, 0, 0, 0.6, 0.6, 2.8);
        for (const q of [-0.8, 0.8]) b.box(0, 2.4, q, 5.8, 0.12, 0.3);
      });
    }, -16);
    // Rohrbündel der Seezielraketen neben dem hinteren Schornstein
    b.whole(() => b.at({ x: -36, y: 11.7, z: 9.6, ry: -1.05 }, () => {
      b.paint(0x434b4e, STEEL).box(-0.9, 0, 0, 0.5, 1.0, 2.4);
      b.box(1.3, 0, 0, 0.5, 1.7, 2.4);
      b.at({ y: 1.5, rz: 0.3 }, () => {
        b.paint(0x6b756f, { rough: 0.5, wear: 0.7, rust: 0.12 });
        for (const [q, k] of [[0, -0.5], [0, 0.5], [0.95, -0.5], [0.95, 0.5]] as const) b.cyl([-2.2, q, k], [2.4, q, k], 0.42, 0.42, 16);
      });
    }), -36);
    tender(b, -3.6, 12.9, 9.8, 9.4);
    for (let i = 0; i < 4; i++) raft(b, -43 + i * 2.1, 11.7, 10.9, 0, 1.1);
    whip(b, -45, 15.4, 5.6, 8, -0.8, 0.6);
  });

  // Zwei hohe, runde Schornsteine mit schwarzen Kappen; der vordere steht dicht am Turm
  for (const [x, top] of [[1.6, 30.2], [-29.4, 29.2]] as const) {
    stack(b, { x, y0: 15.4, y1: top, l: 11.6, w: 7.6, lean: 0.7, color: 0x717a7c, cap: 0.15, n: 2.3 });
    b.both(() => {
      b.paint(PLATE, STEEL).soft(x - 0.4, 15.4, 3.9, 5.6, 2.4, 1.6, 0.25, 2);
      b.at({ x: x - 0.4, y: 15.7, z: 4.72 }, () => louvre(b, 0, 0, 0, 0, 4.2, 1.7));
      b.paint(PLATE, { ...trim, rust: 0.3 }).cyl([x - 3.6, 15.5, 3.3], [x - 4.1, top - 1, 3.1], 0.2, 0.2, 10);
    });
    b.addRoom([x - 4.6, 15.6, -2.6], [x + 4.6, top - 1, 2.6]);
  }
  // Startkästen quer zwischen den Schornsteinen
  b.whole(() => {
    for (const x of [-9.6, -14, -18.4, -22.4]) b.at({ x, y: 15.4, z: 0, ry: Math.PI / 2 }, () => {
      b.paint(0x5b645f, { rough: 0.5, wear: 0.8, panel: 0.5, rust: 0.12 }).soft(0, 0.5, 0, 8.4, 2.1, 3.1, 0.14, 2);
      b.paint(0x434b4e, STEEL);
      for (const q of [-3, 3]) b.box(q, 0, 0, 0.6, 0.6, 2.7);
      for (const q of [-0.8, 0.8]) b.box(0, 2.6, q, 7.8, 0.12, 0.3);
    });
  }, -16);
  b.addShade([-24, 15.4, -4], [-8, 17.8, 4]);
  // hinterer Dreibeinmast mit Kuppel
  tripod(b, -38.4, 15.4, 40.6, 3.6, 3.2, 0.5, 0x5d666a);
  b.whole(() => {
    b.paint(PLATE, trim).soft(-38.8, 33.2, 0, 4.4, 0.24, 4.8, 0.06, 1);
    rail(b, [[-36.8, 33.44, 2.3], [-40.8, 33.44, 2.3], [-40.8, 33.44, -2.3], [-36.8, 33.44, -2.3], [-36.8, 33.44, 2.3]], { h: 0.95, step: 1.6 });
    yard(b, -38.9, 37.6, 4.0, 0.1);
  }, -38.6);
  radome(b, -40, 33.4, 0, 1.3);

  const side = (z: number): Turret => twin(b, { x: 30, y: 11.65, z, ry: z > 0 ? -0.6 : 0.6 });
  for (const [x, z, a] of [[17, 9.5, 0.3], [-29, 9.6, -0.35]] as const) for (const d of [1, -1]) fixedGun(b, (into) => twin(into, { x, y: 11.7, z: z * d, ry: d * (a - Math.PI / 2) }));
  const fore = (z: number): Turret => pointGun({ x: 6, y: 13.6, z, s: 1.3, ry: z > 0 ? -0.4 : 0.4 }, 0x717a7c);
  const back = (z: number): Turret => pointGun({ x: -48, y: 11.65, z, s: 1.3, ry: z > 0 ? 0.5 - Math.PI : Math.PI - 0.5 }, 0x717a7c);
  const guns = [side(10), side(-10), fore(9.4), fore(-9.4), back(6.6), back(-6.6), ...big];

  // Vordeck und Achterdeck
  breakwater(b, 88, at(88) - 0.03, 6.2, 1.2, PLATE);
  winch(b, 101, at(101) - 0.03, 2.2, 1.8, 0.6, 0x5c6468);
  winch(b, 101, at(101) - 0.03, -2.2, 1.8, 0.6, 0x5c6468);
  anchors(b, hull, 108, 8.4, 1.7);
  b.both(() => {
    for (const x of [112, 96, 60, -58, -88, -112]) {
      const s = hull.station(x, 8);
      bollards(b, x, deck(s), Math.max(0.5, hull.half(s, deck(s)) - 1.0), 1.3);
    }
    for (const x of [90.6, 62, -78]) vent(b, x, at(x), 4.6, 0.34, 1.05, GREY);
    for (const z of [2.6, 6]) floodlight(b, -54.3, 11.7, z, -Math.PI / 2, 0.8);
  });
  hullRail(b, hull, 0.02, 0.29, { in: 0.2, step: 3.4 });
  hullRail(b, hull, 0.3, 0.92, { in: 0.2, step: 3.6 });
  portholes(b, hull, 5.6, range(-104, -20, 26), 0.22, 0.4);
  portholes(b, hull, 6.4, range(56, 100, 16), 0.22, 0.4);
  staff(b, 129, deck(0.988) - 0.05, 3.6);
  staff(b, -130, deck(0.005), 4);
  hull.boxes(b, [0, 0.66, 1]);
  const spin = new Builder(5);
  sail(spin, 8.2, 3.6);
  return {
    build: b, hull, guns, floor: 2.8, skin: GREY, shade: 1.9,
    look: { bottom: 0x5a231b, bootTop: 1.1, frame: 1.6, tear: 2.4, pad: [-104, 7.7, 0.24, 1] },
    lamps: [
      { x: 15, y: 56.6, z: 0, color: WHITE, size: 3.0 }, { x: -38.9, y: 40.8, z: 0, color: WHITE, size: 2.4 },
      { x: 26.6, y: 21.4, z: 10, color: GREEN, size: 1.9 }, { x: 26.6, y: 21.4, z: -10, color: RED, size: 1.9 },
      ...[2.6, 6, -2.6, -6].map((z) => ({ x: -54.6, y: 12, z, color: WARM, size: 2.0 })),
      { x: 128.8, y: deck(0.988) + 3.6, z: 0, color: WHITE, size: 1.4 }, { x: -130.2, y: deck(0.005) + 4, z: 0, color: WHITE, size: 1.4 }
    ],
    spin: { build: spin, x: 13.6, y: 44.6, z: 0, speed: 0.8 }
  };
}
