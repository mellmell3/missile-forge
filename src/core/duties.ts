/** Die Wachen im CIC: Lage, Besetzung und was die Rakete können muss. Alles erfunden. */
import type { PlaneId } from './planes.ts';
import type { ShipId } from './ships.ts';
import type { DeepId } from './sonar.ts';

export type Side = 'friend' | 'neutral' | 'hostile';
/**
 * Wie sich jemand verhält.
 * Gegner: raid = direkt und schnell, mask = getarnt auf der Fahrstrasse, spy = kennt nur das alte Antwortwort,
 *   creep = langsam und ohne Radar heran, boat = schiesst aus der Ferne Raketen, jam = stört das Radar,
 *   mayday = täuscht einen Notfall vor.
 * Täuschkörper: decoy = Floss mit Radarspiegel, gross auf dem Schirm, aber leer.
 * Neutrale: lane = Fahrstrasse, fish = fischt, lost = verirrt, deaf = verirrt und Funk aus,
 *   tattle = Spionageschiff in internationalen Gewässern: verrät unseren Ort, darf aber nicht beschossen werden.
 * Freunde: patrol = Rundfahrt, home = kommt heim, mute = kommt heim, Kennung kaputt, charge = Frachter im Konvoi, den wir schützen.
 * In der Luft: strafe = greift an, bomber = schiesst aus der Ferne, airliner = auf der Luftstrasse,
 *   stray = verirrtes Sportflugzeug, cap = eigene Jäger kommen heim, lame = eigener Jäger, Kennung kaputt.
 * Unter Wasser: lurk = U-Boot schleicht heran und schiesst Torpedos, sister = eigenes U-Boot auf Durchfahrt, whale = Wal.
 */
export type Act =
  | 'raid' | 'mask' | 'spy' | 'creep' | 'boat' | 'jam' | 'mayday' | 'decoy'
  | 'lane' | 'fish' | 'lost' | 'deaf' | 'tattle' | 'patrol' | 'home' | 'mute' | 'charge'
  | 'strafe' | 'bomber' | 'airliner' | 'stray' | 'cap' | 'lame'
  | 'lurk' | 'sister' | 'whale';
/** alles, was auf dem Radar oder im Horchgerät vorkommt */
export type CraftId = ShipId | PlaneId | DeepId;
/** flank = kommt von dieser Seite: -1 Westen, 1 Osten; late = so viele Sekunden nach Beginn; low = im Tiefflug; prey = greift den Konvoi an statt uns */
export interface Cast { act: Act; ships: readonly CraftId[]; count: readonly [number, number]; flank?: -1 | 1; late?: number; low?: boolean; prey?: boolean }

/** die ersten zwölf Wachen in ihrer alten Reihenfolge, für ältere Spielstände */
export const FIRST_TWELVE = ['first', 'colors', 'word', 'vampire', 'ghost', 'strobe', 'shadow', 'diversion', 'heavy', 'mayday', 'night', 'quarters'] as const;
export type DutyId = (typeof FIRST_TWELVE)[number] | 'bogey' | 'standoff' | 'deck' | 'convoy' | 'tankers' | 'sierra' | 'wolves' | 'silent' | 'storm';

export interface Duty {
  /** bleibt für immer gleich: Unter diesem Namen steht die Note im Spielstand */
  id: DutyId;
  name: string;
  /** Beginn der Wache, 0…23 Uhr; dauert auf der Uhr vier Stunden */
  start: number;
  night: boolean;
  /** Sturm statt ruhigem Wetter */
  rough?: boolean;
  /** Sturmnacht: Wellen verdecken kleine Boote auf dem Radar, nichts fliegt */
  storm?: boolean;
  /** Lage und Auftrag, je höchstens zwei kurze Zeilen */
  brief: readonly string[];
  /** Regeln für den Waffeneinsatz */
  roe: string;
  /** Sekunden, in denen neue Schiffe kommen */
  length: number;
  missiles: number;
  chaff: number;
  /** Luftangriffe vom Träger */
  strikes: number;
  /** Abwehrraketen gegen Flugzeuge; ohne Angabe kommen keine */
  sams?: number;
  /** Raketentorpedos gegen U-Boote; ohne Angabe kommen keine */
  torps?: number;
  /** fremder Satellit über uns, von … bis, in Sekunden der Wache: Radar aus */
  bird?: readonly [number, number];
  cast: readonly Cast[];
  /** Empfehlung: Reichweite in m und das stärkste Schiff */
  range: number;
  toughest: ShipId;
  /** mit so vielen Treffern muss es sinken, sonst reicht die Zeit nicht */
  hits: number;
}

