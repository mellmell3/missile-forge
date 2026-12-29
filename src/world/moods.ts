/** Tageszeit und Wetter: alle Farben für Himmel, Meer und Licht an einem Ort. Wenig Farbe, viel Grau: Nordsee im Kalten Krieg. */
import { Color, Vector2, Vector4 } from 'three';
import type { RegionId } from '../core/regions.ts';

export type Mood = 'dawn' | 'day' | 'dusk' | 'night' | 'storm' | 'clear';
type Rgb = [number, number, number];

export interface Weather {
  /** Horizont: rundum, breit um die Sonne, Kern bei der Sonne */
  base: Rgb; wide: Rgb; core: Rgb;
  /** klarer Himmel über dem Horizont: von der Sonne weg, zur Sonne hin */
  high: Rgb; clear: Rgb;
  /** Glut hinter dem Dunst */
  glow: Rgb; heart: Rgb;
  /** Wolken: Unterseite, dünne Stellen, von der Sonne getroffen, gegenüber der Sonne */
  shade: Rgb; thin: Rgb; lit: Rgb; front: Rgb;
  /** Rand der Wolkendecke zur Sonne hin in km (klein = mehr offen), Dichte, Höhe des Lichts für die Wolken, Regen */
  edge: number; dense: number; slope: number; rain: number;
  /** Sterne, Mondscheibe */
  stars: number; disk: number;
  /** Meer: Glitzern, Wasserkörper, Schaum, Schaum in der Sonne, Wind */
  glitter: Rgb; water: number; foam: Rgb; gold: Rgb; wind: number;
  /** Sonne oder Mond: Farbe, Stärke, Höhe in Grad */
  sun: Rgb; power: number; height: number;
  /** Aufhellung von oben und unten */
  sky: Rgb; ground: Rgb; fill: number;
  fog: Rgb; haze: number;
  /** Belichtung und Sättigung der Filmstufe */
  exposure: number; color: number;
  /** Farbe des Wasserkörpers mal so viel; Flocken in der Luft: Schnee positiv, Asche negativ, −1…1 */
  tint?: Rgb; flakes?: number;
  /** Richtung der Sonne in Grad, wenn sie nicht hinter dem Ziel stehen soll (Basis von oben) */
  from?: number;
}

const dusk: Weather = {
  base: [0.135, 0.163, 0.19], wide: [0.3, 0.175, 0.085], core: [0.46, 0.24, 0.085],
  high: [0.125, 0.15, 0.172], clear: [0.62, 0.56, 0.47], glow: [0.8, 0.43, 0.19], heart: [1.7, 1, 0.48],
  shade: [0.04, 0.049, 0.059], thin: [0.195, 0.22, 0.243], lit: [0.64, 0.375, 0.22], front: [0.125, 0.122, 0.122],
  edge: 15, dense: 0, slope: 0.05, rain: 0.62, stars: 0, disk: 0,
  glitter: [1, 0.6, 0.31], water: 1, foam: [0.3, 0.325, 0.345], gold: [0.3, 0.17, 0.09], wind: 1,
  sun: [1, 0.77, 0.58], power: 2.4, height: 9, sky: [0.66, 0.73, 0.8], ground: [0.2, 0.24, 0.27], fill: 1.35,
  fog: [0.185, 0.2, 0.218], haze: 0.0001, exposure: 1, color: 0.94
};

