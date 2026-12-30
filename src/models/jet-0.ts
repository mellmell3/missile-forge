/** TBF Avenger: bauchiger Torpedobomber von 1944 mit Sternmotor, langem Kabinendach und Kugelturm. */
import {
  ALU, DARK, IRON, PAINT, SOOT, STEEL, blade, cockpit, columns, curve, dropTank, ends, fillet, hoodBow, hoodGlass, hoodRail, hoodRows, hoodSill,
  hull, look, mix, oval, pylon, smooth, steps, table, wing, type Hood, type Plan, type Shape
} from './jet-kit.ts';
import { flapJoint, hullSeams, navLights, pair, scoop, upright, wingSeams, type JetDesign } from './jet-plan.ts';

const size = table([
  // s, halbe Breite, oben, unten
  [0.72, 0.62, 0.62, 0.64], [0.95, 0.71, 0.7, 0.74], [1.4, 0.74, 0.73, 0.8], [2.1, 0.74, 0.74, 0.95], [3.2, 0.73, 0.76, 1.06], [4.8, 0.72, 0.78, 1.08], [6.2, 0.68, 0.76, 1.02],
  [7.4, 0.58, 0.7, 0.84], [8.8, 0.44, 0.58, 0.55], [10.2, 0.28, 0.44, 0.32], [11.4, 0.14, 0.3, 0.17], [11.9, 0.06, 0.16, 0.08]
]);
const body: Shape = {
  cy: () => 0,
  r: (c, sn, s) => { const [w, u, d] = size(s) as [number, number, number]; return oval(c, sn, w, u, d, 2.15, 2.5); }
};
const plan0 = ends(2.55, 6.3, 0.5, 0.5, 2.4);
const hood: Hood = {
  from: 2.55, to: 6.3, n: 2.7,
  half: (s) => 0.42 * plan0(s),
  rise: curve([[2.55, 0], [2.66, 0.13], [2.95, 0.42], [3.25, 0.56], [3.7, 0.6], [5.6, 0.59], [5.95, 0.54], [6.15, 0.36], [6.25, 0.16], [6.3, 0]])
};
/** Kugelturm hinter dem Kabinendach */
const TURRET = { s: 6.74, r: 0.5, lift: 0.09 };
const DIHEDRAL = 0.075;
const AILERON = { from: 5.1, to: 7.6, hinge: 0.76 };
/** Mittelteil gerade, ab dem Knick aussen nach oben */
const rise = (x: number): number => DIHEDRAL * Math.max(0, x - 1.7);
const wingPlan: Plan = {
  from: 0.5, to: 8.25, nose: 0.5, step: 0.35, chord: 14, tip: 0.55, knots: [1.7],
  le: (x) => 3.0 + 0.13 * Math.max(0, x - 1.7), te: (x) => 6.0 - 0.13 * Math.max(0, x - 1.7), y: rise,
  thick: (x) => 0.43 - 0.034 * x,
  flaps: [{ from: 0.95, to: 5.0, hinge: 0.78 }, AILERON]
};
const WING_Y = -0.3;
const RUDDER = { from: 0.5, to: 2.3, hinge: 0.58 };
const fin: Plan = {
  from: 0.2, to: 2.5, tip: 0.42, step: 0.16, chord: 12, le: (y) => 9.95 + 0.42 * (y - 0.3) - 1.5 * (1 - smooth(0.3, 0.9, y)) ** 1.7, te: (y) => 12.02 - 0.1 * (y - 0.3),
  thick: (y) => 0.17 - 0.04 * y, flaps: [RUDDER], knots: [0.4, 0.55, 0.7], tone: [1, 1]
};
const ELEVATOR = { from: 0.5, to: 2.6, hinge: 0.6 };
const tail: Plan = {
  from: 0.1, to: 2.85, tip: 0.4, step: 0.3, chord: 11, le: (x) => 10.0 + 0.14 * x, te: (x) => 11.75 - 0.1 * x,
  thick: (x) => 0.15 - 0.03 * x, flaps: [ELEVATOR]
};
const TAIL_Y = 0.2;
const border = (y: number, s: number): number => y + 0.3 - 0.32 * smooth(7.6, 11, s);
const PX = 1.95;
const HARD_Y = -0.9;
/** Reihenfolge der Gelenke: vier Ruder wie bei den anderen, dann der Propeller */
const PROP = 6;
const PROP_R = 1.95;

