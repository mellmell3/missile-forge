/** «Eule»: Tarnkappenjäger mit umlaufender Rumpfkante, flachen Schubdüsen und Waffenschacht im Bauch. */
import {
  DARK, IRON, PAINT, SOOT, STEEL, cockpit, columns, crest, cut, ends, hoodBow, hoodGlass, hoodRows, hoodSill, hull, join, look, curve, mix, oval,
  sideIntake, skinY, smooth, steps, table, wing, type Hood, type Look, type Plan, type Shape, type V
} from './jet-kit.ts';
import { flapJoint, navLights, pair, wingSeams, type JetDesign } from './jet-plan.ts';

const MOUTH = 6.95;
const END = 16.35;
/** Bauch: Tiefe unter der Rumpfkante, im Schacht genau eben */
const BELLY = 0.76;
const floor = curve([[0, 0.003], [0.25, 0.035], [0.8, 0.105], [1.6, 0.2], [2.6, 0.32], [3.6, 0.43], [4.8, 0.55], [6, 0.66], [7, 0.735], [7.65, BELLY], [13.95, BELLY], [15, 0.6], [END, 0.36]]);
const dome = table([
  // s, halbe Breite, Höhe, Form (1.4 = dachförmig, 2 = rund)
  [0, 0.004, 0.003, 1.5], [0.25, 0.075, 0.045, 1.5], [0.8, 0.22, 0.135, 1.5], [1.6, 0.42, 0.27, 1.5], [2.6, 0.65, 0.43, 1.5], [3.6, 0.85, 0.57, 1.5], [4.8, 1.03, 0.73, 1.52],
  [6, 1.16, 0.86, 1.56], [7, 1.26, 0.92, 1.65], [8.5, 1.34, 0.93, 1.8], [10.5, 1.34, 0.85, 1.9], [12.5, 1.3, 0.68, 2], [14.5, 1.25, 0.44, 2.2], [END, 1.2, 0.25, 2.4]
]);
const block = table([[MOUTH - 0.8, 1.96, 0.34], [8, 2.08, 0.42], [10, 2.16, 0.47], [13, 2.14, 0.43], [14.5, 2.08, 0.37], [END, 1.98, 0.27]]);
/** Schräge Seitenfläche durch die Kante (w, 0); (nc, ns) = Richtung der Normalen */
const slab = (c: number, sn: number, w: number, nc: number, ns: number): number => (w * nc) / Math.max(1e-4, Math.abs(c) * nc + Math.abs(sn) * ns);
const slim: Shape = {
  cy: () => 0,
  r: (c, sn, s) => {
    const [w, u, n] = dome(s) as [number, number, number];
    if (sn >= 0) return oval(c, sn, w, u, u, n);
    const d = floor(s);
    return cut(slab(c, sn, w, 0.72, 0.694), d / Math.max(1e-4, -sn), d * 0.22);
  }
};
const body: Shape = {
  cy: () => 0,
  r: (c, sn, s) => {
    const [w, top] = block(s) as [number, number];
    if (sn >= 0) {
      const [dw, u, n] = dome(s) as [number, number, number];
      return join(cut(slab(c, sn, w, 0.6, 0.8), top / Math.max(1e-4, sn), 0.1), oval(c, sn, dw, u, u, n), 0.3);
    }
    return cut(slab(c, sn, w, 0.88, 0.475), floor(s) / Math.max(1e-4, -sn), 0.07);
  }
};

// ── Waffenschacht ──
const BAY = { from: 7.98, to: 13.72, half: 0.86, roof: -0.13, tooth: 0.17 };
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
    const k = q < -0.75 ? 1 : q < 0 ? Math.sin((-q / 0.75) * (Math.PI / 2)) : -0.7 * Math.sin((Math.min(q, 0.42) / 0.42) * Math.PI);
    d += 0.34 * k * (1 - smooth(0, 0.95, m));
  }
  if (q < 0) {
    const near = Math.max(0, 1 - Math.min(Math.abs(s - BAY.from), Math.abs(s - BAY.to)) / 0.4);
    if (near > 0) d += zig((BELLY * Math.cos(a)) / Math.max(0.05, -Math.sin(a))) * near;
  }
  return d;
};

