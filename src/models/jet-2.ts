/** A-4 Skyhawk: kleiner Deltaflügel, Einläufe hinter der Kanzel, lange Fahrwerkskästen, Tankstutzen am Bug. */
import {
  DARK, IRON, PAINT, SOOT, STEEL, blade, burnt, cockpit, columns, crest, ends, fillet, heat, hoodBow, hoodGlass, hoodRail, hoodRows, hoodSill,
  hull, join, look, curve, mix, oval, pylon, sideIntake, smooth, steps, table, wing, type Hood, type Plan, type Shape
} from './jet-kit.ts';
import { flapJoint, hullSeams, navLights, pair, scoop, upright, wingSeams, type JetDesign } from './jet-plan.ts';

const NOSE = 0.35;
const MOUTH = 4.4;
const END = 10.62;
const axis = curve([[NOSE, -0.16], [1.2, -0.1], [2.6, 0], [END, 0]]);
const tube = table([
  // s, halbe Breite, oben, unten
  [NOSE, 0.012, 0.012, 0.012], [0.42, 0.085, 0.085, 0.085], [0.65, 0.19, 0.19, 0.2], [1.15, 0.345, 0.345, 0.37], [1.8, 0.48, 0.47, 0.54], [2.7, 0.585, 0.58, 0.69],
  [3.8, 0.65, 0.68, 0.78], [5, 0.69, 0.73, 0.82], [6.5, 0.69, 0.73, 0.82], [8, 0.62, 0.66, 0.71], [9.2, 0.51, 0.54, 0.55], [10.1, 0.41, 0.42, 0.42], [END, 0.37, 0.37, 0.37]
]);
const ridge = table([[3.4, 0.1, 0.5], [4.0, 0.3, 1.06], [4.6, 0.33, 1.17], [5.8, 0.31, 1.12], [7.2, 0.26, 1.0], [8.6, 0.2, 0.83], [10, 0.12, 0.6], [END, 0.08, 0.42]]);
const crate = table([
  // Einläufe an den Schultern: s, halbe Breite, oben, unten, Kantigkeit
  [MOUTH - 0.6, 0.98, 0.66, 0.24, 2.9], [5.0, 1.03, 0.7, 0.28, 2.8], [6.2, 0.98, 0.68, 0.34, 2.6], [7.5, 0.8, 0.6, 0.4, 2.4], [9, 0.54, 0.5, 0.48, 2.1], [END, 0.36, 0.36, 0.36, 2]
]);
const slim: Shape = {
  cy: axis,
  r: (c, sn, s) => {
    const [w, u, d] = tube(s) as [number, number, number];
    const main = oval(c, sn, w, u, d, 2.08, 2.2);
    if (s < 3.4 || sn <= 0) return main;
    const [rw, ru] = ridge(s) as [number, number];
    return join(main, oval(c, sn, rw, ru, 0.2, 2.3), 0.15);
  }
};
const body: Shape = {
  cy: axis,
  r: (c, sn, s) => {
    const a = slim.r(c, sn, s);
    if (s < MOUTH - 0.6) return a;
    const [w, u, d, n] = crate(s) as [number, number, number, number];
    return join(a, oval(c, sn, w, u, d, n), 0.13);
  }
};
const rake = (a: number, s: number): number => {
  if (Math.abs(s - MOUTH) > 1.3) return 0;
  const q = a < -Math.PI / 2 ? -Math.PI - a : a;
  return -0.12 * (q < -Math.PI / 4 ? -1 : Math.sin(2 * Math.min(0.7, q))) * (1 - smooth(0, 1.3, Math.abs(s - MOUTH)));
};

const outline = ends(1.72, 4.35, 0.9, 0.85, 2.3);
const half = (s: number): number => 0.42 * outline(s);
const hood: Hood = {
  from: 1.72, to: 4.35, n: 2.3, half,
  rise: crest(slim, half, curve([[1.72, 0.42], [1.95, 0.61], [2.3, 0.89], [2.7, 1.13], [3.1, 1.26], [3.55, 1.29], [4.0, 1.23], [4.35, 1.14]]))
};

