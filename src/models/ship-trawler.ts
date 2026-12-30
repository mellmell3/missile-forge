/** Fischkutter, 26 m: hoher Bug, Steuerhaus achtern, Dampferschlot, Ausleger und Besan, viel Rost. */
import { Builder, mix, smooth, type V3 } from './ship-build.ts';
import { Hull, taper, tuck } from './ship-hull.ts';
import {
  bollards, davit, door, floodlight, house, hullRail, lifebuoy, louvre, rail, ring, rope, stairs, STEEL, stepWall, strake, vent, whaler, whip, winch
} from './ship-kit.ts';
import { GREEN, RED, WARM, WHITE, type ShipModel } from './ship-types.ts';

export function trawler(): ShipModel {
  const b = new Builder(3);
  const wide = 3.75;
  const deckLine = (s: number): number => wide * taper(0.6, 2.9)(s) * tuck(0.8, 0.14)(s);
  const waterLine = (s: number): number => 3.5 * taper(0.5, 2.2)(s) * tuck(0.62, 0.24)(s);
  const sheer = (s: number): number => 2.25 + 0.5 * Math.max(0, (0.3 - s) / 0.3) ** 2 + 2.75 * Math.max(0, (s - 0.3) / 0.7) ** 2.2;
  const work = (s: number): number => 1.22 + 0.2 * Math.max(0, (0.3 - s) / 0.3) ** 2 + 0.3 * Math.max(0, (s - 0.35) / 0.35) ** 2;
  const fore = (s: number): number => sheer(s) - 0.42;
  const step = 0.7;
  const hull = new Hull({
    length: 26, stations: 60,
    nodes: [
      { y: (s) => -2.5 + 1.4 * smooth(0.22, 0, s) + 0.9 * smooth(0.8, 1, s), w: () => 0.1 },
      { y: () => 0, w: waterLine, rows: 8, curve: (t, s) => { const n = 1.35 + 1.3 * smooth(0, 0.3, s) * smooth(1, 0.55, s); return (1 - (1 - t) ** n) ** (1 / n); } },
      { y: sheer, w: deckLine, rows: 9, curve: (t, s) => t ** (1 + 0.9 * smooth(0.55, 1, s)) }
    ],
    stem: (y) => (y > 0 ? -2.1 * (1 - Math.min(1, y / 5.2)) ** 1.6 : -2.1 + y * 0.8),
    stern: (y) => 0.5 * Math.max(0, 1 - y / 2.7),
    decks: [
      { s0: 0, s1: step, y: work, edge: 0.13, cells: 10 },
      { s0: step, s1: 1, y: fore, edge: 0.1, cells: 8 }
    ]
  });
  const paintHull = (): unknown => b.paint(0x26353b, { rough: 0.55, wear: 1, panel: 0.9, rust: 0.62, kind: 1 });
  const inner = (): unknown => b.paint(0x6d6a57, { rough: 0.75, wear: 1, panel: 0.5, rust: 0.6 });
  hull.build(b, {
    side: paintHull, inner,
    cap: () => b.paint(0x7c7462, { rough: 0.7, wear: 1, rust: 0.6 }),
    deck: () => b.paint(0x4e463c, { rough: 0.85, wear: 1, rust: 0.35 })
  });
  // heller Streifen und Scheuerleisten
  b.paint(0x8a8675, { rough: 0.6, wear: 1, rust: 0.7 });
  strake(b, hull, (s) => sheer(s) - 0.02, 0.07, 0, 0.995, 50);
  b.paint(0x1a1d1e, { rough: 0.8, wear: 1, rust: 0.6 });
  strake(b, hull, (s) => mix(1.02, sheer(s) - 1.5, smooth(0.3, 1, s)), 0.09, 0.005, 0.93, 46);
  // Speigatten: dunkle Schlitze mit Rostfahnen
  b.both(() => {
    for (const s of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6]) {
      const y = work(s) + 0.05;
      const [xa, xb] = [hull.x(s, y) - 0.38, hull.x(s, y) + 0.38];
      const z = (x: number, h: number): number => hull.half(hull.station(x, h), h) + 0.02;
      b.paint(0x070808, { rough: 1 }).quad([xa, y, z(xa, y)], [xb, y, z(xb, y)], [xb, y + 0.24, z(xb, y + 0.24)], [xa, y + 0.24, z(xa, y + 0.24)]);
    }
  });

  // Stufe zum Vordeck
  inner();
  stepWall(b, hull, step, work(step), fore(step), -1, 0.1);
  const xs = hull.x(step, 2);
  door(b, xs - 0.03, work(step), 1.1, -Math.PI / 2, 0x70705f);
  stairs(b, xs - 1.35, work(step), -1.6, fore(step), 1.35, 0.6);

  // Deckshaus und Steuerhaus
  const white = (): void => { b.paint(0xa3a091, { rough: 0.55, wear: 1, panel: 0.6, rust: 0.6 }); };
  const roof = (): void => { b.paint(0x6c6f68, { rough: 0.8, wear: 1, rust: 0.5 }); };
  const y0 = 1.24;
  house(b, {
    x0: -9.6, x1: -2.7, y0, y1: 3.65, w: 2.35, cutFront: [0.35, 0.5], cutBack: [0.2, 0.2], front: 0.05, side: 0.04, roof, hit: true,
    win: { side: { y0: 1.25, y1: 1.65, w: 0.4, gap: 0.95, margin: 0.9, lit: 0.6 } }
  }, white);
  house(b, {
    x0: -7.1, x1: -3.1, y0: 3.75, y1: 6.05, w: 2.05, front: 0.02, side: 0.0, back: 0.1, cutFront: [0.55, 0.65], roof, hit: true, lip: 0.24,
    win: {
      front: { y0: 1.0, y1: 1.92, w: 0.62, gap: 0.09, margin: 0.1, lit: 0.2 }, corner: { y0: 1.0, y1: 1.92, w: 0.56, gap: 0.1, margin: 0.08 },
      side: { y0: 1.0, y1: 1.85, w: 0.68, gap: 0.12, margin: 0.25, lit: 0.25 }, back: { y0: 1.05, y1: 1.75, w: 0.6, gap: 0.5, margin: 0.5 }
    }
  }, white);
  // Balken unter den Fenstern, abgesetzte Farbe
  b.paint(0x39525a, { rough: 0.6, wear: 1, rust: 0.6 });
  b.both(() => b.box(-5.2, 4.3, 2.07, 3.2, 0.24, 0.04));
  b.box(-2.93, 4.3, 0, 0.05, 0.24, 2.5);
  door(b, -9.62, y0, -1.1, -Math.PI / 2, 0x596a68);
  door(b, -6.5, 3.75, 2.03, 0, 0x596a68);
  door(b, -6.5, 3.75, -2.03, Math.PI, 0x596a68);
  b.both(() => {
    lifebuoy(b, -4.0, 2.9, 2.34, 0);
    louvre(b, -8.6, 2.1, 2.36, 0, 0.8, 0.7);
  });
  // Nock-Relings
  b.both(() => rail(b, [[-9.45, 3.75, 2.25], [-3.2, 3.75, 2.28]], { step: 1.25 }));
  rail(b, [[-9.45, 3.75, 2.25], [-9.5, 3.75, 0], [-9.45, 3.75, -2.25]], { step: 1.2 });
  rail(b, [[-6.8, 6.15, 1.95], [-3.4, 6.15, 2.0]], { h: 0.5, wires: 1, step: 1.1 });
  rail(b, [[-6.8, 6.15, -1.95], [-3.4, 6.15, -2.0]], { h: 0.5, wires: 1, step: 1.1 });
  whaler(b, -7.9, 4.05, 1.55, 3.6);
  davit(b, -9.2, 3.75, 1.0, 2.2, 0.55);
  davit(b, -6.65, 3.75, 1.0, 2.2, 0.55);
  // Kamin
  b.paint(0x3a464a, { rough: 0.6, wear: 1, rust: 0.6, panel: 0.3 });
  // hoch und rund, wie bei einem Dampfer
  b.cyl([-8.0, 3.7, -0.35], [-8.35, 7.6, -0.35], 0.6, 0.55, 26, 0);
  b.cyl([-7.99, 3.7, -0.35], [-8.03, 4.05, -0.35], 0.68, 0.66, 26);
  b.addShade([-8.8, 3.7, -0.9], [-7.6, 6.2, 0.2]);
  b.paint(0x0f1010, { rough: 0.95, wear: 1 }).cyl([-8.3, 7.0, -0.35], [-8.37, 7.75, -0.35], 0.575, 0.57, 26, 0);
  b.cyl([-8.36, 7.7, -0.35], [-8.37, 7.72, -0.35], 0.56, 0.56, 26);
  b.paint(0x8f6a3a, { rough: 0.6, wear: 1, rust: 0.4 }).cyl([-8.2, 6.0, -0.35], [-8.24, 6.45, -0.35], 0.59, 0.585, 26, 0);
  b.paint(0x8f8d80, STEEL).cyl([-7.45, 4.0, -0.35], [-7.72, 7.9, -0.35], 0.05, 0.05, 8);
  // auf dem Steuerhaus
  b.whole(() => {
    b.paint(0x8f8d80, STEEL).cyl([-5.9, 6.1, 0], [-5.95, 9.3, 0], 0.1, 0.06, 10);
    b.cyl([-5.9, 7.3, -0.95], [-5.9, 7.3, 0.95], 0.04, 0.04, 6);
    b.cyl([-5.92, 8.4, -0.55], [-5.92, 8.4, 0.55], 0.03, 0.03, 6);
    b.cyl([-5.25, 6.1, 0], [-5.85, 8.2, 0], 0.04, 0.04, 6);
    b.fine(() => b.cyl([-5.92, 9.3, 0], [-5.92, 9.9, 0], 0.02, 0.01, 5));
  });
  // Magnetkompass und Suchscheinwerfer
  b.paint(0x8d7a3c, { rough: 0.35, metal: 0.6 }).ball([-4.6, 6.75, 0], 0.17, 0.17, 0.17, 14, 8);
  b.paint(0x5d4a33, { rough: 0.7 }).cyl([-4.6, 6.1, 0], [-4.6, 6.7, 0], 0.15, 0.13, 12);
  b.paint(0x3a4144, STEEL).cyl([-3.7, 6.1, 1.25], [-3.7, 6.5, 1.25], 0.05, 0.05, 8);
  b.cyl([-3.86, 6.62, 1.25], [-3.52, 6.65, 1.25], 0.17, 0.2, 18);
  floodlight(b, -3.0, 6.15, 0.9, Math.PI / 2, 0.8);
  floodlight(b, -3.0, 6.15, -0.9, Math.PI / 2, 0.8);
  whip(b, -6.6, 6.1, 1.6, 4.4, -0.3);
  whip(b, -6.6, 6.1, -1.6, 3.6, -0.5);

  // Mast mit Auslegern
  const mast: V3 = [1.2, work(0.55), 0];
  const iron = (): unknown => b.paint(0x8a7440, { rough: 0.62, metal: 0.1, wear: 1, rust: 0.75 });
  b.whole(() => {
    iron();
    b.cyl(mast, [1.0, 10.4, 0], 0.2, 0.11, 14);
    b.cyl([1.05, 8.6, -1.15], [1.05, 8.6, 1.15], 0.07, 0.07, 8);
    b.cyl([1.15, 5.9, -0.7], [1.15, 5.9, 0.7], 0.07, 0.07, 8);
    b.box(1.1, 1.3, 0, 0.9, 0.5, 0.9);
    b.both(() => {
      // Ausleger schräg nach oben und aussen
      b.cyl([1.1, 2.2, 0.55], [0.1, 9.0, 4.7], 0.13, 0.08, 10);
      b.cyl([1.1, 2.0, 0.3], [1.1, 2.4, 0.75], 0.17, 0.17, 10);
      b.paint(0x2b2a27, STEEL).ball([0.1, 8.95, 4.72], 0.16, 0.24, 0.1, 10, 6);
      iron();
    });
    // Ladebaum nach achtern
    b.cyl([0.95, 2.7, 0], [-2.3, 7.4, 0], 0.09, 0.07, 8);
    b.paint(0x2b2a27, STEEL).ball([-2.3, 7.35, 0], 0.13, 0.2, 0.1, 8, 6);
  });
  {
    b.both(() => {
      rope(b, [1.02, 9.9, 0], [0.1, 9.0, 4.7], 0.05);
      rope(b, [0.1, 8.9, 4.7], [-0.6, 4.6, 4.0], 0.1, 0.018);
      rope(b, [0.1, 8.9, 4.7], [-1.4, 2.0, 1.0], 0.15, 0.018);
      rope(b, [1.0, 10.2, 0], [1.2, sheer(0.55), 3.55], 0.02);
      rope(b, [1.0, 10.2, 0], [2.6, sheer(0.6), 3.45], 0.02);
    });
    rope(b, [1.0, 10.3, 0], [12.5, 5.0, 0], 0.12);
    rope(b, [1.0, 10.3, 0], [-5.95, 9.2, 0], 0.15);
    rope(b, [-2.3, 7.4, 0], [1.0, 9.8, 0], 0.02);
    rope(b, [-2.3, 7.3, 0], [-1.9, 2.2, 0], 0, 0.018);
  }
  // Schleppkurre hängt am Ausleger: Eisenbalken, Ketten und Netz
  b.whole(() => b.both(() => {
    b.paint(0x3a2c22, { rough: 0.85, metal: 0.4, wear: 1, rust: 0.95 });
    b.cyl([-3.0, 2.55, 3.95], [1.9, 2.55, 3.95], 0.11, 0.11, 10);
    for (const x of [-3.0, 1.9]) b.soft(x, 2.05, 3.95, 0.5, 0.75, 0.14, 0.05, 1);
    b.paint(0x2b3a33, { rough: 1, wear: 1 });
    b.tube([[-2.9, 2.35, 3.98], [-1.8, 2.15, 4.02], [-0.5, 2.28, 4.0], [0.7, 2.12, 4.02], [1.8, 2.35, 3.98]], 0.2, 9, { caps: true, radius: (t) => 0.8 + 0.35 * Math.sin(t * 17) ** 2 });
    rope(b, [-0.6, 4.6, 4.0], [-3.0, 2.7, 3.95], 0, 0.018);
    rope(b, [-0.6, 4.6, 4.0], [1.9, 2.7, 3.95], 0, 0.018);
  }));

  // Besanmast mit gerefftem Segel, Fischluke, aufgeschossenes Netz
  b.whole(() => {
    b.paint(0x7a6246, { rough: 0.75, wear: 1 }).cyl([-9.75, 1.3, 0], [-9.85, 8.4, 0], 0.12, 0.07, 12);
    b.cyl([-9.8, 3.2, 0], [-12.6, 3.7, 0], 0.07, 0.055, 10);
    b.paint(0x5a3b2c, { rough: 0.95, wear: 1 });
    b.tube(Array.from({ length: 9 }, (_, i): V3 => [mix(-9.95, -12.4, i / 8), mix(3.42, 3.86, i / 8), 0]), 0.16, 10, { caps: true, radius: (t) => 0.75 + 0.3 * Math.sin(t * 19) ** 2 });
    b.paint(0x5d6a60, { rough: 0.65, wear: 1, rust: 0.6 }).soft(-10.9, 1.35, 0, 1.2, 0.4, 1.5, 0.06, 1);
    b.paint(0x4a4330, { rough: 1, wear: 1 }).soft(-10.9, 1.72, 0.1, 1.35, 0.5, 1.7, 0.22, 4, (p) => [p[0], p[1] - 0.1 * Math.abs(Math.sin(p[0] * 5 + p[2] * 3)), p[2]]);
  });
  rope(b, [-9.85, 8.3, 0], [-5.95, 9.1, 0], 0.1);
  b.both(() => rope(b, [-9.85, 8.2, 0], [-10.6, sheer(0.09), 2.9], 0.02));
  b.addShade([-11.6, 1.4, -0.9], [-10.2, 2.1, 0.9]);

  // Arbeitsdeck: Winde, Luke, Kisten, Taue
  winch(b, -1.35, 1.25, 0, 2.3, 0.42);
  b.addShade([-1.8, 1.2, -1.2], [-0.9, 2.1, 1.2]);
  b.paint(0x5d6a60, { rough: 0.65, wear: 1, rust: 0.6 }).soft(3.1, 1.25, 0, 1.7, 0.55, 1.9, 0.08, 1);
  b.addShade([2.2, 1.2, -0.95], [4, 1.8, 0.95]);
  b.paint(0x6b6a5c, { rough: 0.7, wear: 1, rust: 0.5 }).soft(3.1, 1.78, 0, 1.5, 0.09, 1.7, 0.04, 1);
  const crates = [0x7a5a34, 0x4c6470, 0x7a5a34, 0x5f6b52];
  for (let i = 0; i < 9; i++) {
    b.paint(crates[i % 4]!, { rough: 0.75, wear: 1 });
    b.at({ x: 2.6 + (i % 3) * 0.02, y: 1.28 + Math.floor(i / 3) * 0.31, z: -2.2 + (i % 3) * 0.02 + (i > 5 ? 0.03 : 0), ry: 0.04 * ((i * 7) % 3) }, () => b.soft((i % 3) * 0.86 - 0.6, 0, 0, 0.8, 0.28, 0.5, 0.03, 1));
  }
  b.addShade([1.6, 1.2, -2.5], [4.4, 2.1, -1.9]);
  for (const [x, z] of [[4.4, 1.9], [-8.9, -2.9], [0.1, 2.5]] as const) for (let k = 0; k < 3; k++) b.at({ x, y: 1.36 + k * 0.1, z, rx: Math.PI / 2 }, () => ring(b, [0, 0, 0], 0.36 - k * 0.03, 0.055, 0x6d6450, 16, 6));
  // Reifen als Fender
  b.both(() => {
    for (const x of [-7.8, -4.9, 4.4]) {
      const y = 1.35;
      const z = hull.half(hull.station(x, y), y) + 0.12;
      ring(b, [x, y, z], 0.34, 0.13, 0x0d0e0e, 18, 8);
      rope(b, [x, y + 0.42, z], [x, sheer(hull.station(x, 2)) + 0.03, z - 0.05], 0, 0.018);
    }
  });

  // Vordeck: Ankerwinde, Poller, Luke, Reling
  const f = (x: number): number => fore(hull.station(x, 4));
  winch(b, 9.2, f(9.2) - 0.03, 0, 1.3, 0.3, 0x55605a);
  b.both(() => {
    bollards(b, 7.0, f(7.0), 2.1, 0.8);
    bollards(b, -11.9, work(0.04), 2.3, 0.7);
    vent(b, 6.0, f(6), 1.6, 0.2, 0.8, 0x9b998b);
  });
  b.paint(0x5d6a60, { rough: 0.65, wear: 1, rust: 0.6 }).soft(7.1, f(7.1) - 0.02, 0, 0.9, 0.4, 0.9, 0.06, 1);
  hullRail(b, hull, step + 0.02, 0.97, { h: 0.95, step: 1.3, in: 0.05 });
  b.whole(() => {
    b.paint(0x8f8d80, STEEL).cyl([10.9, f(10.9), 0], [10.9, f(10.9) + 2.3, 0], 0.06, 0.04, 8);
  });
  // Anker in der Klüse
  b.whole(() => b.both(() => {
    const y = 3.55;
    const x = 10.2;
    const z = hull.half(hull.station(x, y), y);
    b.paint(0x0c0d0d, { rough: 1 }).ball([x, y, z - 0.05], 0.26, 0.26, 0.14, 12, 6);
    b.paint(0x2c2622, { rough: 0.8, metal: 0.4, wear: 1, rust: 0.9 });
    b.cyl([x - 0.05, y, z + 0.08], [x - 0.35, y - 0.75, z - 0.1], 0.06, 0.06, 8);
    b.soft(x - 0.36, y - 0.98, z - 0.08, 0.75, 0.24, 0.18, 0.07, 2);
  }));

  hull.boxes(b, [0, 0.35, 0.7, 0.88, 1]);
  b.addHit([0.6, 1.2, -0.5], [1.7, 9.5, 0.5]);
  b.addHit([-12.7, 1.4, -0.9], [-9.6, 4.0, 0.9]);
  b.addHit([-10.1, 4.0, -0.25], [-9.6, 8.4, 0.25]);
  return {
    build: b, hull, floor: 1.9, skin: 0x26353b, shade: 0.55,
    look: { bottom: 0x4a211a, bootTop: 0.42, frame: 0.6, tear: 0.62 },
    lamps: [
      { x: -5.93, y: 9.35, z: 0, color: WHITE, size: 1.5 },
      { x: -4.6, y: 6.0, z: 2.25, color: GREEN, size: 0.9 }, { x: -4.6, y: 6.0, z: -2.25, color: RED, size: 0.9 },
      { x: -2.9, y: 6.3, z: 0.9, color: WARM, size: 1.3 }, { x: -2.9, y: 6.3, z: -0.9, color: WARM, size: 1.3 },
      { x: -9.62, y: 5.4, z: 0, color: WARM, size: 1.3 },
      { x: 10.9, y: 6.6, z: 0, color: WHITE, size: 1.1 }
    ],
  };
}
