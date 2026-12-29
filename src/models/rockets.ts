/** Formen der Trägerraketen im Massstab 1:10: weisse Tanks mit schwarzen Feldern, blanker Stahl, Triebwerksbündel. */
import { Matrix4 } from 'three';
import type { Builder, FinPlan, Tools } from './missiles.ts';

type Along = (z: number) => number;
export interface RocketShapes {
  nose: Record<string, (b: Builder) => void>;
  body: Record<string, (b: Builder, L: number, at: Along) => void>;
  engine: Record<string, (b: Builder) => void>;
  fins: Record<'strap-1' | 'strap-2' | 'strap-3' | 'vane-1' | 'vane-2' | 'leg-1', FinPlan>;
  /** Satelliten ohne Verkleidung, um ihre Mitte, in echten Metern; cells = Stufe der Solarflügel */
  sats: Record<string, (b: Builder, cells: number) => void>;
  /** Verkleidung über dem eigenen Satelliten: so lang, so weit */
  shroud(b: Builder, L: number, wide: number): void;
}

/** Die Werkzeuge kommen von missiles.ts, damit sich die beiden Dateien nicht im Kreis brauchen */
export function rocketShapes(k: Tools): RocketShapes {
  const { R, paint, tone, curve, hoop, studs, strut, rod, heat, strapOn, lattice, JOINT_IN, jointOut, STEEL, IRON, DARK_IRON, VOID, SOOT, GLASS } = k;
  const WHITE = paint(0xb3b4ac, 0.5, 0.45);
  const SHADE = paint(0x8f928d, 0.52, 0.4);
  const BLACK = paint(0x202427, 0.55, 0.3);
  const BARE = { ...tone(0xa4a8aa, 1, 0.33, 0.6, 0.35), bare: true as const };
  const FOIL = tone(0xa98a4e, 1, 0.34);
  const CELL = tone(0x1a2436, 0.35, 0.22);

  /** Feld auf der Rumpfwand von Winkel a0 bis a1 */
  const patch = (b: Builder, a0: number, a1: number, z0: number, z1: number, t: ReturnType<typeof tone>, r = R): void => {
    const n = Math.max(2, Math.ceil((a1 - a0) / 0.12));
    const m = Math.max(1, Math.round((z1 - z0) / 0.3));
    const q = r + 0.0011;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const [u, v] = [a0 + ((a1 - a0) * i) / n, a0 + ((a1 - a0) * (i + 1)) / n];
      const [s, e] = [z0 + ((z1 - z0) * j) / m, z0 + ((z1 - z0) * (j + 1)) / m];
      const p = (a: number, z: number) => [q * Math.cos(a), q * Math.sin(a), z] as const;
      const w = (a: number) => [Math.cos(a), Math.sin(a), 0] as const;
      b.poly([p(u, s), p(v, s), p(v, e), p(u, e)], [w(u), w(v), w(v), w(u)], t);
    }
  };
  const Q = Math.PI / 2;
  /** Schachbrett wie auf alten Versuchsraketen: daran sieht man auf dem Film, ob sie sich dreht */
  const quarters = (b: Builder, z0: number, z1: number, first: number, r = R): void => {
    for (const i of [first, first + 2]) patch(b, i * Q, (i + 1) * Q, z0, z1, BLACK, r);
  };
  /** Wellblech rundherum */
  const ribs = (b: Builder, z0: number, z1: number, count: number, t: ReturnType<typeof tone>, r = R): void =>
    b.around(count, 0, () => b.box(0, r + 0.002, (z0 + z1) / 2, 0.011, 0.012, z1 - z0, t, 0.003));

  /** Verkleidung: Spitze, runder Bug, Zylinder mit Radius wide, unten zurück auf den Rumpf */
  const fairing = (b: Builder, L: number, wide: number, nose: number, foot: number, tip = 0.02): void => {
    b.turn([
      STEEL, [0, 0], ...curve(3, (t) => [tip * Math.sin(t * 1.3), tip * (1 - Math.cos(t * 1.3))] as const),
      BLACK, ...curve(5, (t) => [tip + (wide - tip) * Math.sin(t * 0.34 * Q) ** 0.86, 0.018 + t * nose * 0.3] as const),
      WHITE, ...curve(16, (t) => [tip + (wide - tip) * Math.sin((0.34 + t * 0.66) * Q) ** 0.86, 0.018 + (0.3 + t * 0.7) * nose] as const),
      [wide, L - foot], ...(wide > R + 0.002 ? curve(6, (t) => [wide + (R - wide) * (0.5 - 0.5 * Math.cos(t * Math.PI)), L - foot + t * (foot - 0.05)] as const) : []), [R, L - 0.05],
      IRON, [R + 0.005, L - 0.05], [R + 0.005, L - 0.02], WHITE, [R, L - 0.02], ...jointOut(L)
    ], 72, 0.003);
    // Trennfuge der beiden Hälften mit Sprengbolzen
    for (const a of [0, Math.PI]) {
      patch(b, a - 0.012, a + 0.012, nose + 0.03, L - foot, DARK_IRON, wide);
      b.at(new Matrix4().makeRotationZ(a - Q), () => {
        const n = Math.max(2, Math.round((L - foot - nose) / 0.09));
        for (let i = 0; i < n; i++) for (const x of [-0.014, 0.014]) b.bolt(x, wide, nose + 0.05 + ((L - foot - nose - 0.08) * i) / (n - 1), 0.005);
      });
    }
    studs(b, L - 0.035, 24, 0.006);
  };

  /** Versuchskapsel: Spitze bei z0, k = Massstab */
  const capsule = (b: Builder, k: number, z0: number): void => {
    const FLAG = tone(0xb4532a, 0.1, 0.55);
    b.turn([
      STEEL, [0, z0], [0.03 * k, z0 + 0.004 * k], [0.045 * k, z0 + 0.02 * k], SHADE, [0.055 * k, z0 + 0.03 * k], [0.055 * k, z0 + 0.1 * k], IRON, [0.066 * k, z0 + 0.105 * k],
      FLAG, [0.072 * k, z0 + 0.12 * k], [0.112 * k, z0 + 0.27 * k], WHITE, [0.112 * k, z0 + 0.27 * k], [0.185 * k, z0 + 0.53 * k], BLACK, [0.192 * k, z0 + 0.545 * k], [0.192 * k, z0 + 0.56 * k],
      ...curve(6, (t) => [0.19 * k * Math.cos(t * Q), z0 + (0.56 + 0.035 * Math.sin(t * Q)) * k] as const)
    ], 56, 0.002 * k);
    b.around(4, Q / 2, () => b.box(0, 0.143 * k, z0 + 0.36 * k, 0.05 * k, 0.012 * k, 0.09 * k, IRON, 0.004 * k));
    b.around(4, 0, () => b.bolt(0, 0.17 * k, z0 + 0.46 * k, 0.007 * k));
  };

  /** Halsradius der bemannten Kapsel: daran sitzen Schirm und Turm */
  const NECK = 0.088;
  const TOWER = paint(0x8a3f2a, 0.5, 0.35);
  /** Bemannte Kapsel: Hals, Glocke aus dunklen Schindeln, Fenster, Luke. k = Massstab, Hals bei z0 */
  const cabin = (b: Builder, k: number, z0: number): void => {
    const SHINGLE = paint(0x3a4143, 0.62, 0.42);
    const RIB = tone(0x4d5557, 0.85, 0.42);
    const z = (v: number) => z0 + v * k;
    const r = (t: number) => NECK + (R - 0.012 - NECK) * t;
    b.turn([
      IRON, [0, z(0.004)], [(NECK - 0.014) * k, z(0.004)], [NECK * k, z(0.012)], SHINGLE, [NECK * k, z(0.02)], [NECK * k, z(0.085)], IRON, [(NECK + 0.005) * k, z(0.088)], [(NECK + 0.005) * k, z(0.1)],
      SHINGLE, ...curve(10, (t) => [r(t) * k, z(0.102 + t * 0.258)] as const), IRON, [(R + 0.002) * k, z(0.372)], [(R + 0.002) * k, z(0.4)], DARK_IRON, [(R - 0.004) * k, z(0.414)], [0, z(0.416)]
    ], 72, 0.0025 * k);
    // Schindeln: Rippen am Hals und in drei Reihen den Kegel hinunter
    b.around(20, 0, () => b.box(0, NECK * k, z(0.053), 0.008 * k, 0.006 * k, 0.058 * k, RIB, 0.002 * k));
    for (const [t0, t1, n] of [[0.05, 0.32, 24], [0.36, 0.64, 32], [0.68, 0.96, 40]] as const) b.around(n, 0, () => strut(b, r(t0) * k, z(0.102 + t0 * 0.258), r(t1) * k, z(0.102 + t1 * 0.258), 0.008 * k, RIB));
    for (const t of [0.34, 0.66]) hoop(b, IRON, r(t) * k, z(0.102 + t * 0.258), 0.01 * k, 0.003 * k, 72);
    // Neigung der Wand, damit Fenster und Luke flach anliegen
    const lean = Math.atan2(r(1) - r(0), 0.258);
    const stick = (a: number, t: number, draw: () => void) => b.at(new Matrix4().makeRotationZ(a).multiply(new Matrix4().makeTranslation(0, r(t) * k, z(0.102 + t * 0.258))).multiply(new Matrix4().makeRotationX(-lean)), draw);
    for (const a of [0, Math.PI]) stick(a, 0.34, () => {
      b.box(0, 0.002 * k, 0, 0.066 * k, 0.012 * k, 0.076 * k, IRON, 0.006 * k);
      b.box(0, 0.006 * k, 0, 0.044 * k, 0.012 * k, 0.054 * k, GLASS, 0.004 * k);
    });
    for (const a of [Q, -Q]) stick(a, 0.6, () => {
      b.box(0, 0.002 * k, 0, 0.13 * k, 0.012 * k, 0.12 * k, SHADE, 0.012 * k);
      for (const x of [-0.052, 0.052]) for (const y of [-0.045, 0, 0.045]) b.bolt(x * k, 0.009 * k, y * k, 0.005 * k);
      b.box(0, 0.011 * k, 0, 0.05 * k, 0.012 * k, 0.012 * k, STEEL, 0.004 * k);
    });
    // Lagedüsen
    for (const a of [0.8, 0.8 + Math.PI]) stick(a, 0.86, () => { for (const x of [-0.012, 0.012]) b.box(x * k, 0.004 * k, 0, 0.012 * k, 0.012 * k, 0.018 * k, VOID, 0.003 * k); });
    b.around(28, 0, () => b.bolt(0, (R + 0.004) * k, z(0.386), 0.0055 * k));
  };
  /** Hitzeschild: heller Rand, dunkle Kuppel. z0 = Rand, nach hinten gewölbt */
  const shieldAt = (b: Builder, k: number, z0: number): void => {
    const CHAR = tone(0x5a4838, 0.05, 0.86, 0, 0.3);
    b.turn([tone(0x8d7a60, 0.25, 0.6), [0, z0 + 0.004 * k], [(R - 0.034) * k, z0 + 0.004 * k], IRON, [(R - 0.03) * k, z0], [(R + 0.003) * k, z0 + 0.002 * k], [(R + 0.003) * k, z0 + 0.018 * k], CHAR, ...curve(12, (t) => [(R - 0.001) * Math.cos(t * Q) * k, z0 + (0.02 + 0.066 * Math.sin(t * Q)) * k] as const)], 72, 0.002 * k);
    for (const [f, q] of [[0.88, 0.05], [0.6, 0.073], [0.3, 0.083]] as const) hoop(b, tone(0x32291f, 0.05, 0.9), R * f * k, z0 + q * k, 0.004 * k, 0.003 * k, 56);
  };

  const nose: RocketShapes['nose'] = {
    'cap-2': (b) => cabin(b, 1, 0),
    // schlanker Kegel auf breitem Fuss, dazu vier zurückgelegte Antennen
    'sat-1': (b) => {
      const L = 0.62;
      const r = 0.115;
      b.turn([
        STEEL, [0, 0], [0.012, 0.004], [0.016, 0.016], BLACK, [0.02, 0.022], ...curve(8, (t) => [0.02 + (r - 0.02) * Math.sin(t * Q) ** 0.9, 0.022 + t * 0.2] as const),
        WHITE, [r, 0.225], [r, 0.36], DARK_IRON, [r + 0.004, 0.36], [r + 0.004, 0.378], SHADE, [r, 0.378], ...curve(6, (t) => [r + (R - r) * t, 0.38 + t * 0.17] as const),
        IRON, [R + 0.005, 0.56], [R + 0.005, 0.586], WHITE, [R, 0.586], ...jointOut(L)
      ], 72, 0.003);
      b.around(4, Q / 2, () => {
        rod(b, STEEL, [0, r - 0.002, 0.24], [0, r + 0.045, 0.53], 0.007);
        b.box(0, r + 0.004, 0.24, 0.02, 0.02, 0.03, IRON, 0.004);
      });
      studs(b, 0.573, 20, 0.006);
      b.decal('warn', 0.5, 0.3, 0.07, WHITE, r);
    },
    'sat-2': (b) => {
      fairing(b, 0.86, R, 0.42, 0.06);
      patch(b, -0.5, 0.5, 0.62, 0.74, BLACK);
      patch(b, Math.PI - 0.5, Math.PI + 0.5, 0.62, 0.74, BLACK);
      b.decal('star', Q, 0.6, 0.22, WHITE);
      b.decal('star', -Q, 0.6, 0.22, WHITE);
      b.decal('panel', Q + 0.85, 0.7, 0.13, WHITE);
    },
    // bauchig, weil die Kamera breiter ist als die Rakete
    'sat-3': (b) => {
      const wide = 0.272;
      fairing(b, 1.14, wide, 0.44, 0.16);
      for (const a of [Q, -Q]) {
        b.decal('navy', a, 0.7, 0.42, WHITE, wide);
        b.decal('panel', a + 0.8, 0.8, 0.15, WHITE, wide);
        b.decal('warn', a - 0.75, 0.56, 0.08, WHITE, wide);
      }
      for (const z of [0.5, 0.94]) hoop(b, SHADE, wide, z, 0.018, 0.004, 72);
    },
    'sat-4': (b) => {
      fairing(b, 0.8, 0.176, 0.4, 0.13);
      hoop(b, BLACK, 0.176, 0.56, 0.05, 0.002, 72);
      b.decal('panel', Q + 0.7, 0.5, 0.1, WHITE, 0.176);
      b.decal('star', Q, 0.47, 0.15, WHITE, 0.176);
      b.decal('star', -Q, 0.47, 0.15, WHITE, 0.176);
    },
    'sat-5': (b) => {
      fairing(b, 0.9, 0.225, 0.42, 0.14);
      for (const a of [Q, -Q]) b.decal('navy', a, 0.6, 0.3, WHITE, 0.225);
      patch(b, -0.35, 0.35, 0.52, 0.72, BLACK, 0.225);
      patch(b, Math.PI - 0.35, Math.PI + 0.35, 0.52, 0.72, BLACK, 0.225);
    },
    'sat-6': (b) => {
      const wide = 0.262;
      fairing(b, 1.2, wide, 0.46, 0.17);
      quarters(b, 0.86, 1.0, 0, wide);
      quarters(b, 0.72, 0.86, 1, wide);
      for (const a of [Q, -Q]) b.decal('navy', a, 0.6, 0.36, WHITE, wide);
      hoop(b, SHADE, wide, 0.5, 0.018, 0.004, 72);
    },
    'sat-7': (b) => {
      const wide = 0.232;
      fairing(b, 0.96, wide, 0.42, 0.14);
      for (const z of [0.52, 0.56]) hoop(b, BLACK, wide, z, 0.018, 0.002, 72);
      for (const a of [Q, -Q]) b.decal('star', a, 0.68, 0.18, WHITE, wide);
      b.decal('warn', Q - 0.75, 0.7, 0.08, WHITE, wide);
    },
    'moon-1': (b) => {
      const wide = 0.196;
      fairing(b, 0.8, wide, 0.42, 0.13);
      for (const z of [0.46, 0.6]) hoop(b, BLACK, wide, z, 0.03, 0.002, 72);
      for (const a of [Q, -Q]) b.decal('star', a, 0.53, 0.09, WHITE, wide);
      b.decal('panel', Q + 0.8, 0.56, 0.1, WHITE, wide);
    },
    // leerer Blechkegel: Spanten, zwei Nähte, sonst nichts
    'cone-1': (b, L = 0.6) => {
      const r = (t: number) => 0.016 + (R - 0.016) * t ** 0.94;
      const z = (t: number) => 0.012 + t * (L - 0.1);
      b.turn([STEEL, [0, 0], [0.012, 0.004], [0.016, 0.012], BLACK, ...curve(4, (t) => [r(t * 0.3), z(t * 0.3)] as const), WHITE, ...curve(9, (t) => [r(0.3 + t * 0.7), z(0.3 + t * 0.7)] as const),
        IRON, [R + 0.005, L - 0.086], [R + 0.005, L - 0.05], WHITE, [R, L - 0.05], ...jointOut(L)], 72, 0.003);
      for (const t of [0.48, 0.74]) hoop(b, SHADE, r(t), z(t), 0.014, 0.003, 60);
      for (const a of [0, Math.PI]) b.at(new Matrix4().makeRotationZ(a), () => strut(b, r(0.32) + 0.001, z(0.32), R + 0.001, z(0.98), 0.02, DARK_IRON));
      studs(b, L - 0.068, 24, 0.006);
    },
    // stumpfe Kapsel, Hitzeschild unten, auf einem kurzen Ring
    'cap-1': (b) => {
      capsule(b, 1, 0);
      b.turn([IRON, [0.17, 0.585], [R + 0.004, 0.6], [R + 0.004, 0.625], WHITE, [R, 0.63], [R, 0.78], ...jointOut(0.8)], 72, 0.003);
      quarters(b, 0.64, 0.76, 0);
      studs(b, 0.612, 20, 0.006);
    }
  };

  const body: RocketShapes['body'] = {
    // Fluchtturm: kleine Feststoffrakete auf einem roten Gitter, drei Düsen schräg nach aussen
    'tow-1': (b, L) => {
      const long = L * 0.5;
      b.turn([STEEL, [0, 0], [0.006, 0.002], [0.008, 0.05], IRON, [0.02, 0.056], BLACK, ...curve(5, (t) => [0.02 + 0.026 * Math.sin(t * Q), 0.056 + t * 0.04] as const), WHITE, [0.046, 0.1], [0.046, long - 0.05],
        TOWER, [0.049, long - 0.048], [0.049, long - 0.03], IRON, [0.04, long - 0.012], [0.028, long], [0, long]], 40, 0.002);
      for (const z of [0.12, long - 0.07]) hoop(b, SHADE, 0.046, z, 0.012, 0.003, 40);
      b.around(3, 0, () => b.at(new Matrix4().makeTranslation(0, 0.034, long - 0.024).multiply(new Matrix4().makeRotationX(-0.5)), () =>
        b.turn([DARK_IRON, [0, -0.012], [0.015, -0.01], [0.012, 0.006], ...curve(6, (t) => [0.012 + 0.018 * t ** 0.7, 0.008 + t * 0.05, heat(0.2 + t * 0.7)] as const), VOID, [0.026, 0.056], [0, 0.016]], 24, 0.001)));
      const foot = L - 0.012;
      const legs = 3;
      const at = (a: number, t: number) => { const q = 0.03 + (NECK - 0.012 - 0.03) * t; return [q * Math.cos(a), q * Math.sin(a), long + (foot - long) * t] as const; };
      for (let i = 0; i < legs; i++) {
        const [a, c] = [(i / legs) * 4 * Q + Q / 3, ((i + 1) / legs) * 4 * Q + Q / 3];
        rod(b, TOWER, at(a, 0), at(a, 1), 0.007);
        for (let j = 0; j < 4; j++) {
          rod(b, TOWER, at(a, j / 4), at(c, (j + 1) / 4), 0.0042);
          rod(b, TOWER, at(c, j / 4), at(a, (j + 1) / 4), 0.0042);
          if (j) rod(b, TOWER, at(a, j / 4), at(c, j / 4), 0.0045);
        }
      }
      hoop(b, IRON, NECK - 0.014, L - 0.01, 0.018, 0.012, 48);
    },
    // Dose mit gefaltetem Schirm: gesteppte Decke, Reissleine, roter Rand
    'chute-1': (b, L) => {
      b.turn([IRON, [0, 0], [NECK - 0.016, 0], [NECK - 0.002, 0.012], TOWER, [NECK, 0.014], [NECK, 0.034], WHITE, [NECK, 0.036], [NECK, L - 0.03], IRON, [NECK + 0.004, L - 0.028], [NECK + 0.004, L - 0.006], [NECK - 0.012, L], [0, L]], 56, 0.002);
      const n = Math.max(1, Math.round((L - 0.07) / 0.06));
      const step = (L - 0.07) / n;
      for (let i = 0; i < n; i++) b.around(14, (i % 2) * 0.224, () => b.box(0, NECK, 0.038 + (i + 0.5) * step, 0.03, 0.009, step - 0.008, SHADE, 0.004));
      b.around(4, Q / 2, () => b.box(0, NECK + 0.005, L / 2, 0.01, 0.01, L - 0.03, DARK_IRON, 0.003));
      b.around(12, 0, () => b.bolt(0, NECK + 0.005, L - 0.017, 0.0045));
    },
    'heat-1': (b) => shieldAt(b, 1, 0),
    // drei kleine Feststoffraketen in einem offenen Ring
    'retro-1': (b, L) => {
      b.turn([DARK_IRON, [0, 0.012], [0.1, 0.012], [0.108, 0.02], [0.1, 0.03], [0, 0.034]], 40, 0.002);
      b.around(3, 0, () => b.at(new Matrix4().makeTranslation(0, 0.052, 0.034), () => {
        b.turn([WHITE, [0, 0], ...curve(7, (t) => [0.044 * Math.sin(t * 0.8 * Math.PI), 0.03 - 0.032 * Math.cos(t * 0.8 * Math.PI)] as const), IRON, [0.014, 0.06], ...curve(6, (t) => [0.013 + 0.022 * t ** 0.65, 0.062 + t * 0.038, heat(0.2 + t * 0.7)] as const), VOID, [0.031, 0.098], [0, 0.066]], 30, 0.001);
        hoop(b, TOWER, 0.044, 0.028, 0.008, 0.002, 30);
      }));
      // Gitter bis zum Rumpf darunter
      const n = 9;
      const q = R - 0.012;
      const p = (i: number, z: number) => [q * Math.cos((i / n) * 4 * Q), q * Math.sin((i / n) * 4 * Q), z] as const;
      for (let i = 0; i < n; i++) for (const s of [-0.5, 0.5]) rod(b, TOWER, p(i, 0.004), p(i + s, L - 0.006), 0.007);
      for (const z of [0.004, L - 0.006]) hoop(b, IRON, q - 0.006, z, 0.014, 0.012, 60);
      b.around(3, Q / 2, () => rod(b, IRON, [0, 0.1, 0.02], [0, q, 0.008], 0.007));
    },
    'tank-1': (b, L, at) => {
      b.turn([WHITE, ...JOINT_IN, [R, 0.03], SHADE, [R + 0.003, 0.03], [R + 0.003, 0.05], WHITE, [R, 0.05], [R, at(0.34)], SHADE, [R + 0.003, at(0.34)], [R + 0.003, at(0.34) + 0.02], WHITE, [R, at(0.34) + 0.02],
        [R, L - 0.05], SHADE, [R + 0.003, L - 0.05], [R + 0.003, L - 0.03], WHITE, [R, L - 0.03], ...jointOut(L)], 72, 0.002);
      quarters(b, 0.052, at(0.34) - 0.002, 0);
      quarters(b, at(0.34) + 0.022, L - 0.052, 1);
      studs(b, 0.04, 28, 0.0055);
      studs(b, L - 0.04, 28, 0.0055);
      // Leitung vom oberen Tank am unteren vorbei
      b.at(new Matrix4().makeRotationZ(-Q), () => {
        b.box(0, R + 0.01, (at(0.3) + L) / 2, 0.034, 0.03, L - at(0.3) - 0.02, SHADE, 0.012);
        for (const z of [at(0.36), L - 0.08]) b.box(0, R + 0.01, z, 0.05, 0.036, 0.018, IRON, 0.004);
      });
    },
    'tank-2': (b, L, at) => {
      const [m, n] = [at(0.5), at(0.62)];
      b.turn([WHITE, ...JOINT_IN, [R, 0.03], SHADE, [R + 0.003, 0.03], [R + 0.003, 0.05], WHITE, [R, 0.05], [R, m], SHADE, [R - 0.004, m + 0.004], [R - 0.004, n - 0.004], WHITE, [R, n],
        [R, L - 0.05], SHADE, [R + 0.003, L - 0.05], [R + 0.003, L - 0.03], WHITE, [R, L - 0.03], ...jointOut(L)], 72, 0.002);
      ribs(b, m + 0.006, n - 0.006, 60, SHADE, R - 0.004);
      hoop(b, SHADE, R, m, 0.012, 0.004, 72);
      hoop(b, SHADE, R, n, 0.012, 0.004, 72);
      quarters(b, n + 0.008, L - 0.052, 1);
      for (const a of [Q, -Q]) b.decal('navy', a, at(0.27), Math.min(0.4, m - 0.08), WHITE);
      for (const a of [0, Math.PI]) b.decal('lines', a + 0.3, at(0.28), 0.16, WHITE);
      b.at(new Matrix4().makeRotationZ(-Q), () => {
        b.box(0, R + 0.012, (at(0.44) + L) / 2, 0.042, 0.036, L - at(0.44) - 0.02, SHADE, 0.014);
        for (const z of [at(0.46), at(0.8), L - 0.08]) b.box(0, R + 0.012, z, 0.058, 0.042, 0.02, IRON, 0.004);
      });
    },
    // langer Tank: gerippte Nahtstelle, Spanten in gleichem Abstand, Leitung über die ganze Länge
    'tank-4': (b, L, at) => {
      const [m, n] = [at(0.42), at(0.49)];
      b.turn([WHITE, ...JOINT_IN, [R, 0.03], SHADE, [R + 0.003, 0.03], [R + 0.003, 0.05], WHITE, [R, 0.05], [R, m], SHADE, [R - 0.004, m + 0.004], [R - 0.004, n - 0.004], WHITE, [R, n],
        [R, L - 0.05], SHADE, [R + 0.003, L - 0.05], [R + 0.003, L - 0.03], WHITE, [R, L - 0.03], ...jointOut(L)], 72, 0.002);
      ribs(b, m + 0.006, n - 0.006, 60, SHADE, R - 0.004);
      for (const z of [at(0.14), at(0.28), m, n, at(0.66), at(0.83)]) hoop(b, SHADE, R, z, 0.012, 0.004, 72);
      quarters(b, 0.052, at(0.14) - 0.008, 0);
      quarters(b, at(0.83) + 0.008, L - 0.052, 1);
      for (const a of [Q, -Q]) b.decal('navy', a, at(0.285), 0.4, WHITE);
      for (const a of [0, Math.PI]) b.decal('star', a, at(0.58), 0.2, WHITE);
      b.at(new Matrix4().makeRotationZ(-Q), () => {
        b.box(0, R + 0.012, (at(0.36) + L) / 2, 0.042, 0.036, L - at(0.36) - 0.02, SHADE, 0.014);
        for (const z of [at(0.38), at(0.6), at(0.78), L - 0.08]) b.box(0, R + 0.012, z, 0.058, 0.042, 0.02, IRON, 0.004);
      });
    },
    // ein Stück Startturm, rot gestrichen
    'truss-3': (b, L) => lattice(b, L, paint(0x8a3f2a, 0.5, 0.35), 0.03, 0.017),
    // drei schwere Räder hinter runden Fenstern
    'gyro-2': (b, L) => {
      const wheel = { ...tone(0xa58a55, 1, 0.3), bare: true as const };
      b.turn([IRON, ...JOINT_IN, [R + 0.004, 0.005], [R + 0.004, 0.022], WHITE, [R, 0.024], [R, L - 0.024], IRON, [R + 0.004, L - 0.022], [R + 0.004, L - 0.005], ...jointOut(L)], 72, 0.002);
      b.around(6, Q / 2, (i) => {
        if (i % 2) {
          b.box(0, R + 0.002, L / 2, 0.09, 0.014, 0.11, BLACK, 0.006);
          for (const x of [-0.034, 0.034]) for (const z of [-0.044, 0.044]) b.bolt(x, R + 0.009, L / 2 + z, 0.0045);
          return;
        }
        b.at(new Matrix4().makeRotationX(Q).setPosition(0, R, L / 2), () => {
          b.turn([IRON, [0.092, 0.03], [0.092, -0.014], [0.078, -0.014], DARK_IRON, [0.076, -0.004], [0, -0.004]], 40, 0.002);
          b.turn([wheel, [0.07, -0.004], [0.07, -0.012], [0.05, -0.014], STEEL, [0.048, -0.008], [0.02, -0.008], wheel, [0.018, -0.02], [0, -0.02]], 40, 0.002);
        });
      });
    },
    // offener Ring: Der Strahl der oberen Stufe schlägt seitlich hinaus
    'ring-2': (b, L) => {
      const bar = { ...tone(0x6d7377, 1, 0.4), bare: true as const };
      b.turn([VOID, [0, 0.016], [R - 0.03, 0.016], IRON, [R - 0.03, 0.002], [R - 0.012, -0.004], [R, 0.003], WHITE, [R + 0.006, 0.006], [R + 0.006, 0.03], IRON, [R - 0.03, 0.03], [R - 0.03, 0.02], VOID, [0, 0.02]], 72, 0.002);
      b.turn([heat(0.7), [0, L - 0.05], [R - 0.04, L - 0.036], IRON, [R - 0.03, L - 0.036], WHITE, [R + 0.006, L - 0.036], [R + 0.006, L - 0.008], IRON, ...jointOut(L)], 72, 0.002);
      const n = 12;
      const r = R - 0.012;
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
        const [p, q] = [(i / n) * 4 * Q, ((i + s * 0.5) / n) * 4 * Q];
        rod(b, bar, [r * Math.cos(p), r * Math.sin(p), 0.024], [r * Math.cos(q), r * Math.sin(q), L - 0.032], 0.013);
      }
      studs(b, 0.018, 32, 0.0055);
    },
    // hauchdünner Stahl: die Haut wirft leichte Kissen zwischen den Schweissnähten
    'tank-3': (b, L) => {
      const n = Math.max(3, Math.round(L / 0.12));
      const seam = { ...tone(0x7d8284, 1, 0.42), bare: true as const };
      b.turn([BARE, ...JOINT_IN, ...Array.from({ length: n }, (_, i) => {
        const z = (t: number) => 0.012 + ((L - 0.024) * (i + t)) / n;
        return [seam, [R - 0.0006, z(0)] as const, BARE, ...curve(4, (t) => [R - 0.0006 + 0.0026 * Math.sin((0.08 + t * 0.84) * Math.PI), z(0.06 + t * 0.86)] as const)];
      }).flat(), ...jointOut(L)], 88, 0.001);
      for (const a of [Q, -Q]) b.decal('star', a, L / 2, Math.min(0.26, L * 0.4), BARE);
      b.at(new Matrix4().makeRotationZ(-Q), () => b.box(0, R + 0.01, L / 2, 0.05, 0.032, L - 0.05, SHADE, 0.012));
    },
    'comp-1': (b, L) => {
      b.turn([IRON, ...JOINT_IN, [R + 0.004, 0.005], [R + 0.004, 0.018], BLACK, [R, 0.02], [R, L - 0.02], IRON, [R + 0.004, L - 0.018], [R + 0.004, L - 0.005], ...jointOut(L)], 72, 0.002);
      b.around(6, 0.2, (i) => {
        b.box(0, R + 0.001, L / 2, 0.1, 0.012, 0.064, i % 2 ? SHADE : WHITE, 0.004);
        for (const x of [-0.04, 0.04]) for (const z of [-0.022, 0.022]) b.bolt(x, R + 0.007, L / 2 + z, 0.0045);
      });
      b.around(3, 0.72, () => b.box(0, R + 0.004, L / 2, 0.022, 0.02, 0.05, STEEL, 0.004));
    },
    // Zwischenring: Wellblech, vorne zu, mit kleinen Bremsraketen
    'ring-1': (b, L) => {
      b.turn([VOID, [0, 0.014], [R - 0.03, 0.014], IRON, [R - 0.03, 0.002], [R - 0.012, -0.004], [R, 0.003], [R + 0.006, 0.006], [R + 0.006, 0.026], SHADE, [R - 0.003, 0.028], [R - 0.003, L - 0.026], IRON, [R + 0.004, L - 0.024], [R + 0.004, L - 0.006], ...jointOut(L)], 72, 0.002);
      ribs(b, 0.03, L - 0.028, 48, SHADE, R - 0.003);
      b.around(4, Q / 2, () => {
        b.box(0, R + 0.012, L / 2, 0.034, 0.034, 0.1, BLACK, 0.012);
        b.at(new Matrix4().makeTranslation(0, R + 0.016, L / 2 - 0.05), () => b.turn([DARK_IRON, [0, 0.004], [0.007, 0.002], [0.011, -0.012]], 14, 0));
      });
      studs(b, 0.016, 32, 0.0055);
    }
  };

  /** Düse mit Hals bei z0 und Rand bei z1 */
  const bell = (b: Builder, z0: number, z1: number, throat: number, exit: number, seg = 48, dark = false): void => {
    const r = (t: number) => throat + (exit - throat) * t ** 0.62;
    const long = z1 - z0;
    b.turn([DARK_IRON, [0, z0 - throat * 1.7], [throat * 1.5, z0 - throat * 1.6], [throat * 1.5, z0 - throat * 0.9], [throat, z0],
      ...curve(14, (t) => [r(t), z0 + t * long, dark ? tone(0x3f3d3c, 1, 0.42) : heat(0.05 + t * 0.95)] as const),
      STEEL, [exit + 0.003, z1 - 0.005], [exit + 0.003, z1], [exit - 0.005, z1],
      tone(0x3a3431, 0.9, 0.55, 0, -0.45), ...curve(7, (t) => [r(1 - t) - 0.005, z1 - t * long * 0.96] as const), VOID, [0, z0 + long * 0.05]], seg, 0.002);
  };
  /** Heck: Mantel und Hitzeschild, aus dem die Düsen schauen */
  const tail = (b: Builder, skirt: number, flare: number, shield = SOOT): void => {
    const r = R + flare;
    b.turn([BLACK, ...JOINT_IN, [R, 0.02], ...curve(4, (t) => [R + flare * t, 0.02 + t * (skirt - 0.05)] as const), IRON, [r + 0.004, skirt - 0.03], [r + 0.004, skirt], [r - 0.012, skirt],
      shield, [r - 0.014, skirt - 0.012], [0, skirt - 0.018]], 72, 0.003);
    b.around(36, 0, () => strut(b, R + 0.002, 0.03, r + 0.002, skirt - 0.034, 0.011, BLACK));
  };
  const pipe = (b: Builder, r: number, z0: number, z1: number, w = 0.016): void => b.turn([STEEL, [w * 0.7, z0], [w, z0 + 0.01], [w, z1 - 0.02], [w * 1.3, z1], SOOT, [w * 0.9, z1], [0, z1 - 0.02]], 16, 0.001, r);

  const engine: RocketShapes['engine'] = {
    'bell-1': (b) => {
      tail(b, 0.17, 0);
      bell(b, 0.215, 0.5, 0.046, 0.142, 64);
      for (const t of [0.35, 0.6, 0.85]) hoop(b, IRON, 0.046 + 0.096 * t ** 0.62, 0.215 + t * 0.285, 0.008, 0.005, 48);
      // zwei kleine Steuerdüsen und der Auspuff der Pumpe
      for (const s of [-1, 1]) b.at(new Matrix4().makeTranslation(s * 0.18, 0, 0), () => bell(b, 0.185, 0.27, 0.011, 0.028, 24));
      b.at(new Matrix4().makeTranslation(0, 0.176, 0), () => pipe(b, 0, 0.14, 0.28, 0.02));
      b.around(4, Q / 2, () => strut(b, 0.15, 0.155, 0.075, 0.26, 0.013, STEEL));
    },
    'bell-2': (b) => {
      tail(b, 0.2, 0.024);
      b.around(4, Q / 2, () => b.at(new Matrix4().makeTranslation(0, 0.118, 0), () => {
        bell(b, 0.25, 0.56, 0.032, 0.098, 48);
        for (const t of [0.4, 0.75]) hoop(b, IRON, 0.032 + 0.066 * t ** 0.62, 0.25 + t * 0.31, 0.008, 0.004, 36);
      }));
      b.around(4, 0, () => b.at(new Matrix4().makeTranslation(0, 0.186, 0), () => pipe(b, 0, 0.17, 0.3, 0.017)));
      b.turn([IRON, [0, 0.18], [0.05, 0.18], [0.05, 0.23], [0.03, 0.26], [0, 0.26]], 24, 0.003);
    },
    'bell-3': (b) => {
      tail(b, 0.24, 0.012, tone(0x23282b, 0.5, 0.6));
      const small = (): void => { bell(b, 0.275, 0.5, 0.018, 0.058, 36); hoop(b, IRON, 0.05, 0.42, 0.006, 0.003, 30); };
      small();
      b.around(8, Q / 4, () => b.at(new Matrix4().makeTranslation(0, 0.166, 0), small));
    },
    'bell-6': (b) => {
      tail(b, 0.19, 0.01);
      for (const s of [-1, 1]) {
        b.at(new Matrix4().makeTranslation(s * 0.109, 0, 0), () => {
          bell(b, 0.235, 0.54, 0.034, 0.103, 56);
          for (const t of [0.35, 0.65, 0.9]) hoop(b, IRON, 0.034 + 0.069 * t ** 0.62, 0.235 + t * 0.305, 0.008, 0.004, 40);
        });
        // Auspuff der Pumpe und kleine Steuerdüse
        b.at(new Matrix4().makeTranslation(0, s * 0.15, 0), () => (s > 0 ? pipe(b, 0, 0.16, 0.3, 0.022) : bell(b, 0.2, 0.28, 0.011, 0.028, 24)));
      }
      b.box(0, 0, 0.2, 0.1, 0.05, 0.05, IRON, 0.008);
    },
    // kleiner Antrieb unter einem runden Tankboden, mit vier Kugeltanks
    'bell-7': (b) => {
      b.turn([WHITE, ...JOINT_IN, [R, 0.022], IRON, [R, 0.022], [R - 0.012, 0.03], SHADE, ...curve(8, (t) => [(R - 0.014) * Math.cos(t * 1.4), 0.03 + 0.06 * Math.sin(t * 1.4)] as const), [0, 0.09]], 64, 0.002);
      b.around(4, 0, () => b.at(new Matrix4().makeTranslation(0, 0.122, 0.098), () => b.turn([FOIL, ...curve(8, (t) => [0.042 * Math.sin(t * Math.PI), -0.042 * Math.cos(t * Math.PI)] as const)], 24, 0)));
      b.around(4, Q / 2, () => strut(b, 0.12, 0.066, 0.03, 0.15, 0.009, STEEL));
      bell(b, 0.165, 0.34, 0.014, 0.078, 48, true);
      hoop(b, IRON, 0.014 + 0.064 * 0.4 ** 0.62, 0.165 + 0.07, 0.008, 0.004, 36);
    },
    // Feststoffstufe: gewickelte Hülle in drei Schüssen, hinten eine kurze Düse
    'can-1': (b) => {
      const CASE = paint(0x6a6e60, 0.62, 0.4);
      const long = 1.06;
      b.turn([IRON, ...JOINT_IN, [R + 0.005, 0.006], [R + 0.005, 0.034], CASE, [R, 0.036], [R, long - 0.05], IRON, [R + 0.005, long - 0.048], [R + 0.005, long], [R - 0.012, long + 0.004],
        DARK_IRON, ...curve(6, (t) => [(R - 0.014) * Math.cos(t * 1.1), long + 0.004 + 0.05 * Math.sin(t * 1.1)] as const), [0.07, long + 0.054], SOOT, [0, long + 0.05]], 72, 0.002);
      for (const z of [0.36, 0.7]) { hoop(b, IRON, R, z, 0.034, 0.005, 72); studs(b, z, 36, 0.005); }
      patch(b, 0, 4 * Q, 0.4, 0.44, BLACK);
      for (const a of [Q, -Q]) b.decal('navy', a, 0.54, 0.26, CASE);
      b.at(new Matrix4().makeRotationZ(-Q / 3), () => b.box(0, R + 0.006, long / 2, 0.036, 0.02, long - 0.1, BLACK, 0.006));
      bell(b, 1.13, 1.3, 0.055, 0.14, 64);
      // vier Stellmotoren für die Düse
      b.around(4, Q / 2, () => { strut(b, 0.17, long + 0.02, 0.105, 1.2, 0.014, STEEL); b.box(0, 0.165, long + 0.035, 0.034, 0.034, 0.05, BLACK, 0.006); });
      studs(b, 0.02, 32, 0.0055);
    },
    // obere Feststoffstufe: Hülle aus gewickeltem Glasfaden, lange dunkle Düse
    'can-2': (b) => {
      const WOUND = paint(0x7d6a48, 0.5, 0.35);
      const LINE = tone(0x6a5839, 0.1, 0.55);
      const long = 0.49;
      b.turn([IRON, ...JOINT_IN, [R + 0.004, 0.005], [R + 0.004, 0.028], WOUND, [R, 0.03], ...Array.from({ length: 9 }, (_, i) => [LINE, [R, 0.07 + i * 0.042] as const, [R, 0.076 + i * 0.042] as const, WOUND, [R, 0.077 + i * 0.042] as const]).flat(), [R, long - 0.03],
        IRON, [R + 0.004, long - 0.028], [R + 0.004, long], WOUND, ...curve(7, (t) => [(R - 0.006) * Math.cos(t * 1.25), long + 0.002 + 0.055 * Math.sin(t * 1.25)] as const), DARK_IRON, [0.05, long + 0.057], [0, long + 0.05]], 72, 0.002);
      b.at(new Matrix4().makeRotationZ(-Q / 3), () => b.box(0, R + 0.005, long / 2, 0.03, 0.016, long - 0.07, BLACK, 0.005));
      bell(b, 0.565, 0.74, 0.03, 0.128, 64, true);
      studs(b, 0.017, 28, 0.005);
    },
    // Oberstufe: Tankboden, Schubgerüst, lange Düse aus dunklem Metall
    'bell-4': (b) => {
      b.turn([WHITE, ...JOINT_IN, [R, 0.025], IRON, [R, 0.025], [R - 0.012, 0.035], SHADE, ...curve(8, (t) => [(R - 0.014) * Math.cos(t * 1.36), 0.034 + 0.09 * Math.sin(t * 1.36)] as const), [0, 0.124]], 64, 0.002);
      b.around(4, Q / 2, () => { strut(b, 0.19, 0.05, 0.05, 0.175, 0.013, STEEL); b.box(0, 0.12, 0.13, 0.05, 0.05, 0.06, BLACK, 0.012); });
      bell(b, 0.2, 0.5, 0.028, 0.158, 64, true);
      for (const t of [0.18, 0.42]) hoop(b, IRON, 0.028 + 0.13 * t ** 0.62, 0.2 + t * 0.3, 0.01, 0.005, 48);
      for (const s of [-1, 1]) b.at(new Matrix4().makeTranslation(s * 0.13, 0, 0.115), () => b.turn([FOIL, ...curve(8, (t) => [0.05 * Math.sin(t * Math.PI), -0.05 * Math.cos(t * Math.PI)] as const)], 24, 0));
    },
    // Wasserstoff: silberne Düse aus lauter Röhrchen, weiss isolierte Leitungen
    'bell-5': (b) => {
      b.turn([SHADE, ...JOINT_IN, [R, 0.025], IRON, [R, 0.025], [R - 0.012, 0.035], FOIL, ...curve(8, (t) => [(R - 0.014) * Math.cos(t * 1.36), 0.034 + 0.1 * Math.sin(t * 1.36)] as const), [0, 0.134]], 64, 0.002);
      b.around(3, 0, () => { strut(b, 0.19, 0.05, 0.05, 0.2, 0.015, STEEL); b.box(0, 0.11, 0.15, 0.04, 0.05, 0.08, WHITE, 0.014); });
      const [z0, z1] = [0.23, 0.6];
      const r = (t: number) => 0.03 + 0.155 * t ** 0.58;
      bell(b, z0, z1, 0.03, 0.182, 64);
      b.around(48, 0, () => {
        for (let i = 0; i < 5; i++) {
          const [s, e] = [0.08 + i * 0.18, 0.08 + (i + 1) * 0.18];
          strut(b, r(s) + 0.001, z0 + s * (z1 - z0), r(e) + 0.001, z0 + e * (z1 - z0), 0.0065, STEEL);
        }
      });
      for (const t of [0.3, 0.62, 0.9]) hoop(b, IRON, r(t) + 0.003, z0 + t * (z1 - z0), 0.012, 0.005, 48);
    }
  };

  const fins: RocketShapes['fins'] = {
    'strap-1': { pod: [R + 0.13, 0.39], blade: (b) => strapOn(b, 0.09, 0.8, 0xa9aaa3, 0x202427) },
    'strap-2': { pod: [R + 0.185, 0.94], blade: (b) => strapOn(b, 0.145, 1.9, 0xa9aaa3, 0x202427) },
    'strap-3': { pod: [R + 0.1, 0.23], blade: (b) => strapOn(b, 0.06, 0.48, 0xa9aaa3, 0x202427) },
    // Landebeine: schwarze Schalen, die am Rumpf anliegen; am Gelenk unten klappen sie heraus
    'leg-1': {
      hinge: [R + 0.03, 0.02],
      flap: true,
      swing: { shut: -Math.PI / 2, open: 0.78, strut: [R + 0.012, -0.78], out: 0.6 },
      fixed: (b, _y, ring) => {
        hoop(b, SHADE, R, 0.02, 0.07, 0.008, 72);
        ring(() => {
          for (const x of [-0.052, 0.052]) b.box(x, R + 0.024, 0.02, 0.018, 0.05, 0.09, IRON, 0.005);
          b.box(0, R + 0.012, -0.78, 0.05, 0.026, 0.06, IRON, 0.005);
          b.box(0, R + 0.004, -0.4, 0.03, 0.01, 0.76, SHADE, 0.003);
        });
      },
      blade: (b) => {
        const y0 = R + 0.03;
        // Schale: unten breit, zum Fuss hin schmal, aussen gewölbt
        b.fin([[y0 - 0.02, -0.02, 0.03, 0.084], [y0 + 0.12, -0.014, 0.042, 0.098], [y0 + 0.55, -0.01, 0.036, 0.062], [y0 + 0.95, -0.006, 0.022, 0.034]], BLACK, 0.3, 0.3);
        b.box(0, y0 + 0.44, -0.012, 0.024, 0.82, 0.018, IRON, 0.005);
        b.box(0, y0, 0.004, 0.084, 0.03, 0.03, IRON, 0.006);
        b.box(0, y0 + 0.6, -0.014, 0.05, 0.05, 0.03, IRON, 0.006);
        // Fuss: Teller auf einer Gabel
        b.at(new Matrix4().makeRotationX(-0.78).setPosition(0, y0 + 0.98, 0.012), () => {
          b.box(0, 0, 0, 0.1, 0.1, 0.022, IRON, 0.008);
          b.box(0, 0, 0.014, 0.12, 0.12, 0.01, STEEL, 0.004);
        });
      }
    },
    // grosse Stahlflossen mit Rippen und Beschlägen
    'vane-2': {
      fixed: (b) => { for (const z of [-0.24, 0.02, 0.26]) hoop(b, SHADE, R, z, 0.034, 0.006, 72); },
      blade: (b, y) => {
        b.fin([[R - 0.004, -0.3, 0.3, 0.044], [R + 0.05, -0.25, 0.3, 0.036], [y(0.24), -0.05, 0.31, 0.024], [y(0.44), 0.14, 0.315, 0.012]], WHITE, 0.05, 0.02);
        b.box(0, R + 0.008, 0.01, 0.07, 0.024, 0.54, IRON, 0.008);
        for (const z of [-0.2, -0.04, 0.12, 0.26]) for (const x of [-0.026, 0.026]) b.bolt(x, R + 0.021, z, 0.006);
      }
    },
    'vane-1': {
      fixed: (b) => {
        hoop(b, SHADE, R, -0.12, 0.03, 0.005, 72);
        hoop(b, SHADE, R, 0.14, 0.03, 0.005, 72);
      },
      blade: (b, y) => {
        b.fin([[R - 0.004, -0.17, 0.19, 0.032], [R + 0.05, -0.12, 0.19, 0.026], [y(0.3), 0.05, 0.2, 0.012]], BLACK, 0.05, 0.02);
        b.box(0, R + 0.006, 0.01, 0.05, 0.018, 0.3, IRON, 0.006);
      }
    }
  };

  const panelOf = (b: Builder, x: number, y: number, z: number, w: number, h: number): void => {
    b.box(x, y, z, w, 0.03, h, tone(0x8d9194, 0.8, 0.4), 0.008);
    const n = Math.max(1, Math.round(w / 0.42));
    const m = Math.max(1, Math.round(h / 0.42));
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) for (const s of [-1, 1]) {
      b.box(x - w / 2 + ((i + 0.5) * w) / n, y + s * 0.016, z - h / 2 + ((j + 0.5) * h) / m, w / n - 0.03, 0.006, h / m - 0.03, CELL, 0.002);
    }
  };
  /** zwei Flügel mit Solarzellen links und rechts: ab Abstand from, je lang × breit */
  const wings = (b: Builder, from: number, z: number, long: number, wide: number): void => {
    for (const s of [-1, 1]) {
      rod(b, STEEL, [s * (from - 0.25), 0, z], [s * (from + 0.1), 0, z], 0.035);
      panelOf(b, s * (from + 0.1 + long / 2), 0, z, long, wide);
    }
  };
  /** Schüssel, die nach oben (+Y) schaut */
  const dish = (b: Builder, y: number, z: number, r: number, tilt = 0): void => b.at(new Matrix4().makeRotationX(Q + tilt).setPosition(0, y, z), () => {
    b.turn([WHITE, ...curve(10, (t) => [r * t, -0.262 - r * 0.36 * t * t] as const), SHADE, ...curve(10, (t) => [r * (1 - t) + 0.05 * t, -0.25 - r * 0.36 * (1 - t) ** 2] as const), [0.05, 0]], 40, 0);
    b.around(3, 0, () => rod(b, STEEL, [0, r * 0.8, -0.25 - r * 0.24], [0, 0.04, -0.25 - r * 0.95], 0.015));
    b.turn([IRON, [0, -0.25 - r * 1.04], [0.07, -0.25 - r * 1.0], [0.07, -0.25 - r * 0.9], [0, -0.25 - r * 0.88]], 16, 0.004);
  });
  const sats: RocketShapes['sats'] = {
    // blanke Kugel mit vier Antennen
    'sat-1': (b, cells) => {
      if (cells) wings(b, 0.6, 0, 0.5 * cells, 0.5);
      b.turn([BARE, ...curve(20, (t) => [0.42 * Math.sin(t * Math.PI), -0.42 * Math.cos(t * Math.PI)] as const)], 56, 0);
      hoop(b, IRON, 0.42, 0, 0.03, 0.02, 56);
      b.around(20, 0, () => b.bolt(0, 0.44, 0, 0.012));
      b.around(4, Q / 2, () => { b.box(0, 0.4, 0.06, 0.07, 0.06, 0.09, IRON, 0.012); rod(b, STEEL, [0, 0.42, 0.06], [0, 1.15, 1.9], 0.022); });
      b.around(6, 0, () => b.at(new Matrix4().makeRotationX(-0.55), () => b.box(0, 0.418, 0, 0.16, 0.02, 0.16, CELL, 0.004)));
    },
    // Trommel mit Solarzellen rundherum, unten die Kameras
    'sat-2': (b, cells) => {
      if (cells) wings(b, 1.15, 0, 0.9 * cells, 0.9);
      b.turn([IRON, [0, -0.55], [0.9, -0.55], [0.95, -0.5], [0.95, -0.46], CELL, [0.95, -0.46], [0.95, 0.4], IRON, [0.95, 0.4], [0.95, 0.46], [0.88, 0.52], FOIL, [0.88, 0.52], [0, 0.55]], 18, 0.006);
      b.around(18, Math.PI / 18, () => { for (let i = 0; i < 4; i++) b.box(0, 0.942, -0.36 + i * 0.21, 0.29, 0.01, 0.185, CELL, 0.003); });
      for (const x of [-0.36, 0.36]) b.at(new Matrix4().makeTranslation(x, 0, 0.55), () => {
        b.turn([BLACK, [0.17, 0], [0.17, 0.2], [0.14, 0.22], VOID, [0.13, 0.2], GLASS, [0.11, 0.12], [0, 0.1]], 28, 0.004);
      });
      b.around(4, Q / 2, () => rod(b, STEEL, [0, 0.9, 0.45], [0, 1.5, 1.1], 0.022));
      rod(b, STEEL, [0, 0, -0.55], [0, 0, -1.15], 0.03);
    },
    // lange Röhre mit Teleskop, Filmkapsel und zwei Flügeln
    'sat-3': (b, cells) => {
      b.turn([BLACK, [0, -2.1], [0.62, -2.1], WHITE, [0.7, -2.02], [0.7, -0.6], FOIL, [0.74, -0.58], [0.74, 0.7], WHITE, [0.7, 0.72], [0.7, 1.3], BLACK, [0.78, 1.32], [0.78, 2.1], [0.72, 2.1], VOID, [0.7, 2.0], [0.7, 1.5], GLASS, [0.66, 1.42], [0, 1.36]], 48, 0.012);
      // Filmkapsel vorn
      b.turn([FOIL, [0, -2.72], ...curve(8, (t) => [0.46 * Math.sin(t * Q), -2.66 + 0.3 * (1 - Math.cos(t * Q))] as const), IRON, [0.5, -2.3], [0.5, -2.12], [0, -2.1]], 36, 0.008);
      for (const s of [-1, 1]) {
        rod(b, STEEL, [s * 0.7, 0, 0], [s * 1.25, 0, 0], 0.06);
        for (let i = 0; i < 2 + cells; i++) panelOf(b, s * (2.05 + i * 1.68), 0, 0, 1.6, 1.5);
      }
      b.at(new Matrix4().makeRotationX(Q).setPosition(0, 0.72, -1.2), () => b.turn([SHADE, [0.04, 0], [0.04, -0.3], WHITE, ...curve(8, (t) => [0.42 * t, -0.3 - 0.16 * t * t] as const), SHADE, ...curve(8, (t) => [0.42 * (1 - t), -0.31 - 0.16 * (1 - t) ** 2] as const)], 32, 0));
    },
    // Achteck mit vier Flügeln wie ein Windrad und einem langen Ausleger
    'sat-4': (b, cells) => {
      b.turn([IRON, [0, -0.34], [0.5, -0.34], CELL, [0.54, -0.32], [0.54, 0.3], IRON, [0.54, 0.32], FOIL, [0.5, 0.34], [0, 0.34]], 8, 0.006);
      const long = 1.6 + cells * 0.7;
      b.around(4, 0, () => b.at(new Matrix4().makeRotationZ(Q), () => {
        rod(b, STEEL, [0.5, 0, 0], [0.8, 0, 0], 0.03);
        panelOf(b, 0.8 + long / 2, 0, 0, long, 0.5);
      }));
      rod(b, STEEL, [0, 0, -0.34], [0, 0, -2.6], 0.022);
      b.turn([BARE, [0, -2.78], [0.09, -2.74], [0.09, -2.6], [0, -2.56]], 20, 0.006);
      b.around(4, Q / 2, () => rod(b, STEEL, [0, 0.4, 0.34], [0, 0.62, 0.62], 0.014));
    },
    // Trommel voller Solarzellen, oben die grosse Schüssel zur Flotte
    'sat-5': (b, cells) => {
      if (cells) wings(b, 1.05, 0.1, 1.1 * cells, 0.9);
      b.turn([IRON, [0, -0.75], [0.8, -0.75], CELL, [0.84, -0.72], [0.84, 0.7], IRON, [0.84, 0.74], FOIL, [0.78, 0.78], [0, 0.8]], 20, 0.006);
      b.around(20, Math.PI / 20, () => { for (let i = 0; i < 6; i++) b.box(0, 0.832, -0.6 + i * 0.235, 0.235, 0.01, 0.21, CELL, 0.003); });
      hoop(b, FOIL, 0.84, 0, 0.09, 0.012, 40);
      b.at(new Matrix4().makeTranslation(0, 0, -0.75), () => b.at(new Matrix4().makeRotationX(-Q), () => dish(b, 0, 0, 0.78, 0.35)));
      for (const x of [-0.42, 0.42]) b.at(new Matrix4().makeTranslation(x, 0, 0.78), () => b.turn([SHADE, [0.05, 0], [0.06, 0.1], [0.17, 0.42], VOID, [0.155, 0.42], [0.04, 0.12], [0, 0.12]], 24, 0.004));
    },
    // Teleskop unter einer schrägen Blende, vier Flügel im Kreuz
    'sat-6': (b, cells) => {
      b.turn([IRON, [0, -1.1], [0.78, -1.1], CELL, [0.82, -1.06], [0.82, 0.3], IRON, [0.82, 0.34], WHITE, [0.6, 0.42], [0.6, 1.0], BLACK, [0.66, 1.02], [0.72, 1.9], VOID, [0.68, 1.9], [0.56, 1.1], GLASS, [0.5, 1.02], [0, 0.94]], 40, 0.01);
      b.around(16, Math.PI / 16, () => { for (let i = 0; i < 5; i++) b.box(0, 0.814, -0.92 + i * 0.255, 0.29, 0.01, 0.23, CELL, 0.003); });
      const long = 1.7 + cells * 0.8;
      b.around(4, Q / 2, () => b.at(new Matrix4().makeRotationZ(Q), () => {
        rod(b, STEEL, [0.78, 0, -0.5], [1.05, 0, -0.5], 0.04);
        panelOf(b, 1.05 + long / 2, 0, -0.5, long, 0.95);
      }));
      dish(b, 0.72, 0.66, 0.36);
    },
    // Kasten voller Antennen: Spiralen vorn, lange Peitschen rundherum
    'sat-7': (b, cells) => {
      b.box(0, 0, 0, 1.5, 1.0, 1.9, FOIL, 0.03);
      b.box(0, 0, -0.98, 1.3, 0.84, 0.08, IRON, 0.02);
      wings(b, 0.98, 0.1, 1.5 + cells * 0.9, 1.1);
      for (const x of [-0.42, 0, 0.42]) for (const y of [-0.25, 0.25]) b.at(new Matrix4().makeTranslation(x, y, 0.95), () => {
        b.turn([SHADE, [0.15, 0], [0.15, 0.03], WHITE, [0.09, 0.05], [0.02, 0.5], [0, 0.5]], 20, 0.003);
        for (const z of [0.14, 0.24, 0.34]) hoop(b, IRON, 0.085 - (z - 0.05) * 0.16, z, 0.014, 0.008, 20);
      });
      for (const s of [-1, 1]) for (const e of [-1, 1]) rod(b, STEEL, [s * 0.7, 0.46, e * 0.8], [s * 1.7, 1.7, e * 1.9], 0.016);
      dish(b, 0.5, -0.35, 0.44);
    },
    // sechseckiger Sockel, darauf der blanke Turm mit den Kameras, zwei Flügel, unten die Schüssel
    'moon-1': (b, cells) => {
      b.turn([IRON, [0, -0.1], [0.72, -0.1], FOIL, [0.76, -0.06], [0.76, 0.24], IRON, [0.72, 0.28], [0, 0.28]], 6, 0.006);
      b.turn([BARE, ...curve(6, (t) => [0.26 + 0.05 * Math.sin(t * Q), -2.15 + 0.12 * t] as const), [0.31, -2.0], [0.56, -0.5], IRON, [0.6, -0.48], [0.6, -0.1]], 36, 0.006);
      for (const z of [-0.8, -1.15, -1.5, -1.85]) hoop(b, SHADE, 0.31 + (z + 2) * 0.167, z, 0.02, 0.012, 36);
      // Kamerafenster an der Seite
      b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0.4, -1.32), () => b.turn([SHADE, [0.2, 0], [0.2, 0.16], VOID, [0.17, 0.16], [0.16, 0.05], [0, 0.05]], 28, 0.006));
      wings(b, 0.78, 0.08, 1.5 + cells * 0.7, 0.74);
      b.around(3, 0.5, () => rod(b, STEEL, [0, 0.6, 0.24], [0, 0.16, 0.93], 0.022));
      b.at(new Matrix4().makeRotationX(Q).setPosition(0, 0, 0.7), () => dish(b, 0, 0, 0.6));
    },
    // Hitzeschild voraus, damit sie so fällt, wie sie soll
    'cap-1': (b) => capsule(b, 10, -3),
    'cap-2': (b) => { cabin(b, 10, -2.2); shieldAt(b, 10, 1.98); }
  };
  return { nose, body, engine, fins, sats, shroud: (b, L, wide) => fairing(b, L, wide, 0.38, 0.13) };
}
