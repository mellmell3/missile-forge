/** Alles Feste im CIC in einem Netz: Wände, Spanten, Kabel, Rohre, Pulte. Masse in Metern, Blick nach -z. */
import type { BufferGeometry } from 'three';
import { Builder, clamp, type V3 } from '../models/ship-build.ts';

/** Raum: halbe Breite, Decke, Rückwand, Vorderkante */
export const ROOM = { x: 3.1, y: 2.36, back: -3, front: 2.6 } as const;
const WALL = 0x707b74;
const DARK = 0x3b4241;
const STEEL = 0x59625f;
const BLACK = 0x1a1d1d;
const CABLE = 0x202425;

/** Pult mit schräger Front; local z zeigt zum Betrachter */
export interface Desk { x: number; z: number; turn: number }
export const PLACE = {
  scope: { x: 0, z: -0.42, turn: 0 },
  chart: { x: -1.42, z: -0.28, turn: 0.2 },
  weapons: { x: 1.4, z: -0.3, turn: -0.24 },
  orders: { x: -2.22, z: -1.62, turn: 0.72 },
  log: { x: 2.2, z: -1.42, turn: -0.62 }
} as const satisfies Record<string, Desk>;

const screwRow = (b: Builder, points: readonly (readonly [number, number])[], z: number, r = 0.006) => {
  for (const [x, y] of points) b.cyl([x, y, z], [x, y, z + r * 0.55], r, r * 0.8, 7, 2);
};
/** Kippschalter, Drehknopf, Lampe */
const knob = (b: Builder, x: number, y: number, r = 0.016) => {
  b.paint(BLACK, { rough: 0.45, wear: 0.2 });
  b.cyl([x, y, 0], [x, y, r * 0.35], r * 1.25, r * 1.2, 16, 2);
  b.cyl([x, y, r * 0.35], [x, y, r * 1.5], r * 0.9, r * 0.78, 16, 2);
  b.paint(0xc9cec8, { rough: 0.5, wear: 0 });
  b.box(x, y + r * 0.1, r * 1.52, r * 0.16, r * 0.6, r * 0.06);
};
const toggle = (b: Builder, x: number, y: number, up = true) => {
  b.paint(0x8a9390, { rough: 0.3, metal: 0.9, wear: 0.2 });
  b.cyl([x, y, 0], [x, y, 0.006], 0.008, 0.007, 6, 2);
  b.cyl([x, y, 0.004], [x, y + (up ? 0.011 : -0.011), 0.026], 0.0028, 0.004, 8, 2);
};
const lamp = (b: Builder, x: number, y: number, color: number, glow: number, r = 0.008) => {
  b.paint(0x7d8683, { rough: 0.35, metal: 0.8, wear: 0.2 });
  b.cyl([x, y, 0], [x, y, 0.006], r * 1.45, r * 1.35, 12, 2);
  b.paint(color, { rough: 0.25, wear: 0, glow });
  b.ball([x, y, 0.006], r, r, r * 0.8, 10, 5, 0, 180);
};
/** Handapparat am Haken */
const handset = (b: Builder, x: number, y: number, z: number, turn = 0) => b.at({ x, y, z, ry: turn }, () => {
  b.paint(STEEL, { rough: 0.5, metal: 0.4 });
  b.soft(0, -0.05, 0.02, 0.09, 0.12, 0.04, 0.008);
  b.paint(BLACK, { rough: 0.42, wear: 0.2 });
  b.tube([[0, 0.085, 0.07], [0, 0.06, 0.088], [0, -0.06, 0.088], [0, -0.09, 0.07]], 0.013, 9, { caps: true });
  b.cyl([0, 0.095, 0.052], [0, 0.088, 0.082], 0.026, 0.022, 14);
  b.cyl([0, -0.1, 0.052], [0, -0.092, 0.082], 0.026, 0.022, 14);
  const cord: V3[] = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    cord.push([0.012 * Math.cos(i * 1.5) + 0.06 * Math.sin(t * Math.PI), -0.1 - 0.26 * Math.sin(t * Math.PI) + 0.05 * t, 0.05 + 0.012 * Math.sin(i * 1.5)]);
  }
  b.tube(cord, 0.0032, 5);
});
const stool = (b: Builder, x: number, z: number, turn = 0) => b.at({ x, z, ry: turn }, () => {
  b.paint(0x767f7b, { rough: 0.35, metal: 0.8 });
  b.cyl([0, 0, 0], [0, 0.03, 0], 0.17, 0.15, 24, 2);
  b.cyl([0, 0.03, 0], [0, 0.5, 0], 0.032, 0.028, 14);
  b.paint(0x171918, { rough: 0.5, wear: 0.4 });
  b.soft(0, 0.5, 0, 0.36, 0.075, 0.35, 0.034, 3);
  b.addShade([-0.17, 0.02, -0.17], [0.17, 0.56, 0.17]);
});

