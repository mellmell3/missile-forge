/** F/A-18 Hornet: zwei Triebwerke, lange Vorflügelwurzeln, schräges Doppelleitwerk, Lenkwaffen an den Flügelenden. */
import {
  DARK, IRON, PAINT, SOOT, STEEL, beside, blade, burnt, cockpit, columns, crest, dropTank, ends, fillet, hoodBow, hoodGlass, hoodRows, hoodSill,
  hull, join, look, curve, mix, oval, petals, pylon, sideIntake, smooth, steps, table, wing, type Hood, type Plan, type Shape, type V
} from './jet-kit.ts';
import { flapJoint, hullSeams, navLights, pair, scoop, wingSeams, type JetDesign } from './jet-plan.ts';

const NOSE = 0.75;
const MOUTH = 7.35;
const END = 15.5;
const EX = 0.66;
const axis = curve([[NOSE, -0.2], [2.4, -0.15], [5, 0]]);
const spine = table([
  // s, halbe Breite, oben, unten
  [NOSE, 0.012, 0.012, 0.012], [0.9, 0.06, 0.06, 0.06], [1.3, 0.185, 0.18, 0.185], [2, 0.345, 0.335, 0.35], [3, 0.52, 0.5, 0.54], [4.2, 0.665, 0.65, 0.7],
  [5.6, 0.75, 0.76, 0.8], [7, 0.78, 0.84, 0.85], [9, 0.8, 0.9, 0.82], [11, 0.78, 0.82, 0.7], [13, 0.68, 0.62, 0.52], [END, 0.5, 0.4, 0.34]
]);
const crate = table([
  // Einlaufkästen: s, halbe Breite, oben, unten, Kantigkeit
  [MOUTH - 0.6, 1.6, 0.05, 0.96, 5.5], [8.6, 1.64, 0.14, 1.0, 5], [10.4, 1.62, 0.3, 0.93, 4.4], [12.4, 1.55, 0.44, 0.8, 3.6], [14.2, 1.42, 0.52, 0.68, 2.9], [END, 1.24, 0.56, 0.58, 2.4]
]);
const slim: Shape = {
  cy: axis,
  r: (c, sn, s) => {
    const [w, u, d] = spine(s) as [number, number, number];
    return oval(c, sn, w, u, d, 2.05, 2.25);
  }
};
const body: Shape = {
  cy: axis,
  r: (c, sn, s) => {
    const a = slim.r(c, sn, s);
    if (s < MOUTH - 0.6) return a;
    const [w, u, d, n] = crate(s) as [number, number, number, number];
    let e = oval(c, sn, w, u, d, n);
    if (s > 11.5) {
      // hinten werden aus dem Kasten zwei runde Gondeln
      const pods = join(beside(c, sn, EX, 0, 0.575, 0.575), oval(c, sn, 0.7, 0.34, 0.34, 2.6), 0.16);
      e = mix(e, pods, smooth(11.5, 15.2, s));
    }
    return join(a, e, 0.16);
  }
};
const rake = (a: number, s: number): number => {
  if (Math.abs(s - MOUTH) > 1.6) return 0;
  const q = a < -Math.PI / 2 ? -Math.PI - a : a;
  return -0.42 * (q < -Math.PI / 4 ? -1 : Math.sin(2 * Math.min(0.3, q))) * smooth(0.9, 0.3, q) * (1 - smooth(0, 1.6, Math.abs(s - MOUTH)));
};

const outline = ends(3.35, 6.55, 1.25, 1.35, 2.2);
const half = (s: number): number => 0.47 * outline(s);
const hood: Hood = {
  from: 3.35, to: 6.55, n: 2.15, half,
  rise: crest(slim, half, curve([[3.35, 0.5], [3.6, 0.63], [4.1, 0.93], [4.6, 1.16], [5.05, 1.26], [5.5, 1.22], [6.0, 1.06], [6.55, 0.83]]))
};

