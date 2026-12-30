/** F-35C Lightning II: Trägerversion mit grossem Flügel, einem runden Triebwerk, Einläufen ohne Trennplatte und Waffenschacht. */
import {
  DARK, IRON, PAINT, SOOT, STEEL, cockpit, columns, crest, cut, ends, hoodBow, hoodGlass, hoodRows, hoodSill, hull, join, look, curve, mix, oval,
  petals, sideIntake, skinY, smooth, steps, table, wing, type Hood, type Plan, type Shape, type V
} from './jet-kit.ts';
import { flapJoint, navLights, pair, wingSeams, type JetDesign } from './jet-plan.ts';

const MOUTH = 5.05;
const END = 13.75;
/** Bauch: Tiefe unter der Rumpfkante, im Schacht genau eben */
const BELLY = 0.98;
const axis = curve([[0, -0.22], [1.2, -0.16], [2.6, -0.06], [4.1, 0], [END, 0]]);
const floor = curve([[0, 0.003], [0.12, 0.075], [0.4, 0.165], [0.9, 0.27], [1.6, 0.37], [2.6, 0.48], [3.6, 0.61], [4.6, 0.75], [5.6, 0.88], [6.4, 0.96], [6.7, BELLY], [11.9, BELLY], [12.8, 0.88], [END, 0.69]]);
const dome = table([
  // s, halbe Breite, Höhe, Form (1.4 = dachförmig, 2 = rund)
  [0, 0.004, 0.003, 1.7], [0.12, 0.115, 0.075, 1.75], [0.4, 0.27, 0.18, 1.75], [0.9, 0.44, 0.305, 1.72], [1.6, 0.605, 0.425, 1.68], [2.6, 0.77, 0.55, 1.65], [3.6, 0.93, 0.7, 1.62], [4.6, 1.04, 0.88, 1.65],
  [5.5, 1.1, 1.0, 1.7], [6.6, 1.12, 1.04, 1.8], [8.2, 1.08, 0.99, 1.9], [10, 1.0, 0.89, 1.95], [12, 0.84, 0.76, 2], [END, 0.71, 0.68, 2]
]);
const block = table([[MOUTH - 0.8, 1.66, 0.4], [6, 1.84, 0.5], [7.5, 1.96, 0.54], [9.5, 2.0, 0.51], [11.5, 1.94, 0.42], [12.8, 1.86, 0.33], [END, 1.8, 0.24]]);
/** Schräge Seitenfläche durch die Kante (w, 0); (nc, ns) = Richtung der Normalen */
const slab = (c: number, sn: number, w: number, nc: number, ns: number): number => (w * nc) / Math.max(1e-4, Math.abs(c) * nc + Math.abs(sn) * ns);
const slim: Shape = {
  cy: axis,
  r: (c, sn, s) => {
    const [w, u, n] = dome(s) as [number, number, number];
    if (sn >= 0) return oval(c, sn, w, u, u, n);
    const d = floor(s);
    return cut(slab(c, sn, w, 0.78, 0.626), d / Math.max(1e-4, -sn), d * 0.3);
  }
};
const body: Shape = {
  cy: axis,
  r: (c, sn, s) => {
    const [w, top] = block(s) as [number, number];
    if (sn >= 0) {
      const [dw, u, n] = dome(s) as [number, number, number];
      return join(cut(slab(c, sn, w, 0.6, 0.8), top / Math.max(1e-4, sn), 0.1), oval(c, sn, dw, u, u, n), 0.26);
    }
    const box = cut(slab(c, sn, w, 0.88, 0.475), floor(s) / Math.max(1e-4, -sn), 0.09);
    if (s < 11.9) return box;
    // hinten bleibt das runde Triebwerk, daneben die flachen Ausleger
    const back = join(0.69, cut(slab(c, sn, w, 0.6, 0.8), 0.2 / Math.max(1e-4, -sn), 0.05), 0.12);
    return mix(box, back, smooth(11.9, END - 0.1, s));
  }
};

