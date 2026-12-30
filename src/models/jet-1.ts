/** F9F Panther: gerader Flügel mit Einläufen in der Wurzel, Tanks an den Enden, Schubrohr unter dem Heck. */
import {
  ALU, DARK, IRON, PAINT, SOOT, STEEL, beside, blade, burnt, cockpit, columns, crest, dropTank, ends, fillet, heat, hoodBow, hoodGlass, hoodRail, hoodRows, hoodSill,
  hull, join, look, curve, mix, oval, pylon, sideIntake, smooth, steps, table, wing, type Hood, type Plan, type Shape
} from './jet-kit.ts';
import { flapJoint, hullSeams, navLights, pair, upright, wingSeams, type JetDesign } from './jet-plan.ts';

const MOUTH = 4.35;
/** Ende der Triebwerksverkleidung; darüber läuft der Heckkegel weiter */
const NOZZLE = 9.35;
const END = 11.7;
const EY = -0.27;
const WING_Y = -0.3;
const axis = curve([[0, -0.24], [0.8, -0.16], [2, -0.03], [3.2, 0], [7, 0], [9, 0.16], [10.2, 0.32], [END, 0.46]]);
const tube = table([
  // s, halbe Breite, oben, unten
  [0, 0.012, 0.012, 0.012], [0.07, 0.13, 0.13, 0.13], [0.25, 0.25, 0.25, 0.25], [0.7, 0.42, 0.42, 0.43], [1.4, 0.575, 0.565, 0.6], [2.2, 0.68, 0.66, 0.72], [3.3, 0.745, 0.73, 0.79],
  [4.6, 0.76, 0.76, 0.8], [6, 0.745, 0.75, 0.78], [7.4, 0.68, 0.66, 0.72], [8.6, 0.55, 0.5, 0.56], [9.6, 0.4, 0.38, 0.2], [10.6, 0.25, 0.26, 0.17], [END, 0.07, 0.09, 0.07]
]);
const ridge = table([[4.0, 0.12, 0.6], [4.6, 0.3, 1.0], [5.2, 0.3, 1.08], [6.4, 0.26, 1.02], [7.8, 0.19, 0.84], [9.2, 0.12, 0.58], [10.4, 0.07, 0.36]]);
const root = table([
  // Wurzel mit Einlauf: s, Mitte aussen, halbe Breite, halbe Höhe
  [MOUTH - 0.6, 0.78, 0.66, 0.235], [4.8, 0.8, 0.72, 0.25], [5.6, 0.76, 0.7, 0.235], [6.6, 0.62, 0.6, 0.2], [7.6, 0.4, 0.42, 0.14], [8.4, 0.2, 0.3, 0.1]
]);
const slim: Shape = {
  cy: axis,
  r: (c, sn, s) => {
    const [w, u, d] = tube(s) as [number, number, number];
    const main = oval(c, sn, w, u, d, 2.05, 2.1);
    if (s < 4.0 || s > 10.4 || sn <= 0) return main;
    const [rw, ru] = ridge(s) as [number, number];
    return join(main, oval(c, sn, rw, ru, 0.2, 2.2), 0.16);
  }
};
const body: Shape = {
  cy: axis,
  r: (c, sn, s) => {
    let a = slim.r(c, sn, s);
    if (s > MOUTH - 0.6 && s < 8.4) {
      const [x, w, h] = root(s) as [number, number, number];
      a = join(a, beside(c, sn, x, WING_Y - axis(s), w, h), 0.07);
    }
    // Schubrohr: der Rumpf wird hinten zum Rohr, während die Achse nach oben läuft
    if (s > 6.6) a = join(a, beside(c, sn, 0, EY - axis(s), mix(0.6, 0.44, smooth(6.6, NOZZLE, s)), mix(0.6, 0.44, smooth(6.6, NOZZLE, s))), 0.1);
    return a;
  }
};
const rake = (a: number, s: number): number => {
  if (Math.abs(s - MOUTH) > 1.2) return 0;
  // aussen weiter hinten: die Öffnung folgt der Flügelnase
  return 0.34 * Math.max(0, Math.abs(Math.cos(a))) ** 3 * (1 - smooth(0, 1.2, Math.abs(s - MOUTH)));
};

