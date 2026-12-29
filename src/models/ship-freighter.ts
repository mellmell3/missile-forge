/** Stückgutfrachter der Nachkriegszeit, 124 m: Brücke mittschiffs, fünf Luken, Ladepfosten mit Bäumen, Decksladung. */
import { Builder, mix, smooth, type P2, type V3 } from './ship-build.ts';
import { Hull, taper, tuck } from './ship-hull.ts';
import {
  anchors, bollards, door, hullRail, lifebuoy, portholes, radarBar, raft, rail, rope, staff, stairs, STEEL, stepWall, strake, tender, vent, whip, winch, yard, type HouseSpec, house
} from './ship-kit.ts';
import { GREEN, RED, WARM, WHITE, type ShipModel } from './ship-types.ts';

export function freighter(): ShipModel {
  const b = new Builder(41);
  const L = 124;
  const fore = 0.885;
  const aft = 0.115;
  const main = (s: number): number => 5.1 + 1.5 * Math.max(0, (s - 0.5) / 0.5) ** 2.2 + 0.7 * Math.max(0, (0.4 - s) / 0.4) ** 2;
  const castle = (s: number): number => main(s) + 2.35;
  const sheer = (s: number): number => main(s) + (s > fore - 0.004 ? 2.4 : 0) + (s < aft + 0.004 ? 2.3 : 0);
  const wide = (s: number): number => 8.5 * taper(0.66, 2.7)(s) * tuck(0.62, 0.2)(s);
  const hull = new Hull({
    length: L, stations: 92,
    nodes: [
      { y: (s) => -6.8 + 3.2 * smooth(0.16, 0, s) + 1.6 * smooth(0.93, 1, s), w: () => 0.12 },
      { y: () => 0, w: (s) => 8.3 * taper(0.6, 2.2)(s) * tuck(0.34, 0.26)(s), rows: 9, curve: (t, s) => { const n = 1.5 + 2.6 * smooth(0.05, 0.3, s) * smooth(0.98, 0.7, s); return (1 - (1 - t) ** n) ** (1 / n); } },
      { y: main, w: wide, rows: 7, curve: (t, s) => t ** (1 + 0.8 * smooth(0.7, 1, s)) },
      { y: sheer, w: (s) => wide(s) * (1 + 0.06 * smooth(fore, 1, s)), rows: 3 }
    ],
    stem: (y) => (y > 0 ? -6.2 * (1 - Math.min(1, y / 9.2)) ** 1.25 : -6.2 + y * 0.35),
    stern: (y) => 4.6 * Math.max(0, 1 - Math.max(0, y) / 6) ** 1.4,
    decks: [
      { s0: 0, s1: aft, y: (s) => main(s) + 2.2, edge: 0.05, cells: 10 },
      { s0: aft, s1: fore, y: main, edge: 0.05, cells: 14 },
      { s0: fore, s1: 1, y: castle, edge: 0.08, cells: 10 }
    ]
  });
  const steel = (): unknown => b.paint(0x5a5f5b, { rough: 0.8, wear: 1, rust: 0.45, kind: 3 });
  hull.build(b, {
    side: () => b.paint(0x24292b, { rough: 0.55, wear: 1, panel: 0.95, rust: 0.5, kind: 1 }),
    inner: () => b.paint(0x6f726a, { rough: 0.75, wear: 1, panel: 0.5, rust: 0.45 }),
    cap: () => b.paint(0x7f8076, { rough: 0.6, wear: 1, rust: 0.4 }),
    deck: steel
  });
  b.paint(0x8a8a80, { rough: 0.6, wear: 1, rust: 0.5 });
  strake(b, hull, (s) => main(s) - 0.08, 0.09, 0.02, 0.985, 60);

  const buff = (): unknown => b.paint(0x9a8a62, { rough: 0.6, wear: 0.9, rust: 0.4 });
  const white = (): void => { b.paint(0xb9b7ab, { rough: 0.5, wear: 0.9, panel: 0.6, rust: 0.4 }); };
  const roof = (): void => { b.paint(0x5b605d, { rough: 0.8, wear: 1, rust: 0.3 }); };
  const at = (x: number): number => main(hull.station(x, 5));

  // Stufen zu Back und Poop
  b.paint(0xa9a89c, { rough: 0.6, wear: 1, rust: 0.45 });
  stepWall(b, hull, fore, main(fore), castle(fore), -1, 0.05);
  stepWall(b, hull, aft, main(aft), main(aft) + 2.2, 1, 0.05);
  const [xf, xa] = [hull.x(fore, 6), hull.x(aft, 6)];
  b.both(() => {
    door(b, xf - 0.04, main(fore), 2.0, -Math.PI / 2, 0x7d7f75);
    door(b, xa + 0.04, main(aft), 1.9, Math.PI / 2, 0x7d7f75);
  });
  stairs(b, xf - 2.6, main(fore), 4.0, castle(fore), 2.5, 0.8);
  stairs(b, xf - 2.6, main(fore), -4.0, castle(fore), 2.5, 0.8);

  // Aufbau mittschiffs: drei Decks, Brücke, Kamin
  const base = at(-10) - 0.05;
  const rows = (y: number, lit: number, margin = 1.4) => ({ y0: y, y1: y + 0.62, w: 0.6, gap: 1.5, margin, lit });
  const h1: HouseSpec = { x0: -23, x1: 3, y0: base, y1: base + 2.7, w: 7.2, cutFront: [0.7, 0.7], cutBack: [0.5, 0.5], rows: 2, lip: 0.12, win: { side: rows(1.25, 0.5), front: rows(1.25, 0.3) } };
  const h2: HouseSpec = { x0: -21.5, x1: 2.2, y0: base + 2.75, y1: base + 5.35, w: 6.2, cutFront: [0.7, 0.7], cutBack: [0.5, 0.5], rows: 2, lip: 0.35, win: { side: rows(1.2, 0.6), front: rows(1.2, 0.4) } };
  const h3: HouseSpec = { x0: -8.5, x1: 1.6, y0: base + 5.4, y1: base + 7.95, w: 5.0, cutFront: [0.6, 0.7], cutBack: [0.4, 0.4], rows: 2, lip: 0.4, win: { side: rows(1.2, 0.5, 1), front: rows(1.2, 0.5) } };
  const h4: HouseSpec = {
    x0: -5.2, x1: 1.0, y0: base + 8, y1: base + 10.5, w: 3.7, front: -0.12, cutFront: [0.7, 0.9], rows: 2, lip: 0.45,
    win: { front: { y0: 1.05, y1: 1.95, w: 0.72, gap: 0.12, margin: 0.12, lit: 0.12 }, corner: { y0: 1.05, y1: 1.95, w: 0.6, gap: 0.1, margin: 0.1 }, side: { y0: 1.05, y1: 1.9, w: 0.75, gap: 0.16, margin: 1.8, lit: 0.15 } }
  };
  for (const h of [h1, h2, h3, h4]) house(b, { ...h, roof }, white);
  b.addHit([-22.8, base, -6.8], [2.6, base + 5.4, 6.8]);
  b.addHit([-8.4, base + 5.4, -4.6], [1.4, base + 10.5, 4.6]);
  // Nocken der Brücke bis zur Bordwand
  b.whole(() => {
    white();
    b.both(() => {
      b.box(-0.6, base + 7.98, 5.6, 2.4, 0.16, 4.2, { bottom: true });
      b.box(0.55, base + 8.1, 5.6, 0.1, 1.05, 4.2);
      b.box(-0.6, base + 8.1, 7.65, 2.4, 1.05, 0.1);
      b.cyl([-0.5, base + 5.4, 7.0], [-0.5, base + 8, 7.0], 0.09, 0.09, 8);
      lifebuoy(b, 0.62, base + 8.6, 5.4, Math.PI / 2);
    });
  });
  b.both(() => {
    door(b, -19, base, 7.22, 0, 0x7d7f75);
    door(b, -12, base + 2.75, 6.22, 0, 0x7d7f75);
    rail(b, [[-22.8, base + 2.75, 7.0], [2.6, base + 2.75, 7.0]], { step: 1.9 });
    rail(b, [[-21.3, base + 5.4, 6.3], [-8.8, base + 5.4, 6.3]], { step: 1.8 });
    rail(b, [[-8.2, base + 8, 5.1], [-1.9, base + 8, 5.1]], { step: 1.6 });
    // Rettungsboote in ihren Davits
    for (const x of [-17.6, -9.4]) {
      tender(b, x, base + 5.75, 5.5, 6.6);
      b.whole(() => {
        white();
        for (const d of [-2.3, 2.3]) b.tube([[x + d, base + 5.4, 4.3], [x + d, base + 7.4, 4.5], [x + d, base + 8.15, 5.3], [x + d, base + 7.95, 6.0]], 0.1, 7);
      });
    }
    vent(b, -20.6, base + 5.4, 2.6, 0.42, 1.7, 0xb9b7ab);
    vent(b, -10.2, base + 5.4, 2.4, 0.42, 1.7, 0xb9b7ab);
    raft(b, -3.6, base + 10.5, 2.3, 0);
  });
  rail(b, [[-22.9, base + 2.75, 7.0], [-22.9, base + 2.75, -7.0]], { step: 1.9 });
  rail(b, [[-21.4, base + 5.4, 6.2], [-21.4, base + 5.4, -6.2]], { step: 1.9 });
  // Kamin mit dunkler Kappe und Band
  const funnel: P2[] = Array.from({ length: 20 }, (_, i): P2 => [-14.4 + Math.cos((i / 20) * Math.PI * 2) * 2.5, -Math.sin((i / 20) * Math.PI * 2) * 1.7]);
  const lean = (k: number, dx: number): P2[] => funnel.map((p) => [-14.4 + dx + (p[0] + 14.4) * k, p[1] * k]);
  b.paint(0x33393a, { rough: 0.55, wear: 0.8, panel: 0.3, rust: 0.3 }).prism(funnel, base + 5.35, base + 9.4, { top: lean(0.95, -0.35), cap: false, rows: 2 });
  b.paint(0xa9a08a, { rough: 0.5, wear: 0.8, rust: 0.3 }).prism(lean(0.95, -0.35), base + 9.4, base + 10.8, { top: lean(0.92, -0.48), cap: false });
  b.paint(0x141617, { rough: 0.9, wear: 0.6 }).prism(lean(0.92, -0.48), base + 10.8, base + 12.4, { top: lean(0.9, -0.62) });
  b.addShade([-16.9, base + 5.3, -1.7], [-11.9, base + 12.4, 1.7]);
  b.addHit([-16.9, base + 5.3, -1.7], [-11.9, base + 12.2, 1.7]);
  // Signalmast auf dem Steuerhaus
  b.whole(() => {
    buff();
    b.cyl([-3.2, base + 10.5, 0], [-3.4, base + 17.6, 0], 0.16, 0.08, 10);
    yard(b, -3.3, base + 14.6, 2.4, 0.05);
    b.box(-2.7, base + 12.6, 0, 0.9, 0.08, 0.7, { bottom: true });
    b.cyl([-2.3, base + 10.6, 0], [-3.25, base + 14, 0], 0.05, 0.05, 6);
  });
  whip(b, -4.6, base + 10.5, 2.6, 5.2, -0.3);

  // Luken mit Persenning, dazwischen Ladepfosten
  const hatches: [number, number, number][] = [[-45, 9.5, 7], [-31.6, 9.5, 8], [11.6, 10.5, 8.4], [26.4, 10.5, 8], [40, 8, 6.2]];
  hatches.forEach(([x, long, broad], i) => {
    const y = at(x) - 0.05;
    b.paint(0x6c6f66, { rough: 0.7, wear: 1, panel: 0.4, rust: 0.55 }).soft(x, y, 0, long, 1.15, broad, 0.08, 1);
    b.addShade([x - long / 2, y, -broad / 2], [x + long / 2, y + 1.2, broad / 2]);
    b.paint(i % 2 ? 0x4b5145 : 0x545748, { rough: 0.95, wear: 0.6 }).soft(x, y + 1.13, 0, long + 0.16, 0.2, broad + 0.16, 0.1, 2);
    b.paint(0x2c2f2c, { rough: 0.9 });
    b.fine(() => { for (let k = 1; k < 4; k++) b.box(x - long / 2 + (long * k) / 4, y + 1.33, 0, 0.1, 0.05, broad + 0.1); });
  });
  /** Paar Ladepfosten mit Querträger und vier Bäumen */
  const posts = (x: number, tall: number, reach: number): void => {
    const y = at(x) - 0.05;
    b.whole(() => {
      buff();
      b.box(x, y, 0, 2.6, 1.0, 9.4);
      b.both(() => b.cyl([x, y + 0.9, 3.9], [x, y + tall, 3.9], 0.42, 0.3, 14));
      b.box(x, y + tall - 1.3, 0, 0.6, 0.6, 7.8, { bottom: true });
      for (const side of [-1, 1]) for (const dir of [-1, 1]) {
        const foot: V3 = [x + dir * 0.6, y + 2.1, side * 3.6];
        const tip: V3 = [x + dir * reach, y + tall * 0.72, side * 2.6];
        b.cyl(foot, tip, 0.17, 0.12, 9);
        rope(b, [x, y + tall - 0.3, side * 3.9], tip, 0.1, 0.03);
        rope(b, tip, [tip[0], y + 3.2, tip[2]], 0, 0.025);
        b.paint(0x2b2a27, STEEL).ball([tip[0], y + 3.0, tip[2]], 0.16, 0.26, 0.12, 8, 6);
        buff();
      }
    });
    b.addShade([x - 1.3, y, -4.7], [x + 1.3, y + 1, 4.7]);
    b.addHit([x - 0.6, y, -4.4], [x + 0.6, y + tall, 4.4]);
    for (const dir of [-1, 1]) winch(b, x + dir * 0.7, y + 0.95, 0, 1.7, 0.36, 0x51584f);
  };
  posts(-38.4, 12.5, 7.6);
  posts(19, 13.5, 8.2);
  posts(33.6, 12.5, 6.8);
  // Vormast steht auf dem Querträger
  b.whole(() => {
    buff();
    b.cyl([33.6, at(33.6) + 11, 0], [33.6, at(33.6) + 20, 0], 0.2, 0.09, 10);
    yard(b, 33.6, at(33.6) + 16, 1.6, 0.05);
  });
  rope(b, [33.6, at(33.6) + 19.5, 0], [59, castle(0.98) + 1.2, 0], 0.5, 0.03);
  rope(b, [33.6, at(33.6) + 19.5, 0], [-3.4, base + 17.2, 0], 0.9, 0.03);

  // Decksladung: Kisten und Fahrzeuge unter Planen, festgezurrt
  const cargo: [number, number, number, number, number, number][] = [
    [6.8, 5.6, 3.4, 1.9, 1.9, 0x6e6148], [11.4, 6.0, 4.6, 2.1, 2.0, 0x4d5346], [17.0, 6.0, 0.1, 0.1, 0.1, 0x4d5346], [24.0, 5.9, 3.0, 2.2, 2.1, 0x6e6148],
    [28.4, 5.7, 4.2, 1.9, 2.0, 0x4d5346], [-30.5, 6.0, 4.6, 2.1, 2.1, 0x4d5346], [-34.9, 5.9, 2.6, 1.8, 1.9, 0x6e6148], [-46.5, 5.2, 4.0, 1.9, 1.9, 0x6e6148]
  ];
  for (const [x, z, long, tall, broad, color] of cargo) {
    if (long < 1) continue;
    const y = at(x) - 0.04;
    b.both(() => {
      const canvas = color === 0x4d5346;
      b.paint(color, { rough: canvas ? 0.95 : 0.8, wear: canvas ? 0.4 : 1 }).soft(x, y, z, long, tall, broad, canvas ? 0.32 : 0.05, canvas ? 3 : 1);
      b.fine(() => { for (const k of [-0.3, 0.3]) b.paint(0x2c2f2c, { rough: 0.9 }).box(x + long * k, y, z, 0.08, tall + 0.04, broad + 0.06); });
    });
  }

  // Hinteres Deckshaus mit Reserveruder
  const poop = (x: number): number => main(hull.station(x, 6)) + 2.18;
  house(b, { x0: -57.5, x1: -51, y0: poop(-54), y1: poop(-54) + 2.4, w: 3.2, cutBack: [0.9, 0.9], cutFront: [0.4, 0.4], roof, lip: 0.25, win: { side: rows(1.1, 0.4, 0.8) } }, white);
  vent(b, -50, poop(-50), 2.2, 0.3, 1.3, 0xb9b7ab);
  vent(b, -50, poop(-50), -2.2, 0.3, 1.3, 0xb9b7ab);
  raft(b, -54, poop(-54) + 2.4, 1.2, 0);

  // Back: Ankerspill, Poller, Reling
  winch(b, 53.4, castle(0.93) - 0.03, 0, 2.4, 0.5, 0x51584f);
  b.both(() => {
    bollards(b, 50, castle(0.905), 4.3, 1.2);
    bollards(b, -48.4, main(0.11) + 2.2, 5.0, 1.1);
    bollards(b, 45, at(45), 6.1, 1.1);
    vent(b, 49.6, castle(0.9), 2.4, 0.34, 1.4, 0xb9b7ab);
  });
  hullRail(b, hull, fore + 0.004, 0.985, { in: 0.12, step: 1.8 });
  hullRail(b, hull, aft + 0.01, 0.31, { in: 0.12, step: 2.1 });
  hullRail(b, hull, 0.53, fore - 0.012, { in: 0.12, step: 2.1 });
  hullRail(b, hull, 0.004, aft - 0.004, { in: 0.12, step: 1.8 });
  anchors(b, hull, 54.5, 6.6, 1.15);
  portholes(b, hull, 3.6, Array.from({ length: 9 }, (_, i) => mix(-22, 1, i / 8)), 0.2, 0.35);
  staff(b, 60.3, castle(0.985) - 0.05, 3.2);
  staff(b, -60.4, main(0) + 2.2, 3.6);

  hull.boxes(b, [0, 0.2, 0.75, 1]);
  const spin = new Builder(43);
  radarBar(spin, 2.4);
  return {
    build: b, hull, floor: 2.7, skin: 0x24292b, shade: 1,
    look: { bottom: 0x4f221b, bootTop: 0.9, frame: 1.5, tear: 1 },
    lamps: [
      { x: -3.4, y: base + 17.7, z: 0, color: WHITE, size: 2 }, { x: 33.6, y: at(33.6) + 20.1, z: 0, color: WHITE, size: 2 },
      { x: 0.4, y: base + 9.4, z: 7.7, color: GREEN, size: 1.3 }, { x: 0.4, y: base + 9.4, z: -7.7, color: RED, size: 1.3 },
      { x: -22.9, y: base + 5.0, z: 3, color: WARM, size: 1.4 }, { x: -22.9, y: base + 5.0, z: -3, color: WARM, size: 1.4 },
      { x: 2.9, y: base + 5.0, z: 3, color: WARM, size: 1.4 }, { x: 2.9, y: base + 5.0, z: -3, color: WARM, size: 1.4 }, { x: -60.4, y: main(0) + 5.9, z: 0, color: WHITE, size: 1 }
    ],
    spin: { build: spin, x: -2.7, y: base + 12.8, z: 0, speed: 1.9 }
  };
}
