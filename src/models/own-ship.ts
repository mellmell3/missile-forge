/**
 * Das eigene Schiff: Lenkwaffen-Zerstörer nach Art der 60er-Jahre, das Startgerät steht auf dem Achterdeck.
 * Weltursprung = Startgerät auf Meereshöhe. Das Schiff liegt auf seinem Kurs, nur über den Bug wird nie geschossen:
 * So steht der Aufbau nie in der Schusslinie. Erfundener Entwurf ohne Kennungen.
 */
import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight, SphereGeometry, SpotLight, Vector3 } from 'three';
import { RAMP } from '../core/flight.ts';
import type { Refits } from '../core/refit.ts';
import { Builder, mix, smooth, type P2, type Paint, type V3 } from './ship-build.ts';
import { Hull, taper, tuck } from './ship-hull.ts';
import {
  anchors, bollards, breakwater, door, floodlight, gun, house, hullRail, lattice, louvre, onSide, pointGun, portholes, radarBar, raft, rail, ring, staff, stairs, STEEL,
  stepWall, tender, vent, whip, winch, yard, type HouseSpec
} from './ship-kit.ts';
import { createLamps, createShipMaterials, type Lamp } from './ship-material.ts';
import { GREEN, RED, WARM, WHITE } from './ship-types.ts';

export interface OwnShip {
  group: Group;
  /** So viel tiefer als auf dem Zerstörer liegt das Startgerät */
  sink?: number;
  /** Startgerät in diese Richtung schwenken; side = Winkel vom Bug zum Ziel, Steuerbord positiv. Ohne Angabe liegt es querab */
  aim(yaw: number, side?: number): void;
  /** Warnlicht am Startgerät: dreht sich, bis die Rakete weg ist */
  warn(on: boolean): void;
  /** Feuerschein beim Zünden */
  ignite(): void;
  /** Standort der Kamera beim Start; t = 0…1 bis zum Zünden */
  lookout(aspect: number, t: number, out: Vector3): void;
  update(time: number, dt: number): void;
  dispose(): void;
}

const LENGTH = 118;
/** Achterdeck über dem Wasser; das Heck der längsten Rakete kommt bis 4.4 m herunter */
const DECK = 3.7;
export const RIG_DECK = DECK;
/** Ort des Startgeräts im Schiffsraum */
const AFT = -42;
/** Winkel zwischen Bug und Ziel: etwas vorlicher als querab */
export const BEAM = 1.45;

const GREY = 0x6f7a80;
const TRIM = { rough: 0.55, wear: 0.7, rust: 0.14 } as const;
const range = (from: number, to: number, count: number): number[] => Array.from({ length: count }, (_, i) => mix(from, to, i / Math.max(1, count - 1)));

/** Schüssel mit Vorder- und Rückseite, offen nach +Y */
function bowl(b: Builder, r: number, deep: number): void {
  const rows = (turn: 1 | -1, lift: number): V3[][] => range(0, 1, 9).map((t) => range(0, Math.PI * 2, 33).map((a): V3 => [Math.cos(a) * r * t, deep * t * t + lift, turn * Math.sin(a) * r * t]));
  b.surface(rows(-1, -0.05), { closed: true });
  b.surface(rows(1, 0), { closed: true });
}

/** Feuerleitradar: Der Turm steht fest, die Schüssel auf ihrer Gabel dreht sich zum Ziel */
function director(b: Builder, x: number, y: number, tall: number): Turning {
  b.whole(() => {
    b.paint(0x737e84, { ...TRIM, panel: 0.4 }).cyl([x, y, 0], [x, y + tall, 0], 1.25, 1.02, 22);
    b.paint(0x4c5559, STEEL).cyl([x, y + tall, 0], [x, y + tall + 0.22, 0], 1.3, 1.3, 26);
    b.addShade([x - 1.1, y, -1.1], [x + 1.1, y + tall, 1.1]);
  });
  const head = new Builder(37);
  dish(head);
  return { build: head, x, y: y + tall + 0.2 };
}
function dish(b: Builder): void {
  b.whole(() => {
    b.at({}, () => {
      b.paint(0x6a757b, { ...TRIM, panel: 0.3 });
      b.both(() => b.soft(-0.25, 0, 0.98, 0.95, 1.95, 0.26, 0.09, 2));
      b.soft(-0.6, 0.1, 0, 1.1, 0.9, 1.7, 0.12, 2);
      b.paint(0x3b4347, STEEL).cyl([0, 1.55, -1.2], [0, 1.55, 1.2], 0.17, 0.17, 14);
      b.at({ y: 1.55, rz: -1.42 }, () => {
        b.paint(0x5c676c, { ...TRIM }).cyl([0, -0.95, 0], [0, 0.1, 0], 0.62, 0.78, 20);
        b.at({ y: 0.05 }, () => {
          b.paint(0xa3aaab, { rough: 0.5, wear: 0.5, kind: 2 });
          bowl(b, 1.5, 0.5);
          b.paint(0x4c5559, STEEL).tube(range(0, Math.PI * 2, 33).map((a): V3 => [Math.cos(a) * 1.5, 0.48, Math.sin(a) * 1.5]), 0.045, 6, { closed: true });
          b.fine(() => { for (const a of [0.8, 2.9, 5]) b.cyl([Math.cos(a) * 1.2, 0.33, Math.sin(a) * 1.2], [0, 1.3, 0], 0.03, 0.03, 5); });
          b.paint(0x2f3639, STEEL).cyl([0, 1.12, 0], [0, 1.42, 0], 0.11, 0.17, 12);
        });
      });
    });
  });
}

