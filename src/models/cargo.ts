/** Eigener Satellit im Massstab 1:10: offener Rahmen, goldene Trommeln mit Geräten, gefaltete Flügel und die Verkleidung darüber. */
import { Group, Matrix4, type Object3D } from 'three';
import type { Builder, FinPlan, Tools } from './missiles.ts';
import type { FinId } from '../core/parts.ts';

export interface CargoShapes {
  nose: Record<string, (b: Builder) => void>;
  body: Record<string, (b: Builder, L: number, at: (z: number) => number) => void>;
  fins: Record<'sun-1' | 'sun-2' | 'dish-1', FinPlan>;
  /** ein einzelnes Blatt eines Flügels: von x = 0 bis x = wide */
  leaf(b: Builder, wide: number, long: number): void;
  /** Mast und Schüssel, Fuss bei y = 0 */
  dish(b: Builder): void;
}
/** Flügel: so viele Blätter, je so breit und so lang, in Metern im Massstab */
export const WINGS: Record<'sun-1' | 'sun-2', readonly [leaves: number, wide: number, long: number]> = { 'sun-1': [3, 0.19, 0.19], 'sun-2': [4, 0.23, 0.29] };
/** Luft zwischen Rumpf und Verkleidung: hier passen die gefalteten Flügel hinein */
export const SHROUD = 0.085;
const THICK = 0.011;