function shell(b: Builder): void {
  const { x, y, back, front } = ROOM;
  // Deck: dunkler Belag in Platten
  for (let i = 0; i < 9; i++) for (let k = 0; k < 8; k++) {
    const [w, d] = [(2 * x) / 9, (front - back) / 8];
    b.paint((i + k) % 2 ? 0x272d2b : 0x303735, { rough: 0.42, wear: 0.9 });
    const [x0, z0] = [-x + i * w, back + k * d];
    b.quad([x0, 0, z0 + d], [x0 + w, 0, z0 + d], [x0 + w, 0, z0], [x0, 0, z0], 2, 2);
  }
  b.paint(WALL, { rough: 0.55, wear: 0.6 });
  b.quad([-x, 0, back], [x, 0, back], [x, y, back], [-x, y, back], 30, 12);
  b.quad([-x, 0, front], [-x, 0, back], [-x, y, back], [-x, y, front], 26, 12);
  b.quad([x, 0, back], [x, 0, front], [x, y, front], [x, y, back], 26, 12);
  b.paint(0x59625e, { rough: 0.7, wear: 0.7 });
  b.quad([-x, y, back], [x, y, back], [x, y, front], [-x, y, front], 30, 26);
  // Sockel und Spanten
  b.paint(BLACK, { rough: 0.5 });
  b.box(0, 0, back + 0.012, 2 * x, 0.11, 0.024);
  b.paint(WALL, { rough: 0.5, wear: 0.7 });
  for (let i = 0; i <= 10; i++) {
    const px = -x + 0.05 + (i * (2 * x - 0.1)) / 10;
    b.box(px, 0.11, back + 0.05, 0.012, y - 0.11, 0.1);
    b.box(px, 0.11, back + 0.1, 0.07, y - 0.11, 0.01);
  }
  for (const side of [-1, 1]) for (let i = 0; i <= 8; i++) {
    const pz = back + 0.2 + i * 0.65;
    b.box(side * (x - 0.05), 0, pz, 0.1, y, 0.012);
    b.box(side * (x - 0.1), 0, pz, 0.01, y, 0.07);
  }
}

function overhead(b: Builder): void {
  const { x, y, back, front } = ROOM;
  // Deckenbalken in T-Form, quer
  b.paint(0x5e6763, { rough: 0.6, wear: 0.7 });
  for (let z = back + 0.35; z < front; z += 0.74) {
    b.box(0, y - 0.19, z, 2 * x, 0.19, 0.014, { bottom: true, shade: true });
    b.box(0, y - 0.2, z, 2 * x, 0.012, 0.1, { bottom: true });
  }
  // Lüftungskanal mit Gittern
  b.paint(0x737d79, { rough: 0.45, metal: 0.25, wear: 0.6 });
  b.soft(-0.95, y - 0.44, -0.2, 0.42, 0.24, 5.4, 0.02, 2);
  b.addShade([-1.16, y - 0.44, -2.9], [-0.74, y - 0.2, 2.5]);
  for (let z = -2.6; z < 2.4; z += 0.9) {
    b.box(-0.95, y - 0.45, z, 0.45, 0.26, 0.03, { bottom: true });
    b.paint(0x2a2f2e, { rough: 0.7 });
    for (let k = 0; k < 6; k++) b.box(-0.95, y - 0.446, z + 0.3 + k * 0.022, 0.26, 0.004, 0.009, { bottom: true });
    b.paint(0x737d79, { rough: 0.45, metal: 0.25, wear: 0.6 });
  }
  // Kabelbahn: Leiter mit dicken Bündeln
  for (const [cx, wide, count] of [[0.42, 0.44, 11], [2.2, 0.36, 9], [-2.2, 0.32, 8]] as const) {
    b.paint(0x7a847f, { rough: 0.5, metal: 0.4 });
    for (const s of [-1, 1]) b.box(cx + s * wide / 2, y - 0.33, -0.2, 0.012, 0.05, 5.5, { bottom: true });
    for (let z = -2.8; z < 2.5; z += 0.36) b.box(cx, y - 0.33, z, wide, 0.008, 0.028, { bottom: true });
    for (let i = 0; i < count; i++) {
      const px = cx - wide / 2 + 0.03 + (i * (wide - 0.06)) / (count - 1);
      const r = 0.009 + ((i * 7) % 5) * 0.0028;
      b.paint(i % 4 === 2 ? 0x4a5250 : CABLE, { rough: 0.62, wear: 0.4 });
      const path: V3[] = [];
      for (let k = 0; k <= 22; k++) path.push([px + Math.sin(k * 0.9 + i) * 0.006, y - 0.322 + r + (i % 3 === 0 ? r * 1.4 : 0) + Math.sin(k * 1.7 + i * 2) * 0.003, -2.95 + k * 0.25]);
      b.tube(path, r, 7);
    }
    b.addShade([cx - wide / 2, y - 0.33, -2.95], [cx + wide / 2, y - 0.28, 2.5]);
  }
  // Rohre längs und quer, mit Schellen und Schiebern
  const pipes: [number, number, number, number][] = [[-1.55, 0.3, 0.035, 0x6d7773], [-1.68, 0.3, 0.022, 0x6d7773], [1.18, 0.3, 0.045, 0x687270], [1.32, 0.29, 0.025, 0x7c7462], [1.42, 0.3, 0.018, 0x6d7773], [-2.75, 0.3, 0.04, 0x6d7773], [2.78, 0.36, 0.05, 0x687270]];
  for (const [px, down, r, color] of pipes) {
    b.paint(color, { rough: 0.45, metal: 0.15, wear: 0.6 });
    b.tube([[px, y - down, -2.98], [px, y - down, 2.5]], r, 14);
    for (let z = -2.4; z < 2.4; z += 1.2) b.cyl([px, y - down, z], [px, y - down, z + 0.045], r * 1.5, r * 1.5, 14);
  }
  b.paint(0x4d5552, { rough: 0.5, metal: 0.4 });
  b.at({ x: 1.18, y: y - 0.36, z: -1.1 }, () => {
    b.cyl([0, 0, 0], [0, -0.1, 0], 0.014, 0.014, 10);
    const wheel: V3[] = [];
    for (let i = 0; i < 24; i++) wheel.push([Math.cos((i / 24) * 6.283) * 0.062, -0.1, Math.sin((i / 24) * 6.283) * 0.062]);
    b.tube(wheel, 0.007, 7, { closed: true });
    for (let i = 0; i < 4; i++) b.cyl([0, -0.1, 0], [Math.cos(i * 1.571) * 0.06, -0.1, Math.sin(i * 1.571) * 0.06], 0.005, 0.005, 6);
  });
}

