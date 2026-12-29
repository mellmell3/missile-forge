/** Was auf der Basis vom Jahr abhängt: 1944 Zelte, Kisten, Flakstellungen und ein altes U-Boot; später Behälter, Raketen und Radarkuppel. */
import { G, RUN } from './base-ground.ts';
import { truck } from './land.ts';
import { Builder, mix, random, type V3 } from './ship-build.ts';
import { bollards, radarBar, radome, rail, STEEL, whip } from './ship-kit.ts';

const OLIVE = 0x4d5340;
const WOOD = 0x7d6748;
const SAND = 0x736a50;
const PAINTED = { rough: 0.6, metal: 0.1, wear: 0.75, rust: 0.3 } as const;

/** Ring aus Sandsäcken */
function bags(b: Builder, x: number, z: number, r: number, gap = 0.5): void {
  b.paint(SAND, { rough: 1, wear: 0.9 });
  const n = Math.round(r * 5);
  for (let row = 0; row < 3; row++) for (let i = 0; i < n; i++) {
    const a = ((i + row * 0.5) / n) * (Math.PI * 2 - gap) + gap / 2 + Math.PI / 2;
    b.at({ x: x + Math.cos(a) * (r - row * 0.08), y: G + row * 0.42, z: z + Math.sin(a) * (r - row * 0.08), ry: -a }, () => b.soft(0, 0, 0, 0.8, 0.46, 1.35, 0.2, 1));
  }
  b.addShade([x - r, G, z - r], [x + r, G + 1, z + r]);
}
/** Flakgeschütz mit zwei Rohren */
function flak(b: Builder, x: number, z: number, turn: number): void {
  bags(b, x, z, 6);
  b.at({ x, y: G, z, ry: turn }, () => {
    b.paint(0x4a4f45, STEEL).cyl([0, 0, 0], [0, 1.2, 0], 1.7, 1.2, 16);
    b.soft(0, 1.2, 0, 2.2, 1.5, 2.6, 0.2, 1);
    for (const s of [-0.45, 0.45]) b.cyl([0.8, 2.3, s], [6.2, 5.6, s], 0.16, 0.1, 8);
    b.paint(0x5a6052, PAINTED).box(1.2, 1.3, 0, 0.12, 2, 3.4);
  });
}
/** Kistenstapel, leicht verschoben */
function crates(b: Builder, x: number, z: number, nx: number, nz: number, seed: number): void {
  const rnd = random(seed);
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) for (let y = 0; y < 1 + Math.floor(rnd() * 2.6); y++) {
    b.paint(rnd() < 0.75 ? mixTone(WOOD, 0.8 + rnd() * 0.4) : OLIVE, { rough: 0.95, wear: 0.9, panel: 0.15 });
    b.at({ x: x + i * 2.7 + rnd() * 0.3, y: G + 0.22 + y * 1.35, z: z + k * 2.2 + rnd() * 0.3, ry: (rnd() - 0.5) * 0.14 }, () => b.box(0, 0, 0, 2.3, 1.3, 1.7));
  }
  b.addShade([x - 1, G, z - 1], [x + nx * 2.7, G + 2, z + nz * 2.2]);
}
const mixTone = (hex: number, k: number): number => [16, 8, 0].reduce((s, n) => s | (Math.min(255, Math.round(((hex >> n) & 255) * k)) << n), 0);
function barrels(b: Builder, x: number, z: number, n: number, seed: number): void {
  const rnd = random(seed);
  for (let i = 0; i < n; i++) {
    b.paint(rnd() < 0.6 ? OLIVE : rnd() < 0.5 ? 0x5d4a34 : 0x3c4448, { ...PAINTED, rust: 0.6 });
    const [px, pz] = [x + (i % 8) * 0.95 + rnd() * 0.2, z + Math.floor(i / 8) * 0.95 + rnd() * 0.2];
    b.cyl([px, G + 0.2, pz], [px, G + 1.15, pz], 0.38, 0.38, 10);
  }
}
/** Mannschaftszelt mit Pyramidendach */
function tent(b: Builder, x: number, z: number, tone: number): void {
  const [h, e, r] = [3.7, 1.5, 2.7];
  b.paint(tone, { rough: 1, wear: 0.8 });
  const c: V3[] = [[x - r, G + e, z + r], [x + r, G + e, z + r], [x + r, G + e, z - r], [x - r, G + e, z - r]];
  for (let i = 0; i < 4; i++) {
    const [p, q] = [c[i]!, c[(i + 1) % 4]!];
    b.quad([p[0], G, p[2]], [q[0], G, q[2]], q, p);
    b.quad(p, q, [mix(q[0], x, 0.96), G + h, mix(q[2], z, 0.96)], [mix(p[0], x, 0.96), G + h, mix(p[2], z, 0.96)]);
  }
  b.paint(0x1d1f1a, { rough: 1 }).box(x, G, z + r + 0.02, 1.1, 1.5, 0.05);
  b.addShade([x - r, G, z - r], [x + r, G + 1.6, z + r]);
}
/** U-Boot der Kriegszeit: schlanker Rumpf mit flachem Deck, offener Turm, Deckgeschütz */
function oldBoat(b: Builder, x: number, z: number): void {
  b.at({ x, z }, () => {
    const half = 47;
    const wide = (t: number) => 3.1 * Math.max(0, 1 - Math.abs(t) ** 2.6) ** 0.62;
    const deck = (t: number) => 1.9 + 1.1 * Math.max(0, t) ** 3;
    const rows = Array.from({ length: 41 }, (_, i) => {
      const t = 1 - (i / 40) * 2;
      return Array.from({ length: 13 }, (_, k): V3 => {
        const a = (k / 12) * Math.PI;
        const w = Math.max(0.04, wide(t));
        return [t * half, -2.2 + Math.sin(a) ** 0.7 * (deck(t) + 2.1), Math.cos(a) * w * (1 + 0.32 * Math.sin(a) * (1 - Math.sin(a)))];
      });
    });
    b.paint(0x4a5052, { rough: 0.6, wear: 0.9, panel: 0.8, rust: 0.35 }).surface(rows);
    b.paint(0x5b5344, { rough: 0.95, wear: 1, panel: 0.1 });
    for (let i = 0; i < 20; i++) {
      const [t0, t1] = [0.9 - i * 0.09, 0.9 - (i + 1) * 0.09];
      const [w0, w1] = [wide(t0) * 0.56, wide(t1) * 0.56];
      b.quad([t1 * half, deck(t1) + 0.06, w1], [t0 * half, deck(t0) + 0.06, w0], [t0 * half, deck(t0) + 0.06, -w0], [t1 * half, deck(t1) + 0.06, -w1]);
    }
    b.paint(0x454b4d, { rough: 0.6, wear: 0.9, panel: 0.6 }).soft(3, 1.9, 0, 9.5, 2.6, 2.5, 1, 3);
    b.soft(4, 4.4, 0, 6.4, 1.3, 2.7, 0.9, 2);
    rail(b, [[0.6, 4.6, 1.3], [-3, 4.6, 1.2], [-3, 4.6, -1.2], [0.6, 4.6, -1.3]], { h: 1, step: 1.2, wires: 2, r: 0.04 });
    b.paint(0x33393b, STEEL);
    for (const [px, h] of [[3.4, 5.6], [2.2, 6.6]] as const) b.cyl([px, 5, 0], [px, 5 + h * 0.7, 0], 0.14, 0.1, 8);
    b.at({ x: 1, y: 8.4 }, () => radarBar(b, 1.8));
    // Geschütz vor dem Turm
    b.cyl([13, 2, 0], [13, 3.1, 0], 0.7, 0.5, 12);
    b.cyl([12.4, 3.4, 0], [18.6, 3.9, 0], 0.2, 0.11, 10);
    b.box(12.8, 2.9, 0, 1.3, 0.8, 1);
    whip(b, -6, 2.2, 0, 7);
    // Netzabweiser
    b.paint(0x1d2022, STEEL).cyl([44, 3, 0], [6, 6, 0], 0.05, 0.05, 5);
    b.cyl([-43, 2, 0], [-1, 5.6, 0], 0.05, 0.05, 5);
    for (const k of [-34, -20, 24, 36]) bollards(b, k, 2.2, 1, 0.5);
  });
}
/** Windsack auf einem Mast */
function windsock(b: Builder, x: number, z: number): void {
  b.paint(0xb9bab4, STEEL).cyl([x, G, z], [x, G + 9, z], 0.16, 0.1, 8);
  for (let i = 0; i < 5; i++) {
    b.paint(i % 2 ? 0xcfcabb : 0xb5532c, { rough: 0.9 });
    b.cyl([x + i * 1.1, G + 8.7 - i * 0.22, z], [x + (i + 1) * 1.1, G + 8.7 - (i + 1) * 0.22, z], 0.72 - i * 0.09, 0.63 - i * 0.09, 12, 0);
  }
}

