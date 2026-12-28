import { PARTS, SLOTS, STARTER, partById, type Loadout, type PartId } from './parts.ts';
import { SHIPS, shipById, type ShipId } from './ships.ts';

export type Steering = 'finger' | 'tilt';
export interface Save {
  version: 1;
  coins: number;
  owned: PartId[];
  loadout: Loadout;
  sunk: Partial<Record<ShipId, number>>;
  target: ShipId;
  steering: Steering;
  sound: boolean;
}

const KEY = 'missile-forge';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

export const newSave = (): Save => ({
  version: 1, coins: 0, owned: PARTS.filter((p) => p.price === 0).map((p) => p.id),
  loadout: { ...STARTER }, sunk: {}, target: 'dinghy', steering: 'finger', sound: true
});

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** Nimmt nur, was gültig ist; Kaputtes fällt auf den Anfang zurück. */
export function parseSave(text: string | null): Save {
  const save = newSave();
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text ?? '') as Record<string, unknown>;
  } catch {
    return save;
  }
  if (!raw || typeof raw !== 'object' || raw.version !== 1) return save;
  save.coins = count(raw.coins);
  if (Array.isArray(raw.owned)) {
    for (const id of raw.owned) {
      const part = typeof id === 'string' ? partById(id) : undefined;
      if (part && !save.owned.includes(part.id)) save.owned.push(part.id);
    }
  }
  const loadout = (raw.loadout ?? {}) as Record<string, unknown>;
  for (const slot of SLOTS) {
    const part = partById(String(loadout[slot]));
    if (part?.slot === slot && save.owned.includes(part.id)) save.loadout[slot] = part.id;
  }
  const sunk = (raw.sunk ?? {}) as Record<string, unknown>;
  for (const ship of SHIPS) {
    const n = count(sunk[ship.id]);
    if (n) save.sunk[ship.id] = n;
  }
  const target = shipById(String(raw.target));
  if (target && isUnlocked(save, target.id)) save.target = target.id;
  if (raw.steering === 'tilt') save.steering = 'tilt';
  // ältere Spielstände kennen das Feld nicht: Ton an
  if (raw.sound === false) save.sound = false;
  return save;
}

export function loadSave(store: Store): Save {
  try {
    return parseSave(store.getItem(KEY));
  } catch {
    return newSave();
  }
}

export function storeSave(store: Store, save: Save): boolean {
  try {
    store.setItem(KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

/** Ein Schiff ist frei, sobald das kleinere davor einmal versenkt wurde. */
export function isUnlocked(save: Save, id: ShipId): boolean {
  const i = SHIPS.findIndex((s) => s.id === id);
  return i === 0 || (i > 0 && (save.sunk[SHIPS[i - 1]!.id] ?? 0) > 0);
}

export function buy(save: Save, id: PartId): boolean {
  const part = partById(id);
  if (!part || save.owned.includes(id) || save.coins < part.price) return false;
  save.coins -= part.price;
  save.owned.push(id);
  save.loadout[part.slot] = id;
  return true;
}

export function equip(save: Save, id: PartId): boolean {
  const part = partById(id);
  if (!part || !save.owned.includes(id)) return false;
  save.loadout[part.slot] = id;
  return true;
}