/** Wandkram: Kästen, Lautsprecher, Uhr, Handlampen, Hörer */
function walls(b: Builder): void {
  const z = ROOM.back + 0.1;
  const caseAt = (x: number, y: number, w: number, h: number, d: number, tone = STEEL) => {
    b.paint(tone, { rough: 0.5, wear: 0.5 });
    b.soft(x, y, z + d / 2, w, h, d, 0.012);
    b.addShade([x - w / 2, y, z], [x + w / 2, y + h, z + d]);
  };
  // Sicherungskasten, Verteiler, Steckfeld links unten und rechts
  caseAt(-2.75, 1.0, 0.36, 0.56, 0.13);
  caseAt(-2.35, 0.5, 0.3, 0.42, 0.12, DARK);
  caseAt(0.02, 0.5, 0.36, 0.5, 0.14);
  caseAt(0.02, 1.98, 0.3, 0.16, 0.12, DARK);
  // Leitungen von den Kästen zur Decke
  b.paint(CABLE, { rough: 0.6 });
  for (const [x, y] of [[-2.82, 1.56], [-2.75, 1.56], [-2.68, 1.56], [-2.42, 0.92], [-2.3, 0.92], [-0.06, 1.0], [0.02, 1.0], [0.1, 1.0]] as const) b.tube([[x, y, z + 0.06], [x, y + 0.3, z + 0.04], [x + 0.02, ROOM.y - 0.3, z + 0.05]], 0.013, 7);
  // Uhr in Messing, Zeiger sind eigene Teile
  b.paint(0x8c7a4c, { rough: 0.35, metal: 0.85, wear: 0.5 });
  b.at({ x: 0.02, y: 1.72, z }, () => {
    b.cyl([0, 0, 0], [0, 0, 0.05], 0.135, 0.13, 32, 2);
    const rim: V3[] = [];
    for (let i = 0; i < 40; i++) rim.push([Math.cos((i / 40) * 6.283) * 0.122, Math.sin((i / 40) * 6.283) * 0.122, 0.05]);
    b.tube(rim, 0.011, 8, { closed: true });
  });
  // Handlampen in ihren Haltern, Feuerlöscher
  for (const x of [-2.95, 2.0]) b.at({ x, y: 1.62, z }, () => {
    b.paint(0x5a6058, { rough: 0.5, wear: 0.7 });
    b.soft(0, -0.09, 0.07, 0.13, 0.13, 0.12, 0.018);
    b.cyl([0, 0.0, 0.13], [0, 0.0, 0.165], 0.052, 0.058, 20, 2);
    b.paint(0x141616, { rough: 0.1 });
    b.cyl([0, 0, 0.165], [0, 0, 0.167], 0.05, 0.05, 20, 2);
  });
  b.at({ x: 2.72, y: 0.55, z: ROOM.back + 0.75 }, () => {
    b.paint(0x6b2a22, { rough: 0.35, wear: 0.6 });
    b.cyl([0, 0, 0], [0, 0.44, 0], 0.07, 0.07, 20, 3);
    b.ball([0, 0.44, 0], 0.07, 0.05, 0.07, 18, 8, 90, 180);
    b.paint(BLACK, { rough: 0.5 });
    b.tube([[0, 0.5, 0], [-0.08, 0.5, 0.05], [-0.1, 0.3, 0.07], [-0.09, 0.08, 0.06]], 0.013, 8, { caps: true });
  });
  handset(b, 0.02, 1.3, z, 0);
  handset(b, 0.2, 1.3, z, 0);
  // Schott zum Raketenmagazin: gerundet, mit Vorreibern und Handrad
  b.at({ x: 2.46, y: 0, z: ROOM.back + 0.02 }, () => {
    const outline = (w: number, h0: number, h1: number, r: number): [number, number][] => {
      const p: [number, number][] = [];
      for (const [cx, cy, a] of [[w - r, h1 - r, 0], [-(w - r), h1 - r, 90], [-(w - r), h0 + r, 180], [w - r, h0 + r, 270]] as const) for (let i = 0; i <= 6; i++) p.push([cx + Math.cos(((a + i * 15) * Math.PI) / 180) * r, cy + Math.sin(((a + i * 15) * Math.PI) / 180) * r]);
      return p;
    };
    const slab = (o: [number, number][], z0: number, z1: number) => {
      b.fan(o.map(([x, y]): V3 => [x, y, z1]), [0, 0, 1]);
      b.surface([[...o, o[0]!].map(([x, y]): V3 => [x, y, z0]), [...o, o[0]!].map(([x, y]): V3 => [x, y, z1])]);
    };
    b.paint(0x5a6460, { rough: 0.5, wear: 0.7 });
    slab(outline(0.42, 0.18, 1.98, 0.17), 0, 0.09);
    b.paint(0x7b8680, { rough: 0.45, wear: 0.8 });
    slab(outline(0.35, 0.25, 1.91, 0.13), 0.09, 0.125);
    b.paint(0x2a2f2e, { rough: 0.6, metal: 0.3 });
    for (const [dx, dy, turn] of [[0.35, 0.55, 0.3], [0.35, 1.08, -0.2], [0.35, 1.6, 0.25], [-0.35, 0.55, 2.9], [-0.35, 1.08, 3.3], [-0.35, 1.6, 2.8]] as const) b.at({ x: dx, y: dy, z: 0.13, rz: turn }, () => {
      b.cyl([0, 0, 0], [0, 0, 0.035], 0.02, 0.018, 10);
      b.soft(-0.05, -0.012, 0.026, 0.13, 0.024, 0.016, 0.005);
    });
    b.paint(0x8f9994, { rough: 0.3, metal: 0.85 });
    const wheel: V3[] = [];
    for (let i = 0; i < 32; i++) wheel.push([Math.cos((i / 32) * 6.283) * 0.13, 1.08 + Math.sin((i / 32) * 6.283) * 0.13, 0.2]);
    b.tube(wheel, 0.011, 8, { closed: true });
    for (let i = 0; i < 3; i++) b.cyl([Math.cos(i * 1.047) * 0.13, 1.08 + Math.sin(i * 1.047) * 0.13, 0.2], [-Math.cos(i * 1.047) * 0.13, 1.08 - Math.sin(i * 1.047) * 0.13, 0.2], 0.007, 0.007, 6);
    b.cyl([0, 1.08, 0.12], [0, 1.08, 0.215], 0.022, 0.022, 12);
    b.addShade([-0.42, 0.18, 0], [0.42, 1.98, 0.13]);
  });
}

