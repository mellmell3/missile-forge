/** Hölzerne Pinasse (7 m) und Torpedoboot (15 m) der Kriegsjahre: werden aus nächster Nähe gesehen, darum runde, feine Teile. */
import type { Dress } from '../core/dress.ts';
import { Builder, mix, smooth, type V3 } from './ship-build.ts';
import { Hull, taper, tuck } from './ship-hull.ts';
import { bollards, rail, ring, rope, staff, strake, vent, whip } from './ship-kit.ts';
import { GREEN, RED, WHITE, type ShipModel } from './ship-types.ts';

const WOOD = { rough: 0.72, wear: 0.9 } as const;
const STEEL = { rough: 0.45, metal: 0.55, wear: 0.6 } as const;

/** Maschinengewehr auf Dreibein oder Säule, Lauf nach +X. twin = zwei Rohre */
function machineGun(b: Builder, x: number, y: number, z: number, high: number, twin: boolean): void {
  b.whole(() => b.at({ x, y, z }, () => {
    b.paint(0x2e3335, STEEL).cyl([0, 0, 0], [0, high, 0], 0.07, 0.045, 12);
    b.cyl([0, 0, 0], [0, 0.05, 0], 0.2, 0.18, 14);
    for (const s of twin ? [-0.09, 0.09] : [0]) {
      b.paint(0x1b1e20, STEEL).box(0.02, high - 0.02, s, 0.62, 0.15, 0.085);
      b.cyl([0.3, high + 0.06, s], [0.98, high + 0.1, s], 0.036, 0.036, 12);
      b.cyl([0.95, high + 0.1, s], [1.32, high + 0.125, s], 0.017, 0.015, 9);
      b.paint(0x4c5340, { rough: 0.7, wear: 0.7 }).box(0.04, high - 0.1, s + (s < 0 ? -0.14 : 0.14), 0.26, 0.24, 0.16);
    }
    b.paint(0x1b1e20, STEEL);
    b.both(() => b.tube([[-0.28, high + 0.04, 0.03], [-0.44, high + 0.02, 0.09], [-0.46, high + 0.12, 0.09]], 0.016, 7, {}));
    b.cyl([0.2, high + 0.13, 0], [0.2, high + 0.26, 0], 0.01, 0.01, 6);
    b.at({ x: 0.2, y: high + 0.3, z: 0, ry: Math.PI / 2 }, () => ring(b, [0, 0, 0], 0.055, 0.007, 0x1b1e20, 14, 5));
  }));
}

