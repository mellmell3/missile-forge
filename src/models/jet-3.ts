/** F-4B Phantom II: zwei Sitze, zwei Triebwerke unter dem Heckträger, geknickte Flügelenden, hängendes Höhenleitwerk. */
import {
  DARK, IRON, PAINT, SOOT, STEEL, beside, blade, burnt, cockpit, columns, crest, dropTank, ends, fillet, hoodBow, hoodGlass, hoodRail, hoodRows, hoodSill,
  hull, join, look, curve, mix, oval, petals, pylon, sideIntake, smooth, steps, table, wing, type Hood, type Plan, type Shape
} from './jet-kit.ts';
import { flapJoint, hullSeams, navLights, pair, scoop, upright, wingSeams, type JetDesign } from './jet-plan.ts';

const MOUTH = 6.25;
/** Ende der Triebwerksgondeln und des Heckträgers darüber */
const NOZZLE = 13.75;
const END = 17.4;
const EX = 0.5;
const EY = -0.3;
const axis = curve([[0, -0.36], [1.2, -0.27], [2.8, -0.1], [4.4, 0], [12, 0], [14.3, 0.14], [END, 0.34]]);
const tube = table([
  // s, halbe Breite, oben, unten
  [0, 0.012, 0.012, 0.012], [0.14, 0.075, 0.075, 0.075], [0.5, 0.19, 0.19, 0.19], [1.2, 0.36, 0.36, 0.36], [2.2, 0.52, 0.52, 0.53], [3.2, 0.61, 0.6, 0.69],
  [4.4, 0.66, 0.7, 0.82], [6, 0.7, 0.76, 0.87], [8, 0.71, 0.78, 0.85], [10, 0.68, 0.78, 0.72], [12, 0.58, 0.72, 0.46], [13.6, 0.5, 0.62, 0.3], [15, 0.4, 0.5, 0.24], [16.4, 0.26, 0.36, 0.17], [END, 0.1, 0.17, 0.07]
]);
const ridge = table([[5.6, 0.14, 0.7], [6.4, 0.3, 0.96], [7.2, 0.31, 1.03], [9, 0.26, 1.03], [11, 0.2, 0.97], [13, 0.13, 0.84], [15, 0.08, 0.6]]);
const crate = table([
  // Einlaufkästen: s, halbe Breite, oben, unten, Kantigkeit
  [MOUTH - 0.6, 1.24, 0.44, 0.74, 5], [6.9, 1.32, 0.52, 0.88, 4.6], [8.2, 1.37, 0.52, 0.93, 4.6], [9.8, 1.32, 0.46, 0.93, 4.4], [11.4, 1.2, 0.36, 0.9, 3.8], [12.7, 1.08, 0.26, 0.86, 3], [NOZZLE, 1.0, 0.2, 0.8, 2.6]
]);
const slim: Shape = {
  cy: axis,
  r: (c, sn, s) => {
    const [w, u, d] = tube(s) as [number, number, number];
    const main = oval(c, sn, w, u, d, 2.05, 2.35);
    if (s < 5.6 || s > 15 || sn <= 0) return main;
    const [rw, ru] = ridge(s) as [number, number];
    return join(main, oval(c, sn, rw, ru, 0.2, 2.3), 0.13);
  }
};
const body: Shape = {
  cy: axis,
  r: (c, sn, s) => {
    const a = slim.r(c, sn, s);
    if (s < MOUTH - 0.6) return a;
    const [w, u, d, n] = crate(s) as [number, number, number, number];
    let e = oval(c, sn, w, u, d, n);
    if (s > 11.4) e = mix(e, join(beside(c, sn, EX, EY - axis(s), 0.53, 0.51), oval(c, sn, 0.62, 0.3, 0.42, 2.6), 0.14), smooth(11.4, NOZZLE - 0.1, s));
    return join(a, e, 0.15);
  }
};
const rake = (a: number, s: number): number => {
  if (Math.abs(s - MOUTH) > 1.5) return 0;
  const q = a < -Math.PI / 2 ? -Math.PI - a : a;
  return -0.26 * (q < -Math.PI / 4 ? -1 : Math.sin(2 * Math.min(0.5, q))) * (1 - smooth(0, 1.5, Math.abs(s - MOUTH)));
};