export function cargoShapes(k: Tools): CargoShapes {
  const { R, paint, tone, curve, hoop, strut, rod, JOINT_IN, jointOut, STEEL, IRON, DARK_IRON, VOID, GLASS } = k;
  const Q = Math.PI / 2;
  const WHITE = paint(0xb3b4ac, 0.5, 0.45);
  const BLACK = paint(0x202427, 0.55, 0.3);
  const FOIL = tone(0xa98a4e, 1, 0.34);
  const DEEP = tone(0x8a6c38, 1, 0.42);
  const CELL = tone(0x1a2436, 0.35, 0.22);
  const BARE = tone(0xa4a8aa, 1, 0.33);

  /** Trommel mit Rändern, vorn und hinten zu; dip = so weit liegt die Haut innen */
  const drum = (b: Builder, L: number, skin: ReturnType<typeof tone>, dip = 0.006, seg = 16): void => {
    b.turn([DARK_IRON, [0, 0.014], [R - 0.03, 0.014], IRON, ...JOINT_IN, [R + 0.003, 0.005], [R + 0.003, 0.014], [R - dip, 0.016]], 64, 0.001);
    b.turn([skin, [R - dip, 0.015], [R - dip, L - 0.015]], seg, 0);
    b.turn([IRON, [R - dip, L - 0.016], [R + 0.003, L - 0.014], [R + 0.003, L - 0.005], ...jointOut(L), DARK_IRON, [R - 0.03, L - 0.012], [0, L - 0.012]], 64, 0.001);
  };
  /** etwas, das seitlich hinausschaut: gezeichnet nach +Z, steht auf der Wand */
  const out = (b: Builder, z: number, draw: () => void, x = 0, r = R): void => b.at(new Matrix4().makeRotationX(-Q).setPosition(x, r, z), draw);
  /** Objektiv mit Glas, Radius r, so weit hinaus */
  const lens = (b: Builder, r: number, h: number): void => b.turn([BLACK, [r, -0.03], [r, h - 0.004], [r * 0.93, h], VOID, [r * 0.86, h - 0.002], [r * 0.8, h * 0.56], GLASS, [r * 0.7, h * 0.42], [0, h * 0.36]], 36, 0.001);
  /** Kühlklappen */
  const louvers = (b: Builder, z: number, w: number, h: number): void => {
    b.box(0, R - 0.001, z, w, 0.01, h, WHITE, 0.002);
    const n = Math.round(h / 0.016);
    for (let i = 0; i < n; i++) b.box(0, R + 0.006, z - h / 2 + ((i + 0.5) * h) / n, w - 0.014, 0.004, 0.009, BARE, 0.001);
  };

  const nose: CargoShapes['nose'] = {
    'sat-8': (b) => {
      const L = 0.62;
      const cone = 0.26;
      // Peitsche und Kegel aus Stäben
      rod(b, STEEL, [0, 0, 0.004], [0, 0, 0.1], 0.006);
      b.turn([BARE, [0, 0], [0.007, 0.004], [0.007, 0.012], [0, 0.016]], 14, 0);
      const wide = (z: number) => 0.045 + ((R - 0.012 - 0.045) * (z - 0.08)) / (cone - 0.08);
      b.turn([DARK_IRON, [0, 0.074], [0.05, 0.074], [0.05, 0.088], [0, 0.088]], 24, 0.002);
      b.around(8, Q / 4, () => strut(b, 0.045, 0.08, R - 0.012, cone, 0.013, STEEL));
      hoop(b, STEEL, wide(0.17), 0.17, 0.012, 0.008, 40);
      // Funkgerät in Goldfolie
      b.turn([DEEP, [0, 0.12], [0.075, 0.12], FOIL, [0.085, 0.13], [0.115, 0.235], [0.15, 0.25], [0.15, L - 0.02], DEEP, [0, L - 0.018]], 8, 0.004);
      b.around(4, 0, () => { b.box(0, 0.142, 0.43, 0.09, 0.016, 0.15, BLACK, 0.004); b.box(0, 0.152, 0.385, 0.05, 0.006, 0.02, BARE, 0.002); });
      // Ringe und Holme: daran halten Flügel und Schüssel
      for (const z of [cone + 0.004, (cone + L) / 2]) b.turn([IRON, [R - 0.024, z - 0.01], [R, z - 0.01], [R, z + 0.01], [R - 0.024, z + 0.01], [R - 0.024, z - 0.01]], 56, 0.002);
      b.turn([IRON, [R - 0.026, L - 0.028], [R + 0.003, L - 0.028], [R + 0.003, L - 0.005], ...jointOut(L), DARK_IRON, [R - 0.03, L - 0.012], [0.14, L - 0.012]], 64, 0.002);
      b.around(12, 0, () => b.box(0, R - 0.011, (cone + L) / 2, 0.016, 0.018, L - cone - 0.02, STEEL, 0.003));
      b.around(12, Q / 6, (i) => { const s = i % 2 ? 1 : -1; for (const [p, q] of [[cone + 0.01, (cone + L) / 2], [(cone + L) / 2, L - 0.03]] as const) rod(b, STEEL, [-0.05 * s, R - 0.013, p], [0.05 * s, R - 0.013, q], 0.007); });
      b.around(12, 0, () => b.bolt(0, R + 0.003, L - 0.016, 0.005));
    }
  };

  const body: CargoShapes['body'] = {
    // Akkus in schwarzen Kästen mit Kabeln
    'unit-1': (b, L) => {
      drum(b, L, DEEP);
      b.around(10, 0.1, () => {
        b.box(0, R + 0.002, L / 2, 0.1, 0.026, L - 0.044, BLACK, 0.005);
        for (const x of [-0.03, 0.03]) b.box(x, R + 0.017, L / 2 - 0.018, 0.013, 0.008, 0.013, BARE, 0.002);
        b.box(0, R + 0.0155, L / 2 + 0.016, 0.07, 0.003, 0.012, paint(0xb0813a, 0.5), 0.001);
      });
    },
    // sechs Kugeltanks zwischen zwei Ringen, dazu vier kleine Düsenkreuze
    'unit-2': (b, L) => {
      b.turn([DARK_IRON, [0, 0.014], [R - 0.03, 0.014], IRON, ...JOINT_IN, [R + 0.003, 0.005], [R + 0.003, 0.02], [0, 0.022]], 64, 0.001);
      b.turn([IRON, [0, L - 0.022], [R + 0.003, L - 0.02], [R + 0.003, L - 0.005], ...jointOut(L), DARK_IRON, [R - 0.03, L - 0.012], [0, L - 0.012]], 64, 0.001);
      b.turn([DEEP, [0.1, 0.018], [0.1, L - 0.018]], 12, 0);
      const r = 0.062;
      b.around(6, 0, () => b.at(new Matrix4().makeTranslation(0, R - r - 0.004, L / 2), () => b.turn([BARE, ...curve(14, (t) => [r * Math.sin(t * Math.PI), -r * Math.cos(t * Math.PI)] as const)], 30, 0)));
      b.around(6, Q / 3, () => strut(b, R - 0.012, 0.016, R - 0.012, L - 0.016, 0.014, STEEL));
      b.around(4, Q / 2 + 0.26, () => {
        b.box(0, R + 0.012, L / 2, 0.034, 0.026, 0.034, WHITE, 0.004);
        for (const s of [-1, 1]) b.at(new Matrix4().makeRotationY(s > 0 ? 0 : Math.PI).setPosition(0, R + 0.016, L / 2 + s * 0.016), () => b.turn([DARK_IRON, [0.005, 0], [0.011, 0.018], [0.009, 0.018], VOID, [0, 0.004]], 16, 0));
      });
    },
    'unit-3': (b, L) => {
      drum(b, L, FOIL);
      // zwei Objektive nebeneinander schauen nach unten
      for (const s of [1, 3]) b.at(new Matrix4().makeRotationZ(s * Q), () => {
        b.box(0, R - 0.004, L / 2, 0.19, 0.022, L - 0.05, WHITE, 0.006);
        for (const x of [-0.047, 0.047]) out(b, L / 2, () => lens(b, 0.036, 0.034), x, R + 0.004);
      });
      for (const s of [0, 2]) b.at(new Matrix4().makeRotationZ(s * Q + 0.4), () => louvers(b, L / 2, 0.1, L - 0.07));
    },
    // Fernrohr quer im Rumpf: grosse Öffnung mit offenem Deckel
    'unit-4': (b, L) => {
      drum(b, L, WHITE, 0.004, 48);
      for (const z of [0.05, L - 0.05]) hoop(b, BLACK, R - 0.003, z, 0.022, 0.004, 64);
      b.at(new Matrix4().makeRotationZ(Q), () => {
        out(b, L / 2, () => {
          b.turn([IRON, [0.128, -0.08], [0.128, 0.044], [0.12, 0.048], BLACK, [0.112, 0.047], VOID, [0.108, 0.03], [0.1, 0.008], GLASS, ...curve(6, (t) => [0.098 * (1 - t), 0.008 + 0.012 * Math.sin(t * Q)] as const)], 56, 0.002);
          b.turn([DARK_IRON, [0, 0.024], [0.026, 0.026], [0.026, 0.04], [0, 0.042]], 24, 0.002);
          b.around(3, 0, () => b.box(0, 0.066, 0.034, 0.007, 0.09, 0.008, DARK_IRON, 0.001));
        });
        for (const z of [L / 2 - 0.13, L / 2 + 0.13]) b.box(0, R + 0.004, z, 0.05, 0.012, 0.02, IRON, 0.003);
      });
      // Sternsucher und Filmkassette gegenüber
      b.at(new Matrix4().makeRotationZ(-Q), () => {
        b.box(0, R + 0.006, L / 2 + 0.02, 0.15, 0.036, 0.17, FOIL, 0.008);
        out(b, L / 2 - 0.105, () => lens(b, 0.024, 0.03), 0.03);
        out(b, L / 2 - 0.105, () => lens(b, 0.024, 0.03), -0.035);
      });
      for (const s of [0, 2]) b.at(new Matrix4().makeRotationZ(s * Q), () => louvers(b, L / 2, 0.11, L - 0.16));
    },
    // Kegelantennen rundherum, kurze Peitschen dazwischen
    'unit-5': (b, L) => {
      drum(b, L, FOIL);
      b.around(8, 0, () => out(b, L / 2, () => {
        b.turn([DARK_IRON, [0.045, -0.02], [0.045, 0.004], WHITE, [0.03, 0.008], [0.007, 0.062], [0, 0.064]], 22, 0.001);
        for (const z of [0.02, 0.033, 0.046]) hoop(b, DARK_IRON, 0.031 - (z - 0.008) * 0.43, z, 0.004, 0.003, 20);
      }, 0, R - 0.004));
      b.around(8, Q / 4, () => { b.box(0, R, L / 2, 0.022, 0.016, L - 0.06, BLACK, 0.003); rod(b, STEEL, [0, R + 0.01, 0.05], [0, R + 0.014, L - 0.03], 0.005); });
    },
    // zwei blanke Röhren hinter Wärmeschutz, viel Kühlfläche: Sie darf nicht warm werden
    'unit-6': (b, L) => {
      drum(b, L, tone(0x9a6a48, 1, 0.36));
      b.around(4, Q / 2, () => louvers(b, L / 2, 0.13, L - 0.05));
      b.around(4, 0, () => b.at(new Matrix4().makeRotationY(Q).setPosition(0, R + 0.002, L / 2), () => b.turn([BARE, [0, -0.062], [0.03, -0.058], [0.034, -0.05], [0.034, 0.05], [0.03, 0.058], [0, 0.062]], 28, 0.001)));
      b.around(4, 0, () => { for (const x of [-0.036, 0.036]) hoopAcross(b, x, L / 2); });
    },
    // dunkle Trommel mit Hörnern zur Erde
    'unit-7': (b, L) => {
      drum(b, L, CELL, 0.006, 20);
      b.around(20, Math.PI / 20, () => { for (const z of [0.3, 0.7]) b.box(0, R - 0.006, L * z, 0.06, 0.004, L * 0.33, CELL, 0.001); });
      b.around(4, Q / 2, () => out(b, L / 2, () => b.turn([BARE, [0.016, -0.02], [0.018, 0.008], WHITE, [0.05, 0.05], VOID, [0.045, 0.05], [0.014, 0.014], [0, 0.014]], 28, 0.001)));
      b.around(4, Q / 2, () => b.box(0.075, R + 0.002, L / 2, 0.03, 0.016, L - 0.06, FOIL, 0.004));
    },
    // Fernrohr für Wärme: gekühlt, mit schräger Blende
    'unit-8': (b, L) => {
      drum(b, L, WHITE, 0.004, 40);
      hoop(b, FOIL, R - 0.003, 0.04, 0.034, 0.005, 64);
      hoop(b, FOIL, R - 0.003, L - 0.04, 0.034, 0.005, 64);
      b.at(new Matrix4().makeRotationZ(Q), () => out(b, L / 2, () => {
        b.turn([BLACK, [0.082, -0.06], [0.082, 0.03], [0.09, 0.06], [0.085, 0.062], VOID, [0.07, 0.024], tone(0x6b2f22, 0.8, 0.2), [0.064, 0.01], [0, 0.004]], 44, 0.001);
        for (const z of [0, 0.02]) hoop(b, BARE, 0.084, z, 0.006, 0.004, 40);
      }));
      b.around(3, 0, () => louvers(b, L / 2, 0.13, L - 0.12));
    }
  };
  /** Schelle über eine quer liegende Röhre */
  function hoopAcross(b: Builder, x: number, z: number): void {
    b.at(new Matrix4().makeRotationY(Q).setPosition(x, R + 0.002, z), () => hoop(b, DARK_IRON, 0.034, 0, 0.012, 0.004, 24));
  }

  const leaf: CargoShapes['leaf'] = (b, wide, long) => {
    b.box(wide / 2, 0, 0, wide - 0.004, THICK * 0.6, long, tone(0x8d9194, 0.8, 0.4), 0.0015);
    const n = Math.max(2, Math.round(wide / 0.06));
    const m = Math.max(2, Math.round(long / 0.06));
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) for (const s of [-1, 1]) {
      b.box(((i + 0.5) * wide) / n, s * THICK * 0.3, -long / 2 + ((j + 0.5) * long) / m, wide / n - 0.006, 0.0022, long / m - 0.006, CELL, 0.0005);
    }
    for (const z of [-0.3, 0.3]) b.box(0, 0, z * long, 0.014, THICK, 0.03, IRON, 0.002);
  };
  const folded = (id: 'sun-1' | 'sun-2'): FinPlan => ({
    fixed: (b, _, ring) => ring(() => {
      const [n, wide, long] = WINGS[id];
      for (const z of [-0.3, 0.3]) b.box(0, R + 0.006, z * long, 0.05, 0.016, 0.03, IRON, 0.003);
      for (let i = 0; i < n; i++) b.at(new Matrix4().makeTranslation(-wide / 2, leafY(i), 0), () => leaf(b, wide, long));
      // Klammern halten das Paket bis in die Umlaufbahn
      for (const s of [-1, 1]) b.box((s * wide) / 2.6, leafY(n - 1) + 0.006, 0, 0.012, 0.005, long + 0.008, STEEL, 0.001);
    })
  });
  const dish: CargoShapes['dish'] = (b) => {
    out(b, 0, () => {
      b.turn([IRON, [0.02, -0.004], [0.02, 0.01], [0.009, 0.014], [0.009, 0.022]], 20, 0.001);
      b.turn([WHITE, [0.009, 0.02], ...curve(10, (t) => [0.009 + 0.084 * t, 0.02 + 0.026 * t * t] as const), BARE, [0.093, 0.048], WHITE, ...curve(10, (t) => [0.09 * (1 - t), 0.022 + 0.026 * (1 - t) ** 2] as const)], 40, 0);
      b.around(3, 0, () => rod(b, STEEL, [0, 0.07, 0.036], [0, 0.006, 0.064], 0.004));
      b.turn([IRON, [0, 0.058], [0.012, 0.06], [0.012, 0.07], [0, 0.072]], 16, 0.001);
    }, 0, 0);
  };
  return {
    nose, body, leaf, dish,
    fins: {
      'sun-1': folded('sun-1'), 'sun-2': folded('sun-2'),
      'dish-1': { fixed: (b, _, ring) => ring(() => b.at(new Matrix4().makeTranslation(0, R, 0), () => dish(b))) }
    }
  };
}
/** Abstand des i-ten gefalteten Blatts von der Achse */
const RADIUS = 0.225;
const leafY = (i: number): number => RADIUS + 0.02 + i * THICK;

