/** «Bussard»: robustes einstrahliges Erdkampfflugzeug der Siebziger mit Schulterflügel und seitlichen Einläufen. */
import {
  DARK, IRON, PAINT, SOOT, STEEL, blade, burnt, cockpit, columns, crest, dropTank, ends, fillet, heat, hoodBow, hoodGlass, hoodRail, hoodRows, hoodSill,
  hull, join, look, curve, mix, oval, petals, pylon, sideIntake, smooth, steps, table, wing, type Hood, type Plan, type Shape, type V
} from './jet-kit.ts';
import { flapJoint, hullSeams, navLights, pair, scoop, upright, wingSeams, type JetDesign } from './jet-plan.ts';

const NOSE = 1;
const END = 13.7;
const MOUTH = 5.95;
const axis = curve([[NOSE, -0.17], [2.4, -0.1], [4.4, 0]]);
const tube = table([
  // s, halbe Breite, oben, unten
  [NOSE, 0.012, 0.012, 0.012], [1.15, 0.075, 0.075, 0.075], [1.6, 0.2, 0.2, 0.2], [2.4, 0.355, 0.35, 0.37], [3.3, 0.47, 0.45, 0.51],
  [4.4, 0.545, 0.55, 0.61], [5.6, 0.575, 0.6, 0.65], [7, 0.6, 0.63, 0.67], [9, 0.62, 0.65, 0.66], [11, 0.58, 0.61, 0.59], [12.6, 0.5, 0.52, 0.5], [END, 0.44, 0.44, 0.44]
]);
const crate = table([
  // Einlaufkästen: s, halbe Breite, oben, unten, Kantigkeit
  [MOUTH - 0.5, 0.95, 0.38, 0.5, 4], [6.6, 0.99, 0.45, 0.57, 3.8], [7.6, 0.98, 0.53, 0.6, 3.6], [9, 0.87, 0.57, 0.6, 3.2], [10.4, 0.74, 0.55, 0.55, 2.7],
  [12, 0.56, 0.49, 0.49, 2.2], [END, 0.43, 0.43, 0.43, 2]
]);
const ridge = table([[4.9, 0.1, 0.45], [5.5, 0.27, 0.88], [6, 0.29, 1.03], [7.4, 0.27, 1.0], [9.4, 0.23, 0.9], [11.6, 0.18, 0.76], [13.2, 0.13, 0.55], [END, 0.1, 0.4]]);
const slim: Shape = {
  cy: axis,
  r: (c, sn, s) => {
    const [w, u, d] = tube(s) as [number, number, number];
    const main = oval(c, sn, w, u, d, 2.1, 2.3);
    if (s < 4.9 || sn <= 0) return main;
    const [rw, ru] = ridge(s) as [number, number];
    return join(main, oval(c, sn, rw, ru, 0.2, 2.3), 0.14);
  }
};
const body: Shape = {
  cy: axis,
  r: (c, sn, s) => {
    const a = slim.r(c, sn, s);
    if (s < MOUTH - 0.5) return a;
    const [w, u, d, n] = crate(s) as [number, number, number, number];
    return join(a, oval(c, sn, w, u, d, n), 0.14);
  }
};
const rake = (a: number, s: number): number => {
  if (Math.abs(s - MOUTH) > 1.5) return 0;
  const q = a < -Math.PI / 2 ? -Math.PI - a : a;
  return -0.2 * (q < -Math.PI / 4 ? -1 : Math.sin(2 * q)) * (1 - smooth(0, 1.5, Math.abs(s - MOUTH)));
};

const outline = ends(3.25, 5.9, 0.95, 0.8, 2.3);
const half = (s: number): number => 0.42 * outline(s);
const hood: Hood = {
  from: 3.25, to: 5.9, n: 2.35, half,
  rise: crest(slim, half, curve([[3.25, 0.44], [3.45, 0.56], [3.9, 0.85], [4.35, 1.04], [4.8, 1.115], [5.4, 1.1], [5.9, 1.022]]))
};

