/**
 * Die eigene Basis von oben: Hafen mit Schiff und U-Boot, Hangar mit Vorfeld und Piste, Stabsgebäude mit Turm, Labor,
 * Prüfgelände, Küstenbatterie und der Startplatz auf der Landzunge. Jedes Gebäude ist ein Ort, den man anklickt.
 * +X rechts, +Y oben, +Z zur Kamera (Süden); das Meer liegt im Norden. Meter. Erfundene Anlage.
 */
import {
  Box3, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Ray, RingGeometry, Vector3
} from 'three';
import type { Jet } from '../contracts.ts';
import type { JetTier } from '../core/jets.ts';
import type { JetLook } from '../core/livery.ts';
import type { Refits } from '../core/refit.ts';
import { createJet } from './jets.ts';
import { hut, truck } from './land.ts';
import { createOwnBoat } from './own-boat.ts';
import { createOwnShip, type OwnShip } from './own-ship.ts';
import { createGround, G, heightAt, PAD_X, RUN } from './base-ground.ts';
import { early, late } from './base-era.ts';
import { createForest } from './base-trees.ts';
import { thinOut } from './thin.ts';
import { Builder, mix, random, type V3 } from './ship-build.ts';
import { bollards, crane, lattice, louvre, radarBar, rail, tender, STEEL, vent, whip } from './ship-kit.ts';
import { createLamps, createShipMaterials, type Lamp } from './ship-material.ts';
import { RED, WARM } from './ship-types.ts';

export type PlaceId = 'hangar' | 'harbor' | 'pad' | 'lab' | 'hq' | 'range';
export const PLACES: readonly PlaceId[] = ['hangar', 'harbor', 'hq', 'lab', 'range', 'pad'];
interface Spot { /** Mitte am Boden und Halbmesser */ ground: Vector3; r: number; /** hier hängt das Schild */ tag: Vector3; box: Box3 }
export interface BaseLook { tier: JetTier; look: JetLook; refits: Refits; /** Raumfahrt erforscht: Die Rakete steht auf dem Startplatz */ space: boolean; /** Zeitabschnitt, 0 = 1944 */ era: number }

export interface Base {
  group: Group;
  camera: PerspectiveCamera;
  /** Mitte und Halbmesser für den Schatten */
  readonly center: Vector3;
  readonly reach: number;
  /** Flugzeug, Schiff und Rakete so, wie sie gerade sind */
  dress(look: BaseLook): void;
  /** Barkasse im Hafen, für ihr Kielwasser */
  readonly tug: { x: number; z: number; heading: number; length: number; beam: number };
  /** Ort unter dem Zeiger */
  pick(x: number, y: number, width: number, height: number): PlaceId | null;
  /** Schild auf dem Bildschirm; false = nicht im Bild */
  where(id: PlaceId, width: number, height: number, out: { x: number; y: number }): boolean;
  /** hervorheben; die Kamera neigt sich leicht hin */
  point(id: PlaceId | null): void;
  /** hineinfliegen, 0…1 */
  dive(id: PlaceId | null): void;
  resize(width: number, height: number): void;
  update(time: number, dt: number): void;
  dispose(): void;
}

/** Weite in m, die von hier oben höchstens ein Bildpunkt ist */
const FAR = 0.16;
const CONCRETE = { rough: 0.92, wear: 0.9, panel: 0.35, rust: 0.05 } as const;
const PAINTED = { rough: 0.6, metal: 0.1, wear: 0.75, rust: 0.3 } as const;
const SHEET = { rough: 0.55, metal: 0.25, wear: 0.9, panel: 0.9, rust: 0.3 } as const;
const SLAB = 0x77766f;
const YELLOW = 0x9c8438;
const OXIDE = 0x7a4436;
const OLIVE = 0x4d5340;
const SAND = 0x57503c;

const SPOTS: Record<PlaceId, Spot> = {
  hangar: { ground: new Vector3(-115, G, 92), r: 66, tag: new Vector3(-115, 30, 62), box: new Box3(new Vector3(-152, G, 44), new Vector3(-78, 22, 150)) },
  harbor: { ground: new Vector3(-190, 0.5, -74), r: 92, tag: new Vector3(-205, 46, -80), box: new Box3(new Vector3(-345, 0, -96), new Vector3(40, 30, -44)) },
  hq: { ground: new Vector3(66, G, 4), r: 44, tag: new Vector3(62, 26, 2), box: new Box3(new Vector3(32, G, -10), new Vector3(102, 34, 22)) },
  lab: { ground: new Vector3(207, G, 10), r: 50, tag: new Vector3(207, 34, 8), box: new Box3(new Vector3(162, G, -14), new Vector3(256, 26, 32)) },
  range: { ground: new Vector3(-278, G, 96), r: 42, tag: new Vector3(-278, 26, 92), box: new Box3(new Vector3(-316, G, 66), new Vector3(-242, 16, 126)) },
  pad: { ground: new Vector3(PAD_X, G, -150), r: 54, tag: new Vector3(PAD_X - 4, 66, -150), box: new Box3(new Vector3(PAD_X - 46, 0, -202), new Vector3(PAD_X + 46, 58, -100)) }
};

