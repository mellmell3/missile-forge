/** Raketen: Flügel, Ruder und was sonst aussen sitzt */
import { Matrix4 } from 'three';
import type { FinId } from '../core/parts.ts';
import { type Along, Builder, curve, DARK_IRON, heat, hoop, IRON, LAP, OCHRE, OLIVE, paint, R, RACK_AXIS, RED, rod, SOOT, STEEL, tone, type Tone, type V, VOID } from './missile-kit.ts';

/** Kränze um den eigenen Mittelpunkt; blade = ein bewegliches Ruder oder ein Zusatz, radial +Y */
export interface FinPlan {
  /** y(m) = Abstand von der Achse mit angepasster Spannweite; ring zeichnet rundherum */
  fixed?(b: Builder, y: Along, ring: Ring): void;
  blade?(b: Builder, y: Along): void;
  /** Klappflügel: blade liegt eingeklappt nach hinten, Gelenk bei [y, z] */
  hinge?: readonly [number, number];
  /** Bremsklappe: am gleichen Gelenk, aber nur auf Befehl offen und nicht ganz senkrecht */
  flap?: true;
  /** Landebeine: Winkel ums Gelenk angelegt und ausgeklappt (0 = quer weg, minus = nach vorn), dazu eine Strebe von [y, z] am Rumpf bis so weit draussen am Bein */
  swing?: { shut: number; open: number; strut: readonly [number, number]; out: number };
  /** Zusätze, die abfallen: Abstand ihrer Achse und Lage der Düse */
  pod?: readonly [number, number];
}
type Ring = (draw: (i: number) => void) => void;
const WING_TONES = { klein: paint(0x363c3f, 0.66), delta: paint(0x4d5453, 0.66, 0.55), kreuz: paint(0x434944, 0.66, 0.5) };
const PLY = paint(0x8f7850, 0.62, 0.5);
const PLY_EDGE = paint(0x6b5636, 0.66);
const boss = (b: Builder, ring: Ring, z: number, size = 0.055): void => {
  ring(() => {
    const m = new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, R, z);
    b.at(m, () => b.turn([IRON, [0, -0.02], [size * 0.8, -0.02], [size, -0.006], [size, 0.02]], 24, 0.003));
  });
};
export const FINS: Record<Exclude<FinId, 'strap-1' | 'strap-2' | 'strap-3' | 'vane-1' | 'vane-2' | 'wing-6' | 'sun-1' | 'sun-2' | 'dish-1' | 'leg-1'>, FinPlan> = {
  // Leitwerk aus Blech: Holm, Rippen, Nieten, am Ende eine kleine Endscheibe
  'fin-1': {
    fixed: (b, _y, ring) => {
      hoop(b, OLIVE, R, -0.01, 0.38, 0.006);
      for (const z of [-0.18, 0.16]) { hoop(b, IRON, R + 0.004, z, 0.022, 0.005); }
      boss(b, ring, 0, 0.045);
      ring(() => { for (const x of [-0.026, 0.026]) for (const z of [-0.14, -0.07, 0.07, 0.13]) b.bolt(x, R + 0.006, z, 0.0055); });
    },
    blade: (b, y) => {
      const tip = y(0.36);
      b.fin([[R + 0.018, -0.17, 0.17, 0.022], [tip, -0.09, 0.18, 0.018]], OLIVE, 0.02, 0.016);
      b.box(0, tip, 0.045, 0.1, 0.007, 0.27, OLIVE, 0.002);
      for (const u of [0.32, 0.62]) for (const s of [-1, 1]) b.box(s * 0.0105, R + 0.018 + (tip - R) * u, 0.035, 0.005, 0.012, 0.25, LAP, 0.0015);
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.box(s * 0.0125, R + 0.05 + (tip - R - 0.08) * (i / 5), 0.0, 0.004, 0.006, 0.006, STEEL, 0.001);
      b.box(0, R + 0.03, -0.01, 0.036, 0.026, 0.16, IRON, 0.006);
    }
  },
  'fin-2': {
    fixed: (b, y, ring) => {
      hoop(b, WING_TONES.delta, R, 0.01, 0.26, 0.008);
      boss(b, ring, 0, 0.05);
    },
    blade: (b, y) => {
      b.fin([[R + 0.025, -0.1, 0.15, 0.028], [y(0.5), -0.1, 0.1, 0.012]], paint(0x3b4143, 0.5), 0.03, 0.03);
      b.box(0, R + 0.03, 0, 0.045, 0.03, 0.12, IRON, 0.006);
    }
  },
  // Sperrholz: heller Lack auf Birke, mit Leisten und Nägeln
  'fin-6': {
    fixed: (b, _y, ring) => {
      hoop(b, OLIVE, R, 0, 0.3, 0.007);
      ring(() => { for (const x of [-0.024, 0.024]) b.box(x, R + 0.02, 0, 0.022, 0.034, 0.4, PLY_EDGE, 0.004); });
    },
    blade: (b, y) => {
      b.fin([[R + 0.012, -0.28, 0.24, 0.024], [y(0.2), -0.17, 0.24, 0.022], [y(0.38), -0.02, 0.23, 0.018]], PLY, 0.02, 0.014);
      for (const z of [0.02, 0.14]) for (const s of [-1, 1]) b.box(s * 0.013, (R + y(0.36)) / 2 + 0.01, z, 0.008, y(0.33) - R, 0.022, PLY_EDGE, 0.002);
      for (const z of [-0.12, -0.02, 0.08, 0.18]) for (const s of [-1, 1]) b.box(s * 0.036, R + 0.024, z, 0.004, 0.009, 0.009, STEEL, 0.001);
    }
  },
  // Entenflügel: kleine Dreiecke, die ganz schwenken
  'fin-4': {
    fixed: (b, y, ring) => {
      hoop(b, WING_TONES.klein, R, 0.01, 0.2, 0.007);
      boss(b, ring, 0.01, 0.046);
    },
    blade: (b, y) => {
      b.fin([[R + 0.022, -0.11, 0.12, 0.024], [y(0.16), -0.02, 0.11, 0.017], [y(0.33), 0.065, 0.115, 0.009]], paint(0x3b4144, 0.5), 0.03, 0.02);
      b.box(0, R + 0.03, 0.01, 0.04, 0.026, 0.1, IRON, 0.006);
    }
  },
  // Klappruder: liegen flach nach hinten am Rumpf, bis die Rakete unterwegs ist
  'fin-5': {
    hinge: [R + 0.04, 0.0],
    fixed: (b, y, ring) => {
      const skin = WING_TONES.klein;
      const long = y(0.5) - R;
      hoop(b, skin, R, -0.05, 0.13, 0.009);
      hoop(b, IRON, R, long + 0.03, 0.03, 0.009);
      ring(() => {
        // Mulde, Gelenkbock und Feder
        b.box(0, R + 0.002, long / 2 + 0.02, 0.075, 0.02, long + 0.03, skin, 0.006);
        b.box(0, R + 0.0125, long / 2 + 0.04, 0.034, 0.003, long - 0.06, VOID, 0.001);
        for (const x of [-0.03, 0.03]) {
          b.box(x, R + 0.032, 0, 0.018, 0.06, 0.13, IRON, 0.006);
          b.at(new Matrix4().makeRotationZ(x > 0 ? -Math.PI / 2 : Math.PI / 2).setPosition(x + Math.sign(x) * 0.009, R + 0.04, 0), () => b.bolt(0, 0, 0, 0.014));
        }
      });
    },
    blade: (b, y) => {
      const y0 = R + 0.04;
      const top = y(0.5);
      b.fin([[y0 - 0.022, -0.075, 0.05, 0.028], [y0 + 0.07, -0.11, 0.075, 0.024], [top, -0.06, 0.06, 0.012]], paint(0x4a5256, 0.5, 0.2), 0.04, 0.03);
      b.box(0, y0 + 0.002, -0.005, 0.036, 0.045, 0.12, IRON, 0.007);
    }
  },
  'fin-3': {
    fixed: (b, y, ring) => {
      hoop(b, WING_TONES.kreuz, R, 0, 0.2, 0.01);
      boss(b, ring, 0, 0.06);
    },
    blade: (b, y) => {
      // Gitterruder: Rahmen mit Rautengitter
      const y0 = R + 0.1;
      const h = y(0.46) - y0;
      const w = 0.3;
      const d = 0.085;
      const bar = 0.012;
      const lattice: Tone = { ...tone(0x3b4043, 0.8, 0.62), bare: true };
      const frame: Tone = { ...tone(0x44494c, 0.85, 0.6), bare: true };
      const mid = y0 + h / 2;
      b.box(0, R + 0.05, 0, 0.055, 0.13, 0.07, IRON, 0.008);
      for (const s of [-1, 1]) {
        b.box((s * w) / 2, mid, 0, bar * 1.5, h + bar, d + 0.012, frame, 0.004);
        b.box(0, mid + (s * h) / 2, 0, w, bar * 1.5, d + 0.012, frame, 0.004);
      }
      const step = 0.12;
      for (const s of [-1, 1]) {
        for (let k = -h; k < w + h; k += step) {
          // Gerade x = -w/2 + k ± y, auf den Rahmen gekürzt
          const y1 = Math.max(0, -k);
          const y2 = Math.min(h, w - k);
          if (y2 - y1 < 0.02) continue;
          const c = (y1 + y2) / 2;
          const m = new Matrix4().makeRotationZ((-s * Math.PI) / 4).setPosition(s * (-w / 2 + k + c), y0 + c, 0);
          b.at(m, () => b.box(0, 0, 0, bar * 0.55, (y2 - y1) * Math.SQRT2, d, lattice, 0.001));
        }
      }
    }
  },
  'wing-1': {
    fixed: (b, y, ring) => {
      hoop(b, IRON, R, -0.55, 0.05, 0.009);
      hoop(b, IRON, R, 0.55, 0.05, 0.009);
      ring(() => {
        b.fin([[R - 0.02, -0.6, 0.6, 0.034], [y(0.13), -0.42, 0.58, 0.016]], OLIVE, 0.05, 0.03);
        b.box(0, R + 0.008, 0, 0.07, 0.026, 1.0, LAP, 0.007);
        for (let i = 0; i < 5; i++) for (const x of [-0.026, 0.026]) b.bolt(x, R + 0.021, -0.42 + i * 0.21, 0.0055);
      });
    }
  },
  'wing-2': {
    fixed: (b, y, ring) => {
      const root = 1.5;
      const z0 = -root / 2;
      const z1 = root / 2;
      hoop(b, WING_TONES.delta, R, z0 + 0.09, 0.06, 0.01);
      hoop(b, IRON, R, z1 - 0.03, 0.05, 0.01);
      ring(() => {
        // langer Vorläufer, dann die grosse Fläche
        b.fin([[R - 0.02, z0, z1, 0.05], [R + 0.05, z0 + 0.24, z1, 0.04], [y(0.26), z0 + root * 0.52, z1, 0.028], [y(0.52), z0 + root * 0.8, z1, 0.014]],
          WING_TONES.delta, 0.07, 0.03);
        b.box(0, R + 0.008, 0.1, 0.085, 0.03, root - 0.24, paint(0x4a5150), 0.008);
        for (let i = 0; i < 6; i++) for (const x of [-0.033, 0.033]) b.bolt(x, R + 0.023, z0 + 0.32 + (i * (root - 0.46)) / 5, 0.006);
      });
    }
  },
  'wing-3': {
    fixed: (b, y, ring) => {
      for (const z of [-0.36, 0.36]) {
        hoop(b, IRON, R, z, 0.07, 0.014);
        b.around(12, 0.13, () => b.bolt(0, R + 0.014, z, 0.009));
      }
      hoop(b, WING_TONES.kreuz, R, 0, 0.62, 0.007);
      ring(() => {
        b.fin([[R - 0.01, -0.42, 0.4, 0.052], [y(0.3), -0.2, 0.4, 0.036], [y(0.8), 0.14, 0.42, 0.014]], WING_TONES.kreuz, 0.075, 0.04);
        b.box(0, R + 0.018, 0.01, 0.1, 0.05, 0.66, paint(0x363b3a), 0.012);
        for (let i = 0; i < 4; i++) for (const x of [-0.036, 0.036]) b.bolt(x, R + 0.043, -0.25 + i * 0.17, 0.008);
        b.box(0, y(0.8), 0.28, 0.022, 0.022, 0.32, IRON, 0.006);
      });
    }
  },
  // Ringflügel auf vier Stegen
  'wing-4': {
    fixed: (b, y) => {
      const r = y(0.36);
      const skin = paint(0x4a5257, 0.5, 0.3);
      const thick = 0.013;
      hoop(b, IRON, R, -0.1, 0.05, 0.011);
      hoop(b, IRON, R, 0.1, 0.05, 0.011);
      b.around(12, 0.13, () => { b.bolt(0, R + 0.011, -0.1, 0.0075); b.bolt(0, R + 0.011, 0.1, 0.0075); });
      // Querschnitt wie ein Tragflügel: vorn rund, hinten spitz
      b.turn([STEEL, [r, -0.18], [r + thick * 0.8, -0.165], skin, [r + thick * 0.8, -0.165], [r + thick, -0.12], [r + thick * 0.7, 0.05], IRON, [r + thick * 0.4, 0.12], [r + 0.002, 0.18]], 72, 0.002);
      b.turn([IRON, [r + 0.002, 0.18], [r - thick * 0.4, 0.12], skin, [r - thick * 0.5, 0.05], [r - thick * 0.7, -0.12], STEEL, [r - thick * 0.6, -0.165], [r, -0.18]], 72, 0.002);
      b.around(4, Math.PI / 4, () => {
        b.fin([[R - 0.01, -0.15, 0.15, 0.03], [(R + r) / 2, -0.11, 0.13, 0.02], [r - 0.004, -0.12, 0.12, 0.022]], paint(0x363c3f, 0.6), 0.05, 0.03);
        b.box(0, r + thick, 0, 0.05, 0.012, 0.16, IRON, 0.004);
        for (const z of [-0.055, 0.055]) b.bolt(0, r + thick + 0.006, z, 0.007);
      });
    }
  },
  // Klappflügel: lange schmale Flügel, die unter dem Jet nach hinten liegen
  'wing-5': {
    hinge: [R + 0.045, 0.03],
    fixed: (b, _, ring) => {
      const skin = paint(0x3f464a, 0.55, 0.3);
      hoop(b, IRON, R, -0.2, 0.06, 0.012);
      hoop(b, IRON, R, 0.76, 0.05, 0.01);
      ring(() => {
        // Mulde und Gelenkbock
        b.box(0, R + 0.008, 0.28, 0.1, 0.024, 0.94, skin, 0.007);
        b.box(0, R + 0.0205, 0.38, 0.04, 0.003, 0.7, VOID, 0.001);
        for (const x of [-0.034, 0.034]) {
          b.box(x, R + 0.04, -0.05, 0.02, 0.07, 0.22, IRON, 0.006);
          b.at(new Matrix4().makeRotationZ(x > 0 ? -Math.PI / 2 : Math.PI / 2).setPosition(x + Math.sign(x) * 0.01, R + 0.045, 0.03), () => b.bolt(0, 0, 0, 0.017));
          for (let i = 0; i < 6; i++) b.bolt(Math.sign(x) * 0.041, R + 0.02, 0.14 + i * 0.115, 0.006);
        }
      });
    },
    blade: (b, y) => {
      const top = y(0.8);
      const skin = paint(0x565e61, 0.5, 0.2);
      const y0 = R + 0.045;
      b.fin([[y0 - 0.03, -0.14, 0.05, 0.03], [y0 + 0.08, -0.17, 0.0, 0.026], [top, -0.135, -0.035, 0.012]], skin, 0.05, 0.03);
      b.box(0, y0 + 0.005, -0.045, 0.04, 0.05, 0.16, IRON, 0.008);
      b.box(0, top - 0.004, -0.085, 0.018, 0.018, 0.12, DARK_IRON, 0.004);
    }
  },
  // Bremsklappen wie an den alten Sturzkampfbombern: gelochte Bleche, innen rot
  'brake-1': {
    hinge: [R + 0.024, 0],
    flap: true,
    fixed: (b, y, ring) => {
      const long = y(0.31) - R;
      hoop(b, IRON, R, -0.06, 0.07, 0.012);
      ring(() => {
        b.box(0, R - 0.008, long / 2 + 0.02, 0.17, 0.036, long + 0.05, paint(0x33393c, 0.6), 0.008);
        for (const x of [-0.062, 0.062]) {
          b.box(x, R + 0.02, -0.012, 0.026, 0.036, 0.06, IRON, 0.006);
          b.at(new Matrix4().makeRotationZ(x > 0 ? -Math.PI / 2 : Math.PI / 2).setPosition(x + Math.sign(x) * 0.013, R + 0.024, 0), () => b.bolt(0, 0, 0, 0.012));
        }
        // Zylinder, der die Klappe drückt
        b.at(new Matrix4().makeRotationX(0).setPosition(0, R + 0.012, 0), () => b.turn([STEEL, [0, 0.03], [0.011, 0.03], [0.011, 0.15], IRON, [0.007, 0.152], [0.007, 0.2], [0, 0.2]], 16, 0.002));
      });
    },
    blade: (b, y) => {
      const y0 = R + 0.024;
      const top = y(0.31);
      const skin = paint(0x4c5458, 0.55, 0.4);
      const h = top - y0;
      b.box(0, y0 + h / 2 + 0.01, -0.006, 0.172, h - 0.02, 0.01, skin, 0.003);
      b.box(0, y0 + h / 2 + 0.01, 0.002, 0.166, h - 0.026, 0.008, RED, 0.002);
      b.box(0, y0, 0, 0.09, 0.022, 0.022, IRON, 0.006);
      // Rippen und Löcher
      for (const x of [-0.076, 0, 0.076]) b.box(x, y0 + h / 2 + 0.008, 0.011, 0.008, h - 0.04, 0.014, RED, 0.002);
      const rows = Math.max(3, Math.round((h - 0.05) / 0.062));
      for (let i = 0; i < rows; i++) for (const x of [-0.038, 0.038]) {
        const at = y0 + 0.05 + ((h - 0.08) * i) / (rows - 1);
        b.at(new Matrix4().setPosition(x, at, 0), () => {
          b.turn([VOID, [0, -0.0125], [0.0185, -0.0125], IRON, [0.0185, -0.0125], [0.0225, -0.011]], 20, 0.001);
          b.turn([IRON, [0.0225, 0.0065], [0.0185, 0.0075], VOID, [0.0185, 0.0075], [0, 0.0075]], 20, 0.001);
        });
      }
    }
  },
  // Zusatzraketen: eigener kleiner Körper auf zwei Haltern
  'boost-1': { pod: [R + 0.155, 0.45], blade: (b) => strapOn(b, 0.115, 0.92, 0x5b6052) },
  'boost-2': { pod: [R + 0.2, 0.69], blade: (b) => strapOn(b, 0.16, 1.4, 0x6b6f6a) },
  // Abwurftank: Tropfen mit kleinen Flossen
  'pod-1': {
    pod: [R + 0.2, 0.52],
    blade: (b) => {
      const r = 0.15;
      const skin = paint(0x7b8383, 0.5, 0.7);
      const y = R + 0.2;
      const out = (t: number) => r * Math.sqrt(Math.max(0, 1 - ((t - 0.42) / (t < 0.42 ? 0.42 : 0.6)) ** 2)) ** (t < 0.42 ? 1 : 1.25);
      b.at(new Matrix4().makeTranslation(0, y, 0), () => {
        b.turn([STEEL, ...curve(5, (t) => [out(t * 0.05), -0.52 + t * 0.052] as const), skin, ...curve(26, (t) => [out(0.05 + t * 0.95), -0.52 + (0.05 + t * 0.95) * 1.04] as const)], 48, 0.002);
        for (const z of [-0.2, 0.12]) hoop(b, IRON, r * 0.985, z, 0.026, 0.006, 48);
        b.around(3, Math.PI / 2, () => b.fin([[0.03, 0.26, 0.5, 0.014], [0.15, 0.4, 0.52, 0.008]], paint(0x4a5054), 0.03, 0.02));
        b.at(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, r - 0.004, -0.3), () => b.turn([DARK_IRON, [0, -0.014], [0.026, -0.014], [0.03, 0], [0.03, 0.02]], 16, 0.001));
      });
      saddle(b, y - r, [-0.15, 0.1]);
    }
  },
  // Pylon: fest verschraubter Holm mit zwei Spanten
  'arm-1': { pod: [RACK_AXIS, 0], fixed: (b, _y, ring) => ring(() => foot(b, IRON)), blade: (b) => pylon(b, paint(0x4d5453, 0.6, 0.5)) },
  // Seitentrenner: gleicher Holm mit Warnband und Trennladungen, die Platte am Rumpf bleibt zurück
  'arm-2': {
    pod: [RACK_AXIS, 0],
    fixed: (b, _y, ring) => ring(() => { foot(b, DARK_IRON); for (const z of [-0.13, 0.13]) b.box(0, R + 0.012, z, 0.15, 0.018, 0.035, OCHRE, 0.004); }),
    blade: (b) => {
      pylon(b, paint(0x33383b, 0.55, 0.4));
      b.box(0, R + 0.036, 0, 0.082, 0.024, 0.342, OCHRE, 0.004);
      for (const x of [-0.05, 0.05]) for (const z of [-0.1, 0.1]) b.box(x, R + 0.036, z, 0.034, 0.04, 0.07, IRON, 0.006);
    }
  },
  // für Trägerraketen: gleicher Holm, heller, der Trenner mit rotem Band
  'arm-3': { pod: [RACK_AXIS, 0], fixed: (b, _y, ring) => ring(() => foot(b, IRON)), blade: (b) => pylon(b, paint(0x8d918c, 0.6, 0.35)) },
  'arm-4': {
    pod: [RACK_AXIS, 0],
    fixed: (b, _y, ring) => ring(() => { foot(b, DARK_IRON); for (const z of [-0.13, 0.13]) b.box(0, R + 0.012, z, 0.15, 0.018, 0.035, paint(0x7a2f26, 0.6, 0.2), 0.004); }),
    blade: (b) => {
      pylon(b, paint(0x5b605e, 0.55, 0.4));
      b.box(0, R + 0.036, 0, 0.082, 0.024, 0.342, paint(0x7a2f26, 0.6, 0.2), 0.004);
      for (const x of [-0.05, 0.05]) for (const z of [-0.1, 0.1]) b.box(x, R + 0.036, z, 0.034, 0.04, 0.07, IRON, 0.006);
    }
  },
  'line-1': { fixed: (b, _y, ring) => ring(() => hose(b)) },
  'strut-1': { fixed: (b, _y, ring) => ring(() => brace(b)) },
  // Drallraketen: vier kurze Rohre, schräg auf dem Rumpf
  'spin-1': {
    fixed: (b, _y, ring) => ring(() => {
      const skin = paint(0x7d7a66, 0.55, 0.3);
      b.box(0, R + 0.004, 0, 0.13, 0.016, 0.15, IRON, 0.004);
      for (const x of [-0.05, 0.05]) for (const z of [-0.055, 0.055]) b.bolt(x, R + 0.012, z, 0.0075);
      b.at(new Matrix4().makeRotationY(0.75).setPosition(0, R + 0.046, 0), () => {
        b.turn([skin, [0, -0.112], [0.012, -0.11], [0.026, -0.098], [0.032, -0.08], [0.032, 0.05], IRON, [0.036, 0.05], [0.036, 0.066], DARK_IRON, [0.016, 0.068], ...curve(5, (t) => [0.016 + 0.014 * t, 0.07 + t * 0.03, heat(0.2 + t * 0.7)] as const), SOOT, [0.026, 0.1], VOID, [0.012, 0.072], [0, 0.072]], 28, 0.002);
        for (const z of [-0.05, 0.02]) b.turn([DARK_IRON, [0.03, z - 0.01], [0.037, z - 0.01], [0.037, z + 0.01], [0.03, z + 0.01]], 28, 0.001);
      });
    })
  },
  // Lenkdüsen: vier kleine Blöcke mit je vier Düsen
  'rcs-1': {
    fixed: (b, _y, ring) => ring(() => {
      const skin = paint(0x6a6f6a, 0.5, 0.3);
      b.box(0, R + 0.004, 0, 0.13, 0.016, 0.17, IRON, 0.004);
      b.box(0, R + 0.038, 0, 0.085, 0.07, 0.1, skin, 0.014);
      b.box(0, R + 0.076, 0, 0.05, 0.012, 0.06, OCHRE, 0.004);
      const bell = () => b.turn([IRON, [0.011, 0], ...curve(6, (t) => [0.011 + 0.021 * t ** 0.7, 0.004 + t * 0.045, heat(0.15 + t * 0.8)] as const), SOOT, [0.029, 0.047], [0.012, 0.01], VOID, [0, 0.01]], 24, 0.001);
      const y = R + 0.04;
      for (const s of [-1, 1]) {
        b.at(new Matrix4().makeRotationY((s * Math.PI) / 2).setPosition(s * 0.04, y, 0), bell);
        b.at(new Matrix4().makeRotationY(s > 0 ? 0 : Math.PI).setPosition(0, y, s * 0.048), bell);
        for (const z of [-0.07, 0.07]) b.bolt(s * 0.05, R + 0.012, z, 0.0075);
      }
    })
  },
  'boost-3': { pod: [R + 0.105, 0.27], blade: (b) => strapOn(b, 0.065, 0.54, 0x7a4a1e, 0x8f8b7c) }
};
/** Platte am Rumpf unter einem Seitenträger */
function foot(b: Builder, t: Tone): void {
  b.box(0, R + 0.002, 0, 0.17, 0.016, 0.36, t, 0.005);
  for (const x of [-0.068, 0.068]) for (const z of [-0.155, 0, 0.155]) b.bolt(x, R + 0.008, z, 0.0085);
}
function pylon(b: Builder, skin: Tone): void {
  const top = RACK_AXIS - R;
  b.box(0, (R + top) / 2, 0, 0.072, top - R + 0.03, 0.34, skin, 0.008);
  b.box(0, top + 0.002, 0, 0.17, 0.016, 0.36, IRON, 0.005);
  for (const z of [-0.14, 0.14]) for (const s of [-1, 1]) rod(b, STEEL, [s * 0.15, 0.17, z], [s * 0.15, RACK_AXIS - 0.17, z], 0.026);
}
/** Gekreuzte Stäbe links und rechts, vom Rumpf zum Seitenstapel */
export function brace(b: Builder): void {
  for (const s of [-1, 1]) {
    for (const way of [-1, 1]) rod(b, STEEL, [s * (R + 0.016 + (way > 0 ? 0.02 : 0)), 0.02, way * 0.34], [s * (R + 0.016 + (way > 0 ? 0.02 : 0)), RACK_AXIS - 0.02, -way * 0.34], 0.024);
    for (const y of [0.02, RACK_AXIS - 0.02]) for (const z of [-0.34, 0.34]) b.box(s * (R + 0.018), y, z, 0.045, 0.07, 0.07, DARK_IRON, 0.008);
    b.box(s * (R + 0.026), RACK_AXIS / 2, 0, 0.05, 0.05, 0.05, IRON, 0.01);
  }
}
/** Treibstoffleitungen links und rechts vom Träger, im Bogen vom Seitenstapel zum Rumpf */
export function hose(b: Builder): void {
  for (const s of [-1, 1]) {
    const at = (t: number): V => [s * (0.198 + 0.115 * Math.sin(t * Math.PI)), RACK_AXIS - 0.1 - t * (RACK_AXIS - 0.2), -0.07 + t * 0.14];
    for (let i = 0; i < 10; i++) rod(b, OCHRE, at(i / 10), at((i + 1.12) / 10), 0.036);
    for (const [y, z] of [[RACK_AXIS - 0.1, -0.07], [0.1, 0.07]] as const) b.box(s * 0.206, y, z, 0.05, 0.085, 0.085, DARK_IRON, 0.008);
  }
}
/** Halter zwischen Rumpf und Zusatz */
function saddle(b: Builder, top: number, at: readonly number[]): void {
  for (const z of at) {
    b.box(0, (R + top) / 2, z, 0.05, top - R + 0.05, 0.1, IRON, 0.008);
    for (const x of [-0.034, 0.034]) b.box(x, R + 0.008, z, 0.03, 0.024, 0.13, DARK_IRON, 0.004);
  }
}
/** Feststoffrakete mit Achse bei +Y: Nase, Mantel mit Spannbändern, Düse */
export function strapOn(b: Builder, r: number, long: number, hex: number, tip = 0x86281e): void {
  const y = R + 0.04 + r;
  const z0 = -long / 2;
  const z1 = long / 2;
  const skin = paint(hex, 0.55, 0.8);
  const nose = r * 2.6;
  b.at(new Matrix4().makeTranslation(0, y, 0), () => {
    b.turn([IRON, [0, z0], ...curve(3, (t) => [r * 0.12 * Math.sin(t * 1.4), z0 + t * 0.012] as const), paint(tip, 0.55), ...curve(12, (t) => [r * (0.12 + 0.88 * Math.sin((t * Math.PI) / 2) ** 0.82), z0 + 0.014 + t * nose] as const),
      IRON, [r + 0.005, z0 + nose + 0.016], [r + 0.005, z0 + nose + 0.036], skin, [r, z0 + nose + 0.036], [r, z1 - 0.2],
      IRON, [r + 0.005, z1 - 0.2], [r + 0.005, z1 - 0.17], DARK_IRON, [r - 0.004, z1 - 0.17], [r * 0.62, z1 - 0.115], [r * 0.4, z1 - 0.105],
      ...curve(8, (t) => [r * (0.4 + 0.42 * t ** 0.7), z1 - 0.1 + t * 0.1, heat(0.1 + t * 0.85)] as const), IRON, [r * 0.76, z1], SOOT, [r * 0.4, z1 - 0.09], VOID, [0, z1 - 0.09]], 48, 0.002);
    const rings = Math.round(long / 0.34);
    for (let i = 1; i < rings; i++) hoop(b, skin, r, z0 + nose + 0.03 + ((long - nose - 0.23) * i) / rings, 0.022, 0.005, 48);
    b.around(10, 0, () => b.bolt(0, r + 0.004, z1 - 0.185, 0.0065));
    // Kabelkanal aussen
    b.box(0, r + 0.004, 0.02, 0.028, 0.02, long - nose - 0.28, paint(0x33383b), 0.004);
  });
  saddle(b, y - r, [z0 + nose + 0.1, z1 - 0.3]);
}