const outline = ends(2.15, 4.75, 0.8, 1.2, 2.3);
const half = (s: number): number => 0.43 * outline(s);
const hood: Hood = {
  from: 2.15, to: 4.75, n: 2.25, half,
  rise: crest(slim, half, curve([[2.15, 0.62], [2.32, 0.74], [2.65, 1.0], [3.0, 1.17], [3.4, 1.24], [3.9, 1.22], [4.4, 1.12], [4.75, 1.04]]))
};

const LIFT = 0.075;
const AILERON = { from: 3.05, to: 5.05, hinge: 0.77 };
const FLAP = { from: 1.55, to: 2.95, hinge: 0.76 };
const wingPlan: Plan = {
  from: 0.6, to: 5.42, nose: 0.5, step: 0.3, chord: 14,
  le: (x) => 4.42 + 0.075 * (x - 0.6), te: (x) => 7.28 - 0.19 * (x - 0.6), y: (x) => LIFT * Math.max(0, x - 0.8),
  thick: (x) => 0.36 - 0.038 * x, flaps: [FLAP, AILERON]
};
const RUDDER = { from: 0.95, to: 2.5, hinge: 0.7 };
const fin: Plan = {
  from: 0.45, to: 2.72, tip: 0.24, step: 0.17, chord: 13,
  le: (y) => 8.72 + 0.44 * (y - 0.7) - 1.5 * (1 - smooth(0.6, 1.15, y)) ** 1.7, te: (y) => 11.42 + 0.1 * (y - 0.7),
  thick: (y) => 0.21 - 0.05 * y, flaps: [RUDDER], knots: [0.55, 0.7, 0.85], tone: [1, 1]
};
const ELEVATOR = { from: 0.24, to: 2.02, hinge: 0.68 };
const tail: Plan = {
  from: 0.02, to: 2.24, tip: 0.26, step: 0.28, chord: 11, le: (x) => 9.35 + 0.24 * x, te: (x) => 10.98 - 0.08 * x, thick: (x) => 0.15 - 0.035 * x, flaps: [ELEVATOR]
};
const TAIL_Y = 1.22;
const PX = 1.95;
const HARD_Y = -0.9;

