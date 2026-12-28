/** Die Schichten der Zentrale: Taktik, Besetzung und was die Rakete können muss. Alles erfunden. */
import type { ShipId } from './ships.ts';

export type Side = 'friend' | 'civil' | 'enemy';
/**
 * Wie sich jemand verhält.
 * Gegner: raid = direkt und schnell, mask = getarnt auf der Fahrstrasse, spy = kennt nur die alte Losung, creep = langsam heran.
 * Zivile: lane = Fahrstrasse, fish = fischt, lost = verirrt, deaf = verirrt und Funk aus.
 * Freunde: patrol = Rundfahrt, home = kommt heim, mute = kommt heim, Kennung kaputt.
 */
export type Act = 'raid' | 'mask' | 'spy' | 'creep' | 'lane' | 'fish' | 'lost' | 'deaf' | 'patrol' | 'home' | 'mute';
export interface Cast { act: Act; ships: readonly ShipId[]; count: readonly [number, number] }

export interface Duty {
  name: string;
  night: boolean;
  /** Taktik in höchstens drei kurzen Zeilen */
  brief: readonly string[];
  /** Sekunden, in denen neue Schiffe kommen */
  length: number;
  missiles: number;
  enemies: readonly Cast[];
  others: readonly Cast[];
  /** Empfehlung: Reichweite in m und das stärkste Schiff */
  range: number;
  toughest: ShipId;
  /** mit so vielen Treffern muss es sinken, sonst reicht die Zeit nicht */
  hits: number;
}

const cast = (act: Act, ships: readonly ShipId[], min = 1, max = min): Cast => ({ act, ships, count: [min, max] });
const BOATS = ['dinghy', 'speedboat'] as const;
const CIVIL = ['trawler', 'trawler', 'speedboat'] as const;

export const DUTIES: readonly Duty[] = [
  {
    name: 'Erste Wache', night: false, length: 110, missiles: 5, range: 1500, toughest: 'speedboat', hits: 2,
    brief: ['Schnelle Boote fahren direkt auf die Basis.', 'Zuerst anfragen, dann warnen, dann schiessen.'],
    enemies: [cast('raid', BOATS, 2)],
    others: [cast('lane', CIVIL), cast('fish', ['trawler']), cast('lost', ['speedboat', 'dinghy']), cast('home', ['patrol'])]
  },
  {
    name: 'Falsche Kutter', night: true, length: 125, missiles: 5, range: 1900, toughest: 'trawler', hits: 2,
    brief: ['Ein Gegner tarnt sich als Kutter, auch mit Kennung.', 'Echte Kutter bleiben auf der Fahrstrasse.'],
    enemies: [cast('mask', ['trawler', 'speedboat']), cast('raid', BOATS, 1, 2)],
    others: [cast('lane', CIVIL, 2), cast('fish', ['trawler']), cast('deaf', ['dinghy', 'speedboat']), cast('home', ['patrol'])]
  },
  {
    name: 'Die alte Losung', night: false, length: 135, missiles: 6, range: 2100, toughest: 'patrol', hits: 3,
    brief: ['Der Gegner kennt die Losung von gestern.', 'Bei einem Freund kann die Kennung kaputt sein.'],
    enemies: [cast('spy', ['patrol', 'speedboat']), cast('raid', BOATS, 1, 2)],
    others: [cast('mute', ['patrol']), cast('lane', CIVIL, 1, 2), cast('lost', ['trawler', 'speedboat']), cast('patrol', ['patrol'])]
  },
  {
    name: 'Bewaffnet', night: true, length: 145, missiles: 7, range: 2400, toughest: 'patrol', hits: 2,
    brief: ['Patrouillenboote schiessen auf deine Rakete.', 'Früh warnen: Sie treffen aus 1\'000\u00a0m.'],
    enemies: [cast('raid', ['patrol']), cast('mask', ['speedboat', 'trawler']), cast('creep', ['patrol', 'dinghy'])],
    others: [cast('mute', ['patrol']), cast('deaf', ['speedboat', 'trawler']), cast('lane', CIVIL, 1, 2), cast('fish', ['trawler']), cast('home', ['patrol', 'corvette'])]
  },
  {
    name: 'Grosse Echos', night: false, length: 150, missiles: 8, range: 2900, toughest: 'corvette', hits: 2,
    brief: ['Eine Korvette trifft die Basis aus 1\'500 m.', 'Auch Freunde sind mit grossen Schiffen unterwegs.'],
    enemies: [cast('raid', ['corvette']), cast('spy', ['patrol', 'corvette']), cast('raid', BOATS, 1, 2)],
    others: [cast('mute', ['corvette', 'patrol']), cast('patrol', ['frigate', 'corvette']), cast('lost', ['trawler']), cast('lane', CIVIL, 2), cast('deaf', ['speedboat'])]
  },
  {
    name: 'Langer Angriff', night: true, length: 170, missiles: 10, range: 3300, toughest: 'frigate', hits: 3,
    brief: ['Fregatte, Tarnung und falsche Losung zugleich.', 'Die Fregatte trifft aus 1\'900 m.'],
    enemies: [cast('raid', ['frigate']), cast('mask', ['patrol', 'trawler']), cast('spy', ['corvette', 'patrol']), cast('raid', BOATS, 1, 2)],
    others: [cast('home', ['frigate', 'corvette']), cast('mute', ['corvette', 'patrol']), cast('lane', CIVIL, 2), cast('deaf', ['trawler', 'speedboat'], 1, 2), cast('fish', ['trawler'])]
  }
];