/** Suchradar aus Rahmen und Stäben, um den Ursprung drehbar */
function mattress(b: Builder, w: number, h: number): void {
  b.whole(() => {
    b.paint(0x444d51, STEEL).cyl([0, -0.5, 0], [0, 0.1, 0], 0.3, 0.24, 14);
    b.paint(0x9ba3a5, { rough: 0.5, metal: 0.3, wear: 0.4, kind: 2 });
    for (const y of range(0.15, h, 5)) b.cyl([0, y, -w / 2], [0, y, w / 2], 0.05, 0.05, 6);
    for (const z of range(-w / 2, w / 2, 13)) b.cyl([0, 0.15, z], [0, h, z], 0.032, 0.032, 5);
    b.fine(() => {
      for (const y of range(0.4, h - 0.25, 4)) for (const z of range(-w / 2 + 0.2, w / 2 - 0.2, 12)) b.cyl([0, y, z], [0.34, y, z], 0.016, 0.016, 4);
    });
    for (const z of [-1.2, 1.2]) b.cyl([-0.75, 0, 0], [0, h * 0.8, z], 0.05, 0.05, 6);
    b.cyl([-0.75, 0, 0], [0, 0.15, 0], 0.08, 0.08, 8);
  });
}

interface Turning { build: Builder; x: number; y: number }
interface Plan { build: Builder; hull: Hull; lamps: Lamp[]; /** Geschütz vorn, bleibt in Ruhelage */ still: Builder[]; spins: (Turning & { speed: number })[]; /** schauen zum Ziel */ trackers: Turning[] }

/** Umbauten aus der Werft, jede Stufe ist am Schiff zu sehen */
function alter(b: Builder, hull: Hull, fit: Refits): Builder[] {
  const still: Builder[] = [];
  const { guns = 0, magazine = 0, rail: rails = 0, tubes = 0, armor = 0, rudder = 0 } = fit;
  const mountGun = (x: number, y: number, z: number, ry: number): void => {
    b.paint(0x5d676c, TRIM).cyl([x, y - 0.05, z], [x, y + 0.35, z], 1.25, 1.2, 24);
    const g = pointGun({ x, y: y + 0.3, z, ry, s: 1.15 }, 0x7f8a90);
    still.push(g.mount, g.tube);
  };
  if (guns) mountGun(32.3, 9.8, 0, 0);
  if (guns > 1) for (const side of [-1, 1]) mountGun(-7.1, 9.8, side * 2.7, -side * 1.3);
  // Munitionskästen neben dem Magazin
  b.both(() => {
    for (const x of magazine > 1 ? [-28, -23.6] : magazine ? [-28] : []) {
      b.paint(0x737e84, { ...TRIM, panel: 0.4 }).soft(x, 6.42, 5.0, 3.6, 2.5, 1.35, 0.1, 2);
      b.paint(0x4a5458, TRIM);
      for (const k of [-1.15, 0, 1.15]) b.soft(x + k, 6.8, 5.7, 0.95, 1.7, 0.08, 0.03, 1);
    }
  });
  // Ladeschienen vom Magazintor zum Startgerät, die nächste Rakete hängt bereit
  for (const z of rails > 1 ? [-1.55, 1.55] : rails ? [1.55] : []) {
    b.paint(0x7f8a90, { ...TRIM }).box(-35.1, DECK + 3.36, z, 3.5, 0.3, 0.32, { bottom: true });
    b.cyl([-36.5, DECK, z], [-36.5, DECK + 3.4, z], 0.13, 0.13, 10);
    b.whole(() => {
      b.paint(0xa9aeac, { rough: 0.45, wear: 0.5 }).cyl([-33.6, DECK + 2.9, z], [-36.0, DECK + 2.9, z], 0.24, 0.24, 18);
      b.paint(0x353d40, STEEL).cyl([-36.0, DECK + 2.9, z], [-36.7, DECK + 2.9, z], 0.24, 0.03, 18);
      for (const a of [0.8, 2.36, 3.93, 5.5]) b.cyl([-34.0, DECK + 2.9, z], [-34.0, DECK + 2.9 + Math.cos(a) * 0.55, z + Math.sin(a) * 0.55], 0.05, 0.03, 6);
    });
  }
  // Düppelwerfer: Fächer kurzer Rohre zwischen Mast und Schornstein
  b.both(() => {
    for (const x of tubes > 1 ? [3.6, 0.6] : tubes ? [3.6] : []) b.whole(() => {
      b.paint(0x5d676c, TRIM).soft(x, 9.75, 2.9, 1.9, 0.5, 1.1, 0.06, 1);
      b.paint(0x3f474b, STEEL);
      for (const k of [-0.6, -0.2, 0.2, 0.6]) b.cyl([x + k, 10.1, 2.8], [x + k * 1.9, 11.5, 3.6], 0.15, 0.15, 12, 0);
    });
  });
  // Panzergürtel über der Wasserlinie, die Enden schräg
  if (armor) {
    const [from, to] = armor > 1 ? [-34, 33] : [-18, 19];
    b.both(() => {
      b.paint(0x5b666c, { rough: 0.5, wear: 0.9, panel: 0.9, rust: 0.3, kind: 1 });
      const line = (y: number, out: number): V3[] => range(from, to, 30).map((x): V3 => { const at = x + (x < 0 ? 1 : -1) * Math.abs(y - 1.6) * 0.5; return [at, y, hull.half(hull.station(at, y), y) + out]; });
      b.surface([line(0.1, 0), line(0.22, 0.16), line(1.5, 0.16), line(2.9, 0.16), line(3.02, 0)]);
    });
  }
  // Ruder: eines in der Mitte, umgebaut zwei grosse
  const blade = rudder > 1 ? 1.45 : rudder ? 1.2 : 0.85;
  for (const z of rudder ? [-2, 2] : [0]) b.paint(0x4a211b, { rough: 0.8 }).soft(-55.6, -1.3 - 2.3 * blade, z, 2.3 * blade, 2.3 * blade, 0.3, 0.08, 1);
  return still;
}

