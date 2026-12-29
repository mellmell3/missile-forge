/** Endlosfahrt: ein Schiff nach dem anderen, ein gemeinsamer Vorrat an Raketen. Sie endet, wenn er leer ist. Keine Befehle, keine Serien, nichts wird frei. */
import { GUARDS, type Guard } from './escort.ts';
import { payout, type Mission } from './mission.ts';
import { SHIPS, type ShipDef, type TargetId } from './ships.ts';

/** Raketen zu Beginn und höchstens an Bord; so viel vom üblichen Lohn gibt ein Schiff; mal so zäh ist jede weitere Welle */
export const PATROL = { missiles: 8, most: 12, pay: 0.45, tougher: 1.12, science: 3 };
export interface Patrol {
  /** 0 = erste Welle */
  wave: number;
  left: number;
  earned: number;
  sunk: { name: string; coins: number }[];
}
type Sunk = Partial<Record<TargetId, number>>;
/** nur, was schon einmal versenkt wurde */
const known = (sunk: Sunk): readonly ShipDef[] => SHIPS.filter((s) => sunk[s.id]);
/** offen, sobald drei verschiedene Schiffe versenkt sind */
export const patrolOpen = (sunk: Sunk): boolean => known(sunk).length >= 3;
export const newPatrol = (): Patrol => ({ wave: 0, left: PATROL.missiles, earned: 0, sunk: [] });

/** Schiff dieser Welle: erst die vier schwersten der Reihe nach, dann die drei schwersten im Kreis, jede Welle zäher */
export function waveShip(p: Patrol, sunk: Sunk): ShipDef {
  const list = known(sunk);
  const from = Math.max(0, list.length - 4);
  const at = from + p.wave < list.length ? from + p.wave : list.length - 3 + ((from + p.wave - list.length) % 3);
  const ship = list[at]!;
  const hp = Math.round((ship.hp * PATROL.tougher ** p.wave) / 10) * 10;
  // ab der fünften Welle fährt ein Wachboot mehr mit
  const more: Guard[] = p.wave >= 4 && ship.length > 60 ? [{ id: 'patrol', ahead: -ship.length * 0.9 - 60, side: -300 }] : [];
  return { ...ship, name: `Wave ${p.wave + 1}: ${ship.name}`, hp, reward: Math.round((ship.reward * PATROL.pay) / 10) * 10, missiles: p.left, guards: [...(GUARDS[ship.id] ?? []), ...more] };
}
/** so viele Raketen kommen nach dem Sieg zurück */
export const resupply = (ship: Pick<ShipDef, 'id'>): number => Math.max(2, (SHIPS.find((s) => s.id === ship.id)?.missiles ?? 3) - 1);

/** Welle abrechnen: Lohn ohne übrige Raketen, bei einem Sieg Nachschub. Gibt die Coins zurück. */
export function bank(p: Patrol, m: Mission): number {
  const pay = payout(m);
  const coins = Math.max(0, pay.total - pay.spare);
  p.earned += coins;
  p.left = m.left;
  if (m.hp > 0) return coins;
  p.sunk.push({ name: m.ship.name.replace(/^.*: /, ''), coins });
  p.wave++;
  p.left = Math.min(PATROL.most, p.left + resupply(m.ship));
  return coins;
}
