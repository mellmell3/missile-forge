/**
 * Seegebiete: Jedes Ziel gehört in genau eines, das Gebiet bestimmt Wetter, Inseln am Horizont und wie gut Suchköpfe sehen.
 * Das Flaggschiff eines Gebiets ist ein stärkeres Schiff mit eigenem Namen. Es ist Kür und sperrt nie etwas. Reine Rechnung, alles erfunden.
 */
import type { Guard } from './escort.ts';
import { hills } from './shore.ts';
import { shipById, type HullDef, type ShipDef, type ShipId, type TargetId } from './ships.ts';

export type RegionId = 'home' | 'ocean' | 'ice' | 'reef' | 'ash';
export interface FlagDef extends HullDef { flag: RegionId; guards: readonly Guard[] }
export interface Region {
  id: RegionId;
  name: string;
  /** ein Satz fürs Kartenblatt */
  note: string;
  /** Mitte auf der Karte: Länge, Breite */
  at: readonly [number, number];
  targets: readonly TargetId[];
  /** Reichweite der Suchköpfe mal so viel: Hitze, Radar; blur = so viel schlechter zielt ihre Flak, 0…1 */
  heat?: number;
  radar?: number;
  blur?: number;
  boss: { name: string; hull: ShipId; hp: number; missiles: number; reward: number; guards: readonly Guard[] };
}

export const REGIONS: readonly Region[] = [
  {
    id: 'home', name: 'Home Waters', note: 'Coast in sight, light traffic.', at: [-71, 36.5], targets: ['dinghy', 'speedboat', 'trawler'],
    boss: { name: 'Sea Rat', hull: 'patrol', hp: 460, missiles: 6, reward: 950, guards: [{ id: 'speedboat', ahead: 70, side: 150 }, { id: 'speedboat', ahead: -80, side: -120 }] }
  },
  {
    id: 'ocean', name: 'North Atlantic', note: 'Open water, nothing to hide behind.', at: [-34, 46], targets: ['patrol', 'corvette', 'station'],
    boss: { name: 'Grey Wolf', hull: 'corvette', hp: 1250, missiles: 7, reward: 2400, guards: [{ id: 'patrol', ahead: 170, side: 340 }, { id: 'patrol', ahead: -160, side: -260 }] }
  },
  {
    id: 'ice', name: 'Arctic', note: 'Cold sea: heat seekers lock farther out.', at: [2, 74], targets: ['frigate', 'cruiser', 'bunker'], heat: 1.3,
    boss: { name: 'Ice King', hull: 'cruiser', hp: 2700, missiles: 9, reward: 7000, guards: [{ id: 'corvette', ahead: 230, side: 430 }, { id: 'patrol', ahead: -210, side: 330 }] }
  },
  {
    id: 'reef', name: 'Tropics', note: 'Warm sea: heat seekers lock late.', at: [-58, 17], targets: ['carrier', 'base'], heat: 0.7,
    boss: { name: 'Monsoon', hull: 'carrier', hp: 3800, missiles: 11, reward: 12500, guards: [{ id: 'frigate', ahead: 190, side: 640 }, { id: 'corvette', ahead: -330, side: -420 }, { id: 'corvette', ahead: -240, side: 520 }] }
  },
  {
    id: 'ash', name: 'Ash Island', note: 'Ash in the air: radar sees less, theirs too.', at: [-17, -4], targets: ['battleship'], radar: 0.7, blur: 0.25,
    boss: { name: 'Firebrand', hull: 'battleship', hp: 4800, missiles: 13, reward: 21000, guards: [{ id: 'frigate', ahead: 240, side: 560 }, { id: 'frigate', ahead: -260, side: 420 }, { id: 'corvette', ahead: 60, side: -520 }] }
  }
];
const BY = Object.fromEntries(REGIONS.map((r) => [r.id, r])) as Record<RegionId, Region>;
export const regionById = (id: RegionId): Region => BY[id];
export const isRegion = (id: unknown): id is RegionId => typeof id === 'string' && Object.hasOwn(BY, id);
/** Gebiet eines Ziels; Flaggschiffe tragen es selbst */
export const regionOf = (ship: Pick<ShipDef, 'id' | 'flag'>): Region => (ship.flag ? BY[ship.flag] : REGIONS.find((r) => r.targets.includes(ship.id)) ?? REGIONS[0]!);

/** Das Flaggschiff als Ziel: Rumpf und Kennung des gewöhnlichen Schiffs, damit alles passt, was daran hängt */
export function flagship(id: RegionId): FlagDef {
  const { hull, ...own } = BY[id].boss;
  return { ...shipById(hull), ...own, flag: id };
}
/** offen, sobald jedes Schiff des Gebiets einmal versenkt ist */
export const flagOpen = (id: RegionId, sunk: Partial<Record<TargetId, number>>): boolean => BY[id].targets.every((t) => !!shipById(t).opens || !!sunk[t]);