/** Rahmen einer Plexiglastafel, unten mit Füssen am Deck verschraubt */
function glassFrame(b: Builder, x: number, y: number, z: number, w: number, h: number): void {
  b.at({ x, y, z }, () => {
    b.paint(0x7a847f, { rough: 0.38, metal: 0.65, wear: 0.5 });
    const t = 0.036;
    for (const s of [-1, 1]) {
      b.soft(s * (w / 2 + t / 2), -h / 2 - t, 0, t, h + 2 * t, 0.045, 0.006);
      b.soft(0, s > 0 ? h / 2 : -h / 2 - t, 0, w, t, 0.045, 0.006);
      b.cyl([s * (w / 2 + t / 2), -y, 0], [s * (w / 2 + t / 2), -h / 2, 0], 0.018, 0.018, 12);
      b.cyl([s * (w / 2 + t / 2), h / 2, 0], [s * (w / 2 + t / 2), ROOM.y - y, 0], 0.018, 0.018, 12);
      b.cyl([s * (w / 2 + t / 2), -y, 0], [s * (w / 2 + t / 2), -y + 0.015, 0], 0.05, 0.05, 14, 2);
    }
    // Lichtleiste in der Kante
    b.paint(0xd8efe2, { rough: 0.4, wear: 0, glow: 0.55 });
    b.box(0, h / 2 - 0.006, 0, w, 0.006, 0.016, { bottom: true });
    b.box(0, -h / 2, 0, w, 0.006, 0.016);
    // Ablage mit Fettstiften und Lappen
    b.paint(0x59625f, { rough: 0.5, metal: 0.4 });
    b.box(0, -h / 2 - t - 0.02, 0.06, w * 0.7, 0.012, 0.08, { bottom: true });
    b.paint(0xd9b64a, { rough: 0.6 });
    for (const [px, turn] of [[-0.2, 0.2], [-0.05, -0.1], [0.14, 0.4]] as const) b.at({ x: px, y: -h / 2 - t - 0.002, z: 0.06, ry: turn }, () => b.cyl([-0.05, 0, 0], [0.05, 0, 0], 0.005, 0.005, 7));
    b.paint(0x8e8f84, { rough: 1 });
    b.soft(w * 0.27, -h / 2 - t - 0.008, 0.06, 0.12, 0.02, 0.06, 0.009);
  });
}

/** Radarpult: gerundeter Kasten, darauf die schräge Platte mit der Röhre */
export const SCOPE = { y: 1.03, tilt: 0.92, r: 0.3 } as const;
function scopeDesk(b: Builder): void {
  b.at({ x: PLACE.scope.x, z: PLACE.scope.z }, () => {
    b.paint(STEEL, { rough: 0.48, wear: 0.6 });
    b.soft(0, 0.05, -0.1, 0.92, 0.74, 0.62, 0.03, 3);
    b.addShade([-0.46, 0.05, -0.41], [0.46, 0.8, 0.21]);
    b.paint(BLACK, { rough: 0.6 });
    b.box(0, 0, -0.1, 0.84, 0.05, 0.54);
    // Lüftungsschlitze und Griffe
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) b.box(s * 0.24, 0.2 + i * 0.022, 0.212, 0.26, 0.009, 0.004);
    b.paint(0x98a29d, { rough: 0.3, metal: 0.9 });
    for (const s of [-1, 1]) b.tube([[s * 0.4, 0.58, 0.21], [s * 0.4, 0.58, 0.25], [s * 0.4, 0.46, 0.25], [s * 0.4, 0.46, 0.21]], 0.008, 8, { caps: true });
    b.at({ y: SCOPE.y, rx: -SCOPE.tilt }, () => {
      const plate = 0.07;
      b.paint(0x4b5452, { rough: 0.45, wear: 0.5 });
      b.soft(0, -0.4, -plate / 2 - 0.03, 0.94, 0.8, plate, 0.02, 3);
      b.addShade([-0.46, -0.38, -0.3], [0.46, 0.38, -0.03]);
      b.paint(0x424a49, { rough: 0.5 });
      b.soft(0, -0.33, -0.2, 0.84, 0.66, 0.26, 0.02);
      // Peilring: breiter, heller Rand mit Schrauben
      const R = SCOPE.r;
      const ring = (r0: number, r1: number, z0: number, z1: number, n = 96) => {
        const rows: V3[][] = [];
        for (const [r, z] of [[r0, z0], [r0 + 0.004, z1], [r1 - 0.006, z1], [r1, z0]] as const) rows.push(Array.from({ length: n + 1 }, (_, i): V3 => [Math.cos((i / n) * 6.28319) * r, Math.sin((i / n) * 6.28319) * r, z]));
        b.surface(rows.reverse());
      };
      b.paint(0x1c2020, { rough: 0.35, wear: 0.2 });
      ring(R - 0.002, R + 0.02, -0.02, 0.014);
      b.paint(0x8f9994, { rough: 0.36, metal: 0.55, wear: 0.4 });
      ring(R + 0.02, R + 0.075, -0.03, 0.01);
      b.paint(0x33393a, { rough: 0.35, metal: 0.8 });
      screwRow(b, Array.from({ length: 12 }, (_, i) => [Math.cos(i * 0.5236 + 0.26) * (R + 0.062), Math.sin(i * 0.5236 + 0.26) * (R + 0.062)] as const), 0.01, 0.0075);
      // Bedienfeld seitlich
      b.at({ z: 0.006 }, () => {
        for (const s of [-1, 1]) {
          for (let i = 0; i < 3; i++) knob(b, s * 0.425, 0.3 - i * 0.075, 0.017);
          for (let i = 0; i < 4; i++) toggle(b, s * (0.4 + 0.022 * (i % 2 ? 1 : 0) + 0.004), -0.14 - i * 0.05, i !== 2);
          lamp(b, s * 0.435, 0.36, s < 0 ? 0xd8b04a : 0x7fd6a0, 0.7);
        }
        screwRow(b, [[-0.455, 0.385], [0.455, 0.385], [-0.455, -0.385], [0.455, -0.385]], 0, 0.007);
      });
      // Handkurbeln und Abstützung unten
      b.paint(0x1b1e1e, { rough: 0.55 });
      b.soft(0, -0.44, 0.012, 0.9, 0.05, 0.06, 0.018, 3);
    });
    // Tasse auf dem Rand
    b.at({ x: 0.56, y: 0.0, z: 0.05 }, () => 0);
  });
  stool(b, 0.72, 0.62, 0.4);
}

