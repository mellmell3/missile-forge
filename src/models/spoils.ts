/** Beute von den Flaggschiffen: fremde Teile, jedes mit einem Messingring als Trophäe. */
import { Matrix4 } from 'three';
import type { Builder, FinPlan, Tools } from './missiles.ts';

type Along = (z: number) => number;
export interface SpoilShapes {
  nose: Record<'nose-13', (b: Builder) => void>;
  body: Record<'body-5' | 'seek-5', (b: Builder, L: number, at: Along) => void>;
  engine: Record<'engine-9', (b: Builder) => void>;
  fins: Record<'wing-6', FinPlan>;
}

/** Die Werkzeuge kommen von missiles.ts, damit sich die beiden Dateien nicht im Kreis brauchen */
export function spoilShapes(k: Tools, lengthOf: (id: 'nose-13' | 'engine-9') => number): SpoilShapes {
  const { R, paint, tone, curve, hoop, studs, strut, heat, JOINT_IN, jointOut, STEEL, IRON, DARK_IRON, VOID, GLASS } = k;
  const BRASS = tone(0x8d6f3a, 1, 0.36);
  return {
    nose: {
      // Wolfszahn: ein geschmiedeter Zahn mit drei Graten, dahinter ein breiter Kragen
      'nose-13': (b) => {
        const L = lengthOf('nose-13');
        const forged = tone(0x595d63, 1, 0.4);
        const dark = tone(0x3f4349, 1, 0.5);
        const skin = paint(0x39434a, 0.5, 0.5);
        const tooth = (t: number): readonly [number, number] => [0.012 + 0.168 * Math.sin((t * Math.PI) / 2) ** 0.92, t * 0.6];
        const part = (a: number, c: number, n: number) => curve(n, (t) => tooth(a + (c - a) * t));
        b.turn([
          STEEL, [0, 0], ...part(0.01, 0.2, 5), forged, ...part(0.2, 0.66, 9), dark, ...part(0.66, 1, 6), DARK_IRON, [0.21, 0.605], [0.234, 0.615], IRON, [0.24, 0.63], [0.24, 0.7], DARK_IRON, [R - 0.008, 0.705],
          skin, [R, 0.72], [R, 0.86], BRASS, [R + 0.006, 0.862], [R + 0.006, 0.888], skin, [R, 0.89], [R, L - 0.05], IRON, [R + 0.005, L - 0.05], [R + 0.005, L - 0.02], skin, [R, L - 0.02], ...jointOut(L)
        ], 72, 0.004);
        b.around(3, 0, () => b.fin([[0.03, 0.07, 0.6, 0.03], [0.12, 0.24, 0.6, 0.024], [0.222, 0.53, 0.61, 0.012]], forged, 0.05, 0.01));
        b.around(12, 0.1, () => b.bolt(0, 0.24, 0.665, 0.0125));
        // Reisszähne als Verstrebung zwischen Zahn und Kragen
        b.around(6, Math.PI / 6, () => b.fin([[0.17, 0.5, 0.63, 0.03], [0.232, 0.585, 0.64, 0.02]], dark, 0.03, 0.01));
        b.around(4, Math.PI / 4, () => { b.box(0, R + 0.002, 1.0, 0.09, 0.012, 0.1, DARK_IRON, 0.004); for (const x of [-0.034, 0.034]) b.bolt(x, R + 0.008, 1.0, 0.007); });
        for (const a of [0, Math.PI]) b.decal('redbars', a, 0.79, 0.1, skin);
      }
    },
    body: {
      // Schmugglertank: Sickenfass mit aufgenieteten Flicken und Spanngurten
      'body-5': (b, L, at) => {
        const skin = paint(0x5d5346, 0.62, 0.9);
        const patch = paint(0x474b48, 0.6, 0.9);
        b.turn([IRON, ...JOINT_IN, [R + 0.004, 0.006], [R + 0.004, 0.04], skin, [R, 0.042], [R, L - 0.04], IRON, [R + 0.004, L - 0.04], [R + 0.004, L - 0.006], ...jointOut(L)], 64, 0.004, 0.4);
        const n = Math.max(3, Math.round((L - 0.2) / 0.16));
        for (let i = 0; i <= n; i++) hoop(b, skin, R, 0.1 + ((L - 0.2) * i) / n, 0.026, 0.009);
        hoop(b, BRASS, R, at(0.5), 0.03, 0.012);
        for (const z of [at(0.26), at(0.76)]) {
          hoop(b, DARK_IRON, R + 0.006, z, 0.05, 0.007);
          b.at(new Matrix4().makeRotationZ(0.5), () => { b.box(0, R + 0.018, z, 0.055, 0.022, 0.06, STEEL, 0.004); b.bolt(0, R + 0.029, z, 0.011); });
        }
        // Flicken, keiner sitzt gerade
        for (const [a, z, w, l, tilt] of [[1.2, 0.36, 0.15, 0.17, 0.12], [2.9, 0.63, 0.13, 0.13, -0.16], [4.5, 0.4, 0.12, 0.2, 0.06], [5.5, 0.66, 0.14, 0.12, 0.2]] as const) {
          b.at(new Matrix4().makeRotationZ(a), () => b.at(new Matrix4().makeRotationY(tilt).setPosition(0, R + 0.003, at(z)), () => {
            b.box(0, 0, 0, w, 0.014, l, patch, 0.004);
            for (const x of [-1, 1]) for (const y of [-1, 1]) b.bolt(x * (w / 2 - 0.016), 0.007, y * (l / 2 - 0.016), 0.006);
          }));
        }
        // Einfüllstutzen
        b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, R - 0.004, at(0.62)), () => b.turn([BRASS, [0, -0.032], [0.034, -0.032], [0.036, -0.012], DARK_IRON, [0.05, -0.012], [0.052, 0.012]], 24, 0.002));
      },
      // Kaltes Auge: kleine bereifte Kuppeln, dazwischen Stickstoff-Flaschen und Kupferrohr
      'seek-5': (b, L) => {
        const skin = paint(0x767d7f, 0.46, 0.15);
        const copper = tone(0x7f5a44, 1, 0.36);
        const frost = tone(0xa9b4ba, 0.1, 0.6);
        b.turn([DARK_IRON, ...JOINT_IN, [R + 0.006, 0.006], [R + 0.006, 0.035], skin, [R, 0.037], [R, L - 0.037], DARK_IRON, [R + 0.006, L - 0.035], [R + 0.006, L - 0.006], ...jointOut(L)]);
        hoop(b, BRASS, R, L - 0.062, 0.022, 0.009);
        hoop(b, copper, R + 0.012, 0.062, 0.014, 0.012);
        b.around(4, Math.PI / 4, () => b.at(new Matrix4().makeRotationX(Math.PI / 2 - 0.42).setPosition(0, R - 0.004, L * 0.5), () => {
          b.turn([GLASS, ...curve(7, (t) => [0.058 * Math.sin((t * Math.PI) / 2), -0.034 - 0.044 * Math.cos((t * Math.PI) / 2)] as const), frost, [0.074, -0.03], DARK_IRON, [0.08, -0.018], [0.084, 0.03]], 28, 0.002);
        }));
        b.around(4, 0, () => {
          b.at(new Matrix4().makeTranslation(0, R + 0.022, 0), () => b.turn([copper, [0, 0.1], [0.022, 0.106], [0.027, 0.13], STEEL, [0.027, 0.13], [0.027, L - 0.13], copper, [0.022, L - 0.108], [0, L - 0.1]], 20, 0.002));
          for (const z of [0.15, L - 0.15]) b.box(0, R + 0.012, z, 0.074, 0.03, 0.016, DARK_IRON, 0.003);
          strut(b, R + 0.02, 0.064, R + 0.022, 0.106, 0.01, copper);
        });
      }
    },
    engine: {
      // Glut: keramische Glocke mit Kühlrippen, innen fast weiss
      'engine-9': (b) => {
        const L = lengthOf('engine-9');
        const skin = paint(0x35302d, 0.55, 0.4);
        const clay = tone(0x8b8378, 0, 0.72);
        const bell = (t: number): number => 0.098 + 0.156 * Math.pow(t, 0.55);
        const z = (t: number): number => 0.3 + t * (L - 0.31);
        b.turn([
          skin, ...JOINT_IN, [R, 0.08], BRASS, [R + 0.006, 0.082], [R + 0.006, 0.106], skin, [R, 0.108], [R, 0.18], IRON, [R + 0.008, 0.18], [R + 0.008, 0.22], DARK_IRON, [0.205, 0.224], ...curve(5, (t) => [0.205 - 0.105 * Math.sin((t * Math.PI) / 2), 0.23 + 0.06 * t] as const),
          ...curve(4, (t) => [bell(t * 0.16), z(t * 0.16), heat(0.05 + t * 0.4)] as const), clay, ...curve(14, (t) => [bell(0.16 + t * 0.84), z(0.16 + t * 0.84)] as const),
          DARK_IRON, [bell(1) + 0.007, L - 0.008], [bell(1) + 0.007, L], [bell(1) - 0.016, L], tone(0x6f6258, 0, 0.7, 0, -0.2), ...curve(9, (t) => [bell(1 - t) - 0.016, L - t * (L - 0.3) + 0.001] as const), VOID, [0, 0.34]
        ], 72, 0.003);
        b.around(24, 0, () => {
          for (let i = 0; i < 5; i++) {
            const [t0, t1] = [0.22 + i * 0.15, 0.22 + (i + 1) * 0.15];
            strut(b, bell(t0) + 0.004, z(t0), bell(t1) + 0.004, z(t1), 0.011, clay);
          }
        });
        for (const t of [0.22, 0.97]) hoop(b, IRON, bell(t), z(t), 0.022, 0.012);
        b.around(20, 0, () => b.bolt(0, R + 0.008, 0.2, 0.0075));
        b.around(4, Math.PI / 4, () => { b.box(0, 0.19, 0.262, 0.056, 0.06, 0.08, IRON, 0.008); strut(b, 0.19, 0.29, bell(0.22) + 0.012, z(0.22), 0.02, STEEL); });
        studs(b, 0.05, 18, 0.006);
      }
    },
    fins: {
      // Taifunflügel: lange Sicheln
      'wing-6': {
        fixed: (b, y, ring) => {
          const skin = paint(0x5b625e, 0.6, 0.5);
          for (const z of [-0.48, 0.48]) hoop(b, IRON, R, z, 0.06, 0.011);
          hoop(b, BRASS, R, -0.42, 0.024, 0.01);
          ring(() => {
            b.fin([[R - 0.02, -0.6, 0.5, 0.05], [y(0.12), -0.5, 0.44, 0.042], [y(0.34), -0.28, 0.42, 0.03], [y(0.58), 0.02, 0.45, 0.02], [y(0.78), 0.29, 0.53, 0.012], [y(0.9), 0.5, 0.615, 0.007]], skin, 0.055, 0.03);
            b.box(0, R + 0.012, 0, 0.09, 0.036, 0.9, paint(0x343a3b), 0.01);
            for (let i = 0; i < 6; i++) for (const x of [-0.034, 0.034]) b.bolt(x, R + 0.03, -0.36 + i * 0.145, 0.0065);
          });
        }
      }
    }
  };
}