const cast = (act: Act, ships: readonly CraftId[], min = 1, max = min, more: Pick<Cast, 'flank' | 'late' | 'low' | 'prey'> = {}): Cast => ({ act, ships, count: [min, max], ...more });
const BOATS = ['dinghy', 'speedboat'] as const;
const TRADE = ['trawler', 'trawler', 'speedboat'] as const;
const CARGO = ['freighter', 'freighter', 'trawler'] as const;

export const DUTIES: readonly Duty[] = [
  {
    id: 'first', name: 'First Watch', start: 8, night: false, length: 125, missiles: 5, chaff: 2, strikes: 0, range: 1500, toughest: 'speedboat', hits: 2,
    brief: ['Orange torpedo boats will run straight in.', 'Interrogate, hail, warn. Then fire.'],
    roe: 'Weapons tight. Hostile tracks only.',
    cast: [cast('raid', BOATS, 2), cast('lane', TRADE), cast('fish', ['trawler']), cast('lost', BOATS), cast('home', ['patrol'])]
  },
  {
    id: 'colors', name: 'False Colors', start: 0, night: true, length: 140, missiles: 5, chaff: 2, strikes: 0, range: 1900, toughest: 'trawler', hits: 2,
    brief: ['One raider is posing as a merchant.', 'Merchants keep to the shipping lane and use commercial radar.'],
    roe: 'Weapons tight. Protect neutral shipping.',
    cast: [cast('mask', ['trawler', 'speedboat']), cast('raid', BOATS, 1, 2), cast('lane', TRADE, 2), cast('fish', ['trawler']), cast('deaf', BOATS), cast('home', ['patrol'])]
  },
  {
    id: 'bogey', name: 'Bogey Dope', start: 8, night: false, length: 145, missiles: 4, chaff: 2, strikes: 0, sams: 7, range: 1900, toughest: 'speedboat', hits: 2,
    brief: ['Orange jets are up, and so is the morning airline traffic.', 'Airliners squawk civilian and hold their altitude. Attackers dive.'],
    roe: 'Weapons tight. Never fire on an airliner.',
    cast: [cast('strafe', ['attack'], 2), cast('airliner', ['airliner'], 1, 2), cast('stray', ['prop']), cast('cap', ['fighter']), cast('raid', ['speedboat']), cast('lane', TRADE), cast('home', ['patrol'])]
  },
  {
    id: 'word', name: 'Yesterday\u2019s Word', start: 12, night: false, length: 150, missiles: 6, chaff: 2, strikes: 0, range: 2100, toughest: 'patrol', hits: 3,
    brief: ['Orange holds yesterday\u2019s reply word.', 'One of ours has a dead IFF set. Authenticate by voice.'],
    roe: 'Weapons tight. No reply is not hostile intent.',
    cast: [cast('spy', ['patrol', 'speedboat']), cast('raid', BOATS, 1, 2), cast('mute', ['patrol']), cast('lane', TRADE, 1, 2), cast('lost', ['trawler', 'speedboat']), cast('patrol', ['patrol'])]
  },
  {
    id: 'vampire', name: 'Vampire', start: 20, night: true, length: 155, missiles: 7, chaff: 5, strikes: 0, range: 2400, toughest: 'patrol', hits: 2,
    brief: ['Orange missile boats fire from long range.', 'Launch chaff when the missile is halfway in.'],
    roe: 'Weapons tight. Return fire at once.',
    cast: [cast('boat', ['patrol']), cast('raid', ['speedboat']), cast('mask', ['trawler']), cast('deaf', ['speedboat']), cast('lane', TRADE, 1, 2), cast('fish', ['trawler']), cast('home', ['patrol'])]
  },
  {
    id: 'ghost', name: 'Ghost Fleet', start: 4, night: true, length: 160, missiles: 6, chaff: 4, strikes: 0, range: 2500, toughest: 'patrol', hits: 2,
    brief: ['Big echoes may be rafts with radar reflectors.', 'Send the helo to look before you shoot.'],
    roe: 'Weapons tight. Do not waste missiles.',
    cast: [cast('decoy', ['corvette', 'patrol'], 2), cast('raid', ['patrol'], 1, 1, { late: 45 }), cast('creep', BOATS), cast('mute', ['corvette']), cast('lane', CARGO, 1, 2), cast('fish', ['trawler']), cast('lost', ['trawler'])]
  },
  {
    id: 'sierra', name: 'Sierra', start: 8, night: false, length: 130, missiles: 5, chaff: 5, strikes: 0, torps: 5, range: 2500, toughest: 'speedboat', hits: 2,
    brief: ['Orange submarines are in the area. Radar cannot see them.', 'A sonar bearing without a radar track is a boat, or a whale.'],
    roe: 'Weapons tight. Use the telephone before you shoot.',
    cast: [cast('lurk', ['sub'], 1, 1, { late: 5 }), cast('lurk', ['sub'], 1, 1, { late: 66 }), cast('whale', ['whale'], 1, 1, { late: 12 }), cast('raid', BOATS), cast('lane', TRADE), cast('lost', BOATS), cast('home', ['patrol'])]
  },
  {
    id: 'convoy', name: 'Convoy Duty', start: 12, night: false, length: 150, missiles: 8, chaff: 3, strikes: 0, range: 2600, toughest: 'patrol', hits: 2,
    brief: ['Three freighters are bound for Port Sterling.', 'Orange goes for them, not for us. Watch who turns toward the convoy.'],
    roe: 'Weapons tight. Bring the convoy in.',
    cast: [cast('charge', ['freighter'], 3), cast('raid', BOATS, 2, 2, { prey: true }), cast('raid', ['patrol'], 1, 1, { prey: true, late: 60 }), cast('creep', BOATS, 1, 1, { prey: true }), cast('raid', BOATS), cast('lane', TRADE), cast('lost', ['trawler']), cast('home', ['patrol'])]
  },
  {
    id: 'standoff', name: 'Standoff', start: 16, night: false, length: 160, missiles: 5, chaff: 6, strikes: 0, bird: [56, 74], sams: 8, range: 2500, toughest: 'patrol', hits: 2,
    brief: ['Bombers launch missiles from far out, then run for home.', 'One of our own fighters is coming back with a dead IFF set.'],
    roe: 'Weapons tight. Authenticate before you shoot.',
    cast: [cast('bomber', ['bomber'], 1, 2), cast('strafe', ['attack'], 1), cast('lame', ['fighter']), cast('airliner', ['airliner']), cast('raid', BOATS), cast('mask', ['trawler']), cast('lane', TRADE), cast('fish', ['trawler'])]
  },
  {
    id: 'strobe', name: 'Strobe', start: 8, night: false, length: 160, missiles: 7, chaff: 4, strikes: 1, range: 2600, toughest: 'patrol', hits: 2,
    brief: ['A jammer hides tracks behind a bright strobe.', 'It burns through at close range, or let the helo hold the track.'],
    roe: 'Weapons tight. A jammer is hostile.',
    cast: [cast('jam', ['patrol']), cast('raid', BOATS, 1, 2), cast('spy', ['speedboat']), cast('patrol', ['patrol', 'corvette']), cast('lost', ['trawler']), cast('deaf', ['speedboat']), cast('lane', TRADE, 1, 2), cast('fish', ['trawler'])]
  },
  {
    id: 'shadow', name: 'The Shadow', start: 16, night: false, length: 165, missiles: 8, chaff: 6, strikes: 1, bird: [62, 82], range: 2700, toughest: 'corvette', hits: 2,
    brief: ['A snooper in international waters reports our position.', 'Do not sink it. Warn it off, or keep the radar silent.'],
    roe: 'Weapons tight. The snooper is off limits.',
    cast: [cast('tattle', ['trawler']), cast('boat', ['patrol', 'corvette'], 2), cast('raid', BOATS), cast('home', ['corvette']), cast('lane', CARGO, 1, 2), cast('deaf', ['speedboat'])]
  },
  {
    id: 'wolves', name: 'Wolf Pack', start: 4, night: true, length: 140, missiles: 7, chaff: 5, strikes: 0, torps: 6, range: 2700, toughest: 'patrol', hits: 2,
    brief: ['Submarines are lying in wait along the convoy route.', 'Find them before the freighters get there.'],
    roe: 'Weapons tight. Bring the convoy in.',
    cast: [cast('charge', ['freighter'], 3), cast('lurk', ['sub'], 1, 1, { prey: true, late: 1 }), cast('lurk', ['sub'], 1, 1, { late: 48 }), cast('whale', ['whale'], 1, 1, { late: 22 }), cast('raid', ['patrol'], 1, 1, { prey: true, late: 56 }), cast('raid', BOATS), cast('lane', TRADE), cast('home', ['patrol'])]
  },
  {
    id: 'diversion', name: 'Diversion', start: 0, night: true, length: 165, missiles: 9, chaff: 5, strikes: 1, bird: [46, 64], range: 2800, toughest: 'corvette', hits: 2,
    brief: ['Orange draws fire on one side and strikes from the other.', 'Watch the quiet side. The real strike keeps its radar off.'],
    roe: 'Weapons tight. Keep missiles in reserve.',
    cast: [cast('raid', BOATS, 3, 3, { flank: -1 }), cast('decoy', ['patrol'], 1, 1, { flank: -1 }), cast('creep', ['corvette', 'patrol'], 1, 1, { flank: 1, late: 30 }), cast('mute', ['patrol'], 1, 1, { flank: 1 }), cast('lane', TRADE, 2), cast('fish', ['trawler'])]
  },
  {
    id: 'deck', name: 'On the Deck', start: 4, night: true, length: 165, missiles: 7, chaff: 5, strikes: 1, sams: 9, range: 2800, toughest: 'corvette', hits: 2,
    brief: ['Orange jets come in below our radar.', 'Rackets give the bearing first. Then you have seconds.'],
    roe: 'Weapons tight. Nothing civilian flies that low and fast.',
    cast: [cast('strafe', ['attack'], 2, 3, { low: true }), cast('bomber', ['bomber']), cast('boat', ['patrol', 'corvette']), cast('cap', ['fighter']), cast('stray', ['prop']), cast('airliner', ['airliner']), cast('mute', ['patrol']), cast('lane', TRADE), cast('deaf', ['speedboat'])]
  },
  {
    id: 'heavy', name: 'Heavy Echoes', rough: true, start: 12, night: false, length: 170, missiles: 9, chaff: 6, strikes: 1, range: 2900, toughest: 'corvette', hits: 2,
    brief: ['Corvettes shoot single missiles down.', 'Fire salvos of two, or fly the missile in yourself.'],
    roe: 'Weapons tight. Our own corvettes are at sea.',
    cast: [cast('boat', ['corvette']), cast('spy', ['corvette', 'patrol']), cast('raid', BOATS, 1, 2), cast('mute', ['corvette']), cast('patrol', ['frigate', 'corvette']), cast('lost', ['trawler']), cast('lane', CARGO, 2)]
  },
  {
    id: 'tankers', name: 'Tanker Run', start: 16, night: false, length: 160, missiles: 8, chaff: 5, strikes: 1, sams: 10, range: 3000, toughest: 'corvette', hits: 2,
    brief: ['Fuel for the fleet is coming in, and Orange knows it.', 'Jets and boats will hit the convoy together.'],
    roe: 'Weapons tight. Losing one tanker is losing the week.',
    cast: [cast('charge', ['freighter'], 3), cast('strafe', ['attack'], 2, 2, { prey: true }), cast('raid', ['speedboat', 'patrol'], 1, 2, { prey: true }), cast('boat', ['corvette'], 1, 1, { late: 60 }), cast('airliner', ['airliner']), cast('cap', ['fighter']), cast('mute', ['patrol']), cast('lane', CARGO), cast('lost', ['trawler'])]
  },
  {
    id: 'mayday', name: 'Mayday', start: 20, night: true, length: 170, missiles: 9, chaff: 6, strikes: 1, range: 3000, toughest: 'corvette', hits: 2,
    brief: ['Orange fakes distress calls to close the range.', 'A ship adrift does not make fifteen knots.'],
    roe: 'Weapons tight. Real mariners need our help.',
    cast: [cast('mayday', ['trawler', 'speedboat', 'patrol'], 2), cast('lost', ['trawler', 'dinghy'], 2), cast('jam', ['patrol', 'corvette']), cast('boat', ['patrol']), cast('home', ['patrol', 'corvette']), cast('lane', TRADE, 1, 2)]
  },
  {
    id: 'storm', name: 'Storm Night', rough: true, storm: true, start: 0, night: true, length: 170, missiles: 9, chaff: 6, strikes: 0, range: 3000, toughest: 'corvette', hits: 2,
    brief: ['Sea state eight. Waves hide small boats on the radar.', 'Nothing flies tonight. Trust the rackets and the signal lamp.'],
    roe: 'Weapons tight. Some of them are only running for shelter.',
    cast: [cast('raid', ['speedboat', 'patrol'], 2), cast('creep', ['patrol']), cast('boat', ['corvette']), cast('lost', ['trawler', 'dinghy'], 2), cast('deaf', ['trawler']), cast('mute', ['patrol']), cast('lane', CARGO, 1, 2)]
  },
  {
    id: 'silent', name: 'Silent Service', start: 0, night: true, length: 170, missiles: 8, chaff: 7, strikes: 1, torps: 6, range: 3000, toughest: 'corvette', hits: 2,
    brief: ['One of our own submarines is passing through, submerged.', 'Orange boats hum at 50 hertz, ours at 60.'],
    roe: 'Weapons tight. Do not sink our own boat.',
    cast: [cast('sister', ['sub'], 1, 1, { late: 3 }), cast('lurk', ['sub'], 1, 1, { late: 14 }), cast('lurk', ['sub'], 1, 1, { late: 84 }), cast('whale', ['whale'], 1, 1, { late: 40 }), cast('boat', ['patrol', 'corvette']), cast('creep', BOATS), cast('mute', ['patrol']), cast('lane', CARGO), cast('deaf', ['speedboat'])]
  },
  {
    id: 'night', name: 'The Long Night', start: 0, night: true, length: 185, missiles: 11, chaff: 8, strikes: 2, bird: [92, 112], range: 3300, toughest: 'frigate', hits: 3,
    brief: ['A frigate leads the attack under jamming.', 'Break the jammer first, then mass fire on the frigate.'],
    roe: 'Weapons free on tracks that jam or shoot.',
    cast: [cast('boat', ['frigate'], 1, 1, { late: 70 }), cast('jam', ['patrol']), cast('mask', ['trawler']), cast('spy', ['corvette']), cast('raid', BOATS, 1, 2), cast('home', ['frigate', 'corvette']), cast('mute', ['corvette', 'patrol']), cast('lane', CARGO, 2), cast('deaf', ['trawler', 'speedboat'])]
  },
  {
    id: 'quarters', name: 'General Quarters', start: 4, night: true, length: 210, missiles: 14, chaff: 10, strikes: 3, bird: [104, 124], sams: 5, range: 3400, toughest: 'frigate', hits: 3,
    brief: ['Orange throws in everything, from every side.', 'Hold the line until relieved. Good luck.'],
    roe: 'Weapons tight. Neutrals are still out there.',
    cast: [
      cast('boat', ['corvette'], 1, 1, { late: 35 }), cast('boat', ['frigate'], 1, 1, { late: 105 }), cast('jam', ['patrol']), cast('decoy', ['frigate', 'corvette'], 2), cast('mask', ['trawler']), cast('mayday', ['speedboat']),
      cast('strafe', ['attack'], 1, 1, { late: 80 }), cast('airliner', ['airliner']), cast('raid', BOATS, 1, 2), cast('tattle', ['trawler']), cast('home', ['frigate']), cast('mute', ['corvette']), cast('lane', CARGO, 2), cast('lost', ['trawler'])
    ]
  }
];
export const levelOf = (id: DutyId): number => DUTIES.findIndex((d) => d.id === id);