/** Leuchttisch mit Seekarte */
export const TABLE = { y: 0.93, w: 1.02, h: 0.8, tilt: -Math.PI / 2 + 0.24 } as const;
function chartDesk(b: Builder): void {
  const { x, z, turn } = PLACE.chart;
  b.at({ x, z, ry: turn }, () => {
    b.paint(STEEL, { rough: 0.5, wear: 0.6 });
    b.soft(0, 0.06, -0.02, 1.08, 0.68, 0.72, 0.024, 3);
    b.addShade([-0.54, 0.06, -0.38], [0.54, 0.82, 0.34]);
    b.paint(BLACK, { rough: 0.6 });
    b.box(0, 0, -0.02, 1.0, 0.06, 0.64);
    b.paint(0x4b5452, { rough: 0.5 });
    for (let i = 0; i < 3; i++) {
      b.soft(0, 0.16 + i * 0.18, 0.345, 0.96, 0.155, 0.02, 0.006);
      b.paint(0x98a29d, { rough: 0.3, metal: 0.9 });
      b.tube([[-0.08, 0.24 + i * 0.18, 0.352], [-0.08, 0.24 + i * 0.18, 0.385], [0.08, 0.24 + i * 0.18, 0.385], [0.08, 0.24 + i * 0.18, 0.352]], 0.006, 7, { caps: true });
      b.paint(0x4b5452, { rough: 0.5 });
    }
    b.at({ y: TABLE.y, rx: TABLE.tilt }, () => {
      const [w, h, t] = [TABLE.w, TABLE.h, 0.05];
      b.paint(0x69736f, { rough: 0.42, metal: 0.3 });
      for (const s of [-1, 1]) {
        b.soft(s * (w / 2 + t / 2), -h / 2 - t, 0, t, h + 2 * t, 0.05, 0.01);
        b.soft(0, s > 0 ? h / 2 : -h / 2 - t, 0, w, t, 0.05, 0.01);
      }
      b.paint(DARK, { rough: 0.6 });
      b.box(0, -h / 2, -0.09, w, h, 0.06, { bottom: true });
      // Parallellineal, Zirkel und Bleistift
      b.paint(0x15181a, { rough: 0.35 });
      b.at({ x: -0.47, y: 0.02, z: 0.008, rz: 1.52 }, () => {
        b.soft(0, 0, 0, 0.34, 0.032, 0.006, 0.002);
        b.soft(0.03, 0.055, 0, 0.34, 0.032, 0.006, 0.002);
        b.paint(0xa08a50, { rough: 0.3, metal: 0.9 });
        for (const k of [-0.09, 0.11]) b.at({ x: k, y: 0.018, z: 0.006, rz: 1.1 }, () => b.box(0.02, 0, 0, 0.075, 0.01, 0.003));
      });
      b.paint(0xb0a064, { rough: 0.3, metal: 0.9 });
      b.at({ x: -0.36, y: -0.29, z: 0.008, rz: 0.9 }, () => {
        b.cyl([0, 0, 0.004], [0.13, 0.018, 0.004], 0.0045, 0.0015, 7);
        b.cyl([0, 0, 0.004], [0.13, -0.018, 0.004], 0.0045, 0.0015, 7);
        b.cyl([0, 0, 0], [0, 0, 0.012], 0.009, 0.009, 12);
      });
      b.paint(0xc29a36, { rough: 0.5 });
      b.cyl([-0.12, -0.34, 0.01], [0.04, -0.31, 0.01], 0.0042, 0.0042, 6);
    });
  });
}

