/** Transporter mit zwei Leitwerksträgern und offenem Heck: fängt die Filmkapseln. Von hinten und unten am schönsten. */
import {
  ALU, DARK, IRON, PAINT, SOOT, STEEL, blade, columns, curve, fillet, hull, look, mix, oval, smooth, steps, table, wing, wingY, type Plan, type Shape
} from './jet-kit.ts';
import { flapJoint, hullSeams, navLights, pair, upright, wingSeams, type JetDesign } from './jet-plan.ts';

/** Hier ist der Rumpf hinten offen */
const OPEN = 17;
const size = table([
  // s, halbe Breite, oben, unten
  [0, 0.1, 0.1, 0.1], [0.18, 0.52, 0.42, 0.55], [0.6, 0.92, 0.78, 0.98], [1.3, 1.22, 1.16, 1.3], [2.2, 1.42, 1.56, 1.5], [3.4, 1.54, 1.76, 1.62], [5, 1.58, 1.78, 1.66],
  [13, 1.58, 1.78, 1.66], [15.4, 1.56, 1.76, 1.6], [OPEN, 1.5, 1.72, 1.42]
]);
const body: Shape = {
  cy: () => 0,
  r: (c, sn, s) => { const [w, u, d] = size(s) as [number, number, number]; return oval(c, sn, w, u, d, 2.6, 3.4); }
};
/** Leitwerksträger */
const BX = 4.35;
const BY = 1.05;
const boom = curve([[5.4, 0.98], [6.4, 1.0], [8.4, 0.9], [11, 0.74], [14.5, 0.58], [19, 0.47], [23, 0.4], [25.2, 0.3], [26.2, 0.14], [26.4, 0.03]]);
const barrel: Shape = { cy: () => 0, r: (c, sn, s) => oval(c, sn, boom(s), boom(s) * 1.12, boom(s) * 1.12, 2.1) };

const WING_Y = 1.32;
/** bis zu den Motoren leicht abwärts, aussen aufwärts */
const rise = (x: number): number => (x < BX ? -0.055 * (x - 1.3) : -0.168 + 0.06 * (x - BX));
const AILERON = { from: 10.6, to: 15.8, hinge: 0.77 };
const wingPlan: Plan = {
  from: 0.9, to: 16.6, nose: 0.5, step: 0.6, chord: 14, tip: 0.8, knots: [BX - 0.9, BX, BX + 0.9],
  le: (x) => 6.7 + 0.075 * Math.max(0, x - BX), te: (x) => 11.0 - 0.135 * Math.max(0, x - BX), y: rise,
  thick: (x) => 0.72 - 0.032 * x, flaps: [{ from: 1.7, to: 3.5, hinge: 0.76 }, { from: 5.3, to: 10.3, hinge: 0.76 }, AILERON]
};
const RUDDER = { from: 0.5, to: 3.1, hinge: 0.6 };
const fin: Plan = {
  from: 0.25, to: 3.5, tip: 0.6, step: 0.24, chord: 12, knots: [0.5, 0.8], tone: [1, 1],
  le: (y) => 22.6 + 0.34 * (y - 0.3) - 1.9 * (1 - smooth(0.3, 1.2, y)) ** 1.7, te: (y) => 26.1 - 0.12 * (y - 0.3), thick: (y) => 0.3 - 0.05 * y, flaps: [RUDDER]
};
const ELEVATOR = { from: 0.15, to: 3.8, hinge: 0.62 };
const tail: Plan = { from: 0, to: BX, step: 0.5, chord: 11, le: () => 23.3, te: () => 25.75, thick: () => 0.24, flaps: [ELEVATOR] };
const TAIL_Y = BY + 0.42;
const PROP_R = 2.3;
const PROP_S = 4.75;

