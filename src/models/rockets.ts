/** Formen der Trägerraketen im Massstab 1:10: weisse Tanks mit schwarzen Feldern, blanker Stahl, Triebwerksbündel. */
import { Matrix4 } from 'three';
import type { Builder, FinPlan, Tools } from './missiles.ts';

type Along = (z: number) => number;
export interface RocketShapes {
  nose: Record<string, (b: Builder) => void>;
  body: Record<string, (b: Builder, L: number, at: Along) => void>;
  engine: Record<string, (b: Builder) => void>;
  fins: Record<'strap-1' | 'strap-2' | 'vane-1', FinPlan>;
  /** Satelliten ohne Verkleidung, um ihre Mitte, in echten Metern */
  sats: Record<string, (b: Builder) => void>;
}

/** Die Werkzeuge kommen von missiles.ts, damit sich die beiden Dateien nicht im Kreis brauchen */
export function rocketShapes(k: Tools): RocketShapes {
  const { R, paint, tone, curve, hoop, studs, strut, rod, heat, strapOn, JOINT_IN, jointOut, STEEL, IRON, DARK_IRON, VOID, SOOT, GLASS } = k;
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

  const nose: RocketShapes['nose'] = {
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
    }
  };

  const body: RocketShapes['body'] = {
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
  const sats: RocketShapes['sats'] = {
    // blanke Kugel mit vier Antennen
    'sat-1': (b) => {
      b.turn([BARE, ...curve(20, (t) => [0.42 * Math.sin(t * Math.PI), -0.42 * Math.cos(t * Math.PI)] as const)], 56, 0);
      hoop(b, IRON, 0.42, 0, 0.03, 0.02, 56);
      b.around(20, 0, () => b.bolt(0, 0.44, 0, 0.012));
      b.around(4, Q / 2, () => { b.box(0, 0.4, 0.06, 0.07, 0.06, 0.09, IRON, 0.012); rod(b, STEEL, [0, 0.42, 0.06], [0, 1.15, 1.9], 0.022); });
      b.around(6, 0, () => b.at(new Matrix4().makeRotationX(-0.55), () => b.box(0, 0.418, 0, 0.16, 0.02, 0.16, CELL, 0.004)));
    },
    // Trommel mit Solarzellen rundherum, unten die Kameras
    'sat-2': (b) => {
      b.turn([IRON, [0, -0.55], [0.9, -0.55], [0.95, -0.5], [0.95, -0.46], CELL, [0.95, -0.46], [0.95, 0.4], IRON, [0.95, 0.4], [0.95, 0.46], [0.88, 0.52], FOIL, [0.88, 0.52], [0, 0.55]], 18, 0.006);
      b.around(18, Math.PI / 18, () => { for (let i = 0; i < 4; i++) b.box(0, 0.942, -0.36 + i * 0.21, 0.29, 0.01, 0.185, CELL, 0.003); });
      for (const x of [-0.36, 0.36]) b.at(new Matrix4().makeTranslation(x, 0, 0.55), () => {
        b.turn([BLACK, [0.17, 0], [0.17, 0.2], [0.14, 0.22], VOID, [0.13, 0.2], GLASS, [0.11, 0.12], [0, 0.1]], 28, 0.004);
      });
      b.around(4, Q / 2, () => rod(b, STEEL, [0, 0.9, 0.45], [0, 1.5, 1.1], 0.022));
      rod(b, STEEL, [0, 0, -0.55], [0, 0, -1.15], 0.03);
    },
    // lange Röhre mit Teleskop, Filmkapsel und zwei Flügeln
    'sat-3': (b) => {
      b.turn([BLACK, [0, -2.1], [0.62, -2.1], WHITE, [0.7, -2.02], [0.7, -0.6], FOIL, [0.74, -0.58], [0.74, 0.7], WHITE, [0.7, 0.72], [0.7, 1.3], BLACK, [0.78, 1.32], [0.78, 2.1], [0.72, 2.1], VOID, [0.7, 2.0], [0.7, 1.5], GLASS, [0.66, 1.42], [0, 1.36]], 48, 0.012);
      // Filmkapsel vorn
      b.turn([FOIL, [0, -2.72], ...curve(8, (t) => [0.46 * Math.sin(t * Q), -2.66 + 0.3 * (1 - Math.cos(t * Q))] as const), IRON, [0.5, -2.3], [0.5, -2.12], [0, -2.1]], 36, 0.008);
      for (const s of [-1, 1]) {
        rod(b, STEEL, [s * 0.7, 0, 0], [s * 1.25, 0, 0], 0.06);
        for (let i = 0; i < 2; i++) panelOf(b, s * (2.05 + i * 1.68), 0, 0, 1.6, 1.5);
      }
      b.at(new Matrix4().makeRotationX(-Q).setPosition(0, 0.72, -1.2), () => b.turn([SHADE, [0.04, 0], [0.04, -0.3], WHITE, ...curve(8, (t) => [0.42 * t, -0.3 - 0.16 * t * t] as const), SHADE, ...curve(8, (t) => [0.42 * (1 - t), -0.31 - 0.16 * (1 - t) ** 2] as const)], 32, 0));
    }
  };
  return { nose, body, engine, fins, sats };
}