const outline = ends(3.35, 6.75, 1.5, 1.5, 2.1);
const half = (s: number): number => 0.5 * outline(s);
const hood: Hood = {
  from: 3.35, to: 6.75, n: 2.0, half,
  rise: crest(slim, half, curve([[3.35, 0.54], [3.7, 0.7], [4.2, 0.96], [4.7, 1.17], [5.15, 1.25], [5.7, 1.2], [6.2, 1.07], [6.75, 0.913]]))
};

/** Alle Kanten laufen parallel: vorn 42°, hinten 19° nach vorn */
const SWEEP = 0.92;
const FORWARD = -0.34;
const AILERON = { from: 4.75, to: 6.35, hinge: 0.78 };
const FLAP = { from: 2.7, to: 4.68, hinge: 0.82 };
const wingPlan: Plan = {
  from: 1.7, to: 6.76, nose: 0.7, step: 0.36, chord: 15, tip: 0.03,
  le: (x) => 7.72 + SWEEP * (x - 2), te: (x) => 14.75 + FORWARD * (x - 2), y: (x) => -0.012 * (x - 2),
  thick: (x) => 0.33 - 0.057 * (x - 2), flaps: [FLAP, AILERON]
};
const RUDDER = { from: 0.65, to: 2.35, hinge: 0.72 };
const fin: Plan = {
  from: -0.1, to: 2.9, nose: 0.66, step: 0.32, chord: 13, tip: 0.03, le: (y) => 11.95 + 0.88 * y, te: (y) => 15.55 + 0.03 * y,
  thick: (y) => 0.2 - 0.048 * y, flaps: [RUDDER], tone: [1, 1]
};
const FIN_AT: V = [1.72, 0.27, 0];
const CANT = 0.48;
const tail: Plan = {
  from: 1.98, to: 4.2, nose: 0.68, step: 0.34, chord: 13, tip: 0.03, le: (x) => 14.98 + SWEEP * (x - 1.9), te: (x) => 18.42 + FORWARD * (x - 1.9), thick: (x) => 0.19 - 0.05 * (x - 1.9)
};
const HARD_Y = -1.12;
const HARD_S = 10.85;