export const hauler: JetDesign = {
  length: 26.4, span: 33.2, origin: 9.6, seed: 61,
  hardpoint: [0, -1.7, 9.6],
  spin: { joint: 7, also: 8, rate: 62 },
  spots: { number: [3.2, 0.2, 1.1], tail: [24.6, 2.7, 0.9], kills: [4.6, 0.2, 0.3] },
  paint: {
    top: 0xa3a6a5, second: 0x969a99, belly: 0x8c908f, mark: 0x23282b, camo: [0.3, 0.3, 9], soft: 0.08,
    rough: 0.62, metal: 0.3, wear: 0.55, primer: 0x77803f, bare: 0xb9bbbc, bareMetal: 0.95
  },
  build(b) {
    const { skin: m, glass, sheet } = b;
    // ── Musterbogen ──
    const F = sheet.field(0, 0, 2048, 640, 0, 17.2, 0, 1);
    const WR = sheet.field(0, 640, 1024, 760, 6.4, 11.2, 0.8, 16.8);
    const WL = sheet.field(1024, 640, 1024, 760, 6.4, 11.2, 0.8, 16.8);
    const BM = sheet.field(0, 1400, 1300, 260, 5, 26.6, 0, 1);
    const FN = sheet.field(1300, 1400, 340, 400, 20.6, 26.3, 0.2, 3.6);
    const TP = sheet.field(1640, 1400, 360, 400, 23.2, 25.9, 0, 4.4);
    F.draw(() => {
      hullSeams(F, [1.4, 2.4, 3.6, 5, 6.4, 7.8, 9.2, 10.6, 12, 13.4, 14.8, 16.1], [[64, 1.4, 17], [36, 1.4, 17], [8, 1.4, 17], [-24, 1.4, 17], [-58, 1.4, 17]], 0.13);
      for (const t of pair(-6)) { F.hatch(4.1, t - 0.06, 5.2, t + 0.05, 10, 1); F.script(5.6, t, 0.6, 0.01, -0.6, 3); }
      // Bullaugen
      for (const t of pair(16)) for (const s of [6.0, 8.4, 11.2, 13.9]) F.toneRect(s, t - 0.02, s + 0.34, t + 0.02, -0.82, 8);
      for (let i = 0; i < 30; i++) F.streak(2 + sheet.random() * 13, 0.5 + (sheet.random() - 0.5) * 0.36, 0.8 + sheet.random() * 2.2, 0.006 + sheet.random() * 0.014, 0.22 + sheet.random() * 0.3);
      // gelbe Kante der Ladeöffnung: heller Streifen
      F.toneLine([[16.8, 0], [16.8, 1]], -0.6, 7, [22, 22]);
    });
    [WR, WL].forEach((f) => f.draw(() => {
      wingSeams(f, wingPlan, [0.13, 0.36, 0.58], [1.7, 3.4, 5.3, 6.6, 8, 9.3, 10.6, 11.9, 13.2, 14.5, 15.8]);
      f.hatch(8, 6, 8.6, 6.6); f.hatch(8, 9, 8.5, 9.6);
      f.soot(8.2, BX, 2.9, 0.75, 0.75);
      f.toneLine([[8.4, 1.6], [8.4, 14]], -0.4, 3, [18, 10]);
      for (let i = 0; i < 22; i++) f.streak(9 + sheet.random() * 1.2, 1.2 + sheet.random() * 14, 0.7 + sheet.random() * 1.1, 0.05 + sheet.random() * 0.16, 0.16 + sheet.random() * 0.25);
    }));
    BM.draw(() => {
      for (const s of [6.4, 7.6, 9.2, 11, 13, 15, 17, 19, 21, 23, 24.8]) BM.joint([[s, 0], [s, 1]], 0.6, 6);
      for (const t of [0.12, 0.38, 0.62, 0.88]) BM.joint([[6.4, t], [25, t]], 0.45, 5);
      for (const t of pair(-26)) BM.soot(7.4, t, 5.4, 0.1, 0.9);
      for (let i = 0; i < 26; i++) BM.streak(6.5 + sheet.random() * 8, sheet.random(), 1 + sheet.random() * 3, 0.01 + sheet.random() * 0.03, 0.2 + sheet.random() * 0.3);
    });
    FN.draw(() => { wingSeams(FN, fin, [0.2, 0.42], [0.9, 1.6, 2.4]); FN.toneLine([[21, 3.2], [26.3, 3.2]], -0.5, 18); });
    TP.draw(() => wingSeams(TP, tail, [0.22, 0.44], [1, 2, 3.1]));

    // ── Rumpf, hinten offen ──
    const angles = columns(72);
    hull(m, { body, rows: [0, 0.05, 0.12, 0.2, 0.32, 0.46, ...steps([0.6, 3.4], 0.24), ...steps([3.7, OPEN], 0.5)], map: F.map, angles, up: (y) => y + 0.35 });
    m.blob(0, 0, 0.03, 0.105, 0.105, 0.05, { look: PAINT }, 14);
    const inside = look(0x4a4f45, 0.1, 0.8);
    const ring = (i: number, k: number, s: number): readonly [number, number, number] => {
      const a = (i / 48) * 2 * Math.PI;
      const r = body.r(Math.cos(a), Math.sin(a), s) * k;
      return [Math.cos(a) * r, Math.sin(a) * r, s];
    };
    // Rand, Innenwand mit Spanten, Rückwand
    m.grid(48, 1, (i, j) => ring(i, j ? 0.92 : 1, OPEN), { closed: true, look: look(0xb08a2c, 0, 0.6), flip: false });
    m.grid(48, 12, (i, j) => ring(i, 0.92, OPEN - j * 0.55), { closed: true, look: inside, each: (p, _i, j) => { p.ao = mix(1, 0.35, j / 12); p.glow = -0.05; } });
    m.grid(48, 1, (i, j) => ring(i, j ? 0 : 0.92, OPEN - 6.6), { closed: true, look: DARK, ao: 0.2, poles: [false, true] });
    for (let i = 1; i < 11; i++) m.grid(48, 1, (k, j) => ring(k, j ? 0.84 : 0.92, OPEN - i * 0.6), { closed: true, look: look(0x5a5f53, 0.1, 0.7), ao: mix(0.8, 0.25, i / 11) });
    m.box(0, -1.22, OPEN - 3, 2.5, 0.08, 6, { look: look(0x55503f, 0, 0.85), ao: 0.6 }, 0.02);
    // Winde und zwei Mann am Heck
    m.box(0, -0.86, OPEN - 2.6, 1.0, 0.62, 0.8, { look: look(0x59604b, 0.3, 0.6), ao: 0.7 }, 0.05);
    m.place(0, -0.5, 0, 0, () => m.pipe([[-0.62, 0, OPEN - 2.2], [0.62, 0, OPEN - 2.2]], 0.24, { look: IRON, ao: 0.8 }, 14));
    for (const [x, s] of [[-1.0, OPEN - 0.9], [0.98, OPEN - 1.3]] as const) {
      m.blob(x, -0.62, s, 0.22, 0.44, 0.19, { look: look(0x55583f, 0, 0.9) }, 14);
      m.blob(x, -1.02, s, 0.2, 0.26, 0.17, { look: look(0x3f4335, 0, 0.9) }, 12);
      m.blob(x, -0.06, s, 0.13, 0.16, 0.14, { look: look(0xb9b6a8, 0, 0.6) }, 12);
    }
    b.glow.lamp(0, 1.2, OPEN - 2.4, [1, 0.62, 0.3], 0.9, 0.5);

    // ── Kanzel: Fensterband auf der Haut ──
    const pane = (s0: number, s1: number, a0: number, a1: number) => {
      m.grid(5, 3, (i, j) => {
        const s = mix(s0, s1, j / 3);
        const a = ((mix(a0, a1, i / 5)) * Math.PI) / 180;
        const r = body.r(Math.cos(a), Math.sin(a), s) + 0.012;
        return [Math.cos(a) * r, Math.sin(a) * r, s];
      }, { look: look(0x0b1013, 0.2, 0.08), flip: true });
    };
    m.both(() => {
      for (const [a0, a1] of [[62, 87], [38, 59], [14, 35]] as const) { pane(1.3, 1.95, a0, a1); pane(2.05, 2.75, a0, a1); }
      pane(0.62, 1.05, -62, -30); pane(2.9, 3.6, 22, 40);
    });

    // ── Tragflächen ──
    m.both((side) => {
      b.joints.push(flapJoint(wingPlan, AILERON, 0, WING_Y, 0, side));
      const f = side > 0 ? WR : WL;
      const plan: Plan = { ...wingPlan, over: f.map, under: f.map, flaps: [wingPlan.flaps![0]!, wingPlan.flaps![1]!, { ...AILERON, bone: b.joints.length }] };
      m.place(0, WING_Y, 0, 0, () => {
        wing(m, plan);
        const low: Shape = { cy: () => -WING_Y, r: body.r };
        fillet(m, plan, low, 0.3, 0.7, 1, { map: f.map });
        fillet(m, plan, low, 0.3, 0.6, -1, { map: f.map });
      });
      for (const x of [2.6, 6.6, 9.2]) m.box(x, WING_Y + rise(x) - 0.26, 10.3, 0.07, 0.2, 0.9, { look: PAINT, up: -1, edge: 0.3 }, 0.03);
    });

    // ── Seitenleitwerke auf den Trägern ──
    m.both((side) => {
      b.joints.push(flapJoint(fin, RUDDER, BX, BY, Math.PI / 2, side));
      m.place(BX, BY, 0, Math.PI / 2, () => {
        const plan = { ...fin, over: FN.map, under: FN.map, flaps: [{ ...RUDDER, bone: b.joints.length }] };
        wing(m, plan);
        for (const g of [1, -1] as const) fillet(m, { ...plan, from: 0.42 }, upright(barrel), 0.14, 0.06, g, { map: FN.map, up: () => 1 });
      });
      blade(m, BX, BY - 0.36, 23.4, 2.2, 0.85, 0.9, { up: -1, thick: 0.16, taper: 0.5 });
    });
    // ── Höhenleitwerk dazwischen ──
    m.both((side) => {
      b.joints.push(flapJoint(tail, ELEVATOR, 0, TAIL_Y, 0, side));
      m.place(0, TAIL_Y, 0, 0, () => wing(m, { ...tail, over: TP.map, under: TP.map, flaps: [{ ...ELEVATOR, bone: b.joints.length }] }));
    });

    // ── Motoren, Träger, Propeller ──
    m.both(() => m.place(BX, BY, 0, 0, () => {
      const sock = [...steps([5.4, 8.4], 0.5), ...steps([8.8, 26.4], 0.8)];
      m.turn(sock.map((s) => [boom(s), s, PAINT] as const), {
        seg: 40, sy: 1.12, each: (p, a, _j, _x, y, s) => { const uv = BM.map(Math.min(26.5, s), a / 40); p.u = uv[0]; p.v = uv[1]; p.up = y - BY + 0.25; }
      });
      m.turn([[0.55, 5.2, DARK], [0.6, 5.0, DARK], [0.72, 4.92, PAINT], [0.86, 4.95, PAINT], [0.96, 5.12, PAINT], [1.0, 5.5, PAINT], [1.0, 6.25, PAINT], [0.98, 6.3, DARK], [0.92, 6.3, DARK]], { seg: 40, sy: 1.08, crease: 0.5 });
      m.turn([[0, 5.75, DARK], [0.75, 5.75, DARK]], { seg: 24, ao: 0.15 });
      for (const [turn, s] of [[0, 5.3], [Math.PI / 9, 5.5]] as const) for (let i = 0; i < 9; i++) m.place(0, 0, 0, turn + (i * 2 * Math.PI) / 9, () => {
        m.box(0.42, 0, s, 0.36, 0.14, 0.14, { look: look(0x33363a, 0.8, 0.5), ao: 0.5 }, 0.03);
      });
      m.turn([[0.33, 5.4, look(0x6c7173, 0.5, 0.45)], [0.3, 5.1], [0.16, 4.95], [0.12, PROP_S, STEEL]], { seg: 20, ao: 0.8 });
      // Ölkühler unten, Auspuff aussen
      m.box(0, -1.08, 6.4, 0.72, 0.5, 1.7, { look: PAINT, up: -1, edge: 0.3 }, 0.16);
      m.box(0, -1.1, 5.54, 0.54, 0.32, 0.04, { look: DARK, ao: 0.25 }, 0.02);
      for (const x of [-1, 1]) m.pipe([[x * 0.8, -0.5, 6.6], [x * 0.98, -0.52, 7.0], [x * 1.0, -0.52, 7.5]], 0.11, { look: SOOT }, 10);
    }));
    m.both((side) => {
      b.joints.push({ at: [side * BX, BY, PROP_S], axis: [0, 0, side] });
      m.bone = b.joints.length;
      m.place(BX, BY, PROP_S, 0, () => {
        m.turn([[0, -0.5, ALU], [0.1, -0.47, ALU], [0.2, -0.3, ALU], [0.24, -0.05, ALU], [0.24, 0.16, STEEL], [0, 0.18, STEEL]], { seg: 20, crease: 0.6 });
        for (let i = 0; i < 4; i++) m.place(0, 0, 0, (i * Math.PI) / 2, () => {
          const wide = curve([[0, 0.09], [0.12, 0.14], [0.4, 0.21], [0.9, 0.2], [1, 0.15]]);
          for (const g of [1, -1]) m.grid(14, 6, (a, c) => {
            const t = a / 14;
            const w = wide(t);
            const q = (c / 6) * 2 - 1;
            const twist = mix(1.05, 0.42, Math.sqrt(t));
            const thick = g * mix(0.05, 0.01, t) * Math.sqrt(Math.max(0, 1 - q * q));
            return [0.2 + t * (PROP_R - 0.2), q * w * Math.cos(twist) - thick * Math.sin(twist), q * w * Math.sin(twist) + thick * Math.cos(twist)];
          }, { look: look(0x17191b, 0.2, 0.5), flip: g < 0, each: (p, a) => { if (a > 12) p.look = look(0xa88a2a, 0, 0.5); } });
        });
      });
      m.bone = 0;
      const veil = [0.3, 0.9, 1.6, 2.05, 2.14, 2.28];
      m.bone = 0;
      glass.grid(48, veil.length - 1, (i, j) => { const a = (i / 48) * 2 * Math.PI; return [BX + Math.cos(a) * veil[j]!, BY + Math.sin(a) * veil[j]!, PROP_S]; }, {
        closed: true, normal: () => [0, 0, 1], each: (p, _i, j) => { p.look = look(j >= 4 ? 0x7a6a30 : 0x14171a, 0, 1, [0.05, 0.13, 0.1, 0.08, 0.13, 0.02][j]!); }
      });
    });

    // Antennen
    blade(m, 0, 1.72, 4.6, 0.3, 0.7, 0.25, { taper: 0.6, thick: 0.04 });
    m.pipe([[0, 2.35, 4.75], [BX * 0.5, 3.4, 15], [BX, BY + 3.4, 24.2]], 0.012, { look: DARK }, 5);
    navLights(b, [16.5, WING_Y + wingY(wingPlan, 16.4, 9, 0), 8.6], [BX, BY + 3.3, 25.9], 0.3);
  },
  pose(roll, pitch, _bay, set) {
    set(1, -0.34 * roll);
    set(2, -0.34 * roll);
    set(3, 0.16 * roll);
    set(4, 0.16 * roll);
    set(5, -0.36 * pitch);
    set(6, 0.36 * pitch);
  }
};