/** Mast mit Scheinwerfern */
function mast(b: Builder, lamps: Lamp[], x: number, z: number, h = 20): void {
  b.at({ z }, () => lattice(b, x, G, G + h, 0.9, 0.5, 0x6d7375, 4));
  b.paint(0x43494b, STEEL).box(x, G + h, z, 3, 1.2, 0.8, { bottom: true });
  for (const k of [-1, 1]) lamps.push({ x: x + k, y: G + h + 0.7, z, color: WARM, size: 1.5 });
}
/** Aufbauten auf einem flachen Dach: Brüstung, Klimakästen, Rohre, Luken, Oberlichter */
function roofKit(b: Builder, x0: number, x1: number, z0: number, z1: number, y: number, seed: number): void {
  const rnd = random(seed);
  const [w, d] = [x1 - x0, z1 - z0];
  const [xm, zm] = [(x0 + x1) / 2, (z0 + z1) / 2];
  b.paint(0x7e7f77, { ...PAINTED, panel: 0.2, wear: 1 });
  for (const e of [-1, 1]) {
    b.box(xm, y, zm + e * (d / 2 + 0.2), w + 1, 0.7, 0.45, { bottom: true });
    b.box(xm + e * (w / 2 + 0.2), y, zm, 0.45, 0.7, d + 1, { bottom: true });
  }
  // geflickte Dachpappe
  for (let i = 0; i < w / 6; i++) {
    b.paint(rnd() < 0.5 ? 0x3d4143 : 0x5e6264, { rough: 0.95, wear: 1 });
    b.box(x0 + 2 + rnd() * (w - 6), y, z0 + 1.5 + rnd() * (d - 4), 2 + rnd() * 5, 0.05 + i * 0.004, 1.2 + rnd() * 2.6, { bottom: true });
  }
  const n = Math.max(2, Math.round(w / 15));
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.3 + rnd() * 0.4) / n) * w;
    const z = zm + (rnd() - 0.5) * d * 0.4;
    b.paint(0x9a9d97, { ...PAINTED, panel: 0.6, rust: 0.4, wear: 1 }).box(x, y + 0.25, z, 3.4, 1.5, 2.3, { bottom: true });
    b.paint(0x2c3032, STEEL).cyl([x - 0.7, y + 1.75, z], [x - 0.7, y + 1.95, z], 0.75, 0.75, 14);
    b.cyl([x + 0.9, y + 1.75, z], [x + 0.9, y + 1.95, z], 0.5, 0.5, 12);
    b.paint(0x83898a, STEEL).cyl([x + 1.8, y + 0.5, z], [x + 4.6, y + 0.5, z], 0.24, 0.24, 7);
    b.cyl([x + 4.6, y + 0.5, z], [x + 4.6, y + 0.5, z0 + 0.8], 0.24, 0.24, 7);
    vent(b, x0 + rnd() * w * 0.9 + w * 0.05, y, z0 + d * 0.2, 0.35, 1.1);
  }
  // Treppenkopf mit Tür
  const x = x0 + w * (0.2 + rnd() * 0.6);
  b.paint(0x8f9088, { ...PAINTED, panel: 0.3 }).box(x, y, z0 + 2.4, 3, 2.7, 3.2);
  b.paint(0x4a4f52, PAINTED).box(x, y + 2.7, z0 + 2.4, 3.5, 0.25, 3.7, { bottom: true });
  b.paint(0x2a2e30, PAINTED).box(x, y, z0 + 4.05, 1.1, 2, 0.08);
}
/** Halle mit Satteldach */
function shed(b: Builder, x0: number, x1: number, z0: number, z1: number, h: number, rise: number, wall: number, roof: number): void {
  const zm = (z0 + z1) / 2;
  b.paint(wall, { ...PAINTED, panel: 0.6 }).box((x0 + x1) / 2, G, zm, x1 - x0, h, z1 - z0);
  const y = G + h;
  b.paint(roof, SHEET);
  b.quad([x0 - 0.6, y, z1 + 0.6], [x1 + 0.6, y, z1 + 0.6], [x1 + 0.6, y + rise, zm], [x0 - 0.6, y + rise, zm], 4, 1);
  b.quad([x1 + 0.6, y, z0 - 0.6], [x0 - 0.6, y, z0 - 0.6], [x0 - 0.6, y + rise, zm], [x1 + 0.6, y + rise, zm], 4, 1);
  b.paint(wall, { ...PAINTED, panel: 0.6 });
  b.fan([[x1, y, z1], [x1, y, z0], [x1, y + rise, zm]], [1, 0, 0]);
  b.fan([[x0, y, z0], [x0, y, z1], [x0, y + rise, zm]], [-1, 0, 0]);
  // Firstlüfter, Lichtbänder, Rinne und Fallrohre
  b.paint(0x6f7678, SHEET);
  for (let x = x0 + 8; x < x1 - 5; x += 11) b.box(x, y + rise - 0.3, zm, 4.2, 1.3, 1.8);
  const half = (z1 - z0) / 2 + 0.6;
  b.paint(0xa8aca2, { rough: 0.5, wear: 1, rust: 0.2 });
  for (let x = x0 + 5; x < x1 - 4; x += 11) for (const [a, c] of [[0.28, 0.72]] as const) {
    const at = (t: number): V3 => [x, y + rise * (1 - t) + 0.07, zm + half * t];
    const [p, q] = [at(a), at(c)];
    b.quad([p[0], q[1], q[2]], [p[0] + 1.7, q[1], q[2]], [p[0] + 1.7, p[1], p[2]], p);
  }
  b.paint(0x5b6163, STEEL).cyl([x0 - 0.6, y - 0.05, z1 + 0.75], [x1 + 0.6, y - 0.05, z1 + 0.75], 0.2, 0.2, 7);
  for (const x of [x0 + 0.4, zm < 0 ? (x0 + x1) / 2 : x0 + 0.4, x1 - 0.4]) b.cyl([x, G, z1 + 0.25], [x, y, z1 + 0.6], 0.14, 0.14, 6);
  // hoch sitzende Fenster zwischen den Toren
  b.addShade([x0, G, z0], [x1, y + rise * 0.5, z1]);
}
/** Flachbau mit einer Fensterreihe je Stock nach Süden */
function block(b: Builder, x0: number, x1: number, z0: number, z1: number, floors: number, color: number, lit = 0.25): void {
  const h = floors * 4.2 + 0.6;
  b.paint(color, { ...PAINTED, panel: 0.5, rust: 0.12 }).box((x0 + x1) / 2, G, (z0 + z1) / 2 - 0.2, x1 - x0, h, z1 - z0 - 0.4);
  b.wall([x0, G, z1], [x1, G, z1], [x1, G + h, z1], [x0, G + h, z1], Array.from({ length: floors }, (_, i) => ({ y0: 1.3 + i * 4.2, y1: 3 + i * 4.2, w: 1.7, gap: 1.3, margin: 1.4, lit })));
  for (const x of [x0 + 0.3, x1 - 0.3]) b.box(x, G, z1 - 0.25, 0.6, h, 0.6);
  b.paint(0x4a4f52, { ...PAINTED, panel: 0.3 }).box((x0 + x1) / 2, G + h, (z0 + z1) / 2, x1 - x0 + 1, 0.6, z1 - z0 + 1, { bottom: true });
  roofKit(b, x0, x1, z0, z1, G + h + 0.6, Math.round(x0 * 7 + z0));
  b.addShade([x0, G, z0], [x1, G + h, z1]);
}
const tank = (b: Builder, x: number, z: number, r: number, h: number): void => {
  b.paint(0xb0b1a9, { ...PAINTED, wear: 0.6, panel: 0.4 }).cyl([x, G, z], [x, G + h, z], r, r, 28, 0);
  b.cyl([x, G + h, z], [x, G + h + r * 0.16, z], r, r * 0.25, 28, 2);
  b.paint(0x767b7a, STEEL);
  rail(b, Array.from({ length: 9 }, (_, i): V3 => [x + Math.cos(i * 0.4 + 1) * (r + 0.5), G + h * 0.1 + i * h * 0.1, z + Math.sin(i * 0.4 + 1) * (r + 0.5)]), { h: 1, step: 3, wires: 1, r: 0.06 });
  b.addShade([x - r, G, z - r], [x + r, G + h, z + r]);
};