const WING_Y = -0.56;
const LIFT = 0.047;
const AILERON = { from: 2.35, to: 3.85, hinge: 0.77 };
const FLAP = { from: 0.95, to: 2.28, hinge: 0.8 };
const wingPlan: Plan = {
  from: 0.4, to: 4.19, tip: 0.12, nose: 0.54, step: 0.28, chord: 15,
  le: (x) => 4.86 + 0.885 * (x - 0.6), te: (x) => 9.42 - 0.02 * (x - 0.6), y: (x) => LIFT * x,
  thick: (x) => 0.33 - 0.062 * x, flaps: [FLAP, AILERON]
};
const RUDDER = { from: 0.98, to: 2.3, hinge: 0.72 };
const fin: Plan = {
  from: 0.42, to: 2.62, tip: 0.16, step: 0.17, chord: 13,
  le: (y) => 8.95 + 1.02 * (y - 0.7) - 1.5 * (1 - smooth(0.6, 1.2, y)) ** 1.5, te: (y) => 11.5 + 0.28 * (y - 0.7),
  thick: (y) => 0.18 - 0.042 * y, knots: [0.55, 0.7, 0.85], flaps: [RUDDER], tone: [1, 1]
};
const tail: Plan = {
  from: 0.12, to: 1.72, tip: 0.1, step: 0.28, chord: 12, le: (x) => 9.75 + 0.86 * (x - 0.15), te: (x) => 11.32 + 0.14 * (x - 0.15), thick: (x) => 0.12 - 0.04 * x
};
const TAIL_Y = 0.52;
const HARD_Y = -1.2;
const HARD_S = 7.1;
const border = (y: number): number => y + 0.2;

