/** «Krähe»: rundlicher Strahljäger der frühen Fünfziger mit Einlauf in der Nase und Tanks an den Flügelenden. */
import {
  ALU, DARK, IRON, PAINT, SOOT, STEEL, blade, cockpit, columns, dropTank, ends, fillet, heat, hoodBow, hoodGlass, hoodRail, hoodRows, hoodSill,
  hull, join, look, curve, mix, oval, pylon, smooth, steps, table, wing, type Hood, type Plan, type Shape
} from './jet-kit.ts';
import { flapJoint, hullSeams, navLights, pair, scoop, upright, wingSeams, type JetDesign } from './jet-plan.ts';

const size = table([
  // s, halbe Breite, oben, unten
  [0.16, 0.5, 0.5, 0.5], [0.5, 0.572, 0.57, 0.575], [1.1, 0.66, 0.66, 0.68], [2, 0.745, 0.745, 0.79], [3.1, 0.79, 0.79, 0.86],
  [4.6, 0.805, 0.8, 0.88], [6.2, 0.79, 0.78, 0.86], [7.6, 0.7, 0.7, 0.74], [8.8, 0.58, 0.585, 0.6], [9.8, 0.47, 0.475, 0.48], [10.45, 0.405, 0.405, 0.405]
]);
const ridge = table([[4.1, 0.1, 0.5], [4.7, 0.26, 0.86], [5.3, 0.27, 0.97], [6.4, 0.24, 0.94], [8, 0.18, 0.83], [9.2, 0.12, 0.66], [10.2, 0.08, 0.42], [10.45, 0.05, 0.3]]);
const body: Shape = {
  cy: () => 0,
  r: (c, sn, s) => {
    const [w, u, d] = size(s) as [number, number, number];
    const main = oval(c, sn, w, u, d, 2.05, 2.15);
    if (s < 4.1 || sn <= 0) return main;
    const [rw, ru] = ridge(s) as [number, number];
    return join(main, oval(c, sn, rw, ru, 0.2, 2.2), 0.16);
  }
};
const plan0 = ends(2.5, 5, 0.8, 1.5, 2.2);
const hood: Hood = {
  from: 2.5, to: 5, n: 2.25,
  half: (s) => 0.4 * plan0(s),
  rise: curve([[2.5, 0], [2.62, 0.1], [2.95, 0.34], [3.3, 0.5], [3.7, 0.565], [4.15, 0.52], [4.6, 0.33], [4.88, 0.12], [5, 0]])
};
const RAIL_LIFT = 0.06;

const AILERON = { from: 3.15, to: 4.95, hinge: 0.76 };
const wingPlan: Plan = {
  from: 0.5, to: 5.42, nose: 0.5, step: 0.3, chord: 14,
  le: (x) => 3.85 + 0.49 * x, te: (x) => 6.9 + 0.2 * x, y: (x) => RAIL_LIFT * x,
  thick: (x) => 0.345 - 0.034 * x,
  flaps: [{ from: 0.98, to: 3.05, hinge: 0.77 }, AILERON]
};
const WING_Y = -0.24;
const finLe = (y: number): number => 8.55 + 0.84 * (y - 0.5) - 1.9 * (1 - smooth(0.55, 1.15, y)) ** 1.6;
const RUDDER = { from: 0.8, to: 2.2, hinge: 0.66 };
const fin: Plan = {
  from: 0.42, to: 2.36, tip: 0.2, step: 0.16, chord: 13, le: finLe, te: (y) => 10.72 + 0.42 * (y - 0.5),
  thick: (y) => 0.19 - 0.05 * y, flaps: [RUDDER], knots: [0.55, 0.65, 0.75, 0.95], tone: [1, 1]
};
const ELEVATOR = { from: 0.62, to: 1.98, hinge: 0.66 };
const tail: Plan = {
  from: 0.25, to: 2.12, tip: 0.14, step: 0.3, chord: 11, le: (x) => 9.02 + 0.52 * x, te: (x) => 10.42 + 0.2 * x,
  thick: (x) => 0.15 - 0.035 * x, flaps: [ELEVATOR]
};
const TAIL_Y = 0.16;
const TAIL_ROLL = 0.07;
/** Farbgrenze am Rumpf: läuft auf den Flügel zu und steigt zum Heck an */
const border = (y: number, s: number): number => y + 0.27 - 0.17 * smooth(7.4, 10, s);
const PX = 1.95;
const HARD_Y = -0.88;