function plan(fit: Refits): Plan {
  const b = new Builder(31);
  // niedriges Achterdeck, ab der Stufe durchgehendes Hauptdeck
  const main = (s: number): number => 6.4 + 3.1 * Math.max(0, (s - 0.5) / 0.5) ** 2;
  const sheer = (s: number): number => mix(DECK + 0.07, main(s) + 0.05, smooth(0.226, 0.252, s));
  const hull = new Hull({
    length: LENGTH, stations: 84,
    nodes: [
      { y: (s) => -4.3 + 2.3 * smooth(0.3, 0, s) + 1.7 * smooth(0.86, 1, s) ** 1.5, w: () => 0.12 },
      { y: () => 0, w: (s) => 5.7 * taper(0.36, 1.65)(s) * tuck(0.84, 0.25)(s), rows: 8, curve: (t, s) => (1 - (1 - t) ** (1.3 + 2 * smooth(0, 0.28, s) * smooth(1, 0.5, s))) ** (1 / (1.3 + 2 * smooth(0, 0.28, s) * smooth(1, 0.5, s))) },
      { y: sheer, w: (s) => 6.4 * taper(0.42, 2)(s) * tuck(0.9, 0.24)(s), rows: 11, curve: (t, s) => t ** (0.9 + 0.75 * smooth(0.5, 1, s)) }
    ],
    stem: (y) => (y > 0 ? -9.2 * Math.max(0, 1 - y / 9.6) ** 1.1 : -9.2 + y * 0.5),
    stern: (y) => -0.22 * y,
    decks: [
      { s0: 0, s1: 0.25, y: () => DECK, cells: 16, edge: 0.05 },
      { s0: 0.25, s1: 1, y: main, cells: 12, edge: 0.05 }
    ]
  });
  const deckPaint = (): unknown => b.paint(0x3a4245, { rough: 0.88, wear: 1, rust: 0.1 });
  const wall = (): void => { b.paint(0x78838a, { rough: 0.5, wear: 0.75, panel: 0.75, rust: 0.16 }); };
  hull.build(b, {
    side: () => b.paint(GREY, { rough: 0.46, wear: 0.8, panel: 1, rust: 0.24, kind: 1 }),
    inner: () => b.paint(GREY, { rough: 0.6, wear: 0.8, panel: 0.4, rust: 0.15 }), deck: deckPaint
  });
  wall();
  stepWall(b, hull, 0.25, DECK, main(0.25), -1, 0.06);

  // Magazin: zwei Panzertore zum Startgerät hin
  const store: HouseSpec = { x0: -33.4, x1: -20, y0: DECK, y1: 8.5, w: 3.9, side: 0.12, back: 0.35, cutBack: [0.7, 0.6], hit: true, rows: 4, cols: 3 };
  house(b, { ...store, roof: deckPaint }, wall);
  for (const z of [-1.55, 1.55]) {
    b.at({ x: -33.36, y: DECK + 0.35, z, ry: -Math.PI / 2, rx: -0.073 }, () => {
      b.paint(0x4a5458, { ...TRIM }).soft(0, 0, 0.02, 2.5, 2.75, 0.16, 0.05, 1);
      b.paint(0x7f8a90, { rough: 0.5, wear: 0.9, rust: 0.3 });
      b.soft(-0.57, 0.12, 0.09, 1.1, 2.5, 0.14, 0.05, 1);
      b.soft(0.57, 0.12, 0.09, 1.1, 2.5, 0.14, 0.05, 1);
      b.paint(0x353d40, STEEL);
      for (const y of [0.45, 1.3, 2.15]) for (const x of [-1.05, 1.05]) b.soft(x, y, 0.16, 0.3, 0.2, 0.14, 0.03, 1);
      for (const x of [-0.12, 0.12]) b.cyl([x, 0.95, 0.24], [x, 1.7, 0.24], 0.03, 0.03, 6);
      // Laufschiene für die Raketen
      b.paint(0x9aa2a4, { rough: 0.4, metal: 0.5, wear: 0.6 }).box(0, 2.92, 0.5, 0.16, 0.14, 1.3, { bottom: true });
    });
  }
  for (const z of [-3.1, 0, 3.1]) floodlight(b, -33.35, 7.75, z, -Math.PI / 2, 0.95);
  for (const z of [-4.6, 4.6]) door(b, -29.52, DECK, z, -Math.PI / 2, 0x67737a);
  b.both(() => {
    rail(b, [[-32.6, 8.6, 3.55], [-20.4, 8.6, 3.55]], { step: 1.6 });
    raft(b, -23, 8.6, 2.9, 0, 0.95);
    ring(b, [-31.6, 5.4, 3.93], 0.33, 0.07, 0x9c4a26);
  });
  rail(b, [[-32.6, 8.6, 3.55], [-32.9, 8.6, 0], [-32.6, 8.6, -3.55]], { step: 1.5 });
  const trackers = [director(b, -29, 8.6, 1.5)];
  const step: HouseSpec = { x0: -25, x1: -17, y0: 8.5, y1: 11.6, w: 2.7, side: 0.12, back: 0.2, cutBack: [0.5, 0.5], hit: true, rows: 2, cols: 2 };
  house(b, { ...step, roof: deckPaint }, wall);
  trackers.push(director(b, -22, 11.7, 1.5));

  // Achterer Aufbau mit Schornstein, Gittermast mit Suchradar
  const back: HouseSpec = { x0: -20, x1: 6, y0: 6.4, y1: 9.7, w: 4.7, side: 0.15, hit: true, rows: 3, cols: 6 };
  house(b, { ...back, roof: deckPaint, win: { side: { y0: 1.5, y1: 1.95, w: 0.45, gap: 2.0, margin: 1.2, lit: 0.45 } } }, wall);
  const chimney = (x0: number, x1: number, y0: number, y1: number): void => {
    const h: HouseSpec = { x0, x1, y0, y1, w: 1.85, side: 0.3, front: 0.7, back: -0.35, cutFront: [1.1, 0.9], cutBack: [1.1, 0.9], hit: true, rows: 3, cols: 2, lip: 0.14 };
    house(b, { ...h, roof: () => b.paint(0x141618, { rough: 0.95, wear: 1 }) }, wall);
    b.paint(0x1d2224, { rough: 0.9, wear: 1 }).soft((x0 + x1) / 2 - 0.4, y1 - 0.9, 0, x1 - x0 - 0.35, 1.0, 3.22, 0.5, 3);
    for (const x of range(x0 + 1.4, x1 - 1.6, 3)) b.paint(0x0c0e0f, { rough: 0.95 }).cyl([x, y1, 0], [x - 0.35, y1 + 0.75, 0], 0.55, 0.55, 18);
    b.both(() => b.at(onSide(h, (x0 + x1) / 2, y0 + 1.1), () => louvre(b, 0, 0, 0, 0, 2.2, 1.6)));
  };
  chimney(-15.5, -9.5, 9.7, 16.2);
  chimney(7, 13.5, 9.7, 16.8);
  const mast = (x: number, y0: number, y1: number): void => {
    lattice(b, x, y0, y1, 1.75, 0.6, 0x737e84, 6);
    b.whole(() => {
      b.paint(0x5d676c, TRIM).soft(x, y1 - 0.05, 0, 2.6, 0.18, 2.6, 0.06, 1);
      rail(b, [[x + 1.2, y1 + 0.13, 1.2], [x - 1.2, y1 + 0.13, 1.2], [x - 1.2, y1 + 0.13, -1.2], [x + 1.2, y1 + 0.13, -1.2], [x + 1.2, y1 + 0.13, 1.2]], { h: 0.95, step: 1.2 });
      yard(b, x, mix(y0, y1, 0.72), 3.4, 0.08);
      b.paint(0x5f676a, STEEL).box(x - 1.3, mix(y0, y1, 0.5), 0, 1.6, 0.1, 1.3, { bottom: true });
    });
  };
  mast(-4, 9.7, 23.5);
  // Spitze des vorderen Masts; die Werft macht ihn höher
  const top = 28 + [0, 3, 5.5][fit.mast ?? 0]!;
  mast(17.5, 13.2, top);
  b.whole(() => b.paint(0x5f676a, STEEL).cyl([17.0, top, 0], [16.8, top + 6, 0], 0.12, 0.05, 8));
  yard(b, 16.9, top + 3, 1.9, 0.06);
  if (fit.mast) yard(b, 17.5, 26.5, 3.4, 0.08);

  // Brücke in Stufen
  const h1: HouseSpec = { x0: 6, x1: 34, y0: 6.4, y1: 9.7, w: 5.5, side: 0.2, front: 0.7, cutFront: [3.4, 2.4], hit: true, rows: 3, cols: 6 };
  house(b, { ...h1, roof: deckPaint, win: { side: { y0: 1.5, y1: 1.95, w: 0.45, gap: 2.0, margin: 1.4, lit: 0.45 } } }, wall);
  const h2: HouseSpec = { x0: 14, x1: 31, y0: 9.8, y1: 13.1, w: 4.6, side: 0.2, front: 0.5, cutFront: [2.6, 2], cutBack: [0.6, 0.6], hit: true, rows: 3, cols: 4 };
  house(b, { ...h2, roof: deckPaint, win: { side: { y0: 1.5, y1: 2.0, w: 0.5, gap: 1.7, margin: 1.4, lit: 0.4 } } }, wall);
  const h3: HouseSpec = { x0: 20, x1: 29.4, y0: 13.2, y1: 16.2, w: 4.0, side: 0.05, front: -0.15, back: 0.1, cutFront: [2, 1.8], cutBack: [0.6, 0.6], hit: true, lip: 0.2 };
  house(b, {
    ...h3, roof: deckPaint,
    win: { front: { y0: 1.2, y1: 2.1, w: 0.8, gap: 0.16, margin: 0.06 }, corner: { y0: 1.2, y1: 2.1, w: 0.8, gap: 0.16, margin: 0.06 }, side: { y0: 1.2, y1: 2.05, w: 0.85, gap: 0.2, margin: 0.8, lit: 0.1 } }
  }, wall);
  trackers.push(director(b, 25.5, 16.3, 0.9));

  b.both(() => {
    // Seitendeck mit Booten, Inseln und Türen
    tender(b, 0.5, 8.3, 5.55, 7);
    b.paint(0x5d676c, { ...TRIM, rust: 0.3 });
    for (const x of [-2, 3]) b.tube([[x, 6.4, 5.0], [x, 9.6, 5.05], [x, 10.4, 5.5], [x, 10.45, 6.2]], 0.13, 8, { caps: true });
    for (const x of [-17.5, -7.4, 9.5, 24]) b.at({ x, y: 6.42, z: x > 6 ? 5.48 : 4.7 }, () => door(b, 0, 0, 0, 0, 0x67737a));
    rail(b, [[-19.6, 9.8, 4.4], [5.6, 9.8, 4.4]], { step: 1.8 });
    rail(b, [[14.4, 13.2, 4.2], [19.6, 13.2, 4.2]], { step: 1.7 });
    for (const x of [-18.4, -7.6, 2.4]) raft(b, x, 9.8, 3.75, 0, 0.95);
    whip(b, -19.4, 9.8, 4.2, 8.5, -0.9, 0.5);
    whip(b, 14.6, 13.2, 3.9, 7, -0.6, 0.4);
    stairs(b, -31.3, DECK, 5.6, 6.4, 1.75, 0.6);

    // Achterdeck: Poller, Lüfter, Luken, Schlauchkasten
    for (const x of [-55.5, -49.5, -34.8]) bollards(b, x, DECK, hull.half(hull.station(x, DECK), DECK) - 0.7, 0.9);
    for (const x of [44, 30, -24]) bollards(b, x, main(hull.station(x, 6)), hull.half(hull.station(x, 6.5), 6.5) - 0.7, 0.9);
    b.paint(0x8a2f22, { rough: 0.6, wear: 0.8 }).soft(-35.4, DECK, 3.6, 0.5, 1.0, 0.9, 0.05, 1);
  });
  // Luken, Kiste und Spill; Backbord achtern bleibt frei, dort steht beim Start die Kamera
  b.paint(0x67737a, { ...TRIM, rust: 0.3 }).soft(-51.6, DECK, 4.4, 1.5, 0.7, 0.7, 0.06, 1);
  vent(b, -53, DECK, 2.9, 0.26, 0.85, 0x707b81);
  for (const [x, z] of [[-52.4, 1.6], [-36.6, -2.6]] as const) {
    b.paint(0x5a666c, { ...TRIM, rust: 0.3 }).soft(x, DECK - 0.02, z, 1.25, 0.3, 1.25, 0.06, 1);
    b.paint(0x2f3639, STEEL).cyl([x, DECK + 0.28, z], [x, DECK + 0.34, z], 0.22, 0.22, 14);
  }
  b.paint(0x353d40, { ...STEEL, rust: 0.4 }).cyl([-57, DECK, 0], [-57, DECK + 0.5, 0], 0.3, 0.24, 16);
  b.cyl([-57, DECK + 0.5, 0], [-57, DECK + 0.72, 0], 0.42, 0.42, 18);

  // Startgerät: fester Sockel, roter Gefahrenkreis, Platten gegen den Feuerstrahl (er geht nach Backbord über Bord)
  b.paint(0x6c777d, { rough: 0.6, wear: 0.8, rust: 0.25 }).cyl([AFT, DECK, 0], [AFT, DECK + 0.62, 0], 2.05, 2.0, 40);
  for (const a of range(0, Math.PI * 2, 25).slice(1)) b.cyl([AFT + Math.cos(a) * 2.02, DECK, Math.sin(a) * 2.02], [AFT + Math.cos(a) * 2.02, DECK + 0.14, Math.sin(a) * 2.02], 0.07, 0.07, 6);
  b.addShade([AFT - 1.7, DECK, -1.7], [AFT + 1.7, DECK + 1.6, 1.7]);
  b.paint(0x8d2b1f, { rough: 0.8, wear: 1, rust: 0.1 });
  const circle = (r: number): V3[] => range(0, Math.PI * 2, 73).map((a): V3 => [AFT + Math.cos(a) * r, DECK + 0.02, -Math.sin(a) * r]);
  b.surface([circle(5.15), circle(4.95)], { closed: true });
  // Hitzebleche auf beiden Seiten: geschossen wird nach Backbord und Steuerbord
  for (const side of [-1, 1]) b.at({ x: AFT, y: DECK, z: 0, ry: side * BEAM }, () => {
    for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) {
      b.paint(i ? 0x202324 : 0x17191a, { rough: 0.95, wear: 1, rust: 0.45 }).soft(-3.05 - i * 1.32, -0.01, (k - 1) * 1.32, 1.26, 0.06, 1.26, 0.02, 1);
    }
  });

  // Vordeck
  const front = main(hull.station(44, 7));
  const cannon = gun(b, { x: 41, y: front - 0.1, z: 0, s: 1.1 }, 0x747f85, 6, 0.06);
  breakwater(b, 47, main(0.9) - 0.05, 2.0, 0.7, 0x67737a);
  winch(b, 50, main(0.925) - 0.03, 0, 1.4, 0.32, 0x5f686c);
  anchors(b, hull, 48, 5.6, 0.85);
  hullRail(b, hull, 0.004, 0.222, { in: 0.1, step: 1.7 });
  hullRail(b, hull, 0.256, 0.9, { in: 0.1, step: 1.9 });
  portholes(b, hull, 4.6, range(-26, 30, 20), 0.19, 0.45);
  staff(b, 56.5, main(0.98) - 0.05, 2.6);
  staff(b, -58.6, DECK, 3.2);

  const extra = alter(b, hull, fit);

  const [search, surface] = [new Builder(5), new Builder(6)];
  mattress(search, 5.6, 2.3);
  radarBar(surface, 3.2);
  return {
    build: b, hull, still: [cannon.mount, cannon.tube, ...extra], trackers,
    lamps: [
      { x: 16.8, y: top + 6.1, z: 0, color: WHITE, size: 2.4 }, { x: -58.8, y: DECK + 3.3, z: 0, color: WHITE, size: 1.0 },
      { x: 23, y: 14.4, z: 4.4, color: GREEN, size: 1.4 }, { x: 23, y: 14.4, z: -4.4, color: RED, size: 1.4 }, { x: -4, y: 24.8, z: 1.3, color: RED, size: 1.1 },
      ...[-3.1, 0, 3.1].map((z) => ({ x: -33.6, y: 7.88, z, color: WARM, size: 1.5 }))
    ],
    spins: [{ build: search, x: -4, y: 24.2, speed: 1.35 }, { build: surface, x: 18.6, y: top + 0.6, speed: 2.3 }]
  };
}

