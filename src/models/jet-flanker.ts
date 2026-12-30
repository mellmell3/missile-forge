/** Suchoi Su-33: startet vom gegnerischen Träger. Tief sitzende Bugspitze, Einlaufkästen mit Tunnel dazwischen, Vorflügel, zwei gerade Leitwerke, langer Heckstachel. */
import {
  BLACK, IRON, PAINT, SOOT, STEEL, beside, blade, burnt, cockpit, columns, crest, curve, ends, fillet, hoodBow, hoodGlass, hoodRows, hoodSill,
  hull, join, look, mix, oval, petals, pylon, sideIntake, smooth, steps, table, wing, type Hood, type Mesher, type Plan, type Shape, type V
} from './jet-kit.ts';
import { flapJoint, hullSeams, navLights, pair, wingSeams, type JetDesign } from './jet-plan.ts';

const NOSE = 0.6;
const MOUTH = 8.2;
const END = 18.2;
const EX = 1.24;
const TITAN = look(0x6a6764, 1, 0.5);
// die Bugspitze hängt deutlich unter der Flügelebene
const axis = curve([[NOSE, -0.62], [2.4, -0.46], [4.6, -0.2], [7.4, 0]]);
const spine = table([
  // s, halbe Breite, oben, unten
  [NOSE, 0.012, 0.012, 0.012], [0.8, 0.07, 0.07, 0.07], [1.3, 0.22, 0.21, 0.22], [2.1, 0.42, 0.4, 0.43], [3.3, 0.6, 0.57, 0.62], [4.7, 0.74, 0.7, 0.76], [6.4, 0.82, 0.86, 0.8],
  [8, 0.84, 1.02, 0.66], [10, 0.86, 1.02, 0.5], [12.5, 0.8, 0.84, 0.42], [15, 0.62, 0.62, 0.36], [END, 0.4, 0.42, 0.3]
]);
/** flacher Mittelrumpf, der die beiden Triebwerke trägt */
const slab = table([
  // s, halbe Breite, oben, unten
  [MOUTH - 0.5, 1.78, 0.14, 0.2], [9.6, 1.9, 0.34, 0.24], [12, 2.02, 0.46, 0.26], [14.5, 2.14, 0.46, 0.26], [16.5, 2.12, 0.36, 0.24], [END, 1.86, 0.2, 0.18]
]);
/** Kasten neben der Achse, wie beside() für Kreise */
const box = (c: number, sn: number, x: number, y: number, a: number, h: number): number => {
  const px = Math.max(1e-6, Math.abs(c));
  const u = [(x - a) / px, (x + a) / px] as const;
  const q = Math.abs(sn) < 1e-6 ? 1e-6 : sn;
  const v = [(y - h) / q, (y + h) / q].sort((p, r) => p - r) as [number, number];
  const [near, far] = [Math.max(u[0], v[0]), Math.min(u[1], v[1])];
  return far > near ? Math.max(0, far) : 0;
};
const slim: Shape = {
  cy: axis,
  r: (c, sn, s) => {
    const [w, u, d] = spine(s) as [number, number, number];
    return oval(c, sn, w, u, d, 2.05, 2.2);
  }
};
const body: Shape = {
  cy: axis,
  r: (c, sn, s) => {
    const a = slim.r(c, sn, s);
    if (s < MOUTH - 0.5) return a;
    const [w, u, d] = slab(s) as [number, number, number];
    const y = -axis(s);
    // vorn eckige Kästen, hinten runde Gondeln
    const k = smooth(10.5, 15.5, s);
    const front = k < 1 ? box(c, sn, EX, y - 0.62, 0.56, 0.6) : 0;
    const back = k > 0 ? beside(c, sn, EX, y - 0.36, 0.7, 0.7) : 0;
    return join(join(a, oval(c, sn, w, u, d, 3.2), 0.2), mix(front, back, k), 0.1);
  }
};
const rake = (a: number, s: number): number => {
  if (Math.abs(s - MOUTH) > 1.6) return 0;
  const q = a < -Math.PI / 2 ? -Math.PI - a : a;
  // Unterlippe steht zurück
  return 0.62 * smooth(-0.1, -0.75, q) * (1 - smooth(0, 1.6, Math.abs(s - MOUTH)));
};
const outline = ends(3.5, 6.9, 1.35, 1.5, 2.2);
const half = (s: number): number => 0.5 * outline(s);
const hood: Hood = {
  from: 3.5, to: 6.9, n: 2.15, half,
  rise: crest(slim, half, curve([[3.5, 0.24], [3.8, 0.44], [4.3, 0.78], [4.8, 1.03], [5.3, 1.16], [5.8, 1.15], [6.4, 1.03], [6.9, 0.9]]))
};
const WING_Y = 0.06;
const DROOP = -0.012;
const AILERON = { from: 4.3, to: 6.6, hinge: 0.76 };
const lex = curve([[0.7, 5.2], [0.9, 6.0], [1.15, 6.9], [1.45, 7.8], [1.75, 8.6], [2.05, 9.25], [2.35, 9.75]]);
const wingPlan: Plan = {
  from: 0.66, to: 7.24, nose: 0.56, step: 0.36, chord: 15,
  le: (x) => (x < 2.35 ? lex(x) : 9.75 + 0.9 * (x - 2.35)), te: (x) => 14.5 + 0.26 * (x - 2.2), y: (x) => DROOP * x,
  thick: (x) => 0.32 - 0.034 * x - 0.08 * smooth(2.2, 0.7, x), knots: [0.8, 0.9, 1.02, 1.15, 1.3, 1.45, 1.6, 1.75, 1.9, 2.05, 2.2, 2.35],
  flaps: [{ from: 2.3, to: 4.2, hinge: 0.78 }, AILERON]
};
const canard: Plan = {
  from: 1.2, to: 3.2, tip: 0.12, step: 0.3, chord: 10, le: (x) => 7.15 + 1.2 * (x - 1.2), te: (x) => 9.3 + 0.42 * (x - 1.2), thick: (x) => 0.13 - 0.025 * x
};
const CANARD_Y = 0.12;
const RUDDER = { from: 0.7, to: 2.6, hinge: 0.74 };
const fin: Plan = {
  from: -0.2, to: 3.15, tip: 0.16, step: 0.32, chord: 13, le: (y) => 14.35 + 0.86 * y, te: (y) => 17.7 + 0.34 * y, thick: (y) => 0.19 - 0.036 * y, flaps: [RUDDER], tone: [1, 1]
};
const FIN_AT: V = [1.98, 0.22, 0];
const tail: Plan = {
  from: 1.95, to: 4.9, tip: 0.14, step: 0.34, chord: 12, le: (x) => 16.6 + 0.98 * (x - 1.95), te: (x) => 19.3 + 0.34 * (x - 1.95), thick: (x) => 0.17 - 0.026 * x
};
const TAIL_Y = -0.14;
const border = (y: number, s: number): number => y + 0.1 + 0.3 * smooth(8, 3, s);

