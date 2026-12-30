/**
 * Trefferzonen: Wo eine Rakete einschlägt, zählt. Maschine bremst, Munition kracht, unter der Wasserlinie läuft das Schiff voll,
 * Brücke und Geschütze fallen aus. Nur Schüsse von Hand treffen Zonen; alles erfundene Spielwerte.
 */
import { GUNS } from './flak.ts';
import { DELAY, PROXIMITY, type Effect } from './parts.ts';
import { isLand, shipById, type LandId, type TargetId } from './ships.ts';
import { levelOf } from './shore.ts';
import { SWIM } from './swim.ts';

export type Zone = 'engine' | 'magazine' | 'bridge' | 'gun' | 'waterline' | 'belt' | 'hull';
export const ZONE_NAMES: Record<Zone, string> = { engine: 'Engine room', magazine: 'Magazine', bridge: 'Bridge', gun: 'Gun mount', waterline: 'Waterline', belt: 'Armor belt', hull: 'Hull' };
/** An Land heissen die gleichen Stellen anders */
const LAND_NAMES: Record<LandId, Partial<Record<Zone, string>>> = {
  station: { engine: 'Generators', magazine: 'Fuel tank', bridge: 'Radar', gun: 'Flak gun', hull: 'Buildings' },
  bunker: { engine: 'Generators', magazine: 'Ammunition', bridge: 'Command room', gun: 'Gun pit', belt: 'Concrete', hull: 'Concrete' },
  base: { engine: 'Power plant', magazine: 'Fuel tanks', bridge: 'Harbor control', gun: 'Gun battery', hull: 'Warehouses' }
};
export const zoneName = (id: TargetId, zone: Zone): string => (isLand(id) && LAND_NAMES[id][zone]) || ZONE_NAMES[zone];
/** So viel mal zählt der Schaden */
export const FORCE: Record<Zone, number> = { engine: 1.15, magazine: 1.6, bridge: 1.1, gun: 1.1, waterline: 1, belt: 1, hull: 1 };

/** Bereich im Schiffsraum: x von Heck nach Bug, y über Wasser */
interface Area { x0: number; x1: number; y0: number; y1: number }
type Plan = Partial<Record<'engine' | 'magazine' | 'bridge', Area>>;
const area = (x0: number, x1: number, y0: number, y1: number): Area => ({ x0, x1, y0, y1 });
const PLANS: Partial<Record<TargetId, Plan>> = {
  dinghy: { engine: area(-4, -2.3, -1, 2) },
  speedboat: { engine: area(-8, -4.6, -1, 2), bridge: area(-3.8, 2.4, 1.5, 4) },
  trawler: { engine: area(-11, -4, -1, 3), bridge: area(-10.5, -1, 4.4, 9) },
  patrol: { engine: area(-14, -5, -1, 3.6), magazine: area(9.5, 14, -1, 4.2), bridge: area(0.5, 10, 4.8, 10) },
  corvette: { engine: area(-24, -9, -1, 5), magazine: area(21, 28, -1, 6), bridge: area(9, 21, 9, 16) },
  frigate: { engine: area(-34, -14, -1, 6.5), magazine: area(38, 47, -1, 8), bridge: area(17, 32, 11, 20) },
  cruiser: { engine: area(-34, -4, -1, 7), magazine: area(56, 66, -1, 9), bridge: area(24, 43, 15.5, 25) },
  carrier: { engine: area(-62, -20, -1, 8), magazine: area(62, 86, -1, 9), bridge: area(-20, 6, 26, 40) },
  battleship: { engine: area(-46, -4, -1, 10), magazine: area(44, 84, -1, 10), bridge: area(10, 34, 19, 38) },
  freighter: { engine: area(-22.8, 2.6, -1, 12), bridge: area(-10, 3, 10.5, 20) },
  raft: {},
  station: { engine: area(15.5, 31, 13, 19.5), magazine: area(-30.5, -17.5, 13, 19.5), bridge: area(-11.5, 10, 13, 36) },
  bunker: { engine: area(16.5, 24.5, 19, 24.5), magazine: area(-25, -17.5, 19, 25), bridge: area(-9, 7, 19, 30) },
  base: { engine: area(80, 112, 2, 19), magazine: area(-126, -90, 2, 17), bridge: area(42, 70, 3, 32) }
};
/** Bereiche für die Zeichnung auf dem Erkennungsblatt */
export const planOf = (id: TargetId): Plan => PLANS[id] ?? {};
/** kleine Boote haben keinen Rumpf, der langsam vollläuft */
const FLOODS = 25;
const floods = (id: TargetId, length: number): boolean => length >= FLOODS && !isLand(id);
/** bis zu dieser Höhe reisst ein Treffer den Rumpf unter Wasser auf */
export const lowOf = (length: number): number => 1.2 + length * 0.009;