export const panther: JetDesign = {
  length: 11.84, span: 11.58, origin: 5.75, seed: 5,
  hardpoint: [PX, HARD_Y, 5.95],
  spots: { number: [1.35, 0.02, 0.62], tail: [10.35, 1.86, 0.72], kills: [3.75, 0.3, 0.32] },
  paint: {
    // Navy-Seeblau rundum, wie es bis 1955 üblich war
    top: 0x24344a, second: 0x202e42, belly: 0x26374d, mark: 0xd2d3cc, camo: [0.5, 0.6, 9], soft: 0.05,
    rough: 0.4, metal: 0, wear: 0.9, primer: 0x6f7a3c, bare: 0xb0b3b5, bareMetal: 0.92
  },
  build(b) {
    const { skin: m, glass, glow, sheet } = b;
    const rnd = () => sheet.random();
    // ── Musterbogen ──
    const F = sheet.field(0, 0, 2048, 720, 0, 11.8, 0, 1);
    const WR = sheet.field(0, 720, 1024, 560, 4.2, 7.6, 0.4, 5.6);
    const WL = sheet.field(1024, 720, 1024, 560, 4.2, 7.6, 0.4, 5.6);
    const WU = sheet.field(0, 1280, 1024, 400, 4.2, 7.6, 0.4, 5.6);
    const FN = sheet.field(1024, 1280, 560, 400, 7.2, 11.8, 0.4, 2.8);
    const TP = sheet.field(1584, 1280, 464, 400, 9.2, 11.1, 0, 2.3);
    const TK = sheet.field(0, 1680, 900, 180, 0, 1, 0, 1);
    const PY = sheet.field(900, 1680, 500, 180, 4.6, 7.2, 0, 0.7);
    F.draw(() => {
      hullSeams(F, [0.75, 1.45, 2.1, 4.95, 5.8, 6.7, 7.6, 8.5, 9.9, 10.7], [[90, 4.8, 8.6], [54, 1.45, 9.3], [16, 0.75, 4.2], [14, 5.6, 9.3], [-30, 0.75, 9.3], [-62, 0.75, 9.3], [-90, 0.4, 9.3]]);
      for (const t of pair(38)) { F.hatch(1.55, t - 0.035, 2.05, t + 0.03); F.hatch(6.0, t - 0.03, 6.55, t + 0.035); F.script(1.6, t - 0.012, 0.35, 0.007, 0.6, 2); F.hatch(7.75, t - 0.04, 8.35, t + 0.05); }
      for (const t of pair(-6)) { F.hatch(8.6, t - 0.05, 9.1, t + 0.06, 10); F.script(2.3, t, 0.45, 0.008, 0.6, 3); }
      // Kanonenklappen unten an der Nase, dahinter die lange Trennfuge der abziehbaren Nase
      for (const t of pair(-48)) { F.hatch(0.85, t - 0.05, 1.95, t + 0.05); F.soot(0.62, t, 0.9, 0.05, 0.8); F.streak(0.5, t, 2.2, 0.04, 0.6); }
      F.joint([[2.1, 0], [2.1, 1]], 0.9, 4);
      F.hatch(1.1, 0.47, 2.6, 0.53, 4, 1);
      // Bremsklappe am Bauch
      F.hatch(3.4, 0.42, 4.2, 0.58, 4, 1);
      for (let i = 0; i < 24; i++) F.streak(3.2 + rnd() * 5, 0.5 + (rnd() - 0.5) * 0.3, 0.9 + rnd() * 1.8, 0.006 + rnd() * 0.02, 0.25 + rnd() * 0.35);
      for (let i = 0; i < 18; i++) F.streak(2 + rnd() * 7, rnd(), 0.5 + rnd() * 1.1, 0.004 + rnd() * 0.01, 0.2 + rnd() * 0.2);
      F.sootRamp(8.4, 9.4, 0.6);
      for (let i = 0; i < 16; i++) F.streak(9.2 + rnd() * 0.7, 0.5 + (rnd() - 0.5) * 0.4, 1.6, 0.03 + rnd() * 0.04, 0.4);
    });
    [WR, WL, WU].forEach((f, k) => f.draw(() => {
      wingSeams(f, wingPlan, [0.14, 0.4, 0.62], [1.5, 2.2, 2.95, 3.7, 4.4, 5.1]);
      // Klappgelenk
      f.toneLine([[wingPlan.le(2.95), 2.95], [wingPlan.te(2.95), 2.95]], -0.5, 5);
      f.hatch(5.3, 1.75, 5.85, 2.1); f.hatch(5.7, 3.3, 6.1, 3.6); f.hatch(5.5, 4.3, 5.8, 4.6);
      for (let i = 0; i < 16; i++) f.streak(5.8 + rnd() * 0.8, 0.9 + rnd() * 4.2, 0.6 + rnd() * 0.9, 0.03 + rnd() * 0.1, 0.18 + rnd() * 0.3);
      if (k < 2) f.tone([[4.8, 0.85], [7.0, 0.85], [7.0, 1.35], [4.9, 1.35]], -0.35);
      f.script(5.9, 2.4, 0.5, 0.05, 0.6, 2);
    }));
    FN.draw(() => {
      wingSeams(FN, fin, [0.16, 0.42], [0.95, 1.4, 1.85, 2.3]);
      for (let i = 0; i < 8; i++) FN.streak(9.6 + rnd(), 0.8 + rnd() * 1.6, 0.9, 0.05, 0.22);
      FN.hatch(9.4, 0.85, 9.95, 1.1);
    });
    TP.draw(() => { wingSeams(TP, tail, [0.18, 0.42], [0.8, 1.45]); for (let i = 0; i < 6; i++) TP.streak(10.2 + rnd() * 0.3, 0.4 + rnd() * 1.6, 0.6, 0.06, 0.25); });
    TK.draw(() => {
      for (const s of [0.16, 0.36, 0.62, 0.84]) TK.joint([[s, 0], [s, 1]], 0.7, 6);
      TK.joint([[0.05, 0.5], [0.95, 0.5]], 0.6, 5); TK.joint([[0.05, 0], [0.95, 0]], 0.6, 5);
      TK.streak(0.42, 0.25, 0.4, 0.08, 0.4); TK.streak(0.4, 0.75, 0.5, 0.1, 0.4);
    });
    PY.draw(() => { PY.joint([[4.6, 0.3], [7.2, 0.3]], 0.6, 5); PY.joint([[5.6, 0], [5.6, 0.7]], 0.6, 5); PY.joint([[6.3, 0], [6.3, 0.7]], 0.6, 5); });

    // ── Rumpf bis zum Ende der Triebwerksverkleidung ──
    const cols = columns(112, (a) => 1 + 2.6 * Math.exp(-(((a + 0.35) / 0.22) ** 2)) + 1.2 * Math.exp(-(((a - 1.4) / 0.28) ** 2)));
    const hr = hoodRows(hood, 0.8, 1.2, 30);
    const all = [
      0, 0.015, 0.04, 0.08, 0.15, 0.25, 0.4, ...steps([0.56, 2.15], 0.16), ...hr.slice(1, -1), ...steps([4.75, 9.05], 0.17), ...steps([9.06, NOZZLE], 0.1), MOUTH
    ].sort((p, q) => p - q).filter((s, i, l) => i === 0 || s - l[i - 1]! > 1e-4);
    const cutAt = all.indexOf(MOUTH);
    hull(m, {
      body: slim, rows: all.slice(0, cutAt + 2), angles: cols, hood, map: F.map, ghost: [0, 1], rake,
      // blanke Nasenspitze mit dem Entfernungsmesser
      each: (p, _i, _j, _x, _y, s) => { if (s < 0.1) p.look = look(0x2f3438, 0, 0.4); }
    });
    hull(m, {
      body, rows: all.slice(cutAt - 1), angles: cols, hood, map: F.map, ghost: [1, 0], rake,
      each: (p, _i, _j, _x, y, s) => { if (s > 9.055 && y < 0.24) p.look = burnt(0.15 + 0.3 * smooth(9.05, NOZZLE, s)); }
    });
    m.grid(cols.length - 1, 1, (i, j) => {
      const a = cols[i]!;
      const r = body.r(Math.cos(a), Math.sin(a), NOZZLE) * (j ? 0.02 : 1);
      return [Math.cos(a) * r, axis(NOZZLE) + Math.sin(a) * r, NOZZLE - (j ? 0.08 : 0)];
    }, { look: SOOT, ao: 0.5 });
    hull(m, {
      body: slim, rows: [...steps([NOZZLE - 0.35, 11.2], 0.2), ...steps([11.25, END], 0.1)], angles: columns(52), map: F.map, up: () => 1,
      each: (p, _i, _j, _x, y, s) => { if (y < axis(s) - 0.02 && s < 10.5) p.look = burnt(0.3 * smooth(10.5, 9.4, s) + 0.06); }
    });
    m.blob(0, axis(END), END - 0.02, 0.07, 0.085, 0.1, { look: PAINT, up: 1 }, 14);
    m.both(() => sideIntake(m, {
      fore: slim, full: body, s: MOUTH, rake, gap: 0.03, lip: 0.04, plate: 0.1,
      end: { x: 0.36, y: -0.2, s: 6.4, r: 0.22 }, inside: look(0x5c636b, 0.2, 0.5)
    }));

    // ── Schubrohr ──
    m.turn([
      [0.42, NOZZLE - 0.02, SOOT], [0.37, NOZZLE, SOOT], [0.375, 9.2, SOOT], [0.385, 9.4, heat(0.5)], [0.378, 9.56, heat(0.75)], [0.366, 9.61, heat(0.9)],
      [0.352, 9.61, heat(0.6)], [0.345, 9.5, look(0x4b433c, 1, 0.55)], [0.345, 9.0, look(0x3a332e, 1, 0.6)], [0.355, 8.4, SOOT], [0, 8.4, SOOT]
    ], { y: EY, seg: 48, crease: 0.75, each: (p, _i, _j, x, y, s) => { if (Math.hypot(x, y - EY) < 0.356 && s < 9.6) { p.ao = mix(0.75, 0.15, smooth(9.5, 8.7, s)); p.glow = 0.55 * smooth(9.1, 8.5, s); } } });
    m.turn([[0.21, 8.4], [0.2, 8.6], [0.13, 8.95], [0, 9.15]], { y: EY, seg: 24, look: look(0x3d3530, 1, 0.55), ao: 0.4, each: (p, _i, _j, _x, _y, s) => { p.glow = 0.35 * smooth(9.1, 8.5, s); } });
    glow.ember(0, EY, 9.53, 0.34, 0.9);

    // ── Tragflächen ──
    m.both((side) => {
      b.joints.push(flapJoint(wingPlan, AILERON, 0, WING_Y, 0, side));
      const f = side > 0 ? WR : WL;
      const plan: Plan = { ...wingPlan, over: f.map, under: WU.map, flaps: [FLAP, { ...AILERON, bone: b.joints.length }] };
      m.place(0, WING_Y, 0, 0, () => {
        // der Flügel beginnt erst neben dem Einlauf
        wing(m, { ...plan, from: 1.2 });
        const low: Shape = { cy: () => -WING_Y, r: body.r };
        fillet(m, { ...plan, from: 1.2 }, low, 0.12, 0.3, 1, { map: f.map });
      });
      // Tanks fest an den Flügelenden
      const y = WING_Y + wingPlan.y!(5.42);
      dropTank(m, 5.5, y + 0.28, 5.75, 3.75, 0.285, { fins: 0, map: (s, t) => TK.map((s - 3.88) / 3.75, t) });
      // Grenzschichtzaun an der Wurzel
      const fx = 1.72;
      const s0 = wingPlan.le(fx);
      m.place(fx, WING_Y + wingPlan.y!(fx), 0, Math.PI / 2, () => wing(m, {
        from: 0.02, to: 0.2, tip: 0.05, le: (t) => s0 - 0.03 + 0.5 * Math.max(0, t - 0.1), te: (t) => s0 + 0.95 - 1.2 * Math.max(0, t - 0.08), thick: () => 0.018, step: 0.05, chord: 8, wear: 0.7, tone: [1, 1]
      }));
    });

    // ── Leitwerk: Höhenflosse auf halber Höhe der Seitenflosse ──
    b.joints.push(flapJoint(fin, RUDDER, 0, 0, Math.PI / 2, 1));
    m.place(0, 0, 0, Math.PI / 2, () => {
      const plan = { ...fin, over: FN.map, under: FN.map, flaps: [{ ...RUDDER, bone: b.joints.length }] };
      wing(m, plan);
      for (const g of [1, -1] as const) fillet(m, { ...plan, from: 0.62 }, upright({ cy: () => 0, r: (c, sn, s) => slim.r(c, sn, s) + axis(s) * Math.max(0, sn) }), 0.11, 0.1, g, { map: FN.map, up: () => 1 });
    });
    m.both((side) => {
      b.joints.push(flapJoint(tail, ELEVATOR, 0, TAIL_Y, 0, side));
      const plan = { ...tail, over: TP.map, under: TP.map, flaps: [{ ...ELEVATOR, bone: b.joints.length }] };
      m.place(0, TAIL_Y, 0, 0, () => wing(m, plan));
    });
    // Tropfen im Kreuz von Seiten- und Höhenflosse
    m.blob(0, TAIL_Y, 9.95, 0.1, 0.1, 0.95, { look: PAINT }, 22);

    // ── Cockpit ──
    const frame = { look: look(0x2a3a50, 0, 0.45), edge: 0.35 };
    cockpit(m, hood, slim, hr, { seat: 3.5, panel: 2.8, helmet: look(0xb9a24a, 0, 0.35) });
    hoodSill(m, hood, slim, hr, 0.055, 0.03, frame);
    hoodBow(m, hood, slim, 2.86, 0.08, 0.017, frame, 0.06);
    hoodBow(m, hood, slim, 4.3, 0.06, 0.014, frame);
    for (const f of [0.31, 0.69]) hoodRail(m, hood, slim, 2.26, 2.86, f, 0.05, 0.014, frame);
    hoodRail(m, hood, slim, 4.3, 4.7, 0.5, 0.05, 0.012, frame);
    hoodGlass(glass, hood, slim, hr, look(0x0d1413, 0, 0.05, 0.5));

    // ── Träger, Kanonen, Kleinteile ──
    const wingLow: Plan = { ...wingPlan, y: (x) => WING_Y + wingPlan.y!(x) };
    m.both((side) => {
      pylon(m, wingLow, PX, 5.05, 6.85, HARD_Y, { width: 0.16, rake: 0.38, back: 0.24, map: (s, t) => PY.map(s, t), shoe: [5.45, 6.45] });
      if (side < 0) dropTank(m, PX, HARD_Y, 5.95, 3.5, 0.29, { map: (s, t) => TK.map((s - 4.2) / 3.5, t), tone: -1 });
      // Raketenschienen aussen
      for (const x of [3.35, 3.95, 4.55]) {
        const y = WING_Y + wingPlan.y!(x) - 0.12;
        m.box(x, y - 0.03, 5.15, 0.03, 0.12, 0.09, { look: STEEL }, 0.008);
        m.box(x, y - 0.03, 5.95, 0.03, 0.12, 0.09, { look: STEEL }, 0.008);
      }
      // vier Mündungen unten an der Nase
      for (const [a, s] of [[-0.75, 0.42], [-1.12, 0.36]] as const) {
        const r = slim.r(Math.cos(a), Math.sin(a), s + 0.2);
        const [px, py] = [Math.cos(a) * (r + 0.006), axis(s) + Math.sin(a) * (r + 0.006)];
        m.pipe([[px * 0.96, py + 0.02, s + 0.5], [px, py, s]], 0.032, { look: IRON }, 10);
        m.turn([[0, s + 0.02], [0.021, s + 0.02], [0.023, s - 0.004], [0.032, s - 0.004]], { x: px, y: py, seg: 10, look: SOOT });
      }
    });
    blade(m, 0, 1.03, 5.7, 0.22, 0.42, 0.2, { taper: 0.45, thick: 0.03 });
    blade(m, 0, -0.77, 6.6, 0.24, 0.2, 0.1, { up: -1, thick: 0.03 });
    // Fanghaken fährt aus dem Heckkegel, Staurohr oben am Leitwerk
    m.pipe([[0, axis(11) - 0.1, 10.7], [0, axis(11.5) - 0.06, 11.5]], 0.026, { look: STEEL }, 8);
    m.box(0, axis(11.5) - 0.07, 11.56, 0.08, 0.035, 0.1, { look: IRON }, 0.01);
    m.pipe([[0, 2.5, 9.6], [0, 2.5, 9.2], [0, 2.5, 9.08]], (t) => 0.018 - 0.007 * t, { look: STEEL }, 8);
    m.blob(0, axis(0) + 0.0, 0.03, 0.05, 0.05, 0.04, { look: ALU }, 14);
    m.blob(0, -0.8, 5.2, 0.12, 0.08, 0.24, { look: DARK, up: -1 }, 16);
    navLights(b, [5.78, WING_Y + wingPlan.y!(5.42) + 0.28, 5.7], [0, axis(END), END + 0.09], 0.16);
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