const WING_Y = 0.1;
const DROOP = -0.035;
const AILERON = { from: 3.75, to: 5.6, hinge: 0.77 };
/** Vorflügelwurzel als weicher Bogen, geht in die gepfeilte Vorderkante über */
const lex = curve([[0.6, 4.2], [0.76, 4.9], [1.0, 5.45], [1.3, 6.1], [1.6, 6.95], [1.84, 7.95], [2.04, 8.85], [2.3, 9.5]]);
const wingPlan: Plan = {
  from: 0.62, to: 6.08, nose: 0.58, step: 0.32, chord: 15,
  le: (x) => (x < 2.3 ? lex(x) : 9.5 + 0.86 * (x - 2.3)), te: (x) => 14.45 + 0.02 * x, y: (x) => DROOP * x,
  thick: (x) => 0.29 - 0.036 * x - 0.07 * smooth(2.1, 0.7, x), knots: [0.76, 0.88, 1.0, 1.15, 1.3, 1.45, 1.6, 1.72, 1.84, 1.94, 2.04, 2.16, 2.3],
  flaps: [{ from: 1.75, to: 3.66, hinge: 0.8 }, AILERON]
};
const RUDDER = { from: 0.55, to: 2.15, hinge: 0.72 };
const fin: Plan = {
  from: -0.12, to: 2.72, tip: 0.14, step: 0.3, chord: 13, le: (y) => 12.35 + 0.88 * y, te: (y) => 15.35 + 0.3 * y,
  thick: (y) => 0.17 - 0.036 * y, flaps: [RUDDER], tone: [1, 1]
};
const FIN_AT: V = [1.2, 0.46, 0];
const CANT = 0.36;
const tail: Plan = {
  from: 1.2, to: 3.45, tip: 0.12, step: 0.32, chord: 12, le: (x) => 14.8 + 0.94 * (x - 1.2), te: (x) => 17.02 + 0.4 * (x - 1.2), thick: (x) => 0.15 - 0.03 * x
};
const TAIL_Y = -0.1;
const PX = 2.8;
const HARD_Y = -0.62;
/** Mittelstation unter dem Rumpf trägt die grosse Rakete */
const BELLY_Y = -1.3;
const border = (y: number, s: number): number => y + 0.04 + 0.14 * smooth(8, 4, s);