function harbor(b: Builder, lamps: Lamp[]): void {
  // Kai mit Kante, Pollern und Gleisen
  b.paint(SLAB, CONCRETE).box(-152, -7, -61, 388, 10.2, 31, { bottom: true });
  b.paint(0x504f4a, { ...CONCRETE, wear: 1 }).box(-152, G + 0.2, -75.2, 388, 0.35, 1.6, { bottom: true });
  // Fugen, Flicken und Ölflecke
  const rnd = random(31);
  b.paint(0x4b4a45, { rough: 1 });
  for (let x = -334; x < 40; x += 12) b.box(x, G + 0.2, -60.6, 0.16, 0.02, 28, { bottom: true });
  b.box(-152, G + 0.2, -57, 386, 0.02, 0.16, { bottom: true });
  for (let i = 0; i < 44; i++) {
    const oil = rnd() < 0.5;
    b.paint(oil ? 0x66655e : 0x84827a, { rough: oil ? 0.7 : 1, wear: 1 });
    b.box(-336 + rnd() * 366, G + 0.2, -71 + rnd() * 22, 1.5 + rnd() * 8, 0.014 + i * 0.0004, 1 + rnd() * 3.4, { bottom: true });
  }
  for (let x = -330; x < 30; x += 24) bollards(b, x, G + 0.2, -73.6, 1.6);
  b.paint(0x35373a, STEEL);
  for (const z of [-68, -64.5]) b.box(-152, G + 0.2, z, 380, 0.14, 0.3, { bottom: true });
  // Wellenbrecher im Westen
  b.paint(0x66655f, { ...CONCRETE, wear: 1, rust: 0.1 });
  b.box(-340, -8, -122, 12, 10.6, 108, { bottom: true });
  b.box(-300, -8, -170, 92, 10.6, 12, { bottom: true });
  b.paint(0x8d9089, PAINTED).cyl([-256, 2.6, -170], [-256, 9, -170], 1.3, 0.9, 12);
  lamps.push({ x: -256, y: 10, z: -170, color: RED, size: 1.6 });
  // Lagerhallen und Werkstatt der Werft
  shed(b, -330, -262, -40, -18, 9, 3.4, 0x8a8c84, 0x5a6063);
  shed(b, -250, -182, -40, -18, 9, 3.4, 0x83867c, 0x62574c);
  for (const x of [-312, -280, -232, -200]) {
    b.paint(0x2a2e30, PAINTED).box(x, G, -17.9, 9, 6.4, 0.3);
  }
  // Portalkran auf den Gleisen
  b.at({ x: -296 }, () => {
    b.paint(YELLOW, { ...PAINTED, wear: 1 });
    for (const x of [-7, 7]) for (const z of [-68, -64.5]) b.box(x, G + 0.3, z, 1.2, 15, 1.2);
    b.box(0, G + 15.3, -66.2, 17, 2.2, 6, { bottom: true });
    b.paint(0x8d9089, { ...PAINTED, panel: 0.5 }).box(0, G + 17.5, -64, 6, 4, 5, { bottom: true });
    b.paint(YELLOW, { ...PAINTED, wear: 1 });
    const tip: V3 = [4, G + 34, -98];
    for (const e of [-1.4, 1.4]) b.cyl([e, G + 19, -66], [tip[0] + e * 0.2, tip[1], tip[2]], 0.34, 0.2, 6);
    for (let n = 1; n < 9; n++) {
      const t = n / 9;
      b.cyl([-1.4 * (1 - t * 0.8), G + 19 + 15 * t, -66 - 32 * t], [1.4 * (1 - t * 0.8), G + 19 + 15 * (t + 0.05), -66 - 32 * (t + 0.05)], 0.12, 0.12, 5, 0);
    }
    b.paint(0x1d2022, STEEL).cyl(tip, [tip[0], G + 14, tip[2]], 0.08, 0.08, 5);
  });
  crane(b, -118, G + 0.2, -62, 26, YELLOW);
  // Depot des U-Boots: flacher Bunker mit Lüftern
  b.paint(0x7f7d74, { ...CONCRETE, wear: 1 }).box(-22, G, -32, 74, 8.5, 26);
  b.paint(0x66655f, CONCRETE).box(-22, G + 8.5, -32, 77, 1.2, 29, { bottom: true });
  roofKit(b, -59, 15, -45, -19, G + 9.7, 9);
  for (const x of [-44, -22, 0]) {
    vent(b, x, G + 9.7, -36, 0.9, 1.8);
    b.paint(0x25292b, PAINTED).box(x, G, -18.9, 12, 6, 0.3);
  }
  b.addShade([-59, G, -45], [15, G + 9, -19]);
  for (const x of [-330, -230, -120, -20]) mast(b, lamps, x, -47, 19);
}

