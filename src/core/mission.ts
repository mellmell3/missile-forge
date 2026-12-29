import { newDamage, type Damage } from './damage.ts';
import type { ShipDef } from './ships.ts';

export interface Mission {
  ship: ShipDef;
  hp: number;
  left: number;
  hits: number;
  dealt: number;
  /** wo es getroffen ist und was ausgefallen ist */
  damage: Damage;
  /** Zulagen: Tiefflug, ausgeschaltete Begleitschiffe */
  extra: Extra[];
}
export interface Extra { label: string; coins: number }
export interface Payout { ship: number; hits: number; spare: number; extra: readonly Extra[]; total: number }

export const newMission = (ship: ShipDef): Mission => ({ ship, hp: ship.hp, left: ship.missiles, hits: 0, dealt: 0, damage: newDamage(), extra: [] });

export function fire(m: Mission): boolean {
  if (m.left <= 0 || m.hp <= 0) return false;
  m.left--;
  return true;
}

/** Gibt true zurück, wenn das Schiff sinkt. */
export function applyHit(m: Mission, damage: number): boolean {
  const dealt = Math.min(m.hp, Math.max(0, damage));
  m.hp -= dealt;
  m.dealt += dealt;
  m.hits++;
  return m.hp <= 0;
}

/** Wassereinbruch: Schaden ohne neuen Treffer. Gibt true zurück, wenn das Schiff daran sinkt. */
export function seep(m: Mission, lost: number): boolean {
  if (m.hp <= 0) return false;
  const dealt = Math.min(m.hp, Math.max(0, lost));
  m.hp -= dealt;
  m.dealt += dealt;
  return m.hp <= 0;
}

/** So viele Treffer braucht es, bis das Schiff sinkt */
export const hitsFor = (hp: number, damage: number): number => (damage > 0 ? Math.ceil(hp / damage) : Infinity);

/** Zulage gutschreiben; gleiche zählen zusammen */
export function award(m: Mission, label: string, coins: number): void {
  const same = m.extra.find((e) => e.label === label);
  if (same) same.coins += coins;
  else m.extra.push({ label, coins });
}
/** So viele Meter dicht über den Wellen braucht es für die Zulage, und so viel gibt sie je Treffer */
export const SKIM = { meters: 700, height: 22 };
export const skimPay = (ship: ShipDef): number => Math.max(10, Math.round((ship.reward * 0.08) / 10) * 10);

export const isOver = (m: Mission): boolean => m.hp <= 0 || m.left <= 0;

/** Coins nach Schiffsgrösse, Treffern und übrigen Raketen */
export function payout(m: Mission): Payout {
  const sunk = m.hp <= 0;
  const ship = sunk ? Math.round(m.ship.reward * 0.7) : 0;
  const hits = Math.round((m.ship.reward * 0.3 * m.dealt) / m.ship.hp);
  const spare = sunk ? Math.round(m.ship.reward * 0.15 * m.left) : 0;
  return { ship, hits, spare, extra: m.extra, total: ship + hits + spare + m.extra.reduce((n, e) => n + e.coins, 0) };
}