// ── Waffenschacht ──
const BAY = { from: 6.72, to: 11.78, half: 0.86, roof: -0.36, tooth: 0.17 };
const TEETH = 8;
const STEP = (2 * BAY.half) / TEETH;
/** Zacken der Schachtenden quer zum Rumpf */
const zig = (x: number): number => {
  if (Math.abs(x) >= BAY.half) return 0;
  const k = ((x + BAY.half) / STEP) % 2;
  return BAY.tooth * (k < 1 ? k : 2 - k);
};
const rake = (a: number, s: number): number => {
  const q = a < -Math.PI / 2 ? -Math.PI - a : a;
  let d = 0;
  const m = Math.abs(s - MOUTH);
  if (m < 0.95) {
    // Lippe nach vorn gepfeilt: aussen am weitesten vorn, am Rumpf zurück
    const k = Math.max(0, 1 - ((q + 0.12) / 0.72) ** 2);
    d += (0.12 - 0.62 * k) * (1 - smooth(0, 0.95, m));
  }
  if (q < 0) {
    const near = Math.max(0, 1 - Math.min(Math.abs(s - BAY.from), Math.abs(s - BAY.to)) / 0.4);
    if (near > 0) d += zig((BELLY * Math.cos(a)) / Math.max(0.05, -Math.sin(a))) * near;
  }
  return d;
};

const outline = ends(2.3, 5.2, 1.25, 1.2, 2.1);
const half = (s: number): number => 0.5 * outline(s);
const hood: Hood = {
  from: 2.3, to: 5.2, n: 2.0, half,
  rise: crest(slim, half, curve([[2.3, 0.44], [2.6, 0.62], [3.05, 0.88], [3.5, 1.07], [3.95, 1.17], [4.4, 1.17], [4.8, 1.09], [5.2, 0.965]]))
};

/** Vorderkanten 35°, Hinterkanten 13° nach vorn */
const SWEEP = 0.7;
const FORWARD = -0.235;
const FOLD = 4.2;
const AILERON = { from: 4.3, to: 6.1, hinge: 0.76 };
const FLAP = { from: 2.25, to: 4.1, hinge: 0.8 };
const wingPlan: Plan = {
  from: 1.6, to: 6.55, nose: 0.64, step: 0.36, chord: 15, tip: 0.05,
  le: (x) => 6.35 + SWEEP * (x - 1.9), te: (x) => 12.5 + FORWARD * (x - 1.9), y: (x) => -0.01 * (x - 2),
  thick: (x) => 0.33 - 0.05 * (x - 2), flaps: [FLAP, AILERON]
};
const RUDDER = { from: 0.55, to: 2.0, hinge: 0.72 };
const fin: Plan = {
  from: -0.1, to: 2.42, nose: 0.64, step: 0.32, chord: 13, tip: 0.03, le: (y) => 10.85 + 0.84 * y, te: (y) => 14.2 - 0.13 * y,
  thick: (y) => 0.2 - 0.05 * y, flaps: [RUDDER], tone: [1, 1]
};
const FIN_AT: V = [1.42, 0.27, 0];
const CANT = 0.44;
const tail: Plan = {
  from: 1.76, to: 4.1, nose: 0.66, step: 0.34, chord: 13, tip: 0.03, le: (x) => 12.62 + SWEEP * (x - 1.7), te: (x) => 15.7 + FORWARD * (x - 1.7), thick: (x) => 0.18 - 0.048 * (x - 1.7)
};
const HARD_Y = -1.34;
const HARD_S = 9.2;