/** Panzerung: Gürtel an der Seite, dünneres Deck, oben kaum etwas. Zahlen = Anteil des Schadens, der durchkommt */
export const ARMOR: Partial<Record<TargetId, { x0: number; x1: number; top: number; belt: number; deck: number; above: number }>> = {
  battleship: { x0: -88, x1: 92, top: 11, belt: 0.4, deck: 0.9, above: 0.75 },
  // Beton: von vorn dick, von oben etwas dünner
  bunker: { x0: -17.5, x1: 15.5, top: 31, belt: 0.35, deck: 0.7, above: 0.9 }
};
/** so steil von oben (rad) trifft man das Deck statt den Gürtel */
export const STEEP = 0.5;
/** wie sie einschlägt: Spitze und Winkel nach unten */
export interface Blow { effect?: Effect | undefined; dive?: number }
export function armorForce(id: TargetId, at: { x: number; y: number }, fuze = 0, { effect, dive = 0 }: Blow = {}): number {
  const a = ARMOR[id];
  if (!a) return 1;
  if (effect === 'cluster') return 0.35;
  if (effect === 'pierce' || (effect === 'torpedo' && at.y < 0)) return 1;
  if (dive >= STEEP) return a.deck;
  if (at.y > a.top || at.x < a.x0 || at.x > a.x1) return a.above;
  return a.belt * (fuze === DELAY ? 1.5 : 1);
}
/** Sekunden ohne Strom an Deck nach einem Mikrowellenstoss, ohne Feuerleitung nach Streuladungen */
export const STUN = 75;
const DAZED = 40;

/** so viele Meter weiter weg zündet der Abstandszünder */
export const BURST_GAP = 6;
/** Stärke je nach Zünder und Schiff */
export const fuzeForce = (fuze: number | undefined, length: number): number => (fuze === PROXIMITY ? 0.7 : fuze === DELAY ? (length < FLOODS ? 0.6 : 1.15) : 1);
/** Schaden eines Treffers an diesem Schiff, ohne Zuschlag für die Zone */
export const punch = (stats: { damage: number; fuze?: number; effect?: Effect }, ship: { id?: TargetId; length: number }): number =>
  stats.damage * fuzeForce(stats.fuze, ship.length) * (ship.id && stats.effect !== 'torpedo' ? armorForce(ship.id, aimPoint(ship.id), stats.fuze, stats) : 1);
/** Die Insel des Trägers steht nicht in der Mitte */
const ISLAND = 26.4;
/** Stelle am Schiff, auf die ein Suchkopf hält: x nach vorn, y über Wasser, z nach Steuerbord */
export function aimPoint(id: TargetId, aim = 0): { x: number; y: number; z: number } {
  const { length } = shipById(id);
  const plan = planOf(id);
  const spot = aim === 2 ? plan.engine : aim === 3 ? plan.bridge : undefined;
  if (spot) return { x: (spot.x0 + spot.x1) / 2, y: Math.max(1.5, (Math.max(0, spot.y0) + spot.y1) / 2), z: aim === 3 && id === 'carrier' ? ISLAND : 0 };
  if (isLand(id)) return { x: 0, y: levelOf(id) + (aim === 1 ? 1.5 : id === 'base' ? 6 : 4), z: 0 };
  return { x: 0, y: aim === 1 ? Math.max(1, lowOf(length) * 0.6) : length * 0.03 + 1.5, z: 0 };
}

export interface ZoneHit { x: number; y: number; z: number; zone: Zone; damage: number; /** was die Spezialspitze angerichtet hat */ note?: string }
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
  /** Radar zerstört: Geschütze zielen von Auge, keine Abfangraketen mehr */
  dark: boolean;
  /** Sekunden, in denen an Bord gar nichts geht */
  stun: number;
}
export const newDamage = (): Damage => ({ hits: [], flood: 0, way: 1, blind: 0, dead: [], dark: false, stun: 0 });
export const copyDamage = (d: Damage): Damage => ({ ...d, hits: d.hits.map((h) => ({ ...h })), dead: [...d.dead] });

const inside = (a: Area | undefined, x: number, y: number): boolean => !!a && x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1;

/** Geschütz an dieser Stelle, -1 = keines; stehen zwei nebeneinander, zählt das auf der Seite des Treffers */
export function gunAt(id: TargetId, x: number, y: number, z = 0): number {
  // an Land stehen sie einzeln vor den Gebäuden
  let [best, near] = [-1, isLand(id) ? 4.5 : Infinity];
  for (const [i, g] of (GUNS[id] ?? []).entries()) {
    if (Math.abs(x - g.x) >= 1.6 + g.barrel * 0.3 || y <= g.y - 2.2 || Math.abs(z - g.z) >= near) continue;
    [best, near] = [i, Math.abs(z - g.z)];
  }
  return best;
}

export function zoneAt(id: TargetId, x: number, y: number, z = 0): Zone {
  const plan = planOf(id);
  if (gunAt(id, x, y, z) >= 0) return 'gun';
  if (inside(plan.bridge, x, y)) return 'bridge';
  if (inside(plan.magazine, x, y)) return 'magazine';
  if (inside(plan.engine, x, y)) return 'engine';
  const { length } = shipById(id);
  return floods(id, length) && y < lowOf(length) ? 'waterline' : 'hull';
}