/** Schräges Schaltpult für die Waffen; die Fläche selbst ist ein eigenes Bild */
export const FIRING = { y: 1.02, w: 0.96, h: 0.62, tilt: -0.86 } as const;
function weaponsDesk(b: Builder): void {
  const { x, z, turn } = PLACE.weapons;
  b.at({ x, z, ry: turn }, () => {
    b.paint(STEEL, { rough: 0.5, wear: 0.6 });
    b.soft(0, 0.05, -0.06, 1.08, 0.72, 0.6, 0.028, 3);
    b.addShade([-0.54, 0.05, -0.36], [0.54, 0.78, 0.24]);
    b.paint(BLACK, { rough: 0.6 });
    b.box(0, 0, -0.06, 1.0, 0.05, 0.52);
    for (let i = 0; i < 10; i++) b.box(0, 0.18 + i * 0.024, 0.242, 0.7, 0.01, 0.004);
    b.at({ y: FIRING.y, rx: FIRING.tilt }, () => {
      const [w, h] = [FIRING.w, FIRING.h];
      b.paint(0x4b5452, { rough: 0.45, wear: 0.5 });
      b.soft(0, -h / 2 - 0.05, -0.075, w + 0.12, h + 0.1, 0.12, 0.02, 3);
      b.addShade([-w / 2 - 0.05, -h / 2 - 0.04, -0.3], [w / 2 + 0.05, h / 2 + 0.04, -0.02]);
      b.paint(0x424a49, { rough: 0.5 });
      b.soft(0, -h / 2, -0.24, w, h, 0.24, 0.02);
      b.paint(0x33393a, { rough: 0.35, metal: 0.8 });
      screwRow(b, [[-0.52, 0.33], [0.52, 0.33], [-0.52, -0.33], [0.52, -0.33], [0, 0.335], [0, -0.335]], -0.015, 0.0075);
      b.paint(0x98a29d, { rough: 0.3, metal: 0.9 });
      for (const s of [-1, 1]) b.tube([[s * 0.512, -0.2, -0.02], [s * 0.512, -0.2, 0.03], [s * 0.512, 0.2, 0.03], [s * 0.512, 0.2, -0.02]], 0.008, 8, { caps: true });
    });
  });
  stool(b, 1.52, 0.66, -0.3);
}

/** Befehlstafel an einem Ausleger, darunter der Panzerschrank für die Forschung */
export const ORDERS = { y: 1.5, w: 1.42, h: 0.9 } as const;
export const SAFE = { y: 0.44, w: 0.66, h: 0.8 } as const;
function ordersWall(b: Builder): void {
  const { x, z, turn } = PLACE.orders;
  b.at({ x, z, ry: turn }, () => {
    const { y, w, h } = ORDERS;
    b.paint(0x2f3a34, { rough: 0.85, wear: 0.4 });
    b.soft(0, y - h / 2, -0.02, w, h, 0.03, 0.006);
    b.addShade([-w / 2, y - h / 2, -0.04], [w / 2, y + h / 2, -0.004]);
    b.paint(0x7a847f, { rough: 0.4, metal: 0.55, wear: 0.5 });
    for (const s of [-1, 1]) {
      b.soft(s * (w / 2 + 0.014), y - h / 2 - 0.028, -0.01, 0.028, h + 0.056, 0.05, 0.006);
      b.soft(0, s > 0 ? y + h / 2 : y - h / 2 - 0.028, -0.01, w, 0.028, 0.05, 0.006);
      b.cyl([s * 0.5, 0, -0.08], [s * 0.5, ROOM.y, -0.08], 0.024, 0.024, 12);
    }
    // Schild mit der Leuchte darüber
    b.paint(0x2a2f2e, { rough: 0.45 });
    b.soft(0, y + h / 2 + 0.09, 0.13, 0.66, 0.05, 0.09, 0.02, 3);
    b.paint(0xffe2b0, { rough: 0.5, wear: 0, glow: 1 });
    b.box(0, y + h / 2 + 0.086, 0.13, 0.6, 0.004, 0.05, { bottom: true });
    b.paint(0x2a2f2e, { rough: 0.45 });
    for (const s of [-1, 1]) b.tube([[s * 0.2, y + h / 2 + 0.03, 0], [s * 0.2, y + h / 2 + 0.13, 0.02], [s * 0.2, y + h / 2 + 0.13, 0.11]], 0.008, 7);
    // Panzerschrank
    b.paint(0x4c5653, { rough: 0.45, wear: 0.6 });
    b.soft(0.12, 0.02, 0.02, 0.72, 0.82, 0.5, 0.022, 3);
    b.addShade([-0.24, 0.02, -0.23], [0.48, 0.84, 0.27]);
    b.paint(0x5d6865, { rough: 0.42, wear: 0.6 });
    b.soft(0.12, 0.07, 0.272, 0.62, 0.72, 0.03, 0.01, 3);
    b.at({ x: 0.12, y: 0.5, z: 0.29 }, () => {
      b.paint(0x1b1e1e, { rough: 0.4 });
      b.cyl([0, 0, 0], [0, 0, 0.02], 0.062, 0.058, 32, 2);
      b.paint(0x98a29d, { rough: 0.25, metal: 0.9 });
      b.cyl([0, 0, 0.02], [0, 0, 0.045], 0.034, 0.03, 24, 2);
      for (let i = 0; i < 20; i++) b.at({ rz: (i * Math.PI) / 10 }, () => b.box(0, 0.045, 0.02, 0.002, i % 5 ? 0.007 : 0.012, 0.002));
      b.at({ x: 0.19 }, () => {
        b.cyl([0, 0, 0], [0, 0, 0.04], 0.018, 0.018, 14);
        b.tube([[0, 0.02, 0.04], [0, -0.13, 0.045]], 0.012, 10, { caps: true });
      });
      for (const s of [-1, 1]) b.cyl([-0.325, s * 0.24 - 0.05, -0.03], [-0.325, s * 0.24 + 0.05, -0.03], 0.014, 0.014, 10);
    });
  });
}

