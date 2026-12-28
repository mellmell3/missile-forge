/** Schlauchboot (7 m) und Schnellboot (15 m): werden aus nächster Nähe gesehen, darum runde, feine Teile. */
import { Builder, mix, smooth, type V3 } from './ship-build.ts';
import { Hull, taper, tuck } from './ship-hull.ts';
import { louvre, rail, ring, strake, whip } from './ship-kit.ts';
import { GREEN, RED, WHITE, type ShipModel } from './ship-types.ts';

export function dinghy(): ShipModel {
  const b = new Builder(11);
  const hull = new Hull({
    length: 7, stations: 40,
    nodes: [
      { y: (s) => -0.46 + 0.12 * smooth(0.3, 0, s) + 0.72 * smooth(0.55, 1, s) ** 1.6, w: () => 0.015 },
      { y: (s) => 0.02 + 0.4 * smooth(0.45, 1, s), w: (s) => 0.96 * taper(0.5, 2)(s), rows: 5, crease: true, curve: (t) => t ** 0.9 },
      { y: (s) => 0.4 + 0.34 * smooth(0.5, 1, s), w: (s) => 1.12 * taper(0.55, 2.3)(s), rows: 4 }
    ],
    stem: (y) => -0.5 - 0.35 * (1 - Math.min(1, Math.max(0, (y + 0.1) / 0.8))),
    stern: () => 0.45,
    decks: [{ s0: 0, s1: 0.94, y: (s) => 0.27 + 0.2 * smooth(0.6, 0.95, s), edge: 0.02, cells: 6 }]
  });
  hull.build(b, {
    side: () => b.paint(0x596064, { rough: 0.42, wear: 0.6, kind: 1 }),
    deck: () => b.paint(0x43484a, { rough: 0.9, wear: 0.9 })
  });

  // Schlauch als Hufeisen: Heck Backbord → Bug → Heck Steuerbord
  const R = 0.275;
  const W = 1.4 - R;
  const line = (t: number): V3 => {
    // t 0…1 je Seite, 1 = Bugspitze
    const flat = 0.6;
    if (t < flat) return [mix(-3.42, 0.95, t / flat), 0.4 + 0.03 * (t / flat), W];
    const a = ((t - flat) / (1 - flat)) * Math.PI * 0.5;
    return [0.95 + Math.sin(a) ** 0.92 * (3.5 - R - 0.95), 0.43 + 0.4 * Math.sin(a) ** 2.2, W * Math.cos(a) ** 0.86];
  };
  const path: V3[] = [];
  const M = 44;
  for (let i = 0; i <= M; i++) path.push(line(i / M));
  for (let i = M - 1; i >= 0; i--) {
    const p = line(i / M);
    path.push([p[0], p[1], -p[2]]);
  }
  const hide = { rough: 0.62, wear: 0.75 } as const;
  b.paint(0x5a6266, hide).tube(path, R, 26, {
    // Enden laufen kegelig aus
    caps: true, radius: (t) => mix(0.34, 1, Math.min(1, Math.min(t, 1 - t) / 0.055) ** 0.7)
  });
  b.both(() => {
    // Nahtbänder zwischen den Kammern
    b.paint(0x3c4245, hide);
    for (const t of [0.09, 0.3, 0.52, 0.76, 0.93]) {
      const [p, q] = [line(t - 0.006), line(t + 0.006)];
      b.cyl(p, q, R + 0.006, R + 0.006, 24, 0);
    }
    // Scheuerleiste aussen
    b.paint(0x15181a, { rough: 0.8, wear: 0.7 });
    const around = (t: number, angle: number, r: number): V3 => {
      const p = line(t);
      const q = line(t - 0.01);
      const [dx, dz] = [p[0] - q[0], p[2] - q[2]];
      const l = Math.hypot(dx, dz) || 1;
      return [p[0] - (dz / l) * Math.cos(angle) * r, p[1] + Math.sin(angle) * r, p[2] + (dx / l) * Math.cos(angle) * r];
    };
    const outer: V3[] = [];
    for (let i = 2; i < M; i++) outer.push(around(i / M, -0.08, R));
    const [tipX, tipY] = around(1, -0.08, R);
    outer.push([tipX, tipY, 0]);
    b.tube(outer, 0.045, 8, {});
    // Halteleine in Bögen mit Laschen
    const loops = 7;
    for (let i = 0; i <= loops; i++) {
      const t0 = mix(0.09, 0.93, i / loops);
      b.paint(0x1b1f21, { rough: 0.85 }).ball(around(t0, 0.75, R), 0.055, 0.045, 0.055, 10, 6);
      if (i === loops) break;
      const cord: V3[] = [];
      for (let k = 0; k <= 8; k++) cord.push(around(mix(t0, mix(0.09, 0.93, (i + 1) / loops), k / 8), 0.75 - 0.55 * Math.sin((k / 8) * Math.PI), R + 0.018));
      b.paint(0xa9a698, { rough: 0.9 }).tube(cord, 0.013, 5, { thin: true });
    }
    // Ventile und Griffe
    b.paint(0x0f1112, { rough: 0.5 });
    for (const t of [0.2, 0.62]) {
      const p = line(t);
      b.cyl([p[0], p[1] + R * 0.72, p[2] - R * 0.7], [p[0], p[1] + R * 0.8, p[2] - R * 0.78], 0.035, 0.035, 12);
    }
    b.tube([[-1.9, 0.62, W - 0.1], [-1.86, 0.74, W - 0.1], [-1.66, 0.74, W - 0.1], [-1.62, 0.62, W - 0.1]], 0.016, 6, { thin: true });
  });

  // Heckspiegel mit Aussenborder
  b.paint(0x5a6064, { rough: 0.5, wear: 0.6 }).soft(-2.98, 0.0, 0, 0.09, 0.72, 1.7, 0.035, 2);
  b.whole(() => {
    b.paint(0x3a4045, { rough: 0.28, wear: 0.35 });
    // Haube: nach hinten schmaler, Oberkante gewölbt
    b.soft(-3.33, 0.86, 0, 0.62, 0.5, 0.42, 0.13, 5, (p) => {
      const k = (p[1] - 0.86) / 0.5;
      const aft = Math.max(0, (-3.33 - p[0]) / 0.31);
      return [p[0] - 0.05 * k, p[1] - 0.07 * aft * k, p[2] * (1 - 0.2 * aft - 0.1 * (1 - k))];
    });
    b.paint(0x6d7478, { rough: 0.35, metal: 0.3, wear: 0.4 }).soft(-3.32, 0.82, 0, 0.64, 0.075, 0.44, 0.03, 2);
    b.paint(0x25292c, { rough: 0.45, metal: 0.3, wear: 0.5 });
    b.soft(-3.3, 0.1, 0, 0.36, 0.74, 0.2, 0.07, 3);
    b.soft(-3.34, -0.62, 0, 0.26, 0.8, 0.09, 0.04, 2);
    b.soft(-3.42, -0.18, 0, 0.5, 0.03, 0.32, 0.014, 1);
    b.tube([[-3.05, -0.62, 0], [-3.2, -0.62, 0], [-3.4, -0.62, 0], [-3.6, -0.62, 0]], 0.09, 12, { caps: true, radius: (t) => 0.35 + 0.65 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) });
    b.both(() => b.box(-3.05, 0.42, 0.13, 0.16, 0.34, 0.03, { bottom: true }));
    b.paint(0x7f8689, { rough: 0.3 }).quad([-3.6, 1.06, 0.212], [-3.1, 1.06, 0.212], [-3.12, 1.1, 0.212], [-3.62, 1.1, 0.212]);
  });
  b.addShade([-3.65, 0.1, -0.25], [-3.0, 1.35, 0.25]);

  // Steuerstand
  const plate = { rough: 0.5, wear: 0.6 } as const;
  b.paint(0x848b8e, plate).soft(-0.25, 0.22, 0, 0.62, 0.92, 0.78, 0.09, 4, (p) => [p[0] - Math.max(0, (p[1] - 0.6) * 0.28) * (p[0] > -0.25 ? 1 : 0.2), p[1], p[2]]);
  b.addShade([-0.56, 0.22, -0.39], [0.06, 1.14, 0.39]);
  // Armaturen, schwach leuchtend
  b.paint(0x141719, { rough: 0.35 }).quad([-0.52, 1.16, -0.3], [-0.52, 1.16, 0.3], [-0.38, 1.155, 0.3], [-0.38, 1.155, -0.3]);
  b.paint(0x4fd6c4, { rough: 0.3, glow: 0.35 });
  b.quad([-0.568, 0.94, -0.24], [-0.568, 0.94, -0.04], [-0.565, 1.06, -0.04], [-0.565, 1.06, -0.24]);
  b.paint(0xffa24a, { rough: 0.3, glow: 0.3 });
  b.quad([-0.568, 0.96, 0.06], [-0.568, 0.96, 0.14], [-0.565, 1.04, 0.14], [-0.565, 1.04, 0.06]);
  // Scheibe, gewölbt, mit Rahmen
  const pane = (y: number, dx: number, w: number): V3[] => Array.from({ length: 13 }, (_, i): V3 => {
    const a = mix(-1, 1, i / 12);
    return [0.05 + dx - 0.2 * a * a, y, -a * w];
  });
  b.glass().surface([pane(1.1, -0.1, 0.36), pane(1.28, -0.2, 0.35), pane(1.46, -0.31, 0.32)]);
  b.paint(0x1a1d1f, { rough: 0.4 });
  const top = pane(1.46, -0.31, 0.32);
  b.tube([pane(1.1, -0.1, 0.36)[0]!, ...top, pane(1.1, -0.1, 0.36)[12]!], 0.015, 7, {});
  // Steuerrad und Gashebel
  b.at({ x: -0.68, y: 0.94, z: 0, ry: Math.PI / 2, rx: 0 }, () => {
    ring(b, [0, 0, 0], 0.17, 0.016, 0x101213, 22, 7);
    for (let i = 0; i < 3; i++) b.cyl([0, 0, 0.02], [Math.cos(i * 2.09 + 0.5) * 0.17, Math.sin(i * 2.09 + 0.5) * 0.17, 0], 0.011, 0.011, 5, 0);
  });
  b.paint(0x202426, { rough: 0.4, metal: 0.3 }).cyl([-0.55, 0.94, 0], [-0.69, 0.94, 0], 0.025, 0.02, 8);
  b.soft(-0.5, 1.08, 0.33, 0.14, 0.09, 0.08, 0.02, 2);
  b.cyl([-0.5, 1.15, 0.33], [-0.54, 1.29, 0.33], 0.012, 0.018, 7);
  rail(b, [[0.1, 0.34, -0.42], [0.1, 0.34, 0.42]], { h: 0.92, wires: 1, step: 0.84, r: 0.018, color: 0x9a9fa1 });

  // Sitzbank, Rahmen, Ladung
  b.paint(0x747b7e, plate).soft(-1.32, 0.22, 0, 0.86, 0.5, 0.5, 0.07, 3);
  b.paint(0x2c3032, { rough: 0.8, wear: 0.5 }).soft(-1.3, 0.7, 0, 0.92, 0.15, 0.46, 0.065, 4);
  b.soft(-1.72, 0.82, 0, 0.13, 0.42, 0.44, 0.06, 3);
  b.addShade([-1.76, 0.22, -0.25], [-0.88, 0.86, 0.25]);
  b.whole(() => {
    b.paint(0x7d8588, { rough: 0.35, metal: 0.55, wear: 0.4 });
    const arch = (x: number, h: number): V3[] => [[x + 0.3, 0.4, -0.92], [x + 0.14, 1.2, -0.84], [x, h - 0.12, -0.72], [x - 0.02, h, -0.58], [x - 0.02, h, 0], [x - 0.02, h, 0.58], [x, h - 0.12, 0.72], [x + 0.14, 1.2, 0.84], [x + 0.3, 0.4, 0.92]];
    b.tube(arch(-2.55, 1.82), 0.028, 10, {});
    b.both(() => b.cyl([-2.48, 1.35, 0.8], [-1.95, 0.45, 0.93], 0.02, 0.02, 8));
    b.cyl([-2.57, 1.82, 0], [-2.57, 2.05, 0], 0.018, 0.018, 7);
    b.paint(0xc9ccc8, { rough: 0.35 }).cyl([-2.57, 2.05, 0], [-2.57, 2.12, 0], 0.03, 0.03, 10);
    b.paint(0x1c2022, { rough: 0.45 }).soft(-2.55, 1.84, 0.34, 0.16, 0.12, 0.2, 0.03, 2);
    b.paint(0xbfc3c1, { rough: 0.4, wear: 0.3 }).ball([-2.56, 1.93, -0.34], 0.14, 0.09, 0.14, 16, 8);
    whip(b, -2.55, 1.8, 0.6, 1.5, -0.35);
  });
  // Tank und Kanister
  b.paint(0x5b2a22, { rough: 0.5, wear: 0.8 }).soft(-2.35, 0.25, 0.5, 0.52, 0.3, 0.36, 0.07, 3);
  b.paint(0x39402f, { rough: 0.6, wear: 0.8 });
  for (const z of [-0.36, -0.58]) b.soft(-2.4, 0.25, z, 0.34, 0.44, 0.17, 0.04, 2);
  b.paint(0x17191a, { rough: 0.7 });
  b.tube([[-2.6, 0.42, 0.45], [-2.8, 0.55, 0.3], [-2.95, 0.78, 0.15], [-3.1, 0.86, 0.08]], 0.018, 6, {});
  // Plane über der Ladung im Bug, mit Gurten
  const heap = (x: number, z: number): number => {
    const e = Math.max(0, 1 - (Math.abs(x - 1.25) / 0.92) ** 3.2) * Math.max(0, 1 - (Math.abs(z) / 0.72) ** 3.2);
    return hull.deck(hull.station(x, 0.3)) + 0.004 + 0.4 * e ** 0.45 * (0.88 + 0.1 * Math.sin(x * 5.1 + z * 3) + 0.07 * Math.sin(z * 9 - x * 4));
  };
  /** Zum Bug hin schmaler, wie der Boden darunter */
  const slim = (x: number): number => 1 - 0.42 * smooth(1.1, 2.2, x);
  b.paint(0x5a6250, { rough: 0.88, wear: 0.9 });
  const cloth: V3[][] = [];
  for (let j = 0; j <= 18; j++) cloth.push(Array.from({ length: 23 }, (_, i): V3 => {
    const [x, z] = [mix(0.33, 2.17, i / 22), mix(0.72, -0.72, j / 18)];
    return [x, heap(x, z), z * slim(x)];
  }));
  b.surface(cloth, { uv: (p) => [p[0], p[2]] });
  b.addShade([0.42, 0.24, -0.62], [2.08, 0.62, 0.62]);
  b.paint(0x14160f, { rough: 0.8 });
  for (const x of [0.85, 1.65]) b.tube(Array.from({ length: 15 }, (_, i): V3 => {
    const z = mix(0.72, -0.72, i / 14);
    return [x, heap(x, z) + 0.008, z * slim(x)];
  }), 0.02, 5, {});
  // Paddel und Tauwerk
  b.paint(0x8a7a5a, { rough: 0.7 }).cyl([-0.4, 0.36, 0.72], [1.1, 0.4, 0.76], 0.018, 0.018, 7);
  b.paint(0x2b2f31, { rough: 0.6 }).soft(1.3, 0.36, 0.77, 0.42, 0.03, 0.17, 0.013, 2);
  for (let k = 0; k < 3; k++) b.at({ x: 2.52, y: 0.4 + k * 0.045, z: 0, rx: Math.PI / 2 }, () => ring(b, [0, 0, 0], 0.15 - k * 0.012, 0.024, 0x8a8674, 18, 6));

  b.addHit([-3.6, -0.5, -1.4], [1.6, 0.7, 1.4]);
  b.addHit([1.6, -0.5, -1.0], [3.5, 1.0, 1.0]);
  b.addHit([-2.7, 0.7, -0.75], [0.1, 1.5, 0.75]);
  return {
    build: b, hull, floor: 0.4, skin: 0x33383b, shade: 0.16,
    look: { bottom: 0x23282b, bootTop: 0.04, frame: 0.35, tear: 0.17 },
    lamps: [{ x: -2.57, y: 2.15, z: 0, color: WHITE, size: 0.5 }, { x: 2.75, y: 1.02, z: 0.2, color: GREEN, size: 0.26 }, { x: 2.75, y: 1.02, z: -0.2, color: RED, size: 0.26 }],
    trim: { angle: 0.055, pivot: -2.4, lift: 0.1 }
  };
}