/** 1944 bis Anfang der Fünfzigerjahre */
export function early(): Builder {
  const b = new Builder(41);
  crates(b, -178, -55, 9, 3, 3);
  crates(b, -120, -53, 5, 2, 4);
  crates(b, -84, -55, 6, 3, 5);
  barrels(b, -146, -51, 26, 6);
  barrels(b, -62, -50, 14, 7);
  truck(b, -132, G + 0.2, -54, 0.1);
  truck(b, -50, G + 0.2, -55, 3);
  flak(b, 108, -52, 1.2);
  flak(b, 152, -52, 1.9);
  flak(b, -290, 150, 2.4);
  truck(b, 130, G, -40, 0.2);
  // Zeltlager neben den Baracken
  const rnd = random(8);
  for (let i = 0; i < 12; i++) tent(b, 272 + (i % 4) * 15 + rnd(), 34 + Math.floor(i / 4) * 17 + rnd(), mixTone(0x5f6146, 0.8 + rnd() * 0.3));
  oldBoat(b, -14, -85);
  windsock(b, -28, RUN - 26);
  return b;
}

/** ab Mitte der Fünfzigerjahre */
export function late(): Builder {
  const b = new Builder(43);
  const rnd = random(17);
  const paints = [0x6d3a30, 0x52594f, 0x4c5b66, 0x8b887c, 0x7a6a3c];
  for (let i = 0; i < 21; i++) {
    b.paint(paints[Math.floor(rnd() * paints.length)]!, { ...PAINTED, panel: 0.25, rust: 0.45, wear: 1 }).box(-176 + (i % 7) * 7.2, G + 0.2 + (i > 6 && rnd() > 0.35 ? 2.65 : 0), -52 - Math.floor(i / 7) * 2.7, 6.1, 2.6, 2.44, { bottom: true });
  }
  crates(b, -84, -54, 4, 2, 5);
  barrels(b, -62, -50, 14, 7);
  // zwei Stellungen hinter Erdwällen, die Raketen zeigen aufs Meer
  for (const x of [108, 152]) {
    b.paint(0x57503c, { rough: 1, wear: 1 });
    b.soft(x, G - 0.4, -62, 26, 3.6, 5, 1.6, 2);
    for (const e of [-1, 1]) b.soft(x + e * 12, G - 0.4, -50, 5, 3.4, 22, 1.6, 2);
    truck(b, x, G, -46, Math.PI / 2);
    b.paint(0x555c5f, STEEL).cyl([x, G + 1.2, -44], [x, G + 5.4, -56], 0.3, 0.3, 6);
    b.paint(0xa9aca6, { rough: 0.4, metal: 0.4 }).cyl([x, G + 1.9, -43.6], [x, G + 5.6, -54.6], 0.55, 0.55, 12);
    b.cyl([x, G + 5.6, -54.6], [x, G + 6.3, -56.7], 0.55, 0.05, 12);
  }
  truck(b, 130, G, -40, 0.2);
  b.paint(0x555c5f, STEEL).cyl([129, G + 3.3, -40], [129, G + 6, -40], 0.2, 0.2, 6);
  b.at({ x: 129, y: G + 6.2, z: -40, ry: 0.6 }, () => radarBar(b, 4.4));
  // Labor: Kuppel und Schüssel
  radome(b, 184, G + 9, 18, 6.5);
  b.paint(0xb4b8b6, { rough: 0.5, metal: 0.2, wear: 0.5 }).cyl([174, G, 30], [174, G + 4, 30], 0.8, 0.6, 10);
  b.at({ x: 174, y: G + 4.6, z: 30, rx: 0.45, rz: -0.3 }, () => {
    b.cyl([0, 0, 0], [0, 1.7, 0], 0.6, 4.4, 24, 0);
    b.paint(0xc9ccc8, { rough: 0.6, wear: 0.4 }).cyl([0, 1.5, 0], [0, 1.72, 0], 4.2, 4.2, 24);
    b.paint(0x555c5f, STEEL);
    for (const k of [0, 2.1, 4.2]) b.cyl([Math.cos(k) * 4, 1.7, Math.sin(k) * 4], [0, 4.6, 0], 0.09, 0.09, 5);
    b.cyl([0, 4.2, 0], [0, 5, 0], 0.4, 0.4, 8);
  });
  windsock(b, -28, RUN - 26);
  return b;
}