const WING_Y = 0.4;
const DROOP = -0.055;
const AILERON = { from: 3.25, to: 4.62, hinge: 0.755 };
const wingPlan: Plan = {
  from: 0.55, to: 4.9, tip: 0.16, nose: 0.52, step: 0.3, chord: 14,
  le: (x) => 6.2 + 0.78 * x - 0.2 * smooth(3.02, 3.06, x), te: (x) => 10.52 + 0.165 * x, y: (x) => DROOP * x,
  thick: (x) => 0.33 - 0.043 * x, knots: [3.02, 3.04, 3.06], flaps: [{ from: 1.12, to: 3.16, hinge: 0.765 }, AILERON]
};
const RUDDER = { from: 0.98, to: 2.42, hinge: 0.7 };
const fin: Plan = {
  from: 0.4, to: 2.72, step: 0.17, chord: 13, tip: 0.05,
  le: (y) => 10.42 + 1.06 * (y - 0.5) - 1.5 * (1 - smooth(0.6, 1.3, y)) ** 1.5, te: (y) => 13.5 + 0.35 * (y - 0.5),
  thick: (y) => 0.19 - 0.045 * y, knots: [0.55, 0.7, 0.85], flaps: [RUDDER], tone: [1, 1]
};
const tail: Plan = {
  from: 0.28, to: 2.25, tip: 0.1, step: 0.3, chord: 12, le: (x) => 11.95 + 0.92 * (x - 0.4), te: (x) => 13.62 + 0.34 * (x - 0.4),
  thick: (x) => 0.125 - 0.034 * x
};
const TAIL_Y = -0.03;
const TAIL_ROLL = -0.11;
const PIVOT: V = [0.45, TAIL_Y, 13.0];
const PX = 2.16;
const HARD_Y = -0.45;
const border = (y: number, s: number): number => y + 0.12 + 0.12 * smooth(6, 3, s) - 0.1 * smooth(10, 13, s);

