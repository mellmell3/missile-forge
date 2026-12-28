/** Raketenteile. Alles erfunden, nur Spielwerte. */
export type Slot = 'nose' | 'body' | 'wings' | 'engine';
export const SLOTS: readonly Slot[] = ['nose', 'body', 'wings', 'engine'];
export const SLOT_NAMES: Record<Slot, string> = {
  nose: 'Spitze',
  body: 'Körper',
  wings: 'Flügel',
  engine: 'Antrieb'
};

/** speed m/s · range m · damage Punkte · agility Grad/s */
export interface Stats {
  speed: number;
  range: number;
  damage: number;
  agility: number;
}
export type StatKey = keyof Stats;
export const STAT_KEYS: readonly StatKey[] = ['speed', 'range', 'damage', 'agility'];
export const STAT_NAMES: Record<StatKey, string> = {
  speed: 'Tempo',
  range: 'Reichweite',
  damage: 'Schaden',
  agility: 'Wendigkeit'
};
export const STAT_UNITS: Record<StatKey, string> = { speed: 'm/s', range: 'm', damage: '', agility: '°/s' };
/** Volle Balkenlänge in der Werkstatt */
export const STAT_MAX: Stats = { speed: 240, range: 3600, damage: 440, agility: 52 };

export type PartId =
  | 'nose-1' | 'nose-2' | 'nose-3' | 'nose-4'
  | 'body-1' | 'body-2' | 'body-3'
  | 'wings-1' | 'wings-2' | 'wings-3'
  | 'engine-1' | 'engine-2' | 'engine-3';

export interface Part {
  id: PartId;
  slot: Slot;
  name: string;
  price: number;
  add: Partial<Stats>;
}

export const PARTS: readonly Part[] = [
  { id: 'nose-1', slot: 'nose', name: 'Stummel', price: 0, add: { damage: 60 } },
  { id: 'nose-2', slot: 'nose', name: 'Keil', price: 250, add: { damage: 110, speed: 10 } },
  { id: 'nose-3', slot: 'nose', name: 'Hammer', price: 900, add: { damage: 230, speed: -10, agility: -3 } },
  { id: 'nose-4', slot: 'nose', name: 'Titan', price: 2400, add: { damage: 400, speed: -20, agility: -6 } },
  { id: 'body-1', slot: 'body', name: 'Kurz', price: 0, add: { range: 1700 } },
  { id: 'body-2', slot: 'body', name: 'Mittel', price: 200, add: { range: 2500, agility: -2 } },
  { id: 'body-3', slot: 'body', name: 'Lang', price: 800, add: { range: 3500, damage: 30, agility: -4 } },
  { id: 'wings-1', slot: 'wings', name: 'Klein', price: 0, add: { agility: 30 } },
  { id: 'wings-2', slot: 'wings', name: 'Delta', price: 200, add: { agility: 40, speed: 5 } },
  { id: 'wings-3', slot: 'wings', name: 'Kreuz', price: 700, add: { agility: 52, range: -100 } },
  { id: 'engine-1', slot: 'engine', name: 'Funke', price: 0, add: { speed: 130 } },
  { id: 'engine-2', slot: 'engine', name: 'Sturm', price: 300, add: { speed: 175, range: 100 } },
  { id: 'engine-3', slot: 'engine', name: 'Blitz', price: 1100, add: { speed: 225, agility: -2 } }
];

export type Loadout = Record<Slot, PartId>;
export const STARTER: Loadout = { nose: 'nose-1', body: 'body-1', wings: 'wings-1', engine: 'engine-1' };

export const partById = (id: string): Part | undefined => PARTS.find((p) => p.id === id);
export const partsOf = (slot: Slot): Part[] => PARTS.filter((p) => p.slot === slot);

export function statsOf(loadout: Loadout): Stats {
  const sum: Stats = { speed: 0, range: 0, damage: 0, agility: 0 };
  for (const slot of SLOTS) {
    const add = partById(loadout[slot])?.add ?? {};
    for (const key of STAT_KEYS) sum[key] += add[key] ?? 0;
  }
  return sum;
}