export const owl: JetDesign = {
  length: 18.5, span: 13.5, origin: 9.9, seed: 47,
  hardpoint: [0, HARD_Y, HARD_S],
  spots: { number: [3.8, 0.1, 0.5], tail: [14.6, 1.3, 0.6], kills: [5.6, 0.3, 0.3] },
  paint: {
    top: 0x5b6267, second: 0x51585d, belly: 0x5f666b, mark: 0x7f878c, camo: [0.3, 0.34, 0.2], soft: 0.12,
    rough: 0.44, metal: 0.28, wear: 0.06, primer: 0x555c60, bare: 0x7b8286, bareMetal: 0.4
  },
  build(b) {
    const { skin: m, glass, glow, sheet } = b;
    const rnd = () => sheet.random();
    sheet.rivet = 0;
    const F = sheet.field(0, 0, 2048, 900, 0, 16.5, 0, 1);
    const WR = sheet.field(0, 900, 1024, 460, 7.4, 14.9, 1.6, 6.8);
    const WL = sheet.field(1024, 900, 1024, 460, 7.4, 14.9, 1.6, 6.8);
    const WU = sheet.field(0, 1360, 1024, 420, 7.4, 14.9, 1.6, 6.8);
    const FN = sheet.field(1024, 1360, 560, 420, 11.8, 15.8, -0.2, 3);
    const TP = sheet.field(1584, 1360, 464, 420, 14.9, 18.5, 1.9, 4.3);
    F.draw(() => {
      // Bleche mit gezackten Stössen statt gerader Nietenreihen
      const rings = [0, ...pair(62), ...pair(24), ...pair(-26), ...pair(-60), 0.5, 1].sort((p, q) => p - q);
      F.quilt([0, 1.6, 2.7, 3.4, 6.9, 7.9, 9.2, 10.6, 12.1, 13.6, 14.9, 16.5], rings, 0.07);
      for (const [s, t, d] of [[1.55, 14, 0.12], [6.9, 10, 0.2], [9.1, 12, 0.18], [12.0, 12, 0.18], [14.9, 12, 0.18]] as const) {
        F.seam(F.saw(s, 0, 0.27, t / 2, d), 0.6); F.seam(F.saw(s, 0.73, 1, t / 2, d), 0.6); F.toneLine(F.saw(s, 0, 0.27, t / 2, d), -0.2, 9); F.toneLine(F.saw(s, 0.73, 1, t / 2, d), -0.2, 9);
        if (s < 7) { F.seam(F.saw(s, 0.27, 0.73, t, d), 0.6); F.toneLine(F.saw(s, 0.27, 0.73, t, d), -0.2, 9); }
      }
      for (const t of pair(38)) { F.seam([[6.9, t], [15.2, t]], 0.45); F.hatch(9.6, t - 0.03, 10.7, t + 0.03, 2, 0.5); F.hatch(12.4, t - 0.028, 13.3, t + 0.028, 2, 0.5); }
      for (const t of pair(0)) { F.toneLine([[0, t], [16.5, t]], 0.45, 16); F.toneLine([[0, t], [16.5, t]], -0.1, 40); }
      for (const t of pair(-16)) { F.hatch(2.9, t - 0.03, 4.1, t + 0.02, 2, 0.6); F.hatch(4.6, t - 0.03, 5.6, t + 0.02, 2, 0.6); F.seam(F.saw(8.6, t - 0.03, t + 0.03, 3, 0.14), 0.6); F.hatch(9, t - 0.03, 12.6, t + 0.03, 2, 0.7); F.script(3, t + 0.03, 0.4, 0.005, 0.5, 2); }
      for (const t of pair(-58)) { F.hatch(8.2, t - 0.03, 9.4, t + 0.02, 2, 0.6); F.hatch(14.1, t - 0.03, 15.4, t + 0.03, 2, 0.6); }
      F.hatch(2.6, 0.465, 3.9, 0.535, 2, 0.8);
      F.toneRect(2.95, 0.7, 3.65, 0.708, 0.9); F.toneRect(2.95, 0.292, 3.65, 0.3, 0.9);
      F.sootRamp(15, 16.4, 0.22);
      for (let i = 0; i < 12; i++) F.streak(8 + rnd() * 6, 0.5 + (rnd() - 0.5) * 0.4, 0.8 + rnd() * 1.4, 0.003 + rnd() * 0.006, 0.1 + rnd() * 0.1);
    });
    const edgeLine = (p: Plan, c: number, a: number, z: number) => Array.from({ length: 14 }, (_, i) => { const x = mix(a, z, i / 13); return [mix(p.le(x), p.te(x), c), x] as const; });
    [WR, WL, WU].forEach((f) => f.draw(() => {
      wingSeams(f, wingPlan, [], [], 0.05);
      // Kantenstreifen aus Absorber, Zackennähte
      f.toneLine(edgeLine(wingPlan, 0.0, 1.7, 6.76), 0.5, 40);
      f.seam(Array.from({ length: 16 }, (_, i) => { const x = 1.75 + i * 0.32; return [wingPlan.le(x) + 0.42 + (i % 2) * 0.09, x] as const; }), 0.7);
      f.toneLine(edgeLine(wingPlan, 0.985, 1.9, 6.7), 0.4, 14);
      for (const [x, n] of [[2.65, 7], [4.72, 5]] as const) f.seam(Array.from({ length: n * 2 + 1 }, (_, i) => [mix(wingPlan.le(x) + 0.7, wingPlan.te(x) - 1.2, i / (n * 2)), x + (i % 2) * 0.09] as const), 0.6);
      f.hatch(10.4, 3.1, 11.5, 3.6, 2, 0.55); f.hatch(11.6, 2.2, 12.6, 2.55, 2, 0.55); f.hatch(12, 5.1, 12.5, 5.4, 2, 0.55);
      f.script(12.4, 3.4, 0.4, 0.05, 0.5, 2);
    }));
    FN.draw(() => {
      wingSeams(FN, fin, [], [], 0.05);
      FN.toneLine(edgeLine(fin, 0, -0.1, 2.9), 0.5, 44); FN.toneLine([[14, 2.88], [16, 2.88]], 0.5, 24); FN.toneLine(edgeLine(fin, 0.985, 0, 2.9), 0.4, 14);
      FN.seam(Array.from({ length: 11 }, (_, i) => { const y = i * 0.28; return [fin.le(y) + 0.4 + (i % 2) * 0.09, y] as const; }), 0.7);
      FN.hatch(13.6, 0.8, 14.3, 1.3, 2, 0.5); FN.seam(FN.saw(12.4, 0.35, 0.36, 1, 0), 0.4);
    });
    TP.draw(() => {
      wingSeams(TP, tail, [], [], 0.05);
      TP.toneLine(edgeLine(tail, 0, 1.9, 4.2), 0.5, 44); TP.toneLine(edgeLine(tail, 0.985, 1.9, 4.2), 0.4, 18);
      TP.seam(Array.from({ length: 9 }, (_, i) => { const x = 1.95 + i * 0.27; return [tail.le(x) + 0.36 + (i % 2) * 0.09, x] as const; }), 0.7);
      TP.seam(Array.from({ length: 9 }, (_, i) => { const x = 1.95 + i * 0.27; return [tail.te(x) - 0.36 - (i % 2) * 0.09, x] as const; }), 0.6);
    });

    // ── Rumpf: Ober- und Unterseite getrennt, damit die Kante scharf bleibt ──
    const hr = hoodRows(hood, 1.5, 1.5);
    const all = [
      0, 0.05, 0.14, 0.28, 0.5, ...steps([0.8, 3.35], 0.27), ...hr.slice(1, -1), ...steps([6.75, 7.98], 0.2), ...steps([7.98, 8.4, 13.3, 13.72, 14.1, END], 0.29), MOUTH
    ].sort((p, q) => p - q).filter((s, i, l) => i === 0 || s - l[i - 1]! > 1e-4);
    const mouthAt = all.indexOf(MOUTH);
    const right = columns(156, (a) => 1 + 1.6 * Math.exp(-(((a - 0.2) / 0.16) ** 2))).filter((a) => a > 0.012 && a < Math.PI / 2 - 0.01);
    const above = [0, ...right, Math.PI / 2];
    const aboveLeft = above.map((a) => -Math.PI - a).reverse();
    // Unterseite: Spalten genau auf Schachtkante und Zacken
    const bay = Array.from({ length: TEETH + 1 }, (_, i) => Math.atan2(-BELLY, -BAY.half + i * STEP));
    const flank = [0, 0.07, 0.15, 0.22, 0.28, 0.335, 0.39, 0.45, 0.52, 0.6, 0.66].map((a) => -a);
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
      const a = mix(-0.95, 0.4, i / 18);
      const s = MOUTH + rake(a, MOUTH) + j * 0.25;
      const r = slim.r(Math.cos(a), Math.sin(a), s) - 0.004 - j * 0.02;
      return [Math.cos(a) * r, Math.sin(a) * r, s];
    }, { look: DARK, ao: 0.3 }));
    m.both(() => sideIntake(m, {
      fore: slim, full: body, s: MOUTH, rake, gap: 0.09, lip: 0.028, plate: 0.4, end: { x: 0.62, y: 0.05, s: 10.6, r: 0.44 }, inside: look(0x8f9699, 0, 0.45)
    }));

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
      m.pipe([[0.72, -0.24, BAY.from + 0.35], [0.72, -0.24, 10.2], [0.7, -0.27, 10.5], [0.7, -0.27, BAY.to - 0.2]], 0.024, { look: look(0x70552a, 0.6, 0.5), ao: 0.45 }, 7);
      m.pipe([[0.64, -0.2, BAY.from + 0.35], [0.64, -0.2, BAY.to - 0.2]], 0.016, { look: DARK, ao: 0.5 }, 6);
      m.box(0.6, -0.24, 9.2, 0.26, 0.16, 0.5, { look: look(0x596064, 0.1, 0.5), ao: 0.4 });
    });
    // Tore: drehen um die äussere Schachtkante
    m.both((side) => {
      b.joints.push({ at: [side * BAY.half, -BELLY, 10.85], axis: [0, 0, side] });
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
      m.box(0.12, -BELLY + 0.055, 10.85, 0.04, 0.045, 4.8, { look: primer, ao: 0.7 });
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

    // ── Heck: Rückwand, Düsenkästen mit gezackten Klappen, Ausleger ──
    for (const [angles, flip] of [[above, false], [aboveLeft, false], [below, false]] as const) {
      m.grid(angles.length - 1, 1, (i, j) => {
        const r = body.r(Math.cos(angles[i]!), Math.sin(angles[i]!), END) * (j ? 0.02 : 1);
        return [Math.cos(angles[i]!) * r, Math.sin(angles[i]!) * r, END - (j ? 0.1 : 0)];
      }, { look: SOOT, flip, ao: 0.5 });
    }
    const rim = (x: number, g: number): number => skinY(body, x, END, g) - g * 0.003;
    const NX = 0.64;
    const W = 0.54;
    const ceramic = (t: number): Look => { const k = mix(0.16, 0.085, t); return { c: [k * 1.06, k, k * 0.93], m: 0.75, r: 0.5, p: 0 }; };
    m.both(() => {
      // Hinterkante der Klappe: zwei Zacken
      const te = (f: number) => 17.72 - 0.3 * Math.abs(((f + 1) % 1) * 2 - 1);
      const n = 16;
      for (const g of [1, -1]) {
        const y1 = g * 0.135;
        // beginnt genau an der Rumpfkante
        const from = Array.from({ length: n + 1 }, (_, i) => rim(NX + ((i / n) * 2 - 1) * W, g));
        const outer = (f: number, t: number): V => [NX + f * W * mix(1, 0.94, t), mix(from[Math.round(((f + 1) / 2) * n)]!, y1, t * t * 0.35 + t * 0.65), mix(END - 0.015, te(f), t)];
        m.grid(n, 8, (i, j) => outer((i / n) * 2 - 1, j / 8), { flip: g > 0, each: (p, _i, j) => { p.look = ceramic(j / 8); p.up = g; } });
        const inner = (f: number, t: number): V => { const v = outer(f, t); return [v[0], v[1] - g * mix(0.1, 0.022, t), v[2]]; };
        m.grid(n, 8, (i, j) => inner((i / n) * 2 - 1, j / 8), { look: look(0x59534c, 0.3, 0.7), flip: g < 0, each: (p, _i, j) => { p.ao = mix(0.25, 0.9, j / 8); p.glow = 0.4 * smooth(4, 0, j); } });
        m.grid(n, 1, (i, j) => (j ? inner : outer)((i / n) * 2 - 1, 1), { look: look(0x6a655e, 0.8, 0.5), flip: g > 0, edge: 0.2 });
      }
      // Seitenwände
      for (const g of [1, -1]) {
        const x = (t: number) => NX + g * W * mix(1, 0.94, t);
        const s = (t: number) => mix(END - 0.02, 17.4, t);
        const wall = (dx: number, flip: boolean, tint: Look, ao: number) => m.grid(1, 6, (i, j) => {
          const t = j / 6;
          return [x(t) + g * dx, mix(i ? rim(NX + g * W, 1) : rim(NX + g * W, -1), i ? 0.135 : -0.135, t * t * 0.35 + t * 0.65), s(t)];
        }, { look: tint, flip, ao });
        wall(0, g < 0, ceramic(0.3), 0.9);
        wall(-0.04, g > 0, look(0x4d4842, 0.3, 0.7), 0.45);
        m.grid(1, 1, (i, j) => [x(1) - g * j * 0.04, i ? 0.135 : -0.135, 17.4], { look: IRON, flip: g < 0 });
      }
      // Schacht nach innen: vom flachen Querschnitt zum runden Triebwerk
      m.grid(28, 6, (i, j) => {
        const a = (i / 28) * 2 * Math.PI;
        const t = j / 6;
        const k = smooth(0, 1, t);
        const sq = oval(Math.cos(a), Math.sin(a), W - 0.05, 0.2, 0.24, 6);
        const r = mix(sq, 0.42, k);
        return [NX + Math.cos(a) * r, mix(0, -0.03, k) + Math.sin(a) * r, mix(END + 0.05, 14.2, t)];
      }, { look: SOOT, closed: true, each: (p, _i, j) => { p.ao = mix(0.3, 0.08, j / 6); p.glow = 0.6 * smooth(1, 6, j); } });
      m.turn([[0.43, 14.2], [0, 14.2]], { x: NX, y: -0.03, seg: 28, look: SOOT, ao: 0.2, each: (p) => { p.glow = 0.9; } });
      for (const r of [0.14, 0.28]) m.turn([[r, 14.9], [r + 0.02, 14.96], [r, 15.02], [r - 0.02, 14.96], [r, 14.9]], { x: NX, y: -0.03, seg: 26, look: IRON, ao: 0.4, each: (p) => { p.glow = 0.8; } });

      // Ausleger neben den Düsen, trägt das Höhenleitwerk
      // führt die Rumpfkante weiter und läuft zu einer flachen Schneide aus
      const x0 = NX + W + 0.006;
      const x1 = 1.972;
      const k = 14;
      const back = (x: number): number => 17.95 - 0.16 * Math.abs(((x - x0) / (x1 - x0)) * 2 - 1);
      const boom = (x: number, g: number, t: number): V => [mix(x, x > 1.6 ? x - 0.02 : x, t), rim(x, g) * (1 - t) ** 0.85 + g * 0.004, mix(END - 0.015, back(x), t)];
      for (const g of [1, -1]) m.grid(k, 10, (i, j) => boom(mix(x0, x1, 1 - (1 - i / k) ** 1.6), g, j / 10), { look: PAINT, flip: g > 0, up: g });
      m.grid(1, 10, (i, j) => boom(x0, i ? 1 : -1, j / 10), { look: PAINT, flip: true });
    });
    // Keil zwischen den Düsen
    m.grid(4, 6, (i, j) => { const t = j / 6; const x = (i / 2 - 1) * mix(0.1, 0.03, t); return [x, mix(rim(0.11, 1), 0.05, t * t), mix(END - 0.015, 17.45, t)]; }, { look: PAINT, flip: true });
    m.grid(4, 6, (i, j) => { const t = j / 6; const x = (i / 2 - 1) * mix(0.1, 0.03, t); return [x, mix(rim(0.11, -1), -0.05, t * t), mix(END - 0.015, 17.45, t)]; }, { look: PAINT, up: -1 });
    m.both(() => m.grid(1, 6, (i, j) => { const t = j / 6; return [mix(0.1, 0.03, t), mix(rim(0.11, i ? 1 : -1), i ? 0.05 : -0.05, t * t), mix(END - 0.015, 17.45, t)]; }, { look: PAINT }));
    for (const g of [1, -1]) {
      glow.ember(g * NX, 0, 16.9, 0.24, 0.7);
      for (const d of [-0.24, 0.24]) glow.flame({ x: g * NX + d, y: 0, s: 17.25, length: 3.3, radius: 0.2, diamonds: 3, outer: [0.9, 0.27, 0.11], inner: [0.95, 0.5, 0.26], core: [0.8, 0.76, 0.9] });
    }

    // ── Tragflächen und Leitwerke ──
    m.both((side) => {
      const f = side > 0 ? WR : WL;
      b.joints.push(flapJoint(wingPlan, AILERON, 0, 0, 0, side));
      wing(m, { ...wingPlan, over: f.map, under: WU.map, wear: 0.2, flaps: [FLAP, { ...AILERON, bone: b.joints.length }] });
      b.joints.push(flapJoint(fin, RUDDER, FIN_AT[0], FIN_AT[1], Math.PI / 2 - CANT, side));
      m.place(FIN_AT[0], FIN_AT[1], 0, Math.PI / 2 - CANT, () => wing(m, { ...fin, over: FN.map, under: FN.map, wear: 0.2, flaps: [{ ...RUDDER, bone: b.joints.length }] }));
      b.joints.push({ at: [side * 1.98, 0, 16.75], axis: [side, 0, 0] });
      m.bone = b.joints.length;
      wing(m, { ...tail, over: TP.map, under: TP.map, wear: 0.2 });
      m.bone = 0;
    });

    // ── Cockpit ──
    const frame = { look: look(0x3f464a, 0.2, 0.45), edge: 0 };
    cockpit(m, hood, slim, hr, { seat: 5.15, panel: 4.25, helmet: look(0x3c4144, 0, 0.3), hud: true });
    hoodSill(m, hood, slim, hr, 0.04, 0.016, frame);
    hoodBow(m, hood, slim, 5.75, 0.05, 0.006, { look: look(0x23201a, 0.3, 0.4) });
    hoodGlass(glass, hood, slim, hr, { c: [0.16, 0.095, 0.022], m: 0.55, r: 0.05, p: 0.66 });
    navLights(b, [6.74, wingPlan.y!(6.74), 12.35], [0, 0, 17.48], 0.13);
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