export const WEATHER: Record<Mood, Weather> = {
  dusk,
  /** kalter, klarer Morgen: fahles Licht, dünne Wolken */
  dawn: {
    ...dusk,
    base: [0.27, 0.315, 0.35], wide: [0.24, 0.2, 0.16], core: [0.4, 0.31, 0.2],
    high: [0.21, 0.275, 0.33], clear: [0.6, 0.6, 0.57], glow: [0.62, 0.48, 0.32], heart: [2.1, 1.7, 1.15],
    shade: [0.13, 0.15, 0.17], thin: [0.36, 0.4, 0.43], lit: [0.7, 0.58, 0.45], front: [0.22, 0.22, 0.22],
    edge: 7.5, dense: -0.05, slope: 0.12, rain: 0.15,
    glitter: [1, 0.83, 0.62], water: 2.7, foam: [0.45, 0.48, 0.5], gold: [0.3, 0.24, 0.17], wind: 0.82,
    sun: [1, 0.88, 0.72], power: 3.1, height: 13, sky: [0.7, 0.79, 0.88], ground: [0.25, 0.29, 0.32], fill: 1.9,
    fog: [0.33, 0.365, 0.395], haze: 0.00013, exposure: 1.2, color: 0.86
  },
  /** Tag: aufgerissene Haufenwolken, Sonne schräg von hinten links, das Schiff liegt im Licht */
  day: {
    ...dusk,
    base: [0.41, 0.48, 0.55], wide: [0.08, 0.075, 0.065], core: [0.1, 0.09, 0.07],
    high: [0.15, 0.255, 0.4], clear: [0.5, 0.6, 0.69], glow: [0.2, 0.19, 0.17], heart: [0.4, 0.38, 0.34],
    shade: [0.3, 0.325, 0.36], thin: [0.68, 0.71, 0.74], lit: [0.98, 0.93, 0.85], front: [0.42, 0.41, 0.39],
    edge: 13, dense: -0.165, slope: 0.85, rain: 0.1,
    glitter: [1, 0.97, 0.92], water: 2.9, foam: [0.78, 0.81, 0.82], gold: [0.2, 0.19, 0.17], wind: 0.95,
    sun: [1, 0.91, 0.77], power: 9.5, height: 33, sky: [0.6, 0.76, 0.95], ground: [0.22, 0.28, 0.32], fill: 0.7,
    fog: [0.45, 0.505, 0.555], haze: 0.00012, exposure: 0.9, color: 0.92, tint: [0.82, 1.02, 1.1], from: 143
  },
  /** klarer Vormittag über der Basis: tiefe warme Sonne von links, blauer Himmel, wenig Wind */
  clear: {
    ...dusk,
    base: [0.4, 0.47, 0.54], wide: [0.12, 0.11, 0.09], core: [0.14, 0.12, 0.09],
    high: [0.17, 0.27, 0.42], clear: [0.5, 0.6, 0.7], glow: [0.2, 0.18, 0.14], heart: [0.4, 0.36, 0.28],
    shade: [0.3, 0.33, 0.37], thin: [0.72, 0.75, 0.78], lit: [0.8, 0.76, 0.68], front: [0.25, 0.25, 0.25],
    edge: 3, dense: -0.12, slope: 0.7, rain: 0,
    glitter: [1, 0.94, 0.84], water: 2.5, foam: [0.8, 0.82, 0.83], gold: [0.2, 0.18, 0.14], wind: 0.5,
    sun: [1, 0.86, 0.68], power: 5.4, height: 27, sky: [0.5, 0.66, 0.9], ground: [0.26, 0.25, 0.2], fill: 1.55,
    fog: [0.42, 0.5, 0.58], haze: 0.00016, exposure: 0.92, color: 0.98, tint: [0.66, 1.02, 1.12], from: 112
  },
  /** Mondnacht: Mond hinter aufgerissenen Wolken, Sterne in den Lücken */
  night: {
    ...dusk,
    base: [0.0115, 0.0165, 0.025], wide: [0.017, 0.022, 0.03], core: [0.03, 0.037, 0.047],
    high: [0.0055, 0.0085, 0.015], clear: [0.022, 0.03, 0.043], glow: [0.03, 0.038, 0.05], heart: [0.02, 0.025, 0.03],
    shade: [0.0032, 0.0045, 0.0068], thin: [0.0125, 0.0165, 0.0235], lit: [0.085, 0.1, 0.12], front: [0.0065, 0.0078, 0.01],
    edge: 6, dense: -0.06, slope: 0.26, rain: 0.35, stars: 1, disk: 1,
    glitter: [0.115, 0.135, 0.16], water: 0.12, foam: [0.05, 0.058, 0.068], gold: [0.03, 0.035, 0.042], wind: 0.8,
    sun: [0.66, 0.79, 1], power: 0.34, height: 15, sky: [0.45, 0.6, 0.85], ground: [0.14, 0.19, 0.26], fill: 0.14,
    fog: [0.0125, 0.0175, 0.0255], haze: 0.00011, exposure: 3.1, color: 0.66
  },
  /** Sturm: tiefe Wolken, Regen, viel Gischt */
  storm: {
    ...dusk,
    base: [0.125, 0.142, 0.155], wide: [0.05, 0.05, 0.046], core: [0.07, 0.066, 0.055],
    high: [0.1, 0.118, 0.13], clear: [0.24, 0.255, 0.26], glow: [0.1, 0.095, 0.08], heart: [0.12, 0.11, 0.09],
    shade: [0.034, 0.041, 0.048], thin: [0.15, 0.168, 0.18], lit: [0.12, 0.115, 0.105], front: [0.07, 0.072, 0.075],
    edge: 22, dense: 0.05, slope: 0.4, rain: 0.95,
    glitter: [0.3, 0.29, 0.27], water: 1.25, foam: [0.33, 0.35, 0.365], gold: [0.07, 0.065, 0.055], wind: 1.42,
    sun: [0.86, 0.9, 0.95], power: 0.75, height: 28, sky: [0.6, 0.67, 0.73], ground: [0.18, 0.21, 0.23], fill: 1.25,
    fog: [0.135, 0.152, 0.165], haze: 0.00026, exposure: 1.35, color: 0.76
  }
};

