/** Werft: Umbauten am eigenen Schiff und die Küstenbatterie. Kosten Coins, zählen in jeder Wache. Alles erfunden. */
import type { Gear } from './watch.ts';

export type RefitId = 'guns' | 'magazine' | 'rail' | 'tubes' | 'armor' | 'mast' | 'rudder' | 'shore';
export interface Refit {
  id: RefitId;
  name: string;
  /** Preis je Stufe */
  costs: readonly number[];
  /** Wirkung je Stufe, ganz kurz */
  gives: readonly string[];
  /** Wirkung der höchsten gebauten Stufe */
  gear: readonly Partial<Gear>[];
}
export const REFITS: readonly Refit[] = [
  { id: 'tubes', name: 'Chaff launchers', costs: [400, 1100], gives: ['2 more chaff', '4 more chaff'], gear: [{ tubes: 2 }, { tubes: 4 }] },
  { id: 'rudder', name: 'Twin rudders', costs: [500, 1300], gives: ['Turns 50% faster', 'Turns twice as fast'], gear: [{ helm: 1.5 }, { helm: 2 }] },
  { id: 'magazine', name: 'Magazine', costs: [700, 1900], gives: ['2 more missiles', '4 more missiles'], gear: [{ rounds: 2 }, { rounds: 4 }] },
  { id: 'guns', name: 'Gun mounts', costs: [800, 2200], gives: ['Guns hit more often', 'Guns hit twice as often'], gear: [{ battery: 1.5 }, { battery: 2 }] },
  { id: 'mast', name: 'Taller mast', costs: [900, 2400], gives: ['Finds low flyers earlier', 'Sees through jamming earlier'], gear: [{ mast: 700 }, { mast: 1300 }] },
  { id: 'rail', name: 'Second rail', costs: [1200, 3000], gives: ['Reloads 25% faster', 'Reloads 45% faster'], gear: [{ reload: 0.75 }, { reload: 0.55 }] },
  { id: 'armor', name: 'Armor belt', costs: [1500, 4000], gives: ['Survives 1 more hit', 'Survives 2 more hits'], gear: [{ hull: 1 }, { hull: 2 }] },
  { id: 'shore', name: 'Shore battery', costs: [1800, 3600, 6800], gives: ['Ramp: 1 shot per watch', 'Trucks: 2 shots, more range', 'Silos: 3 shots, full range'], gear: [{ shore: 1 }, { shore: 2 }, { shore: 3 }] }
];
export type Refits = Partial<Record<RefitId, number>>;
export const refitById = (id: RefitId): Refit => REFITS.find((r) => r.id === id)!;

export function parseRefits(raw: unknown): Refits {
  const out: Refits = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const { id, costs } of REFITS) {
    const n = (raw as Record<string, unknown>)[id];
    if (typeof n === 'number' && Number.isInteger(n) && n > 0) out[id] = Math.min(costs.length, n);
  }
  return out;
}
/** Preis der nächsten Stufe; null = fertig ausgebaut */
export const nextCost = (refits: Refits, id: RefitId): number | null => refitById(id).costs[refits[id] ?? 0] ?? null;
export const withRefit = (gear: Gear, refits: Refits): Gear =>
  REFITS.reduce((g, { id, gear: steps }) => ({ ...g, ...(refits[id] ? steps[refits[id]! - 1] : {}) }), gear);

/** Küstenbatterie: Reichweite und Schaden je Stufe; schiesst aus dem Süden, der Kurs des Schiffs ist egal */
export interface Battery { kind: string; shots: number; reach: number; damage: number }
export const BATTERIES: readonly Battery[] = [
  { kind: 'Ramp', shots: 1, reach: 3600, damage: 420 },
  { kind: 'Trucks', shots: 2, reach: 4500, damage: 420 },
  { kind: 'Silos', shots: 3, reach: 6000, damage: 620 }
];
