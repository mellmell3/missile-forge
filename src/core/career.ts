/** Laufbahn: Dienstgrad und Ordensbänder. Beides kommt aus dem, was im Spielstand steht, nie aus Geld oder Forschungspunkten. */
import type { DutyId } from './duties.ts';
import { DUTIES } from './duties.ts';
import { spent, type Mission } from './mission.ts';
import { REGIONS, type RegionId } from './regions.ts';
import { SHIPS, type TargetId } from './ships.ts';

export interface Service {
  sunk: Partial<Record<TargetId, number>>;
  /** versenkte Flaggschiffe je Seegebiet */
  flags?: Partial<Record<RegionId, number>>;
  marks: Partial<Record<DutyId, number>>;
  /** Bestmarken aus Flug und Raumfahrt */
  firsts: readonly string[];
  /** erfüllte Befehle und Tagesbefehle */
  ordersDone: number;
  /** gelieferte Bauaufträge */
  contracts?: number;
  dailies: number;
  /** längste Trefferserie */
  best: number;
}

export interface Rank { name: string; short: string; /** Punkte bis hierher */ at: number; /** Antrittsgeld */ pay: number; /** Ärmelstreifen von unten: 3 = breit, 2 = normal, 1 = schmal */ stripes: readonly (1 | 2 | 3)[] }
export const RANKS: readonly Rank[] = [
  { name: 'Ensign', short: 'ENS', at: 0, pay: 0, stripes: [2] },
  { name: 'Lieutenant Junior Grade', short: 'LTJG', at: 12, pay: 200, stripes: [2, 1] },
  { name: 'Lieutenant', short: 'LT', at: 30, pay: 500, stripes: [2, 2] },
  { name: 'Lieutenant Commander', short: 'LCDR', at: 60, pay: 1000, stripes: [2, 1, 2] },
  { name: 'Commander', short: 'CDR', at: 105, pay: 2000, stripes: [2, 2, 2] },
  { name: 'Captain', short: 'CAPT', at: 165, pay: 3500, stripes: [2, 2, 2, 2] },
  { name: 'Rear Admiral', short: 'RADM', at: 240, pay: 6000, stripes: [3, 2] },
  { name: 'Vice Admiral', short: 'VADM', at: 320, pay: 9000, stripes: [3, 2, 2] },
  { name: 'Admiral', short: 'ADM', at: 410, pay: 15000, stripes: [3, 2, 2, 2] }
];
/** Dienstpunkte; sie sinken nie */
export function merit(s: Service): number {
  const ships = SHIPS.reduce((n, { id }, i) => {
    const k = s.sunk[id] ?? 0;
    // das erste zählt voll, weitere immer weniger
    return n + (k ? (i + 1) * (2 + Math.log2(k)) : 0);
  }, 0);
  const watches = DUTIES.reduce((n, d) => n + (s.marks[d.id] ? 3 + (s.marks[d.id]! - 4) * 2 : 0), 0);
  // ein Flaggschiff zählt nur beim ersten Mal
  const flags = REGIONS.reduce((n, r, i) => n + (s.flags?.[r.id] ? 5 + i * 3 : 0), 0);
  return Math.floor(ships + flags + watches + s.ordersDone * 3 + (s.contracts ?? 0) * 3 + s.dailies * 2 + s.firsts.length * 1.5);
}
export const rankOf = (s: Service): number => RANKS.findLastIndex((r) => merit(s) >= r.at);