export function dinghy(dress?: Dress): ShipModel {
  const b = new Builder(11);
  const sheer = (s: number): number => 0.7 + 0.42 * smooth(0.35, 1, s) ** 1.5 + 0.1 * smooth(0.3, 0, s);
  const wide = (s: number): number => 1.36 * taper(0.42, 2.1)(s) * tuck(0.8, 0.35)(s);
  const sole = (s: number): number => 0.14 + 0.24 * smooth(0.7, 0.98, s);
  const hull = new Hull({
    length: 7, stations: 44,
    nodes: [
      { y: (s) => -0.5 + 0.1 * smooth(0.25, 0, s) + 0.66 * smooth(0.6, 1, s) ** 1.9, w: () => 0.03 },
      { y: (s) => mix(-0.5 + 0.1 * smooth(0.25, 0, s) + 0.66 * smooth(0.6, 1, s) ** 1.9, sheer(s), 0.45), w: (s) => 0.9 * wide(s), rows: 8, curve: (t) => Math.sin(t * Math.PI * 0.5) ** 0.8 },
      { y: sheer, w: wide, rows: 7, curve: (t) => t ** 0.8 }
    ],
    stem: (y) => -0.62 * (1 - Math.min(1, Math.max(0, (y + 0.4) / 1.3))) ** 1.4,
    stern: (y) => 0.05 + 0.1 * Math.max(0, 0.6 - y),
    decks: [
      { s0: 0, s1: 0.8, y: sole, edge: 0.05, cells: 8 },
      { s0: 0.8, s1: 1, y: (s) => sheer(s) - 0.06, edge: 0.03, cells: 5, paint: () => b.paint(0x6b675b, WOOD) }
    ]
  });
  const planks = (): unknown => b.paint(0x5f676a, { rough: 0.6, wear: 1, kind: 1 });
  hull.build(b, {
    side: planks, inner: () => b.paint(0x7a6246, WOOD), cap: () => b.paint(0x8a7150, WOOD), deck: () => b.paint(0x5d503e, WOOD)
  });
  const topAt = (x: number): number => sheer(hull.station(x, 0.7));
  const halfAt = (x: number, y: number): number => hull.half(hull.station(x, y), y);
  // Klinkerplanken: jede Kante wirft eine Linie
  b.paint(0x596164, { rough: 0.65, wear: 1 });
  for (let k = 1; k < 8; k++) {
    const y = (s: number): number => mix(-0.36 + 0.62 * smooth(0.6, 1, s) ** 1.9, sheer(s), k / 8);
    strake(b, hull, y, 0.014, 0.0, 0.985, 44, 5);
  }
  b.paint(0x8a7150, WOOD);
  strake(b, hull, (s) => sheer(s) - 0.035, 0.04, 0, 0.995, 48, 8);
  // Kiel, Vorsteven, Ruder
  b.whole(() => {
    b.paint(0x4b4337, WOOD).box(3.41, 0.82, 0, 0.1, 0.4, 0.09);
    b.box(-3.5, -0.4, 0, 0.09, 1.05, 0.05);
    b.cyl([-3.5, 0.66, 0], [-2.7, 0.86, 0.05], 0.026, 0.02, 8);
    b.paint(0x2e3335, STEEL).box(-3.46, 0.1, 0, 0.14, 0.05, 0.08);
  });
  // Spanten und Bodenbretter
  b.both(() => {
    b.paint(0x6b563d, WOOD);
    for (let x = -3.05; x < 1.9; x += 0.42) {
      const rib: V3[] = [0.16, 0.34, 0.52, topAt(x) - 0.05].map((y): V3 => [x, y, halfAt(x, y) - 0.065]);
      b.tube(rib, 0.022, 6, {});
    }
    // Bank rundum
    b.paint(0x836c4c, WOOD);
    const bench = (y: number, w: number): V3[] => Array.from({ length: 12 }, (_, i): V3 => { const x = mix(-3.1, 1.5, i / 11); return [x, y, halfAt(x, 0.5) - w]; });
    b.surface([bench(0.47, 0.07), bench(0.47, 0.42)], { uv: (p) => [p[0], p[2]] });
    b.surface([bench(0.47, 0.42), bench(0.42, 0.42)]);
  });
  for (const x of [-2.55, -0.4, 1.35]) b.paint(0x836c4c, WOOD).box(x, 0.46, 0, 0.26, 0.045, 2 * halfAt(x, 0.5) - 0.12, { bottom: true });
  // Motorkasten mit Auspuff und Lüfter
  b.whole(() => {
    b.paint(0x5d6467, { rough: 0.6, wear: 0.9 }).soft(-1.45, 0.14, 0, 1.15, 0.72, 0.74, 0.05, 2);
    b.paint(0x4d5457, { rough: 0.6, wear: 0.9 }).box(-1.45, 0.86, 0, 1.22, 0.05, 0.8);
    b.paint(0x2e3335, STEEL).box(-1.45, 0.91, 0, 0.5, 0.03, 0.06);
    for (let i = 0; i < 5; i++) b.box(-0.87, 0.36 + i * 0.075, 0, 0.02, 0.03, 0.42);
    b.paint(0x4a3a30, { rough: 0.8, wear: 1, rust: 0.7 }).tube([[-1.85, 0.9, 0.22], [-1.85, 1.35, 0.22], [-1.93, 1.5, 0.22]], 0.045, 10, {});
  });
  b.addShade([-2.05, 0.14, -0.4], [-0.85, 0.9, 0.4]);
  // Steuerstand: Rad an einer Säule, Windschutz
  b.whole(() => {
    b.paint(0x7a6246, WOOD).soft(-0.32, 0.14, 0.0, 0.3, 0.86, 0.5, 0.04, 2);
    b.at({ x: -0.5, y: 0.98, z: 0, ry: -Math.PI / 2, rx: -0.3 }, () => {
      ring(b, [0, 0, 0], 0.2, 0.017, 0x4e3a26, 22, 7);
      b.paint(0x4e3a26, WOOD);
      for (let i = 0; i < 6; i++) b.cyl([0, 0, 0], [Math.cos(i * 1.047) * 0.26, Math.sin(i * 1.047) * 0.26, 0], 0.011, 0.013, 6);
    });
    b.paint(0x9b8240, { rough: 0.3, metal: 0.7 }).cyl([-0.24, 1.0, 0.1], [-0.24, 1.07, 0.1], 0.07, 0.07, 14);
    b.paint(0x5d6467, { rough: 0.5, wear: 0.7 });
    b.both(() => b.cyl([0.05, 0.5, 0.86], [-0.08, 1.52, 0.8], 0.022, 0.02, 8));
    b.tube([[-0.08, 1.52, -0.8], [-0.08, 1.53, 0], [-0.08, 1.52, 0.8]], 0.022, 8, {});
    b.glass().quad([0.0, 1.0, 0.8], [0.0, 1.0, -0.8], [-0.075, 1.5, -0.78], [-0.075, 1.5, 0.78]);
  });
  // Plane über Kisten im Vorschiff
  const heap = (x: number, z: number): number => {
    const e = Math.max(0, 1 - (Math.abs(x - 0.95) / 0.72) ** 3.4) * Math.max(0, 1 - (Math.abs(z) / 0.74) ** 3.4);
    return 0.5 + 0.44 * e ** 0.4 * (0.9 + 0.08 * Math.sin(x * 5.1 + z * 3) + 0.06 * Math.sin(z * 9 - x * 4));
  };
  // … oder das Geschütz
  if (!dress?.gun) {
  b.paint(0x5b5f49, { rough: 0.92, wear: 0.9 });
  b.surface(Array.from({ length: 19 }, (_, j) => Array.from({ length: 21 }, (_, i): V3 => {
    const [x, z] = [mix(0.24, 1.66, i / 20), mix(0.74, -0.74, j / 18)];
    return [x, heap(x, z), z];
  })), { uv: (p) => [p[0], p[2]] });
  b.addShade([0.3, 0.14, -0.7], [1.6, 0.95, 0.7]);
  b.paint(0xa39a7c, { rough: 0.9 });
  for (const x of [0.65, 1.25]) b.tube(Array.from({ length: 15 }, (_, i): V3 => { const z = mix(0.74, -0.74, i / 14); return [x, heap(x, z) + 0.008, z]; }), 0.013, 5, {});
  }
  // Kanister, Tauwerk, Riemen, Rettungsring
  b.paint(0x4c5340, { rough: 0.6, wear: 0.9 });
  for (const [x, z] of [[-2.75, 0.52], [-2.75, 0.72], [-2.5, -0.62]] as const) b.soft(x, 0.5, z, 0.32, 0.42, 0.16, 0.035, 2);
  for (let k = 0; k < 3; k++) b.at({ x: 2.42, y: topAt(2.4) - 0.02 + k * 0.045, z: 0.1, rx: Math.PI / 2 }, () => ring(b, [0, 0, 0], 0.17 - k * 0.012, 0.025, 0x9a8f70, 20, 6));
  b.paint(0x8a7150, WOOD).cyl([-2.2, 0.56, -0.98], [1.3, 0.6, -0.92], 0.026, 0.022, 8);
  b.cyl([-1.9, 0.6, -0.92], [1.6, 0.62, -0.84], 0.026, 0.022, 8);
  // Poller, Ankertau, MG auf dem Vordeck
  b.whole(() => {
    b.paint(0x4b4337, WOOD).box(2.86, topAt(2.86) - 0.06, 0, 0.12, 0.3, 0.12);
    b.paint(0x2e3335, STEEL).cyl([2.86, topAt(2.86) + 0.12, -0.16], [2.86, topAt(2.86) + 0.12, 0.16], 0.02, 0.02, 8);
  });
  if (!dress) machineGun(b, 2.1, topAt(2.1) - 0.06, 0, 0.72, false);
  // Mast mit Laterne, Stander
  b.whole(() => {
    b.paint(0x8a7150, WOOD).cyl([-0.95, 0.9, -0.3], [-0.95, 2.5, -0.3], 0.03, 0.02, 9);
    b.paint(0xc9ccc8, { rough: 0.35 }).cyl([-0.95, 2.5, -0.3], [-0.95, 2.6, -0.3], 0.035, 0.035, 10);
  });
  rope(b, [-0.95, 2.45, -0.3], [3.2, topAt(3.2) + 0.05, 0], 0.12, 0.008);
  rope(b, [-0.95, 2.45, -0.3], [-3.35, topAt(-3.35), 0], 0.1, 0.008);

  b.addHit([-3.6, -0.5, -1.4], [1.6, 0.8, 1.4]);
  b.addHit([1.6, -0.5, -1.0], [3.5, 1.1, 1.0]);
  b.addHit([-2.7, 0.7, -0.8], [0.1, 1.5, 0.8]);
  return {
    build: b, hull, floor: 0.4, skin: 0x5b4b36, shade: 0.16,
    look: { bottom: 0x4a2a22, bootTop: 0.02, frame: 0.35, tear: 0.17 },
    lamps: [{ x: -0.95, y: 2.62, z: -0.3, color: WHITE, size: 0.5 }, { x: 2.6, y: 1.12, z: 0.35, color: GREEN, size: 0.22 }, { x: 2.6, y: 1.12, z: -0.35, color: RED, size: 0.22 }],
    trim: { angle: 0.03, pivot: -2.4, lift: 0.04 }
  };
}