/** Treffer eintragen; gibt den Schaden samt Zuschlag zurück */
export function record(d: Damage, id: TargetId, at: { x: number; y: number; z: number }, damage: number, fuze = 0, blow: Blow = {}): ZoneHit {
  const { hp, length } = shipById(id);
  const land = isLand(id);
  let zone = zoneAt(id, at.x, at.y, at.z);
  // durchs Deck in die Räume darunter
  if (fuze === DELAY && zone === 'hull') zone = zoneAt(id, at.x, at.y - 1 - length * 0.04, at.z);
  const thick = armorForce(id, at, fuze, blow);
  const { effect } = blow;
  const wet = effect === 'torpedo' && at.y < 0;
  if (effect === 'pulse') d.stun = STUN;
  // Anti-Radar: die Splitter müssen die Antenne erreichen
  const { bridge } = planOf(id);
  if (effect === 'hunt' && bridge && GUNS[id] && (zone === 'bridge' || Math.hypot((bridge.x0 + bridge.x1) / 2 - at.x, bridge.y1 - at.y) < 8 + length * 0.05)) d.dark = true;
  // der Gürtel hält: nichts dringt in die Räume dahinter
  const held = thick < 0.6 && effect !== 'cluster' && (zone !== 'bridge' || land) && zone !== 'gun';
  if (held) zone = 'belt';
  // Splitter kommen nicht unter Deck
  if ((fuze === PROXIMITY || effect === 'cluster') && zone !== 'bridge' && zone !== 'gun' && !held) zone = 'hull';
  const hit: ZoneHit = { x: at.x, y: at.y, z: at.z, zone, damage: damage * FORCE[zone] * fuzeForce(fuze, length) * thick * (effect === 'torpedo' && !wet ? SWIM.dry : 1) };
  d.hits.push(hit);
  if (effect === 'pulse') hit.note = 'Blackout';
  else if (effect === 'cluster') hit.note = GUNS[id] ? 'Deck swept' : '';
  else if (effect === 'hunt' && d.dark) hit.note = 'Radar destroyed';
  if (wet) hit.note = 'Torpedo hit';
  if (effect === 'cluster') {
    // Teppich über das Deck: leichte Geschütze, Antennen und Fenster, aber kaum der Rumpf
    for (const [i, g] of (GUNS[id] ?? []).entries()) if (Math.abs(g.x - at.x) < 9 + length * 0.17 && !d.dead.includes(i)) d.dead.push(i);
    d.blind = Math.max(d.blind, DAZED);
    return hit;
  }
  if (fuze === PROXIMITY) {
    // was an Deck steht, bekommt es ab: Geschütze in der Nähe und die Leute auf der Brücke
    for (const [i, g] of (GUNS[id] ?? []).entries()) if (Math.abs(g.x - at.x) < 5 + length * 0.06 && !d.dead.includes(i)) d.dead.push(i);
    if (bridge && Math.abs((bridge.x0 + bridge.x1) / 2 - at.x) < 6 + length * 0.08) d.blind = 14;
    return hit;
  }
  if (land) {
    // ohne Strom kein Radar, brennender Treibstoff frisst weiter
    if (zone === 'engine' || zone === 'bridge') {
      d.dark ||= !!GUNS[id];
      d.blind = Math.max(d.blind, 20);
    }
    if (zone === 'magazine') d.flood += Math.min(hp * 0.2, damage * 0.6);
  } else if (zone === 'engine') d.way = Math.min(d.way, 0.45);
  if (zone === 'bridge') d.blind = Math.max(d.blind, 14);
  if (zone === 'gun') {
    const i = gunAt(id, at.x, at.y, at.z);
    if (!d.dead.includes(i)) d.dead.push(i);
  }
  // Maschinenraum und Munition liegen tief: dort kommt auch Wasser herein
  if (wet) d.flood += Math.min(hp * SWIM.most, damage * SWIM.flood);
  else if (!held && floods(id, length) && at.y < lowOf(length)) d.flood += Math.min(hp * 0.2, damage * 0.4) * (fuze === DELAY ? 1.4 : 1) * (zone === 'waterline' ? 1 : 0.5);
  return hit;
}
/** Die Zeit läuft: Wasser dringt ein, die Mannschaft flickt. Gibt die verlorenen Lebenspunkte zurück. */
export function stepDamage(d: Damage, id: TargetId, dt: number): number {
  d.blind = Math.max(0, d.blind - dt);
  d.stun = Math.max(0, d.stun - dt);
  // die Maschine kommt zum Teil wieder in Gang
  if (d.way < 0.75) d.way = Math.min(0.75, d.way + dt * 0.006);
  if (d.flood <= 0) return 0;
  const lost = Math.min(d.flood, shipById(id).hp * 0.012 * dt);
  d.flood -= lost;
  return lost;
}
/** alle Geschütze stumm */
export const disarmed = (d: Damage, id: TargetId): boolean => !!GUNS[id] && d.dead.length >= GUNS[id].length;