/** Farben der Streifen: nur Töne, die auch sonst im Spiel vorkommen */
type Tone = 'navy' | 'gold' | 'white' | 'red' | 'olive' | 'grey';
export interface Ribbon {
  id: string;
  name: string;
  /** wofür, ein Satz */
  about: string;
  /** Streifen von aussen bis zur Mitte, mit Breite */
  bars: readonly (readonly [Tone, number])[];
  test(s: Service, m?: Mission): boolean;
}
const sinks = (s: Service): number => SHIPS.reduce((n, { id }) => n + (s.sunk[id] ?? 0), 0) + REGIONS.reduce((n, r) => n + (s.flags?.[r.id] ?? 0), 0);
const passed = (s: Service): number => DUTIES.filter((d) => s.marks[d.id]).length;
export const RIBBONS: readonly Ribbon[] = [
  { id: 'capital', name: 'Capital Ship', about: 'Sink a carrier.', bars: [['navy', 5], ['gold', 2], ['red', 3], ['gold', 1]], test: (s) => !!s.sunk.carrier },
  { id: 'dread', name: 'Dreadnought', about: 'Sink a battleship.', bars: [['red', 4], ['white', 1], ['navy', 6]], test: (s) => !!s.sunk.battleship },
  { id: 'cross', name: 'Command Star', about: 'Pass every watch.', bars: [['navy', 7], ['white', 3]], test: (s) => passed(s) === DUTIES.length },
  { id: 'perfect', name: 'Perfect Watch', about: 'Stand a watch with a perfect mark.', bars: [['white', 2], ['navy', 3], ['gold', 5]], test: (s) => Object.values(s.marks).some((g) => g >= 6) },
  { id: 'marksman', name: 'One Shot', about: 'Sink a patrol boat or larger with one missile.', bars: [['olive', 7], ['white', 2], ['red', 1]], test: (_, m) => !!m && m.hp <= 0 && spent(m) === 1 && m.ship.hp >= 300 },
  { id: 'gunner', name: 'Expert Gunner', about: 'Ten hits in a row.', bars: [['navy', 4], ['olive', 2], ['white', 1], ['olive', 3]], test: (s) => s.best >= 10 },
  { id: 'skimmer', name: 'Wave Rider', about: 'Score a hit after a run just above the sea.', bars: [['grey', 3], ['navy', 5], ['white', 2]], test: (_, m) => !!m?.shots.some((x) => x.low && x.outcome !== 'miss' && x.outcome !== 'shot' && x.outcome !== 'abort') },
  { id: 'weasel', name: 'Radar Hunter', about: 'Destroy a ship’s radar.', bars: [['red', 2], ['grey', 4], ['navy', 4]], test: (_, m) => !!m?.damage.dark },
  { id: 'escort', name: 'Screen Breaker', about: 'Silence an escort.', bars: [['gold', 1], ['olive', 5], ['navy', 4]], test: (_, m) => !!m?.shots.some((x) => x.silenced) },
  { id: 'space', name: 'Space Service', about: 'Put a satellite into orbit.', bars: [['navy', 6], ['grey', 2], ['gold', 1]], test: (s) => s.firsts.includes('x-orbit') },
  { id: 'orders', name: 'Merit', about: 'Carry out ten orders.', bars: [['gold', 2], ['navy', 8]], test: (s) => s.ordersDone >= 10 },
  { id: 'daily', name: 'Flash Traffic', about: 'Carry out five daily orders.', bars: [['white', 3], ['red', 2], ['white', 3], ['navy', 2]], test: (s) => s.dailies >= 5 },
  { id: 'rocketry', name: 'Rocketry', about: 'Fly three stages in one flight.', bars: [['olive', 3], ['gold', 2], ['olive', 5]], test: (s) => s.firsts.includes('three') },
  { id: 'fleet', name: 'Fleet Service', about: 'Sink 25 ships.', bars: [['navy', 3], ['white', 1], ['navy', 6]], test: (s) => sinks(s) >= 25 },
  { id: 'sea', name: 'Sea Service', about: 'Pass five watches.', bars: [['navy', 2], ['gold', 1], ['navy', 2], ['grey', 5]], test: (s) => passed(s) >= 5 },
  { id: 'combat', name: 'Combat Action', about: 'Sink your first ship.', bars: [['navy', 3], ['gold', 3], ['red', 2], ['white', 2]], test: (s) => sinks(s) > 0 }
];
/** Neue Bänder, werden in done eingetragen */
export function newRibbons(done: string[], s: Service, m?: Mission): Ribbon[] {
  const out = RIBBONS.filter((r) => !done.includes(r.id) && r.test(s, m));
  done.push(...out.map((r) => r.id));
  return out;
}