function airfield(b: Builder, lamps: Lamp[]): void {
  // Halle mit Tonnendach, das Tor steht zur Piste offen
  const [hw, hh, long] = [33, 15.5, 48];
  b.at({ x: -115, y: G, z: 70, ry: -Math.PI / 2 }, () => {
    const arc = Array.from({ length: 17 }, (_, i) => (i / 16) * Math.PI);
    b.paint(0x66706a, SHEET);
    b.surface([long / 2, long / 4, 0, -long / 4, -long / 2].map((x) => arc.map((a): V3 => [x, Math.sin(a) * hh, Math.cos(a) * hw])));
    b.paint(0x6b7269, { ...PAINTED, panel: 0.7 });
    for (const e of [-1, 1]) b.fan((e > 0 ? arc : [...arc].reverse()).map((a): V3 => [(e * long) / 2, Math.sin(a) * hh, Math.cos(a) * hw]).reverse(), [e, 0, 0]);
    // Rippen des Dachs
    b.paint(0x4f5853, SHEET);
    for (let x = -long / 2; x <= long / 2 + 0.1; x += 8) b.tube(arc.map((a): V3 => [x, Math.sin(a) * (hh + 0.2), Math.cos(a) * (hw + 0.2)]), 0.32, 5);
    // Lüfter auf dem First, Lichtbänder an den Flanken
    b.paint(0x7a817b, SHEET);
    for (let x = -20; x <= 20; x += 8) b.box(x, hh - 0.2, 0, 3.4, 1.6, 2.6);
    b.paint(0xa4a99d, { rough: 0.5, wear: 1, rust: 0.2 });
    for (const s of [-1, 1]) for (let x = -20; x <= 20; x += 8) {
      const p = (a: number, dx: number): V3 => [x + dx, Math.sin(a) * (hh + 0.12), s * Math.cos(a) * (hw + 0.12)];
      const [u, v] = s > 0 ? [-1.1, 1.1] : [1.1, -1.1];
      b.quad(p(0.72, u), p(0.72, v), p(1.02, v), p(1.02, u));
    }
    // dunkle Öffnung, die Torflügel halb aufgeschoben
    b.paint(0x0f1214, { rough: 0.95 }).box(long / 2 + 0.12, 0, 0, 0.3, 10.5, 46);
    b.paint(0x8b9186, { ...PAINTED, panel: 1 });
    for (const z of [-19.5, 19.5]) b.box(long / 2 + 0.5, 0, z, 0.4, 10.5, 9);
    b.paint(YELLOW, { ...PAINTED, wear: 1 }).box(long / 2 + 0.3, 10.5, 0, 0.5, 0.9, 48);
  });
  b.addShade([-148, G, 46], [-82, G + 12, 94]);
  // Anbau: Werkstatt für die Raketen
  block(b, -182, -150, 56, 72, 2, 0x8a8c84, 0.08);
  for (const [x, z] of [[-190, 152], [-40, 152]] as const) mast(b, lamps, x, z, 22);
  lamps.push({ x: -115, y: G + 12, z: 95, color: WARM, size: 1.6 }, { x: -430, y: G + 1, z: RUN, color: RED, size: 1.2 }, { x: 430, y: G + 1, z: RUN, color: RED, size: 1.2 });
  // Tankwagen und Bombenkarren auf dem Vorfeld
  truck(b, -44, G + 0.15, 136, 1.4, 0x6f6a3c);
  truck(b, -182, G + 0.15, 132, -1.2);
  b.paint(0x3a3f35, PAINTED);
  for (let i = 0; i < 3; i++) b.soft(-158 + i * 4, G + 0.5, 101, 3, 0.8, 1.2, 0.1, 1);
}

function staff(b: Builder, lamps: Lamp[]): void {
  block(b, 36, 86, -8, 8, 3, 0xa09d90, 0.1);
  // Vordach und Fahnenmast
  b.paint(0x4a4f52, PAINTED).box(61, G + 3.6, 10.5, 12, 0.4, 5, { bottom: true });
  for (const x of [56, 66]) b.cyl([x, G, 12.6], [x, G + 3.6, 12.6], 0.2, 0.2, 8);
  b.paint(0xb9bab4, { rough: 0.4, metal: 0.5 }).cyl([44, G, 22], [44, G + 17, 22], 0.22, 0.12, 8);
  b.paint(0x2c3d57, { rough: 0.8 }).box(46.6, G + 13.6, 22, 5, 3, 0.08, { bottom: true });
  b.paint(0x8a3229, { rough: 0.8 });
  for (let i = 0; i < 3; i++) b.box(47.6, G + 13.75 + i * 1.05, 22.05, 3, 0.5, 0.06, { bottom: true });
  // Turm mit verglaster Kanzel
  b.paint(0x9a988c, { ...PAINTED, panel: 0.5, rust: 0.12 }).box(96, G, 12, 8, 24, 8);
  b.paint(0x4a4f52, PAINTED).box(96, G + 24, 12, 11.4, 0.6, 11.4, { bottom: true });
  b.glass(0).box(96, G + 24.6, 12, 9.6, 3.4, 9.6);
  b.paint(0x4a4f52, PAINTED);
  for (const x of [-4.8, 4.8]) for (const z of [-4.8, 4.8]) b.box(96 + x, G + 24.6, 12 + z, 0.3, 3.4, 0.3);
  b.box(96, G + 28, 12, 11, 0.5, 11, { bottom: true });
  rail(b, [[90.4, G + 24.6, 17.6], [101.6, G + 24.6, 17.6], [101.6, G + 24.6, 6.4], [90.4, G + 24.6, 6.4], [90.4, G + 24.6, 17.6]], { h: 1.1, step: 2.8, wires: 2, r: 0.05 });
  whip(b, 99, G + 28.5, 15, 7);
  whip(b, 93, G + 28.5, 9, 5, 0.1);
  lamps.push({ x: 96, y: G + 32, z: 12, color: RED, size: 1.5 }, { x: 61, y: G + 3.2, z: 11, color: WARM, size: 1.1 });
  b.addShade([92, G, 8], [100, G + 28, 16]);
  // Wagen auf dem Parkplatz
  const tint = [0x3e4a52, 0x4d5340, 0x6a5a48, 0x2e3133, 0x55585a];
  for (let i = 0; i < 5; i++) {
    b.paint(tint[i]!, { rough: 0.4, metal: 0.4, wear: 0.4 }).soft(40 + i * 5.2, G + 0.4, 24, 2, 0.9, 4.4, 0.25, 2);
    b.glass().box(40 + i * 5.2, G + 1.3, 23.6, 1.7, 0.6, 2.2, { bottom: true });
  }
}