const outline = ends(3.05, 7.0, 1.0, 0.9, 2.3);
const half = (s: number): number => 0.46 * outline(s);
const hood: Hood = {
  from: 3.05, to: 7.0, n: 2.3, half,
  rise: crest(slim, half, curve([[3.05, 0.51], [3.35, 0.74], [3.75, 1.02], [4.2, 1.2], [4.8, 1.27], [5.6, 1.27], [6.2, 1.21], [6.65, 1.12], [7.0, 1.02]]))
};

const WING_Y = -0.58;
const FOLD = 4.05;
const bend = (x: number): number => 0.212 * Math.max(0, x - FOLD);
const AILERON = { from: 2.75, to: 3.95, hinge: 0.76 };
const FLAP = { from: 1.45, to: 2.68, hinge: 0.79 };
const wingPlan: Plan = {
  from: 0.95, to: 5.85, tip: 0.07, nose: 0.62, step: 0.3, chord: 15,
  // Sägezahn am Klappgelenk
  le: (x) => 7.35 + 1.0 * (x - 1.35) - 0.34 * smooth(FOLD - 0.02, FOLD + 0.02, x), te: (x) => 12.72 + 0.21 * (x - 1.35), y: bend,
  thick: (x) => 0.32 - 0.042 * x, knots: [3.99, 4.03, FOLD, 4.07, 4.11], flaps: [FLAP, AILERON]
};
const RUDDER = { from: 1.12, to: 2.35, hinge: 0.78 };
const fin: Plan = {
  from: 0.62, to: 2.7, tip: 0.1, step: 0.16, chord: 13,
  le: (y) => 12.6 + 1.6 * (y - 0.9) - 1.7 * (1 - smooth(0.7, 1.35, y)) ** 1.5, te: (y) => 16.75 + 0.3 * (y - 0.9),
  thick: (y) => 0.2 - 0.045 * y, knots: [0.7, 0.8, 0.95], flaps: [RUDDER], tone: [1, 1]
};
const TAIL_ROLL = -0.406;
const TAIL_Y = 0.22;
const tail: Plan = {
  from: 0.22, to: 2.92, tip: 0.09, step: 0.3, chord: 12, le: (x) => 14.5 + 0.84 * (x - 0.3), te: (x) => 16.92 + 0.24 * (x - 0.3), thick: (x) => 0.13 - 0.03 * x
};
const HARD_Y = -1.28;
const HARD_S = 9.9;
const border = (y: number, s: number): number => y + 0.34 - 0.12 * smooth(12, 15, s) * 3;