/** Lenkwaffe: Spitze bei s0, vier Flächen in der Mitte, vier Ruder hinten */
const dart = (m: Mesher, x: number, y: number, s0: number, length: number, r: number): void => {
  const white = look(0xb6bcbc, 0, 0.42);
  m.turn([[0, s0], [r * 0.5, s0 + r * 1.6], [r, s0 + r * 5], [r, s0 + length - 0.02], [r * 0.8, s0 + length], [0, s0 + length - 0.05]], { x, y, seg: 16, look: white, crease: 0.4 });
  for (let k = 0; k < 4; k++) m.place(x, y, 0, Math.PI / 4 + (k * Math.PI) / 2, () => {
    for (const [at, reach, deep] of [[0.45, 2.6, 0.42], [0.86, 3.4, 0.3]] as const) {
      const s = s0 + length * at;
      wing(m, { from: r * 0.8, to: r * reach, le: (q) => s + 0.8 * (q - r), te: () => s + deep, thick: () => 0.016, step: 0.2, chord: 5, look: white });
    }
  });
};

export const flanker: JetDesign = {
  length: 21.2, span: 14.7, origin: 12, seed: 27,
  hardpoint: [0, -0.7, 12],
  spots: { number: [4.4, -0.2, 0.6], tail: [16.6, 2, 0.7], kills: [6.2, 0.1, 0.3] },
  paint: {
    top: 0x8197a6, second: 0x56707f, belly: 0xa8b7be, mark: 0x3a4a54, camo: [0.46, 0.58, 0.16], soft: 0.05,
    rough: 0.52, metal: 0, wear: 0.3, primer: 0x7d8486, bare: 0x8f9498, bareMetal: 0.6
  },
  build(b) {
    const { skin: m, glass, glow, sheet } = b;
    const rnd = () => sheet.random();
    sheet.rivet = 0.5;
    const F = sheet.field(0, 0, 2048, 860, 0.5, 18.4, 0, 1);
    const WR = sheet.field(0, 860, 1024, 440, 5, 16, 0.4, 7.4);
    const WL = sheet.field(1024, 860, 1024, 440, 5, 16, 0.4, 7.4);
    const WU = sheet.field(0, 1300, 1024, 400, 5, 16, 0.4, 7.4);
    const FN = sheet.field(1024, 1300, 560, 400, 14, 19, -0.3, 3.3);
    const TP = sheet.field(1584, 1300, 464, 400, 16.4, 20.6, 1.8, 5);
    F.draw(() => {
      hullSeams(F, [2.1, 3.2, 7.2, 8.6, 9.8, 11, 12.2, 13.4, 14.6, 15.8, 17], [[90, 7, 18], [62, 7, 18], [30, 2.1, 7], [-20, 2.1, 8], [-42, 8.8, 18], [-90, 2.1, 18]], 0.07);
      for (const t of pair(6)) { F.hatch(2.4, t - 0.04, 3, t + 0.03); F.hatch(3.4, t - 0.04, 4.4, t + 0.02, 8); F.script(4.6, t - 0.02, 0.5, 0.006, 0.6, 2); }
      for (const t of pair(70)) { F.hatch(8, t - 0.02, 9.2, t + 0.02); F.hatch(10.4, t - 0.02, 11.6, t + 0.02); F.hatch(12.8, t - 0.02, 14, t + 0.02); }
      for (const t of pair(-45)) { F.hatch(10, t - 0.04, 12, t + 0.03, 5, 0.9); F.hatch(13, t - 0.03, 15, t + 0.03, 5, 0.9); }
      for (let i = 0; i < 22; i++) F.streak(8 + rnd() * 8, 0.5 + (rnd() - 0.5) * 0.5, 0.9 + rnd() * 1.8, 0.004 + rnd() * 0.008, 0.14 + rnd() * 0.2);
      F.sootRamp(16.4, 18.3, 0.4);
    });
    [WR, WL, WU].forEach((f) => f.draw(() => {
      wingSeams(f, { ...wingPlan, from: 1.6 }, [0.16, 0.42, 0.64], [2.6, 3.4, 4.25, 5.1, 5.9, 6.6], 0.07);
      f.seam(Array.from({ length: 13 }, (_, i) => { const x = 2.4 + i * 0.4; return [wingPlan.le(x) + 0.46 - 0.02 * i, x] as const; }), 0.85, 2);
      f.hatch(11.4, 2, 12.4, 2.5, 12); f.hatch(12.4, 3.8, 12.9, 4.2);
      for (let i = 0; i < 12; i++) f.streak(12 + rnd() * 1.8, 1.8 + rnd() * 5, 0.6 + rnd() * 0.9, 0.02 + rnd() * 0.05, 0.12 + rnd() * 0.15);
    }));
    FN.draw(() => {
      wingSeams(FN, fin, [0.13, 0.42], [0.6, 1.3, 2, 2.6], 0.07);
      FN.tone([[14, 2.72], [19, 2.72], [19, 3.3], [14, 3.3]], 0.6);
      for (let i = 0; i < 4; i++) FN.streak(16.4 + rnd() * 0.6, 0.6 + rnd() * 1.8, 0.8, 0.03, 0.14);
    });
    TP.draw(() => { wingSeams(TP, tail, [0.14, 0.45, 0.8], [2.6, 3.4, 4.2], 0.07); TP.soot(18, 2, 1.1, 0.5, 0.3); });

    // ── Rumpf ──
    const peak = (a: number, at: number, w: number, h: number): number => h * Math.exp(-(((a - at) / w) ** 2));
    const cols = columns(132, (a) => 1 + peak(a, -0.04, 0.1, 2.4) + peak(a, -0.62, 0.1, 2.4) + peak(a, -1.08, 0.12, 4) + peak(a, 0.6, 0.5, 0.5));
    const hr = hoodRows(hood, 1.35, 1.5);
    const RADOME = look(0xc3c8c5, 0, 0.42);
    const all = [
      ...[0, 0.03, 0.08, 0.18, 0.32, 0.5].map((d) => NOSE + d), ...steps([1.3, 2.09], 0.22), ...steps([2.1, 3.5], 0.26), ...hr.slice(1, -1), ...steps([6.9, 17.4], 0.3), ...steps([17.41, END], 0.16), MOUTH
    ].sort((p, q) => p - q).filter((s, i, l) => i === 0 || s - l[i - 1]! > 1e-4);
    const cutAt = all.indexOf(MOUTH);
    hull(m, {
      body: slim, rows: all.slice(0, cutAt + 2), angles: cols, hood, map: F.map, ghost: [0, 1], rake, up: border,
      each: (p, _i, _j, _x, _y, s) => { if (s < 2.095) p.look = RADOME; }
    });
    hull(m, {
      body, rows: all.slice(cutAt - 1), angles: cols, hood, map: F.map, ghost: [1, 0], rake, up: border,
      each: (p, _i, _j, x, _y, s) => { if (s > 17.4 && Math.abs(x) > 0.5) p.look = TITAN; }
    });
    m.both(() => sideIntake(m, {
      fore: slim, full: body, s: MOUTH, rake, gap: 0.1, lip: 0.03, plate: 0.4,
      end: { x: EX, y: -0.5, s: 11.4, r: 0.46 }, inside: look(0xa9afb0, 0, 0.45)
    }));
    // Rückwand zwischen den Düsen
    m.grid(cols.length - 1, 1, (i, j) => {
      const a = cols[i]!;
      const r = body.r(Math.cos(a), Math.sin(a), END) * (j ? 0.02 : 1);
      return [Math.cos(a) * r, axis(END) + Math.sin(a) * r, END - (j ? 0.12 : 0)];
    }, { look: SOOT, ao: 0.5 });

    // ── Düsen ──
    const NY = -0.36;
    m.both(() => {
      m.turn([[0.62, 18.12, SOOT], [0.66, 18.2, TITAN], [0.67, 18.5, TITAN], [0.64, 18.72, TITAN], [0.6, 18.76, IRON], [0.57, 18.74, IRON]], { x: EX, y: NY, seg: 48 });
      petals(m, 16, EX, NY, 18.72, 19.95, 0.62, 0.47, burnt, { gap: 0.07, bulge: 0.04, scallop: 0.05, thick: 0.024 });
      m.turn([
        [0.455, 19.9, look(0x6f6a62, 0.3, 0.7)], [0.42, 19.3, look(0x59534c, 0.3, 0.7)], [0.4, 19, look(0x4b443d, 0.5, 0.65)], [0.5, 18.4, SOOT], [0.52, 18, SOOT], [0.5, 16.8, SOOT], [0, 16.8, SOOT]
      ], { x: EX, y: NY, seg: 40, crease: 0.9, each: (p, _i, _j, _x, _y, s) => { p.ao = mix(0.85, 0.1, smooth(19.8, 18, s)); p.glow = 0.55 * smooth(19, 17, s); } });
    });
    for (const x of [EX, -EX]) {
      glow.ember(x, NY, 19.5, 0.44, 0.9);
      glow.flame({ x, y: NY, s: 19.7, length: 6.4, radius: 0.42, diamonds: 5, outer: [1, 0.3, 0.1], inner: [1, 0.52, 0.24], core: [0.92, 0.82, 0.86] });
    }
    // Heckstachel
    m.turn(Array.from({ length: 15 }, (_, i) => { const t = i / 14; return [0.34 * (1 - 0.6 * t ** 2.2) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.9) / 0.1) ** 2)), mix(16.6, 21.7, t)] as const; }), { y: 0.02, seg: 22, look: PAINT, sx: 1.05, crease: 0.4 });

    m.both((side) => {
      // ── Tragflächen mit Vorflügelwurzeln ──
      b.joints.push(flapJoint(wingPlan, AILERON, 0, WING_Y, 0, side));
      const f = side > 0 ? WR : WL;
      const plan: Plan = { ...wingPlan, over: f.map, under: WU.map, flaps: [wingPlan.flaps![0]!, { ...AILERON, bone: b.joints.length }] };
      m.place(0, WING_Y, 0, 0, () => {
        wing(m, plan);
        fillet(m, plan, { cy: (s) => axis(s) - WING_Y, r: body.r }, 0.24, 0.3, 1, { map: f.map, up: () => 1 });
      });
      const tip = WING_Y + DROOP * 7.3;
      m.box(7.3, tip, 14.9, 0.12, 0.12, 2.7, { look: PAINT, up: -1 }, 0.03);
      dart(m, 7.46, tip, 13.2, 2.9, 0.085);
      // Vorflügel
      b.joints.push({ at: [side * 1.2, CANARD_Y, 8.5], axis: [side, 0, 0] });
      m.bone = b.joints.length;
      m.place(0, CANARD_Y, 0, 0, () => wing(m, canard));
      m.bone = 0;
      // Seitenleitwerk, unten der Ausleger, auf dem es steht
      b.joints.push(flapJoint(fin, RUDDER, FIN_AT[0], FIN_AT[1], Math.PI / 2, side));
      m.place(FIN_AT[0], FIN_AT[1], 0, Math.PI / 2, () => wing(m, { ...fin, over: FN.map, under: FN.map, flaps: [{ ...RUDDER, bone: b.joints.length }] }));
      m.turn([[0, 12.8], [0.12, 13.3], [0.2, 14.3], [0.24, 15.6], [0.23, 17.6], [0.16, 18.9], [0, 19.3]], { x: 1.98, y: 0, seg: 18, look: PAINT, crease: 0.3, sy: 1.15 });
      m.place(1.98, -0.1, 0, -Math.PI / 2, () => wing(m, { from: 0.1, to: 0.95, tip: 0.1, step: 0.3, chord: 8, le: (y) => 15.9 + 0.75 * y, te: (y) => 17.6 + 0.2 * y, thick: () => 0.07 }));
      // Pendelruder
      b.joints.push({ at: [side * 1.95, TAIL_Y, 18.2], axis: [side, 0, 0] });
      m.bone = b.joints.length;
      m.place(0, TAIL_Y, 0, 0, () => wing(m, { ...tail, over: TP.map, under: TP.map }));
      m.bone = 0;
    });

    // ── Cockpit ──
    const frame = { look: look(0x5b6c76, 0, 0.5), edge: 0.1 };
    cockpit(m, hood, slim, hr, { seat: 5.4, panel: 4.4, helmet: look(0xd8dad4, 0, 0.35), hud: true });
    hoodSill(m, hood, slim, hr, 0.045, 0.024, frame);
    hoodBow(m, hood, slim, 4.45, 0.06, 0.012, frame, 0.12);
    hoodGlass(glass, hood, slim, hr, look(0x14130e, 0, 0.04, 0.55));
    // Suchkugel vor der Scheibe, Staurohr
    m.blob(0.12, axis(3.2) + 0.6, 3.25, 0.1, 0.1, 0.13, { look: BLACK }, 14);
    m.turn([[0.03, NOSE + 0.05, STEEL], [0.018, NOSE - 0.1, STEEL], [0.012, NOSE - 0.6, STEEL], [0, NOSE - 0.62, STEEL]].reverse() as never, { y: -0.62, seg: 8 });

    // ── Träger und Lenkwaffen ──
    const low: Plan = { ...wingPlan, y: (x) => WING_Y + DROOP * x };
    m.both(() => {
      for (const [x, s, y] of [[3.7, 11.3, -0.42], [5.2, 12.6, -0.36]] as const) {
        pylon(m, low, x, s, s + 2.3, y, { width: 0.12, rake: 0.4, back: 0.3 });
        dart(m, x, y - 0.13, s - 0.9, 3.9, 0.115);
      }
      blade(m, 0.9, 0.86, 9.6, 0.3, 0.2, 0.14, { taper: 0.55, thick: 0.03 });
    });
    blade(m, 0, 0.98, 9, 0.3, 0.26, 0.16, { taper: 0.5, thick: 0.03 });
    navLights(b, [7.3, tipY, 14.4], [0, 0.02, 21.72], 0.15);
  },
  pose(roll, pitch, _bay, set) {
    for (const [k, g] of [[0, 1], [4, -1]] as const) {
      set(1 + k, -0.34 * roll);
      set(2 + k, g * 0.22 * pitch);
      set(3 + k, 0.1 * roll);
      set(4 + k, g * -0.3 * pitch - 0.08 * roll);
    }
  }
};
const tipY = WING_Y + DROOP * 7.3;