export const lightning: JetDesign = {
  length: 15.7, span: 13.1, origin: 8.5, seed: 47,
  hardpoint: [0, HARD_Y, HARD_S],
  spots: { number: [1.75, -0.02, 0.4], tail: [13.1, 1.2, 0.56], kills: [4.3, 0.3, 0.28] },
  paint: {
    top: 0x626a6d, second: 0x596165, belly: 0x656d70, mark: 0x8b9397, camo: [0.3, 0.34, 0.2], soft: 0.12,
    rough: 0.42, metal: 0.3, wear: 0.06, primer: 0x555c60, bare: 0x7b8286, bareMetal: 0.4
  },
  build(b) {
    const { skin: m, glass, glow, sheet } = b;
    const rnd = () => sheet.random();
    sheet.rivet = 0;
    const F = sheet.field(0, 0, 2048, 900, 0, 13.9, 0, 1);
    const WR = sheet.field(0, 900, 1024, 460, 6.1, 12.7, 1.5, 6.6);
    const WL = sheet.field(1024, 900, 1024, 460, 6.1, 12.7, 1.5, 6.6);
    const WU = sheet.field(0, 1360, 1024, 420, 6.1, 12.7, 1.5, 6.6);
    const FN = sheet.field(1024, 1360, 560, 420, 10.6, 14.4, -0.2, 2.5);
    const TP = sheet.field(1584, 1360, 464, 420, 12.5, 15.8, 1.7, 4.15);
    F.draw(() => {
      // Bleche mit gezackten Stössen, darüber die hellen Bänder der Tarnbeschichtung
      const rings = [0, ...pair(62), ...pair(24), ...pair(-26), ...pair(-60), 0.5, 1].sort((p, q) => p - q);
      F.quilt([0, 1.5, 2.3, 5.1, 6.6, 7.9, 9.2, 10.5, 11.9, 12.9, 13.9], rings, 0.06);
      for (const [s, t, d] of [[1.5, 8, 0.12], [6.55, 10, 0.2], [8.1, 12, 0.18], [10.1, 12, 0.18], [12.1, 10, 0.18], [13.1, 10, 0.16]] as const) {
        F.seam(F.saw(s, 0, 0.27, t / 2, d), 0.6); F.seam(F.saw(s, 0.73, 1, t / 2, d), 0.6); F.toneLine(F.saw(s, 0, 0.27, t / 2, d), 0.22, 11); F.toneLine(F.saw(s, 0.73, 1, t / 2, d), 0.22, 11);
        if (s < 6.6 || s > 12) { F.seam(F.saw(s, 0.27, 0.73, t, d), 0.6); F.toneLine(F.saw(s, 0.27, 0.73, t, d), 0.22, 11); }
      }
      for (const t of pair(38)) { F.seam([[5.6, t], [12.9, t]], 0.45); F.toneLine([[5.6, t], [12.9, t]], 0.16, 9); F.hatch(8.5, t - 0.03, 9.5, t + 0.03, 2, 0.5); F.hatch(10.6, t - 0.028, 11.5, t + 0.028, 2, 0.5); }
      for (const t of pair(0)) { F.toneLine([[0, t], [13.9, t]], 0.4, 16); }
      for (const t of pair(-16)) { F.hatch(2.2, t - 0.03, 3.3, t + 0.02, 2, 0.6); F.hatch(3.6, t - 0.03, 4.4, t + 0.02, 2, 0.6); F.seam(F.saw(6.9, t - 0.03, t + 0.03, 3, 0.14), 0.6); F.hatch(7.3, t - 0.03, 10.8, t + 0.03, 2, 0.7); F.script(2.3, t + 0.03, 0.35, 0.005, 0.5, 2); }
      for (const t of pair(-52)) { F.hatch(12.2, t - 0.03, 13.2, t + 0.03, 2, 0.6); }
      // Klappe des Tankstutzens rechts am Bug, Bugfahrwerk
      F.hatch(2.6, 0.83, 4.3, 0.862, 2, 0.8); F.hatch(2.0, 0.465, 3.7, 0.535, 2, 0.8);
      F.toneRect(2.05, 0.7, 2.7, 0.707, 0.8); F.toneRect(2.05, 0.293, 2.7, 0.3, 0.8);
      F.sootRamp(12.9, 13.8, 0.2);
      for (let i = 0; i < 12; i++) F.streak(6.6 + rnd() * 5, 0.5 + (rnd() - 0.5) * 0.4, 0.7 + rnd() * 1.2, 0.003 + rnd() * 0.006, 0.1 + rnd() * 0.1);
    });
    const edgeLine = (p: Plan, c: number, a: number, z: number) => Array.from({ length: 14 }, (_, i) => { const x = mix(a, z, i / 13); return [mix(p.le(x), p.te(x), c), x] as const; });
    [WR, WL, WU].forEach((f) => f.draw(() => {
      wingSeams(f, wingPlan, [], [], 0.05);
      // Kantenstreifen aus Absorber, Zackennähte
      f.toneLine(edgeLine(wingPlan, 0.0, 1.7, 6.55), 0.42, 40);
      // Klappgelenk des Trägerflügels
      f.seam([[wingPlan.le(FOLD), FOLD], [wingPlan.te(FOLD), FOLD]], 1, 3); f.toneLine([[wingPlan.le(FOLD), FOLD], [wingPlan.te(FOLD), FOLD]], 0.25, 14);
      f.seam(Array.from({ length: 16 }, (_, i) => { const x = 1.75 + i * 0.31; return [wingPlan.le(x) + 0.42 + (i % 2) * 0.09, x] as const; }), 0.7);
      f.toneLine(edgeLine(wingPlan, 0.985, 1.9, 6.5), 0.34, 14);
      for (const [x, n] of [[2.2, 7], [6.12, 3]] as const) f.seam(Array.from({ length: n * 2 + 1 }, (_, i) => [mix(wingPlan.le(x) + 0.7, wingPlan.te(x) - 1.2, i / (n * 2)), x + (i % 2) * 0.09] as const), 0.6);
      f.hatch(9.0, 2.9, 10.0, 3.4, 2, 0.55); f.hatch(9.6, 2.2, 10.5, 2.5, 2, 0.55); f.hatch(10.1, 5.0, 10.6, 5.3, 2, 0.55);
      f.script(10.4, 3.4, 0.4, 0.05, 0.5, 2);
    }));
    FN.draw(() => {
      wingSeams(FN, fin, [], [], 0.05);
      FN.toneLine(edgeLine(fin, 0, -0.1, 2.42), 0.42, 40); FN.toneLine([[12.7, 2.4], [14.1, 2.4]], 0.42, 24); FN.toneLine(edgeLine(fin, 0.985, 0, 2.42), 0.34, 14);
      FN.seam(Array.from({ length: 9 }, (_, i) => { const y = i * 0.28; return [fin.le(y) + 0.4 + (i % 2) * 0.09, y] as const; }), 0.7);
      FN.hatch(12.4, 0.7, 13.0, 1.1, 2, 0.5);
    });
    TP.draw(() => {
      wingSeams(TP, tail, [], [], 0.05);
      TP.toneLine(edgeLine(tail, 0, 1.76, 4.1), 0.42, 40); TP.toneLine(edgeLine(tail, 0.985, 1.76, 4.1), 0.34, 18);
      TP.seam(Array.from({ length: 9 }, (_, i) => { const x = 1.8 + i * 0.27; return [tail.le(x) + 0.36 + (i % 2) * 0.09, x] as const; }), 0.7);
      TP.seam(Array.from({ length: 9 }, (_, i) => { const x = 1.8 + i * 0.27; return [tail.te(x) - 0.36 - (i % 2) * 0.09, x] as const; }), 0.6);
    });

    // ── Rumpf: Ober- und Unterseite getrennt, damit die Kante scharf bleibt ──
    const hr = hoodRows(hood, 1.25, 1.2);
    const all = [
      0, 0.03, 0.08, 0.16, 0.28, 0.44, ...steps([0.65, 2.3], 0.24), ...hr.slice(1, -1), ...steps([5.2, BAY.from], 0.2), ...steps([BAY.from, BAY.from + 0.42, BAY.to - 0.42, BAY.to, 12.2, END], 0.27), MOUTH
    ].sort((p, q) => p - q).filter((s, i, l) => i === 0 || s - l[i - 1]! > 1e-4);
    const mouthAt = all.indexOf(MOUTH);
    const right = columns(156, (a) => 1 + 1.6 * Math.exp(-(((a - 0.2) / 0.16) ** 2))).filter((a) => a > 0.012 && a < Math.PI / 2 - 0.01);
    const above = [0, ...right, Math.PI / 2];
    const aboveLeft = above.map((a) => -Math.PI - a).reverse();
    // Unterseite: Spalten genau auf Schachtkante und Zacken
    const bay = Array.from({ length: TEETH + 1 }, (_, i) => Math.atan2(-BELLY, -BAY.half + i * STEP));
    const flank = [0, 0.07, 0.15, 0.23, 0.3, 0.37, 0.44, 0.51, 0.58, 0.66, 0.74, 0.8].map((a) => -a);
    const below = [...flank.map((a) => -Math.PI - a), ...bay, ...flank.slice().reverse()].sort((p, q) => p - q);
    const [c0, c1] = [below.indexOf(bay[0]!), below.indexOf(bay[TEETH]!)];
    const part = (shape: Shape, rows: number[], ghost: readonly [number, number]) => {
      const s = { body: shape, rows, map: F.map, ghost, rake };
      hull(m, { ...s, angles: above, hood, meet: 2, up: () => 1 });
      hull(m, { ...s, angles: aboveLeft, hood, meet: 1, up: () => 1 });
      hull(m, { ...s, angles: below, up: () => -1, skip: (i, j) => i >= c0 && i < c1 && rows[j]! > BAY.from - 1e-3 && rows[j + 1]! < BAY.to + 1e-3 });
    };
    part(slim, all.slice(0, mouthAt + 2), [0, 1]);
    part(body, all.slice(mouthAt - 1), [1, 0]);
    m.both(() => m.grid(18, 3, (i, j) => {
      const a = mix(-0.95, 0.5, i / 18);
      const s = MOUTH + rake(a, MOUTH) + j * 0.25;
      const r = slim.r(Math.cos(a), Math.sin(a), s) - 0.004 - j * 0.02;
      return [Math.cos(a) * r, Math.sin(a) * r, s];
    }, { look: DARK, ao: 0.3 }));
    m.both(() => sideIntake(m, {
      fore: slim, full: body, s: MOUTH, rake, gap: 0.012, lip: 0.03, plate: 0.04, end: { x: 0.4, y: 0.12, s: 8.6, r: 0.38 }, inside: look(0x4c5356, 0, 0.5)
    }));
    // Beule vor dem Einlauf statt einer Trennplatte
    m.both(() => m.blob(0.84, -0.05, 4.62, 0.2, 0.3, 0.6, { look: PAINT }, 26));

    // ── Schacht, Tore, Schwenkarm ──
    const primer = look(0xa4aaa6, 0, 0.55);
    const edgeX = Array.from({ length: TEETH + 1 }, (_, i) => -BAY.half + i * STEP);
    const [z0, z1] = [(x: number) => BAY.from + zig(x), (x: number) => BAY.to + zig(x)];
    const inside = (p: { ao: number }, y: number) => { p.ao = mix(0.62, 0.3, (y + BELLY) / (BAY.roof + BELLY)); };
    m.grid(TEETH, 8, (i, j) => [edgeX[i]!, BAY.roof, mix(z0(edgeX[i]!), z1(edgeX[i]!), j / 8)], { look: primer, ao: 0.3, normal: () => [0, -1, 0] });
    m.both(() => m.grid(1, 8, (i, j) => [BAY.half, mix(BAY.roof, -BELLY, i), mix(BAY.from, BAY.to, j / 8)], { look: primer, normal: () => [-1, 0, 0], each: (p, _i, _j, _x, y) => inside(p, y) }));
    for (const [z, back] of [[z0, false], [z1, true]] as const) {
      for (let i = 0; i < TEETH; i++) {
        const [xa, xb] = [edgeX[i]!, edgeX[i + 1]!];
        m.poly([[xa, -BELLY, z(xa)], [xb, -BELLY, z(xb)], [xb, BAY.roof, z(xb)], [xa, BAY.roof, z(xa)]], [0, 0, back ? -1 : 1], { look: primer, each: (p, _i, _j, _x, y) => inside(p, y) });
      }
    }
    // Spanten, Leitungen und Kästen im Schacht
    for (let i = 0; i < 6; i++) {
      const s = mix(BAY.from + 0.6, BAY.to - 0.45, i / 5);
      m.box(0, BAY.roof - 0.03, s, 1.7, 0.06, 0.07, { look: primer, ao: 0.32 });
      m.both(() => m.box(BAY.half - 0.03, (BAY.roof - BELLY) / 2, s, 0.06, BELLY + BAY.roof - 0.04, 0.06, { look: primer, ao: 0.42 }));
    }
    m.both(() => {
      m.pipe([[0.72, -0.47, BAY.from + 0.35], [0.72, -0.47, 8.6], [0.7, -0.5, 8.9], [0.7, -0.5, BAY.to - 0.2]], 0.024, { look: look(0x70552a, 0.6, 0.5), ao: 0.45 }, 7);
      m.pipe([[0.64, -0.43, BAY.from + 0.35], [0.64, -0.43, BAY.to - 0.2]], 0.016, { look: DARK, ao: 0.5 }, 6);
      m.box(0.6, -0.47, 7.8, 0.26, 0.16, 0.5, { look: look(0x596064, 0.1, 0.5), ao: 0.4 });
    });
    // Tore: drehen um die äussere Schachtkante
    m.both((side) => {
      b.joints.push({ at: [side * BAY.half, -BELLY, HARD_S], axis: [0, 0, side] });
      m.bone = b.joints.length;
      const xs = edgeX.slice(TEETH / 2);
      const g = 0.009;
      const n = xs.length - 1;
      const xo = (i: number) => (i === 0 ? g : i === n ? BAY.half - 0.004 : xs[i]!);
      const front = (i: number) => z0(xs[i]!) + g * 1.4;
      const rear = (i: number) => z1(xs[i]!) - g * 1.4;
      const plate = (y: number, inner: boolean) => m.grid(n, 10, (i, j) => [xo(i), y, mix(front(i), rear(i), j / 10)], {
        look: inner ? primer : PAINT, up: -1, flip: inner, ao: inner ? 0.8 : 1, normal: () => [0, -1, 0],
        each: (p, _i, _j, x, _y, s) => { if (!inner) { const uv = F.map(s, 0.75 + Math.atan2(-BELLY, x * side) / (2 * Math.PI)); p.u = uv[0]; p.v = uv[1]; } }
      });
      plate(-BELLY, false);
      plate(-BELLY + 0.035, true);
      // Kanten
      const rim = (at: (k: number) => V, count: number, out: V) => {
        for (let k = 0; k < count; k++) {
          const [p, q] = [at(k), at(k + 1)];
          m.poly([p, q, [q[0], q[1] + 0.035, q[2]], [p[0], p[1] + 0.035, p[2]]], out, { look: primer, edge: 0 });
        }
      };
      rim((k) => [xo(k), -BELLY, front(k)], n, [0, 0, -1]);
      rim((k) => [xo(k), -BELLY, rear(k)], n, [0, 0, 1]);
      rim((k) => [xo(0), -BELLY, mix(front(0), rear(0), k)], 1, [-1, 0, 0]);
      for (let i = 0; i < 6; i++) m.box(0.42, -BELLY + 0.055, mix(BAY.from + 0.55, BAY.to - 0.4, i / 5), 0.66, 0.045, 0.06, { look: primer, ao: 0.7 });
      m.box(0.12, -BELLY + 0.055, HARD_S, 0.04, 0.045, 4.2, { look: primer, ao: 0.7 });
      m.bone = 0;
    });
    b.joints.push({ at: [0, HARD_Y, HARD_S], axis: [1, 0, 0] });
    m.bone = b.joints.length;
    m.box(0, HARD_Y + 0.05, HARD_S, 0.13, 0.12, 1.25, { look: look(0x4a5053, 0.2, 0.55) }, 0.02);
    for (const s of [HARD_S - 0.42, HARD_S + 0.42]) {
      m.both(() => {
        m.pipe([[0.05, HARD_Y + 0.09, s], [0.17, BAY.roof + 0.02, s + 0.02], [0.185, BAY.roof + 0.1, s + 0.02]], 0.028, { look: STEEL }, 9);
        m.pipe([[0.04, HARD_Y + 0.045, s], [0.1, HARD_Y + 0.02, s], [0.125, HARD_Y - 0.05, s]], 0.014, { look: STEEL }, 6);
        m.blob(0.125, HARD_Y - 0.052, s, 0.024, 0.014, 0.024, { look: DARK }, 8);
      });
      m.pipe([[0, HARD_Y + 0.1, s], [0, BAY.roof + 0.05, s + 0.3 * Math.sign(s - HARD_S)]], 0.034, { look: IRON }, 9);
    }
    m.bone = 0;

    // ── Heck: runde Düse mit gezackten Blättern, daneben die Ausleger für das Höhenleitwerk ──
    for (const angles of [above, aboveLeft, below]) {
      m.grid(angles.length - 1, 1, (i, j) => {
        const r = body.r(Math.cos(angles[i]!), Math.sin(angles[i]!), END) * (j ? 0.02 : 1);
        return [Math.cos(angles[i]!) * r, Math.sin(angles[i]!) * r, END - (j ? 0.1 : 0)];
      }, { look: SOOT, ao: 0.5 });
    }
    m.turn([[0.66, END - 0.05, PAINT], [0.685, END + 0.01, PAINT], [0.67, 14.0, PAINT], [0.655, 14.06, IRON], [0.62, 14.06, SOOT], [0.62, 13.9, SOOT]], { seg: 60 });
    const vane = (t: number) => { const k = mix(0.2, 0.11, t); return { c: [k * 1.08, k, k * 0.9] as const, m: 0.8, r: 0.46, p: 0 }; };
    petals(m, 15, 0, 0, 14.02, 14.98, 0.635, 0.5, vane, { gap: 0.03, bulge: 0.03, scallop: 0.17, thick: 0.024 });
    petals(m, 15, 0, 0, 14.02, 14.5, 0.655, 0.6, vane, { gap: 0.1, bulge: 0.02, scallop: 0.12, thick: 0.02 });
    m.turn([
      [0.485, 14.86, look(0x6f6a62, 0.3, 0.7)], [0.44, 14.4, look(0x59534c, 0.3, 0.7)], [0.42, 14.15, look(0x4b443d, 0.5, 0.65)], [0.5, 13.6, SOOT], [0.53, 13.1, SOOT], [0.52, 12.0, SOOT], [0, 12.0, SOOT]
    ], { seg: 52, crease: 0.9, each: (p, _i, _j, _x, _y, s) => { p.ao = mix(0.85, 0.1, smooth(14.8, 13.2, s)); p.glow = 0.55 * smooth(14.2, 12.3, s); } });
    for (const r of [0.15, 0.29, 0.42]) m.turn([[r, 12.8], [r + 0.02, 12.86], [r, 12.92], [r - 0.02, 12.86], [r, 12.8]], { seg: 34, look: look(0x51463e, 1, 0.6), ao: 0.5, each: (p) => { p.glow = 1; } });
    for (let i = 0; i < 8; i++) m.place(0, 0, 0, (i * Math.PI) / 4, () => m.box(0.27, 0, 12.95, 0.46, 0.022, 0.05, { look: look(0x51463e, 1, 0.6), ao: 0.4 }, 0.005));
    glow.ember(0, 0, 14.6, 0.46, 1);
    glow.flame({ x: 0, y: 0, s: 14.75, length: 6.4, radius: 0.46, diamonds: 5, outer: [1, 0.3, 0.1], inner: [1, 0.52, 0.24], core: [0.92, 0.82, 0.86] });
    const rim = (x: number, g: number): number => skinY(body, x, END, g) - g * 0.003;
    m.both(() => {
      const x0 = 0.72;
      const x1 = 1.792;
      const k = 14;
      const back = (x: number): number => 15.05 + 0.2 * smooth(x0, x1, x);
      const boom = (x: number, g: number, t: number): V => [mix(x, x < 1.1 ? mix(x, 1.0, 0.5) : x, t), rim(x, g) * (1 - t) ** 0.8 + g * 0.004, mix(END - 0.015, back(x), t)];
      for (const g of [1, -1]) m.grid(k, 10, (i, j) => boom(mix(x0, x1, 1 - (1 - i / k) ** 1.6), g, j / 10), { look: PAINT, flip: g > 0, up: g });
      m.grid(1, 10, (i, j) => boom(x0, i ? 1 : -1, j / 10), { look: PAINT, flip: true });
    });
    // Fanghaken unter flacher Klappe
    m.blob(0, -0.72, 13.0, 0.16, 0.14, 1.0, { look: PAINT, up: -1 }, 20);

    // ── Tragflächen und Leitwerke ──
    m.both((side) => {
      const f = side > 0 ? WR : WL;
      b.joints.push(flapJoint(wingPlan, AILERON, 0, 0, 0, side));
      wing(m, { ...wingPlan, over: f.map, under: WU.map, wear: 0.2, flaps: [FLAP, { ...AILERON, bone: b.joints.length }] });
      b.joints.push(flapJoint(fin, RUDDER, FIN_AT[0], FIN_AT[1], Math.PI / 2 - CANT, side));
      m.place(FIN_AT[0], FIN_AT[1], 0, Math.PI / 2 - CANT, () => wing(m, { ...fin, over: FN.map, under: FN.map, wear: 0.2, flaps: [{ ...RUDDER, bone: b.joints.length }] }));
      b.joints.push({ at: [side * 1.76, 0, 14.35], axis: [side, 0, 0] });
      m.bone = b.joints.length;
      wing(m, { ...tail, over: TP.map, under: TP.map, wear: 0.2 });
      m.bone = 0;
    });

    // ── Cockpit ──
    const frame = { look: look(0x3f464a, 0.2, 0.45), edge: 0 };
    cockpit(m, hood, slim, hr, { seat: 3.98, panel: 3.05, helmet: look(0x3c4144, 0, 0.3) });
    hoodSill(m, hood, slim, hr, 0.04, 0.016, frame);
    // die Scheibe ist aus einem Stück, der Bogen sitzt innen
    hoodBow(m, hood, slim, 3.12, 0.05, 0.006, { look: look(0x1d1f20, 0.3, 0.5) });
    hoodGlass(glass, hood, slim, hr, { c: [0.13, 0.092, 0.04], m: 0.5, r: 0.05, p: 0.62 });

    // Suchkopf unter dem Bug: geschliffene Saphirscheiben
    const gem = look(0x2a2316, 0.8, 0.06);
    const [f0, f1, y0, y1] = [1.42, 2.28, axis(1.8) - 0.3, axis(1.8) - 0.55];
    m.both(() => {
      const [front, side, rear]: [V, V, V] = [[0, y0 - 0.01, f0], [0.23, y0 - 0.02, 1.86], [0, y0 - 0.07, f1]];
      const [low, lowBack]: [V, V] = [[0.055, y1, 1.72], [0.055, y1, 1.98]];
      m.poly([front, side, low], [0.5, -0.5, -0.7], { look: gem, edge: 0 });
      m.poly([side, rear, lowBack], [0.5, -0.5, 0.7], { look: gem, edge: 0 });
      m.poly([side, lowBack, low], [0.7, -0.7, 0], { look: gem, edge: 0 });
      m.poly([front, low, [0, y1, 1.72]], [0, -0.6, -0.8], { look: gem, edge: 0 });
      m.poly([[0, y1, 1.72], low, lowBack, [0, y1, 1.98]], [0, -1, 0], { look: gem, edge: 0 });
      m.poly([rear, [0, y1, 1.98], lowBack], [0, -0.6, 0.8], { look: gem, edge: 0 });
    });
    m.pipe([[0, axis(0), 0.05], [0, axis(0), -0.12], [0, axis(0), -0.24]], (t) => 0.016 - 0.01 * t, { look: STEEL }, 8);
    navLights(b, [6.53, wingPlan.y!(6.53), 10.1], [1.2, 0.02, 15.2], 0.13);
  },
  pose(roll, pitch, bay, set, lift) {
    // Tore zuerst, dann fährt der Träger aus
    const open = smooth(0, 0.7, bay);
    set(1, 1.72 * open);
    set(2, 1.72 * open);
    lift(3, 0.43 * (1 - smooth(0.45, 1, bay)));
    for (const [k, g] of [[3, 1], [6, -1]] as const) {
      set(1 + k, -0.32 * roll);
      set(2 + k, 0.1 * roll);
      set(3 + k, g * -0.3 * pitch - 0.08 * roll);
    }
  }
};