/** Breite von Flügelspitze zu Flügelspitze, wenn alles offen ist */
export const spanOpen = (id: FinId): number => (id in WINGS ? 2 * (leafY(0) + 0.03 + WINGS[id as 'sun-1'][0] * WINGS[id as 'sun-1'][1]) : 0);
export interface Spread { id: FinId; z: number; angles: readonly number[] }
/** Flügel und Schüsseln, die aufgehen: 0 = gefaltet, 1 = offen */
export function createSpread(list: readonly Spread[], shapes: CargoShapes, mesh: (key: string, draw: (b: Builder) => void) => Object3D): { group: Group; open(t: number): void } {
  const group = new Group();
  const moves: ((t: number) => void)[] = [];
  const ease = (t: number, a: number, b: number) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
  for (const { id, z, angles } of list) for (const angle of angles) {
    const arm = new Group();
    arm.rotation.z = angle - Math.PI / 2;
    arm.position.z = z;
    group.add(arm);
    if (id === 'dish-1') {
      const own = mesh('dish-1/open', shapes.dish);
      const mast = mesh('dish-1/mast', (b) => b.box(0, -0.05, 0, 0.012, 0.12, 0.012, { c: [0.6, 0.62, 0.64], m: 1, r: 0.35, w: 0, h: 0 }, 0.002));
      arm.add(own);
      own.add(mast);
      moves.push((t) => {
        const k = ease(t, 0.1, 0.8);
        own.position.y = RADIUS + 0.11 * k;
        own.rotation.x = -0.75 * k;
        mast.visible = k > 0.05;
        mast.rotation.x = 0.75 * k;
      });
      continue;
    }
    const [n, wide, long] = WINGS[id as 'sun-1' | 'sun-2'];
    const leaves = Array.from({ length: n }, () => mesh(`${id}/leaf`, (b) => shapes.leaf(b, wide, long)));
    leaves.forEach((l, i) => (i ? leaves[i - 1]! : arm).add(l));
    moves.push((t) => {
      const lift = ease(t, 0, 0.45);
      const out = ease(t, 0.35, 1);
      leaves[0]!.position.set((-wide / 2) * (1 - lift), leafY(0) + 0.03 * lift, 0);
      leaves[0]!.rotation.z = lift * (Math.PI / 2);
      for (let i = 1; i < n; i++) {
        const way = i % 2 ? 1 : -1;
        // gefaltet liegt jedes Blatt auf dem davor
        leaves[i]!.position.set(wide, way * THICK * (1 - out), 0);
        leaves[i]!.rotation.z = way * Math.PI * (1 - out);
      }
    });
  }
  const open = (t: number) => moves.forEach((m) => m(t));
  open(0);
  return { group, open };
}