const COLORS = ['base', 'wide', 'core', 'high', 'clear', 'glow', 'heart', 'shade', 'thin', 'lit', 'front', 'fog', 'foam', 'gold', 'sky'] as const;
/** alle Farben zu diesem Ton hin; die Helligkeit bleibt, k mal so hell */
const wash = (w: Weather, tone: Rgb, t: number, k = 1): Weather => {
  const out = { ...w };
  for (const name of COLORS) {
    const c = w[name];
    const l = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15;
    out[name] = c.map((v, i) => (v * (1 - t) + l * tone[i]! * t) * k) as Rgb;
  }
  return out;
};
/** Das Seegebiet färbt jede Tageszeit nur leicht: gleiches Licht, andere Luft */
const LOOKS: Record<RegionId, (w: Weather) => Weather> = {
  home: (w) => w,
  ocean: (w) => ({ ...w, wind: w.wind * 1.18, haze: w.haze * 1.1 }),
  ice: (w) => {
    const c = wash(w, [0.9, 1.02, 1.13], 0.62, 1.08);
    return { ...c, haze: w.haze * 1.35, wind: w.wind * 0.72, edge: w.edge * 0.8, color: w.color * 0.86, tint: [0.8, 1.02, 1.12], flakes: 0.55 };
  },
  reef: (w) => {
    const c = wash(w, [1.0, 1.0, 0.98], 0.25, 1.06);
    return { ...c, haze: w.haze * 0.7, wind: w.wind * 0.78, edge: w.edge * 0.62, dense: w.dense - 0.05, power: w.power * 1.15, height: w.height * 1.25, color: Math.min(1, w.color * 1.08), tint: [0.84, 1.14, 1.1] };
  },
  ash: (w) => {
    const c = wash(w, [1.12, 0.97, 0.82], 0.7, 0.86);
    return { ...c, haze: w.haze * 1.15, edge: w.edge * 1.25, dense: w.dense + 0.02, rain: Math.min(w.rain, 0.6), color: w.color * 0.9, power: w.power * 0.85, tint: [1.1, 0.95, 0.82], flakes: -0.7 };
  }
};
export const weatherOf = (mood: Mood, region: RegionId = 'home'): Weather => LOOKS[region](WEATHER[mood]);

/** Diese Werte teilen sich Himmel und Meer; apply() ändert sie für alle zugleich */
export function moodUniforms() {
  const color = () => ({ value: new Color() });
  return {
    uBase: color(), uWide: color(), uCore: color(), uHigh: color(), uClear: color(), uGlow: color(), uHeart: color(),
    uShade: color(), uThin: color(), uLit: color(), uFront: color(),
    /** Richtung zur Sonne in der Ebene */
    uSunAz: { value: new Vector2() },
    /** Wolkenrand, Dichte, Lichthöhe, Regen */
    uClouds: { value: new Vector4() },
    /** Sterne, Mond, Wasserhelligkeit, Wind */
    uNight: { value: new Vector4() },
    uGlitter: color(), uWhite: color(), uGold: color(), uTint: { value: new Color(1, 1, 1) }
  };
}
export type MoodUniforms = ReturnType<typeof moodUniforms>;
export function apply(u: MoodUniforms, w: Weather): void {
  const set = (target: { value: Color }, c: Rgb) => target.value.setRGB(...c);
  set(u.uBase, w.base); set(u.uWide, w.wide); set(u.uCore, w.core); set(u.uHigh, w.high); set(u.uClear, w.clear);
  set(u.uGlow, w.glow); set(u.uHeart, w.heart); set(u.uShade, w.shade); set(u.uThin, w.thin); set(u.uLit, w.lit); set(u.uFront, w.front);
  u.uClouds.value.set(w.edge, w.dense, w.slope, w.rain);
  u.uNight.value.set(w.stars, w.disk, w.water, w.wind);
  set(u.uGlitter, w.glitter); set(u.uWhite, w.foam); set(u.uGold, w.gold); set(u.uTint, w.tint ?? [1, 1, 1]);
}

/** Wachbeginn → Stimmung */
export const moodAt = (hour: number, rough = false): Mood => (rough && hour > 6 && hour < 18 ? 'storm' : hour < 6 || hour >= 20 ? 'night' : hour < 11 ? 'dawn' : hour < 16 ? 'day' : 'dusk');