/** ohne Flagge des Gegners ein ziviles Motorboot: gleiche Schale, keine Waffen */
export function speedboat(dress?: Dress): ShipModel {
  const war = !dress || dress.gun === 'open';
  const b = new Builder(12);
  const sheer = (s: number): number => 1.16 + 0.62 * smooth(0.28, 1, s) ** 1.35;
  const wide = (s: number): number => 2.08 * taper(0.45, 2.3)(s) * tuck(0.86, 0.4)(s);
  const chine = (s: number): number => 0.04 + 0.92 * smooth(0.42, 1, s) ** 1.55;
  const hull = new Hull({
    length: 15, stations: 64,
    nodes: [
      { y: (s) => -0.72 + 1.05 * smooth(0.55, 1, s) ** 2, w: () => 0.02 },
      { y: chine, w: (s) => 1.74 * taper(0.42, 1.75)(s) * tuck(0.92, 0.3)(s), rows: 7, crease: true, curve: (t) => t ** 0.95 },
      { y: (s) => sheer(s) - 0.12, w: wide, rows: 8, curve: (t, s) => t ** (0.8 + 0.75 * smooth(0.5, 1, s)), crease: true },
      { y: sheer, w: (s) => Math.max(0, wide(s) - 0.05 * Math.min(1, (1 - s) * 12)), rows: 1 }
    ],
    stem: (y) => -1.9 * (1 - Math.min(1, Math.max(0, (y + 0.7) / 2.5))) ** 1.5,
    stern: (y) => 0.12 * Math.max(0, y),
    decks: [{ s0: 0, s1: 1, y: sheer, cells: 12, edge: 0.01 }]
  });
  const paintHull = { rough: 0.55, wear: 1, kind: 1 } as const;
  const house = { rough: 0.6, wear: 0.9 } as const;
  const HULL = war ? 0x66727a : 0x9b9b8f;
  const HOUSE = war ? 0x707b81 : 0x7a5f40;
  hull.build(b, { side: () => b.paint(HULL, paintHull), deck: () => b.paint(0x474e50, { rough: 0.85, wear: 1 }) });
  const top = (x: number): number => sheer(hull.station(x, 1.4));
  const edge = (x: number, y = 1.2): number => hull.half(hull.station(x, y), y);
  // Scheuerleisten: Deckskante und Kimm; Doppelleiste mittschiffs
  b.paint(0x4d585e, { rough: 0.6, wear: 1 });
  strake(b, hull, (s) => sheer(s) - 0.1, 0.05, 0, 0.992, 56, 8);
  strake(b, hull, (s) => chine(s) + 0.02, 0.035, 0, 0.985, 56, 7);
  strake(b, hull, (s) => mix(chine(s), sheer(s), 0.52), 0.03, 0.02, 0.62, 40, 7);
  // Decksnähte und Trittleiste aus Holz
  b.paint(0x3f4648, { rough: 0.9, wear: 0.9 });
  for (const z of [-0.9, -0.45, 0, 0.45, 0.9]) b.tube(Array.from({ length: 10 }, (_, i): V3 => { const x = mix(2.2, 6.2 - Math.abs(z) * 1.6, i / 9); return [x, top(x) + 0.004, z * mix(1, 0.62, i / 9)]; }), 0.012, 4, { thin: true });

  // ── Aufbau: niedriges Ruderhaus, dahinter die offene Brücke ──
  const base = (x: number): number => top(x) - 0.03;
  const outline = (x0: number, x1: number, w: number, round: number): readonly (readonly [number, number])[] => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 20; i++) {
      const a = mix(-1, 1, i / 20);
      const k = Math.abs(a);
      const front = 0.5;
      const x = k > front ? mix(x1 - round, x0, (k - front) / (1 - front)) : x1 - round * (1 - Math.cos((k / front) * Math.PI * 0.5));
      pts.push([x, -Math.sign(a) * (k > front ? w : w * Math.sin((k / front) * Math.PI * 0.5) ** 0.75)]);
    }
    return pts;
  };
  const level = (o: readonly (readonly [number, number])[], y: number | ((x: number) => number)): V3[] => o.map(([x, z]): V3 => [x, typeof y === 'number' ? y : y(x), z]);
  // Kajütdach vorn, flach
  b.paint(HOUSE, house);
  const trunk = outline(1.0, 3.5, 1.02, 1.0);
  b.surface([level(trunk, base), level(outline(1.0, 3.45, 0.99, 1.0), 1.86)]);
  b.surface([level(outline(1.0, 3.45, 0.99, 1.0), 1.86), level(outline(1.0, 3.3, 0.85, 0.95), 1.91), level(outline(1.0, 2.2, 0.02, 0.4), 1.93)]);
  // Bullaugen in der Kajüte
  b.both(() => { for (const x of [1.35, 1.95, 2.5]) b.at({ x, y: 1.66, z: x > 2.3 ? 0.99 : 1.02 }, () => { ring(b, [0, 0, 0.004], 0.095, 0.02, 0x8d8a63, 18, 6); b.glass().quad([-0.07, -0.07, 0.008], [0.07, -0.07, 0.008], [0.07, 0.07, 0.008], [-0.07, 0.07, 0.008]); }); });
  // Ruderhaus mit Fensterband
  const lower = outline(-0.75, 1.25, 1.12, 0.62);
  const upper = outline(-0.75, 1.02, 1.04, 0.6);
  b.paint(HOUSE, house).surface([level(lower, base), level(lower, 2.08)]);
  b.glass().surface([level(outline(-0.75, 1.235, 1.11, 0.62), 2.08), level(upper, 2.44)]);
  b.paint(HOUSE, house);
  for (const i of [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20]) b.tube([[lower[i]![0], 2.06, lower[i]![1]], [upper[i]![0], 2.46, upper[i]![1]]], 0.034, 7, {});
  b.surface([level(outline(-0.78, 1.2, 1.12, 0.62), 2.43), level(outline(-0.78, 1.22, 1.14, 0.62), 2.47), level(outline(-0.78, 1.18, 1.11, 0.62), 2.52), level(outline(-0.78, 0.9, 0.7, 0.5), 2.56), level(outline(-0.78, 0.2, 0.02, 0.2), 2.57)]);
  b.addShade([-0.75, 1.4, -1.1], [1.1, 2.5, 1.1]);
  // Brücke: Schanzkleid mit Splittermatten, Windschutz, Innenraum dunkel
  const [bx0, bx1] = [-2.75, -0.75];
  b.both(() => {
    const wallAt = (z: number, y: number | ((x: number) => number)): V3[] => Array.from({ length: 7 }, (_, i): V3 => { const x = mix(bx1, bx0, i / 6); return [x, typeof y === 'number' ? y : y(x), z]; });
    b.paint(HOUSE, house).surface([[...wallAt(1.12, base)].reverse(), [...wallAt(1.12, 2.3)].reverse()]);
    b.surface([[...wallAt(1.12, 2.3)].reverse(), [...wallAt(1.05, 2.33)].reverse()]);
    b.paint(0x4b5458, house).surface([wallAt(1.05, 1.24), wallAt(1.05, 2.33)]);
    // gesteppte Matten aussen
    if (!war) return;
    b.paint(0x6d6d58, { rough: 0.95, wear: 0.8 });
    for (let i = 0; i < 4; i++) b.soft(-1.0 - i * 0.48, 1.5, 1.15, 0.45, 0.72, 0.09, 0.035, 2);
  });
  b.paint(0x3d3a33, WOOD).quad([bx0, 1.24, 1.05], [bx1, 1.24, 1.05], [bx1, 1.24, -1.05], [bx0, 1.24, -1.05]);
  b.paint(HOUSE, house).quad([bx0, base(bx0), -1.12], [bx0, base(bx0), 1.12], [bx0, 1.86, 1.12], [bx0, 1.86, -1.12]);
  b.quad([bx1, 1.24, 1.05], [bx1, 1.24, -1.05], [bx1, 2.5, -1.02], [bx1, 2.5, 1.02]);
  b.addShade([bx0, 1.24, -1.05], [bx1, 1.7, 1.05]);
  b.whole(() => {
    b.paint(0x2e3335, STEEL).box(-0.9, 1.95, 0.2, 0.22, 0.34, 0.9);
    b.at({ x: -1.12, y: 2.05, z: 0.3, ry: -Math.PI / 2, rx: -0.35 }, () => { ring(b, [0, 0, 0], 0.23, 0.018, 0x4e3a26, 22, 7); b.paint(0x4e3a26, WOOD); for (let i = 0; i < 4; i++) b.cyl([0, 0, 0], [Math.cos(i * 1.57) * 0.23, Math.sin(i * 1.57) * 0.23, 0], 0.012, 0.012, 6); });
    // Zielgerät für die Torpedos
    if (war) {
      b.cyl([-1.0, 2.3, -0.45], [-1.0, 2.62, -0.45], 0.03, 0.025, 8);
      b.box(-1.0, 2.62, -0.45, 0.34, 0.06, 0.1);
    }
    b.paint(0x5f676a, house);
    b.both(() => b.cyl([-0.78, 2.5, 0.98], [-0.9, 2.82, 0.95], 0.016, 0.016, 7));
    b.tube([[-0.9, 2.82, -0.95], [-0.86, 2.83, 0], [-0.9, 2.82, 0.95]], 0.016, 7, {});
    b.glass().quad([-0.775, 2.52, 0.95], [-0.775, 2.52, -0.95], [-0.88, 2.81, -0.93], [-0.88, 2.81, 0.93]);
  });

  // ── Torpedorohre: beidseits, vorn leicht nach aussen gestellt ──
  if (war) {
  b.both(() => b.whole(() => b.at({ x: 0.25, y: 1.44, z: 1.5, ry: -0.1 }, () => {
    const R = 0.285;
    b.paint(0x5b666c, { rough: 0.5, metal: 0.2, wear: 1, rust: 0.25 });
    b.cyl([-2.55, 0.14, 0], [2.5, 0.2, 0], R, R, 30, 0);
    b.cyl([2.5, 0.2, 0], [2.78, 0.203, 0], R + 0.012, R + 0.04, 30, 0);
    b.paint(0x4b555a, { rough: 0.5, metal: 0.3, wear: 1 });
    for (const x of [-2.3, -1.5, -0.6, 0.3, 1.2, 2.1]) b.cyl([x - 0.045, 0.17, 0], [x + 0.045, 0.171, 0], R + 0.026, R + 0.026, 30);
    // Verschluss hinten: Kammer mit Pulverladung
    b.cyl([-2.8, 0.138, 0], [-2.55, 0.14, 0], R * 0.72, R + 0.02, 26);
    b.cyl([-2.98, 0.136, 0], [-2.8, 0.138, 0], 0.09, 0.11, 14);
    b.cyl([-2.5, 0.42, 0], [-2.0, 0.44, 0], 0.075, 0.075, 12);
    // Mündungsklappe
    b.paint(0x59463a, { rough: 0.8, wear: 1, rust: 0.4 }).cyl([2.77, 0.203, 0], [2.81, 0.204, 0], R + 0.02, R - 0.03, 28);
    // Sättel
    b.paint(0x4b555a, { rough: 0.6, wear: 1 });
    for (const x of [-1.9, 0, 1.7]) b.prism([[x - 0.09, 0.3], [x + 0.09, 0.3], [x + 0.09, -0.3], [x - 0.09, -0.3]], -0.12, 0.02);
  })));
  b.both(() => b.addShade([-2.4, 1.3, 1.15], [2.9, 1.9, 1.85]));

  // ── Zwillings-MG im Drehkranz hinter der Brücke ──
  b.whole(() => {
    const x = -3.55;
    b.paint(HOUSE, house).cyl([x, base(x), 0], [x, 1.72, 0], 0.66, 0.66, 30, 0);
    b.paint(0x4b5458, house).cyl([x, 1.66, 0], [x, 1.7, 0], 0.63, 0.63, 30);
    b.at({ x, y: 1.73, z: 0, rx: Math.PI / 2 }, () => ring(b, [0, 0, 0], 0.66, 0.035, 0x3a4144, 34, 8));
    b.addShade([x - 0.6, 1.2, -0.6], [x + 0.6, 1.7, 0.6]);
  });
  b.at({ x: -3.55, y: 0, z: 0, ry: Math.PI }, () => machineGun(b, 0, 1.68, 0, 0.62, true));
  }

  // ── Mast mit Rah, Antennen, Laterne ──
  b.whole(() => {
    b.paint(0x5f676a, house).cyl([-2.6, 1.8, 0], [-2.72, 4.6, 0], 0.055, 0.03, 12);
    b.both(() => b.cyl([-2.3, 2.3, 0.75], [-2.68, 3.7, 0.03], 0.022, 0.022, 8));
    b.paint(0x5f676a, STEEL).cyl([-2.69, 3.95, -1.1], [-2.69, 3.95, 1.1], 0.022, 0.022, 8);
    b.both(() => { for (const z of [0.55, 1.05]) b.cyl([-2.69, 3.95, z], [-2.69, 4.32, z], 0.012, 0.009, 5); });
    b.paint(0xc9ccc8, { rough: 0.35 }).cyl([-2.72, 4.6, 0], [-2.72, 4.72, 0], 0.045, 0.045, 10);
  });
  whip(b, -0.4, 2.55, 0.85, 2.6, -0.5);
  rope(b, [-2.7, 4.5, 0], [6.7, top(6.7) + 0.5, 0], 0.3, 0.008);
  rope(b, [-2.7, 4.5, 0], [-7.3, top(-7.3) + 0.8, 0], 0.2, 0.008);

  // ── Achterdeck: Maschinenluke, Lüfter, Rettungsfloss, Wasserbomben ──
  b.whole(() => {
    b.paint(HOUSE, house).soft(-5.0, base(-5), 0, 1.5, 0.3, 1.5, 0.05, 2);
    b.both(() => { b.paint(0x596267, house); for (const x of [-5.36, -4.64]) b.box(x, base(-5) + 0.29, 0.38, 0.62, 0.035, 0.66); });
    b.addShade([-5.75, 1.1, -0.75], [-4.25, 1.42, 0.75]);
  });
  // Carley-Floss auf der Luke
  b.whole(() => {
    b.paint(0x767a6c, { rough: 0.85, wear: 1 });
    const loop = (sx: number, sz: number, y: number): V3[] => Array.from({ length: 29 }, (_, i): V3 => { const a = (i / 28) * Math.PI * 2; return [-5 + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.6 * sx, y, Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.6 * sz]; });
    b.tube(loop(0.72, 0.46, 1.56), 0.1, 12, { closed: true });
    b.paint(0x7a6246, WOOD);
    for (let i = 0; i < 6; i++) b.box(-5.45 + i * 0.18, 1.5, 0, 0.09, 0.025, 0.8);
  });
  b.both(() => {
    vent(b, -4.0, base(-4), 0.86, 0.17, 0.55, 0x66727a);
    vent(b, -6.0, base(-6), 0.62, 0.15, 0.45, 0x66727a);
    // Wasserbomben in Gestellen
    if (war) for (const x of [-6.05, -6.75]) b.whole(() => {
      b.paint(0x3f4744, { rough: 0.6, wear: 1, rust: 0.4 }).cyl([x, base(x) + 0.3, 1.02], [x, base(x) + 0.3, 1.62], 0.23, 0.23, 22);
      b.cyl([x, base(x) + 0.3, 1.0], [x, base(x) + 0.3, 1.64], 0.09, 0.09, 12);
      b.paint(0x2e3335, STEEL).box(x, base(x), 1.32, 0.52, 0.09, 0.5);
      for (const k of [1.16, 1.48]) b.cyl([x, base(x) + 0.3, k - 0.02], [x, base(x) + 0.3, k + 0.02], 0.242, 0.242, 22);
    });
    // Auspuffrohre am Spiegel, mit Russ
    b.paint(0x4a3a30, { rough: 0.8, wear: 1, rust: 0.8 });
    for (const z of [0.42, 1.12]) b.tube([[-7.3, 0.62, z], [-7.52, 0.6, z], [-7.66, 0.52, z]], 0.1, 14, {});
    b.paint(0x17191a, { rough: 0.95 });
    for (const z of [0.42, 1.12]) b.quad([-7.41, 0.7, z - 0.2], [-7.41, 0.7, z + 0.2], [-7.39, 1.05, z + 0.14], [-7.39, 1.05, z - 0.14]);
    // Reling achtern und vorn
    const line = (x0: number, x1: number, n: number): V3[] => Array.from({ length: n + 1 }, (_, i): V3 => { const x = mix(x0, x1, i / n); return [x, top(x), Math.max(0.03, edge(x, top(x)) - 0.09)]; });
    rail(b, line(-7.3, -4.4, 5), { h: 0.62, wires: 2, step: 1.0, r: 0.013, color: 0x596267 });
    rail(b, line(3.4, 7.05, 8), { h: 0.55, wires: 2, step: 0.95, r: 0.013, color: 0x596267 });
    bollards(b, 5.2, top(5.2), 0.75, 0.36);
    bollards(b, -7.0, top(-7), 1.4, 0.36);
    // Welle und Ruder
    b.paint(0x5a4a34, { rough: 0.5, metal: 0.4, wear: 0.8 }).box(-7.05, -0.85, 0.7, 0.32, 0.8, 0.04);
  });
  // Nebelfass am Heck, Anker und Luke vorn, Flaggenstock
  b.whole(() => {
    b.paint(0x7d8485, { rough: 0.6, wear: 1, rust: 0.3 }).cyl([-7.05, base(-7) + 0.24, -0.45], [-7.05, base(-7) + 0.24, 0.45], 0.2, 0.2, 20);
    b.paint(0x2e3335, STEEL);
    for (const z of [-0.3, 0.3]) b.box(-7.05, base(-7), z, 0.4, 0.12, 0.07);
    b.paint(HOUSE, house).soft(4.35, base(4.35), 0, 0.62, 0.14, 0.62, 0.04, 2);
    b.paint(0x2e3335, STEEL).box(5.6, base(5.6) + 0.03, 0.1, 0.85, 0.06, 0.07);
    b.tube([[5.95, base(5.9) + 0.05, -0.26], [6.05, base(5.9) + 0.07, 0.1], [5.95, base(5.9) + 0.05, 0.46]], 0.035, 8, {});
  });
  staff(b, -7.36, top(-7.3), 1.1);

  hull.boxes(b, [0, 0.55, 0.8, 1]);
  b.addHit([-3.6, 1.4, -1.45], [2.2, 2.85, 1.45]);
  b.addRoom([-0.7, 1.5, -1.05], [1.0, 2.4, 1.05]);
  return {
    build: b, hull, floor: 0.9, skin: 0x4d4334, shade: 0.28,
    look: { bottom: 0x4a2a22, bootTop: 0.08, frame: 0.6, tear: 0.33 },
    lamps: [{ x: -2.72, y: 4.76, z: 0, color: WHITE, size: 0.8 }, { x: 0.3, y: 2.62, z: 1.05, color: GREEN, size: 0.4 }, { x: 0.3, y: 2.62, z: -1.05, color: RED, size: 0.4 }],
    trim: { angle: 0.052, pivot: -5.2, lift: 0.22 }
  };
}
