/** Raketen: Antriebe und ihre Flammen */
import {
  AddEquation, BufferAttribute, CustomBlending, DataTexture, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, OneFactor,
  ShaderMaterial, Sphere, UniformsLib, UniformsUtils, Vector3, Vector4, ZeroFactor
} from 'three';
import { Builder, curve, DARK_IRON, heat, hoop, IRON, JOINT_IN, LAP, lengthOf, OLIVE, paint, R, RUBBER, SOOT, STEEL, strut, studs, tone, type Tone, type V, VOID } from './missile-kit.ts';

export const ENGINE: Record<string, (b: Builder) => void> = {
  // kleiner Feststoffmotor: genieteter Blechkegel, geschweisster Flansch, kurze Düse aus Stahlguss
  'engine-1': (b) => {
    const L = lengthOf('engine-1');
    const end = 0.33;
    const cone = (t: number): readonly [number, number] => [R - 0.085 * t ** 1.5, 0.06 + t * (end - 0.06)];
    b.turn([
      LAP, ...JOINT_IN, [R + 0.003, 0.004], [R + 0.003, 0.055], OLIVE, ...curve(9, cone),
      IRON, [0.182, end], [0.186, end + 0.004], [0.186, end + 0.03], [0.176, end + 0.034], DARK_IRON, [0.112, end + 0.036], [0.1, end + 0.044],
      ...curve(6, (t) => [0.1 + 0.03 * t, end + 0.046 + t * (L - end - 0.06), heat(0.15 + t * 0.5)] as const),
      IRON, [0.142, L - 0.014], [0.142, L], [0.122, L], SOOT, ...curve(4, (t) => [0.12 - 0.07 * t, L - t * 0.16] as const), VOID, [0, L - 0.16]
    ], 64, 0.003);
    b.around(24, 0, () => b.bolt(0, R + 0.0025, 0.03, 0.0055));
    b.around(8, Math.PI / 8, () => b.bolt(0, 0.186, end + 0.017, 0.0085));
    b.around(8, 0, () => { for (const t of [0.2, 0.42, 0.64, 0.86]) { const [r, z] = cone(t); b.bolt(0, r - 0.0005, z, 0.0045); } });
    // Zündkabel von aussen in die Düse
    b.around(1, 0.7, () => { b.box(0, 0.145, end + 0.07, 0.012, 0.09, 0.012, tone(0x7e6549, 1, 0.38), 0.004); b.box(0, 0.187, end - 0.01, 0.026, 0.02, 0.05, IRON, 0.005); });
  },
  'engine-2': (b) => {
    const L = lengthOf('engine-2');
    const skin = paint(0x41474c, 0.5, 0.3);
    const bell = (t: number): number => 0.082 + 0.176 * Math.pow(t, 0.62);
    const z0 = 0.31;
    b.turn([
      skin, ...JOINT_IN, [R, 0.13], IRON, [R + 0.012, 0.13], [R + 0.012, 0.175], DARK_IRON, [0.205, 0.175],
      ...curve(8, (t) => [0.205 - 0.11 * (1 - Math.cos((t * Math.PI) / 2)) - 0.014 * t, 0.18 + 0.1 * Math.sin((t * Math.PI) / 2)] as const), [0.082, 0.3],
      ...curve(20, (t) => [bell(t), z0 + t * (L - z0), heat(0.05 + t * 0.95)] as const),
      STEEL, [bell(1) + 0.008, L - 0.012], [bell(1) + 0.008, L], [bell(1) - 0.012, L],
      tone(0x4a4440, 0.9, 0.55, 0, -0.45), ...curve(8, (t) => [bell(1 - t) - 0.012, L - t * (L - z0) + 0.001] as const), VOID, [0, z0 + 0.04]
    ], 72, 0.004);
    // Verteilerring, Reifen, Streben und Leitungen
    hoop(b, STEEL, 0.13, 0.36, 0.04, 0.03);
    for (const t of [0.36, 0.56, 0.78]) hoop(b, IRON, bell(t), z0 + t * (L - z0), 0.014, 0.009);
    b.around(12, 0.13, () => b.bolt(0, R + 0.012, 0.152, 0.0095));
    b.around(4, 0, () => {
      strut(b, 0.196, 0.18, 0.152, 0.37, 0.024, STEEL);
      b.box(0, 0.196, 0.185, 0.045, 0.03, 0.03, IRON, 0.006);
    });
    b.around(4, Math.PI / 4, () => {
      strut(b, 0.172, 0.2, 0.148, 0.35, 0.036, tone(0x7e6549, 1, 0.38));
    });
  },
  'engine-3': (b) => {
    const L = lengthOf('engine-3');
    const skin = paint(0x3a4045, 0.44, 0.4);
    const dark = paint(0x2b3033, 0.5);
    b.turn([
      skin, ...JOINT_IN, [R, 0.06], ...curve(8, (t) => [R + 0.045 * (0.5 - 0.5 * Math.cos(t * Math.PI)), 0.07 + t * 0.12] as const),
      [0.27, 0.55], IRON, [0.284, 0.55], [0.284, 0.6], DARK_IRON, [0.255, 0.6], [0.255, 0.62],
      ...curve(10, (t) => [0.262 - 0.055 * t * t, 0.62 + t * (L - 0.62), heat(0.95 - t * 0.75)] as const),
      IRON, [0.194, L], tone(0x3a3230, 0.9, 0.5, 0, -0.55), ...curve(5, (t) => [0.194 + 0.012 * t, L - t * 0.16] as const),
      SOOT, [0.2, 0.7], VOID, [0.2, 0.62], [0, 0.62]
    ], 72, 0.004);
    // Lamellen der Schubdüse
    const lobes = 18;
    b.around(lobes, 0, () => {
      b.at(new Matrix4().makeRotationX(0.19).setPosition(0, 0.243, 0.755), () => b.box(0, 0, 0, 0.05, 0.012, 0.265, heat(0.42), 0.004));
    });
    // innen: Ringe und Kegel
    for (const r of [0.07, 0.125]) {
      b.turn([tone(0x5a4a40, 1, 0.45, 0, -0.35), [r, 0.76], [r + 0.012, 0.75], [r + 0.012, 0.79], [r, 0.79], [r, 0.76]], 40, 0.002);
    }
    b.turn([tone(0x3d3430, 1, 0.5, 0, -0.3), [0.05, 0.66], ...curve(6, (t) => [0.05 * (1 - t), 0.7 + t * 0.12] as const)], 32, 0);
    b.around(6, 0, () => b.box(0, 0.1, 0.77, 0.014, 0.19, 0.02, tone(0x4a3d36, 1, 0.5, 0, -0.35), 0.002));
    // vier Lufteinläufe zwischen den Rudern
    b.around(4, 0, () => intake(b, skin, dark));
    b.around(16, Math.PI / 16, () => b.bolt(0, 0.284, 0.575, 0.009));
  }
};
Object.assign(ENGINE, {
  // Feststoffdose: Mantel mit Spannbändern, kurze Düse
  'engine-10': (b: Builder) => {
    const L = lengthOf('engine-10');
    const skin = paint(0x7d7a66, 0.55, 0.9);
    const end = L - 0.34;
    b.turn([IRON, ...JOINT_IN, [R + 0.005, 0.006], [R + 0.005, 0.05], skin, [R, 0.052], [R, end - 0.03], IRON, [R + 0.007, end - 0.028], [R + 0.007, end + 0.012], DARK_IRON, ...curve(7, (t) => [R - 0.006 - 0.115 * Math.sin((t * Math.PI) / 2), end + 0.014 + 0.1 * (1 - Math.cos((t * Math.PI) / 2))] as const),
      [0.09, end + 0.13], ...curve(10, (t) => [0.09 + 0.075 * t ** 0.75, end + 0.135 + t * 0.2, heat(0.1 + t * 0.88)] as const), IRON, [0.171, L - 0.004], [0.168, L], [0.152, L], SOOT, ...curve(5, (t) => [0.15 - 0.075 * t, L - t * 0.19] as const), VOID, [0, L - 0.19]], 64, 0.003);
    for (const z of [0.3, 0.58]) { hoop(b, IRON, R, z, 0.03, 0.007); b.around(2, 0, () => b.box(0, R + 0.012, z, 0.05, 0.02, 0.05, DARK_IRON, 0.004)); }
    b.box(R + 0.006, 0, end / 2, 0.022, 0.036, end - 0.12, paint(0x33383b), 0.004);
    studs(b, 0.028, 16, 0.007); studs(b, end - 0.008, 16, 0.0075);
    b.decal('warn', 0.95, 0.44, 0.09, skin); b.decal('warn', 0.95 + Math.PI, 0.44, 0.09, skin);
  },
  // Staurohr: Stachel, offener Ringspalt, dahinter ein langes leeres Rohr
  'engine-11': (b: Builder) => {
    const L = lengthOf('engine-11');
    const skin = paint(0x5a615f, 0.5, 0.6);
    const pipe = (t: number): number => 0.212 + 0.014 * Math.sin(t * Math.PI) - 0.016 * t;
    b.turn([skin, ...JOINT_IN, [R, 0.05], IRON, [R + 0.005, 0.05], [R + 0.005, 0.08], DARK_IRON, ...curve(9, (t) => [0.2 - 0.135 * t ** 0.8, 0.085 + t * 0.2] as const), VOID, [0.05, 0.3], [0, 0.3]], 64, 0.003);
    b.turn([VOID, [0.17, 0.3], SOOT, [0.196, 0.24], STEEL, [0.203, 0.205], [0.212, 0.198], [0.22, 0.21], skin, ...curve(12, (t) => [pipe(t) + 0.006, 0.23 + t * (L - 0.5)] as const),
      ...curve(9, (t) => [pipe(1) + 0.006 + 0.012 * t * t, L - 0.27 + t * 0.255, heat(0.12 + t * 0.8)] as const), IRON, [0.222, L - 0.008], [0.22, L], [0.206, L], SOOT, ...curve(5, (t) => [0.204 - 0.014 * t, L - 0.01 - t * 0.3] as const), VOID, [0.19, L - 0.36], [0, L - 0.36]], 72, 0.003);
    // Flammenhalter: zwei Ringe an einem Kreuz, tief im Rohr
    for (const r of [0.075, 0.14]) b.turn([tone(0x5a4a40, 1, 0.45, 0, -0.35), [r, L - 0.3], [r + 0.014, L - 0.31], [r + 0.014, L - 0.27], [r, L - 0.27], [r, L - 0.3]], 40, 0.002);
    b.around(4, 0, () => b.box(0, 0.1, L - 0.285, 0.014, 0.18, 0.022, tone(0x4a3d36, 1, 0.5, 0, -0.35), 0.002));
    b.around(4, Math.PI / 4, () => { strut(b, 0.17, 0.09, 0.212, 0.3, 0.03, IRON); b.box(0, 0.226, 0.36, 0.06, 0.018, 0.16, DARK_IRON, 0.006); });
    for (const z of [0.52, 0.86]) { hoop(b, IRON, 0.226, z, 0.026, 0.006); b.around(12, 0.1, () => b.bolt(0, 0.23, z, 0.006)); }
    b.decal('warn', 0.95, 0.66, 0.1, skin, 0.231); b.decal('warn', 0.95 + Math.PI, 0.66, 0.1, skin, 0.231);
  },
  // Turbine: offener Ringspalt mit Schaufeln, dahinter eine dicke Gondel
  'engine-4': (b: Builder) => {
    const L = lengthOf('engine-4');
    const skin = paint(0x596166, 0.46, 0.4);
    const blade = tone(0x8b9196, 1, 0.3);
    b.turn([
      skin, ...JOINT_IN, [R, 0.07], IRON, [R, 0.07], [R + 0.004, 0.1], DARK_IRON, [0.15, 0.13], SOOT, [0.145, 0.33], VOID, [0.02, 0.34]
    ], 64, 0.004);
    // Gondel: Lippe, Mantel, Schubdüse
    b.turn([
      VOID, [0.15, 0.36], SOOT, [0.262, 0.35], STEEL, [0.27, 0.245], [0.285, 0.222], [0.3, 0.235], skin, [0.306, 0.262], ...curve(8, (t) => [0.306 - 0.07 * t * t, 0.27 + t * 0.4] as const),
      IRON, [0.242, 0.67], [0.242, 0.71], DARK_IRON, [0.212, 0.71], ...curve(5, (t) => [0.21 - 0.045 * t, 0.715 + t * (L - 0.735), heat(0.85 - t * 0.35)] as const),
      IRON, [0.158, L - 0.012], SOOT, [0.154, L - 0.01], [0.168, L - 0.12], VOID, [0.168, L - 0.17], [0.03, L - 0.17]
    ], 72, 0.004);
    b.turn([tone(0x4a403a, 1, 0.45, 0, -0.3), [0.085, L - 0.18], ...curve(6, (t) => [0.085 * (1 - t) ** 0.8, L - 0.17 + t * 0.155] as const)], 40, 0);
    // Schaufeln im Spalt, leicht verdreht
    b.around(26, 0, () => b.at(new Matrix4().makeRotationY(0.55).setPosition(0, 0.208, 0.27), () => b.box(0, 0, 0, 0.005, 0.122, 0.07, blade, 0.001)));
    b.around(4, 0, () => {
      b.fin([[0.14, 0.12, 0.34, 0.03], [0.292, 0.14, 0.34, 0.026]], IRON, 0.04, 0.01);
      b.box(0, 0.302, 0.42, 0.075, 0.02, 0.16, DARK_IRON, 0.006);
      for (let i = 0; i < 4; i++) b.box(0, 0.313, 0.37 + i * 0.033, 0.055, 0.008, 0.012, STEEL, 0.001);
    });
    b.around(16, Math.PI / 16, () => b.bolt(0, 0.242, 0.69, 0.0085));
    b.around(10, 0, () => b.box(0, 0.05, L - 0.13, 0.01, 0.23, 0.02, tone(0x4a3d36, 1, 0.5, 0, -0.35), 0.002));
  },
  // Schwenkdüse, fester Teil: Schürze und Stellmotoren
  'engine-5': (b: Builder) => {
    const skin = paint(0x43494d, 0.48, 0.3);
    b.turn([
      skin, ...JOINT_IN, [R, 0.12], IRON, [R + 0.013, 0.12], [R + 0.013, 0.17], DARK_IRON, [0.21, 0.17], [0.205, 0.3], IRON, [0.214, 0.3], [0.214, 0.33], DARK_IRON, [0.185, 0.33],
      RUBBER, ...curve(6, (t) => [0.185 - 0.06 * t + 0.008 * Math.sin(t * Math.PI * 3), 0.33 + 0.035 * Math.sin(t * Math.PI)] as const), VOID, [0.02, 0.33]
    ], 64, 0.004);
    b.around(12, 0.13, () => b.bolt(0, R + 0.013, 0.145, 0.0105));
    // vier Stellmotoren aussen
    b.around(4, 0, () => {
      b.box(0, 0.222, 0.235, 0.075, 0.05, 0.11, IRON, 0.01);
      b.box(0, 0.236, 0.35, 0.034, 0.034, 0.14, DARK_IRON, 0.01);
      b.box(0, 0.238, 0.42, 0.05, 0.05, 0.03, STEEL, 0.008);
      for (const x of [-0.026, 0.026]) b.bolt(x, 0.247, 0.205, 0.007);
    });
    b.around(4, Math.PI / 4, () => strut(b, 0.206, 0.18, 0.2, 0.31, 0.03, tone(0x7e6549, 1, 0.38)));
  }
});
Object.assign(ENGINE, {
  // Pulsrohr: Klappengitter hinter dem Rumpf, dann ein langes, verfärbtes Rohr
  'engine-6': (b: Builder) => {
    const L = lengthOf('engine-6');
    const skin = paint(0x545a4c, 0.55, 0.4);
    b.turn([skin, ...JOINT_IN, [R, 0.06], ...curve(6, (t) => [R - 0.075 * t * t, 0.07 + t * 0.12] as const), DARK_IRON, [0.14, 0.2], VOID, [0.06, 0.23], [0.06, 0.3]], 64, 0.004);
    // Brennkammer: weite Lippe, dann das Rohr
    b.turn([
      VOID, [0.17, 0.32], SOOT, [0.2, 0.27], STEEL, [0.206, 0.235], [0.218, 0.225], [0.226, 0.24], skin, [0.228, 0.26], ...curve(6, (t) => [0.228 - 0.012 * t, 0.27 + t * 0.2] as const),
      ...curve(10, (t) => [0.216 - 0.088 * (0.5 - 0.5 * Math.cos(t * Math.PI)), 0.48 + t * 0.2, heat(0.95 - t * 0.35)] as const),
      ...curve(8, (t) => [0.128, 0.69 + t * (L - 0.71), heat(0.6 - t * 0.55)] as const), IRON, [0.136, L - 0.014], [0.136, L], [0.118, L], SOOT, [0.114, L - 0.02], [0.114, L - 0.3], VOID, [0, L - 0.3]
    ], 64, 0.003);
    // Lamellen der Klappen
    b.around(20, 0, () => b.box(0, 0.165, 0.245, 0.006, 0.07, 0.05, tone(0x8b9196, 1, 0.32), 0.001));
    b.around(4, Math.PI / 4, () => { strut(b, 0.19, 0.1, 0.222, 0.3, 0.026, IRON); b.box(0, 0.226, 0.36, 0.05, 0.02, 0.13, DARK_IRON, 0.006); });
    for (const z of [0.62, 0.78, 0.94]) hoop(b, IRON, z < 0.7 ? 0.14 : 0.128, z, 0.022, 0.007);
    b.around(14, 0.1, () => b.bolt(0, 0.227, 0.43, 0.007));
  },
  // Zweipuls: glatter Mantel, kurze dunkle Glocke mit Graphitkehle
  'engine-7': (b: Builder) => {
    const L = lengthOf('engine-7');
    const skin = paint(0x3c4246, 0.44, 0.2);
    const pale = paint(0x757b7a, 0.46);
    const bell = (t: number): number => 0.095 + 0.15 * Math.pow(t, 0.58);
    const graphite = tone(0x2c2d2f, 0.4, 0.55);
    b.turn([
      skin, ...JOINT_IN, [R, 0.05], pale, [R, 0.05], [R, 0.075], skin, [R, 0.075], [R, 0.11], pale, [R, 0.11], [R, 0.135], skin, [R, 0.135], [R, 0.2], IRON, [R + 0.007, 0.2], [R + 0.007, 0.235], DARK_IRON, [0.2, 0.236], ...curve(5, (t) => [0.2 - 0.1 * Math.sin((t * Math.PI) / 2), 0.24 + 0.045 * t] as const),
      graphite, ...curve(16, (t) => [bell(t), 0.29 + t * (L - 0.3)] as const), IRON, [bell(1) + 0.006, L - 0.008], [bell(1) + 0.006, L], [bell(1) - 0.014, L],
      tone(0x3a3633, 0.6, 0.6, 0, -0.45), ...curve(8, (t) => [bell(1 - t) - 0.014, L - t * (L - 0.29) + 0.001] as const), VOID, [0, 0.33]
    ], 72, 0.003);
    b.around(18, 0, () => b.bolt(0, R + 0.007, 0.218, 0.007));
    b.around(4, Math.PI / 4, () => { b.box(0, 0.185, 0.27, 0.05, 0.06, 0.07, IRON, 0.008); strut(b, 0.19, 0.3, bell(0.55) + 0.01, 0.52, 0.018, STEEL); });
    for (const t of [0.5, 0.8]) hoop(b, DARK_IRON, bell(t), 0.29 + t * (L - 0.3), 0.02, 0.006);
  },
  // Überschallbrenner: vier flache Rampen führen Luft ein, hinten ein achteckiger Schacht
  'engine-8': (b: Builder) => {
    const L = lengthOf('engine-8');
    const skin = paint(0x34393c, 0.46, 0.2);
    const dark = paint(0x24282a, 0.5);
    b.turn([skin, ...JOINT_IN, [R, 0.12], ...curve(8, (t) => [R - 0.03 * t, 0.13 + t * 0.5] as const), DARK_IRON, [0.195, 0.66], VOID, [0.1, 0.67]], 64, 0.003);
    b.around(4, 0, () => {
      // Rampe, Lippe und Schacht einer Seite
      b.fin([[R - 0.03, 0.1, 0.8, 0.2], [R + 0.004, 0.16, 0.8, 0.2]], dark, 0.01, 0.01);
      for (const x of [-0.108, 0.108]) b.at(new Matrix4().makeTranslation(x, 0, 0), () => b.fin([[R - 0.06, 0.12, 0.86, 0.014], [R + 0.075, 0.27, 0.86, 0.012]], skin, 0.05, 0.02));
      b.box(0, R + 0.073, 0.58, 0.222, 0.018, 0.56, skin, 0.005);
      b.box(0, R + 0.07, 0.297, 0.216, 0.012, 0.03, STEEL, 0.004);
      b.box(0, R + 0.034, 0.46, 0.2, 0.058, 0.02, VOID, 0.001);
      for (const z of [0.42, 0.58, 0.74]) b.box(0, R + 0.083, z, 0.15, 0.01, 0.045, DARK_IRON, 0.003);
      for (const x of [-0.09, 0.09]) for (const z of [0.36, 0.5, 0.66, 0.8]) b.bolt(x, R + 0.082, z, 0.0062);
    });
    // Schubschacht aus acht Platten, aussen verfärbt
    const sides = 8;
    const c = (r: number, z: number, i: number): V => { const a = ((i + 0.5) / sides) * 2 * Math.PI; return [r * Math.cos(a), r * Math.sin(a), z]; };
    const out = [[0.262, 0.72], [0.27, 0.86], [0.236, 1.04], [0.262, L]] as const;
    for (let i = 0; i < sides; i++) {
      const a = ((i + 1) / sides) * 2 * Math.PI;
      for (let k = 0; k < 3; k++) {
        const [r0, z0] = out[k]!;
        const [r1, z1] = out[k + 1]!;
        const slope = (r1 - r0) / (z1 - z0);
        const long = Math.hypot(1, slope);
        const n: V = [Math.cos(a) / long, Math.sin(a) / long, -slope / long];
        b.poly([c(r0, z0, i), c(r0, z0, i + 1), c(r1, z1, i + 1), c(r1, z1, i)], n, k ? heat(k === 1 ? 0.75 : 0.35) : skin, 0.3);
        if (k) b.poly([c(r0 - 0.016, z0, i), c(r0 - 0.016, z0, i + 1), c(r1 - 0.016, z1, i + 1), c(r1 - 0.016, z1, i)], [-n[0], -n[1], -n[2]], tone(0x3a3230, 0.9, 0.5, 0, -0.5));
      }
      b.poly([c(0.262, L, i), c(0.262, L, i + 1), c(0.246, L, i + 1), c(0.246, L, i)], [0, 0, 1], IRON);
    }
    b.turn([DARK_IRON, [0.2, 0.7], [0.262, 0.7], [0.262, 0.73]], 48, 0.002);
    b.turn([VOID, [0.25, 0.88], [0, 0.88]], 32, 0);
    // Mittelkeil
    b.turn([tone(0x4a403a, 1, 0.45, 0, -0.3), [0.09, 0.885], ...curve(6, (t) => [0.09 * (1 - t), 0.89 + t * 0.22] as const)], 8, 0);
  }
});
/** Beweglicher Teil der Schwenkdüse, Drehpunkt im Ursprung */
export const PIVOT = 0.36;
export const SWIVEL = (b: Builder): void => {
  const L = lengthOf('engine-5') - PIVOT;
  const bell = (t: number): number => 0.088 + 0.152 * Math.pow(t, 0.6);
  b.turn([
    IRON, [0.05, -0.07], [0.15, -0.05], [0.158, -0.02], [0.158, 0.012], DARK_IRON, [0.12, 0.035], [0.09, 0.055],
    ...curve(18, (t) => [bell(t), 0.065 + t * (L - 0.065), heat(0.08 + t * 0.9)] as const),
    STEEL, [bell(1) + 0.008, L - 0.012], [bell(1) + 0.008, L], [bell(1) - 0.012, L],
    tone(0x4a4440, 0.9, 0.55, 0, -0.45), ...curve(8, (t) => [bell(1 - t) - 0.012, L - t * (L - 0.065) + 0.001] as const), VOID, [0, 0.1]
  ], 72, 0.004);
  for (const t of [0.3, 0.52, 0.76]) hoop(b, IRON, bell(t), 0.065 + t * (L - 0.065), 0.016, 0.01);
  // Schubstangen zu den Stellmotoren
  b.around(4, 0, () => {
    strut(b, 0.232, 0.07, 0.17, 0.2, 0.018, STEEL);
    b.box(0, 0.168, 0.205, 0.036, 0.03, 0.036, IRON, 0.006);
  });
};
/** Einlauf nach +Y: schräger Mund vorn, dunkles Inneres, läuft hinten in die Verkleidung */
function intake(b: Builder, skin: Tone, dark: Tone): void {
  const w = 0.085;
  const y0 = 0.2;
  const top = 0.4;
  const lip = 0.014;
  const mouth = (y: number) => 0.05 + (y - 0.236) * 0.55;
  const tail = 0.58;
  // Seiten und Decke mit schräger Vorderkante
  for (const s of [-1, 1]) {
    b.poly([[s * w, y0, mouth(y0)], [s * w, top - 0.02, mouth(top)], [s * w, top - 0.02, 0.4], [s * w, 0.27, tail], [s * w, y0, tail]], [s, 0, 0], skin);
    b.poly([[s * (w - lip), y0, mouth(y0) + 0.004], [s * (w - lip), top - 0.02 - lip, mouth(top) + 0.004], [s * (w - lip), top - 0.02 - lip, 0.36], [s * (w - lip), y0, 0.36]], [-s, 0, 0], VOID);
    b.poly([[s * w, y0, mouth(y0)], [s * w, top - 0.02, mouth(top)], [s * (w - lip), top - 0.02 - lip, mouth(top) + 0.004], [s * (w - lip), y0, mouth(y0) + 0.004]], [0, 0.4, -0.9], IRON);
    b.poly([[s * w, top - 0.02, mouth(top)], [s * (w - 0.02), top, mouth(top)], [s * (w - 0.02), top, 0.4], [s * w, top - 0.02, 0.4]], [[s, 0, 0], [0, 1, 0], [0, 1, 0], [s, 0, 0]], skin, 1);
    b.poly([[s * w, top - 0.02, 0.4], [s * (w - 0.02), top, 0.4], [s * (w - 0.02), 0.285, tail], [s * w, 0.27, tail]], [[s, 0, 0], [0, 0.85, 0.5], [0, 0.85, 0.5], [s, 0, 0]], skin, 0.7);
  }
  const x = w - 0.02;
  b.poly([[-x, top, mouth(top)], [x, top, mouth(top)], [x, top, 0.4], [-x, top, 0.4]], [0, 1, 0], skin);
  b.poly([[-x, top, 0.4], [x, top, 0.4], [x, 0.285, tail], [-x, 0.285, tail]], [0, 0.85, 0.5], dark);
  b.poly([[-x, top, mouth(top)], [x, top, mouth(top)], [w - lip, top - 0.02 - lip, mouth(top) + 0.004], [lip - w, top - 0.02 - lip, mouth(top) + 0.004]], [0, 0.4, -0.9], IRON);
  b.poly([[lip - w, top - 0.02 - lip, mouth(top)], [w - lip, top - 0.02 - lip, mouth(top)], [w - lip, top - 0.02 - lip, 0.36], [lip - w, top - 0.02 - lip, 0.36]], [0, -1, 0], VOID);
  b.poly([[lip - w, y0, 0.3], [w - lip, y0, 0.3], [w - lip, top, 0.3], [lip - w, top, 0.3]], [0, 0, -1], VOID);
  // Rampe
  b.fin([[0.2, 0.0, 0.3, 0.05], [0.285, 0.13, 0.3, 0.05]], DARK_IRON, 0.05, 0.01);
  for (const z of [0.2, 0.34]) b.box(0, top + 0.002, z, 0.1, 0.008, 0.022, dark, 0.003);
}
// ───────────────────────────── Flamme ─────────────────────────────

