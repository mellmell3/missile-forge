/**
 * Trefferzonen: Wo eine Rakete einschlägt, zählt. Maschine bremst, Munition kracht, unter der Wasserlinie läuft das Schiff voll,
 * Brücke und Geschütze fallen aus. Nur Schüsse von Hand treffen Zonen; alles erfundene Spielwerte.
 */
import { GUNS } from './flak.ts';
import { shipById, type ShipId } from './ships.ts';

export type Zone = 'engine' | 'magazine' | 'bridge' | 'gun' | 'waterline' | 'hull';
export const ZONE_NAMES: Record<Zone, string> = { engine: 'Engine room', magazine: 'Magazine', bridge: 'Bridge', gun: 'Gun mount', waterline: 'Waterline', hull: 'Hull' };
/** So viel mal zählt der Schaden */
export const FORCE: Record<Zone, number> = { engine: 1.15, magazine: 1.6, bridge: 1.1, gun: 1.1, waterline: 1, hull: 1 };

/** Bereich im Schiffsraum: x von Heck nach Bug, y über Wasser */
interface Area { x0: number; x1: number; y0: number; y1: number }
type Plan = Partial<Record<'engine' | 'magazine' | 'bridge', Area>>;
const area = (x0: number, x1: number, y0: number, y1: number): Area => ({ x0, x1, y0, y1 });
const PLANS: Partial<Record<ShipId, Plan>> = {
  dinghy: { engine: area(-4, -2.3, -1, 2) },
  speedboat: { engine: area(-8, -4.6, -1, 2), bridge: area(-3.8, 2.4, 1.5, 4) },
  trawler: { engine: area(-11, -4, -1, 3), bridge: area(-10.5, -1, 4.4, 9) },
  patrol: { engine: area(-14, -5, -1, 3.6), magazine: area(9.5, 14, -1, 4.2), bridge: area(0.5, 10, 6, 12) },
  corvette: { engine: area(-24, -9, -1, 5), magazine: area(21, 28, -1, 6), bridge: area(9, 21, 9, 16) },
  frigate: { engine: area(-34, -14, -1, 6.5), magazine: area(38, 47, -1, 8), bridge: area(17, 32, 11, 20) },
  freighter: { engine: area(-22.8, 2.6, -1, 12), bridge: area(-10, 3, 15, 30) },
  raft: {}
};
/** Bereiche für die Zeichnung auf dem Erkennungsblatt */
export const planOf = (id: ShipId): Plan => PLANS[id] ?? {};
/** kleine Boote haben keinen Rumpf, der langsam vollläuft */
const FLOODS = 25;
/** bis zu dieser Höhe reisst ein Treffer den Rumpf unter Wasser auf */
export const lowOf = (length: number): number => 1.2 + length * 0.009;

export interface ZoneHit { x: number; y: number; z: number; zone: Zone; damage: number }
export interface Damage {
  hits: ZoneHit[];
  /** Lebenspunkte, die noch durch Wassereinbruch verloren gehen */
  flood: number;
  /** Fahrt 0…1 */
  way: number;
  /** Sekunden ohne Brücke: kein Ausweichen, keine Feuerleitung */
  blind: number;
  /** ausgefallene Geschütze, Nummer wie in GUNS */
  dead: number[];
}
export const newDamage = (): Damage => ({ hits: [], flood: 0, way: 1, blind: 0, dead: [] });
export const copyDamage = (d: Damage): Damage => ({ ...d, hits: d.hits.map((h) => ({ ...h })), dead: [...d.dead] });

const inside = (a: Area | undefined, x: number, y: number): boolean => !!a && x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1;

/** Geschütz an dieser Stelle; -1 = keines. armed = false: Handelsschiffe und Boote haben keine */
export const gunAt = (id: ShipId, x: number, y: number): number =>
  (GUNS[id] ?? []).findIndex((g) => Math.abs(x - g.x) < 1.6 + g.barrel * 0.3 && y > g.y - 2.2);

export function zoneAt(id: ShipId, x: number, y: number): Zone {
  const plan = planOf(id);
  if (gunAt(id, x, y) >= 0) return 'gun';
  if (inside(plan.bridge, x, y)) return 'bridge';
  if (inside(plan.magazine, x, y)) return 'magazine';
  if (inside(plan.engine, x, y)) return 'engine';
  const { length } = shipById(id);
  return length >= FLOODS && y < lowOf(length) ? 'waterline' : 'hull';
}

/** Treffer eintragen; gibt den Schaden samt Zuschlag zurück */
export function record(d: Damage, id: ShipId, at: { x: number; y: number; z: number }, damage: number): ZoneHit {
  const zone = zoneAt(id, at.x, at.y);
  const hit: ZoneHit = { x: at.x, y: at.y, z: at.z, zone, damage: damage * FORCE[zone] };
  d.hits.push(hit);
  const { hp, length } = shipById(id);
  if (zone === 'engine') d.way = Math.min(d.way, 0.45);
  if (zone === 'bridge') d.blind = 14;
  if (zone === 'gun') {
    const i = gunAt(id, at.x, at.y);
    if (!d.dead.includes(i)) d.dead.push(i);
  }
  // Maschinenraum und Munition liegen tief: dort kommt auch Wasser herein
  if (length >= FLOODS && at.y < lowOf(length)) d.flood += Math.min(hp * 0.2, damage * 0.4) * (zone === 'waterline' ? 1 : 0.5);
  return hit;
}
/** Die Zeit läuft: Wasser dringt ein, die Mannschaft flickt. Gibt die verlorenen Lebenspunkte zurück. */
export function stepDamage(d: Damage, id: ShipId, dt: number): number {
  d.blind = Math.max(0, d.blind - dt);
  // die Maschine kommt zum Teil wieder in Gang
  if (d.way < 0.75) d.way = Math.min(0.75, d.way + dt * 0.006);
  if (d.flood <= 0) return 0;
  const lost = Math.min(d.flood, shipById(id).hp * 0.012 * dt);
  d.flood -= lost;
  return lost;
}
/** alle Geschütze stumm */
export const disarmed = (d: Damage, id: ShipId): boolean => !!GUNS[id] && d.dead.length >= GUNS[id].length;