/** Das Startgerät, geschwenkt um die Hochachse: vorn = -Z, Höhe über dem Wasser; Anstrich auf See grau, an Land oliv */
function launcher(grey = 0x7f8a90): Builder {
  const b = new Builder(41);
  const skin: Partial<Omit<Paint, 'color'>> = { rough: 0.5, wear: 0.7, panel: 0.25, rust: 0.16 };
  const c = Math.cos(RAMP.pitch);
  const s = Math.sin(RAMP.pitch);
  /** Punkt auf der Schiene: along nach vorn, off über der Raketenachse */
  const at = (x: number, along: number, off: number): V3 => [x, RAMP.height + along * s + off * c, -along * c + off * s];
  const foot = DECK + 0.58;
  // Drehkranz und Sockel
  b.paint(0x5a656a, STEEL).cyl([0, foot, 0], [0, foot + 0.2, 0], 1.84, 1.8, 40);
  b.paint(grey, skin);
  const low: P2[] = [[-0.95, 1.35], [0.95, 1.35], [1.3, 1.0], [1.3, -1.0], [0.95, -1.35], [-0.95, -1.35], [-1.3, -1.0], [-1.3, 1.0]];
  b.prism(low, foot + 0.2, foot + 1.0, { top: low.map((p): P2 => [p[0] * 0.82, p[1] * 0.78]), rows: 2 });
  // Gabel: zwei Wangen bis zur Kippachse, tief genug für die unteren Flügel der grössten Rakete
  const hinge = at(0, -0.55, -1.32);
  const ear = hinge[1] + 0.32 - foot - 0.8;
  for (const x of [-0.72, 0.72]) {
    b.paint(grey, skin).soft(x, foot + 0.8, hinge[2], 0.3, ear, 1.7, 0.09, 2, (p) => {
      const t = Math.max(0, (p[1] - foot - 0.8) / ear);
      return [p[0], p[1], hinge[2] + (p[2] - hinge[2]) * (1 - 0.5 * t * t)];
    });
    const out = Math.sign(x);
    b.paint(0x4c5559, STEEL).cyl([x, hinge[1], hinge[2]], [x + out * 0.34, hinge[1], hinge[2]], 0.29, 0.27, 24);
    b.paint(0x353d40, STEEL).cyl([x + out * 0.34, hinge[1], hinge[2]], [x + out * 0.4, hinge[1], hinge[2]], 0.16, 0.16, 16);
    for (const a of range(0, Math.PI * 2, 9).slice(1)) b.cyl([x + out * 0.33, hinge[1] + Math.cos(a) * 0.22, hinge[2] + Math.sin(a) * 0.22], [x + out * 0.37, hinge[1] + Math.cos(a) * 0.22, hinge[2] + Math.sin(a) * 0.22], 0.03, 0.03, 6);
    // Hubzylinder
    const [from, to] = [[x * 0.62, foot + 0.95, -1.0] as V3, at(x * 0.42, 1.95, -1.0)];
    b.paint(0x5a656a, skin).cyl(from, [mix(from[0], to[0], 0.55), mix(from[1], to[1], 0.55), mix(from[2], to[2], 0.55)], 0.12, 0.12, 14);
    b.paint(0xc3c8c8, { rough: 0.22, metal: 0.85, wear: 0.2 }).cyl(from, to, 0.065, 0.065, 12);
    b.paint(0x353d40, STEEL).cyl([to[0] - 0.08, to[1], to[2]], [to[0] + 0.08, to[1], to[2]], 0.12, 0.12, 12);
  }
  // Schienenträger: Kastenprofil, an beiden Enden schlanker
  b.at({ y: RAMP.height, rx: RAMP.pitch }, () => {
    b.paint(grey, skin).soft(0, -1.02, 0, 0.44, 0.58, 8.3, 0.05, 1, (p) => {
      const t = Math.max(0, Math.abs(p[2]) - 1.4) / 2.75;
      return [p[0] * (1 - 0.35 * t), p[1] < -0.7 ? p[1] + 0.36 * t : p[1], p[2]];
    });
    b.paint(0x3c4448, { rough: 0.7, wear: 0.8 });
    // Aussparungen im Träger
    for (const x of [-0.222, 0.222]) for (const z of [-1.05, -0.35, 0.35, 1.05]) b.cyl([x * 0.96, -0.69, z], [x * 1.03, -0.69, z], 0.2, 0.2, 18);
    b.paint(0xa9b0b1, { rough: 0.32, metal: 0.7, wear: 0.5 });
    // zwei Schienen: dazwischen ist Platz für Ösen und Lufteinlass, aussen für die unteren Flügel
    for (const x of [-0.163, 0.163]) b.box(x, -0.44, 0, 0.044, 0.15, 8.4, { bottom: true });
    // Halterungen, Stecker und Kabel
    b.paint(0x5a656a, skin);
    for (const z of [-1.7, 1.35]) for (const x of [-1, 1]) {
      b.soft(x * 0.24, -0.74, z, 0.1, 0.28, 0.34, 0.03, 1);
    }
    b.paint(0x1c2022, { rough: 0.7 });
    for (const x of [-0.25, 0.25]) b.tube([[x, -0.56, 1.1], [x, -0.6, 0.9], [x, -0.54, 0], [x, -0.6, -1.2], [x, -0.56, -1.45]], 0.022, 6);
    // Gegengewicht unten hinten
    b.paint(0x5a656a, skin).soft(0, -1.24, 1.2, 0.7, 0.42, 0.9, 0.08, 2);
    // Bock der Kippachse
    b.soft(0, -1.5, 0.55, 0.5, 0.62, 0.8, 0.08, 2);
    b.paint(0xa37a1e, { rough: 0.6, wear: 0.9, rust: 0.2 });
    for (const z of [-4.0, 4.0]) b.box(0, -0.72, z, 0.32, 0.27, 0.14, { bottom: true });
  });
  b.paint(0x353d40, STEEL).cyl([-0.6, hinge[1], hinge[2]], [0.6, hinge[1], hinge[2]], 0.2, 0.2, 16);
  return b;
}