/** Schreibpult mit Fernschreiber */
export const PRINTER = { y: 1.17, w: 0.4, h: 0.5, tilt: -0.3 } as const;
function logDesk(b: Builder): void {
  const { x, z, turn } = PLACE.log;
  b.at({ x, z, ry: turn }, () => {
    b.paint(STEEL, { rough: 0.5, wear: 0.6 });
    b.soft(0, 0.68, -0.02, 1.1, 0.04, 0.66, 0.012);
    for (const s of [-1, 1]) b.soft(s * 0.4, 0.02, -0.02, 0.28, 0.66, 0.58, 0.016);
    b.addShade([-0.55, 0.02, -0.33], [0.55, 0.72, 0.3]);
    b.paint(0x98a29d, { rough: 0.3, metal: 0.9 });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box(s * 0.4, 0.16 + i * 0.2, 0.275, 0.1, 0.014, 0.02);
    b.at({ y: 0.72, z: -0.04 }, () => {
      // Gehäuse mit Haube, Walze, Tasten
      b.paint(0x5b6461, { rough: 0.4, wear: 0.5 });
      b.soft(0, 0, -0.06, 0.58, 0.2, 0.36, 0.035, 4);
      b.soft(0, 0.02, 0.16, 0.5, 0.09, 0.2, 0.025, 3, ([px, py, pz]) => [px, py - (pz > 0.16 ? (pz - 0.16) * 0.35 : 0), pz]);
      b.addShade([-0.29, 0, -0.24], [0.29, 0.2, 0.24]);
      b.paint(0x141717, { rough: 0.4 });
      b.cyl([-0.25, 0.215, -0.04], [0.25, 0.215, -0.04], 0.026, 0.026, 20);
      for (const s of [-1, 1]) b.cyl([s * 0.25, 0.215, -0.04], [s * 0.285, 0.215, -0.04], 0.034, 0.034, 18);
      b.paint(0xa9b0a6, { rough: 0.4, wear: 0.2 });
      for (let row = 0; row < 4; row++) for (let i = 0; i < 11 - (row === 3 ? 6 : row % 2); i++) b.cyl([-0.2 + i * 0.04 + row * 0.008 + (row === 3 ? 0.08 : 0), 0.105 - row * 0.012, 0.1 + row * 0.036], [-0.2 + i * 0.04 + row * 0.008 + (row === 3 ? 0.08 : 0), 0.12 - row * 0.012, 0.101 + row * 0.036], 0.0135, 0.012, 12, 2);
      // Papierrolle hinten
      b.paint(0xc9c3ac, { rough: 0.95, wear: 0.1 });
      b.cyl([-0.21, 0.13, -0.27], [0.21, 0.13, -0.27], 0.06, 0.06, 24);
    });
    // Kaffeetasse und Aschenbecher ohne Kippe
    b.at({ x: -0.42, y: 0.72, z: 0.17 }, () => {
      b.paint(0xc8c9be, { rough: 0.3, wear: 0.3 });
      b.cyl([0, 0, 0], [0, 0.095, 0], 0.037, 0.041, 24, 0);
      b.cyl([0, 0.0, 0], [0, 0.075, 0], 0.035, 0.037, 24, 0);
      b.tube([[0.038, 0.075, 0], [0.068, 0.07, 0], [0.068, 0.03, 0], [0.037, 0.022, 0]], 0.006, 8);
      b.paint(0x22150c, { rough: 0.12, wear: 0 });
      b.cyl([0, 0.07, 0], [0, 0.074, 0], 0.036, 0.0375, 20, 2);
    });
    b.paint(0x2c3432, { rough: 0.8 });
    b.soft(0.41, 0.72, 0.1, 0.18, 0.05, 0.25, 0.006);
    b.paint(0x3d3a30, { rough: 0.8 });
    b.at({ x: 0.41, y: 0.77, z: 0.1, ry: 0.2 }, () => b.soft(0, 0, 0, 0.17, 0.035, 0.24, 0.006));
  });
  stool(b, 1.86, -0.62, 0.2);
}

export const PLOT = { x: -0.93, y: 1.2, z: -2.08, w: 1.42, h: 1.42 } as const;
export const STATUS = { x: 0.98, y: 1.29, z: -2.08, w: 1.82, h: 1.244 } as const;

/** Lampen im Drahtkorb: Ort für Licht und Netz */
export const LAMPS: readonly V3[] = [[-0.52, 2.12, -1.0], [0.95, 2.12, 0.55], [-1.75, 2.12, 0.55], [1.75, 2.12, -1.9]];

/** Monitor der Brückenkamera: hängt an zwei Rohren von der Decke. Die Bildröhre selbst liegt als eigene Fläche davor. */
export const TV = { x: -0.07, y: 1.845, z: -1.32, w: 0.4, h: 0.3, tilt: 0.14 } as const;
function monitor(b: Builder): void {
  const { x, y, z, w, h, tilt } = TV;
  b.paint(STEEL, { rough: 0.45, metal: 0.4 });
  for (const s of [-1, 1]) {
    b.cyl([x + s * 0.27, y - 0.02, z - 0.16], [x + s * 0.27, ROOM.y, z - 0.16], 0.012, 0.012, 10);
    b.cyl([x + s * 0.235, y, z - 0.16], [x + s * 0.285, y, z - 0.16], 0.026, 0.026, 14, 2);
  }
  b.at({ x, y, z, rx: tilt }, () => {
    b.paint(0x4c5552, { rough: 0.5, wear: 0.6 });
    // Gehäuse, hinten schmaler
    b.soft(0, -h / 2 - 0.055, -0.2, w + 0.07, h + 0.1, 0.34, 0.018, 3, ([px, py, pz]) => {
      const k = Math.max(0, (-0.12 - pz) / 0.25);
      return [px * (1 - 0.34 * k), py * (1 - 0.3 * k), pz];
    });
    // Blende rund um die Röhre
    b.paint(BLACK, { rough: 0.4, wear: 0.4 });
    for (const s of [-1, 1]) {
      b.soft(s * (w / 2 + 0.013), -h / 2 - 0.05, -0.012, 0.036, h + 0.09, 0.05, 0.008);
      b.soft(0, s * (h / 2 + 0.02) - 0.018 - (s < 0 ? 0.01 : 0), -0.012, w + 0.06, s < 0 ? 0.05 : 0.036, 0.05, 0.008);
    }
    b.at({ z: 0.014 }, () => {
      for (const [i, px] of [-0.15, -0.1, 0.1, 0.15].entries()) knob(b, px, -h / 2 - 0.022, i % 3 ? 0.009 : 0.012);
      lamp(b, 0.045, -h / 2 - 0.022, 0xffa24a, 0.8, 0.005);
    });
    b.paint(BLACK, { rough: 0.5 });
    for (let i = 0; i < 6; i++) b.box(0, h / 2 + 0.043, -0.1 - i * 0.022, w * 0.6, 0.004, 0.008);
  });
  // Kabel zur Decke
  b.paint(CABLE, { rough: 0.7 });
  b.tube([[x + 0.08, y + 0.05, z - 0.3], [x + 0.1, y + 0.14, z - 0.42], [x + 0.12, y + 0.3, z - 0.4], [x + 0.12, ROOM.y, z - 0.38]], 0.01, 8);
}