function lab(b: Builder, lamps: Lamp[]): void {
  block(b, 168, 232, 10, 26, 2, 0x9c9d94, 0.12);
  // Versuchshalle mit Lüftung
  b.paint(0x8e9088, { ...PAINTED, panel: 0.6 }).box(226, G, -2, 34, 14, 22);
  b.paint(0x50565a, { ...PAINTED, panel: 0.3 }).box(226, G + 14, -2, 35, 0.7, 23, { bottom: true });
  louvre(b, 218, G + 5, 9.15, 0, 8, 4);
  for (const x of [216, 226, 236]) vent(b, x, G + 14.7, -2, 0.9, 1.6);
  roofKit(b, 209.5, 242.5, -12.5, 8.5, G + 14.7, 5);
  b.addShade([209, G, -13], [243, G + 14, 9]);
  // Rohr des Windkanals
  b.paint(0x9aa0a0, { rough: 0.45, metal: 0.4, wear: 0.6 }).cyl([170, G + 3.4, -6], [206, G + 3.4, -6], 3, 3, 20);
  b.cyl([160, G + 3.4, -6], [170, G + 3.4, -6], 4.6, 3, 20);
  for (const x of [174, 188, 202]) b.paint(0x555c5f, STEEL).box(x, G, -6, 1, 1.2, 5);
  // Antennenmast und Schüssel
  b.at({ z: -8 }, () => lattice(b, 250, G, G + 36, 1.6, 0.6, 0x8a3229, 7));
  lamps.push({ x: 250, y: G + 36.6, z: -8, color: RED, size: 1.6 }, { x: 200, y: G + 5, z: 27, color: WARM, size: 1 });
}

function range(b: Builder): void {
  b.at({ x: 40 }, () => {
  // Prüfstand: Widerlager, Gestell mit Rakete, verbrannter Boden dahinter
  b.paint(0x86847b, CONCRETE).box(-294, G, 82, 5, 7, 12);
  b.paint(0x555c5f, STEEL);
  for (const x of [-300, -306]) for (const z of [80.4, 83.6]) b.box(x, G, z, 0.5, 2.6, 0.5);
  b.paint(0x8e9499, { rough: 0.35, metal: 0.7 }).cyl([-297, G + 3, 82], [-311, G + 3, 82], 0.9, 0.9, 14);
  b.paint(0x2a2d2f, STEEL).cyl([-311, G + 3, 82], [-313, G + 3, 82], 0.7, 1, 12);
  // Ablenkblech
  b.paint(0x4d4a46, { ...STEEL, rust: 0.7, wear: 1 }).box(-344, G, 82, 1, 6, 10);
  // Beobachtungsbunker und Messwagen
  b.paint(0x86847b, CONCRETE).cyl([-316, G, 108], [-316, G + 3, 108], 8, 7.6, 24);
  b.ball([-316, G + 2.8, 108], 7.6, 2.6, 7.6, 24, 8, 90);
  b.glass().box(-316, G + 1.4, 100.3, 5, 0.6, 0.3);
  truck(b, -296, G + 0.1, 112, 2.4);
  b.paint(0xb0b1a9, { ...PAINTED, wear: 0.6 });
  for (const z of [72, 76]) b.cyl([-292, G + 1.6, z], [-286, G + 1.6, z], 1.5, 1.5, 14);
  });
  b.addShade([-257, G, 76], [-251, G + 7, 88]);
}

function complex(b: Builder, lamps: Lamp[]): void {
  const [x, z] = [PAD_X, -150];
  b.paint(0x8b8981, CONCRETE).cyl([x, 0, z], [x, G + 0.5, z], 44, 43, 44, 2);
  // Landeplatz daneben
  b.at({ x: x - 60, z: z + 42 }, () => {
    b.paint(0x86847b, CONCRETE).cyl([0, 0, 0], [0, G + 0.5, 0], 18.5, 18, 40, 2);
    b.paint(0xc4c2b4, { rough: 0.7, wear: 1 });
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      b.at({ x: Math.cos(a) * 15.6, z: Math.sin(a) * 15.6, ry: -a }, () => b.box(0, G + 0.5, 0, 1, 0.07, 2.5));
    }
    for (const a of [Math.PI / 4, -Math.PI / 4]) b.at({ ry: a }, () => b.box(0, G + 0.5, 0, 9, 0.07, 1.3));
  });
  // Flammengraben nach Osten, Sockel, Auflager
  b.paint(0x2e2d2b, { rough: 1, wear: 1 }).box(x + 22, G + 0.5, z, 38, 0.06, 9, { bottom: true });
  b.paint(0x98968d, CONCRETE);
  for (const dx of [-5, 5]) for (const dz of [-5, 5]) b.box(x + dx, G + 0.5, z + dz, 4, 4.6, 4);
  b.box(x, G + 4.4, z, 15, 1.2, 15, { bottom: true });
  // Turm mit Bühnen und Kran
  b.at({ z }, () => lattice(b, x - 11, G + 0.5, G + 52, 3.4, 3, OXIDE, 8));
  for (let y = G + 14; y < G + 50; y += 9) {
    b.paint(OXIDE, PAINTED).box(x - 11, y, z, 8, 0.3, 8.4, { bottom: true });
    b.box(x - 5, y, z, 6, 0.3, 1.6, { bottom: true });
  }
  crane(b, x - 11, G + 52, z, 12, OXIDE);
  lamps.push({ x: x - 11, y: G + 58, z, color: RED, size: 1.8 }, { x: x - 11, y: G + 30, z: z + 4.6, color: WARM, size: 1.2 });
  // Blitzmasten, Kugeltanks, Leitstand
  for (const [dx, dz] of [[30, 26], [28, -30], [-34, -24]] as const) {
    b.at({ z: z + dz }, () => lattice(b, x + dx, G + 0.5, G + 44, 1.3, 0.5, 0x6d7375, 6));
    lamps.push({ x: x + dx, y: G + 44.6, z: z + dz, color: RED, size: 1.2 });
  }
  b.paint(0xb4b5ae, { ...PAINTED, wear: 0.6 });
  for (const [dx, dz, r] of [[-30, 22, 6.4], [-18, 34, 5.2]] as const) {
    b.ball([x + dx, G + r + 1.4, z + dz], r, r, r, 24, 14);
    for (let i = 0; i < 6; i++) b.cyl([x + dx + Math.cos(i * 1.047) * r * 0.86, G, z + dz + Math.sin(i * 1.047) * r * 0.86], [x + dx + Math.cos(i * 1.047) * r * 0.94, G + r + 1, z + dz + Math.sin(i * 1.047) * r * 0.94], 0.26, 0.26, 7);
  }
  b.paint(0x86847b, CONCRETE).cyl([x - 4, G, -84], [x - 4, G + 3, -84], 10, 9.4, 24);
  b.ball([x - 4, G + 2.8, -84], 9.4, 3, 9.4, 24, 8, 90);
  b.addShade([x - 8, G, z - 8], [x + 8, G + 5.6, z + 8]);
}