export const buzzard: JetDesign = {
  length: 14.5, span: 9.9, origin: 7.6, seed: 21,
  hardpoint: [PX, HARD_Y, 8.75],
  spots: { number: [3.15, 0.1, 0.56], tail: [12.65, 1.5, 0.68], kills: [5.3, 0.3, 0.34] },
  paint: {
    top: 0x4d5a4a, second: 0x7a817d, belly: 0x99a1a4, mark: 0xb4b5a8, camo: [0.62, 0.8, 0.12], soft: 0.04,
    rough: 0.6, metal: 0, wear: 0.62, primer: 0x7a7f52, bare: 0xa3a6a8, bareMetal: 0.85
  },
  build(b) {
    const { skin: m, glass, glow, sheet } = b;
    const rnd = () => sheet.random();
    const F = sheet.field(0, 0, 2048, 760, 0.9, 13.9, 0, 1);
    const WR = sheet.field(0, 760, 1024, 500, 6, 11.5, 0.3, 5);
    const WL = sheet.field(1024, 760, 1024, 500, 6, 11.5, 0.3, 5);
    const WU = sheet.field(0, 1260, 1024, 400, 6, 11.5, 0.3, 5);
    const FN = sheet.field(1024, 1260, 600, 400, 8.8, 14.5, 0.3, 2.8);
    const TP = sheet.field(1624, 1260, 424, 400, 11.7, 14.5, 0.1, 2.35);
    const TK = sheet.field(0, 1660, 900, 180, 0, 1, 0, 1);
    const PY = sheet.field(900, 1660, 500, 180, 7, 10.6, 0, 0.9);
    F.draw(() => {
      hullSeams(F, [2.2, 2.75, 3.2, 6.15, 6.95, 7.9, 8.8, 9.75, 10.7, 11.6, 12.5, 13.1], [[90, 6, 13.2], [58, 6.1, 13], [24, 2.2, 5.4], [22, 6, 13.1], [-22, 2.2, 13.1], [-55, 2.2, 13.1], [-90, 2.2, 13.1]], 0.12);
      for (const t of pair(0)) {
        F.hatch(2.35, t - 0.05, 3.1, t + 0.06, 9); F.hatch(3.45, t - 0.09, 4.25, t - 0.03); F.script(3.5, t - 0.02, 0.5, 0.007, -0.5, 3);
        F.hatch(6.4, t - 0.045, 7.1, t + 0.03); F.hatch(7.3, t - 0.04, 7.75, t + 0.02, 14); F.script(6.5, t - 0.01, 0.4, 0.007, 0.55, 2);
        F.hatch(10.0, t - 0.05, 10.55, t + 0.05); F.hatch(11.75, t - 0.055, 12.4, t + 0.05, 5, 1);
        F.toneLine([[9.0, t - 0.06], [9.0, t + 0.08]], 0.4, 8);
        for (let i = 0; i < 5; i++) F.streak(7 + i * 1.1, t - 0.04 + rnd() * 0.09, 1.1, 0.012, 0.3);
      }
      for (const t of pair(-45)) { F.hatch(6.0, t - 0.04, 7.6, t + 0.04, 5, 0.9); F.hatch(8.3, t - 0.05, 9.6, t + 0.04, 5, 0.9); F.soot(5.7, t, 0.7, 0.05, 0.5); }
      for (const t of pair(74)) { F.hatch(6.5, t - 0.022, 7.3, t + 0.022); F.hatch(8.2, t - 0.022, 8.7, t + 0.022); F.hatch(9.9, t - 0.022, 10.6, t + 0.022); }
      F.hatch(2.5, 0.46, 3.9, 0.54, 4, 1);
      for (let i = 0; i < 24; i++) F.streak(6 + rnd() * 6, 0.5 + (rnd() - 0.5) * 0.35, 0.8 + rnd() * 1.6, 0.005 + rnd() * 0.012, 0.2 + rnd() * 0.3);
      F.sootRamp(12, 13.7, 0.5);
      for (let i = 0; i < 12; i++) F.streak(11.8 + rnd(), rnd(), 1.3, 0.03 + rnd() * 0.03, 0.22);
      F.toneRect(8.85, 0.86, 9.7, 0.93, -0.2); F.toneRect(6.2, 0.1, 6.9, 0.17, -0.18);
    });
    [WR, WL, WU].forEach((f, k) => f.draw(() => {
      wingSeams(f, wingPlan, [0.12, 0.38, 0.6], [1.12, 1.8, 2.5, 3.2, 3.9, 4.6], 0.12);
      f.hatch(8.4, 1.3, 9.2, 1.65, 12); f.hatch(9.0, 2.65, 9.45, 3.0); f.hatch(9.4, 3.5, 9.75, 3.75);
      for (let i = 0; i < 16; i++) f.streak(8.6 + rnd() * 1.6, 0.8 + rnd() * 3.8, 0.6 + rnd() * 1, 0.02 + rnd() * 0.07, 0.15 + rnd() * 0.25);
      f.toneLine([[7.9, 1.02], [9.7, 1.02]], -0.5, 3, [14, 8]);
      if (k === 0) f.toneRect(8.6, 1.84, 9.3, 2.46, -0.18);
      if (k === 1) f.toneRect(9.2, 3.24, 9.7, 3.86, -0.2);
      f.script(9.3, 1.9, 0.5, 0.05, -0.5, 2);
    }));
    FN.draw(() => {
      wingSeams(FN, fin, [0.14, 0.42], [1.0, 1.45, 1.95, 2.42], 0.12);
      for (let i = 0; i < 6; i++) FN.streak(11.8 + rnd(), 0.8 + rnd() * 1.6, 1, 0.04, 0.2);
      FN.tone([[10, 2.44], [15, 2.44], [15, 2.8], [10, 2.8]], -0.55);
      FN.hatch(12, 1.05, 12.7, 1.4);
      FN.soot(13.3, 0.5, 1.4, 0.3, 0.4);
    });
    TP.draw(() => { wingSeams(TP, tail, [0.16, 0.5, 0.8], [0.95, 1.6], 0.12); TP.soot(13.4, 0.4, 0.9, 0.6, 0.5); for (let i = 0; i < 6; i++) TP.streak(12.8 + rnd() * 0.5, 0.5 + rnd() * 1.5, 0.8, 0.05, 0.22); });
    TK.draw(() => {
      for (const s of [0.16, 0.36, 0.62, 0.84]) TK.joint([[s, 0], [s, 1]], 0.55, 6);
      TK.joint([[0.05, 0.5], [0.95, 0.5]], 0.45, 5); TK.joint([[0.05, 0], [0.95, 0]], 0.45, 5);
      TK.streak(0.42, 0.25, 0.4, 0.08, 0.4); TK.streak(0.4, 0.75, 0.5, 0.1, 0.4); TK.script(0.45, 0.2, 0.08, 0.05, -0.5, 2);
    });
    PY.draw(() => { PY.joint([[7, 0.3], [10.6, 0.3]], 0.5, 5); for (const s of [8.1, 8.7, 9.3]) PY.joint([[s, 0], [s, 0.9]], 0.5, 5); PY.soot(10, 0.4, 0.8, 0.4, 0.35); });

    // ── Rumpf ──
    const cols = columns(100, (a) => 1 + 1.3 * Math.exp(-(((a - 0.42) / 0.28) ** 2)) + 1.1 * Math.exp(-(((a + 0.5) / 0.3) ** 2)) + 1.2 * Math.exp(-(((a - 1.4) / 0.25) ** 2)));
    const hr = hoodRows(hood, 0.95, 0.8, 34);
    const RADOME = look(0x2b2f31, 0, 0.45);
    const all = [
      ...[0, 0.03, 0.08, 0.16, 0.28, 0.42].map((d) => NOSE + d), ...steps([1.6, 2.19], 0.17), ...steps([2.2, 3.25], 0.2), ...hr.slice(1, -1), ...steps([5.9, 13], 0.21), ...steps([13, 13.29], 0.15), ...steps([13.3, END], 0.13), MOUTH
    ].sort((p, q) => p - q).filter((s, i, l) => i === 0 || s - l[i - 1]! > 1e-4);
    const cutAt = all.indexOf(MOUTH);
    hull(m, {
      body: slim, rows: all.slice(0, cutAt + 2), angles: cols, hood, map: F.map, ghost: [0, 1], rake, up: border,
      each: (p, _i, _j, _x, _y, s) => { if (s < 2.195) p.look = RADOME; }
    });
    hull(m, {
      body, rows: all.slice(cutAt - 1), angles: cols, hood, map: F.map, ghost: [1, 0], rake, up: border,
      each: (p, _i, _j, _x, _y, s) => { if (s > 13.295) p.look = TITAN; }
    });
    // Rumpfwand hinter der Öffnung
    m.both(() => m.grid(16, 3, (i, j) => {
      const a = mix(-0.95, 0.75, i / 16);
      const s = MOUTH + rake(a, MOUTH) + j * 0.25;
      const r = slim.r(Math.cos(a), Math.sin(a), s) - 0.004 - j * 0.02;
      return [Math.cos(a) * r, Math.sin(a) * r, s];
    }, { look: DARK, ao: 0.3 }));
    m.both(() => sideIntake(m, {
      fore: slim, full: body, s: MOUTH, rake, gap: 0.075, lip: 0.032, plate: 0.34,
      end: { x: 0.33, y: 0, s: 8.2, r: 0.3 }, inside: look(0x8d9390, 0, 0.5)
    }));

    // ── Düse ──
    m.turn([
      [0.44, END, SOOT], [0.4, END + 0.002, SOOT], [0.4, 13.4, SOOT], [0.418, 13.72, TITAN], [0.42, 13.8, TITAN], [0.4, 13.82, IRON]
    ], { seg: 48 });
    petals(m, 20, 0, 0, 13.78, 14.12, 0.412, 0.355, burnt, { gap: 0.05, bulge: 0.012, scallop: 0.02, thick: 0.02 });
    m.turn([
      [0.345, 14.09, heat(0.3)], [0.375, 13.8, look(0x3d352f, 1, 0.6)], [0.37, 13.3, SOOT], [0.36, 12.6, SOOT], [0, 12.6, SOOT]
    ], { seg: 44, each: (p, _i, _j, _x, _y, s) => { p.ao = mix(0.7, 0.12, smooth(14, 13, s)); p.glow = 0.7 * smooth(13.4, 12.7, s); } });
    m.turn([[0.21, 12.6], [0.2, 12.85], [0.13, 13.2], [0, 13.42]], { seg: 24, look: look(0x3d3530, 1, 0.55), ao: 0.4, each: (p, _i, _j, _x, _y, s) => { p.glow = 0.4 * smooth(13.4, 12.7, s); } });
    for (let i = 0; i < 6; i++) m.place(0, 0, 0, (i * Math.PI) / 3, () => m.box(0.28, 0, 12.95, 0.18, 0.025, 0.12, { look: look(0x352e2a, 1, 0.6), ao: 0.35 }, 0.006));
    glow.ember(0, 0, 13.95, 0.34, 1);

    // ── Tragflächen ──
    m.both((side) => {
      b.joints.push(flapJoint(wingPlan, AILERON, 0, WING_Y, 0, side));
      const f = side > 0 ? WR : WL;
      const plan: Plan = { ...wingPlan, over: f.map, under: WU.map, flaps: [wingPlan.flaps![0]!, { ...AILERON, bone: b.joints.length }] };
      m.place(0, WING_Y, 0, 0, () => {
        wing(m, plan);
        const low: Shape = { cy: () => -WING_Y, r: body.r };
        const rim = (y: number, s: number) => border(y + WING_Y, s);
        fillet(m, plan, low, 0.16, 0.5, 1, { map: f.map, up: rim });
        fillet(m, plan, low, 0.16, 0.5, -1, { map: WU.map, up: rim });
      });
      const fence = 3.03;
      const s0 = wingPlan.le(fence);
      m.place(fence, WING_Y + DROOP * fence, 0, Math.PI / 2, () => wing(m, {
        from: 0.0, to: 0.2, tip: 0.04, le: (t) => s0 - 0.2 + 0.7 * t, te: (t) => s0 + 1.1 - 1.4 * t, thick: () => 0.016, step: 0.07, chord: 7, wear: 0.5, tone: [1, 1]
      }));
    });
    // ── Seitenleitwerk mit Bremsschirmkasten und Antennenkopf ──
    b.joints.push(flapJoint(fin, RUDDER, 0, 0, Math.PI / 2, 1));
    m.place(0, 0, 0, Math.PI / 2, () => {
      const plan = { ...fin, over: FN.map, under: FN.map, flaps: [{ ...RUDDER, bone: b.joints.length }] };
      wing(m, plan);
      for (const g of [1, -1] as const) fillet(m, plan, upright(body), 0.1, 0.1, g, { map: FN.map, up: () => 1 });
    });
    const pod = (y: number, s0: number, s1: number, r: number, tint: typeof PAINT) => m.turn(
      Array.from({ length: 15 }, (_, i) => { const t = i / 14; return [r * Math.sqrt(Math.max(0, 1 - Math.abs(2 * t - 1) ** (t < 0.5 ? 2.2 : 5))), mix(s0, s1, t)] as const; }),
      { y, seg: 18, look: tint, crease: 0.2 });
    pod(0.55, 11.6, 14.42, 0.145, PAINT);
    pod(2.72, 12.55, 14.45, 0.085, look(0x33393a, 0, 0.5));
    m.both((side) => {
      b.joints.push({ at: [side * PIVOT[0], PIVOT[1], PIVOT[2]], axis: [side, 0, 0] });
      m.bone = b.joints.length;
      m.place(0, TAIL_Y, 0, TAIL_ROLL, () => wing(m, { ...tail, over: TP.map, under: TP.map }));
      m.bone = 0;
      // Kielflossen
      m.place(0.3, -0.36, 0, -0.95, () => wing(m, { from: 0, to: 0.55, tip: 0.1, le: (x) => 11.3 + 1.1 * x, te: (x) => 12.95 + 0.15 * x, thick: () => 0.045, step: 0.3, chord: 9, tone: [-1, -1] }));
    });

    // ── Cockpit ──
    const frame = { look: look(0x454c44, 0, 0.55), edge: 0.25 };
    cockpit(m, hood, slim, hr, { seat: 4.72, panel: 3.86, helmet: look(0xa7a79c, 0, 0.35), hud: true });
    hoodSill(m, hood, slim, hr, 0.05, 0.028, frame);
    hoodBow(m, hood, slim, 4.02, 0.085, 0.017, frame, 0.09);
    hoodBow(m, hood, slim, 5.42, 0.07, 0.015, frame);
    for (const f of [0.3, 0.7]) hoodRail(m, hood, slim, 3.36, 4.04, f, 0.055, 0.015, frame);
    hoodGlass(glass, hood, slim, hr, look(0x0f1412, 0, 0.05, 0.52));

    // ── Träger und Lasten ──
    const wingLow: Plan = { ...wingPlan, y: (x) => WING_Y + DROOP * x };
    m.both((side) => {
      pylon(m, wingLow, PX, 7.95, 9.95, HARD_Y, { width: 0.16, rake: 0.5, back: 0.3, map: PY.map, shoe: [8.25, 9.25] });
      if (side < 0) dropTank(m, PX, HARD_Y, 8.8, 4.9, 0.35, { map: (s, t) => TK.map((s - 6.35) / 4.9, t), tone: -1, fins: 4 });
      pylon(m, wingLow, 3.62, 9.05, 10.6, -0.2, { width: 0.12, rake: 0.4, back: 0.25, map: PY.map, shoe: [9.35, 10.2] });
      // Kanone in flacher Verkleidung unter dem Einlauf
      m.blob(0.5, -0.53, 7.15, 0.17, 0.15, 1.15, { look: PAINT, up: -1 }, 20);
      m.pipe([[0.5, -0.6, 6.6], [0.5, -0.6, 5.92]], 0.036, { look: IRON }, 10);
      m.turn([[0, 5.94], [0.024, 5.94], [0.026, 5.9], [0.036, 5.9]], { x: 0.5, y: -0.6, seg: 10, look: SOOT });
      scoop(m, 0.3, 0.86, 9.35, 0.2, 0.075, 0.5, -0.55);
    });
    // Staurohr, Tankrüssel, Antennen
    m.pipe([[0, axis(NOSE), 1.06], [0, axis(NOSE), 0.55], [0, axis(NOSE), 0.25], [0, axis(NOSE), 0]], (t) => 0.026 - 0.017 * t, { look: STEEL }, 10);
    m.pipe([[0.4, 0.2, 4.1], [0.44, 0.4, 3.75], [0.45, 0.52, 3.3], [0.45, 0.54, 2.7], [0.45, 0.54, 2.35]], (t) => 0.05 - 0.014 * t, { look: PAINT, up: 1 }, 12);
    m.turn([[0, 2.24], [0.03, 2.25], [0.045, 2.32], [0.036, 2.4]], { x: 0.45, y: 0.54, seg: 12, look: STEEL });
    blade(m, 0, 0.99, 7.9, 0.26, 0.24, 0.16, { taper: 0.55, thick: 0.03 });
    blade(m, 0, -0.65, 5.0, 0.24, 0.2, 0.12, { up: -1, thick: 0.03 });
    blade(m, 0, -0.58, 10.6, 0.3, 0.16, 0.12, { up: -1, thick: 0.03 });
    m.box(0, -0.52, 12.2, 0.06, 0.06, 1.5, { look: STEEL }, 0.015);
    navLights(b, [4.88, WING_Y + DROOP * 4.88, 10.1], [0, 2.72, 14.46], 0.15);
  },
  pose(roll, pitch, _bay, set) {
    set(1, -0.36 * roll);
    set(2, -0.36 * roll);
    set(3, 0.12 * roll);
    // Pendelruder helfen beim Rollen mit
    set(4, -0.3 * pitch - 0.07 * roll);
    set(5, 0.3 * pitch - 0.07 * roll);
  }
};
const TITAN = look(0x625f5b, 1, 0.5);