export function speedboat(): ShipModel {
  const b = new Builder(12);
  const sheer = (s: number): number => 1.32 + 0.42 * Math.sin(Math.min(1, s * 1.12) * Math.PI * 0.62) - 0.1 * smooth(0.75, 1, s);
  const wide = (s: number): number => 2.1 * taper(0.4, 2.15)(s) * tuck(0.9, 0.25)(s);
  const hull = new Hull({
    length: 15, stations: 60,
    nodes: [
      { y: (s) => -0.78 + 1.0 * smooth(0.5, 1, s) ** 1.7, w: () => 0.02 },
      { y: (s) => 0.02 + 0.72 * smooth(0.35, 1, s) ** 1.4, w: (s) => 1.72 * taper(0.42, 1.8)(s) * tuck(0.94, 0.2)(s), rows: 7, crease: true, curve: (t) => t ** 0.92 },
      { y: (s) => mix(0.08 + 0.72 * smooth(0.35, 1, s) ** 1.4, sheer(s), 0.08), w: (s) => 1.84 * taper(0.42, 1.8)(s) * tuck(0.94, 0.2)(s), rows: 1, crease: true },
      { y: (s) => sheer(s) - 0.2, w: wide, rows: 6, curve: (t, s) => t ** (0.72 + 0.7 * smooth(0.5, 1, s)), crease: true },
      { y: sheer, w: (s) => Math.max(0, wide(s) - 0.07 * Math.min(1, (1 - s) * 12)), rows: 1 }
    ],
    stem: (y) => -3.4 * (1 - Math.min(1, Math.max(0, (y + 0.8) / 2.5))) ** 1.35,
    stern: (y) => (y < 0.55 ? 0 : 0.55 * (y - 0.55)),
    decks: [
      { s0: 0.045, s1: 0.36, y: sheer, hole: 1.42, cells: 4, edge: 0.01 },
      { s0: 0.36, s1: 1, y: sheer, cells: 10, edge: 0.01 }
    ]
  });
  const gloss = { rough: 0.2, wear: 0.35, kind: 1 } as const;
  const deck = (): unknown => b.paint(0x7d8387, { rough: 0.55, wear: 0.6 });
  hull.build(b, { side: () => b.paint(0x222a31, gloss), deck });
  // Zierstreifen über der Kimm und Scheuerleiste
  b.paint(0x6e2c22, { rough: 0.4, wear: 0.5 });
  b.both(() => {
    const a: V3[] = [];
    const c: V3[] = [];
    for (let i = 0; i <= 34; i++) {
      const s = mix(0.01, 0.93, i / 34);
      const y = sheer(s) - 0.44 + 0.1 * s;
      const h = 0.07;
      for (const [list, yy] of [[a, y], [c, y + h]] as const) list.push([hull.x(s, yy), yy, hull.half(s, yy) + 0.012]);
    }
    b.surface([a, c]);
  });
  b.paint(0x9aa0a2, { rough: 0.3, metal: 0.8, wear: 0.4 });
  strake(b, hull, (s) => sheer(s) - 0.11, 0.032, 0.0, 0.995, 48, 8);
  // Fenster im Rumpf
  b.both(() => {
    for (const [s0, s1] of [[0.53, 0.63], [0.65, 0.75]] as const) {
      const row = (y: number, a: number, c: number): V3[] => Array.from({ length: 9 }, (_, i): V3 => {
        const s = mix(a, c, i / 8);
        const yy = y + 0.12 * (s - 0.5);
        return [hull.x(s, yy), yy, hull.half(s, yy) + 0.014];
      });
      b.glass().surface([row(1.02, s0 + 0.008, s1 - 0.018), row(1.13, s0, s1 - 0.006), row(1.24, s0 + 0.012, s1)]);
    }
  });

  // Offenes Cockpit achtern: Boden, Wände, Bank, Motorabdeckung
  const [ca, cb] = [hull.x(0.045, 1.4), hull.x(0.36, 1.4)];
  const floorY = 0.62;
  b.paint(0x6a5743, { rough: 0.7, wear: 0.8 });
  b.surface(Array.from({ length: 7 }, (_, j) => Array.from({ length: 13 }, (_, i): V3 => [mix(ca, cb, i / 12), floorY, mix(1.42, -1.42, j / 6)])), { uv: (p) => [p[0], p[2]] });
  b.paint(0x50575b, { rough: 0.5, wear: 0.5 });
  b.both(() => {
    const at = (x: number, y: number): V3 => [x, y, 1.42];
    const top = (x: number): number => sheer(hull.station(x, 1.4));
    const xs = Array.from({ length: 9 }, (_, i) => mix(cb, ca, i / 8));
    b.surface([xs.map((x) => at(x, floorY)), xs.map((x) => at(x, top(x)))]);
  });
  b.quad([ca, floorY, -1.42], [ca, floorY, 1.42], [ca, sheer(0.045), 1.42], [ca, sheer(0.045), -1.42]);
  b.quad([cb, floorY, 1.42], [cb, floorY, -1.42], [cb, sheer(0.36), -1.42], [cb, sheer(0.36), 1.42]);
  b.quad([hull.x(0, 1.4), sheer(0) - 0.01, 1.8], [ca, sheer(0.045), 1.42], [ca, sheer(0.045), -1.42], [hull.x(0, 1.4), sheer(0) - 0.01, -1.8]);
  b.addShade([ca - 0.3, floorY, -1.6], [ca, 1.6, 1.6]);
  b.both(() => b.addShade([ca, floorY, 1.42], [cb, 1.5, 1.9]));
  const cushion = { rough: 0.75, wear: 0.4 } as const;
  b.paint(0x2a2f33, { rough: 0.5 }).soft(-6.25, floorY, 0, 0.95, 0.42, 2.7, 0.08, 3);
  b.paint(0x8f8a7e, cushion).soft(-6.22, 1.02, 0, 0.92, 0.16, 2.62, 0.07, 4);
  b.soft(-6.62, 1.1, 0, 0.18, 0.42, 2.62, 0.08, 4);
  b.addShade([-6.7, floorY, -1.35], [-5.76, 1.18, 1.35]);
  b.both(() => {
    // zwei Sitze hinter dem Steuerstand
    b.paint(0x2a2f33, { rough: 0.5 }).cyl([-3.2, floorY, 0.62], [-3.2, 1.05, 0.62], 0.09, 0.09, 12);
    b.paint(0x8f8a7e, cushion).soft(-3.2, 1.05, 0.62, 0.56, 0.16, 0.6, 0.07, 4);
    b.soft(-3.48, 1.15, 0.62, 0.17, 0.74, 0.58, 0.08, 4, (p) => [p[0] - (p[1] - 1.15) * 0.16, p[1], p[2]]);
    b.addShade([-3.6, 1.0, 0.32], [-2.9, 1.3, 0.92]);
  });
  // Badeplattform und drei Aussenborder
  b.paint(0x2a2f33, { rough: 0.6, wear: 0.6 }).soft(-7.42, 0.36, 0, 0.6, 0.12, 3.3, 0.05, 2);
  for (const z of [-1.05, 0, 1.05]) {
    b.whole(() => b.at({ x: -7.62, y: 0.02, z, s: 1.25 }, () => {
      b.paint(0x23282c, { rough: 0.24, wear: 0.35 });
      b.soft(-0.1, 0.78, 0, 0.62, 0.52, 0.42, 0.14, 4, (p) => {
        const aft = Math.max(0, (-0.1 - p[0]) / 0.31);
        const k = (p[1] - 0.78) / 0.52;
        return [p[0] - 0.05 * k, p[1] - 0.08 * aft * k, p[2] * (1 - 0.2 * aft)];
      });
      b.paint(0x9ba1a4, { rough: 0.3, metal: 0.4 }).soft(-0.1, 0.72, 0, 0.64, 0.08, 0.44, 0.03, 2);
      b.paint(0x2b3034, { rough: 0.45, metal: 0.3 }).soft(-0.08, 0.05, 0, 0.36, 0.7, 0.2, 0.07, 2);
      b.soft(-0.12, -0.75, 0, 0.26, 0.86, 0.1, 0.04, 2);
    }));
  }
  b.addShade([-8.1, 0.3, -1.4], [-7.4, 1.65, 1.4]);

  // Kajüte: flacher Keil mit dunkler Glasfront und Hardtop
  const base = (x: number): number => sheer(hull.station(x, 1.6)) - 0.02;
  const outline = (y: number, x0: number, x1: number, w: number, round: number): V3[] => {
    const pts: V3[] = [];
    for (let i = 0; i <= 26; i++) {
      const a = mix(-1, 1, i / 26);
      const k = Math.abs(a);
      // Seiten gerade, Front gerundet
      const x = k > 0.55 ? mix(x1 - round, x0, (k - 0.55) / 0.45) : x1 - round * (1 - Math.cos((k / 0.55) * Math.PI * 0.5)) ** 1.0;
      const z = k > 0.55 ? w : w * Math.sin((k / 0.55) * Math.PI * 0.5);
      pts.push([x, y, -Math.sign(a) * z]);
    }
    return pts;
  };
  const shell = { rough: 0.3, wear: 0.4 } as const;
  const low = outline(0, -2.45, 3.7, 1.52, 2.6).map((p): V3 => [p[0], base(p[0]), p[2]]);
  const sill = outline(2.02, -2.45, 2.75, 1.46, 2.2);
  const head = outline(2.66, -2.5, 0.75, 1.24, 1.15);
  b.paint(0x666d72, shell).surface([low, low.map((p, i): V3 => [mix(p[0], sill[i]![0], 0.55), mix(p[1], 2.02, 0.62), mix(p[2], sill[i]![2], 0.4)]), sill]);
  b.glass().surface([sill, sill.map((p, i): V3 => [mix(p[0], head[i]![0], 0.5), 2.36, mix(p[2], head[i]![2], 0.42)]), head]);
  // Streben im Glas
  b.paint(0x14181b, { rough: 0.35 });
  for (const i of [3, 7, 11, 15, 19, 23]) b.tube([sill[i]!, [mix(sill[i]![0], head[i]![0], 0.5), 2.365, mix(sill[i]![2], head[i]![2], 0.42)], head[i]!], 0.028, 7, {});
  b.tube(sill, 0.022, 7, {});
  // Hardtop mit gerundeter Kante
  const roof = (y: number, k: number): V3[] => outline(y, -3.6, 1.05, 1.38, 1.25).map((p): V3 => [mix(-1.4, p[0], k), y, p[2] * k]);
  b.paint(0x2a3035, { rough: 0.26, wear: 0.4 });
  b.surface([roof(2.64, 0.9), roof(2.66, 0.97), roof(2.7, 1), roof(2.75, 0.985), roof(2.79, 0.93), roof(2.83, 0.6), roof(2.845, 0.02)]);
  b.quad([-3.6, 2.7, -1.34], [-3.6, 2.7, 1.34], [-3.52, 2.79, 1.28], [-3.52, 2.79, -1.28]);
  b.addShade([-3.6, 2.6, -1.35], [0.9, 2.85, 1.35]);
  b.addShade([-2.45, 1.5, -1.45], [1.8, 2.6, 1.45]);
  // Rückwand mit Durchgang
  b.paint(0x50575b, { rough: 0.5 }).quad([-2.45, 1.45, -1.46], [-2.45, 1.45, -0.42], [-2.5, 2.66, -0.42], [-2.5, 2.66, -1.24]);
  b.quad([-2.45, 1.45, 0.42], [-2.45, 1.45, 1.46], [-2.5, 2.66, 1.24], [-2.5, 2.66, 0.42]);
  b.paint(0x0a0c0d, { rough: 0.8 }).quad([-2.3, floorY, -0.45], [-2.3, floorY, 0.45], [-2.3, 2.66, 0.45], [-2.3, 2.66, -0.45]);
  // Streben des Hardtops achtern
  b.paint(0x2a3035, { rough: 0.3 });
  b.both(() => b.surface([
    [[-3.5, 1.5, 1.62], [-2.95, 1.5, 1.62]], [[-3.3, 2.1, 1.5], [-2.8, 2.1, 1.5]], [[-3.45, 2.7, 1.28], [-2.7, 2.7, 1.28]]
  ]));
  // Dach: Luke, Radarbügel, Funk
  b.glass().soft(-0.9, 2.82, 0, 1.0, 0.05, 1.1, 0.02, 2);
  b.whole(() => {
    b.paint(0x2a3035, { rough: 0.3 });
    const arch: V3[] = [[-2.5, 2.76, 1.1], [-2.85, 3.15, 0.95], [-3.0, 3.3, 0.7], [-3.02, 3.34, 0], [-3.0, 3.3, -0.7], [-2.85, 3.15, -0.95], [-2.5, 2.76, -1.1]];
    b.tube(arch, 0.07, 12, {});
    b.paint(0xc3c6c3, { rough: 0.35, wear: 0.3 });
    b.ball([-3.0, 3.55, -0.42], 0.24, 0.2, 0.24, 20, 10);
    b.cyl([-3.0, 3.3, -0.42], [-3.0, 3.42, -0.42], 0.09, 0.09, 12);
    b.paint(0x1c2023, { rough: 0.4 }).cyl([-3.02, 3.34, 0], [-3.02, 3.85, 0], 0.025, 0.02, 8);
    whip(b, -2.9, 3.2, 0.85, 2.4, -0.6);
    whip(b, -2.9, 3.2, -0.85, 2.0, -0.5);
  });
  // Vorschiff: Luken, Klampen, Anker, Reling
  for (const [x, w] of [[4.35, 0.62], [5.5, 0.44]] as const) {
    b.paint(0x2a2f33, { rough: 0.4 }).soft(x, base(x) + 0.015, 0, w + 0.1, 0.05, w + 0.1, 0.02, 2);
    b.glass().soft(x, base(x) + 0.03, 0, w, 0.05, w, 0.02, 2);
  }
  b.paint(0xa8adae, { rough: 0.25, metal: 0.85, wear: 0.3 });
  b.both(() => {
    for (const x of [6.0, 0.2, -5.6]) {
      const z = hull.half(hull.station(x, 1.5), 1.5) - 0.16;
      b.cyl([x - 0.13, base(x) + 0.07, z], [x + 0.13, base(x) + 0.07, z], 0.018, 0.018, 7);
      for (const k of [-0.05, 0.05]) b.cyl([x + k, base(x), z], [x + k, base(x) + 0.07, z], 0.015, 0.015, 6);
    }
    const line: V3[] = [];
    for (let i = 0; i <= 12; i++) {
      const x = mix(2.9, 6.95, i / 12);
      const s = hull.station(x, 1.6);
      line.push([x, base(x) + 0.02, Math.max(0.02, hull.half(s, sheer(s)) - 0.1)]);
    }
    rail(b, line, { h: 0.4, wires: 2, step: 1.35, r: 0.014, color: 0x969c9e });
    louvre(b, -5.2, 0.98, wide(0.15) + 0.0, 0, 0.7, 0.2);
  });
  b.soft(7.0, base(7) + 0.02, 0, 0.5, 0.08, 0.16, 0.03, 2);

  hull.boxes(b, [0, 0.55, 0.8, 1]);
  b.addHit([-3.6, 1.4, -1.45], [2.2, 2.85, 1.45]);
  b.addRoom([-2.3, 1.5, -1.35], [2.2, 2.6, 1.35]);
  return {
    build: b, hull, floor: 0.9, skin: 0x1b2127, shade: 0.28,
    look: { bottom: 0x14181b, bootTop: 0.12, frame: 0.6, tear: 0.33 },
    lamps: [{ x: -3.02, y: 3.9, z: 0, color: WHITE, size: 0.8 }, { x: 5.6, y: 1.75, z: 0.75, color: GREEN, size: 0.45 }, { x: 5.6, y: 1.75, z: -0.75, color: RED, size: 0.45 }],
    trim: { angle: 0.052, pivot: -5.2, lift: 0.22 }
  };
}