function camp(b: Builder, lamps: Lamp[]): void {
  // Unterkünfte, Wasserturm, Fuhrpark, Tanklager
  for (let i = 0; i < 6; i++) hut(b, { x: 150 + (i % 3) * 40, y: G, z: 92 + Math.floor(i / 3) * 26, ry: 0 }, 26, 6, i % 2 ? 0x6f7568 : 0x777a6c);
  b.at({ x: 286, z: 100 }, () => {
    b.paint(0xa3a39b, { ...PAINTED, panel: 0.3 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.cyl([Math.cos(a) * 4.6, G, Math.sin(a) * 4.6], [Math.cos(a) * 3.8, G + 22, Math.sin(a) * 3.8], 0.3, 0.3, 8);
    }
    b.cyl([0, G, 0], [0, G + 21, 0], 0.7, 0.7, 12);
    b.ball([0, G + 25.5, 0], 6.6, 5, 6.6, 28, 16);
  });
  lamps.push({ x: 286, y: G + 31, z: 100, color: RED, size: 1.1 });
  for (let i = 0; i < 5; i++) truck(b, 126 + i * 9, G + 0.1, 62, Math.PI / 2, i === 3 ? 0x6f6a3c : OLIVE);
  for (const [x, z] of [[-236, 8], [-212, 8], [-224, 30]] as const) tank(b, x, z, 9.5, 10);
  b.paint(SAND, { rough: 1, wear: 1 });
  rail(b, [[-252, G, -6], [-196, G, -6], [-196, G, 44], [-252, G, 44], [-252, G, -6]], { h: 1.6, step: 5, wires: 2, r: 0.06, color: 0x6d7375 });
}

function works(b: Builder, lamps: Lamp[]): void {
  harbor(b, lamps);
  airfield(b, lamps);
  staff(b, lamps);
  lab(b, lamps);
  range(b);
  camp(b, lamps);
}

/** Rakete auf dem Startplatz: weiss mit schwarzen Feldern, wie auf den alten Fotos */
function booster(): Builder {
  const b = new Builder(71);
  const [x, z, y0] = [PAD_X, -150, G + 5.6];
  b.paint(0xd9d8d0, { rough: 0.45, wear: 0.4, panel: 0.5 }).cyl([x, y0, z], [x, y0 + 30, z], 2.1, 2.1, 24, 0);
  b.cyl([x, y0 + 30, z], [x, y0 + 34, z], 2.1, 1.5, 24, 0);
  b.cyl([x, y0 + 34, z], [x, y0 + 39, z], 1.5, 1.5, 20, 0);
  b.cyl([x, y0 + 39, z], [x, y0 + 44, z], 1.5, 0.1, 20, 0);
  b.paint(0x17191a, { rough: 0.5 });
  for (const y of [8, 20]) b.cyl([x, y0 + y, z], [x, y0 + y + 3, z], 2.13, 2.13, 24, 0);
  b.paint(0x2a2d2f, STEEL).cyl([x, y0 - 1.4, z], [x, y0, z], 1.5, 1.2, 14);
  b.paint(0x8e9499, { rough: 0.4, metal: 0.5 });
  for (let i = 0; i < 4; i++) b.at({ x, z, ry: (i / 4) * Math.PI * 2 + 0.785 }, () => b.box(2.9, y0, 0, 2.2, 4.4, 0.16));
  return b;
}

/** Rundfahrt des Geländewagens */
const RIDE: readonly (readonly [number, number])[] = [[-198, 92], [-198, -7], [16, -7], [20, 38], [20, 154], [-40, 146], [-188, 146], [-188, 98]];
const LEGS = RIDE.map((p, i) => Math.hypot(RIDE[(i + 1) % RIDE.length]![0] - p[0], RIDE[(i + 1) % RIDE.length]![1] - p[1]));
const RIDE_LONG = LEGS.reduce((s, v) => s + v, 0);
let turned = 0;
function along(way: typeof RIDE, s: number): [number, number, number] {
  let i = 0;
  while (s > LEGS[i]!) s -= LEGS[i++]!;
  const [p, q] = [way[i]!, way[(i + 1) % way.length]!];
  const t = s / LEGS[i]!;
  const want = Math.atan2(p[1] - q[1], q[0] - p[0]);
  turned += Math.atan2(Math.sin(want - turned), Math.cos(want - turned)) * 0.12;
  return [mix(p[0], q[0], t), mix(p[1], q[1], t), turned];
}
/** Möwen über dem Hafen: zwei Flügel je Vogel, die Ecken bewegt die Grafikkarte nicht, sondern diese paar Zeilen */
function createGulls(count = 11): { mesh: Mesh; update(time: number): void } {
  const pos = new Float32Array(count * 12);
  const g = new BufferGeometry();
  const attribute = new BufferAttribute(pos, 3);
  g.setAttribute('position', attribute);
  g.setIndex(Array.from({ length: count }, (_, i) => [i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3]).flat());
  const mesh = new Mesh(g, new MeshBasicMaterial({ color: 0xd8d8d2, side: DoubleSide }));
  mesh.frustumCulled = false;
  return {
    mesh,
    update(time) {
      for (let i = 0; i < count; i++) {
        const k = i * 2.399;
        const a = time * (0.16 + 0.05 * Math.sin(k)) + k;
        const r = 26 + 44 * ((i * 0.37) % 1);
        const [cx, cz] = i % 3 ? [-190, -120] : [150, -96];
        const [x, y, z] = [cx + Math.cos(a) * r * 1.6, 34 + 16 * Math.sin(k * 3) + 4 * Math.sin(time * 0.5 + k), cz + Math.sin(a) * r];
        const [dx, dz] = [-Math.sin(a), Math.cos(a)];
        const flap = Math.sin(time * 7 + k) * (Math.sin(time * 0.4 + k) > 0 ? 0.55 : 0.08);
        const span = 1.25;
        pos.set([x + dx * 0.55, y, z + dz * 0.55, x - dx * 0.55, y, z - dz * 0.55, x - dz * span, y + flap, z + dx * span, x + dz * span, y + flap, z - dx * span], i * 12);
      }
      attribute.needsUpdate = true;
    }
  };
}

export function createBase(): Base {
  const lamps: Lamp[] = [];
  const b = new Builder(97);
  works(b, lamps);
  b.bakeShade((_x, y) => Math.max(0, y - G), 3);
  // der Startplatz wird erst mit der Raumfahrt gebaut
  const cape = new Builder(98);
  const beacons: Lamp[] = [];
  complex(cape, beacons);
  cape.bakeShade((_x, y) => Math.max(0, y - G), 3);
  const mats = createShipMaterials({ bottom: 0x6b675d, bootTop: -60, frame: 6, tear: 1 });
  // am Tag brennt drinnen nur wenig Licht
  mats.uniforms.uPower.value = 0.22;
  const { material } = mats.halves[0];
  const solid = (from: Builder): Mesh => {
    const mesh = new Mesh(from.build(), material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  const shaded = (from: Builder): Builder => {
    from.bakeShade((_x, y) => Math.max(0, y - G), 3);
    return from;
  };
  const group = new Group();
  group.name = 'base';
  const ground = createGround();
  const forest = createForest(ground.tile, ground.free, heightAt);
  const main = solid(b);
  // was zum Jahr gehört
  const wartime = solid(shaded(early()));
  const modern = solid(shaded(late()));
  const rocket = new Group();
  rocket.add(solid(cape), solid(booster()));
  rocket.name = 'cape';
  rocket.visible = false;
  const flood = createLamps(lamps, mats.uniforms.uPower);
  const beams = createLamps(beacons, mats.uniforms.uPower);
  rocket.add(beams);
  // drehendes Radar auf dem Turm
  const dish = new Builder(3);
  radarBar(dish, 7);
  const radar = solid(dish);
  radar.position.set(96, G + 29.4, 12);
  // Lastwagen auf der Hauptstrasse
  const lorry = new Builder(4);
  truck(lorry, 0, 0, 0, 0);
  const wagon = solid(lorry);
  const jeep = new Builder(5);
  jeep.at({ s: 0.62 }, () => truck(jeep, 0, 0, 0, 0, 0x565d44));
  const car = solid(jeep);
  // Barkasse zieht im Hafen ihre Runden
  const launch = new Builder(6);
  tender(launch, 0, 0, 0, 13);
  const barge = solid(launch);
  const gulls = createGulls();
  // Ring um den Ort unter dem Zeiger
  const ring = new Mesh(new RingGeometry(0.955, 1, 96), new MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false, depthTest: false, fog: false, side: DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 2;
  group.add(ground.land, ground.shallows, forest.group, main, wartime, modern, rocket, flood, radar, wagon, car, barge, gulls.mesh, ring);

  // Schiff am Kai, U-Boot daneben, Flugzeug auf dem Vorfeld
  let ship: OwnShip | null = null;
  let fitted = '';
  const boat = createOwnBoat();
  boat.group.position.set(-20, 0, -83.6);
  boat.aim(0);
  group.add(boat.group);
  let jet: Jet | null = null;
  let parked = '';
  /** weitere Maschinen der Staffel: teilen sich die Formen, kosten fast nichts */
  const parkedJets: Jet[] = [];
  const wing = new Group();
  group.add(wing);
  const tug = { x: 0, z: 0, heading: 0, length: 13, beam: 4 };

  const camera = new PerspectiveCamera(30, 1, 30, 9000);
  const center = new Vector3(-10, 0, -6);
  const home = { far: 900 };
  /** 48° über dem Horizont, leicht von links */
  const LIFT = 0.84;
  const view = { x: center.x, z: center.z, far: 900, turn: 0 };
  let marked: PlaceId | null = null;
  let into: PlaceId | null = null;
  let glow = 0;
  let clock = 0;
  const v = new Vector3();
  const ray = new Ray();
  const hit = new Vector3();

  function pose(): void {
    const flat = Math.cos(LIFT) * view.far;
    camera.position.set(view.x + Math.sin(view.turn) * flat, Math.sin(LIFT) * view.far, view.z + Math.cos(view.turn) * flat);
    camera.lookAt(view.x, 0, view.z);
    camera.updateMatrixWorld();
  }

  /** vereinfachte Netze von Schiff und Flugzeugen: alte freigeben, neue merken */
  const shipShapes: BufferGeometry[] = [];
  const jetShapes: BufferGeometry[] = [];
  const coarse = (kept: BufferGeometry[], next: BufferGeometry[]) => { for (const g of kept.splice(0, Infinity, ...next)) g.dispose(); };
  const base: Base = {
    group,
    camera,
    center,
    reach: 460,
    tug,
    dress({ tier, look, refits, space, era }) {
      rocket.visible = space;
      wartime.visible = era < 2;
      modern.visible = era >= 2;
      boat.group.visible = era >= 2;
      const key = JSON.stringify(refits ?? {});
      if (!ship || key !== fitted) {
        if (ship) {
          group.remove(ship.group);
          ship.dispose();
        }
        fitted = key;
        ship = createOwnShip(refits);
        coarse(shipShapes, thinOut(ship.group, FAR));
        ship.group.position.set(-215, 0, -84);
        ship.aim(0);
        group.add(ship.group);
      }
      const now = `${tier} ${JSON.stringify(look)}`;
      if (now === parked) return;
      parked = now;
      if (jet) {
        group.remove(jet.group);
        jet.dispose();
      }
      jet = createJet(tier, look);
      const shapes = new Map<BufferGeometry, BufferGeometry>();
      thinOut(jet.group, FAR, shapes);
      jet.setThrottle(0, 0);
      jet.group.position.set(-114, G + 2.1, 116);
      jet.group.rotation.y = 2.2;
      group.add(jet.group);
      for (const j of parkedJets.splice(0)) j.dispose();
      for (const [x, z, turn] of [[-166, 113, 1.75], [-140, 113, 1.8], [-88, 113, 1.72], [-64, 113, 1.85]] as const) {
        const more = createJet(tier, look);
        more.setThrottle(0, 0);
        thinOut(more.group, FAR, shapes);
        more.group.position.set(x, G + 2.1, z);
        more.group.rotation.y = turn;
        wing.add(more.group);
        parkedJets.push(more);
      }
      coarse(jetShapes, [...shapes.values()]);
    },
    pick(x, y, width, height) {
      v.set((x / width) * 2 - 1, 1 - (y / height) * 2, 0.5).unproject(camera);
      ray.origin.copy(camera.position);
      ray.direction.copy(v.sub(camera.position).normalize());
      let best: PlaceId | null = null;
      let near = Infinity;
      for (const id of PLACES) {
        const s = SPOTS[id];
        const at = ray.intersectBox(s.box, hit);
        if (at) {
          const d = at.distanceTo(camera.position);
          if (d < near) [best, near] = [id, d];
        }
      }
      if (best) return best;
      // daneben getippt: zählt noch, wenn es im Kreis am Boden liegt
      const t = (G - ray.origin.y) / ray.direction.y;
      if (!(t > 0)) return null;
      hit.copy(ray.direction).multiplyScalar(t).add(ray.origin);
      let slack = 1;
      for (const id of PLACES) {
        const s = SPOTS[id];
        const d = Math.hypot(hit.x - s.ground.x, hit.z - s.ground.z) / s.r;
        if (d < slack) [best, slack] = [id, d];
      }
      return best;
    },
    where(id, width, height, out) {
      v.copy(SPOTS[id].tag).project(camera);
      out.x = (v.x * 0.5 + 0.5) * width;
      out.y = (0.5 - v.y * 0.5) * height;
      return v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    },
    point(id) { marked = id; },
    dive(id) { into = id; },
    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const tan = Math.tan((camera.fov * Math.PI) / 360);
      // die ganze Anlage muss ins Bild: 440 m nach beiden Seiten, 250 m nach vorn und hinten
      home.far = Math.max(366 / (tan * camera.aspect), (236 * Math.sin(LIFT)) / tan);
      if (!into) view.far = home.far;
      pose();
    },
    update(time, dt) {
      const step = Math.min(0.1, Math.max(0, dt));
      clock = time;
      const goal = into ?? marked;
      const s = goal ? SPOTS[goal] : null;
      // zum gezeigten Ort neigt sich die Kamera nur leicht; beim Hineingehen fliegt sie hin
      const pull = into ? 1 : 0.07;
      const k = 1 - Math.exp(-step / (into ? 0.16 : 0.3));
      // die Karte steht rechts, das Gebäude rückt darum etwas nach links
      view.x += ((s ? mix(center.x, s.ground.x, pull) + (into ? view.far * 0.1 : 0) : center.x) - view.x) * k;
      view.z += ((s ? mix(center.z, s.ground.z, pull) : center.z) - view.z) * k;
      view.far += ((into ? Math.max(270, s!.r * 4.4) : home.far * (s ? 0.97 : 1)) - view.far) * k;
      view.turn = Math.sin(time * 0.05) * 0.035;
      pose();
      glow += ((marked && !into ? 1 : 0) - glow) * (1 - Math.exp(-step / 0.12));
      const shown = marked ? SPOTS[marked] : null;
      if (shown) {
        ring.position.set(shown.ground.x, G + 0.6, shown.ground.z);
        ring.scale.setScalar(shown.r);
      }
      (ring.material as MeshBasicMaterial).opacity = glow * (0.5 + 0.12 * Math.sin(time * 3));
      ring.visible = glow > 0.01;
      radar.rotation.y = time * 1.1;
      // der Lastwagen fährt die Hauptstrasse hin und zurück
      const lap = (time * 9) % 680;
      const out = lap < 340;
      wagon.position.set(out ? -330 + lap : 10 - (lap - 340), G + 0.1, out ? -7 : -11);
      wagon.rotation.y = out ? 0 : Math.PI;
      // der Geländewagen dreht seine Runde zwischen Piste und Stab
      const [px, pz, turn] = along(RIDE, (time * 7) % RIDE_LONG);
      car.position.set(px, G + 0.1, pz);
      car.rotation.y = turn;
      const a = time * 0.05;
      tug.x = -130 + Math.cos(a) * 118;
      tug.z = -190 - Math.sin(a) * 42;
      tug.heading = Math.atan2(Math.cos(a) * 42, -Math.sin(a) * 118);
      barge.position.set(tug.x, 0.1 + Math.sin(time * 1.3) * 0.12, tug.z);
      barge.rotation.set(Math.sin(time * 0.9) * 0.03, tug.heading, Math.sin(time * 1.2) * 0.02);
      gulls.update(time);
      ground.update(time);
      ship?.update(time, step);
      if (boat.group.visible) boat.update(time, step);
      mats.uniforms.uTime.value = time;
    },
    dispose() {
      group.removeFromParent();
      for (const mesh of [main, wartime, modern, radar, wagon, car, barge, ring, gulls.mesh, ...rocket.children as Mesh[]]) mesh.geometry.dispose();
      ground.dispose();
      forest.dispose();
      (gulls.mesh.material as MeshBasicMaterial).dispose();
      (ring.material as MeshBasicMaterial).dispose();
      flood.geometry.dispose();
      ship?.dispose();
      boat.dispose();
      jet?.dispose();
      for (const j of parkedJets) j.dispose();
      coarse(shipShapes, []);
      coarse(jetShapes, []);
      mats.dispose();
    }
  };
  void clock;
  pose();
  return base;
}