export const phantom: JetDesign = {
  length: 17.75, span: 11.7, origin: 9.2, seed: 41,
  hardpoint: [0, HARD_Y, HARD_S],
  spots: { number: [2.72, -0.06, 0.52], tail: [15.35, 1.62, 0.8], kills: [5.6, 0.34, 0.3] },
  paint: {
    top: 0x8b908d, second: 0x858a88, belly: 0xb9bcb7, mark: 0x23272b, camo: [0.4, 0.5, 9], soft: 0.05,
    rough: 0.48, metal: 0, wear: 0.4, primer: 0x7d8486, bare: 0xa3a6a8, bareMetal: 0.8
  },
  build(b) {
    const { skin: m, glass, glow, sheet } = b;
    const rnd = () => sheet.random();
    const F = sheet.field(0, 0, 2048, 820, 0, 17.6, 0, 1);
    const WR = sheet.field(0, 820, 1024, 460, 6.8, 14, 0.8, 6);
    const WL = sheet.field(1024, 820, 1024, 460, 6.8, 14, 0.8, 6);
    const WU = sheet.field(0, 1280, 1024, 400, 6.8, 14, 0.8, 6);
    const FN = sheet.field(1024, 1280, 600, 400, 10.4, 17.6, 0.55, 2.95);
    const TP = sheet.field(1624, 1280, 424, 400, 14.3, 17.8, 0.1, 3);
    const TK = sheet.field(0, 1680, 900, 180, 0, 1, 0, 1);
    const PY = sheet.field(900, 1680, 500, 180, 8, 12.4, 0, 0.9);
    F.draw(() => {
      hullSeams(F, [2.2, 2.95, 5.2, 7.2, 8.1, 9.1, 10.1, 11.1, 12.1, 13.0, 14.4, 15.3, 16.3], [[90, 7, 16.8], [58, 7.1, 13.6], [26, 2.2, 6.1], [20, 7, 13.6], [-22, 2.2, 13.6], [-50, 2.2, 13.6], [-90, 2.2, 13.6]], 0.09);
      for (const t of pair(2)) {
        F.hatch(2.35, t - 0.06, 2.85, t + 0.05, 10); F.hatch(3.2, t - 0.07, 4.1, t - 0.01, 9); F.hatch(4.4, t - 0.07, 5.0, t); F.script(3.3, t + 0.02, 0.5, 0.006, 0.6, 3); F.script(4.5, t + 0.02, 0.4, 0.006, 0.6, 2);
        F.hatch(7.4, t - 0.045, 8.0, t + 0.04); F.hatch(9.3, t - 0.04, 9.9, t + 0.03, 14); F.hatch(10.3, t - 0.045, 11.0, t + 0.045); F.script(9.4, t + 0.045, 0.5, 0.006, 0.6, 2);
        // roter Warnstreifen vor den Verdichterscheiben
        F.toneLine([[8.35, t - 0.1], [8.35, t + 0.07]], 0.5, 9);
      }
      for (const t of pair(-42)) { F.hatch(8.4, t - 0.04, 10.0, t + 0.045, 5, 0.9); F.hatch(10.3, t - 0.045, 12.0, t + 0.045, 5, 0.9); F.hatch(12.2, t - 0.04, 12.9, t + 0.04, 8); }
      for (const t of pair(74)) { F.hatch(7.5, t - 0.02, 8.3, t + 0.02); F.hatch(9.4, t - 0.02, 10.0, t + 0.02); F.hatch(11.3, t - 0.02, 12.0, t + 0.02); }
      // Halb versenkte Mulden für Sparrow-Raketen
      for (const t of pair(-66)) { F.toneRect(7.4, t - 0.014, 11.0, t + 0.014, -0.5); F.seam([[7.4, t - 0.014], [11.0, t - 0.014], [11.0, t + 0.014], [7.4, t + 0.014], [7.4, t - 0.014]], 0.8, 2); }
      F.hatch(2.4, 0.465, 3.9, 0.535, 4, 1);
      for (let i = 0; i < 22; i++) F.streak(7 + rnd() * 5.5, 0.5 + (rnd() - 0.5) * 0.35, 0.8 + rnd() * 1.6, 0.005 + rnd() * 0.01, 0.16 + rnd() * 0.22);
      F.sootRamp(12.4, 13.8, 0.5);
      for (let i = 0; i < 10; i++) F.streak(13.6 + rnd() * 1.6, 0.5 + (rnd() - 0.5) * 0.3, 1.4, 0.03 + rnd() * 0.03, 0.3);
    });
    [WR, WL, WU].forEach((f, k) => f.draw(() => {
      wingSeams(f, wingPlan, [0.12, 0.36, 0.6], [1.45, 2.1, 2.75, 3.4, 4.6, 5.2], 0.09);
      f.seam([[wingPlan.le(FOLD), FOLD], [wingPlan.te(FOLD), FOLD]], 1, 3); f.toneLine([[wingPlan.le(FOLD), FOLD], [wingPlan.te(FOLD), FOLD]], -0.3, 12);
      f.hatch(9.7, 1.6, 10.6, 2.05, 12); f.hatch(10.4, 2.6, 11.0, 3.0); f.hatch(11.6, 4.4, 12.1, 4.75); f.hatch(11.9, 1.7, 12.5, 2.6, 6, 0.8);
      for (let i = 0; i < 14; i++) f.streak(10.6 + rnd() * 1.6, 1.4 + rnd() * 4, 0.6 + rnd() * 1, 0.02 + rnd() * 0.06, 0.12 + rnd() * 0.2);
      // Trittfläche neben dem Rumpf
      if (k < 2) f.tone([[8.2, 1.3], [12.2, 1.3], [12.2, 1.78], [8.7, 1.78]], -0.4);
      f.script(11.2, 2.2, 0.5, 0.05, 0.6, 2);
    }));
    FN.draw(() => {
      wingSeams(FN, fin, [0.14, 0.42], [1.15, 1.65, 2.1, 2.48], 0.09);
      FN.tone([[14, 2.5], [18, 2.5], [18, 3], [14, 3]], -0.35);
      for (let i = 0; i < 6; i++) FN.streak(14.4 + rnd(), 1 + rnd() * 1.4, 1, 0.04, 0.16);
      FN.hatch(14.6, 1.0, 15.3, 1.35); FN.soot(16.8, 0.7, 1.4, 0.3, 0.3);
    });
    TP.draw(() => { wingSeams(TP, tail, [0.16, 0.5, 0.8], [1.0, 1.75, 2.4], 0.1); TP.soot(16, 0.5, 1.8, 1.0, 0.55); for (let i = 0; i < 6; i++) TP.streak(15.6 + rnd() * 0.5, 0.6 + rnd() * 1.8, 0.8, 0.05, 0.2); });
    TK.draw(() => {
      for (const s of [0.16, 0.36, 0.62, 0.84]) TK.joint([[s, 0], [s, 1]], 0.55, 6);
      TK.joint([[0.05, 0.5], [0.95, 0.5]], 0.45, 5); TK.joint([[0.05, 0], [0.95, 0]], 0.45, 5); TK.streak(0.42, 0.25, 0.4, 0.08, 0.3); TK.script(0.45, 0.2, 0.08, 0.05, 0.6, 2);
    });
    PY.draw(() => { PY.joint([[8, 0.3], [12.4, 0.3]], 0.5, 5); for (const s of [9.4, 10, 10.8, 11.4]) PY.joint([[s, 0], [s, 0.9]], 0.5, 5); });

    // ── Rumpf bis zu den Gondelenden ──
    const cols = columns(120, (a) => 1 + 2.4 * Math.exp(-(((a - 0.34) / 0.2) ** 2)) + 2.2 * Math.exp(-(((a + 0.6) / 0.22) ** 2)) + 1.0 * Math.exp(-(((a - 1.4) / 0.25) ** 2)));
    const hr = hoodRows(hood, 1.0, 0.9, 36);
    const RADOME = look(0x15181a, 0, 0.4);
    const all = [
      0, 0.03, 0.08, 0.16, 0.3, 0.48, ...steps([0.7, 2.19], 0.2), ...steps([2.2, 3.05], 0.2), ...hr.slice(1, -1), ...steps([7.0, 12.9], 0.22), ...steps([12.91, NOZZLE], 0.12), MOUTH
    ].sort((p, q) => p - q).filter((s, i, l) => i === 0 || s - l[i - 1]! > 1e-4);
    const cutAt = all.indexOf(MOUTH);
    hull(m, {
      body: slim, rows: all.slice(0, cutAt + 2), angles: cols, hood, map: F.map, ghost: [0, 1], rake, up: border,
      each: (p, _i, _j, _x, y, s) => { if (s < 2.195) p.look = RADOME; else if (s < 3.6 && y > axis(s) + 0.42) p.look = look(0x1d2022, 0, 0.75); }
    });
    hull(m, {
      body, rows: all.slice(cutAt - 1), angles: cols, hood, map: F.map, ghost: [1, 0], rake, up: border,
      each: (p, _i, _j, _x, y, s) => { if (s > 12.905 && y < 0.2) p.look = burnt(0.12 + 0.2 * smooth(12.9, NOZZLE, s)); }
    });
    // Rückwand der Gondeln; darüber läuft der Heckträger weiter
    m.grid(cols.length - 1, 1, (i, j) => {
      const a = cols[i]!;
      const r = body.r(Math.cos(a), Math.sin(a), NOZZLE) * (j ? 0.02 : 1);
      return [Math.cos(a) * r, axis(NOZZLE) + Math.sin(a) * r, NOZZLE - (j ? 0.1 : 0)];
    }, { look: SOOT, ao: 0.5 });
    hull(m, {
      body: slim, rows: [...steps([NOZZLE - 0.4, 16.6], 0.24), ...steps([16.65, END], 0.12)], angles: columns(56), map: F.map, up: () => 1,
      // blankes Titan über den Düsen
      each: (p, _i, _j, _x, y, s) => { if (y < axis(s) + 0.02) p.look = burnt(0.1 + 0.16 * smooth(16.6, 14, s)); }
    });
    m.turn([[0.1, END - 0.02], [0.09, 17.55], [0.05, 17.7], [0, 17.74]], { y: axis(END) + 0.04, seg: 18, look: PAINT, crease: 0.4 });
    m.both(() => m.grid(16, 3, (i, j) => {
      const a = mix(-1.0, 0.7, i / 16);
      const s = MOUTH + rake(a, MOUTH) + j * 0.25;
      const r = slim.r(Math.cos(a), Math.sin(a), s) - 0.004 - j * 0.02;
      return [Math.cos(a) * r, Math.sin(a) * r, s];
    }, { look: DARK, ao: 0.3 }));
    m.both(() => sideIntake(m, {
      fore: slim, full: body, s: MOUTH, rake, gap: 0.1, lip: 0.03, plate: 0.78,
      end: { x: EX, y: EY + 0.05, s: 9.0, r: 0.42 }, inside: look(0xa9adab, 0, 0.5)
    }));

    // ── Düsen unter dem Träger ──
    m.both(() => {
      m.turn([[0.48, NOZZLE - 0.06, SOOT], [0.515, NOZZLE, TITAN], [0.51, NOZZLE + 0.12, TITAN], [0.49, NOZZLE + 0.16, IRON], [0.46, NOZZLE + 0.16, IRON]], { x: EX, y: EY, seg: 48 });
      petals(m, 22, EX, EY, NOZZLE + 0.13, NOZZLE + 0.72, 0.49, 0.42, burnt, { gap: 0.05, bulge: 0.015, scallop: 0.02, thick: 0.02 });
      m.turn([
        [0.405, NOZZLE + 0.69, look(0x6f6a62, 0.3, 0.7)], [0.37, NOZZLE + 0.3, look(0x4b443d, 0.5, 0.65)], [0.42, NOZZLE - 0.2, SOOT], [0.42, 12.3, SOOT], [0, 12.3, SOOT]
      ], { x: EX, y: EY, seg: 40, crease: 0.9, each: (p, _i, _j, _x, _y, s) => { p.ao = mix(0.8, 0.1, smooth(14.4, 13.2, s)); p.glow = 0.6 * smooth(13.8, 12.4, s); } });
      for (const r of [0.13, 0.27]) m.turn([[r, 12.9], [r + 0.02, 12.96], [r, 13.02], [r - 0.02, 12.96], [r, 12.9]], { x: EX, y: EY, seg: 30, look: look(0x51463e, 1, 0.6), ao: 0.5, each: (p) => { p.glow = 1; } });
      for (let i = 0; i < 6; i++) m.place(EX, EY, 0, (i * Math.PI) / 3, () => m.box(0.22, 0, 13.0, 0.36, 0.022, 0.05, { look: look(0x51463e, 1, 0.6), ao: 0.4 }, 0.005));
    });
    for (const x of [EX, -EX]) {
      glow.ember(x, EY, 14.15, 0.37, 0.9);
      glow.flame({ x, y: EY, s: 14.35, length: 5.2, radius: 0.37, diamonds: 5, outer: [1, 0.3, 0.1], inner: [1, 0.52, 0.24], core: [0.92, 0.82, 0.86] });
    }

    // ── Tragflächen: aussen hochgeknickt ──
    m.both((side) => {
      b.joints.push(flapJoint(wingPlan, AILERON, 0, WING_Y, 0, side));
      const f = side > 0 ? WR : WL;
      const plan: Plan = { ...wingPlan, over: f.map, under: WU.map, flaps: [FLAP, { ...AILERON, bone: b.joints.length }] };
      m.place(0, WING_Y, 0, 0, () => {
        wing(m, plan);
        const low: Shape = { cy: () => -WING_Y, r: body.r };
        fillet(m, plan, low, 0.13, 0.5, 1, { map: f.map, up: (y, s) => border(y + WING_Y, s) });
      });
    });
    // ── Leitwerk ──
    b.joints.push(flapJoint(fin, RUDDER, 0, 0, Math.PI / 2, 1));
    m.place(0, 0, 0, Math.PI / 2, () => {
      const plan = { ...fin, over: FN.map, under: FN.map, flaps: [{ ...RUDDER, bone: b.joints.length }] };
      wing(m, plan);
      m.turn([[0, 15.42], [0.03, 15.47], [0.052, 15.62], [0.052, 17.1], [0.035, 17.3], [0, 17.34]], { x: 2.7, y: 0, seg: 14, look: PAINT, crease: 0.3 });
      for (const g of [1, -1] as const) fillet(m, { ...plan, from: 0.72 }, upright({ cy: () => 0, r: (c, sn, s) => slim.r(c, sn, s) + axis(s) * Math.max(0, sn) }), 0.09, 0.1, g, { map: FN.map, up: () => 1 });
    });
    m.both((side) => {
      b.joints.push({ at: [side * 0.4, TAIL_Y - 0.08, 15.95], axis: [side * Math.cos(TAIL_ROLL), Math.sin(TAIL_ROLL), 0] });
      m.bone = b.joints.length;
      m.place(0, TAIL_Y, 0, TAIL_ROLL, () => wing(m, { ...tail, over: TP.map, under: TP.map, tone: [1, 1] }));
      m.bone = 0;
      m.blob(0.3, TAIL_Y - 0.06, 15.8, 0.12, 0.17, 1.05, { look: PAINT, up: 1 }, 20);
    });

    // ── Zwei Sitze unter langer Haube ──
    const frame = { look: look(0x7b817f, 0, 0.5), edge: 0.2 };
    cockpit(m, hood, slim, hr, { seat: 4.62, panel: 3.68, helmet: look(0xa7a79c, 0, 0.35), hud: true });
    cockpit(m, hood, slim, hr, { seat: 5.98, panel: 5.28, helmet: look(0x9d9a88, 0, 0.35) });
    hoodSill(m, hood, slim, hr, 0.055, 0.03, frame);
    hoodBow(m, hood, slim, 3.82, 0.085, 0.017, frame, 0.09);
    hoodBow(m, hood, slim, 5.14, 0.11, 0.018, frame);
    hoodBow(m, hood, slim, 5.42, 0.08, 0.016, frame);
    hoodBow(m, hood, slim, 6.52, 0.1, 0.016, frame);
    for (const f of [0.3, 0.7]) hoodRail(m, hood, slim, 3.16, 3.84, f, 0.055, 0.015, frame);
    hoodRail(m, hood, slim, 6.5, 6.95, 0.5, 0.34, 0.012, frame);
    hoodGlass(glass, hood, slim, hr, look(0x0f1412, 0, 0.05, 0.5));

    // ── Mittelträger, Zusatztanks, Kleinteile ──
    m.box(0, (HARD_Y - 0.86) / 2, HARD_S, 0.17, -0.84 - HARD_Y, 2.3, { look: PAINT, up: -1 }, 0.05);
    m.box(0, HARD_Y + 0.02, HARD_S, 0.11, 0.06, 1.05, { look: look(0x34383a, 0.2, 0.6) }, 0.012);
    for (const s of [HARD_S - 0.38, HARD_S + 0.38]) m.both(() => {
      m.pipe([[0.04, HARD_Y + 0.05, s], [0.1, HARD_Y + 0.02, s], [0.125, HARD_Y - 0.05, s]], 0.014, { look: STEEL }, 6);
      m.blob(0.125, HARD_Y - 0.052, s, 0.024, 0.014, 0.024, { look: DARK }, 8);
    });
    const wingLow: Plan = { ...wingPlan, y: (x) => WING_Y + bend(x) };
    m.both(() => {
      pylon(m, wingLow, 3.35, 9.75, 11.9, -1.06, { width: 0.14, rake: 0.55, back: 0.35, map: PY.map, shoe: [10.2, 11.2] });
      dropTank(m, 3.35, -1.06, 10.6, 6.0, 0.34, { map: (s, t) => TK.map((s - 7.6) / 6, t), tone: -1, fins: 0 });
      scoop(m, 0.52, 0.66, 8.6, 0.24, 0.09, 0.55, -0.6);
    });
    // Suchkopf unter dem Radom, Staurohr am Leitwerk, Antennen, Fanghaken
    m.blob(0, axis(2.0) - 0.53, 1.95, 0.12, 0.12, 0.72, { look: look(0x2b3033, 0, 0.5) }, 20);
    m.blob(0, axis(1.4) - 0.5, 1.3, 0.085, 0.085, 0.1, { look: look(0x1a1512, 0.8, 0.08) }, 16);
    blade(m, 0, 1.0, 8.3, 0.28, 0.26, 0.18, { taper: 0.55, thick: 0.03 });
    blade(m, 0, -0.78, 4.6, 0.26, 0.22, 0.14, { up: -1, thick: 0.03 });
    m.pipe([[0, -0.72, 12.4], [0, -0.68, 13.6], [0, -0.52, 14.9]], 0.05, { look: STEEL }, 10);
    m.box(0, -0.54, 14.98, 0.13, 0.05, 0.16, { look: IRON }, 0.015);
    navLights(b, [5.83, WING_Y + bend(5.83), 12.4], [0, 2.7, 17.36], 0.15);
  },
  pose(roll, pitch, _bay, set) {
    set(1, -0.34 * roll);
    set(2, -0.34 * roll);
    set(3, 0.1 * roll);
    set(4, -0.28 * pitch - 0.06 * roll);
    set(5, 0.28 * pitch - 0.06 * roll);
  }
};
const TITAN = look(0x6a6764, 1, 0.5);