export const hornet: JetDesign = {
  length: 17.3, span: 12.5, origin: 9.6, seed: 33,
  hardpoint: [0, BELLY_Y, 10.6],
  spots: { number: [3.5, 0.1, 0.56], tail: [15.1, 1.75, 0.7], kills: [5.3, 0.3, 0.32] },
  paint: {
    top: 0x6f7a82, second: 0x68737b, belly: 0x8f9aa1, mark: 0x434a50, camo: [0.4, 0.5, 9], soft: 0.09,
    rough: 0.5, metal: 0, wear: 0.24, primer: 0x7d8486, bare: 0x8f9498, bareMetal: 0.6
  },
  build(b) {
    const { skin: m, glass, glow, sheet } = b;
    const rnd = () => sheet.random();
    sheet.rivet = 0.55;
    const F = sheet.field(0, 0, 2048, 860, 0.6, 15.7, 0, 1);
    const WR = sheet.field(0, 860, 1024, 440, 4, 14.8, 0.4, 6.3);
    const WL = sheet.field(1024, 860, 1024, 440, 4, 14.8, 0.4, 6.3);
    const WU = sheet.field(0, 1300, 1024, 400, 4, 14.8, 0.4, 6.3);
    const FN = sheet.field(1024, 1300, 560, 400, 12, 16.4, -0.2, 2.8);
    const TP = sheet.field(1584, 1300, 464, 400, 14.6, 18.1, 1.1, 3.55);
    const TK = sheet.field(0, 1700, 900, 180, 0, 1, 0, 1);
    const PY = sheet.field(900, 1700, 500, 180, 9.4, 13, 0, 0.9);
    F.draw(() => {
      hullSeams(F, [2.25, 2.95, 6.75, 7.9, 8.9, 9.9, 10.9, 11.9, 12.9, 13.8, 14.6], [[90, 6.6, 15.4], [62, 6.8, 15.3], [30, 2.25, 6.6], [18, 8.4, 15.3], [-20, 2.25, 7], [-24, 8, 15.3], [-48, 2.25, 15.3], [-90, 2.25, 15.3]], 0.07);
      for (const t of pair(4)) {
        F.hatch(2.4, t - 0.035, 2.85, t + 0.03); F.hatch(3.2, t - 0.05, 4.2, t + 0.01, 10); F.hatch(4.5, t - 0.05, 5.1, t); F.script(3.3, t + 0.02, 0.5, 0.005, 0.6, 3); F.script(5.3, t - 0.03, 0.4, 0.005, 0.6, 2);
        // Leuchtstreifen
        F.toneRect(2.35, t + 0.04, 3.1, t + 0.05, 0.9);
      }
      for (const t of pair(-12)) { F.hatch(8.3, t - 0.04, 9.4, t + 0.03); F.hatch(10.1, t - 0.04, 10.7, t + 0.03); F.hatch(12.2, t - 0.04, 12.7, t + 0.03, 14); F.script(8.4, t + 0.04, 0.6, 0.005, 0.6, 2); F.script(11.1, t, 0.5, 0.005, 0.6, 2); }
      for (const t of pair(-40)) { F.hatch(8.1, t - 0.04, 9.9, t + 0.045, 5, 0.9); F.hatch(10.4, t - 0.035, 12, t + 0.035, 5, 0.9); }
      for (const t of pair(76)) { F.hatch(7.1, t - 0.02, 7.8, t + 0.02); F.hatch(9.1, t - 0.02, 9.7, t + 0.02); F.hatch(11.1, t - 0.02, 11.8, t + 0.02); }
      // Luftbremse auf dem Rücken
      F.seam([[8.0, 0.98], [9.6, 0.98]], 0.9, 2); F.seam([[8.0, 0.02], [9.6, 0.02]], 0.9, 2); F.seam([[9.6, 0], [9.6, 0.02]], 0.9, 2); F.seam([[9.6, 0.98], [9.6, 1]], 0.9, 2);
      F.hatch(2.5, 0.47, 3.9, 0.53, 4, 1);
      for (let i = 0; i < 20; i++) F.streak(8 + rnd() * 6, 0.5 + (rnd() - 0.5) * 0.4, 0.8 + rnd() * 1.6, 0.004 + rnd() * 0.008, 0.14 + rnd() * 0.2);
      F.sootRamp(14.2, 15.6, 0.35);
      F.toneLine([[2.22, 0], [2.22, 1]], 0.5, 3);
    });
    [WR, WL, WU].forEach((f) => f.draw(() => {
      wingSeams(f, { ...wingPlan, from: 1.4 }, [0.17, 0.42, 0.64], [2.3, 3.05, 3.7, 4.4, 5.1, 5.7], 0.07);
      f.joint([[5.6, 0.82], [9.4, 0.98], [14.4, 1.0]], 0.4, 5); f.joint([[7.6, 0.4], [7.6, 1.25]], 0.4, 5); f.joint([[9.1, 0.4], [9.1, 1.8]], 0.4, 5);
      f.hatch(10.4, 1.7, 11.2, 2.15, 12); f.hatch(11.4, 3.3, 11.9, 3.62); f.hatch(12.5, 4.6, 12.9, 4.95);
      // Vorflügel
      f.seam(Array.from({ length: 12 }, (_, i) => { const x = 2.1 + i * 0.36; return [wingPlan.le(x) + 0.42 - 0.02 * i, x] as const; }), 0.85, 2);
      for (let i = 0; i < 10; i++) f.streak(12 + rnd() * 1.4, 1.6 + rnd() * 4, 0.6 + rnd() * 0.8, 0.02 + rnd() * 0.05, 0.12 + rnd() * 0.15);
      f.script(12.2, 2.5, 0.5, 0.05, 0.6, 2); f.script(11.4, 2.0, 0.4, 0.05, 0.6, 1);
      f.toneLine([[10.0, 1.62], [13.2, 1.62]], 0.6, 2, [14, 8]);
    }));
    FN.draw(() => {
      wingSeams(FN, fin, [0.13, 0.4], [0.5, 1.1, 1.7, 2.2], 0.07);
      FN.tone([[12, 2.24], [17, 2.24], [17, 2.9], [12, 2.9]], 0.45);
      FN.toneRect(13.9, 1.86, 14.7, 1.94, 0.9); FN.hatch(13.3, 0.3, 14, 0.62);
      for (let i = 0; i < 4; i++) FN.streak(14.4 + rnd() * 0.5, 0.5 + rnd() * 1.6, 0.8, 0.03, 0.14);
    });
    TP.draw(() => { wingSeams(TP, tail, [0.14, 0.45, 0.8], [1.8, 2.5, 3.1], 0.07); TP.soot(16.2, 1.2, 1, 0.5, 0.3); TP.script(16.2, 2.2, 0.4, 0.05, 0.6, 1); });
    TK.draw(() => { for (const s of [0.16, 0.36, 0.62, 0.84]) TK.joint([[s, 0], [s, 1]], 0.5, 6); TK.joint([[0.05, 0.5], [0.95, 0.5]], 0.4, 5); TK.joint([[0.05, 0], [0.95, 0]], 0.4, 5); TK.streak(0.42, 0.25, 0.4, 0.06, 0.2); TK.script(0.42, 0.2, 0.1, 0.05, 0.6, 2); });
    PY.draw(() => { PY.joint([[9.4, 0.3], [13, 0.3]], 0.45, 5); for (const s of [10.4, 11, 11.6]) PY.joint([[s, 0], [s, 0.9]], 0.45, 5); PY.script(10.6, 0.4, 0.3, 0.04, 0.6, 2); });

    // ── Rumpf ──
    const cols = columns(116, (a) => 1 + 3 * Math.exp(-(((a - 0.05) / 0.12) ** 2)) + 2.2 * Math.exp(-(((a + 0.52) / 0.16) ** 2)) + 0.6 * Math.exp(-(((a - 0.6) / 0.5) ** 2)));
    const hr = hoodRows(hood, 1.25, 1.35);
    const RADOME = look(0x565d62, 0, 0.42);
    const all = [
      ...[0, 0.025, 0.07, 0.15, 0.28, 0.45].map((d) => NOSE + d), ...steps([1.4, 2.21], 0.21), ...steps([2.22, 3.35], 0.24), ...hr.slice(1, -1), ...steps([6.55, 14.79], 0.25), ...steps([14.8, END], 0.14), MOUTH
    ].sort((p, q) => p - q).filter((s, i, l) => i === 0 || s - l[i - 1]! > 1e-4);
    const cutAt = all.indexOf(MOUTH);
    hull(m, {
      body: slim, rows: all.slice(0, cutAt + 2), angles: cols, hood, map: F.map, ghost: [0, 1], rake, up: border,
      each: (p, _i, _j, _x, _y, s) => { if (s < 2.215) p.look = RADOME; }
    });
    hull(m, {
      body, rows: all.slice(cutAt - 1), angles: cols, hood, map: F.map, ghost: [1, 0], rake, up: border,
      each: (p, _i, _j, _x, _y, s) => { if (s > 14.795) p.look = TITAN; }
    });
    m.both(() => m.grid(16, 3, (i, j) => {
      const a = mix(-1.0, 0.3, i / 16);
      const s = MOUTH + rake(a, MOUTH) + j * 0.25;
      const r = slim.r(Math.cos(a), Math.sin(a), s) - 0.004 - j * 0.02;
      return [Math.cos(a) * r, Math.sin(a) * r, s];
    }, { look: DARK, ao: 0.3 }));
    m.both(() => sideIntake(m, {
      fore: slim, full: body, s: MOUTH, rake, gap: 0.1, lip: 0.03, plate: 0.5,
      end: { x: EX, y: -0.1, s: 10.6, r: 0.44 }, inside: look(0xa9afb0, 0, 0.45)
    }));
    // Rückwand zwischen den Düsen
    m.grid(cols.length - 1, 1, (i, j) => {
      const a = cols[i]!;
      const r = body.r(Math.cos(a), Math.sin(a), END) * (j ? 0.02 : 1);
      return [Math.cos(a) * r, Math.sin(a) * r, END - (j ? 0.12 : 0)];
    }, { look: SOOT, ao: 0.5 });

    // ── Düsen: Kranz, Lamellen, innen Flammhalter ──
    m.both(() => {
      m.turn([
        [0.53, 15.44, SOOT], [0.555, 15.5, TITAN], [0.56, 15.72, TITAN], [0.55, 15.95, TITAN], [0.53, 15.99, IRON], [0.5, 15.99, IRON]
      ], { x: EX, seg: 52 });
      petals(m, 18, EX, 0, 15.96, 16.98, 0.53, 0.405, burnt, { gap: 0.07, bulge: 0.03, scallop: 0.06, thick: 0.022 });
      m.turn([
        [0.395, 16.95, look(0x6f6a62, 0.3, 0.7)], [0.365, 16.45, look(0x59534c, 0.3, 0.7)], [0.35, 16.2, look(0x4b443d, 0.5, 0.65)], [0.43, 15.7, SOOT], [0.46, 15.3, SOOT], [0.45, 13.9, SOOT], [0, 13.9, SOOT]
      ], { x: EX, seg: 44, crease: 0.9, each: (p, _i, _j, _x, _y, s) => { p.ao = mix(0.85, 0.1, smooth(16.9, 15.2, s)); p.glow = 0.55 * smooth(16.2, 14.2, s); } });
      for (const r of [0.13, 0.25, 0.36]) m.turn([[r, 14.6], [r + 0.02, 14.66], [r, 14.72], [r - 0.02, 14.66], [r, 14.6]], { x: EX, seg: 32, look: look(0x51463e, 1, 0.6), ao: 0.5, each: (p) => { p.glow = 1; } });
      for (let i = 0; i < 8; i++) m.place(EX, 0, 0, (i * Math.PI) / 4, () => m.box(0.24, 0, 14.75, 0.4, 0.022, 0.05, { look: look(0x51463e, 1, 0.6), ao: 0.4 }, 0.005));
      m.turn([[0.12, 13.9], [0.1, 14.2], [0, 14.5]], { x: EX, seg: 20, look: SOOT, ao: 0.3, each: (p) => { p.glow = 0.5; } });
    });
    for (const x of [EX, -EX]) {
      glow.ember(x, 0, 16.6, 0.38, 0.9);
      glow.flame({ x, y: 0, s: 16.75, length: 5.6, radius: 0.36, diamonds: 5, outer: [1, 0.3, 0.1], inner: [1, 0.52, 0.24], core: [0.92, 0.82, 0.86] });
    }
    // Heckstachel zwischen den Düsen
    m.turn(Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [0.17 * (1 - t ** 3 * 0.55) * (t < 1 ? 1 : 0.0), mix(15.2, 17.2, t)] as const; }), { y: 0.13, seg: 20, look: PAINT, sx: 0.85, crease: 0.4 });

    // ── Tragflächen mit Vorflügelwurzeln ──
    m.both((side) => {
      b.joints.push(flapJoint(wingPlan, AILERON, 0, WING_Y, 0, side));
      const f = side > 0 ? WR : WL;
      const plan: Plan = { ...wingPlan, over: f.map, under: WU.map, flaps: [wingPlan.flaps![0]!, { ...AILERON, bone: b.joints.length }] };
      m.place(0, WING_Y, 0, 0, () => {
        wing(m, plan);
        fillet(m, plan, { cy: () => -WING_Y, r: body.r }, 0.2, 0.3, 1, { map: f.map, up: () => 1 });
      });
      // Startschiene am Flügelende
      const y = WING_Y + DROOP * 6.15;
      m.box(6.15, y, 13.65, 0.12, 0.13, 2.9, { look: PAINT, up: -1 }, 0.03);
      m.turn([[0, 11.95], [0.03, 12.02], [0.055, 12.2]], { x: 6.15, y, seg: 12, look: PAINT });
      // Sidewinder: schlankes Rohr, Glasauge, vier Ruder vorn, vier Flächen hinten mit kleinen Rädern
      const white = look(0x8f9598, 0, 0.45);
      const [ax, ay] = [6.305, y - 0.005];
      m.turn([
        [0, 11.86, look(0x1d1410, 0.8, 0.06)], [0.026, 11.875, look(0x1d1410, 0.8, 0.06)], [0.042, 11.92, STEEL], [0.056, 12.02, white], [0.064, 12.2, white], [0.064, 12.78, white], [0.0655, 12.79, look(0x8a6a24, 0, 0.5)],
        [0.0655, 12.84, look(0x8a6a24, 0, 0.5)], [0.064, 12.85, white], [0.064, 14.5, white], [0.064, 14.6, look(0x5b4a33, 0, 0.5)], [0.06, 14.72, IRON], [0.04, 14.72, SOOT], [0, 14.66, SOOT]
      ], { x: ax, y: ay, seg: 20, crease: 0.5 });
      for (let k = 0; k < 4; k++) m.place(ax, ay, 0, Math.PI / 4 + (k * Math.PI) / 2, () => {
        wing(m, { from: 0.05, to: 0.27, le: (x) => 12.2 + 1.5 * (x - 0.05), te: (x) => 12.5 + 0.35 * (x - 0.05), thick: () => 0.012, step: 0.2, chord: 5, look: look(0x5b6266, 0, 0.45) });
        wing(m, { from: 0.05, to: 0.31, le: (x) => 14.1 + 0.95 * (x - 0.05), te: () => 14.66, thick: () => 0.014, step: 0.2, chord: 5, look: white });
        m.box(0.27, 0, 14.62, 0.05, 0.03, 0.07, { look: STEEL }, 0.006);
      });
      // Seitenleitwerk
      b.joints.push(flapJoint(fin, RUDDER, FIN_AT[0], FIN_AT[1], Math.PI / 2 - CANT, side));
      m.place(FIN_AT[0], FIN_AT[1], 0, Math.PI / 2 - CANT, () => {
        wing(m, { ...fin, over: FN.map, under: FN.map, flaps: [{ ...RUDDER, bone: b.joints.length }] });
        m.turn([[0, 14.35], [0.03, 14.42], [0.05, 14.6], [0.05, 16.2], [0.035, 16.35], [0, 16.37]], { x: 2.3, y: 0, seg: 12, look: look(0x50575c, 0, 0.5), crease: 0.3 });
      });
      // Pendelruder mit Lagerbock
      b.joints.push({ at: [side * 1.25, TAIL_Y, 16.05], axis: [side, 0, 0] });
      m.bone = b.joints.length;
      m.place(0, TAIL_Y, 0, 0, () => wing(m, { ...tail, over: TP.map, under: TP.map }));
      m.bone = 0;
      m.grid(16, 12, (i, j) => {
        const t = j / 12;
        const k = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.55) / 0.45) ** 2.5));
        const a = (i / 16) * 2 * Math.PI;
        return [1.14 + Math.cos(a) * 0.115 * k, TAIL_Y + Math.sin(a) * 0.17 * k, mix(14.4, 16.75, t)];
      }, { look: PAINT, closed: true, poles: [false, true], up: -1 });
    });

    // ── Cockpit ──
    const frame = { look: look(0x4e565c, 0, 0.5), edge: 0.1 };
    cockpit(m, hood, slim, hr, { seat: 5.0, panel: 4.12, helmet: look(0x8e9494, 0, 0.35), hud: true });
    hoodSill(m, hood, slim, hr, 0.045, 0.024, frame);
    hoodBow(m, hood, slim, 4.2, 0.06, 0.012, frame, 0.12);
    hoodGlass(glass, hood, slim, hr, look(0x14130e, 0, 0.04, 0.55));

    // ── Träger, Tank, Kleinteile ──
    const wingLow: Plan = { ...wingPlan, y: (x) => WING_Y + DROOP * x };
    m.both((side) => {
      pylon(m, wingLow, PX, 10.2, 12.55, HARD_Y, { width: 0.15, rake: 0.55, back: 0.35, map: PY.map, shoe: [10.6, 11.6] });
      dropTank(m, PX, HARD_Y, 11.1, 5.4, 0.36, { map: (s, t) => TK.map((s - 8.4) / 5.4, t), tone: -1, fins: 0 });
      pylon(m, wingLow, 4.4, 11.6, 13.2, -0.42, { width: 0.11, rake: 0.4, back: 0.25, map: PY.map, shoe: [11.95, 12.8] });
      scoop(m, 0.6, 0.6, 10.2, 0.24, 0.08, 0.6, -0.8);
      // Zaun auf der Flügelwurzel
      blade(m, 1.3, WING_Y + 0.03, 7.6, 0.75, 0.16, 0.22, { taper: 0.35, thick: 0.014 });
    });
    // Mittelträger am Bauch, Kanonenschlitz auf dem Bug, Staurohre an den Wangen
    m.box(0, (BELLY_Y - 0.88) / 2 + 0.03, 10.6, 0.15, -0.86 - BELLY_Y, 2.1, { look: PAINT, up: -1 }, 0.05);
    m.box(0, BELLY_Y + 0.02, 10.6, 0.11, 0.06, 1.0, { look: look(0x34383a, 0.2, 0.6) }, 0.012);
    for (const s of [10.24, 10.96]) m.both(() => { m.pipe([[0.04, BELLY_Y + 0.05, s], [0.1, BELLY_Y + 0.02, s], [0.125, BELLY_Y - 0.05, s]], 0.014, { look: STEEL }, 6); m.blob(0.125, BELLY_Y - 0.052, s, 0.024, 0.014, 0.024, { look: DARK }, 8); });
    m.blob(0, slim.cy(1.72) + 0.27, 1.75, 0.05, 0.03, 0.2, { look: SOOT }, 12);
    m.both(() => m.pipe([[0.36, -0.42, 2.75], [0.44, -0.5, 2.66], [0.45, -0.51, 2.45], [0.45, -0.51, 2.3]], (t) => 0.018 - 0.008 * t, { look: STEEL }, 8));
    blade(m, 0, 0.86, 7.4, 0.24, 0.2, 0.14, { taper: 0.55, thick: 0.03 });
    blade(m, 0, -0.78, 5.2, 0.24, 0.2, 0.12, { up: -1, thick: 0.03 });
    blade(m, 0, -0.8, 6.3, 0.2, 0.14, 0.1, { up: -1, thick: 0.025 });
    navLights(b, [6.22, WING_Y + DROOP * 6.15, 13.2], [0, 0.13, 17.24], 0.15);
  },
  pose(roll, pitch, _bay, set) {
    for (const [k, g] of [[0, 1], [3, -1]] as const) {
      set(1 + k, -0.34 * roll);
      set(2 + k, 0.1 * roll);
      set(3 + k, g * -0.3 * pitch - 0.08 * roll);
    }
  }
};
const TITAN = look(0x6a6764, 1, 0.5);
