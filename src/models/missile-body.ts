/** Raketen: Rumpfstücke, Träger, Halter und Verkleidungen */
import { Matrix4 } from 'three';
import { type SectionId, sectionPart } from '../core/parts.ts';
import {
  type Along, BRASS, Builder, curve, DARK_IRON, duct, GLASS, heat, hoop, IRIS, IRON, JOINT_IN, jointOut, LAP, OCHRE, OLIVE, type P, paint, PUPIL, R,
  RED, rod, RUBBER, STEEL, strut, studs, tone, type Tone, type V, VOID
} from './missile-kit.ts';

export const BODY: Record<string, (b: Builder, L: number, at: Along) => void> = {
  // genieteter Tank: überlappende Bleche, Längsnaht, Tankdeckel
  'body-1': (b, L, at) => {
    const skin = OLIVE;
    const lap = LAP;
    b.turn([lap, ...JOINT_IN, [R + 0.003, 0.004], [R + 0.003, 0.055], skin, [R, 0.056],
      [R, L - 0.056], lap, [R + 0.003, L - 0.055], [R + 0.003, L - 0.004], ...jointOut(L)]);
    for (const z of [0.018, 0.041, L - 0.041, L - 0.018]) b.around(28, 0, () => b.bolt(0, R + 0.0025, z, 0.0055));
    // Mittelspant: nur seine Nietreihe ist zu sehen
    b.around(28, 0, () => b.bolt(0, R - 0.0005, at(0.45), 0.005));
    const rows = Math.max(4, Math.round((L - 0.14) / 0.042));
    for (const a of [Math.PI / 2, -Math.PI / 2]) b.around(1, a, () => {
      b.box(0, R + 0.0005, L / 2, 0.052, 0.006, L - 0.12, lap, 0.002);
      for (let i = 0; i <= rows; i++) for (const x of [-0.016, 0.016]) b.bolt(x, R + 0.0035, 0.075 + (i / rows) * (L - 0.15), 0.0048);
    });
    b.around(1, 0.42, () => b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, R, at(0.22)), () => b.turn([BRASS, [0, -0.012], [0.021, -0.012], [0.026, -0.006], IRON, [0.036, -0.005], [0.04, 0.004]], 22, 0.002)));
    for (const a of [0, Math.PI]) {
      b.decal('warn', a - 0.8, at(0.32), 0.12, skin);
      b.decal('center', a + 0.72, at(0.66), 0.11, skin);
    }
  },
  // Minitank: ein Fass zwischen zwei Spannringen
  'body-6': (b, L) => {
    const skin = OLIVE;
    b.turn([skin, ...JOINT_IN, [R, 0.06], IRON, [R + 0.006, 0.06], [R + 0.006, 0.085], skin, [R, 0.085], ...curve(8, (t) => [R + 0.012 * Math.sin(t * Math.PI), 0.1 + t * (L - 0.2)] as const),
      IRON, [R + 0.006, L - 0.085], [R + 0.006, L - 0.06], skin, [R, L - 0.06], ...jointOut(L)]);
    for (const a of [0, Math.PI]) b.around(1, a, () => { b.box(0, R + 0.014, L / 2, 0.06, 0.016, 0.06, DARK_IRON, 0.004); b.bolt(0, R + 0.022, L / 2, 0.014); });
  },
  // heikler Treibstoff: Kühlrippen vorne und hinten, rote Bänder, zwei Entlüfter
  'body-7': (b, L, at) => {
    const skin = paint(0x6c6f68, 0.5, 1);
    const red = paint(0x6d2a22, 0.6, 0.2);
    const ribs = (z0: number): (P | Tone)[] => Array.from({ length: 5 }, (_, i): (P | Tone)[] => {
      const z = z0 + i * 0.032;
      return [DARK_IRON, [R - 0.008, z], [R + 0.014, z + 0.003], [R + 0.014, z + 0.011], [R - 0.008, z + 0.014]];
    }).flat();
    b.turn([IRON, ...JOINT_IN, [R + 0.004, 0.006], [R + 0.004, 0.04], ...ribs(0.05), red, [R, 0.215], [R, 0.27], skin, [R, 0.27],
      [R, L - 0.27], red, [R, L - 0.27], [R, L - 0.215], ...ribs(L - 0.21), IRON, [R + 0.004, L - 0.04], [R + 0.004, L - 0.006], ...jointOut(L)], 64, 0.002);
    for (const a of [0, Math.PI]) {
      b.decal('warn', a - 0.5, at(0.55), 0.17, skin);
      b.decal('port', a + 0.6, at(0.9), 0.12, skin);
      b.around(1, a, () => {
        b.box(0, R + 0.01, at(0.75), 0.09, 0.026, 0.13, IRON, 0.006);
        for (const z of [-0.03, 0.03]) b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, R + 0.02, at(0.75) + z), () => b.turn([STEEL, [0, -0.03], [0.012, -0.03], [0.018, -0.022], [0.018, 0.004]], 18, 0.002));
      });
    }
  },
  // hauchdünn: blankes Blech, das zwischen den Nähten einfällt
  'body-8': (b, L) => {
    const foil: Tone = { ...tone(0x8d9396, 0.9, 0.34, 0.95, 1), bare: true };
    const n = Math.max(3, Math.round(L / 0.3));
    const step = (L - 0.12) / n;
    b.turn([IRON, ...JOINT_IN, [R + 0.005, 0.006], [R + 0.005, 0.045], ...Array.from({ length: n }, (_, i): (P | Tone)[] => {
      const z = 0.06 + i * step;
      return [foil, ...curve(7, (t) => [R - 0.011 * Math.sin(t * Math.PI) ** 0.8, z + 0.006 + t * (step - 0.018)] as const), STEEL, [R + 0.003, z + step - 0.009], [R + 0.003, z + step - 0.003]];
    }).flat(), IRON, [R + 0.005, L - 0.045], [R + 0.005, L - 0.006], ...jointOut(L)], 72, 0.0015);
    b.around(2, 0, () => b.box(0, R - 0.002, L / 2, 0.012, 0.012, L - 0.14, STEEL, 0.002));
    for (const a of [Math.PI / 2, -Math.PI / 2]) b.decal('center', a, L / 2, 0.1, foil);
  },
  'body-2': (b, L, at) => {
    const skin = paint(0x58636a, 0.5, 1);
    const light = paint(0x7b8383, 0.52, 0);
    b.turn([skin, ...JOINT_IN, [R, 0.08], light, [R, 0.19], skin, [R, 0.23], light, [R, 0.255], skin,
      [R, L - 0.12], IRON, [R + 0.005, L - 0.12], [R + 0.005, L - 0.07], skin, [R, L - 0.07], ...jointOut(L)], 64, 0.004, 0.62);
    // Schelle mit Schrauben
    const belt = at(0.42);
    hoop(b, IRON, R, belt, 0.13, 0.014);
    hoop(b, STEEL, R + 0.012, belt, 0.03, 0.008);
    b.around(12, 0.13, () => { b.bolt(0, R + 0.014, belt - 0.043, 0.01); b.bolt(0, R + 0.014, belt + 0.043, 0.01); });
    for (const a of [0, Math.PI]) {
      duct(b, a, belt + 0.16, L - 0.22, paint(0x454e54, 0.55));
      b.decal('lines', a - 0.62, at(0.72), 0.26, skin);
      b.decal('panel', a + 0.72, at(0.94), 0.28, skin);
      b.decal('center', a - 0.62, at(1.12), 0.1, skin);
      b.decal('arrow', a + 0.72, at(1.24), 0.15, skin);
    }
  },
  'body-3': (b, L, at) => {
    const skin = paint(0x50575c, 0.46, 1);
    const pale = paint(0x747a78, 0.5, 1);
    const cuts = [at(0.34), at(1.0), at(1.84)] as const;
    b.turn([skin, ...JOINT_IN, [R, cuts[0]], pale, [R, cuts[1]], skin, [R, cuts[2]],
      skin, [R, L - 0.12], IRON, [R + 0.005, L - 0.12], [R + 0.005, L - 0.07], skin, [R, L - 0.07], ...jointOut(L)], 64, 0.004, 0.3);
    for (const z of cuts) {
      hoop(b, STEEL, R, z, 0.075, 0.016);
      hoop(b, DARK_IRON, R, z - 0.052, 0.028, 0.009);
      hoop(b, DARK_IRON, R, z + 0.052, 0.028, 0.009);
      b.around(16, 0, () => b.bolt(0, R + 0.016, z, 0.0085, IRON));
    }
    for (const a of [0, Math.PI]) {
      duct(b, a, cuts[1] + 0.12, cuts[2] - 0.11, paint(0x33383c, 0.5));
      b.decal('hatch', a, at(0.67), 0.42, pale);
      b.decal('redbars', a + 0.72, at(0.64), 0.24, pale);
      b.decal('chevrons', a - 0.62, at(0.67), 0.42, pale);
      b.decal('panel', a + 0.75, at(1.3), 0.29, skin);
      b.decal('lines', a - 0.68, at(1.36), 0.3, skin);
      b.decal('center', a - 0.68, at(1.62), 0.1, skin);
      b.decal('port', a + 0.7, at(2.02), 0.12, skin);
      b.decal('bars', a - 0.66, at(2.04), 0.18, skin);
    }
  },
  // Ladungen: dunkel, mit ockerfarbenem Ring und kräftigen Schraubkränzen
  'charge-1': (b, L, at) => {
    const skin = paint(0x3d4340, 0.58, 0.4);
    b.turn([IRON, ...JOINT_IN, [R + 0.006, 0.006], [R + 0.006, 0.05], skin, [R, 0.05], [R, 0.13], OCHRE, [R, 0.13], [R, 0.185], skin, [R, 0.185],
      [R, L - 0.05], IRON, [R + 0.006, L - 0.05], [R + 0.006, L - 0.006], ...jointOut(L)]);
    studs(b, 0.032, 16); studs(b, L - 0.026, 16);
    for (const a of [0, Math.PI]) {
      b.decal('warn', a, at(0.27), 0.12, skin);
      b.decal('stop', a + 0.85, at(0.27), 0.17, skin);
    }
  },
  'charge-2': (b, L, at) => {
    const skin = paint(0x3a3f3e, 0.56, 0.4);
    const rib = 0.009;
    b.turn([IRON, ...JOINT_IN, [R + 0.008, 0.006], [R + 0.008, 0.06], skin, [R, 0.06], [R, 0.12], OCHRE, [R, 0.12], [R, 0.17], skin, [R, 0.17], [R, 0.2],
      OCHRE, [R, 0.2], [R, 0.225], skin, [R, 0.225], [R, L - 0.06], IRON, [R + 0.008, L - 0.06], [R + 0.008, L - 0.006], ...jointOut(L)]);
    // Rippen im gleichen Abstand, bei längeren Teilen mehr davon
    const end = L - 0.17;
    const ribs = Math.round((end - 0.36) / 0.09);
    const mid = (0.36 + end) / 2;
    for (let i = 0; i <= ribs; i++) hoop(b, skin, R, 0.36 + ((end - 0.36) * i) / ribs, 0.036, rib);
    studs(b, 0.036, 20, 0.0095); studs(b, L - 0.032, 20, 0.0095);
    b.around(4, 0, () => {
      b.box(0, R + 0.006, mid, 0.09, 0.022, end - 0.3, DARK_IRON, 0.006);
      for (const z of [0.36, end]) for (const x of [-0.032, 0.032]) b.bolt(x, R + 0.017, z, 0.007);
      b.box(0, R + 0.016, mid, 0.045, 0.012, 0.09, RED, 0.003);
    });
    for (const a of [Math.PI / 4, (5 * Math.PI) / 4]) b.decal('warn', a, 0.29, 0.1, skin);
  },
  // Ladung L: grob gewickelter Mantel, Spannbänder längs
  'charge-3': (b, L, at) => {
    const skin = paint(0x45413a, 0.6, 0.3);
    const collar = 0.016;
    b.turn([IRON, ...JOINT_IN, [R + collar, 0.012], [R + collar, 0.09], DARK_IRON, [R + 0.004, 0.09], [R + 0.004, 0.13], OCHRE, [R, 0.13], [R, 0.2], skin, [R, 0.2], [R, 0.24],
      OCHRE, [R, 0.24], [R, 0.275], skin, [R, 0.275], [R, L - 0.16], OCHRE, [R, L - 0.16], [R, L - 0.125], DARK_IRON, [R + 0.004, L - 0.125], [R + 0.004, L - 0.09],
      IRON, [R + collar, L - 0.09], [R + collar, L - 0.012], ...jointOut(L)], 72);
    b.around(24, 0, () => { b.bolt(0, R + collar, 0.052, 0.0105); b.bolt(0, R + collar, L - 0.052, 0.0105); });
    const rows = Math.round((L - 0.56) / 0.105);
    for (let i = 0; i <= rows; i++) hoop(b, skin, R, 0.35 + ((L - 0.58) * i) / rows, 0.062, 0.011);
    b.around(8, Math.PI / 8, () => {
      b.box(0, R + 0.012, (L + 0.05) / 2, 0.034, 0.018, L - 0.5, IRON, 0.004);
      for (const z of [0.32, L - 0.27]) b.box(0, R + 0.016, z, 0.056, 0.026, 0.07, STEEL, 0.006);
    });
    for (const a of [0, Math.PI]) {
      b.box(0, a ? -R - 0.012 : R + 0.012, at(0.6), 0.1, 0.02, 0.17, DARK_IRON, 0.006);
      b.decal('warn', a + Math.PI / 2, at(0.6), 0.13, skin, R + 0.0205);
      b.decal('stop', a, at(0.88), 0.17, skin, R + 0.0115);
    }
  },
  // Ballast: Scheiben aus blankem Metall, verschraubt
  'ballast-1': (b, L) => {
    const slab: Tone = { ...tone(0x6f7479, 1, 0.36), bare: true };
    const lead: Tone = { ...tone(0x4a4f56, 1, 0.55), bare: true };
    const discs: (P | Tone)[] = [IRON, ...JOINT_IN, [R + 0.004, 0.006], [R + 0.004, 0.022]];
    for (let i = 0; i < 3; i++) {
      const z = 0.026 + i * 0.05;
      discs.push(i % 2 ? lead : slab, [R - 0.004, z], [R + 0.013, z + 0.002], [R + 0.013, z + 0.044], [R - 0.004, z + 0.046]);
    }
    b.turn([...discs, IRON, [R + 0.004, L - 0.022], [R + 0.004, L - 0.006], ...jointOut(L)], 72, 0.004);
    b.around(6, 0, () => {
      b.box(0, R + 0.012, L / 2, 0.05, 0.024, 0.165, DARK_IRON, 0.006);
      for (const z of [0.05, L - 0.05]) b.bolt(0, R + 0.026, z, 0.0125);
    });
    b.around(6, Math.PI / 6, () => b.box(0, R + 0.01, L / 2, 0.02, 0.01, 0.13, OCHRE, 0.002));
  },
  // Elektronik: helles Blech, Deckel mit Schrauben, Antennen und Stecker
  'brain-1': (b, L, at) => {
    const skin: Tone = { ...tone(0x8a9092, 1, 0.42, 0, 0.25), bare: true };
    b.turn([DARK_IRON, ...JOINT_IN, [R + 0.004, 0.006], [R + 0.004, 0.035], skin, [R, 0.035], [R, L - 0.035], DARK_IRON, [R + 0.004, L - 0.035], [R + 0.004, L - 0.006], ...jointOut(L)]);
    b.around(4, 0, () => {
      b.box(0, R - 0.004, L / 2, 0.15, 0.03, 0.2, paint(0x2f3639, 0.5), 0.006);
      for (const x of [-0.06, 0.06]) for (const z of [-0.082, 0.082]) b.bolt(x, R + 0.011, L / 2 + z, 0.0065);
      b.box(0, R + 0.012, L / 2 - 0.035, 0.07, 0.008, 0.05, GLASS, 0.002);
      for (let i = 0; i < 4; i++) b.box(0, R + 0.014, L / 2 + 0.03 + i * 0.016, 0.085, 0.012, 0.006, STEEL, 0.001);
    });
    // Blattantennen zwischen den Deckeln
    b.around(4, Math.PI / 4, () => {
      b.fin([[R - 0.01, L / 2 - 0.075, L / 2 + 0.075, 0.016], [R + 0.075, L / 2 - 0.005, L / 2 + 0.075, 0.009]], paint(0x23282a, 0.6), 0.02, 0.015);
    });
  }
};
Object.assign(BODY, {
  // Verbundtank: gewickelte Hülle mit schmalen Titanringen
  'body-4': (b: Builder, L: number, at: Along) => {
    const skin = paint(0x2f3437, 0.36);
    const band = paint(0x3a4043, 0.4);
    const ring: Tone = tone(0x8b857c, 1, 0.34);
    const n = Math.round((L - 0.3) / 0.075);
    b.turn([ring, ...JOINT_IN, [R + 0.004, 0.006], [R + 0.004, 0.05], skin, [R - 0.004, 0.06], ...curve(5, (t) => [R - 0.004 + 0.012 * Math.sin((t * Math.PI) / 2), 0.07 + t * 0.08] as const),
      ...Array.from({ length: n }, (_, i): (P | Tone)[] => { const z = 0.15 + ((L - 0.3) * i) / n; return [i % 2 ? skin : band, [R + 0.008, z], [R + 0.008, z + (L - 0.3) / n]]; }).flat(),
      skin, ...curve(5, (t) => [R - 0.004 + 0.012 * Math.cos((t * Math.PI) / 2), L - 0.15 + t * 0.08] as const), ring, [R + 0.004, L - 0.05], [R + 0.004, L - 0.006], ...jointOut(L)], 64, 0.003);
    studs(b, 0.028, 18, 0.0065); studs(b, L - 0.028, 18, 0.0065);
    for (const a of [0, Math.PI]) {
      b.at(new Matrix4().makeRotationZ(a), () => b.box(0, R + 0.012, L / 2, 0.05, 0.016, L - 0.34, skin, 0.006));
      b.decal('lines', a + Math.PI / 2 - 0.62, at(0.5), 0.24, skin);
      b.decal('center', a + Math.PI / 2 + 0.62, at(0.94), 0.1, skin);
    }
  },
  // Sucher: schmale Kragen direkt hinter der Spitze, je Generation andere Augen
  'seek-1': (b: Builder, L: number) => {
    const skin = paint(0x4a5052, 0.5, 0.2);
    b.turn([IRON, ...JOINT_IN, [R + 0.008, 0.006], [R + 0.008, 0.035], skin, [R + 0.002, 0.04], [R + 0.002, L - 0.04], IRON, [R + 0.008, L - 0.035], [R + 0.008, L - 0.006], ...jointOut(L)]);
    b.around(4, Math.PI / 4, () => b.at(new Matrix4().makeRotationX(Math.PI / 2 - 0.5).setPosition(0, R - 0.006, L * 0.52), () => {
      b.turn([GLASS, ...curve(7, (t) => [0.066 * Math.sin((t * Math.PI) / 2), -0.034 - 0.05 * Math.cos((t * Math.PI) / 2)] as const), STEEL, [0.076, -0.034], DARK_IRON, [0.086, -0.02], [0.09, 0.03]], 28, 0.002);
      b.turn([PUPIL, [0, -0.0855], [0.03, -0.0835]], 20, 0);
    }));
    b.around(4, 0, () => { b.box(0, R + 0.004, L / 2, 0.08, 0.014, 0.13, DARK_IRON, 0.004); for (const x of [-0.028, 0.028]) b.bolt(x, R + 0.011, L / 2, 0.0065); });
  },
  'seek-2': (b: Builder, L: number) => {
    const radome = paint(0x85877f, 0.44);
    const skin = paint(0x474d50, 0.5, 0.3);
    b.turn([DARK_IRON, ...JOINT_IN, [R + 0.006, 0.006], [R + 0.006, 0.05], radome, ...curve(10, (t) => [R + 0.004 + 0.02 * Math.sin(t * Math.PI), 0.055 + t * 0.24] as const), DARK_IRON, [R + 0.008, 0.3], [R + 0.008, 0.325],
      skin, [R, 0.33], [R, L - 0.03], IRON, [R + 0.005, L - 0.03], [R + 0.005, L - 0.006], ...jointOut(L)], 72, 0.003);
    b.around(8, 0, () => b.box(0, R + 0.0235, 0.175, 0.012, 0.007, 0.15, IRON, 0.002));
    b.around(16, 0, () => b.bolt(0, R + 0.008, 0.312, 0.0065));
    b.around(4, Math.PI / 4, () => b.box(0, R + 0.006, 0.372, 0.1, 0.016, 0.05, DARK_IRON, 0.004));
  },
  'seek-3': (b: Builder, L: number) => {
    const skin = paint(0x3b4144, 0.48);
    b.turn([DARK_IRON, ...JOINT_IN, [R + 0.003, 0.006], [R + 0.003, 0.03], skin, [R, 0.032], [R, L - 0.03], DARK_IRON, [R + 0.003, L - 0.028], [R + 0.003, L - 0.006], ...jointOut(L)]);
    // schräge Fenster, dahinter die Kamera
    b.around(4, Math.PI / 4, () => {
      b.box(0, R + 0.002, L / 2 + 0.03, 0.16, 0.05, 0.2, skin, 0.01);
      b.at(new Matrix4().makeRotationX(-0.52).setPosition(0, R + 0.018, L / 2 - 0.062), () => {
        b.box(0, 0, 0, 0.142, 0.012, 0.1, IRON, 0.003);
        b.box(0, 0.004, 0, 0.122, 0.01, 0.08, GLASS, 0.002);
        b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0.01, 0), () => b.turn([IRIS, [0.026, -0.001], [0.02, -0.002], PUPIL, [0.018, -0.002], [0, -0.0035]], 24, 0));
      });
      for (const x of [-0.064, 0.064]) b.bolt(x, R + 0.027, L / 2 + 0.105, 0.0055);
    });
  },
  'seek-4': (b: Builder, L: number) => {
    const skin = paint(0x353b3e, 0.5);
    const tile = tone(0x6f7468, 0, 0.6);
    b.turn([IRON, ...JOINT_IN, [R + 0.002, 0.006], [R + 0.002, 0.025], skin, [R, 0.026], [R, L - 0.026], IRON, [R + 0.002, L - 0.025], [R + 0.002, L - 0.006], ...jointOut(L)]);
    // Antennenkacheln rundum
    b.around(8, Math.PI / 8, () => {
      b.box(0, R - 0.002, L / 2, 0.142, 0.022, 0.17, skin, 0.005);
      for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) b.box(-0.045 + i * 0.03, R + 0.009, L / 2 - 0.06 + k * 0.03, 0.022, 0.006, 0.022, tile, 0.0015);
    });
  },
  // Störsender: vier flache Buckel mit Lamellen und Stabantennen
  'jam-1': (b: Builder, L: number) => {
    const skin = paint(0x43494a, 0.52, 0.3);
    const pod = paint(0x565c58, 0.5);
    b.turn([IRON, ...JOINT_IN, [R + 0.006, 0.006], [R + 0.006, 0.04], skin, [R, 0.042], [R, L - 0.042], IRON, [R + 0.006, L - 0.04], [R + 0.006, L - 0.006], ...jointOut(L)]);
    b.around(4, Math.PI / 4, () => {
      b.box(0, R + 0.012, L / 2, 0.13, 0.055, 0.27, pod, 0.018);
      for (let i = 0; i < 6; i++) b.box(0, R + 0.041, L / 2 - 0.085 + i * 0.034, 0.09, 0.012, 0.014, DARK_IRON, 0.002);
    });
    b.around(4, 0, () => {
      b.box(0, R + 0.006, L / 2, 0.06, 0.02, 0.09, DARK_IRON, 0.005);
      b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, R + 0.014, L / 2), () => b.turn([STEEL, [0, -0.1], [0.007, -0.092], RUBBER, [0.005, -0.09], [0.007, -0.014], STEEL, [0.013, -0.012], [0.013, 0.004]], 14, 0.001));
    });
    for (const a of [0, Math.PI]) b.decal('warn', a + 0.4, L - 0.075, 0.05, skin);
  },
  // Trennring: Spannband mit Sprengbolzen, vorne zu, damit die abgeworfene Stufe nicht hohl aussieht
  'split-1': (b: Builder, L: number) => {
    const skin = paint(0x33383b, 0.55, 0.4);
    b.turn([VOID, [0, 0.012], [R - 0.03, 0.012], IRON, [R - 0.03, 0.002], [R - 0.012, -0.004], [R, 0.003], [R + 0.014, 0.01], [R + 0.014, 0.045], skin, [R, 0.045], [R, 0.062],
      OCHRE, [R, 0.062], [R, 0.092], skin, [R, 0.092], [R, L - 0.02], ...jointOut(L)], 72, 0.003);
    b.around(8, Math.PI / 8, () => {
      b.box(0, R + 0.02, 0.028, 0.05, 0.022, 0.03, DARK_IRON, 0.004);
      b.bolt(-0.016, R + 0.031, 0.028, 0.0075); b.bolt(0.016, R + 0.031, 0.028, 0.0075);
    });
    for (const a of [0, Math.PI]) b.decal('warn', a + 0.4, L - 0.032, 0.05, skin);
  },
  // offener Gitterring
  'split-2': (b: Builder, L: number) => {
    const bar: Tone = { ...tone(0x6d7377, 1, 0.4), bare: true };
    b.turn([VOID, [0, 0.016], [R - 0.03, 0.016], IRON, [R - 0.03, 0.002], [R - 0.012, -0.004], [R, 0.003], [R + 0.01, 0.008], [R + 0.01, 0.036], [R - 0.03, 0.036], [R - 0.03, 0.02], VOID, [0, 0.02]], 64, 0.003);
    b.turn([VOID, [0, L - 0.05], [R - 0.03, L - 0.05], IRON, [R - 0.03, L - 0.054], [R, L - 0.054], ...jointOut(L)], 64, 0.003);
    const n = 8;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const a0 = (i / n) * 2 * Math.PI;
      rod(b, bar, [(R - 0.014) * Math.cos(a0), (R - 0.014) * Math.sin(a0), 0.03], [(R - 0.014) * Math.cos(a0 + (s * Math.PI) / n), (R - 0.014) * Math.sin(a0 + (s * Math.PI) / n), L - 0.05], 0.017);
    }
    b.around(n, 0, () => b.bolt(0, R + 0.008, 0.022, 0.009));
  },
  // Gitterstück: vier Holme mit Kreuzstreben, man sieht hindurch
  'truss-1': (b: Builder, L: number) => lattice(b, L, { ...tone(0x7a8083, 1, 0.4), bare: true }, 0.026, 0.015),
  // Kastenträger: dicke Holme, gelochte Bleche
  'truss-2': (b: Builder, L: number) => {
    const plate = paint(0x565d58, 0.55, 0.3);
    lattice(b, L, { ...tone(0x5c6164, 1, 0.45), bare: true }, 0.046, 0);
    const n = Math.max(2, Math.round((L - 0.1) / 0.2));
    const step = (L - 0.1) / n;
    b.around(4, 0, () => {
      b.box(0, BEAM, L / 2, 2 * BEAM - 0.03, 0.012, L - 0.09, plate, 0.003);
      for (let i = 0; i < n; i++) b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, BEAM + 0.004, 0.05 + (i + 0.5) * step), () =>
        b.turn([IRON, [0.072, 0.004], [0.072, -0.008], [0.056, -0.008], VOID, [0.052, -0.003], [0, -0.003]], 28, 0.002));
      for (const x of [-0.12, 0.12]) for (const z of [0.09, L - 0.09]) b.bolt(x, BEAM + 0.007, z, 0.009);
    });
  },
  // Heckkegel: läuft spitz zu, mit kleinem Auslass
  'tail-1': (b: Builder, L: number) => {
    const skin = paint(0x656a66, 0.52, 0.5);
    b.turn([IRON, ...JOINT_IN, [R + 0.004, 0.006], [R + 0.004, 0.034], skin, ...curve(14, (t) => [0.045 + (R - 0.045) * Math.cos((t * Math.PI) / 2) ** 0.8, 0.036 + t * (L - 0.06)] as const),
      STEEL, [0.047, L - 0.022], [0.047, L], [0.034, L], VOID, [0.032, L - 0.03], [0, L - 0.03]], 64, 0.003);
    studs(b, 0.02, 14, 0.0065);
    b.around(2, 0, () => strut(b, R + 0.004, 0.07, 0.15, L * 0.66, 0.012, skin));
  },
  // Prallblech: ausgestellter Kragen mit Hitzespuren vorne, Rippen dahinter
  'shield-1': (b: Builder, L: number) => {
    const wide = R + 0.15;
    b.turn([IRON, ...JOINT_IN, [R + 0.006, 0.006], heat(0.2), [R + 0.05, 0.01], heat(0.5), [R + 0.1, 0.026], heat(0.8), [wide, 0.056], STEEL, [wide + 0.006, 0.062], [wide + 0.002, 0.07], DARK_IRON, [R + 0.1, 0.044], [R + 0.05, 0.03], [R + 0.01, 0.028], IRON, [R + 0.01, L - 0.006], ...jointOut(L)], 72, 0.003);
    b.around(12, 0, () => { strut(b, R + 0.012, L - 0.016, wide - 0.012, 0.066, 0.014, IRON); b.bolt(0, R + 0.02, 0.012, 0.007); });
  },
  // Kreiselblock: blankes Schwungrad in einem offenen Ring, dazu drei Motoren
  'gyro-1': (b: Builder, L: number) => {
    const skin = paint(0x3f474a, 0.5, 0.3);
    const wheel: Tone = tone(0xa58a55, 1, 0.3);
    const [a, c] = [0.085, L - 0.085];
    b.turn([IRON, ...JOINT_IN, [R + 0.006, 0.006], [R + 0.006, 0.03], skin, [R, 0.032], [R, a], IRON, [R - 0.05, a + 0.004], VOID, [R - 0.06, a + 0.01], [R - 0.06, c - 0.01], IRON, [R - 0.05, c - 0.004], [R, c], skin, [R, c], [R, L - 0.032], IRON, [R + 0.006, L - 0.03], [R + 0.006, L - 0.006], ...jointOut(L)], 72, 0.003);
    const mid = L / 2;
    b.turn([wheel, [R - 0.058, mid - 0.05], [R - 0.012, mid - 0.05], [R - 0.004, mid - 0.04], STEEL, [R - 0.004, mid - 0.012], DARK_IRON, [R - 0.014, mid - 0.008], [R - 0.014, mid + 0.008], STEEL, [R - 0.004, mid + 0.012], wheel, [R - 0.004, mid + 0.04], [R - 0.012, mid + 0.05], [R - 0.058, mid + 0.05]], 72, 0.002);
    b.around(3, Math.PI / 2, () => {
      b.box(0, R + 0.012, mid, 0.09, 0.05, L - 0.06, skin, 0.008);
      b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, R + 0.036, mid), () => b.turn([OCHRE, [0, -0.012], [0.024, -0.012], IRON, [0.03, -0.008], [0.032, 0.006]], 20, 0.002));
      for (const x of [-0.032, 0.032]) for (const z of [0.045, L - 0.045]) b.bolt(x, R + 0.037, z, 0.0065);
    });
  },
  // Gelenk: Faltenbalg zwischen zwei Flanschen, vier Stellzylinder
  'joint-1': (b: Builder, L: number) => {
    const skin = paint(0x474f50, 0.5, 0.3);
    const [a, c] = [0.075, L - 0.075];
    const folds = 5;
    b.turn([IRON, ...JOINT_IN, [R + 0.008, 0.006], [R + 0.008, 0.028], skin, [R, 0.03], [R, a], ...Array.from({ length: folds }, (_, i): (P | Tone)[] => {
      const z = a + (i * (c - a)) / folds;
      const w = (c - a) / folds;
      return [RUBBER, [R - 0.042, z + 0.002], [R - 0.008, z + w * 0.42], [R - 0.008, z + w * 0.58], [R - 0.042, z + w - 0.002]];
    }).flat(), skin, [R, c], [R, L - 0.03], IRON, [R + 0.008, L - 0.028], [R + 0.008, L - 0.006], ...jointOut(L)], 64, 0.003);
    b.around(4, Math.PI / 4, () => {
      for (const z of [a - 0.022, c + 0.022]) { b.box(0, R + 0.016, z, 0.056, 0.04, 0.04, IRON, 0.006); b.bolt(0, R + 0.036, z, 0.01); }
      rod(b, DARK_IRON, [0, R + 0.018, a - 0.01], [0, R + 0.018, L / 2 + 0.015], 0.03);
      rod(b, STEEL, [0, R + 0.018, L / 2], [0, R + 0.018, c + 0.01], 0.016);
    });
    b.around(12, 0.13, () => { b.bolt(0, R + 0.008, 0.017, 0.006); b.bolt(0, R + 0.008, L - 0.017, 0.006); });
  },
  'mount-2': (b: Builder, L: number) => spread(b, L, 2, 0x5a5f58),
  'mount-3': (b: Builder, L: number) => spread(b, L, 3, 0x50585b),
  'mount-4': (b: Builder, L: number) => spread(b, L, 4, 0x4a5054),
  'bus-1': (b: Builder, L: number) => tray(b, L, 2, 0x6b6a5c),
  'bus-2': (b: Builder, L: number) => tray(b, L, 3, 0x5c6262)
});
/** Mehrfachträger: der gleiche Kegel nach vorn gedreht, darauf Klammern und Kabel, die sich lösen */
function tray(b: Builder, L: number, n: number, hex: number): void {
  const [scale, off] = SEATS[n]!;
  const r = R * scale;
  const cone = 0.26;
  // halbe Drehung um die Hochachse: Die Plätze bleiben links und rechts gleich
  b.at(new Matrix4().makeRotationY(Math.PI).setPosition(0, 0, cone), () => spread(b, cone, n, hex));
  // dahinter das Gerät, das im richtigen Moment loslässt
  b.turn([IRON, ...JOINT_IN.map(([q, z]) => [q, z + cone] as const), [R + 0.004, cone + 0.012], paint(hex, 0.5, 0.35), [R, cone + 0.014], [R, L - 0.03], IRON, [R + 0.006, L - 0.028], [R + 0.006, L - 0.006], ...jointOut(L)], 72, 0.003);
  b.around(6, 0.3, () => b.box(0, R + 0.006, (cone + L) / 2, 0.075, 0.016, 0.075, DARK_IRON, 0.006));
  b.around(6, 0.3, () => { for (const x of [-0.026, 0.026]) b.bolt(x, R + 0.015, (cone + L) / 2, 0.005); });
  b.around(n, n === 2 ? 0 : Math.PI / 2, () => {
    // Klammer über die Naht zum Kopf, daneben das Kabel
    b.at(new Matrix4().setPosition(0, off, 0), () => {
      for (const x of [-0.05, 0.05]) b.box(x, r + 0.012, 0.018, 0.022, 0.02, 0.058, STEEL, 0.004);
    });
    rod(b, DARK_IRON, [0.03, off + r + 0.012, 0.02], [0.03, R + 0.012, cone + 0.03], 0.008);
  });
}
/** halbe Breite eines Gitterstücks */
const BEAM = 0.148;
/** Endringe, vier Holme und dazwischen Kreuze (size 0 = keine) */
export function lattice(b: Builder, L: number, bar: Tone, beam: number, size: number): void {
  for (const [z, s] of [[0, 1], [L, -1]] as const) b.turn([VOID, ...((s > 0 ? [[0, z + 0.016], [R - 0.03, z + 0.016], IRON, ...JOINT_IN, [R + 0.006, 0.008], [R + 0.006, 0.036], [R - 0.04, 0.036], VOID, [0, 0.03]]
    : [[0, z - 0.03], [R - 0.04, z - 0.036], IRON, [R - 0.04, z - 0.036], [R + 0.006, z - 0.036], [R + 0.006, z - 0.008], ...jointOut(L), VOID, [0, z - 0.012]]) as (P | Tone)[])], 64, 0.003);
  for (const x of [-BEAM, BEAM]) for (const y of [-BEAM, BEAM]) b.box(x, y, L / 2, beam, beam, L - 0.05, bar, beam * 0.2);
  b.around(12, 0.13, () => { b.bolt(0, R + 0.005, 0.022, 0.0075); b.bolt(0, R + 0.005, L - 0.022, 0.0075); });
  if (!size) return;
  const n = Math.max(2, Math.round((L - 0.08) / 0.21));
  const step = (L - 0.08) / n;
  b.around(4, 0, () => {
    for (let i = 0; i < n; i++) {
      const [z0, z1] = [0.04 + i * step, 0.04 + (i + 1) * step];
      rod(b, bar, [-BEAM, BEAM, z0], [BEAM, BEAM, z1], size);
      rod(b, bar, [BEAM, BEAM, z0], [-BEAM, BEAM, z1], size);
      if (i) rod(b, bar, [-BEAM, BEAM, z0], [BEAM, BEAM, z0], size);
    }
  });
}
/** Plätze der Antriebe hinter einem Halter oder der Köpfe vor einem Mehrfachträger: Verkleinerung und Abstand von der Achse */
const SEATS: Record<number, readonly [scale: number, off: number]> = { 1: [1, 0], 2: [0.68, 0.172], 3: [0.6, 0.188], 4: [0.55, 0.2] };
export const seatsOf = (holder: SectionId | undefined): { x: number; y: number; scale: number }[] => {
  const n = (holder && ['mount', 'bus'].includes(sectionPart(holder).kind) && sectionPart(holder).count) || 1;
  const [scale, off] = SEATS[n]!;
  const from = n === 2 ? 0 : n === 3 ? Math.PI / 2 : Math.PI / 4;
  return Array.from({ length: n }, (_, i) => ({ x: Math.cos(from + (i / n) * 2 * Math.PI) * off, y: Math.sin(from + (i / n) * 2 * Math.PI) * off, scale }));
};
/** Halter: eine Hülle, die sich auf mehrere Anschlüsse verteilt */
function spread(b: Builder, L: number, n: number, hex: number): void {
  const [scale, off] = SEATS[n]!;
  const skin = paint(hex, 0.52, 0.3);
  const r = R * scale;
  b.turn([IRON, ...JOINT_IN, [R + 0.008, 0.006], [R + 0.008, 0.038], skin, [R, 0.04], ...curve(5, (t) => [R - 0.05 * t * t, 0.05 + t * 0.09] as const), VOID, [0, 0.15]], 72, 0.003);
  b.around(n, n === 2 ? 0 : n === 3 ? Math.PI / 2 : Math.PI / 4, () => {
    // schief gezogener Kegel vom Rumpf zum Anschluss
    const slide = (z: number) => off * Math.min(1, Math.max(0, (z - 0.05) / (L - 0.09)));
    const rows = curve(7, (t) => { const s = t * t * (3 - 2 * t); return [R * 0.93 + (r + 0.006 - R * 0.93) * s, 0.05 + t * (L - 0.09)]; });
    for (let i = 0; i + 1 < rows.length; i++) {
      const [p, q] = [rows[i]!, rows[i + 1]!];
      const [y0, y1] = [slide(p[1]), slide(q[1])];
      const m = new Matrix4().set(1, 0, 0, 0, 0, 1, (y1 - y0) / (q[1] - p[1]), y0 - ((y1 - y0) / (q[1] - p[1])) * p[1], 0, 0, 1, 0, 0, 0, 0, 1);
      b.at(m, () => b.turn([skin, p, q], 40, 0));
    }
    b.at(new Matrix4().setPosition(0, off, 0), () => {
      b.turn([IRON, [r + 0.006, L - 0.04], [r + 0.012, L - 0.036], [r + 0.012, L - 0.006], [r - 0.01, L - 0.002], DARK_IRON, [r - 0.02, L - 0.004], [0, L - 0.004]], 48, 0.002);
      b.around(10, 0.2, () => b.bolt(0, r + 0.012, L - 0.021, 0.0065));
    });
  });
  studs(b, 0.022, 14, 0.0065);
}
/** Verkleidung zwischen Antrieb und Trennring: so lang, vorne so weit, dazwischen so dick, dass die Düse hineinpasst */
const SKIRTS: Record<string, readonly [length: number, front: number, wide: number]> = {
  'engine-1': [0.46, R, R], 'engine-2': [0.6, R, R + 0.058], 'engine-3': [0.3, 0.286, 0.27], 'engine-4': [0.25, 0.244, 0.236], 'engine-5': [0.42, 0.262, 0.275],
  'engine-6': [0.55, 0.2, R], 'engine-7': [0.44, R, R + 0.03], 'engine-8': [0.34, 0.27, 0.285], 'engine-9': [0.46, R, R + 0.036],
  'bell-1': [0.32, R, R], 'bell-2': [0.35, 0.249, 0.249], 'bell-3': [0.25, 0.237, 0.237], 'bell-4': [0.47, R, R], 'bell-5': [0.57, R, R],
  'bell-6': [0.35, 0.236, 0.236], 'bell-7': [0.31, R, R], 'can-1': [0.24, R, R], 'can-2': [0.24, R, R]
};
export const skirtOf = (id: SectionId | undefined) => (id ? SKIRTS[id] : undefined);
/** endet hinten bei z = 0 am Trennring */
export function skirt(open: boolean, long: number, front: number, wide: number, space = false): (b: Builder) => void {
  const skin = space ? paint(0xb3b4ac, 0.5, 0.45) : paint(0x4a5054, 0.52, 0.6);
  const at = (t: number) => (t < 0.35 ? front + (wide - front) * (t / 0.35) : t < 0.72 ? wide : wide + (R - wide) * ((t - 0.72) / 0.28)) + 0.003;
  if (!open) return (b) => {
    b.turn([IRON, [front - 0.006, -long], [front + 0.012, -long], [front + 0.012, -long + 0.03], skin, ...curve(16, (t) => [at(t), -long + 0.032 + t * (long - 0.06)] as const),
      IRON, [R + 0.012, -0.026], [R + 0.012, -0.002], [R - 0.02, -0.002], VOID, ...curve(8, (t) => [at(1 - t) - 0.012, -0.01 - t * (long - 0.02)] as const)], 72, 0.003, 0.2);
    const n = 12;
    // Längsspanten und Entlüftung für den Start der oberen Stufe
    b.around(n, 0, () => {
      for (let k = 0; k < 4; k++) {
        const t0 = 0.06 + k * 0.22;
        const t1 = t0 + 0.215;
        strut(b, at(t0) + 0.003, -long + 0.032 + t0 * (long - 0.06), at(t1) + 0.003, -long + 0.032 + t1 * (long - 0.06), 0.011, skin);
      }
    });
    b.around(4, Math.PI / 4, () => b.box(0, wide + 0.001, -long * 0.5, 0.07, 0.012, 0.09, VOID, 0.003));
    b.around(16, 0.1, () => b.bolt(0, front + 0.012, -long + 0.015, 0.007));
  };
  const bar: Tone = { ...tone(0x6d7377, 1, 0.4), bare: true };
  return (b) => {
    b.turn([IRON, [front - 0.012, -long], [front + 0.012, -long], [front + 0.012, -long + 0.03], [front - 0.012, -long + 0.03], [front - 0.012, -long]], 64, 0.003);
    const n = 8;
    const wideOf = Math.max(wide, R) + 0.004;
    b.turn([IRON, [wideOf - 0.01, -long * 0.5 - 0.01], [wideOf + 0.008, -long * 0.5 - 0.01], [wideOf + 0.008, -long * 0.5 + 0.01], [wideOf - 0.01, -long * 0.5 + 0.01], [wideOf - 0.01, -long * 0.5 - 0.01]], 64, 0.002);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const p = (q: number, rr: number, z: number): V => [rr * Math.cos((q * Math.PI) / n), rr * Math.sin((q * Math.PI) / n), z];
      rod(b, bar, p(2 * i, front, -long + 0.02), p(2 * i + s, wideOf, -long * 0.5), 0.017);
      rod(b, bar, p(2 * i + s, wideOf, -long * 0.5), p(2 * i, R - 0.01, 0.01), 0.017);
    }
  };
}