/** Drehbares Startgerät mit Rundumleuchte, Feuerschein und dem Platz der Kamera; auf dem Achterdeck wie auf dem Lastwagen */
export interface Rig {
  mount: Group;
  /** hand = Seite der Kamera */
  aim(yaw: number, hand: 1 | -1): void;
  warn(on: boolean): void;
  ignite(): void;
  lookout(aspect: number, t: number, out: Vector3): void;
  update(time: number, dt: number): void;
  dispose(): void;
}
export function createRig(solid: (b: Builder) => Mesh, under?: (b: Builder) => void, paint?: number, light: readonly [number, number] = [2.5, 2.1]): Rig {
  const mount = new Group();
  const machine = launcher(paint);
  under?.(machine);
  machine.bakeShade((_x, y) => y - DECK, 0.8);
  mount.add(solid(machine));
  const fire = new PointLight(0xffa050, 0, 60, 1.6);
  fire.position.set(0, DECK + 1.9, 4.6);
  mount.add(fire);

  // Rundumleuchte auf einem Rohr neben dem Startgerät
  const beacon = new Group();
  beacon.position.set(light[0], DECK, light[1]);
  const post = new Mesh(new CylinderGeometry(0.05, 0.07, 1.5, 10), new MeshStandardMaterial({ color: 0x5a656a, roughness: 0.6, metalness: 0.3 }));
  post.position.y = 0.75;
  const glass = new Mesh(new SphereGeometry(0.15, 18, 12), new MeshBasicMaterial({ color: 0x3a1c06 }));
  glass.position.y = 1.62;
  glass.scale.y = 1.25;
  const sweep = new SpotLight(0xffa030, 0, 26, 0.62, 0.7, 1.3);
  sweep.position.y = 1.62;
  beacon.add(post, glass, sweep, sweep.target);
  mount.add(beacon);
  let warning = false;
  let facing = 0;
  let side = 1;
  let heat = 0;
  return {
    mount,
    aim(yaw, hand) {
      mount.rotation.y = facing = yaw;
      side = hand;
    },
    warn(on) { warning = on; },
    ignite() { heat = 1; },
    lookout(aspect, t, out) {
      // hochkant weiter weg und mehr von der Seite, damit der Aufbau hinter der Rakete steht
      const [far, aside, turned] = aspect < 1 ? [14.5, 1.26, 0.11] : [10.8, 1.02, 0.26];
      const a = facing + side * (aside - turned * t);
      out.set(Math.sin(a) * far, RAMP.height - 1.1 + 0.5 * t, Math.cos(a) * far);
    },
    update(time, dt) {
      const spin = time * 7.5;
      sweep.intensity = warning ? 160 : 0;
      sweep.target.position.set(Math.sin(spin) * 5, 0.9, Math.cos(spin) * 5);
      glass.material.color.setHex(warning ? 0xffa844 : 0x3a1c06).multiplyScalar(warning ? 1.6 + 1.6 * Math.sin(spin) : 1);
      heat = Math.max(0, heat - dt / 1.1);
      fire.intensity = heat ? 900 * heat * heat * (0.8 + 0.2 * Math.sin(time * 70)) : 0;
    },
    dispose() {
      post.material.dispose();
      glass.material.dispose();
    }
  };
}