/** Horchgerät zwischen den Glastafeln: schmaler Schrank, oben die Front mit den Papierschreibern (eigene Bilder) */
export const SONAR = { x: -0.09, y: 1.4, z: -1.55, w: 0.46, h: 0.3127, tilt: -0.14 } as const;
function sonarRack(b: Builder): void {
  const { x, y, z, w, h, tilt } = SONAR;
  b.at({ x, z }, () => {
    b.paint(STEEL, { rough: 0.5, wear: 0.6 });
    b.soft(0, 0.05, -0.12, w + 0.02, y - h / 2 - 0.07, 0.26, 0.022, 3);
    b.addShade([-w / 2, 0.05, -0.25], [w / 2, y - h / 2, 0.02]);
    b.paint(BLACK, { rough: 0.6 });
    b.box(0, 0, -0.12, w - 0.04, 0.05, 0.2);
    for (let i = 0; i < 8; i++) b.box(0, 0.42 + i * 0.024, 0.012, w * 0.6, 0.01, 0.004);
    b.at({ y, rx: tilt }, () => {
      b.paint(0x4b5452, { rough: 0.45, wear: 0.5 });
      b.soft(0, -h / 2 - 0.045, -0.11, w + 0.07, h + 0.09, 0.2, 0.018, 3);
      b.addShade([-w / 2 - 0.03, -h / 2 - 0.04, -0.21], [w / 2 + 0.03, h / 2 + 0.04, -0.02]);
      // Rahmen um die Front, davor zwei Griffe
      b.paint(0x33393a, { rough: 0.4, metal: 0.4, wear: 0.4 });
      for (const s of [-1, 1]) {
        b.soft(s * (w / 2 + 0.01), -h / 2 - 0.02, -0.002, 0.02, h + 0.04, 0.026, 0.005);
        b.soft(0, s * (h / 2 + 0.01) - 0.01, -0.002, w + 0.04, 0.02, 0.026, 0.005);
      }
      b.paint(0x98a29d, { rough: 0.3, metal: 0.9 });
      for (const s of [-1, 1]) b.tube([[s * 0.243, -0.09, -0.02], [s * 0.243, -0.09, 0.03], [s * 0.243, 0.09, 0.03], [s * 0.243, 0.09, -0.02]], 0.006, 8, { caps: true });
    });
    // Kopfhörer am Haken
    b.at({ x: w / 2 + 0.035, y: y - 0.3, z: -0.05, ry: 1.2 }, () => {
      b.paint(BLACK, { rough: 0.45, wear: 0.2 });
      b.tube(Array.from({ length: 13 }, (_, i): V3 => [Math.cos((i / 12) * Math.PI) * 0.07, Math.sin((i / 12) * Math.PI) * 0.085, 0]), 0.006, 8, { caps: true });
      for (const s of [-1, 1]) b.cyl([s * 0.075, -0.015, 0], [s * 0.05, -0.015, 0], 0.03, 0.026, 18, 2);
    });
  });
}

export function furniture(): BufferGeometry {
  const b = new Builder(5);
  shell(b);
  overhead(b);
  walls(b);
  glassFrame(b, PLOT.x, PLOT.y, PLOT.z, PLOT.w, PLOT.h);
  glassFrame(b, STATUS.x, STATUS.y, STATUS.z, STATUS.w, STATUS.h);
  scopeDesk(b);
  chartDesk(b);
  weaponsDesk(b);
  ordersWall(b);
  logDesk(b);
  monitor(b);
  sonarRack(b);
  for (const [x, y, z] of LAMPS) b.at({ x, y, z }, () => {
    b.paint(0x5a6460, { rough: 0.45, metal: 0.3 });
    b.cyl([0, 0.04, 0], [0, 0.24, 0], 0.014, 0.014, 8);
    b.cyl([0, 0.0, 0], [0, 0.06, 0], 0.075, 0.045, 20, 2);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283;
      const wire: V3[] = [0, 0.4, 0.8, 1.2, 1.571].map((t): V3 => [Math.cos(a) * 0.066 * Math.cos(t * 0.98), -0.02 - 0.085 * Math.sin(t), Math.sin(a) * 0.066 * Math.cos(t * 0.98)]);
      b.fine(() => b.tube(wire, 0.0028, 5));
    }
  });
  b.bakeShade((x, y, z) => clamp(Math.min(y, ROOM.y - y, ROOM.x - Math.abs(x), z - ROOM.back), 0, 9), 0.22);
  return b.build();
}