export const skyhawk: JetDesign = {
  length: 12.1, span: 8.4, origin: 6.7, seed: 21,
  hardpoint: [0, HARD_Y, HARD_S],
  spots: { number: [1.6, -0.1, 0.5], tail: [10.75, 1.62, 0.66], kills: [3.4, 0.24, 0.27] },
  paint: {
    top: 0x8b908d, second: 0x838986, belly: 0xbbbeb9, mark: 0x23272b, camo: [0.5, 0.6, 9], soft: 0.05,
    rough: 0.5, metal: 0, wear: 0.5, primer: 0x7a7f52, bare: 0xa3a6a8, bareMetal: 0.85
  },
  build(b) {
    const { skin: m, glass, glow, sheet } = b;
    const rnd = () => sheet.random();
    const F = sheet.field(0, 0, 2048, 780, 0.3, 11, 0, 1);
    const WR = sheet.field(0, 780, 1024, 500, 4.6, 9.6, 0.3, 4.3);
    const WL = sheet.field(1024, 780, 1024, 500, 4.6, 9.6, 0.3, 4.3);
    const WU = sheet.field(0, 1280, 1024, 400, 4.6, 9.6, 0.3, 4.3);
    const FN = sheet.field(1024, 1280, 600, 400, 7.2, 12.2, 0.35, 2.7);
    const TP = sheet.field(1624, 1280, 424, 400, 9.6, 11.8, 0.05, 1.8);
    const PY = sheet.field(900, 1680, 500, 180, 5, 9.5, 0, 0.9);
    F.draw(() => {
      hullSeams(F, [1.05, 1.62, 4.75, 5.5, 6.3, 7.1, 7.9, 8.7, 9.45, 10.1], [[90, 4.5, 10.3], [56, 4.6, 10.2], [20, 1.05, 4.3], [24, 4.6, 10.2], [-20, 1.05, 10.2], [-54, 1.05, 10.2], [-90, 1.05, 10.2]], 0.1);
      for (const t of pair(4)) {
        F.hatch(1.12, t - 0.05, 1.56, t + 0.05, 9); F.hatch(1.75, t - 0.08, 2.5, t - 0.02, 9); F.hatch(2.75, t - 0.08, 3.4, t - 0.02); F.script(1.8, t + 0.005, 0.4, 0.007, 0.6, 3); F.script(2.8, t + 0.005, 0.35, 0.007, 0.6, 2);
        F.hatch(5.6, t - 0.05, 6.2, t + 0.03); F.hatch(6.5, t - 0.045, 7.0, t + 0.02, 14); F.hatch(8.8, t - 0.05, 9.35, t + 0.05); F.script(6.55, t + 0.04, 0.4, 0.007, 0.6, 2);
        // Bremsklappen hinten an der Seite
        F.hatch(8.05, t - 0.07, 8.65, t + 0.04, 5, 1);
        F.toneLine([[6.4, t - 0.08], [6.4, t + 0.08]], 0.5, 8);
      }
      for (const t of pair(-46)) { F.hatch(5.0, t - 0.04, 6.0, t + 0.04, 5, 0.8); F.hatch(6.6, t - 0.04, 7.8, t + 0.04, 5, 0.8); }
      for (const t of pair(70)) { F.hatch(5.4, t - 0.025, 6.1, t + 0.025); F.hatch(7.3, t - 0.022, 7.9, t + 0.022); }
      F.hatch(1.3, 0.462, 3.0, 0.538, 4, 1);
      for (let i = 0; i < 22; i++) F.streak(4.6 + rnd() * 4.6, 0.5 + (rnd() - 0.5) * 0.35, 0.7 + rnd() * 1.2, 0.006 + rnd() * 0.012, 0.18 + rnd() * 0.25);
      F.sootRamp(9.4, 10.6, 0.45);
      for (let i = 0; i < 10; i++) F.streak(9.2 + rnd() * 0.6, rnd(), 1.1, 0.03 + rnd() * 0.03, 0.22);
    });
    [WR, WL, WU].forEach((f, k) => f.draw(() => {
      wingSeams(f, wingPlan, [0.14, 0.38, 0.62], [0.95, 1.6, 2.3, 3.0, 3.6], 0.1);
      // Vorflügel fahren von selbst aus
      f.seam([[wingPlan.le(2.0) + 0.34, 2.0], [wingPlan.le(3.95) + 0.24, 3.95]], 0.9, 2);
      f.hatch(6.6, 1.05, 7.4, 1.4, 12); f.hatch(7.3, 2.0, 7.8, 2.3); f.hatch(8.2, 2.9, 8.5, 3.15);
      for (let i = 0; i < 14; i++) f.streak(7.4 + rnd() * 1.4, 0.8 + rnd() * 3, 0.6 + rnd() * 0.8, 0.02 + rnd() * 0.06, 0.14 + rnd() * 0.22);
      if (k < 2) f.tone([[5.9, 0.72], [9.0, 0.72], [9.0, 1.12], [6.4, 1.12]], -0.42);
      f.script(8.0, 1.6, 0.4, 0.05, 0.6, 2);
    }));
    FN.draw(() => {
      wingSeams(FN, fin, [0.14, 0.42], [1.0, 1.45, 1.9, 2.3], 0.1);
      // Ruder mit aussen liegenden Rippen
      for (let i = 0; i < 7; i++) { const y = 1.06 + i * 0.19; FN.seam([[mix(fin.le(y), fin.te(y), 0.74), y], [fin.te(y) - 0.02, y]], 0.8, 3); }
      FN.hatch(9.7, 0.95, 10.3, 1.25); FN.soot(11.2, 0.6, 1.2, 0.3, 0.35);
      for (let i = 0; i < 5; i++) FN.streak(10.2 + rnd() * 0.6, 0.9 + rnd() * 1.3, 0.8, 0.04, 0.16);
    });
    TP.draw(() => { wingSeams(TP, tail, [0.16, 0.6], [0.7, 1.2], 0.1); TP.soot(11, 0.3, 0.9, 0.5, 0.3); });
    PY.draw(() => { PY.joint([[5, 0.3], [9.5, 0.3]], 0.5, 5); for (const s of [6.4, 7.0, 7.6, 8.2]) PY.joint([[s, 0], [s, 0.9]], 0.5, 5); });

    // ── Rumpf ──
    const cols = columns(108, (a) => 1 + 1.6 * Math.exp(-(((a - 0.5) / 0.3) ** 2)) + 1.0 * Math.exp(-(((a + 0.3) / 0.25) ** 2)) + 1.1 * Math.exp(-(((a - 1.4) / 0.25) ** 2)));
    const hr = hoodRows(hood, 0.9, 0.85, 30);
    const all = [
      ...[0, 0.02, 0.07, 0.15, 0.27, 0.42].map((d) => NOSE + d), ...steps([0.95, 1.72], 0.15), ...hr.slice(1, -1), ...steps([4.35, 10], 0.17), ...steps([10.01, END], 0.12), MOUTH
    ].sort((p, q) => p - q).filter((s, i, l) => i === 0 || s - l[i - 1]! > 1e-4);
    const cutAt = all.indexOf(MOUTH);
    hull(m, {
      body: slim, rows: all.slice(0, cutAt + 2), angles: cols, hood, map: F.map, ghost: [0, 1], rake, up: border,
      // Blendschutz vor der Scheibe
      each: (p, _i, _j, x, y, s) => { if (s < 2.3 && s > 0.8 && y > axis(s) + 0.2 && Math.abs(x) < 0.3) p.look = look(0x202325, 0, 0.8); }
    });
    hull(m, {
      body, rows: all.slice(cutAt - 1), angles: cols, hood, map: F.map, ghost: [1, 0], rake, up: border,
      each: (p, _i, _j, _x, _y, s) => { if (s > 10.005) p.look = burnt(0.1 + 0.25 * smooth(10, END, s)); }
    });
    m.both(() => m.grid(16, 3, (i, j) => {
      const a = mix(-0.5, 1.0, i / 16);
      const s = MOUTH + rake(a, MOUTH) + j * 0.25;
      const r = slim.r(Math.cos(a), Math.sin(a), s) - 0.004 - j * 0.02;
      return [Math.cos(a) * r, Math.sin(a) * r, s];
    }, { look: DARK, ao: 0.3 }));
    m.both(() => sideIntake(m, {
      fore: slim, full: body, s: MOUTH, rake, gap: 0.05, lip: 0.035, plate: 0.16,
      end: { x: 0.3, y: 0.1, s: 6.5, r: 0.29 }, inside: look(0xa9adab, 0, 0.5)
    }));

    // ── Düse, darüber der Heckkegel ──
    m.turn([
      [0.365, END, SOOT], [0.335, END + 0.003, SOOT], [0.34, 10.45, SOOT], [0.355, 10.66, heat(0.5)], [0.35, 10.86, heat(0.75)], [0.336, 10.92, heat(0.9)],
      [0.322, 10.92, heat(0.6)], [0.315, 10.8, look(0x4b433c, 1, 0.55)], [0.32, 10.2, look(0x3a332e, 1, 0.6)], [0.33, 9.6, SOOT], [0, 9.6, SOOT]
    ], { seg: 48, crease: 0.75, each: (p, _i, _j, x, y, s) => { if (Math.hypot(x, y) < 0.331 && s < 10.9) { p.ao = mix(0.75, 0.15, smooth(10.8, 9.9, s)); p.glow = 0.55 * smooth(10.3, 9.7, s); } } });
    m.turn([[0.2, 9.6], [0.19, 9.8], [0.12, 10.15], [0, 10.35]], { seg: 24, look: look(0x3d3530, 1, 0.55), ao: 0.4, each: (p, _i, _j, _x, _y, s) => { p.glow = 0.35 * smooth(10.3, 9.7, s); } });
    glow.ember(0, 0, 10.84, 0.31, 0.9);
    m.turn(Array.from({ length: 17 }, (_, i) => { const t = i / 16; return [0.225 * Math.sin(Math.min(1, t * 2.4) * Math.PI * 0.5) ** 0.7 * (1 - smooth(0.45, 1, t) ** 1.5 * 0.97), mix(8.9, 11.86, t)] as const; }), { y: 0.44, seg: 24, look: PAINT, crease: 0.2, sx: 0.85, each: (p) => { p.up = 1; } });

    // ── Tragflächen ──
    m.both((side) => {
      b.joints.push(flapJoint(wingPlan, AILERON, 0, WING_Y, 0, side));
      const f = side > 0 ? WR : WL;
      const plan: Plan = { ...wingPlan, over: f.map, under: WU.map, flaps: [FLAP, { ...AILERON, bone: b.joints.length }] };
      m.place(0, WING_Y, 0, 0, () => {
        wing(m, plan);
        const low: Shape = { cy: () => -WING_Y, r: body.r };
        const rim = (y: number) => border(y + WING_Y);
        fillet(m, plan, low, 0.17, 0.5, 1, { map: f.map, up: rim });
      });
      // Wirbelerzeuger: eine Reihe kleiner Bleche
      for (let i = 0; i < 12; i++) { const x = 2.0 + i * 0.16; blade(m, x, WING_Y + LIFT * x + 0.055, wingPlan.le(x) + 0.52, 0.07, 0.035, 0.01, { thick: 0.008 }); }
      // Fahrwerkskasten: lange Hülle unter dem Flügel, ragt vorn heraus
      m.blob(1.2, WING_Y - 0.12, 6.35, 0.17, 0.2, 1.95, { look: PAINT, up: -1 }, 26);
      // Kanone in der Flügelwurzel
      m.pipe([[0.74, WING_Y + 0.05, 5.3], [0.74, WING_Y + 0.05, 4.45]], 0.045, { look: PAINT }, 12);
      m.pipe([[0.74, WING_Y + 0.05, 4.5], [0.74, WING_Y + 0.05, 4.1]], 0.024, { look: IRON }, 10);
      m.turn([[0, 4.12], [0.014, 4.12], [0.016, 4.08], [0.026, 4.08]], { x: 0.74, y: WING_Y + 0.05, seg: 10, look: SOOT });
    });
    // ── Leitwerk ──
    b.joints.push(flapJoint(fin, RUDDER, 0, 0, Math.PI / 2, 1));
    m.place(0, 0, 0, Math.PI / 2, () => {
      const plan = { ...fin, over: FN.map, under: FN.map, flaps: [{ ...RUDDER, bone: b.joints.length }] };
      wing(m, plan);
      for (const g of [1, -1] as const) fillet(m, { ...plan, from: 0.6 }, upright(slim), 0.09, 0.1, g, { map: FN.map, up: () => 1 });
    });
    m.both((side) => {
      b.joints.push({ at: [side * 0.18, TAIL_Y, 10.75], axis: [side, 0, 0] });
      m.bone = b.joints.length;
      m.place(0, TAIL_Y, 0, 0, () => wing(m, { ...tail, over: TP.map, under: TP.map, tone: [1, 1] }));
      m.bone = 0;
    });

    // ── Cockpit ──
    const frame = { look: look(0x7b817f, 0, 0.5), edge: 0.2 };
    cockpit(m, hood, slim, hr, { seat: 3.22, panel: 2.42, helmet: look(0xa7a79c, 0, 0.35), hud: true });
    hoodSill(m, hood, slim, hr, 0.05, 0.028, frame);
    hoodBow(m, hood, slim, 2.5, 0.08, 0.017, frame, 0.09);
    hoodBow(m, hood, slim, 3.86, 0.09, 0.015, frame);
    for (const f of [0.3, 0.7]) hoodRail(m, hood, slim, 1.82, 2.52, f, 0.05, 0.015, frame);
    hoodGlass(glass, hood, slim, hr, look(0x0f1412, 0, 0.05, 0.5));

    // ── Träger: Mitte für die grosse Rakete, je zwei unter den Flügeln ──
    m.box(0, (HARD_Y - 0.78) / 2, HARD_S, 0.17, -0.76 - HARD_Y, 1.9, { look: PAINT, up: -1 }, 0.05);
    m.box(0, HARD_Y + 0.02, HARD_S, 0.11, 0.06, 1.0, { look: look(0x34383a, 0.2, 0.6) }, 0.012);
    for (const s of [HARD_S - 0.36, HARD_S + 0.36]) m.both(() => {
      m.pipe([[0.04, HARD_Y + 0.05, s], [0.1, HARD_Y + 0.02, s], [0.125, HARD_Y - 0.05, s]], 0.014, { look: STEEL }, 6);
      m.blob(0.125, HARD_Y - 0.052, s, 0.024, 0.014, 0.024, { look: DARK }, 8);
    });
    const wingLow: Plan = { ...wingPlan, y: (x) => WING_Y + LIFT * x };
    m.both(() => {
      pylon(m, wingLow, 1.62, 6.5, 8.2, -0.88, { width: 0.12, rake: 0.45, back: 0.28, map: PY.map, shoe: [6.95, 7.75] });
      pylon(m, wingLow, 2.62, 7.35, 8.7, -0.74, { width: 0.11, rake: 0.4, back: 0.25, map: PY.map, shoe: [7.7, 8.4] });
      scoop(m, 0.36, 0.92, 7.6, 0.18, 0.07, 0.42, -0.6);
    });
    // Tankstutzen rechts am Bug, Staurohr, Antennen, Fanghaken
    m.pipe([[0.42, -0.2, 2.6], [0.52, -0.14, 2.1], [0.53, -0.12, 1.4], [0.53, -0.12, 0.6], [0.53, -0.12, 0.12]], (t) => 0.05 - 0.016 * t, { look: PAINT, up: 1 }, 12);
    m.turn([[0, 0], [0.03, 0.01], [0.046, 0.08], [0.036, 0.16]], { x: 0.53, y: -0.12, seg: 12, look: STEEL });
    m.pipe([[0, axis(NOSE), 0.4], [0, axis(NOSE), 0.2], [0, axis(NOSE), 0.02]], (t) => 0.016 - 0.008 * t, { look: STEEL }, 8);
    blade(m, 0, 1.12, 5.6, 0.24, 0.26, 0.16, { taper: 0.55, thick: 0.03 });
    blade(m, 0, -0.68, 3.5, 0.24, 0.2, 0.12, { up: -1, thick: 0.03 });
    m.pipe([[0, -0.62, 8.5], [0, -0.52, 9.6], [0, -0.44, 10.5]], 0.035, { look: STEEL }, 8);
    m.box(0, -0.45, 10.56, 0.1, 0.04, 0.13, { look: IRON }, 0.012);
    navLights(b, [4.17, WING_Y + LIFT * 4.17, 8.6], [0, 0.44, 11.88], 0.14);
  },
  pose(roll, pitch, _bay, set) {
    set(1, -0.36 * roll);
    set(2, -0.36 * roll);
    set(3, 0.12 * roll);
    set(4, -0.26 * pitch);
    set(5, 0.26 * pitch);
  }
};