interface FlameLook {
  length: number;
  radius: number;
  diamonds: number;
  /** Farben: Hülle, Mitte, Kern */
  outer: readonly [number, number, number];
  inner: readonly [number, number, number];
  core: readonly [number, number, number];
}
export const FLAMES: Record<string, FlameLook> = {
  'engine-11': { length: 3.2, radius: 0.17, diamonds: 3, outer: [0.85, 0.27, 0.11], inner: [0.8, 0.55, 0.42], core: [0.8, 0.86, 0.95] },
  'engine-10': { length: 2.6, radius: 0.15, diamonds: 2, outer: [1.0, 0.3, 0.05], inner: [1.0, 0.62, 0.22], core: [1.0, 0.86, 0.6] },
  'boost-3': { length: 1.3, radius: 0.06, diamonds: 1, outer: [1.0, 0.3, 0.05], inner: [1.0, 0.62, 0.22], core: [1.0, 0.86, 0.6] },
  'engine-1': { length: 1.7, radius: 0.12, diamonds: 0, outer: [1.0, 0.25, 0.035], inner: [1.0, 0.5, 0.11], core: [1.0, 0.8, 0.45] },
  'engine-2': { length: 3.1, radius: 0.21, diamonds: 4, outer: [1.0, 0.24, 0.035], inner: [1.0, 0.52, 0.13], core: [1.0, 0.86, 0.56] },
  'engine-3': { length: 4.1, radius: 0.2, diamonds: 6, outer: [0.85, 0.27, 0.11], inner: [0.72, 0.58, 0.55], core: [0.7, 0.88, 1.0] },
  'engine-4': { length: 1.25, radius: 0.12, diamonds: 0, outer: [0.5, 0.2, 0.09], inner: [0.42, 0.34, 0.36], core: [0.5, 0.6, 0.85] },
  'boost-1': { length: 1.9, radius: 0.1, diamonds: 2, outer: [1.0, 0.3, 0.05], inner: [1.0, 0.62, 0.22], core: [1.0, 0.86, 0.6] },
  'boost-2': { length: 2.7, radius: 0.14, diamonds: 3, outer: [1.0, 0.3, 0.05], inner: [1.0, 0.62, 0.22], core: [1.0, 0.86, 0.6] },
  'engine-5': { length: 3.6, radius: 0.2, diamonds: 5, outer: [1.0, 0.27, 0.05], inner: [1.0, 0.6, 0.24], core: [0.95, 0.92, 0.8] },
  'engine-6': { length: 1.1, radius: 0.1, diamonds: 0, outer: [1.0, 0.3, 0.04], inner: [1.0, 0.55, 0.16], core: [1.0, 0.78, 0.42] },
  'engine-7': { length: 3.4, radius: 0.19, diamonds: 5, outer: [1.0, 0.34, 0.08], inner: [1.0, 0.7, 0.36], core: [1.0, 0.94, 0.8] },
  'bell-1': { length: 4.4, radius: 0.17, diamonds: 3, outer: [1.0, 0.3, 0.05], inner: [1.0, 0.6, 0.2], core: [1.0, 0.9, 0.66] },
  'bell-2': { length: 5.4, radius: 0.27, diamonds: 3, outer: [1.0, 0.3, 0.05], inner: [1.0, 0.6, 0.2], core: [1.0, 0.9, 0.66] },
  'bell-3': { length: 5.8, radius: 0.26, diamonds: 4, outer: [1.0, 0.33, 0.08], inner: [1.0, 0.66, 0.3], core: [1.0, 0.92, 0.74] },
  'bell-4': { length: 2.6, radius: 0.19, diamonds: 0, outer: [0.42, 0.24, 0.16], inner: [0.6, 0.46, 0.36], core: [0.9, 0.8, 0.66] },
  'bell-5': { length: 2.8, radius: 0.2, diamonds: 2, outer: [0.16, 0.2, 0.34], inner: [0.3, 0.4, 0.62], core: [0.62, 0.76, 1.0] },
  'bell-6': { length: 5.0, radius: 0.22, diamonds: 3, outer: [1.0, 0.3, 0.05], inner: [1.0, 0.6, 0.2], core: [1.0, 0.9, 0.66] },
  'bell-7': { length: 1.4, radius: 0.1, diamonds: 0, outer: [0.42, 0.24, 0.16], inner: [0.6, 0.46, 0.36], core: [0.9, 0.8, 0.66] },
  'can-1': { length: 5.4, radius: 0.2, diamonds: 1, outer: [1.0, 0.36, 0.08], inner: [1.0, 0.74, 0.36], core: [1.0, 0.96, 0.8] },
  'can-2': { length: 2.8, radius: 0.17, diamonds: 0, outer: [0.7, 0.36, 0.14], inner: [0.9, 0.66, 0.36], core: [1.0, 0.92, 0.74] },
  'strap-3': { length: 2.0, radius: 0.07, diamonds: 1, outer: [1.0, 0.34, 0.06], inner: [1.0, 0.7, 0.3], core: [1.0, 0.94, 0.74] },
  'strap-1': { length: 3.0, radius: 0.1, diamonds: 1, outer: [1.0, 0.34, 0.06], inner: [1.0, 0.7, 0.3], core: [1.0, 0.94, 0.74] },
  'strap-2': { length: 4.6, radius: 0.16, diamonds: 1, outer: [1.0, 0.34, 0.06], inner: [1.0, 0.7, 0.3], core: [1.0, 0.94, 0.74] },
  'engine-9': { length: 3.9, radius: 0.21, diamonds: 6, outer: [1.0, 0.36, 0.1], inner: [1.0, 0.76, 0.46], core: [1.0, 0.97, 0.88] },
  'engine-8': { length: 4.6, radius: 0.22, diamonds: 7, outer: [0.5, 0.3, 0.3], inner: [0.45, 0.55, 0.75], core: [0.65, 0.85, 1.0] }
};
/**
 * Flamme aus weichen Leuchtkörpern (Gauss-Ellipsoide). Jeder wird zur Kamera gedreht und passend
 * verkürzt: Von der Seite entsteht ein Strahl, von hinten ein heller Kern.
 */