export const avenger: JetDesign = {
  length: 12.2, span: 16.5, origin: 5.2, seed: 23,
  hardpoint: [PX, HARD_Y, 5.1],
  spin: { joint: PROP, rate: 78 },
  spots: { number: [7.8, 0.3, 0.7], tail: [11.35, 1.55, 0.62], kills: [4.4, 0.28, 0.34] },
  paint: {
    top: 0x2d3d4d, second: 0x3c5060, belly: 0xadb1ae, mark: 0xc4c3b6, camo: [0.42, 0.5, 14], soft: 0.16,
    rough: 0.66, metal: 0, wear: 1, primer: 0x6f7a3c, bare: 0xb0b3b5, bareMetal: 0.92
  },
  build(b) {
    const { skin: m, glass, sheet } = b;
    // ── Musterbogen ──
    const F = sheet.field(0, 0, 2048, 720, 0.6, 12, 0, 1);
    const WR = sheet.field(0, 720, 1024, 560, 2.8, 6.2, 0.3, 8.35);
    const WL = sheet.field(1024, 720, 1024, 560, 2.8, 6.2, 0.3, 8.35);
    const WU = sheet.field(0, 1280, 1024, 400, 2.8, 6.2, 0.3, 8.35);
    const FN = sheet.field(1024, 1280, 560, 400, 8.2, 12.2, 0.2, 2.6);
    const TP = sheet.field(1584, 1280, 464, 400, 9.9, 11.9, 0.1, 2.9);
    const TK = sheet.field(0, 1680, 900, 180, 0, 1, 0, 1);
    const PY = sheet.field(900, 1680, 500, 180, 4, 6.4, 0, 0.7);
    F.draw(() => {
      hullSeams(F, [2.0, 2.5, 3.2, 4.0, 4.8, 5.6, 6.4, 7.3, 8.2, 9.1, 10, 10.8], [[62, 2, 11], [30, 2, 11], [2, 2, 11], [-30, 2, 11], [-66, 2, 9.1]]);
      // Bombenschacht: lange Tore am Bauch
      F.hatch(3.0, 0.4, 6.6, 0.5, 14, 1); F.hatch(3.0, 0.5, 6.6, 0.6, 14, 1);
      for (const t of pair(14)) { F.hatch(6.7, t - 0.06, 7.5, t + 0.05, 8, 1); F.script(5.0, t - 0.02, 0.4, 0.008, -0.6, 2); F.hatch(2.1, t - 0.05, 2.45, t + 0.04); }
      for (const t of pair(-12)) { F.hatch(8.4, t - 0.05, 8.9, t + 0.05); F.script(3.4, t, 0.5, 0.008, -0.5, 3); }
      // Fenster des Funkers
      for (const t of pair(8)) { F.toneRect(7.7, t - 0.035, 8.05, t + 0.035, -0.75); F.rivets([[7.66, t - 0.045], [8.09, t - 0.045], [8.09, t + 0.045], [7.66, t + 0.045], [7.66, t - 0.045]], 5, 0.7); }
      F.toneRect(5.7, 0.79, 6.3, 0.87, -0.24); F.toneRect(9.2, 0.13, 9.9, 0.22, 0.18); F.toneRect(4.1, 0.16, 4.7, 0.22, -0.22);
      // Russ aus den Auspuffrohren und Öl vom Motor
      for (const t of pair(-24)) { F.soot(3.6, t, 3.2, 0.085, 0.95); for (let i = 0; i < 7; i++) F.streak(2 + sheet.random() * 0.6, t + (sheet.random() - 0.5) * 0.1, 2.4 + sheet.random() * 2, 0.02 + sheet.random() * 0.03, 0.45); }
      for (let i = 0; i < 34; i++) F.streak(2 + sheet.random() * 5, 0.5 + (sheet.random() - 0.5) * 0.4, 0.8 + sheet.random() * 2.4, 0.006 + sheet.random() * 0.018, 0.3 + sheet.random() * 0.4);
      for (let i = 0; i < 18; i++) F.streak(2 + sheet.random() * 7, sheet.random(), 0.5 + sheet.random() * 1.2, 0.004 + sheet.random() * 0.01, 0.25 + sheet.random() * 0.25);
      F.toneLine([[9.4, 0], [9.4, 1]], 0.5, 26);
    });
    [WR, WL, WU].forEach((f, k) => f.draw(() => {
      wingSeams(f, wingPlan, [0.14, 0.38, 0.6], [1.7, 2.6, 3.5, 4.4, 5.3, 6.2, 7.0, 7.7]);
      f.hatch(3.6, 2.8, 4.1, 3.3); f.hatch(4.2, 5.0, 4.6, 5.4); f.hatch(4.7, 3.7, 5.0, 4.0);
      // Klappgelenk der Flügel
      f.toneLine([[3.1, 1.7], [5.95, 1.7]], -0.6, 4);
      for (let i = 0; i < 18; i++) f.streak(4.6 + sheet.random() * 1.1, 0.7 + sheet.random() * 6.4, 0.6 + sheet.random() * 1.1, 0.03 + sheet.random() * 0.12, 0.2 + sheet.random() * 0.35);
      f.soot(4.6, 0.72, 1.9, 0.42, 0.6);
      f.toneLine([[4.0, 1.02], [5.7, 1.02]], -0.55, 3, [16, 8]);
      if (k === 0) { f.toneRect(4.3, 3.2, 5.0, 4.0, -0.24); f.rivets([[4.35, 3.25], [4.95, 3.25], [4.95, 3.95], [4.35, 3.95], [4.35, 3.25]], 6, 0.6); }
      if (k === 1) { f.toneRect(3.9, 5.2, 4.6, 6.0, 0.16); f.toneRect(4.7, 2.0, 5.3, 2.6, -0.26); }
      f.script(4.7, 3.0, 0.5, 0.05, -0.55, 2);
    }));
    FN.draw(() => {
      wingSeams(FN, fin, [0.2, 0.42], [0.8, 1.3, 1.8]);
      FN.tone([[fin.le(1.95) - 0.1, 1.95], [12.2, 1.95], [12.2, 2.12], [fin.le(2.12) - 0.1, 2.12]], 0.55);
      for (let i = 0; i < 8; i++) FN.streak(10.4 + sheet.random(), 0.5 + sheet.random() * 1.7, 0.8, 0.05, 0.25);
    });
    TP.draw(() => { wingSeams(TP, tail, [0.2, 0.42], [0.9, 1.6, 2.2]); for (let i = 0; i < 6; i++) TP.streak(10.8 + sheet.random() * 0.4, 0.5 + sheet.random() * 2, 0.7, 0.06, 0.3); });
    TK.draw(() => { for (const s of [0.16, 0.36, 0.62, 0.84]) TK.joint([[s, 0], [s, 1]], 0.7, 6); TK.joint([[0.05, 0.5], [0.95, 0.5]], 0.6, 5); TK.streak(0.42, 0.25, 0.4, 0.08, 0.5); });
    PY.draw(() => { PY.joint([[4, 0.3], [6.4, 0.3]], 0.6, 5); PY.joint([[5, 0], [5, 0.7]], 0.6, 5); PY.joint([[5.6, 0], [5.6, 0.7]], 0.6, 5); });

    // ── Rumpf hinter der Motorhaube ──
    const hr = hoodRows(hood, 0.5, 1.3);
    const rows = [1.88, 1.96, ...steps([2.0, 2.55], 0.14), ...hr.slice(1, -1), ...steps([6.3, 9.5, 11.9], 0.22)];
    hull(m, { body, rows, hood, map: F.map, ghost: [1, 0], angles: columns(80, (a) => 1 + 1.2 * Math.exp(-(((a - 1.3) / 0.35) ** 2))), up: border });
    m.blob(0, 0.04, 11.88, 0.062, 0.13, 0.1, { look: PAINT, up: 1 }, 12);

    // ── Sternmotor: Haubenring, zwei Kränze Zylinder, Getriebegehäuse ──
    m.turn([
      [0.5, 1.5, DARK], [0.53, 1.0, DARK], [0.545, 0.84, look(0x6b7066, 0.2, 0.6)], [0.565, 0.72, PAINT], [0.6, 0.665, PAINT], [0.645, 0.67, PAINT], [0.69, 0.73, PAINT], [0.735, 0.88, PAINT], [0.765, 1.15, PAINT], [0.77, 1.5, PAINT],
      [0.765, 1.78, PAINT], [0.758, 1.79, DARK], [0.74, 1.79, DARK], [0.72, 1.6, DARK]
    ], {
      seg: 64, sy: 1.03, crease: 0.5, each: (p, _i, _j, _x, y, s) => { p.up = y + 0.3; p.ao = Math.hypot(_x, y) < 0.56 && s > 0.74 ? 0.35 : 1; p.edge = s < 0.72 ? 0.7 : 0.1; }
    });
    // Haubenbleche und Kühlklappen
    for (let i = 0; i < 3; i++) m.place(0, 0, 0, Math.PI / 2 + (i * 2 * Math.PI) / 3, () => m.box(0.772, 0, 1.3, 0.008, 0.012, 0.86, { look: DARK }, 0.002));
    for (let i = 0; i < 18; i++) m.place(0, 0, 0, (i * Math.PI) / 9 + 0.1, () => m.box(0.77, 0, 1.86, 0.014, 0.2, 0.17, { look: PAINT, up: Math.sin((i * Math.PI) / 9 + 0.1) * 0.77 + 0.3, edge: 0.4 }, 0.004));
    m.turn([[0, 1.32, DARK], [0.55, 1.32, DARK]], { seg: 32, ao: 0.15 });
    for (const [n, s, turn, r] of [[7, 0.98, 0, 0.5], [7, 1.16, Math.PI / 7, 0.5]] as const) for (let i = 0; i < n; i++) m.place(0, 0, 0, Math.PI / 2 + turn + (i * 2 * Math.PI) / n, () => {
      m.box(0.3, 0, s, 0.32, 0.13, 0.13, { look: look(0x35383a, 0.8, 0.5), ao: 0.5 }, 0.03);
      for (let k = 0; k < 6; k++) m.box(0.2 + k * 0.045, 0, s, 0.012, 0.165, 0.165, { look: IRON, ao: 0.55 }, 0.003);
      m.box(r - 0.03, 0, s - 0.05, 0.06, 0.12, 0.09, { look: look(0x2b2e30, 0.5, 0.5), ao: 0.6 }, 0.014);
      m.both(() => m.pipe([[0.22, 0.045, s - 0.09], [0.46, 0.05, s - 0.09]], 0.012, { look: STEEL, ao: 0.7 }, 6));
    });
    m.turn([[0.27, 1.1, look(0x6c7173, 0.5, 0.45)], [0.25, 0.9, look(0x6c7173, 0.5, 0.45)], [0.17, 0.72, look(0x7a7f80, 0.5, 0.42)], [0.1, 0.6, look(0x7a7f80, 0.5, 0.42)], [0.09, 0.42, STEEL]], { seg: 28, ao: 0.8 });
    for (let i = 0; i < 10; i++) m.place(0, 0, 0, (i * Math.PI) / 5, () => m.box(0.228, 0, 0.84, 0.03, 0.03, 0.05, { look: IRON }, 0.006));

    // ── Tragflächen ──
    m.both((side) => {
      b.joints.push(flapJoint(wingPlan, AILERON, 0, WING_Y, 0, side));
      const f = side > 0 ? WR : WL;
      const plan: Plan = { ...wingPlan, over: f.map, under: WU.map, flaps: [wingPlan.flaps![0]!, { ...AILERON, bone: b.joints.length }] };
      m.place(0, WING_Y, 0, 0, () => {
        wing(m, plan);
        const low: Shape = { cy: () => -WING_Y, r: body.r };
        const rim = (y: number, s: number) => border(y + WING_Y, s);
        fillet(m, plan, low, 0.34, 0.8, 1, { map: f.map, up: rim });
        fillet(m, plan, low, 0.2, 0.5, -1, { map: WU.map, up: rim });
      });
      // Klappenbahnen und Landescheinwerfer
      for (const x of [2.4, 3.9]) m.box(x, WING_Y + rise(x) - 0.13, 5.35, 0.05, 0.12, 0.5, { look: PAINT, up: -1, edge: 0.3 }, 0.02);
    });

    // ── Leitwerk ──
    b.joints.push(flapJoint(fin, RUDDER, 0, 0, Math.PI / 2, 1));
    m.place(0, 0, 0, Math.PI / 2, () => {
      const plan = { ...fin, over: FN.map, under: FN.map, flaps: [{ ...RUDDER, bone: b.joints.length }] };
      wing(m, plan);
      for (const g of [1, -1] as const) fillet(m, { ...plan, from: 0.4 }, upright(body), 0.12, 0.05, g, { map: FN.map, up: () => 1 });
    });
    m.both((side) => {
      b.joints.push(flapJoint(tail, ELEVATOR, 0, TAIL_Y, 0, side));
      const plan = { ...tail, over: TP.map, under: TP.map, flaps: [{ ...ELEVATOR, bone: b.joints.length }] };
      m.place(0, TAIL_Y, 0, 0, () => {
        wing(m, plan);
        const low: Shape = { cy: () => -TAIL_Y, r: body.r };
        for (const g of [1, -1] as const) fillet(m, plan, low, 0.09, 0.02, g, { map: TP.map });
      });
    });

    // ── Propeller: drei verwundene Blätter an einem eigenen Knochen, dazu ein Schleier ──
    b.joints.push({ at: [0, 0, 0.36], axis: [0, 0, 1] });
    m.bone = b.joints.length;
    m.turn([[0, 0.06, ALU], [0.05, 0.075, ALU], [0.09, 0.13, ALU], [0.105, 0.24, ALU], [0.105, 0.42, STEEL], [0.07, 0.46, STEEL], [0, 0.46, STEEL]], { seg: 24, crease: 0.6 });
    for (let i = 0; i < 3; i++) m.place(0, 0, 0.32, Math.PI / 2 + (i * 2 * Math.PI) / 3, () => {
      m.pipe([[0.06, 0, 0], [0.3, 0, 0]], 0.058, { look: STEEL }, 12);
      const n = 18;
      const wide = curve([[0, 0.05], [0.12, 0.09], [0.35, 0.165], [0.6, 0.17], [0.85, 0.135], [0.96, 0.08], [1, 0.02]]);
      for (const g of [1, -1]) m.grid(n, 6, (a, c) => {
        const t = a / n;
        const x = 0.24 + t * (PROP_R - 0.24);
        const w = wide(t);
        const q = (c / 6) * 2 - 1;
        const twist = mix(1.05, 0.42, Math.sqrt(t));
        const thick = g * mix(0.034, 0.006, t) * Math.sqrt(Math.max(0, 1 - q * q));
        return [x, q * w * Math.cos(twist) - thick * Math.sin(twist), q * w * Math.sin(twist) + thick * Math.cos(twist)];
      }, { look: look(0x17191b, 0.2, 0.5), flip: g < 0, each: (p, a) => { if (a > n - 2) p.look = look(0xa88a2a, 0, 0.5); p.edge = 0.2; } });
    });
    m.bone = 0;
    const veil = [0.3, 0.8, 1.35, 1.72, 1.8, 1.93];
    glass.grid(48, veil.length - 1, (i, j) => { const a = (i / 48) * 2 * Math.PI; return [Math.cos(a) * veil[j]!, Math.sin(a) * veil[j]!, 0.32]; }, {
      closed: true, normal: () => [0, 0, 1], each: (p, _i, j) => { p.look = look(j >= 4 ? 0x7a6a30 : 0x14171a, 0, 1, [0.05, 0.13, 0.1, 0.08, 0.13, 0.02][j]!); }
    });

    // ── Cockpit: langes Dach mit vielen Rahmen, zwei Mann ──
    const frame = { look: look(0x33454f, 0, 0.55), edge: 0.35 };
    cockpit(m, hood, body, hr, { seat: 3.75, panel: 3.02, helmet: look(0x4b3a28, 0, 0.7) });
    const y5 = body.r(0, 1, 5.5);
    m.blob(0, y5 + 0.27, 5.45, 0.12, 0.14, 0.14, { look: look(0x4b3a28, 0, 0.7) }, 14);
    m.blob(0, y5 + 0.02, 5.5, 0.22, 0.14, 0.14, { look: look(0x3c4030, 0, 0.9) }, 14);
    hoodSill(m, hood, body, hr, 0.055, 0.03, frame);
    for (const [s, w] of [[3.1, 0.07], [3.65, 0.045], [4.3, 0.06], [4.95, 0.045], [5.5, 0.06], [6.0, 0.05]] as const) hoodBow(m, hood, body, s, w, 0.014, frame);
    for (const f of [0.3, 0.7]) { hoodRail(m, hood, body, 2.62, 3.1, f, 0.045, 0.013, frame); hoodRail(m, hood, body, 3.1, 6.05, f, 0.035, 0.012, frame); }
    hoodRail(m, hood, body, 4.3, 6.1, 0.5, 0.04, 0.012, frame);
    // ── Kugelturm mit einem schweren MG ──
    {
      const { s: ts, r: tr, lift } = TURRET;
      const ty = body.r(0, 1, ts) + lift;
      const ring = (h: number, r: number, w: number) => m.pipe(Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * 2 * Math.PI; return [Math.cos(a) * r, ty + h, ts + Math.sin(a) * r] as [number, number, number]; }), w, frame, 8);
      ring(-lift + 0.02, 0.5, 0.05);
      ring(0.02, tr + 0.004, 0.018);
      ring(0.3, Math.sqrt(tr * tr - 0.09) + 0.004, 0.014);
      // Streben über die Kugel: längs, quer und zwei schräge
      for (const a of [Math.PI / 2, 0.5, -0.5]) m.pipe(Array.from({ length: 17 }, (_, i) => {
        const e = (i / 16) * Math.PI;
        const c = Math.cos(e) * (tr + 0.004);
        return [Math.cos(a) * c, ty + Math.sin(e) * (tr + 0.004), ts + Math.sin(a) * c] as [number, number, number];
      }), 0.015, frame, 6);
      m.blob(0.05, ty + 0.1, ts - 0.02, 0.12, 0.14, 0.14, { look: look(0x4b3a28, 0, 0.7) }, 14);
      m.blob(0.05, ty - 0.18, ts - 0.05, 0.22, 0.2, 0.18, { look: look(0x3c4030, 0, 0.9) }, 14);
      m.box(-0.17, ty + 0.02, ts + 0.05, 0.12, 0.14, 0.55, { look: IRON }, 0.02);
      m.pipe([[-0.17, ty + 0.04, ts + 0.3], [-0.17, ty + 0.1, ts + 0.85]], 0.034, { look: IRON }, 10);
      m.pipe([[-0.17, ty + 0.1, ts + 0.8], [-0.17, ty + 0.145, ts + 1.25]], 0.018, { look: IRON }, 8);
      glass.blob(0, ty, ts, tr, tr, tr, { look: look(0x0d1413, 0, 0.05, 0.4) }, 30);
    }
    // Stufe am Bauch mit dem Fenster des Bodenschützen
    m.blob(0, -0.52, 8.0, 0.3, 0.22, 0.85, { look: PAINT, up: -1 }, 22);
    m.blob(0, -0.55, 8.5, 0.22, 0.15, 0.32, { look: look(0x12181a, 0, 0.1) }, 16);
    m.pipe([[0, -0.6, 8.6], [0, -0.68, 9.15]], 0.016, { look: IRON }, 8);
    hoodGlass(glass, hood, body, hr, look(0x0d1413, 0, 0.05, 0.42));
    // Antennenmast mit Draht zum Leitwerk
    blade(m, 0, 1.3, 4.95, 0.12, 0.62, 0.12, { taper: 0.6, thick: 0.03 });
    m.pipe([[0, 1.88, 5.06], [0, 1.96, 7.6], [0, 2.36, 10.95]], 0.006, { look: DARK }, 5);

    // ── Träger, Auspuff, Kleinteile ──
    m.both((side) => {
      const wingLow: Plan = { ...wingPlan, y: (x) => WING_Y + rise(x) };
      pylon(m, wingLow, PX, 4.3, 5.95, HARD_Y, { width: 0.17, rake: 0.3, back: 0.2, map: (s, t) => PY.map(s, t), shoe: [4.6, 5.6] });
      if (side < 0) dropTank(m, PX, HARD_Y, 5.0, 3.4, 0.3, { map: (s, t) => TK.map((s - 3.3) / 3.4, t), tone: -1 });
      for (let i = 0; i < 4; i++) {
        const a = -0.5 - i * 0.075;
        const r = body.r(Math.cos(a), Math.sin(a), 2.05);
        m.pipe([[Math.cos(a) * (r - 0.06), Math.sin(a) * (r - 0.06), 1.92], [Math.cos(a) * (r + 0.03), Math.sin(a) * (r + 0.03), 2.08], [Math.cos(a) * (r + 0.05), Math.sin(a) * (r + 0.05), 2.26]], 0.034, { look: look(0x4a3a30, 0.8, 0.6) }, 9);
        m.blob(Math.cos(a) * (r + 0.05), Math.sin(a) * (r + 0.05), 2.26, 0.026, 0.026, 0.006, { look: SOOT }, 8);
      }
      scoop(m, 0.34, 0.6, 2.2, 0.18, 0.08, 0.4, -0.45);
      // Landescheinwerfer in der Flügelnase
      m.blob(2.9, WING_Y + rise(2.9), 3.2, 0.09, 0.07, 0.07, { look: look(0xb9c0c4, 0.3, 0.08) }, 12);
    });
    // Ölkühler unter dem Kinn
    m.place(0, -0.74, 1.05, 0, () => {
      m.box(0, -0.04, 0.35, 0.42, 0.2, 0.75, { look: PAINT, up: -1, edge: 0.3 }, 0.07);
      m.box(0, -0.045, -0.025, 0.32, 0.12, 0.02, { look: DARK, ao: 0.3 }, 0.01);
    });
    // Fanghaken und Spornrad
    m.pipe([[0, -0.28, 10.2], [0, -0.24, 11.2], [0, -0.14, 11.9]], 0.022, { look: STEEL }, 8);
    m.box(0, -0.16, 11.94, 0.07, 0.09, 0.05, { look: IRON }, 0.012);
    m.blob(0, -0.36, 10.35, 0.055, 0.14, 0.14, { look: look(0x151617, 0, 0.85) }, 16);
    // Staurohr links
    m.pipe([[-5.6, WING_Y + rise(5.6), 3.6], [-5.6, WING_Y + rise(5.6) - 0.02, 3.0]], 0.016, { look: STEEL }, 8);
    navLights(b, [8.1, WING_Y + rise(8.15) + 0.02, 4.2], [0, 1.6, 11.95], 0.16);
  },
  pose(roll, pitch, _bay, set) {
    set(1, -0.34 * roll);
    set(2, -0.34 * roll);
    set(3, 0.12 * roll);
    set(4, -0.4 * pitch);
    set(5, 0.4 * pitch);
  }
};