export function createOwnShip(fit: Refits = {}): OwnShip {
  const { build, hull, lamps, still, spins, trackers } = plan(fit);
  // hinter dem Heckspiegel ist kein Deck mehr, das Schatten wirft
  build.bakeShade((x, y, z) => (x < -LENGTH / 2 ? 99 : hull.ground(x, y, z)), 1.1);
  const mats = createShipMaterials({ bottom: 0x4a211b, bootTop: 0.8, frame: 1.2, tear: 1 });
  const { material } = mats.halves[0];
  const solid = (b: Builder): Mesh => {
    const mesh = new Mesh(b.build(), material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };

  const group = new Group();
  group.name = 'own-ship';
  // Rollt um den Ort der Rakete: das Startgerät ist stabilisiert, die Rakete liegt ruhig auf der Schiene
  const turn = new Group();
  const sway = new Group();
  const body = new Group();
  turn.position.y = RAMP.height;
  body.position.set(-AFT, -RAMP.height, 0);
  body.add(solid(build), ...still.map(solid), createLamps(lamps, mats.uniforms.uPower));
  const radars = spins.map((r) => {
    const mesh = solid(r.build);
    mesh.position.set(r.x, r.y, 0);
    body.add(mesh);
    return { mesh, speed: r.speed };
  });
  const heads = trackers.map((r) => {
    const mesh = solid(r.build);
    mesh.position.set(r.x, r.y, 0);
    body.add(mesh);
    return mesh;
  });
  group.add(turn.add(sway.add(body)));

  const rig = createRig(solid);
  group.add(rig.mount);

  const lamp = new PointLight(0xffd9a0, 60, 30, 1.6);
  lamp.position.set(-36.4, 8.9, 0);
  body.add(lamp);

  return {
    group,
    aim(yaw, side = BEAM) {
      // Kamera auf der Seite des Hecks, der Aufbau steht hinter der Rakete
      rig.aim(yaw, side < 0 ? -1 : 1);
      turn.rotation.y = yaw + side + Math.PI / 2;
      for (const head of heads) head.rotation.y = -side;
    },
    warn: rig.warn, ignite: rig.ignite, lookout: rig.lookout,
    dispose() {
      group.traverse((o) => (o as Mesh).geometry?.dispose());
      rig.dispose();
      material.dispose();
    },
    update(time, dt) {
      sway.rotation.set(0.02 * Math.sin(time * 0.72) + 0.007 * Math.sin(time * 1.13 + 2), 0, 0.005 * Math.sin(time * 0.87 + 1));
      for (const r of radars) r.mesh.rotation.y = -time * r.speed;
      rig.update(time, dt);
    }
  };
}