export function flameGeometry(id: string): InstancedBufferGeometry {
  const f = FLAMES[id]!;
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const shape: number[] = [];
  const tint: number[] = [];
  const add = (z: number, sr: number, sz: number, c: readonly number[], power: number, seed: number) => {
    shape.push(z, sr, sz, seed);
    tint.push(c[0]! * power, c[1]! * power, c[2]! * power, 0);
  };
  const { length: L, radius: r } = f;
  // Schein um die Düse, Hülle, Strahl, Kern; Leuchtwerte klein, weil sich viele überlagern
  add(0.05, r * 3.2, r * 3.2, f.outer, 0.022, 0.5);
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const wide = 0.6 + 0.62 * Math.sin(Math.min(1, t * 1.7) * Math.PI * 0.5) - 0.35 * t * t;
    add(t * L * 0.9, r * wide * 0.66, L * 0.075, f.outer, 0.19 * (1 - t * 0.95) ** 1.15, i);
  }
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    add(t * L * 0.7, r * (0.42 - 0.17 * t), L * 0.062, f.inner, 0.2 * (1 - t * 0.95) ** 1.05, 20 + i);
  }
  for (let i = 0; i < 4; i++) add(i * L * 0.05, r * (0.3 - i * 0.045), L * 0.04, f.core, 0.3 - i * 0.06, 40 + i);
  const step = r * 2.15;
  for (let i = 0; i < f.diamonds; i++) {
    const fade = 1 - i / (f.diamonds + 0.4);
    add(step * (i + 1), r * 0.23 * (0.7 + fade * 0.45), r * 0.36, f.core, 0.36 * fade ** 1.5, 60 + i);
  }
  g.setAttribute('shape', new InstancedBufferAttribute(new Float32Array(shape), 4));
  g.setAttribute('tint', new InstancedBufferAttribute(new Float32Array(tint), 4));
  g.instanceCount = shape.length / 4;
  g.boundingSphere = new Sphere(new Vector3(0, 0, L / 2), L);
  return g;
}
export function flameMaterial(grunge: DataTexture): ShaderMaterial {
  const material = new ShaderMaterial({
    name: 'flame', transparent: true, depthWrite: false, fog: true, side: DoubleSide,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
    blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
    uniforms: UniformsUtils.merge([UniformsLib.fog, { uFlow: { value: new Vector4() }, uNoise: { value: null } }]),
    vertexShader: `
attribute vec4 shape;
attribute vec4 tint;
uniform vec4 uFlow; // x Schub, y Zeit
varying vec2 vQ;
varying vec4 vFlow;
varying vec3 vTint;
#include <common>
#include <fog_pars_vertex>
void main() {
  float amount = uFlow.x;
  float t = uFlow.y;
  float seed = shape.w;
  float flick = 1.0 + 0.13 * sin(t * 41.0 + seed * 5.1) + 0.09 * sin(t * 67.0 + seed * 2.3);
  float reach = mix(0.35, 1.0, amount) * (1.0 + 0.05 * sin(t * 23.0) + 0.04 * sin(t * 57.0 + 1.0));
  float sr = shape.y * mix(0.7, 1.0, amount) * (1.0 + 0.05 * sin(t * 53.0 + seed * 3.7));
  float sz = shape.z * reach;
  vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, shape.x * reach, 1.0);
  vec3 axis = normalize((modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
  vec3 view = normalize(mvPosition.xyz);
  float along = dot(axis, view);
  vec3 flat3 = axis - view * along;
  float sine = length(flat3);
  vec3 e1 = sine > 0.02 ? flat3 / sine : normalize(cross(view, vec3(0.0, 1.0, 0.0)));
  vec3 e2 = cross(view, e1);
  float s1 = sqrt(sz * sz * sine * sine + sr * sr * along * along);
  // von hinten schaut man durch die ganze Länge: heller, aber gebremst
  float depth = pow(sz / s1, 0.35);
  vQ = position.xy;
  mvPosition.xyz += (e1 * position.x * s1 + e2 * position.y * sr) * 2.7;
  vFlow = vec4((position.x * s1 * 2.7 + shape.x * reach * sine) * 0.55 - t * 3.1, position.y * sr * 2.7 * 1.9 + seed * 0.013, sine, 0.0);
  vTint = tint.rgb * flick * depth * smoothstep(0.0, 0.25, amount) * mix(0.6, 1.0, amount);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `
uniform sampler2D uNoise;
varying vec2 vQ;
varying vec4 vFlow;
varying vec3 vTint;
#include <common>
#include <fog_pars_fragment>
void main() {
  float d = dot(vQ, vQ);
  if (d > 1.0) discard;
  float g = exp(-3.6 * d) - 0.0273;
  float n = texture2D(uNoise, vFlow.xy).r;
  g *= mix(1.0, 0.45 + 1.1 * n, 0.3 + 0.7 * vFlow.z * smoothstep(0.0, 0.5, d));
  gl_FragColor = vec4(vTint * g, 1.0);
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      gl_FragColor.rgb *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      gl_FragColor.rgb *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
  });
  material.uniforms.uNoise!.value = grunge;
  return material;
}