// ───────────── Inseln und Eis am Horizont ─────────────
/** isle = Insel mit Strand, cone = Vulkan, berg = Eisberg, tafel = flacher Tafeleisberg, coast = Festland; Ort in m vom Startpunkt des Schiffs, −z liegt vom Flugzeug aus dahinter */
export interface Rock { kind: 'isle' | 'cone' | 'berg' | 'tafel' | 'coast'; x: number; z: number; r: number; h: number; seed: number }
const rock = (kind: Rock['kind'], x: number, z: number, r: number, h: number, seed: number): Rock => ({ kind, x, z, r, h, seed });
export const ROCKS: Record<RegionId, readonly Rock[]> = {
  home: [rock('coast', 0, -5200, 1500, 120, 5)],
  ocean: [],
  ice: [
    rock('berg', -640, -1900, 120, 62, 3), rock('berg', 420, -2350, 170, 84, 4), rock('tafel', 1500, -2700, 520, 34, 5), rock('berg', -1650, -2500, 210, 70, 6), rock('berg', 60, -3300, 130, 48, 7),
    rock('berg', -2700, -3100, 260, 105, 8), rock('berg', 2700, -2100, 150, 58, 9), rock('tafel', -760, -3700, 700, 30, 10), rock('berg', 1050, -1700, 60, 26, 11), rock('berg', -1180, -1650, 48, 20, 12), rock('berg', 2100, -3600, 230, 92, 13)
  ],
  reef: [rock('isle', -900, -2500, 330, 16, 21), rock('isle', 780, -2900, 460, 58, 22), rock('isle', 2300, -2600, 260, 7, 23), rock('isle', -2300, -3300, 700, 130, 24), rock('isle', -120, -3900, 220, 6, 25)],
  ash: [rock('cone', -420, -4700, 2300, 780, 31), rock('isle', 1750, -2900, 300, 40, 32), rock('isle', -2350, -2700, 170, 22, 33)]
};
const FLOOR = -13;
const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Höhe eines Felsens an einem Ort, unter Wasser negativ */
export function rockAt(k: Rock, x: number, z: number): number {
  const [dx, dz] = [x - k.x, z - k.z];
  const n = (scale: number, shift = 0): number => hills(k.seed, dx / scale + 40 + shift, dz / scale + 40 + shift);
  if (k.kind === 'coast') {
    const inland = -(dz + (n(900) - 0.5) * 900 + (n(210, 3) - 0.5) * 220);
    if (inland < 0) return Math.max(FLOOR, inland * 0.06);
    return Math.min(inland, 40) * 0.12 + smooth(60, 900, inland) * k.h * (0.35 + 0.9 * n(620, 7)) + smooth(20, 200, inland) * 10 * n(120, 11);
  }
  const far = Math.hypot(dx, dz) / k.r;
  if (far > 1.6) return FLOOR;
  // ausgefranster Umriss
  const d = far * (1 + (n(k.r * 0.55) - 0.5) * 0.5 + (n(k.r * 0.17, 5) - 0.5) * 0.16);
  if (k.kind === 'berg') return d > 1 ? FLOOR : k.h * (1 - d ** 2.4) * (0.45 + 0.75 * n(k.r * 0.4, 9));
  if (k.kind === 'tafel') return d > 1 ? FLOOR : k.h * smooth(1, 0.95, d) * (0.9 + 0.12 * n(k.r * 0.2, 9));
  if (d > 1) return Math.max(FLOOR, (1 - d) * 40);
  if (k.kind === 'cone') {
    const ribs = 1 - 0.2 * Math.abs(n(k.r * 0.06, 2) - 0.5) * smooth(0.05, 0.3, d);
    const crater = smooth(0.075, 0.03, far) * 90;
    return Math.min(k.h * (1 - 0.055 / 0.62), k.h * (1 - d) ** 1.9 * ribs + 2 * (1 - d)) - crater;
  }
  return Math.min((1 - d) * k.r * 0.09, 2.2) + smooth(0.94, 0.5, d) * k.h * (0.35 + 0.65 * n(k.r * 0.34, 7));
}
/** höchster Boden eines Gebiets an einem Ort; FLOOR = offenes Meer */
export function rise(id: RegionId, x: number, z: number): number {
  let y = FLOOR;
  for (const k of ROCKS[id]) if (k.kind === 'coast' || Math.abs(x - k.x) < k.r * 1.6 && Math.abs(z - k.z) < k.r * 1.6) y = Math.max(y, rockAt(k, x, z));
  return y;
}
