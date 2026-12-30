/** Raketen: Köpfe */
import { Matrix4 } from 'three';
import { BRASS, Builder, curve, DARK_IRON, GLASS, IRON, jointOut, lengthOf, MARK, OLIVE, paint, R, RED, RUBBER, STEEL, strut, tone, type Tone, type V, YELLOW } from './missile-kit.ts';

export const NOSE: Record<string, (b: Builder) => void> = {
  // Bombenkopf der Kriegsjahre: gegossener Stahl, gelber Ring, Zünder mit Flügelrad, unten das Fernsehauge
  'nose-1': (b) => {
    const base = OLIVE;
    const L = lengthOf('nose-1');
    const long = 0.45;
    const cast = (t: number): readonly [number, number] => [0.034 + (R - 0.034) * Math.sin((t * Math.PI) / 2) ** 0.8, 0.075 + t * (long - 0.075)];
    b.turn([
      STEEL, [0, 0.016], [0.013, 0.018], [0.018, 0.03], BRASS, [0.03, 0.034], [0.033, 0.075], IRON, [0.046, 0.075], [0.05, 0.083],
      base, ...curve(7, (t) => cast(0.035 + t * 0.38)), YELLOW, ...curve(2, (t) => cast(0.415 + t * 0.085)), base, ...curve(8, (t) => cast(0.5 + t * 0.5)),
      IRON, [R + 0.005, long], [R + 0.005, long + 0.03], base, [R, long + 0.03], ...jointOut(L)
    ], 72);
    // Flügelrad: dreht den Zünder scharf
    b.around(2, 0.5, () => b.at(new Matrix4().makeRotationY(0.6).setPosition(0, 0.043, 0.012), () => b.box(0, 0, 0, 0.034, 0.062, 0.003, STEEL, 0.001)));
    b.around(6, 0, () => b.bolt(0, 0.0405, 0.079, 0.0042));
    b.around(20, Math.PI / 20, () => b.bolt(0, R + 0.004, long + 0.015, 0.0062));
    // Kamera im Kinn: Gehäuse, Glasscheibe schräg nach vorn
    b.around(1, Math.PI, () => {
      b.box(0, R - 0.012, 0.36, 0.13, 0.1, 0.2, base, 0.018);
      b.box(0, R - 0.004, 0.262, 0.1, 0.07, 0.012, RUBBER, 0.004);
      b.box(0, R - 0.004, 0.256, 0.082, 0.052, 0.006, GLASS, 0.002);
      for (const x of [-0.055, 0.055]) for (const z of [0.29, 0.43]) b.bolt(x * 0.8, R + 0.038, z, 0.005);
    });
  },
  // leere Spitze: gedrücktes Blech, eine Naht, eine Reihe Nieten
  'nose-14': (b) => {
    const L = lengthOf('nose-14');
    const skin = OLIVE;
    const long = L - 0.06;
    const cone = (t: number): readonly [number, number] => [R * Math.sin((t * Math.PI) / 2) ** 0.86, 0.012 + t * (long - 0.012)];
    b.turn([STEEL, [0, 0], [0.012, 0.004], ...curve(4, (t) => cone(0.015 + t * 0.085)), skin, ...curve(16, (t) => cone(0.1 + t * 0.9)), IRON, [R + 0.004, long], [R + 0.004, long + 0.022], skin, [R, long + 0.022], ...jointOut(L)], 72);
    b.around(16, 0, () => b.bolt(0, R + 0.003, long + 0.011, 0.0065));
  },
  'nose-2': (b) => {
    const L = lengthOf('nose-2');
    const radome = tone(0x85877f, 0, 0.44, 0.7);
    const base = paint(0x474d50, 0.5, 0.4);
    const z0 = 0.1;
    const long = 0.9;
    const rho = (R * R + long * long) / (2 * R);
    const ogive = (z: number): readonly [number, number] => [Math.sqrt(rho * rho - (long - z) ** 2) + R - rho, z0 + z];
    b.turn([
      STEEL, [0, 0], [0.007, 0.006], [0.009, 0.1], ...curve(4, (t) => ogive(0.02 + t * 0.09)),
      radome, ...curve(16, (t) => ogive(0.11 + t * 0.47)), DARK_IRON, ...curve(2, (t) => ogive(0.58 + t * 0.03)),
      base, ...curve(10, (t) => ogive(0.61 + t * 0.29)), ...jointOut(L)
    ], 72);
    b.around(4, Math.PI / 4, () => {
      b.fin([[0.16, 0.66, 1.0, 0.026], [0.225, 0.7, 1.0, 0.022], [0.4, 0.88, 1.01, 0.012]], paint(0x363b3e), 0.05, 0.02);
      b.box(0, 0.213, 0.92, 0.045, 0.03, 0.17, IRON);
    });
    b.around(12, 0, () => b.bolt(0, R - 0.004, 1.05, 0.007));
  },
  'nose-3': (b) => {
    const L = lengthOf('nose-3');
    const armour = paint(0x4a4e4b, 0.56, 0);
    b.turn([
      STEEL, [0, 0], [0.075, 0], [0.092, 0.016], [0.092, 0.05], armour, [0.125, 0.05],
      [0.235, 0.056], [0.3, 0.115], [0.318, 0.16], [0.318, 0.4], DARK_IRON, [0.292, 0.4], [0.292, 0.428],
      IRON, [0.345, 0.428], [0.345, 0.55], DARK_IRON, [0.3, 0.55], [0.3, 0.572], armour, [0.31, 0.572],
      ...curve(10, (t) => [0.268 + 0.042 * Math.cos(t * Math.PI), 0.6 + t * 0.2] as const), [R, 0.8], ...jointOut(L)
    ], 72, 0.007);
    b.around(16, 0, () => b.bolt(0, 0.345, 0.489, 0.0165));
    b.around(8, Math.PI / 8, () => {
      b.box(0, 0.322, 0.282, 0.075, 0.03, 0.215, armour, 0.008);
      b.bolt(0, 0.337, 0.21, 0.011);
      b.bolt(0, 0.337, 0.354, 0.011);
    });
    b.around(8, 0, () => b.at(new Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.18, 0.054), () => b.bolt(0, 0, 0, 0.015)));
    b.around(4, 0, () => b.box(0, 0.243, 0.7, 0.045, 0.1, 0.2, IRON, 0.008));
  },
  'nose-4': (b) => {
    const L = lengthOf('nose-4');
    const skin = paint(0x363b3e, 0.46, 0.8);
    const B = 0.42;
    const dome = (z: number): readonly [number, number] => [B * Math.sqrt(Math.max(0, 1 - ((0.56 - z) / 0.51) ** 2)), z];
    const by = (a: number, c: number, n: number) => curve(n, (t) => dome(a + (c - a) * t));
    b.turn([
      STEEL, [0, 0], [0.03, 0], [0.046, 0.014], [0.046, 0.05], IRON, [0.085, 0.052], [0.1, 0.064],
      skin, [dome(0.066)[0], 0.066],
      ...curve(8, (t) => dome(0.07 + 0.1 * t * t)), IRON, [dome(0.17)[0] + 0.009, 0.172], [dome(0.2)[0] + 0.009, 0.198], skin, dome(0.2),
      ...by(0.205, 0.295, 6), MARK, ...by(0.3, 0.312, 1), RED, ...by(0.312, 0.41, 4), MARK, ...by(0.41, 0.422, 1),
      skin, ...by(0.43, 0.56, 5), [B, 0.66], DARK_IRON, [B + 0.008, 0.66], [B + 0.008, 0.7], skin, [B, 0.7],
      ...curve(14, (t) => [B - (B - 0.245) * (0.5 - 0.5 * Math.cos(t * Math.PI)), 0.72 + t * 0.34] as const),
      IRON, [0.262, 1.06], [0.262, 1.13], skin, [R, 1.13], ...jointOut(L)
    ], 80, 0.005);
    b.around(20, 0, () => b.at(new Matrix4().makeRotationX(-0.72).setPosition(0, dome(0.185)[0] + 0.009, 0.185), () => b.bolt(0, 0, 0, 0.008)));
    // versenkte Fenster der Zünder
    b.around(6, Math.PI / 6, () => b.at(new Matrix4().makeRotationX(-0.36).setPosition(0, dome(0.252)[0], 0.252), () => {
      b.box(0, 0, 0, 0.09, 0.016, 0.05, DARK_IRON, 0.005);
      b.box(0, 0.004, 0, 0.066, 0.012, 0.028, GLASS, 0.002);
    }));
    b.around(12, 0, () => b.bolt(0, 0.262, 1.095, 0.012));
    b.around(24, 0, () => b.bolt(0, B + 0.007, 0.68, 0.008));
    // Streben am Hals
    b.around(8, 0, () => {
      b.fin([[0.22, 0.8, 1.05, 0.03], [0.3, 0.8, 0.99, 0.03], [0.385, 0.8, 0.86, 0.03]], IRON, 0.004, 0.004);
    });
    b.around(4, Math.PI / 4, () => b.box(0, 0.424, 0.585, 0.06, 0.02, 0.09, DARK_IRON));
  }
};
Object.assign(NOSE, {
  // Nadel: Messlanze, dann ein sehr langer schlanker Kegel mit Leisten
  'nose-5': (b: Builder) => {
    const L = lengthOf('nose-5');
    const skin = paint(0x6c7376, 0.42, 0.5);
    const dark = paint(0x2f3538, 0.5);
    const cone = (t: number): readonly [number, number] => [0.034 + (R - 0.034) * Math.sin((t * Math.PI) / 2) ** 1.12, 0.36 + t * 0.94];
    const part = (a: number, c: number, n: number) => curve(n, (t) => cone(a + (c - a) * t));
    b.turn([
      STEEL, [0, 0], [0.006, 0.003], [0.008, 0.02], [0.009, 0.13], IRON, [0.015, 0.136], [0.015, 0.16], STEEL, [0.012, 0.165], [0.016, 0.3], IRON, [0.03, 0.312], [0.034, 0.35],
      STEEL, ...part(0, 0.09, 3), DARK_IRON, ...part(0.095, 0.105, 1), skin, ...part(0.11, 0.38, 8), dark, ...part(0.385, 0.45, 2), skin, ...part(0.455, 1, 12), [R, 1.38], ...jointOut(L)
    ], 72, 0.003);
    b.around(4, 0, () => b.box(0, 0.013, 0.09, 0.0035, 0.006, 0.02, DARK_IRON, 0.0008));
    // Leisten, die in den Rumpf auslaufen
    b.around(4, Math.PI / 4, () => b.fin([[0.13, 0.74, 1.44, 0.024], [0.2, 0.92, 1.44, 0.018], [0.262, 1.2, 1.43, 0.01]], dark, 0.05, 0.02));
    b.around(4, 0, () => {
      b.at(new Matrix4().makeRotationX(-0.2).setPosition(0, cone(0.62)[0] + 0.001, cone(0.62)[1]), () => {
        b.box(0, 0, 0, 0.044, 0.012, 0.13, DARK_IRON, 0.004);
        b.box(0, 0.003, 0, 0.026, 0.01, 0.1, GLASS, 0.002);
      });
      b.bolt(0, R - 0.001, 1.42, 0.0085);
    });
    b.around(12, 0.26, () => b.bolt(0, R - 0.002, 1.36, 0.0065));
  },
  // Meissel: geschliffene Stahlspitze mit acht Flächen, dahinter ein verschraubter Kragen
  'nose-6': (b: Builder) => {
    const L = lengthOf('nose-6');
    const skin = paint(0x4b4a44, 0.52, 0.5);
    const blade = tone(0x8d9297, 1, 0.25);
    const dull = tone(0x74797e, 1, 0.36);
    const rows = [[0.012, 0], [0.105, 0.24], [0.19, 0.52], [0.205, 0.6]] as const;
    const sides = 8;
    const corner = (r: number, z: number, i: number): V => {
      const a = ((i + 0.5) / sides) * 2 * Math.PI;
      return [r * Math.cos(a), r * Math.sin(a), z];
    };
    for (let i = 0; i < sides; i++) {
      const a = ((i + 1) / sides) * 2 * Math.PI;
      for (let k = 0; k < rows.length - 1; k++) {
        const [r0, z0] = rows[k]!;
        const [r1, z1] = rows[k + 1]!;
        const slope = (r1 - r0) / (z1 - z0);
        b.poly([corner(r0, z0, i), corner(r0, z0, i + 1), corner(r1, z1, i + 1), corner(r1, z1, i)], [Math.cos(a), Math.sin(a), -slope], k === 1 ? dull : blade);
      }
    }
    b.poly(Array.from({ length: sides }, (_, i) => corner(0.012, 0, i)), [0, 0, -1], blade);
    b.turn([
      DARK_IRON, [0.16, 0.585], [0.24, 0.585], [0.258, 0.6], IRON, [0.262, 0.61], [0.262, 0.7], DARK_IRON, [0.24, 0.7], [0.24, 0.72], skin, [0.25, 0.72], [0.25, 0.86], STEEL, [0.257, 0.86], [0.257, 0.9],
      skin, [0.25, 0.9], [0.25, 0.94], STEEL, [0.257, 0.94], [0.257, 0.98], skin, [0.25, 0.98], ...curve(6, (t) => [0.25 - (0.25 - R) * (0.5 - 0.5 * Math.cos(t * Math.PI)), 1.02 + t * 0.14] as const), ...jointOut(L)
    ], 72, 0.005);
    b.around(16, 0, () => {
      b.bolt(0, 0.262, 0.655, 0.0135);
      b.at(new Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.224, 0.585), () => b.bolt(0, 0, 0, 0.0095));
    });
    b.around(4, Math.PI / 4, () => b.box(0, 0.25, 0.79, 0.075, 0.018, 0.09, DARK_IRON, 0.006));
    for (const a of [0, Math.PI]) b.decal('redbars', a, 1.21, 0.16, skin);
  }
});
Object.assign(NOSE, {
  // Tandem: kleine Vorladung auf einem Rohr, dahinter der dicke Hauptkopf
  'nose-7': (b: Builder) => {
    const L = lengthOf('nose-7');
    const skin = paint(0x4d5450, 0.5, 0.5);
    const dark = paint(0x2d3336, 0.52);
    const B = 0.305;
    b.turn([
      STEEL, [0, 0], ...curve(6, (t) => [0.075 * Math.sin((t * Math.PI) / 2), 0.09 * (1 - Math.cos((t * Math.PI) / 2))] as const), dark, [0.082, 0.1], [0.086, 0.3], IRON, [0.096, 0.3], [0.096, 0.325], dark, [0.07, 0.33], [0.064, 0.4],
      IRON, [0.092, 0.42], [0.1, 0.44], skin, ...curve(12, (t) => [0.1 + (B - 0.1) * Math.sin((t * Math.PI) / 2) ** 0.9, 0.442 + t * 0.4] as const),
      [B, 0.9], IRON, [B + 0.008, 0.9], [B + 0.008, 0.94], skin, [B, 0.94], [B, 1.12], IRON, [B + 0.008, 1.12], [B + 0.008, 1.16], skin, [B, 1.16],
      ...curve(8, (t) => [B - (B - R) * (0.5 - 0.5 * Math.cos(t * Math.PI)), 1.18 + t * 0.18] as const), ...jointOut(L)
    ], 72, 0.004);
    // Streben halten das Vorderteil
    b.around(4, Math.PI / 4, () => strut(b, 0.084, 0.31, 0.15, 0.5, 0.016, STEEL));
    b.around(20, 0, () => { b.bolt(0, B + 0.008, 0.92, 0.0085); b.bolt(0, B + 0.008, 1.14, 0.0085); });
    b.around(6, 0, () => b.box(0, B + 0.004, 1.03, 0.07, 0.016, 0.1, DARK_IRON, 0.005));
    b.around(8, 0.2, () => b.bolt(0, 0.086, 0.27, 0.0055));
  },
  // Dolch: flache Flächen von der Spitze bis zum Kragen, nichts Rundes, das ein Radar trifft
  'nose-8': (b: Builder) => {
    const L = lengthOf('nose-8');
    const skin = paint(0x33393c, 0.62);
    const light = paint(0x454c50, 0.62);
    const sides = 6;
    const rows = [[0.01, 0], [0.12, 0.46], [0.232, 0.94], [0.254, 1.1]] as const;
    const corner = (r: number, z: number, i: number, turn: number): V => {
      const a = ((i + turn) / sides) * 2 * Math.PI;
      return [r * Math.cos(a), r * Math.sin(a), z];
    };
    const face = (points: readonly V[], t: Tone) => {
      const [p, q, o] = [points[0]!, points[1]!, points[2]!];
      const [ux, uy, uz, vx, vy, vz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2], o[0] - p[0], o[1] - p[1], o[2] - p[2]];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const;
      const long = Math.hypot(...n) * (n[0] * p[0] + n[1] * p[1] < 0 ? -1 : 1);
      b.poly(points, [n[0] / long, n[1] / long, n[2] / long], t, 0.25);
    };
    // Dreiecke im Wechsel, jede Reihe um eine halbe Fläche gedreht
    for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < sides; i++) {
      const [r0, z0] = rows[k]!;
      const [r1, z1] = rows[k + 1]!;
      const half = k * 0.5;
      face([corner(r0, z0, i, half), corner(r0, z0, i + 1, half), corner(r1, z1, i, half + 0.5)], light);
      face([corner(r0, z0, i + 1, half), corner(r1, z1, i + 1, half + 0.5), corner(r1, z1, i, half + 0.5)], skin);
    }
    b.turn([DARK_IRON, [0.15, 1.02], [R - 0.004, 1.02], [R + 0.004, 1.06], skin, [R + 0.004, 1.12], [R, 1.14], ...jointOut(L)], 72, 0.003);
    b.around(6, 0, () => b.at(new Matrix4().makeRotationX(-0.1).setPosition(0, 0.2, 0.94), () => { b.box(0, 0, 0, 0.05, 0.01, 0.07, DARK_IRON, 0.003); b.box(0, 0.003, 0, 0.034, 0.008, 0.05, GLASS, 0.002); }));
    b.around(12, 0.26, () => b.bolt(0, R - 0.001, 1.2, 0.0065));
  }
});
Object.assign(NOSE, {
  // Motte: helle, stumpfe Kuppel, dahinter vier Lauschantennen in Flügelform und ein Kranz kleiner Fenster
  'nose-9': (b: Builder) => {
    const L = lengthOf('nose-9');
    const skin = paint(0x5d666a, 0.46, 0.5);
    const dome = tone(0xb9b6a8, 0, 0.42);
    const pad = tone(0x24282a, 0, 0.7);
    const H = 0.42;
    b.turn([
      dome, [0, 0], ...curve(14, (t) => [0.196 * Math.sin((t * Math.PI) / 2) ** 0.82, H * (1 - Math.cos((t * Math.PI) / 2))] as const),
      IRON, [0.206, H], [0.21, H + 0.012], [0.21, H + 0.05], DARK_IRON, [0.2, H + 0.056], [0.2, H + 0.07], skin, [0.208, H + 0.07],
      ...curve(8, (t) => [0.208 + (R - 0.208) * (0.5 - 0.5 * Math.cos(t * Math.PI)), H + 0.08 + t * 0.5] as const), [R, 1.12], ...jointOut(L)
    ], 72, 0.004);
    // spiralförmige Horchplatten
    b.around(4, Math.PI / 4, () => {
      b.at(new Matrix4().makeRotationX(-0.07).setPosition(0, 0.222, H + 0.3), () => {
        b.box(0, 0, 0, 0.13, 0.016, 0.2, pad, 0.02);
        for (const [w, l] of [[0.1, 0.165], [0.068, 0.12], [0.036, 0.07]] as const) b.box(0, 0.0085, 0, w, 0.006, l, w === 0.068 ? pad : STEEL, 0.01);
      });
    });
    b.around(4, 0, () => b.fin([[0.2, 0.62, 1.12, 0.02], [0.262, 0.78, 1.12, 0.014], [0.292, 0.92, 1.11, 0.008]], paint(0x3a4245, 0.5), 0.05, 0.02));
    b.around(16, 0, () => b.bolt(0, 0.21, H + 0.031, 0.0075));
    b.around(12, 0.26, () => b.bolt(0, R - 0.001, 1.07, 0.0065));
  },
  // Streuung: stumpfe Kappe, dahinter offene Waben voller kleiner Ladungen
  'nose-10': (b: Builder) => {
    const L = lengthOf('nose-10');
    const skin = paint(0x545b50, 0.5, 0.5);
    const cage = paint(0x343a3c, 0.52);
    const bomb = paint(0x6c6a58, 0.5, 0.3);
    const B = 0.298;
    b.turn([
      STEEL, [0, 0], [0.02, 0.004], [0.026, 0.05], IRON, [0.04, 0.056], [0.044, 0.085], skin, ...curve(12, (t) => [0.044 + (B - 0.044) * Math.sin((t * Math.PI) / 2) ** 0.8, 0.09 + t * 0.29] as const),
      IRON, [B + 0.007, 0.38], [B + 0.007, 0.415], cage, [B - 0.004, 0.42], [B - 0.036, 0.43], [B - 0.036, 0.95], [B - 0.004, 0.96], IRON, [B + 0.007, 0.965], [B + 0.007, 1.0], skin, [B, 1.0],
      ...curve(8, (t) => [B - (B - R) * (0.5 - 0.5 * Math.cos(t * Math.PI)), 1.01 + t * 0.18] as const), ...jointOut(L)
    ], 72, 0.004);
    // drei Reihen Rohre, darin die Bomblets mit rotem Ring
    for (const [k, z] of [0.515, 0.69, 0.865].entries()) b.around(14, (k % 2) * (Math.PI / 14), () => {
      b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, B - 0.05, z), () => {
        b.turn([cage, [0.052, -0.0], [0.058, 0], [0.058, -0.056], [0.05, -0.058], [0.05, -0.03], bomb, [0.044, -0.03], [0.044, -0.05], [0.03, -0.064], STEEL, [0.012, -0.068], [0, -0.07]], 14, 0.002);
      });
    });
    b.around(7, Math.PI / 14, () => b.box(0, B - 0.012, 0.69, 0.012, 0.03, 0.52, cage, 0.003));
    b.around(20, 0, () => { b.bolt(0, B + 0.007, 0.398, 0.0075); b.bolt(0, B + 0.007, 0.983, 0.0075); });
  },
  // Torpedo: schwarze Gummikappe mit dem Horchkopf, Messingring, Stahlleib in zwei Schellen, die beim Eintauchen aufgehen
  'nose-12': (b: Builder) => {
    const L = lengthOf('nose-12');
    const skin = paint(0x4d5650, 0.5, 0.45);
    const body = tone(0x3a4247, 0.75, 0.42);
    const cap = tone(0x17191a, 0, 0.62);
    const brass = tone(0x8d7440, 1, 0.36);
    const T = 0.262;
    b.turn([
      cap, [0, 0], [0.1, 0.004], ...curve(12, (t) => [0.1 + (T - 0.108) * Math.sin((t * Math.PI) / 2) ** 0.75, 0.006 + t ** 1.6 * 0.17] as const), [T - 0.008, 0.21],
      brass, [T, 0.214], [T + 0.004, 0.222], [T + 0.004, 0.252], [T, 0.26], body, [T - 0.003, 0.262], [T - 0.003, 1.16],
      IRON, [T + 0.006, 1.164], [T + 0.012, 1.18], [T + 0.012, 1.22], skin, [T + 0.004, 1.226], ...curve(8, (t) => [T + 0.004 + (R - T - 0.004) * (0.5 - 0.5 * Math.cos(t * Math.PI)), 1.23 + t * 0.28] as const), ...jointOut(L)
    ], 72, 0.004);
    // Horchplättchen in der Kappe
    b.around(6, 0, () => b.at(new Matrix4().makeRotationX(-0.62).setPosition(0, 0.212, 0.075), () => b.box(0, 0, 0, 0.05, 0.008, 0.05, IRON, 0.008)));
    // Schellen mit Spannschlössern
    for (const z of [0.46, 0.94]) {
      b.turn([STEEL, [T - 0.004, z - 0.034], [T + 0.012, z - 0.032], [T + 0.012, z + 0.032], [T - 0.004, z + 0.034]], 72, 0.002);
      b.around(2, Math.PI / 2, () => { b.box(0, T + 0.02, z, 0.05, 0.024, 0.09, DARK_IRON, 0.005); b.bolt(0, T + 0.032, z - 0.024, 0.009); b.bolt(0, T + 0.032, z + 0.024, 0.009); });
    }
    // Längsträger der Schellen, dazwischen kurze Leitflossen des Torpedos
    b.around(4, Math.PI / 4, () => b.box(0, T + 0.005, 0.7, 0.032, 0.014, 0.72, DARK_IRON, 0.004));
    b.around(12, 0.26, () => b.bolt(0, T + 0.012, 1.2, 0.0075));
    b.around(10, 0, () => b.bolt(0, T + 0.004, 0.237, 0.005));
  },
  // Störstoss: kein Sprengstoff, nur Spulen und eine Keramikkappe
  'nose-11': (b: Builder) => {
    const L = lengthOf('nose-11');
    const skin = paint(0x3b4246, 0.5, 0.4);
    const cap = tone(0xc7c3b6, 0, 0.36);
    const coil = tone(0x8a5a38, 1, 0.34);
    b.turn([
      cap, [0, 0], ...curve(12, (t) => [0.142 * Math.sin((t * Math.PI) / 2) ** 0.9, 0.26 * (1 - Math.cos((t * Math.PI) / 2))] as const), IRON, [0.152, 0.262], [0.156, 0.275], [0.156, 0.3],
      DARK_IRON, [0.12, 0.306], [0.12, 0.64], IRON, [0.19, 0.646], [0.2, 0.66], [0.2, 0.69], skin, [0.196, 0.695], ...curve(8, (t) => [0.196 + (R - 0.196) * (0.5 - 0.5 * Math.cos(t * Math.PI)), 0.7 + t * 0.27] as const), ...jointOut(L)
    ], 72, 0.004);
    // Kupferspulen, nach hinten dicker
    for (let i = 0; i < 6; i++) {
      const r = 0.142 + i * 0.006;
      const z = 0.335 + i * 0.053;
      b.turn([coil, [0.118, z - 0.019], [r - 0.008, z - 0.019], [r, z - 0.01], [r, z + 0.01], [r - 0.008, z + 0.019], [0.118, z + 0.019]], 56, 0.002);
    }
    b.around(4, Math.PI / 4, () => strut(b, 0.158, 0.288, 0.194, 0.668, 0.011, STEEL));
    b.around(16, 0, () => b.bolt(0, 0.2, 0.675, 0.0065));
    b.around(4, 0, () => b.at(new Matrix4().makeRotationX(-0.16).setPosition(0, 0.226, 0.84), () => { b.box(0, 0, 0, 0.07, 0.014, 0.11, DARK_IRON, 0.004); for (const q of [-0.03, 0, 0.03]) b.box(0, 0.007, q, 0.05, 0.006, 0.012, IRON, 0.002); }));
  }
});
