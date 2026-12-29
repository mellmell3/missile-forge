/** Wer entkommt, kommt wieder: Schiffe, die uns entwischt sind, tauchen in einer späteren Wache nochmals auf. */
import type { Duty } from './duties.ts';
import { DUTIES, type DutyId } from './duties.ts';
import { findShip, shipById, type ShipId } from './ships.ts';
import { domain, PASS, type Contact } from './watch.ts';

export interface Grudge { ship: ShipId; /** was von ihm noch da ist */ hp: number; /** Wache, in der es entkam */ from: DutyId }
/** mehr vergisst die Navy */
const KEEP = 2;
/** Ein Ruderboot merkt sich niemand, Frachter und Träger greifen nicht an */
const WORTH: readonly ShipId[] = ['speedboat', 'trawler', 'patrol', 'corvette', 'frigate'];

export const packGrudge = (g: Grudge): string => `${g.ship}:${Math.round(g.hp)}:${g.from}`;
export function parseGrudge(text: unknown): Grudge | null {
  if (typeof text !== 'string') return null;
  const [a = '', b = '', from = ''] = text.split(':');
  const ship = findShip(a)?.id as ShipId | undefined;
  const hp = Number(b);
  return ship && WORTH.includes(ship) && hp > 0 && hp <= shipById(ship).hp && DUTIES.some((d) => d.id === from) ? { ship, hp, from: from as DutyId } : null;
}
/** Wer kommt in dieser Wache? Nur, was man hier auch versenken kann. */
export const due = (list: readonly string[], duty: Pick<Duty, 'toughest'>): Grudge | undefined =>
  list.map(parseGrudge).find((g): g is Grudge => !!g && shipById(g.ship).hp <= shipById(duty.toughest).hp);

/** Nach der Wache: erledigte Rechnungen streichen, neue notieren. Wer nicht bestanden hat, bekommt nichts aufgebrummt. */
export function remember(list: readonly string[], contacts: readonly Contact[], from: DutyId, grade: number): string[] {
  const back = contacts.find((c) => c.back);
  const done = back && (back.fate === 'sunk' || (back.turned && !back.attacked));
  let left = [...list];
  if (back && done) {
    const i = left.findIndex((t) => parseGrudge(t)?.ship === back.ship);
    if (i >= 0) left = left.filter((_, k) => k !== i);
  }
  if (grade < PASS) return left;
  for (const c of contacts) {
    const away = c.side === 'hostile' && c.act !== 'decoy' && !c.back && domain(c) === 'sea' && c.fate !== 'sunk' && (c.attacked || !c.turned);
    if (away && c.hp > 0 && WORTH.includes(c.ship as ShipId)) left.push(packGrudge({ ship: c.ship as ShipId, hp: c.hp, from }));
  }
  return left.slice(-KEEP);
}