export const crow: JetDesign = {
  length: 11.5, span: 11.6, origin: 5.75, seed: 5,
  hardpoint: [PX, HARD_Y, 5.85],
  spots: { number: [2.6, 0.1, 0.6], tail: [10.3, 1.3, 0.6], kills: [3.9, 0.4, 0.34] },
  paint: {
    top: 0x66705f, second: 0x5b6456, belly: 0x9fa5a3, mark: 0xcbc7b5, camo: [0.5, 0.6, 9], soft: 0.05,
    rough: 0.6, metal: 0, wear: 1, primer: 0x6f7a3c, bare: 0xb0b3b5, bareMetal: 0.92
  },
  build(b) {
    const { skin: m, glass, glow, sheet } = b;
    // ── Musterbogen ──
    const F = sheet.field(0, 0, 2048, 720, 0, 10.6, 0, 1);
    const WR = sheet.field(0, 720, 1024, 560, 3.7, 8.2, 0.3, 5.6);
    const WL = sheet.field(1024, 720, 1024, 560, 3.7, 8.2, 0.3, 5.6);
    const WU = sheet.field(0, 1280, 1024, 400, 3.7, 8.2, 0.3, 5.6);
    const FN = sheet.field(1024, 1280, 560, 400, 6.4, 11.6, 0.3, 2.4);
    const TP = sheet.field(1584, 1280, 464, 400, 8.9, 11, 0.2, 2.2);
    const TK = sheet.field(0, 1680, 900, 180, 0, 1, 0, 1);
    const PY = sheet.field(900, 1680, 500, 180, 4.6, 7, 0, 0.7);
    F.draw(() => {
      hullSeams(F, [0.42, 1.15, 1.95, 2.44, 5.05, 5.9, 6.95, 7.95, 8.75, 9.72, 10.2], [[90, 0.2, 2.45], [52, 1.15, 9.7], [12, 0.42, 3.8], [-28, 0.42, 9.7], [-62, 1.15, 9.7], [-90, 0.4, 9.7]]);
      for (const t of pair(33)) { F.hatch(1.25, t - 0.03, 1.85, t + 0.03); F.hatch(6.1, t - 0.025, 6.6, t + 0.03); F.script(1.35, t - 0.012, 0.4, 0.007, -0.6, 2); }
      for (const t of pair(-8)) { F.hatch(7.15, t - 0.05, 7.8, t + 0.06, 10); F.script(2.1, t, 0.5, 0.008, -0.5, 3); F.streak(7.8, t + 0.03, 1.2, 0.03, 0.4); }
      // Waffenklappen und Mündungsfeuer an der Nase
      for (const t of pair(-42)) { F.hatch(0.55, t - 0.035, 1.9, t + 0.035); F.hatch(1.98, t - 0.05, 2.9, t + 0.05); F.soot(0.62, t, 0.75, 0.05, 0.75); F.streak(0.5, t, 2.4, 0.04, 0.6); }
      // Bremsklappen, Fahrwerkstore
      for (const t of pair(-18)) { F.hatch(8.0, t - 0.06, 8.65, t + 0.06, 4, 1); F.rivets([[8.1, t], [8.55, t]]); F.streak(8.66, t, 0.9, 0.09, 0.35); }
      F.hatch(1.2, 0.47, 2.7, 0.53, 4, 1);
      // Flicken: neue Bleche, blasse und dunkle Felder
      F.toneRect(5.12, 0.79, 5.85, 0.862, -0.28);
      F.toneRect(7.0, 0.9, 7.9, 0.985, 0.2);
      F.toneRect(6.0, 0.13, 6.9, 0.21, -0.24);
      F.toneRect(2.0, 0.77, 2.42, 0.84, 0.16);
      F.toneRect(8.0, 0.02, 8.7, 0.1, -0.2);
      F.toneRect(3.3, 0.2, 4.2, 0.26, 0.14);
      F.rivets([[5.16, 0.795], [5.8, 0.795], [5.8, 0.857], [5.16, 0.857], [5.16, 0.795]], 6, 0.6);
      F.rivets([[6.05, 0.135], [6.85, 0.135], [6.85, 0.205], [6.05, 0.205], [6.05, 0.135]], 6, 0.6);
      // Öl am Bauch, Russ am Heck
      for (let i = 0; i < 26; i++) F.streak(3.2 + sheet.random() * 5.5, 0.5 + (sheet.random() - 0.5) * 0.3, 1 + sheet.random() * 2.4, 0.006 + sheet.random() * 0.02, 0.3 + sheet.random() * 0.4);
      for (let i = 0; i < 22; i++) F.streak(2 + sheet.random() * 7, sheet.random(), 0.5 + sheet.random() * 1.1, 0.004 + sheet.random() * 0.01, 0.25 + sheet.random() * 0.25);
      F.sootRamp(8.9, 10.5, 0.62);
      for (let i = 0; i < 16; i++) F.streak(8.7 + sheet.random() * 0.7, sheet.random(), 1.6, 0.03 + sheet.random() * 0.04, 0.3);
      // Kennringe ohne Hoheitszeichen: abgewetztes Band
      F.toneLine([[8.86, 0], [8.86, 1]], 0.55, 30);
    });
    [WR, WL, WU].forEach((f, k) => f.draw(() => {
      wingSeams(f, wingPlan, [0.14, 0.4, 0.62], [0.95, 1.6, 2.35, 3.1, 3.85, 4.6]);
      f.hatch(5.35, 1.7, 5.85, 2.05); f.hatch(5.9, 3.3, 6.3, 3.6); f.hatch(6.5, 4.05, 6.8, 4.3);
      for (let i = 0; i < 16; i++) f.streak(6.1 + sheet.random() * 1.2, 0.7 + sheet.random() * 4.4, 0.6 + sheet.random() * 1.2, 0.03 + sheet.random() * 0.1, 0.2 + sheet.random() * 0.35);
      for (let i = 0; i < 9; i++) f.streak(4.4 + 0.5 * i * 0.5, 0.9 + i * 0.5, 1.4, 0.04, 0.22);
      f.soot(6.3, 0.75, 1.9, 0.5, 0.35);
      // Trittflächen und Flicken, links und rechts verschieden
      f.toneLine([[5.0, 0.98], [6.7, 0.98]], -0.55, 3, [16, 8]);
      if (k === 0) { f.toneRect(5.55, 2.38, 6.35, 3.05, -0.26); f.rivets([[5.6, 2.42], [6.3, 2.42], [6.3, 3.0], [5.6, 3.0], [5.6, 2.42]], 6, 0.6); f.toneRect(6.15, 3.9, 6.6, 4.5, 0.18); }
      if (k === 1) { f.toneRect(5.0, 1.64, 5.9, 2.3, 0.17); f.toneRect(6.2, 3.15, 6.75, 3.8, -0.3); f.rivets([[6.25, 3.2], [6.7, 3.2], [6.7, 3.75], [6.25, 3.75], [6.25, 3.2]], 6, 0.6); }
      f.script(6.0, 2.5, 0.5, 0.05, -0.55, 2);
    }));
    FN.draw(() => {
      wingSeams(FN, fin, [0.16, 0.42], [0.95, 1.4, 1.85]);
      for (let i = 0; i < 8; i++) FN.streak(9.2 + sheet.random(), 0.8 + sheet.random() * 1.4, 0.9, 0.05, 0.25);
      FN.toneRect(9.45, 1.42, 10.0, 1.83, -0.22);
      FN.tone([[fin.le(1.98) - 0.1, 1.98], [11.6, 1.98], [11.6, 2.14], [fin.le(2.14) - 0.1, 2.14]], 0.6);
      FN.soot(10.6, 0.5, 1.5, 0.35, 0.5);
    });
    TP.draw(() => {
      wingSeams(TP, tail, [0.18, 0.42], [0.9, 1.5]);
      TP.soot(10.2, 0.3, 1, 0.7, 0.7);
      for (let i = 0; i < 6; i++) TP.streak(9.8 + sheet.random() * 0.4, 0.5 + sheet.random() * 1.4, 0.7, 0.06, 0.3);
    });
    TK.draw(() => {
      for (const s of [0.16, 0.36, 0.62, 0.84]) TK.joint([[s, 0], [s, 1]], 0.7, 6);
      TK.joint([[0.05, 0.5], [0.95, 0.5]], 0.6, 5); TK.joint([[0.05, 0], [0.95, 0]], 0.6, 5);
      TK.toneLine([[0.265, 0], [0.265, 1]], 0.5, 26);
      TK.streak(0.42, 0.25, 0.4, 0.08, 0.5); TK.streak(0.4, 0.75, 0.5, 0.1, 0.5); TK.streak(0.62, 0.6, 0.3, 0.12, 0.35);
    });
    PY.draw(() => { PY.joint([[4.6, 0.3], [7, 0.3]], 0.6, 5); PY.joint([[5.6, 0], [5.6, 0.7]], 0.6, 5); PY.joint([[6.2, 0], [6.2, 0.7]], 0.6, 5); PY.soot(6.8, 0.3, 0.8, 0.4, 0.4); });

    // ── Rumpf ──
    const hr = hoodRows(hood, 0.8, 1.4);
    const rows = [0.1, ...steps([0.16, 0.5, 2.5], 0.16), ...hr.slice(1, -1), ...steps([5, 7, 9.735], 0.19), ...steps([9.75, 10.45], 0.12)];
    hull(m, {
      body, rows, hood, map: F.map, ghost: [1, 0],
      angles: columns(84, (a) => 1 + 1.4 * Math.exp(-(((a - 1.35) / 0.3) ** 2))),
      up: border,
      each: (p, _i, _j, _x, _y, s) => {
        if (s > 9.74) p.look = heat(mix(0.08, 0.42, smooth(9.74, 10.4, s)), 0.5);
      }
    });
    // Lippe, Schacht und Verdichter in einem Zug
    m.turn([
      [0, 2.1, IRON], [0.36, 2.1, IRON], [0.39, 2.0, DARK], [0.385, 1.2, DARK], [0.362, 0.5, look(0x3a3f3a, 0.2, 0.6)],
      [0.37, 0.2, ALU], [0.386, 0.075, ALU], [0.404, 0.022, ALU], [0.424, 0.004, ALU], [0.446, 0.022, ALU], [0.472, 0.075, ALU], [0.502, 0.163, ALU]
    ], { seg: 56, crease: 0.5, each: (p, _i, _j, _x, _y, s) => { p.ao = s > 0.15 ? mix(0.6, 0.06, smooth(0.15, 1.3, s)) : 1; } });
    m.place(0, 0, 0, Math.PI / 2, () => wing(m, {
      from: -0.4, to: 0.4, le: (y) => 0.2 + 0.4 * Math.abs(y) ** 2, te: () => 1.7, thick: () => 0.075, look: look(0x8f9490, 0.4, 0.5), wear: 0, chord: 8, ao: (_x, s) => mix(0.9, 0.1, smooth(0.25, 1.1, s))
    }));
    m.turn([[0, 1.4, STEEL], [0.06, 1.44, STEEL], [0.11, 1.6, STEEL], [0.13, 2.1, STEEL]], { seg: 20, ao: 0.2 });

    // ── Heck: Schubrohr mit Kegel ──
    m.turn([
      [0.405, 10.45, SOOT], [0.36, 10.452, SOOT], [0.366, 10.4, SOOT], [0.372, 10.47, heat(0.5)], [0.368, 10.6, heat(0.72)], [0.358, 10.665, heat(0.9)],
      [0.346, 10.668, heat(0.6)], [0.338, 10.62, look(0x4b433c, 1, 0.55)], [0.336, 10.3, look(0x3a332e, 1, 0.6)], [0.35, 9.7, SOOT], [0.35, 9.55, SOOT], [0, 9.55, SOOT]
    ], { seg: 48, crease: 0.75, each: (p, _i, _j, _x, y, s) => {
      const inside = Math.hypot(_x, y) < 0.351 && s < 10.66;
      if (inside) { p.ao = mix(0.75, 0.15, smooth(10.6, 9.8, s)); p.glow = 0.55 * smooth(10.2, 9.6, s); }
    } });
    m.turn([[0.2, 9.55], [0.2, 9.7], [0.15, 10.0], [0.07, 10.24], [0, 10.3]], { seg: 24, look: look(0x3d3530, 1, 0.55), ao: 0.4, each: (p, _i, _j, _x, _y, s) => { p.glow = 0.35 * smooth(10.3, 9.6, s); } });
    for (let i = 0; i < 4; i++) m.place(0, 0, 0, Math.PI / 4 + (i * Math.PI) / 2, () => m.box(0.26, 0, 9.78, 0.2, 0.03, 0.18, { look: look(0x352e2a, 1, 0.6), ao: 0.35 }, 0.008));
    glow.ember(0, 0, 10.6, 0.33, 0.9);

    // ── Tragflächen ──
    m.both((side) => {
      b.joints.push(flapJoint(wingPlan, AILERON, 0, WING_Y, 0, side));
      const f = side > 0 ? WR : WL;
      const plan: Plan = { ...wingPlan, over: f.map, under: WU.map, flaps: [wingPlan.flaps![0]!, { ...AILERON, bone: b.joints.length }] };
      m.place(0, WING_Y, 0, 0, () => {
        wing(m, plan);
        const low: Shape = { cy: () => -WING_Y, r: body.r };
        const rim = (y: number, s: number) => border(y + WING_Y, s);
        fillet(m, plan, low, 0.3, 0.75, 1, { map: f.map, up: rim });
        fillet(m, plan, low, 0.22, 0.6, -1, { map: WU.map, up: rim });
      });
      // Tanks an den Flügelenden
      const y = WING_Y + RAIL_LIFT * 5.5;
      dropTank(m, 5.5, y + 0.28, 7.05, 3.7, 0.28, { fins: 0, map: (s, t) => TK.map((s - 5.2) / 3.7, t) });
      m.place(5.5, y, 0, 0, () => wing(m, { from: 0.1, to: 0.3, tip: 0.05, le: (x) => 7.75 + 0.6 * x, te: (x) => 8.35 + 0.35 * x, thick: () => 0.03, chord: 6 }));
      // Grenzschichtzaun
      const fx = 3.1;
      const s0 = wingPlan.le(fx);
      m.place(fx, WING_Y + wingPlan.y!(fx), 0, Math.PI / 2, () => wing(m, {
        from: 0.02, to: 0.21, tip: 0.05, le: (t) => s0 - 0.04 + 0.5 * Math.max(0, t - 0.1), te: (t) => s0 + 1.55 - 1.6 * Math.max(0, t - 0.08), thick: () => 0.018, step: 0.05, chord: 8, wear: 0.7, tone: [1, 1]
      }));
    });

    // ── Leitwerk ──
    b.joints.push(flapJoint(fin, RUDDER, 0, 0, Math.PI / 2, 1));
    m.place(0, 0, 0, Math.PI / 2, () => {
      const plan = { ...fin, over: FN.map, under: FN.map, flaps: [{ ...RUDDER, bone: b.joints.length }] };
      wing(m, plan);
      for (const g of [1, -1] as const) fillet(m, { ...plan, from: 0.6 }, upright(body), 0.12, 0.1, g, { map: FN.map, up: () => 1 });
    });
    m.both((side) => {
      b.joints.push(flapJoint(tail, ELEVATOR, 0, TAIL_Y, TAIL_ROLL, side));
      const plan = { ...tail, over: TP.map, under: TP.map, flaps: [{ ...ELEVATOR, bone: b.joints.length }] };
      m.place(0, TAIL_Y, 0, TAIL_ROLL, () => {
        wing(m, plan);
        const low: Shape = { cy: () => -TAIL_Y, r: body.r };
        for (const g of [1, -1] as const) fillet(m, plan, low, 0.09, 0.02, g, { map: TP.map });
      });
    });

    // ── Cockpit ──
    const frame = { look: look(0x565f52, 0, 0.55), edge: 0.35 };
    cockpit(m, hood, body, hr, { seat: 3.86, panel: 3.12, helmet: look(0xb9b4a4, 0, 0.35) });
    hoodSill(m, hood, body, hr, 0.055, 0.03, frame);
    hoodBow(m, hood, body, 3.2, 0.075, 0.016, frame, 0.06);
    hoodBow(m, hood, body, 4.42, 0.06, 0.014, frame);
    for (const f of [0.31, 0.69]) hoodRail(m, hood, body, 2.6, 3.2, f, 0.05, 0.014, frame);
    hoodRail(m, hood, body, 4.42, 4.96, 0.5, 0.05, 0.012, frame);
    hoodGlass(glass, hood, body, hr, look(0x0d1413, 0, 0.05, 0.5));

    // ── Träger, Tank, Kleinteile ──
    m.both((side) => {
      const wingLow: Plan = { ...wingPlan, y: (x) => WING_Y + RAIL_LIFT * x };
      pylon(m, wingLow, PX, 5.02, 6.75, HARD_Y, { width: 0.17, rake: 0.42, back: 0.2, map: (s, t) => PY.map(s, t), shoe: [5.35, 6.35] });
      if (side < 0) dropTank(m, PX, HARD_Y, 5.9, 4.3, 0.33, { map: (s, t) => TK.map((s - 3.75) / 4.3, t), tone: -1 });
      // Rohrmündungen
      for (const [a, s] of [[-0.62, 0.5], [-0.92, 0.56]] as const) {
        const r = body.r(Math.cos(a), Math.sin(a), s + 0.2);
        m.pipe([[Math.cos(a) * (r - 0.03), Math.sin(a) * (r - 0.03), s + 0.5], [Math.cos(a) * (r + 0.012), Math.sin(a) * (r + 0.012), s]], 0.034, { look: IRON }, 10);
        m.turn([[0, s + 0.02], [0.022, s + 0.02], [0.024, s - 0.004], [0.034, s - 0.004]], { x: Math.cos(a) * (r + 0.012), y: Math.sin(a) * (r + 0.012), seg: 10, look: SOOT });
      }
      scoop(m, 0.52, 0.51, 6.1, 0.16, 0.07, 0.34, -0.72);
    });
    blade(m, 0, 0.93, 5.7, 0.2, 0.42, 0.2, { taper: 0.45, thick: 0.03 });
    blade(m, 0, -0.84, 6.5, 0.24, 0.2, 0.1, { up: -1, thick: 0.03 });
    m.blob(0, -0.83, 5.1, 0.13, 0.1, 0.26, { look: PAINT, up: -1 }, 16);
    // Staurohr rechts vorn am Flügel
    m.pipe([[4.35, WING_Y + 0.25, 6.15], [4.35, WING_Y + 0.24, 5.4], [4.35, WING_Y + 0.24, 5.2]], (t) => 0.02 - 0.008 * t, { look: STEEL }, 8);
    navLights(b, [5.78, WING_Y + RAIL_LIFT * 5.5, 6.9], [0, 1.02, 11.02], 0.16);
  },
  pose(roll, pitch, _bay, set) {
    // rechts tiefer: rechtes Querruder hoch, linkes runter; Nase hoch: Höhenruder hoch
    set(1, -0.36 * roll);
    set(2, -0.36 * roll);
    set(3, 0.12 * roll);
    set(4, -0.4 * pitch);
    set(5, 0.4 * pitch);
  }
};
