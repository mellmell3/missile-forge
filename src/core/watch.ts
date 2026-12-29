/**
 * Eine Wache im CIC: unbekannte Schiffe auf dem Radar, Kennung, Funk, Funkpeilung, Entscheide, Bewertung.
 * Reine Rechnung mit eigenem Zufall. Alles erfunden, nur Spielwerte.
 * Das eigene Schiff liegt vor der Basis bei 0/0, x nach Osten, z nach Süden wie im Flug; das Land liegt im Süden.
 */
import { shipById, type ShipId } from './ships.ts';
import type { Act, CraftId, Duty, Side } from './duties.ts';
import { airChance, angels, DECK, isPlane, NAVY_ISSUE, PLANES, type Interceptor, type PlaneId } from './planes.ts';
import { PROXIMITY, type Effect } from './parts.ts';
import { BATTERIES, type Battery } from './refit.ts';
import { disarmed, punch, stepDamage, ZONE_NAMES, type Damage } from './damage.ts';
import { stepLamp } from './signal.ts';
import { exposedBy, newOverhead, spotted, stepOverhead, type Overhead } from './overhead.ts';
import { hasRadar, mended, press, trip, type Power } from './power.ts';
import { ALERT, BUBBLES, carry, COLD, DEEPS, exposed, isDeep, NAVY_FISH, SEARCH, TORPEDO, type Fish } from './sonar.ts';
import { bearing, course, knots, range, skunk } from './units.ts';
import {
  COAST_CALL, COAST_RELOAD, DIVE, DROP, dropFrom, JET_CALL, JET_PACE, LINGER, RISE, SHY, STAY, stockFor, SUB_CALL, SUB_STOCK, TURNAROUND, type Boat, type Coastal, type Hangar, type PadId
} from './pads.ts';

export { knots };
/** So weit sieht das Radar, in m */
export const REACH = 6000;
/** Eine Umdrehung der Antenne in s */
export const SWEEP = 2.6;
/** Auf dem Radar läuft die Zeit so viel schneller als im Flug */
export const PACE = 10;
/** Sperrzone: Hier haben Neutrale nichts verloren */
export const ZONE = 1500;
export const SHIP_LIFE = 3;
/** Sekunden, bis die nächste Rakete auf der Schiene liegt */
export const RELOAD = 5;
export const SAM_RELOAD = 3.5;
/** näher kann die Rakete nicht mehr eindrehen */
export const TOO_NEAR = 650;
/** … auf Flugzeuge geht es etwas näher */
export const TOO_NEAR_AIR = 350;
/** halbe Breite des Störstrahls in rad */
export const STROBE = 0.13;
const TAU = Math.PI * 2;

export type Query = 'iff' | 'hail' | 'advise' | 'warn' | 'helo';
/** Sekunden bis zur Antwort; der Hubschrauber braucht so lange, wie der Weg ist */
export const WAIT: Record<Exclude<Query, 'helo'>, number> = { iff: 1, hail: 2.4, advise: 2.2, warn: 2 };
/** Eigene Einschätzung eines Kontakts */
export type Tag = 'unknown' | 'friend' | 'neutral' | 'hostile';
/** Was die Funkpeilung hört, vom Harmlosen zum Gefährlichen */
export type Emitter = 'none' | 'nav' | 'search' | 'fire' | 'jam';
export const EMITTER_NAMES: Record<Emitter, string> = { none: 'SILENT', nav: 'MERCHANT', search: 'MILITARY', fire: 'FIRE CTRL', jam: 'JAMMER' };
const RANK: readonly Emitter[] = ['none', 'nav', 'search', 'fire', 'jam'];

/** ab hier trifft ein Gegner unser Schiff mit Geschützen, und wie stark */
export const ATTACK: Record<ShipId, { at: number; power: number }> = {
  dinghy: { at: 500, power: 1 }, speedboat: { at: 600, power: 1 }, trawler: { at: 500, power: 1 },
  patrol: { at: 1000, power: 1 }, corvette: { at: 1500, power: 2 }, frigate: { at: 1900, power: 2 }, cruiser: { at: 2300, power: 3 }, carrier: { at: 0, power: 0 }, battleship: { at: 3400, power: 4 }, freighter: { at: 0, power: 0 }, raft: { at: 0, power: 0 }
};
/** Abwehr gegen selbstlenkende Raketen: so viele holt das Schiff auf einmal herunter */
export const POINT_DEFENSE: Record<ShipId, number> = { dinghy: 0, speedboat: 0, trawler: 0, patrol: 0, corvette: 1, frigate: 1, cruiser: 2, carrier: 2, battleship: 2, freighter: 0, raft: 0 };
export type Echo = 'small' | 'medium' | 'large';
const ECHOES: Record<ShipId, Echo> = { dinghy: 'small', speedboat: 'small', trawler: 'medium', patrol: 'medium', corvette: 'large', frigate: 'large', cruiser: 'large', carrier: 'large', battleship: 'large', freighter: 'large', raft: 'large' };

/** Was man von einem Schiff oder Flugzeug wissen muss */
const typeOf = (id: CraftId): { name: string; length: number; speed: number; hp: number; reward: number } => (isPlane(id) ? PLANES[id] : isDeep(id) ? DEEPS[id] : shipById(id));
/** ab hier greift es uns an und wie stark; 0 = nie aus der Nähe */
export const attackOf = (id: CraftId): { at: number; power: number } => (isPlane(id) ? { at: PLANES[id].at, power: 1 } : isDeep(id) ? { at: 0, power: id === 'sub' ? 2 : 0 } : ATTACK[id]);
const defenseOf = (id: CraftId): number => (isPlane(id) || isDeep(id) ? 0 : POINT_DEFENSE[id]);

/** Ausrüstung im CIC; Forschung verbessert sie */
export interface Gear {
  /** Sekunden, bis die Funkpeilung einen Sender einordnet */
  esm: number;
  /** Störer brennen ab dieser Entfernung durch */
  burn: number;
  /** Tiefflieger tauchen erst ab dieser Entfernung auf */
  low: number;
  /** Chance, dass eine Wolke Düppel den Sucher ablenkt, dass die eigenen Geschütze treffen */
  chaff: number;
  guns: number;
  /** Tempo des Hubschraubers auf dem Plot in m/s */
  helo: number;
  /** Bonus für selbstlenkende Raketen */
  aim: number;
  /** Aufklärungssatellit: Zahl der Kontakte, die er beim Auftauchen erkennt */
  recon: number;
  /** zusätzliche Luftangriffe */
  strikes: number;
  /** Funkrelais: so viel der üblichen Wartezeit bleibt bis zur Antwort */
  link: number;
  /** Frühwarnung: so viele Sekunden früher meldet jemand anfliegende Raketen */
  early: number;
  // ————— Umbauten in der Werft —————
  /** Faktor auf die Ladezeit, aufs Ruder und auf die Geschütze */
  reload: number;
  helm: number;
  battery: number;
  /** zusätzliche Raketen, Düppel und Treffer, die das Schiff aushält */
  rounds: number;
  tubes: number;
  hull: number;
  /** höherer Mast: so viele Meter früher sieht man Tiefflieger, halb so viel bei Störern */
  mast: number;
  /** Ausbaustufe der Küstenbatterie, 0 = keine */
  shore: number;
  /** Horchgerät: Faktor auf die Reichweite unter Wasser */
  ears: number;
  /** Suchkopf der eigenen Torpedos: so viele Meter weiter */
  sniff: number;
}
export const BASIC_GEAR: Gear = { esm: 7, burn: 2600, low: 3600, chaff: 0.6, guns: 0.3, helo: 620, aim: 0, recon: 0, strikes: 0, link: 1, early: 0, reload: 1, helm: 1, battery: 1, rounds: 0, tubes: 0, hull: 0, mast: 0, shore: 0, ears: 1, sniff: 0 };

export interface Spot { x: number; z: number }
/** Hubschrauber oder Jäger, der nachsehen geht */
export interface Looker extends Spot { state: 'deck' | 'out' | 'back'; id: number }
/** lost = vom Gegner versenkt, sunk = von uns */
export type Fate = 'gone' | 'docked' | 'sunk' | 'lost';
/** zuletzt vom Radar gesehen */
export interface Mark extends Spot { heading: number; speed: number; /** Fuss, 0 = Schiff */ alt: number; at: number; trail: Spot[] }
export interface Contact extends Spot {
  id: number;
  side: Side;
  act: Act;
  ship: CraftId;
  /** wie es wirklich heisst */
  name: string;
  /** Sekunden seit Beginn der Wache */
  born: number;
  /** wie im Flug: Bug zeigt nach (cos h, -sin h) */
  heading: number;
  /** m/s */
  speed: number;
  /** Höhe in Fuss, 0 = Schiff */
  alt: number;
  hp: number;
  goals: Spot[];
  /** Kennung sendet: Freund, Zivilflugzeug oder nichts */
  squawk: false | 'friend' | 'civil';
  answer: string;
  /** kurz fürs Board: was die Antwort behauptet */
  claim: string;
  /** woran man es erkennen konnte: Erklärung fürs Log */
  tell: string;
  /** Radar, das meistens läuft, und eines, das sich kurz verrät */
  emits: Emitter;
  slip: number;
  /** eingeordnet von der Funkpeilung */
  esm: Emitter | null;
  asked: Partial<Record<Query, number>>;
  /** Antwort der Kennung, sobald sie da ist */
  shown: 'friend' | 'civil' | 'none' | null;
  /** was der Hubschrauber gesehen hat */
  sighted: string;
  tag: Tag;
  /** zuletzt gesehen; null = noch nie überstrichen */
  mark: Mark | null;
  /** der Hubschrauber hält ihn fest, trotz Störung */
  held: number;
  /** hat abgedreht */
  turned: boolean;
  halt: number;
  /** war in der Sperrzone */
  inZone: boolean;
  struck: number;
  /** vor dem ersten Schuss gewarnt */
  warnedFirst: boolean;
  /** hat auf uns geschossen */
  attacked: boolean;
  /** die eigenen Geschütze haben schon geschossen */
  gunned: boolean;
  /** hat es auf den Konvoi abgesehen */
  prey: boolean;
  /** Treffer durch den Gegner; zählt nicht als unser Beschuss */
  wounds: number;
  /** Geschütze ausgeschaltet: Der Luftangriff war da */
  muted: boolean;
  /** der Ausguck hat ihn gemeldet */
  spotted: boolean;
  /** schon mit der Lampe angerufen */
  flashed: boolean;
  /** Schäden aus Treffern von Hand: Maschine, Wassereinbruch, Geschütze */
  hurt: Damage | null;
  /** Raketen im Magazin des Gegners und wann die nächste kommt */
  shots: number;
  nextShot: number;
  /** Unter Wasser: aufgetaucht bis, zuerst gehört um (0 = noch nie), Täuschkörper im Wasser und wie viele noch an Bord */
  up: number;
  heard: number;
  bubble: (Spot & { until: number }) | null;
  bubbles: number;
  /** entkam in einer früheren Wache */
  back: boolean;
  /** Schuss vor den Bug: wann er fiel, 0 = noch keiner */
  bow: number;
  fate: Fate | null;
}
export type Code =
  | 'new' | 'friend' | 'civil' | 'none' | 'claim' | 'auth' | 'quiet' | 'roger' | 'turning' | 'faster' | 'flees' | 'sighted' | 'esm' | 'vampire'
  | 'chaff' | 'decoyed' | 'splash' | 'struck' | 'lost' | 'birds' | 'intercept' | 'miss' | 'hit' | 'sunk' | 'order' | 'info' | 'strobe' | 'quarters' | 'zebra' | 'convoy' | 'power' | 'bird' | 'sonar' | 'riser' | 'echo' | 'torpedo' | 'bow' | 'holds';
export interface Line {
  t: number;
  /** Kontakt, 0 = keiner */
  id: number;
  /** us = wir über Funk, them = Antwort, cic = Meldung im Raum */
  from: 'us' | 'them' | 'cic';
  code: Code;
  text: string;
  tone?: 'bad' | 'good';
  /** Frage, zu der die Zeile gehört */
  query?: Query;
}
/** Anfliegende Rakete */
export interface Vampire extends Spot { id: number; from: number; start: Spot; at: number; time: number; state: 'in' | 'decoyed' | 'splashed' | 'hit'; checked: boolean; engaged: boolean; /** Torpedo statt Rakete: Geschütze nützen nichts */ fish?: true }
/** Torpedo auf ein Schiff im Konvoi */
export interface Runner { from: number; target: number; at: number; time: number }
/** eigene selbstlenkende Rakete */
export interface Bird extends Spot { target: number; at: number; speed: number; chance: number; damage: number; /** geht wegen ihrer Bauart von selbst verloren: wann und warum */ flaw?: { at: number; text: string }; /** Wirkung der Spitze */ effect?: Effect; salvo: number; done: boolean; /** aus unserem Werfer, vom Träger, gegen Flugzeuge, von der Küste oder Raketentorpedo */ kind: 'bird' | 'strike' | 'sam' | 'shore' | 'torp'; /** Torpedo: Ort, wo er eintaucht, und wann das war */ aim?: Spot; wet?: number; /** Täuschblasen beim Eintauchen in der Nähe */ lured?: boolean; /** Störsender und Tarnhaut: Anteil der Abwehr, der danebengeht */ slip: number }
/** Gefechtsalarm: erst Schotten zu, dann eine Weile voll da, dann müde */
export interface Quarters { state: 'off' | 'setting' | 'set' | 'tired'; until: number; since: number }
export const QUARTERS = { set: 5, hold: 60, rest: 35 };
/** Der Werfer steht auf dem Achterdeck: Voraus ist der Aufbau im Weg, so weit nach jeder Seite, in rad */
export const BLIND = (40 * Math.PI) / 180;
/** Drehrate des eigenen Schiffs in rad/s und Schritt am Ruder */
const HELM = (12 * Math.PI) / 180;
export const RUDDER = Math.PI / 6;
export interface Watch {
  duty: Duty;
  gear: Gear;
  time: number;
  /** Anrufwort und Antwort des Tages, dazu die von gestern */
  challenge: string;
  reply: string;
  stale: string;
  /** eigene Schiffe, die heute draussen sind */
  forces: string[];
  harbour: Spot;
  /** laufender Anruf mit der Morselampe; letter '' = keine Antwort */
  lamp: { id: number; at: number; letter: string } | null;
  /** Fahrstrasse und der Weg des Konvois, falls einer kommt */
  lane: Spot[];
  route: Spot[] | null;
  life: number;
  /** so viele Treffer hält das Schiff aus */
  hull: number;
  /** Zahl der Schiffe im Konvoi; sie tragen die ersten Buchstaben */
  convoy: number;
  /** Küstenbatterie: übrige Schüsse und Ladezeit */
  shore: { type: Battery; left: number; reload: number } | null;
  missiles: number;
  /** Startort für die eigene Rakete, siehe pads.ts */
  pad: PadId;
  /** Reichweite der geladenen Rakete, für den Abwurf aus der Luft */
  reach: number;
  hangar: Hangar;
  coast: Coastal;
  boat: Boat;
  chaff: number;
  strikes: number;
  /** Abwehrraketen und welche geladen ist */
  sams: number;
  sam: Interceptor;
  /** Raketentorpedos und welche geladen ist */
  torps: number;
  fish: Fish;
  reload: number;
  /** Radar sendet; aus = der Gegner hört uns nicht, aber wir sehen nichts Neues */
  radiating: boolean;
  /** Düppelwolke wirkt bis */
  cloud: number;
  /** eigener Geräuschköder wirkt bis; letzter Ping */
  noise: number;
  pinged: number;
  /** eigener Kurs wie auf dem Kompass (0 = Norden, rechtsherum), befohlener Kurs und wann er zuletzt geändert wurde */
  course: number;
  ordered: number;
  helmAt: number;
  quarters: Quarters;
  /** Sicherungen, die ein Treffer geworfen hat; null = alles in Ordnung */
  power: Power | null;
  /** fremder Satellit, der heute über uns hinwegzieht */
  overhead: Overhead | null;
  helo: Looker;
  /** Jäger in der Luft: schaut sich Flugzeuge an */
  cap: Looker;
  /** Warnschüsse: wie viele noch, und die Granate, die gerade fliegt */
  across: number;
  shell: (Spot & { id: number; at: number }) | null;
  /** aus einer früheren Wache */
  guest: { ship: ShipId; from: string } | null;
  waiting: Contact[];
  contacts: Contact[];
  vampires: Vampire[];
  runners: Runner[];
  birds: Bird[];
  /** Funk ist nur für eine Anfrage frei, die Kennung läuft daneben */
  pending: { id: number; query: Query; at: number }[];
  lines: Line[];
  over: boolean;
  random: () => number;
}

export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** eigenes Schiff und Funkrufname */
export const OWN_SHIP = 'USS MARLOWE';
export const OWN_CALL = 'IRON GATE';
export const HELO_CALL = 'BLACKBIRD';
export const CAP_CALL = 'SUNDOWN';
/** Warteplatz der Jäger und ihr Tempo auf dem Plot */
const STATION: Spot = { x: -900, z: 1500 };
const CAP_SPEED = 1100;
export const STRIKE_CALL = 'HAMMER';
export const SHORE_CALL = 'STONEWALL';
const SHORE_RELOAD = 14;
const CALLS = ['COPPERHEAD', 'TOP HAT', 'MUSTANG', 'SILVER FOX', 'HIGH NOON', 'BULLDOG', 'LONGBOW', 'BLACK JACK', 'IRONWOOD', 'RED BARN'];
const NAMES = ['MARY ELLEN', 'NORTHERN STAR', 'SEA BREEZE', 'ANNA K', 'OCEAN GIFT', 'LADY LUCK', 'BLUE HERON', 'PROVIDER', 'KITTIWAKE', 'EVELYN MAY', 'WESTWIND', 'SAINT PETER'];
const FREIGHT = ['CAPE LORNE', 'GRANITE STATE', 'HARBOR PRIDE', 'PINE RIDGE', 'AMBER COAST', 'LONE EAGLE'];
const WORDS = ['TUNGSTEN', 'HARVEST', 'LANTERN', 'GRANITE', 'COMPASS', 'PRAIRIE', 'MIDNIGHT', 'ORCHARD', 'SADDLE', 'BEACON'];
const PORT = 'PORT STERLING';
const TRADE: Partial<Record<ShipId, string>> = { dinghy: 'small craft', speedboat: 'motor launch', trawler: 'fishing vessel', freighter: 'motor vessel' };
/** was der Hubschrauber aus der Nähe sieht */
const LOOKS: Record<CraftId, string> = {
  sub: 'submarine', whale: 'whale',
  attack: 'single-seat jet', bomber: 'four-engine bomber', fighter: 'twin-tail fighter', airliner: 'four-engine airliner', prop: 'single-engine light plane',
  dinghy: 'open skiff', speedboat: 'motor boat', trawler: 'trawler', patrol: 'patrol boat', corvette: 'corvette', frigate: 'frigate', cruiser: 'heavy cruiser', carrier: 'aircraft carrier', battleship: 'battleship', freighter: 'cargo ship', raft: 'raft' };
export const typeName = (side: Side, craft: CraftId): string => {
  const trade = side === 'neutral' && !isPlane(craft) && !isDeep(craft) && TRADE[craft];
  return trade ? trade[0]!.toUpperCase() + trade.slice(1) : typeOf(craft).name;
};
/** unbekannt heisst ein Schiff SKUNK, ein Flugzeug BOGEY, ein Geräusch unter Wasser SIERRA */
const track = (c: Pick<Contact, 'id' | 'ship'>): string => `${{ air: 'BOGEY', sea: 'SKUNK', deep: 'SIERRA' }[domain(c)]} ${skunk(c.id)}`;
/** Fahrt in Knoten, bei Flugzeugen auf ihr Tempo umgerechnet */
export const speedOf = (c: Pick<Contact, 'ship'>, speed: number): number => (isPlane(c.ship) ? Math.round((PLANES[c.ship].kts * speed) / PLANES[c.ship].speed / 10) * 10 : knots(speed));

export const away = (c: Spot): number => Math.hypot(c.x, c.z);
/** wo es sich bewegt: Ein U-Boot bleibt «deep», auch wenn es kurz auftaucht */
export const domain = (c: Pick<Contact, 'ship'>): 'sea' | 'air' | 'deep' => (isPlane(c.ship) ? 'air' : isDeep(c.ship) ? 'deep' : 'sea');
const angleOf = (c: Spot): number => Math.atan2(c.x, -c.z);
const headingTo = (from: Spot, to: Spot) => Math.atan2(-(to.z - from.z), to.x - from.x);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Peilung 0 = Norden, rechtsherum in rad */
const polar = (angle: number, distance: number): Spot => ({ x: Math.sin(angle) * distance, z: -Math.cos(angle) * distance });

const SIDES: Record<Act, Side> = {
  raid: 'hostile', mask: 'hostile', spy: 'hostile', creep: 'hostile', boat: 'hostile', jam: 'hostile', mayday: 'hostile', decoy: 'hostile', strafe: 'hostile', bomber: 'hostile', lurk: 'hostile',
  lane: 'neutral', fish: 'neutral', lost: 'neutral', deaf: 'neutral', tattle: 'neutral', airliner: 'neutral', stray: 'neutral', whale: 'neutral',
  patrol: 'friend', home: 'friend', mute: 'friend', charge: 'friend', cap: 'friend', lame: 'friend', sister: 'friend'
};
export const sideOf = (act: Act): Side => SIDES[act];
const isSlow = (act: Act) => ['fish', 'lane', 'mask', 'creep', 'patrol', 'decoy', 'tattle', 'jam', 'airliner', 'stray', 'bomber', 'lurk', 'sister', 'whale'].includes(act);
/** Dieser Gegner kann uns noch gefährlich werden */
const isThreat = (c: Contact) => c.side === 'hostile' && c.act !== 'decoy' && !c.turned;

/** So viele Warnschüsse hat das Geschütz frei, so weit reicht es und so lange fliegt die Granate */
export const ACROSS = 4;
export const BOW_REACH = 3600;
const BOW_TIME = 1.8;
const BLANK = {
  id: 0, alt: 0, squawk: false, answer: '', claim: '', slip: 0, esm: null, shown: null, sighted: '', tag: 'unknown', mark: null, held: 0, turned: false, halt: 0, inZone: false, struck: 0, warnedFirst: false, attacked: false, gunned: false,
  prey: false, wounds: 0, muted: false, spotted: false, flashed: false, hurt: null, nextShot: 0, up: 0, heard: 0, bubble: null, bubbles: 0, bow: 0, fate: null
} satisfies Partial<Contact>;

export function newWatch(duty: Duty, seed: number, gear: Gear = BASIC_GEAR, sam: Interceptor = NAVY_ISSUE, fish: Fish = NAVY_FISH, guest?: { ship: ShipId; hp: number; from: string }): Watch {
  const random = seeded(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const between = (a: number, b: number) => a + (b - a) * random();
  const shuffled = <T>(list: readonly T[]): T[] => list.map((v) => ({ v, k: random() })).sort((a, b) => a.k - b.k).map((e) => e.v);

  // Hafen links oder rechts der Basis, die Fahrstrasse kommt von der anderen Seite
  const side = random() < 0.5 ? 1 : -1;
  const harbour = { x: side * 2700, z: 120 };
  const lane = [{ x: -side * 3500, z: -4700 }, { x: -side * 900, z: -3700 }, { x: side * 2000, z: -2200 }, harbour];
  // der Konvoi fährt näher an uns vorbei, damit unsere Raketen ihn decken
  const route = [{ x: -side * 3300, z: -2900 }, { x: -side * 700, z: -2300 }, { x: side * 1500, z: -1500 }, harbour];
  const [challenge, reply, stale] = shuffled(WORDS) as [string, string, string];
  const names = shuffled(NAMES);
  const calls = shuffled(CALLS);
  const freight = duty.cast.some((e) => e.act === 'charge') ? shuffled(FREIGHT) : [];
  const type = BATTERIES[gear.shore - 1];
  const watch: Watch = {
    duty, gear, time: 0, challenge, reply, stale, forces: [], harbour, lane, lamp: null, route: freight.length ? route : null, life: SHIP_LIFE + gear.hull, hull: SHIP_LIFE + gear.hull, convoy: 0, shore: type ? { type, left: type.shots, reload: 0 } : null,
    pad: 'ship', reach: 0, hangar: { left: duty.storm ? 0 : stockFor(duty.missiles), base: { x: -side * 1700, z: 1500 }, jet: null, reload: 0, heavy: false }, coast: { left: stockFor(duty.missiles) + gear.shore, at: { x: -side * 900, z: 900 }, reload: 0 },
    boat: { left: duty.storm ? 0 : SUB_STOCK, at: { x: side * 600, z: -1900 }, state: 'deep', until: 0, id: 0, auto: false, jam: '' },
    missiles: duty.missiles + gear.rounds, chaff: duty.chaff + gear.tubes, strikes: duty.storm ? 0 : duty.strikes + gear.strikes, sams: duty.sams ? duty.sams + gear.rounds : 0, sam, torps: duty.torps ? duty.torps + gear.rounds / 2 : 0, fish, reload: 0,
    radiating: true, power: null, overhead: newOverhead(duty.bird), cloud: 0, noise: 0, pinged: -99, course: (side * Math.PI) / 2, ordered: (side * Math.PI) / 2, helmAt: 0, quarters: { state: 'off', until: 0, since: 0 }, helo: { state: 'deck', id: 0, x: 0, z: 0 }, cap: { state: 'deck', id: 0, ...STATION },
    across: ACROSS, shell: null, guest: null, waiting: [], contacts: [], vampires: [], runners: [], birds: [], pending: [], lines: [], over: false, random
  };

  const cast = duty.cast.flatMap((e) => {
    const n = e.count[0] + Math.floor(random() * (e.count[1] - e.count[0] + 1));
    return Array.from({ length: n }, () => ({ act: e.act, ship: pick(e.ships), flank: e.flank, late: e.late, low: e.low, prey: e.prey ?? false }));
  });
  // Langsame früh, damit niemand am Ende der Wache noch halb unterwegs ist
  const order = shuffled(cast).sort((a, b) => Number(isSlow(b.act)) - Number(isSlow(a.act)));
  order.sort((a, b) => Number(b.act === 'charge') - Number(a.act === 'charge'));
  watch.convoy = order.filter((e) => e.act === 'charge').length;
  const slow = order.filter((e) => isSlow(e.act)).length;
  order.forEach((e, i) => {
    const type = typeOf(e.ship);
    const who = sideOf(e.act);
    const trade = (!isPlane(e.ship) && !isDeep(e.ship) && TRADE[e.ship]) || 'fishing vessel';
    const flight = isPlane(e.ship) ? `FLIGHT ${100 + Math.floor(random() * 800)}` : '';
    const name = e.act === 'charge' ? `SS ${freight.pop() ?? 'OLD FAITHFUL'}` : e.act === 'airliner' ? flight : e.act === 'stray' ? `N${10 + Math.floor(random() * 89)} ${pick(['KILO', 'DELTA', 'ROMEO', 'TANGO'])}` : who === 'neutral' ? names.pop() ?? 'WANDERER' : who === 'friend' ? calls.pop() ?? 'SHORT STOP' : '';
    if (who === 'friend' && e.act !== 'charge') watch.forces.push(name);
    const cover = names[i % Math.max(1, names.length)] ?? 'WANDERER';
    const merchant = `Navy warship, fishing vessel ${cover}, bound for ${PORT}. Over.`;
    const c: Contact = {
      id: 0, side: who, act: e.act, ship: e.ship, name, x: 0, z: 0, heading: 0, speed: type.speed, alt: 0, hp: type.hp, goals: [],
      // die Langsamen teilen sich den Anfang, der Rest kommt gleichmässig verteilt
      born: e.act === 'charge' ? i * 0.1 : e.late !== undefined ? e.late + between(0, 8) : i < slow ? Math.max(0, i - watch.convoy) * between(5, 9) : 7 + ((i - slow) + between(0, 0.6)) * ((duty.length - 50) / Math.max(1, order.length - slow)),
      squawk: false, answer: '', claim: '', tell: '', emits: 'none', slip: 0, esm: null, asked: {}, shown: null, sighted: '', tag: 'unknown', mark: null, held: 0,
      turned: false, halt: 0, inZone: false, struck: 0, warnedFirst: false, attacked: false, gunned: false, prey: e.prey, wounds: 0, muted: false, spotted: false, flashed: false, hurt: null, shots: 0, nextShot: 0, up: 0, heard: 0, bubble: null, bubbles: 0, back: false, bow: 0, fate: null
    };
    const from = e.flank === undefined ? between(-0.72, 0.72) : e.flank * between(0.5, 0.85);
    const start = polar(from, REACH - 60);
    const inwards = (spot: Spot, distance: number) => polar(angleOf(spot) + between(-0.12, 0.12), distance);
    const place = (spot: Spot, goals: Spot[]) => {
      Object.assign(c, spot);
      c.goals = goals;
      c.heading = headingTo(spot, goals[0]!);
    };
    const near = { x: between(-150, 150), z: -between(60, 160) };
    const onLane = lane.map((p) => ({ x: p.x + between(-220, 220), z: Math.min(0, p.z + between(-220, 220)) }));
    const military: Emitter = e.ship === 'dinghy' ? 'none' : 'search';
    const say = (text: string, claim: string) => { c.answer = text; c.claim = claim; };
    switch (e.act) {
      case 'raid':
        c.speed *= between(1, 1.2);
        c.emits = military;
        place(start, [inwards(start, 3200), near]);
        if (random() < 0.5) say(merchant, `F/V ${cover}`);
        c.tell = !c.answer ? 'No IFF, no answer, inbound' : e.ship === 'trawler' ? `Claimed ${PORT}, steered for us` : `No fishing vessel makes ${knots(c.speed)} knots`;
        break;
      case 'mask':
        // fährt brav auf der Fahrstrasse und biegt dann ab; verrät sich kurz mit einem Militärradar
        c.speed *= between(0.85, 1);
        c.emits = 'nav';
        c.slip = between(3300, 4300);
        place(onLane[0]!, [onLane[1]!, near]);
        say(merchant, `F/V ${cover}`);
        c.tell = 'Left the lane toward us and used a military radar';
        break;
      case 'spy':
        c.speed *= between(0.9, 1.05);
        c.emits = military;
        place(start, [inwards(start, 3000), near]);
        say(`${OWN_CALL}, this is ${pick(CALLS)}. I authenticate ${stale}. Over.`, `AUTH ${stale}`);
        c.tell = 'Wrong reply word';
        break;
      case 'creep':
        c.speed *= between(0.8, 1);
        place(start, [inwards(start, 3600), near]);
        if (random() < 0.6) say(merchant, `F/V ${cover}`);
        c.tell = 'Radar silent and held course after our advisory';
        break;
      case 'boat':
        c.speed *= between(0.8, 0.95);
        c.emits = 'search';
        c.shots = e.ship === 'patrol' ? 2 : 3;
        place(start, [inwards(start, 3300), polar(from + between(-0.4, 0.4), 1700), near]);
        c.tell = 'Military radar, no answer, launched missiles';
        break;
      case 'jam':
        c.speed *= between(0.7, 0.85);
        c.emits = 'jam';
        place(start, [inwards(start, 3000), near]);
        c.tell = 'Jammed our radar';
        break;
      case 'mayday':
        c.speed *= between(1, 1.15);
        c.emits = 'nav';
        c.slip = between(2700, 3600);
        place(start, [inwards(start, 3200), near]);
        say(`Mayday, mayday. ${cover}. Engine dead, adrift, taking water. Need assistance. Over.`, 'MAYDAY, ADRIFT');
        c.tell = `Claimed to be adrift at ${knots(c.speed)} knots`;
        break;
      case 'decoy':
        c.speed = between(1.6, 2.4);
        c.hp = 30;
        place(polar(from, between(3900, 4700)), [polar(from + between(-0.2, 0.2), 1900)]);
        c.tell = 'Raft with a radar reflector: big echo, no radar, no wake';
        break;
      case 'lane':
        c.speed *= between(0.8, 1);
        c.emits = random() < 0.85 ? 'nav' : 'none';
        place(onLane[0]!, [...onLane.slice(1, 3), harbour]);
        say(`Navy warship, ${trade} ${name}, bound for ${PORT}. Over.`, `${name}`);
        break;
      case 'fish': {
        const middle = polar(between(-0.6, 0.6), between(3700, 4600));
        const loop = Array.from({ length: 4 }, () => ({ x: middle.x + between(-800, 800), z: middle.z + between(-700, 700) }));
        c.speed *= between(0.5, 0.8);
        c.emits = random() < 0.6 ? 'nav' : 'none';
        place(polar(angleOf(middle), REACH - 60), [...loop, polar(angleOf(middle), REACH + 200)]);
        if (random() < 0.75) say(`Navy warship, ${trade} ${name}. Nets are out, we are fishing here. Over.`, `${name}, FISHING`);
        break;
      }
      case 'lost':
        c.speed *= between(0.8, 1);
        c.emits = random() < 0.4 ? 'nav' : 'none';
        place(start, [inwards(start, 3000), near]);
        say(`Navy warship, ${trade} ${name}. We lost our compass. Where are we? Over.`, `${name}, LOST`);
        break;
      case 'deaf':
        c.speed *= between(0.8, 1);
        place(start, [inwards(start, 3000), near]);
        break;
      case 'tattle': {
        c.emits = 'search';
        c.speed *= 1.1;
        const post = polar(between(-0.5, 0.5), 3600);
        place(polar(angleOf(post), REACH - 60), [post, ...Array.from({ length: 9 }, (_, n) => polar(angleOf(post) + (n % 2 ? 0.22 : -0.22), 3700))]);
        say('Navy warship, research vessel MERIDIAN. Ocean survey in international waters. Out.', 'R/V MERIDIAN, SURVEY');
        break;
      }
      case 'patrol': {
        const first = from < 0 ? -0.74 : 0.74;
        const loop = [1, 0.35, -0.35, -1].map((k) => polar(first * k, between(2900, 3500)));
        c.squawk = 'friend';
        c.emits = 'search';
        place(polar(first, REACH - 60), [...loop, polar(-first, REACH + 200)]);
        say(`${OWN_CALL}, this is ${name}. I authenticate ${reply}. Over.`, `AUTH ${reply}`);
        break;
      }
      case 'strafe': {
        // kommt schnell und sinkt; im Tiefflug hört man es, bevor man es sieht
        c.speed *= e.low ? 0.76 : between(0.94, 1.04);
        c.emits = e.low || random() < 0.6 ? 'search' : 'none';
        place(start, [inwards(start, 3400), near]);
        const lie = random();
        if (lie < 0.25) say(`Navy warship, this is ${flight}. Climbing out of ${PORT}. Over.`, flight);
        else if (lie < 0.5) say(`${OWN_CALL}, this is ${pick(CALLS)}. I authenticate ${stale}. Over.`, `AUTH ${stale}`);
        c.tell = e.low ? 'On the deck, fast, straight at us' : lie < 0.25 ? 'No airliner descends toward a warship' : lie < 0.5 ? 'Wrong reply word' : 'Fast, descending, no IFF, no answer';
        break;
      }
      case 'bomber':
        c.speed *= between(0.95, 1.05);
        c.emits = 'search';
        c.shots = 2;
        place(start, [inwards(start, 2600), polar(from + between(-0.3, 0.3), 1500)]);
        c.tell = 'Military radar, no answer, launched missiles';
        break;
      case 'airliner': {
        // Luftstrasse quer über den Schirm, in gleicher Höhe; bei manchen ist der Transponder tot
        const dead = random() < 0.25;
        const far = between(1500, 3600);
        c.speed *= between(0.95, 1.05);
        c.squawk = !dead && 'civil';
        c.emits = 'nav';
        const way = random() < 0.5 ? 1 : -1;
        const line = (x: number) => ({ x: x * way, z: -far + x * way * 0.12 });
        const wide = Math.sqrt((REACH - 60) ** 2 - far ** 2) * 0.9;
        place(line(-wide), [line(0), line(REACH * 1.3)]);
        say(`Navy warship, ${flight}, level at angels ${Math.round(PLANES.airliner.alt[0] / 1000)} plus.${dead ? ' Our transponder is out.' : ''} Over.`, flight);
        break;
      }
      case 'stray':
        c.speed *= between(0.9, 1.1);
        place(start, [inwards(start, 3000), near]);
        if (random() < 0.75) say(`Uh, Navy ship, this is ${name}. I think I'm lost. Low on fuel. Over.`, `${name}, LOST`);
        break;
      case 'cap':
      case 'lame':
        c.speed *= e.act === 'lame' ? 0.8 : between(0.95, 1.05);
        c.squawk = e.act === 'cap' && 'friend';
        c.emits = 'search';
        place(start, [inwards(start, 2800), { x: near.x, z: 100 }]);
        say(`${OWN_CALL}, this is ${name}, feet wet, inbound. I authenticate ${reply}. Over.`, `AUTH ${reply}`);
        break;
      case 'lurk': {
        // schleicht auf Batterie heran, schnorchelt einmal kurz; beim Konvoi liegt es schon auf der Lauer
        c.speed *= between(0.9, 1.1);
        c.shots = 2;
        c.bubbles = 1;
        if (e.prey) {
          const post = route[2]!;
          const wait = { x: post.x - side * between(300, 1000), z: post.z - between(850, 1250) };
          c.speed *= 0.5;
          // wartet, bis der Konvoi ganz da ist
          c.nextShot = e.late! + 40;
          place(wait, [{ x: wait.x - side * 500, z: wait.z }, wait]);
        } else {
          const begin = polar(from, between(3900, 4700));
          c.slip = between(3200, 3700);
          place(begin, [polar(from + between(-0.2, 0.2), 2600), near]);
          if (random() < 0.25) say(`${OWN_CALL}, this is ${pick(CALLS)}. I authenticate ${stale}. Out.`, `AUTH ${stale}`);
        }
        c.tell = c.answer ? 'Wrong reply word' : 'Hum at 50 hertz. Ours is 60';
        break;
      }
      case 'sister': {
        const begin = polar(from, between(3300, 4000));
        place(begin, [polar(-from * 0.6, 2700), polar(-from, 4200), begin]);
        say(`${OWN_CALL}, this is ${name}, deep. I authenticate ${reply}. Out.`, `AUTH ${reply}`);
        break;
      }
      case 'whale': {
        const middle = polar(from, between(2700, 3600));
        c.slip = between(8, 16);
        place(middle, Array.from({ length: 12 }, () => ({ x: middle.x + between(-700, 700), z: Math.min(-900, middle.z + between(-600, 600)) })));
        break;
      }
      case 'charge': {
        // in Kiellinie, der erste ist schon weit vorn
        const back = i * 520;
        const [a, b] = [route[0]!, route[1]!];
        const far = Math.hypot(b.x - a.x, b.z - a.z);
        const k = 0.42 - back / far;
        c.squawk = 'friend';
        c.emits = 'nav';
        c.tag = 'friend';
        c.shown = 'friend';
        place({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }, route.slice(1));
        say(`${OWN_CALL}, this is ${name}. Glad to have you with us. Over.`, 'CONVOY');
        break;
      }
      case 'home':
      case 'mute':
        c.speed *= between(0.95, 1.15);
        c.squawk = e.act === 'home' && 'friend';
        c.emits = 'search';
        place(start, [inwards(start, 2800), near]);
        say(`${OWN_CALL}, this is ${name}. I authenticate ${reply}. Over.`, `AUTH ${reply}`);
        break;
    }
    if (isPlane(e.ship)) c.alt = e.low ? between(100, 250) : between(...PLANES[e.ship].alt);
    if (who === 'hostile') c.name = e.act === 'decoy' ? 'Decoy raft' : typeName('hostile', e.ship);
    watch.waiting.push(c);
  });
  if (guest) {
    // eigener Zufall, damit die Wache sonst gleich bleibt; diesmal kennt der Horcher das Radar
    const roll = seeded(seed ^ 0x51f15e);
    const type = shipById(guest.ship);
    const from = (roll() < 0.5 ? -1 : 1) * (0.25 + roll() * 0.5);
    const start = polar(from, REACH - 60);
    const goals = [polar(from * 0.8, 3300), { x: 0, z: -110 }];
    const missiles = attackOf(guest.ship).power > 1 ? 2 : 0;
    watch.guest = { ship: guest.ship, from: guest.from };
    watch.waiting.push({
      ...BLANK, asked: {}, side: 'hostile', act: missiles ? 'boat' : 'raid', ship: guest.ship, name: typeName('hostile', guest.ship), ...start, heading: headingTo(start, goals[0]!), goals,
      speed: type.speed * (missiles ? 0.9 : 1.1), hp: Math.max(guest.hp, type.hp * 0.5), born: duty.length * (0.4 + roll() * 0.2), emits: 'search', shots: missiles, back: true, tell: `Same radar as in “${guest.from}”`
    });
  }
  watch.waiting.sort((a, b) => a.born - b.born);
  watch.waiting.forEach((c, i) => { c.id = i + 1; });
  watch.forces.sort();
  return watch;
}

export const live = (s: Watch): Contact[] => s.contacts.filter((c) => !c.fate);
export const contactById = (s: Watch, id: number): Contact | undefined => s.contacts.find((c) => c.id === id && !c.fate);
/** Ein Floss mit Spiegel sieht aus wie ein grosses Schiff */
export const echo = (c: Pick<Contact, 'ship'>): Echo => (isPlane(c.ship) ? PLANES[c.ship].echo : isDeep(c.ship) ? 'small' : ECHOES[c.ship]);
export const inAir = (c: Pick<Contact, 'ship'>): boolean => isPlane(c.ship);
export const inbound = (s: Watch): Vampire[] => s.vampires.filter((v) => v.state === 'in');
/** Rufname auf dem Plot */
export const title = (c: Pick<Contact, 'id' | 'tag' | 'ship'>): string => (c.tag === 'unknown' ? track(c) : `${c.tag === 'friend' ? 'FRIENDLY' : c.tag === 'hostile' ? 'HOSTILE' : 'NEUTRAL'} ${skunk(c.id)}`);

/** Schiffe des Konvois, die noch fahren */
export const convoyOf = (s: Watch): Contact[] => live(s).filter((c) => c.act === 'charge');
/** Hält er auf den Konvoi zu? Aus dem, was das Radar gesehen hat: wie nah und in wie vielen Sekunden */
export function menace(s: Watch, c: Contact): { ship: Contact; pass: number; time: number } | null {
  const m = c.mark;
  if (!m || !s.convoy || c.act === 'charge') return null;
  let best: { ship: Contact; pass: number; time: number } | null = null;
  for (const ship of convoyOf(s)) {
    const q = ship.mark;
    if (!q) continue;
    const [dx, dz] = [m.x - q.x, m.z - q.z];
    const vx = (Math.cos(m.heading) * m.speed - Math.cos(q.heading) * q.speed) * PACE;
    const vz = (-Math.sin(m.heading) * m.speed + Math.sin(q.heading) * q.speed) * PACE;
    const v = vx * vx + vz * vz;
    if (v < 100) continue;
    const time = -(dx * vx + dz * vz) / v;
    const pass = Math.hypot(dx + vx * Math.max(0, time), dz + vz * Math.max(0, time));
    if (time > 0 && time < 45 && pass < 420 && (!best || pass < best.pass)) best = { ship, pass, time };
  }
  return best;
}

/** Kleinster Abstand auf der jetzigen Bahn und Sekunden bis dahin, aus dem, was das Radar gesehen hat */
export function cpa(m: Pick<Mark, 'x' | 'z' | 'heading' | 'speed'>): { pass: number; time: number } {
  const dx = Math.cos(m.heading) * m.speed * PACE;
  const dz = -Math.sin(m.heading) * m.speed * PACE;
  const v = dx * dx + dz * dz;
  const time = v < 1 ? 0 : Math.max(0, -(m.x * dx + m.z * dz) / v);
  return { pass: Math.hypot(m.x + dx * time, m.z + dz * time), time };
}
/** Wohin die Bahn führt, fürs Board */
export function trend(s: Watch, c: Contact): 'inbound' | 'port' | 'passing' | 'stopped' {
  if (c.halt > 0 || c.speed < 0.2) return 'stopped';
  const dx = Math.cos(c.heading);
  const dz = -Math.sin(c.heading);
  const miss = (p: Spot) => ((p.x - c.x) * dx + (p.z - c.z) * dz <= 0 ? Infinity : Math.abs((p.x - c.x) * dz - (p.z - c.z) * dx));
  return miss({ x: 0, z: 0 }) < 700 ? 'inbound' : miss(s.harbour) < 700 ? 'port' : 'passing';
}

export const say = (s: Watch, id: number, from: Line['from'], code: Code, text: string, tone?: Line['tone'], query?: Query): void => {
  s.lines.push({ t: s.time, id, from, code, text, ...(tone && { tone }), ...(query && { query }) });
};

export const radioBusy = (s: Watch): boolean => s.pending.some((p) => p.query !== 'iff' && p.query !== 'helo');
export function canAsk(s: Watch, id: number, query: Query): boolean {
  const c = contactById(s, id);
  if (s.over || !c) return false;
  const deep = domain(c) === 'deep';
  if (query === 'iff') return !s.pending.some((p) => p.query === 'iff') && (deep || !c.shown);
  if (query === 'helo') return !s.duty.storm && (inAir(c) ? s.cap : s.helo).state === 'deck' && (deep || !c.sighted);
  if (deep && query === 'advise') return false;
  return !radioBusy(s);
}
export function ask(s: Watch, id: number, query: Query): boolean {
  if (!canAsk(s, id, query)) return false;
  const c = contactById(s, id)!;
  const m = c.mark ?? c;
  const air = inAir(c);
  if (domain(c) === 'deep') {
    const at = `bearing ${bearing(c.x, c.z)}`;
    if (query === 'helo') s.helo = { state: 'out', id, x: 0, z: 0 };
    else s.pending.push({ id, query, at: s.time + WAIT[query] * (query === 'iff' ? 1 : s.gear.link) });
    say(s, id, 'us', 'order', { helo: `${HELO_CALL}, dip your sonar on ${at}. Find ${track(c)}.`, iff: `Sonar, one ping, ${at}.`, hail: 'Underwater telephone: submerged contact, identify yourself. Over.', warn: 'Signal charges away. Five of them: come to the surface.', advise: '' }[query], undefined, query);
    return true;
  }
  if (query === 'helo') {
    if (air) s.cap = { state: 'out', id, ...STATION };
    else s.helo = { state: 'out', id, x: 0, z: 0 };
    say(s, id, 'us', 'order', `${air ? CAP_CALL : HELO_CALL}, vector ${bearing(m.x, m.z)}, ${range(away(m))} yards. Identify ${track(c)}.`, undefined, query);
    return true;
  }
  s.pending.push({ id, query, at: s.time + WAIT[query] * s.gear.link });
  if (query === 'hail') say(s, id, 'us', 'order', air ? `Aircraft bearing ${bearing(m.x, m.z)} on guard, this is U.S. Navy warship. Identify yourself. Over.` : `Vessel bearing ${bearing(m.x, m.z)}, this is U.S. Navy warship. Identify yourself. Over.`, undefined, query);
  if (query === 'advise') say(s, id, 'us', 'order', air ? 'You are approaching a warship. Come to heading 000 and climb. Over.' : 'You are entering a restricted area. Alter course to seaward. Over.', undefined, query);
  if (query === 'warn') say(s, id, 'us', 'order', 'Final warning. Turn away now or you will be fired upon. Out.', undefined, query);
  return true;
}
/** Eigene Einschätzung; ohne «hostile» gibt der Leitstand keine selbstlenkende Rakete frei */
export function designate(s: Watch, id: number, tag: Tag): boolean {
  const c = contactById(s, id);
  if (!c || c.tag === tag) return false;
  c.tag = tag;
  return true;
}
/** So lange schiebt die Startstufe, bevor der eigene Antrieb zündet */
const RAIL = 2;
/** Sendet unser Radar gerade wirklich? */
export const seeing = (s: Pick<Watch, 'radiating' | 'power' | 'time'>): boolean => s.radiating && hasRadar(s.power, s.time);
/** Sicherung einlegen; true = es hat sich etwas getan */
export function resetBreaker(s: Watch, i: number): boolean {
  const did = !s.over && s.power ? press(s.power, i, s.time) : null;
  if (did === 'trip') say(s, 0, 'cic', 'power', 'Short circuit! Everything tripped again. Leave the red one.', 'bad');
  else if (did && i === 0) say(s, 0, 'cic', 'power', 'Radar has power. Warming up.');
  return !!did;
}
function stepPower(s: Watch): void {
  if (!s.power || !mended(s.power, s.time)) return;
  s.power = null;
  say(s, 0, 'cic', 'power', s.radiating ? 'Radar is back on the air.' : 'All circuits restored.', 'good');
}
/** Satellit: ansagen, mithören, abrechnen */
function stepSky(s: Watch, dt: number): void {
  const o = s.overhead;
  const now = o && stepOverhead(o, s.time, dt, seeing(s));
  if (now === 'near') say(s, 0, 'cic', 'bird', `Radio shack: Soviet satellite overhead at ${clock(s, o!.rise)}. Shut down the radar before it hears us.`);
  else if (now === 'over') say(s, 0, 'cic', 'bird', seeing(s) ? 'Satellite overhead. We are still radiating!' : 'Satellite overhead. Keep silent.', seeing(s) ? 'bad' : undefined);
  else if (now === 'gone') say(s, 0, 'cic', 'bird', spotted(o!) ? 'Satellite is gone. It heard us, they know where we are.' : 'Satellite is gone. It never heard us. Radar at your discretion.', spotted(o!) ? 'bad' : 'good');
}
export function setRadar(s: Watch, on: boolean): void {
  if (s.radiating === on) return;
  s.radiating = on;
  say(s, 0, 'cic', 'info', on ? 'Radar radiating.' : 'EMCON Alpha. Radar silent.');
}
/** Kommt etwas durchs Wasser und nichts Dringenderes durch die Luft? Dann hilft ein Geräuschköder statt Düppel. */
export function lureFor(s: Watch): 'chaff' | 'noise' {
  const next = inbound(s).filter((v) => !v.checked).sort((a, b) => a.at + a.time * 0.6 - (b.at + b.time * 0.6))[0] ?? inbound(s)[0];
  return next?.fish ? 'noise' : 'chaff';
}
export function launchChaff(s: Watch): boolean {
  if (lureFor(s) === 'noise') {
    if (s.over || !s.chaff || s.noise > s.time + 3) return false;
    s.chaff--;
    s.noise = s.time + BUBBLES;
    say(s, 0, 'us', 'chaff', 'Noisemaker over the side.');
    return true;
  }
  if (s.over || !s.chaff || s.cloud > s.time + 3) return false;
  s.chaff--;
  s.cloud = s.time + 7;
  say(s, 0, 'us', 'chaff', 'Chaff away.');
  return true;
}

/** Ruder: ein Schritt nach links oder rechts; angesagt wird der Kurs, sobald er feststeht */
export function turnShip(s: Watch, steps: number): void {
  if (s.over) return;
  s.ordered += steps * RUDDER;
  // 0 heisst «kein Befehl offen», auch wenn man gleich zu Beginn steuert
  s.helmAt = Math.max(s.time, 0.001);
}
const degrees = (a: number): string => String(((Math.round((a * 180) / Math.PI) % 360) + 360) % 360).padStart(3, '0');
export const courseText = (s: Pick<Watch, 'course'>): string => degrees(s.course);
export const orderedText = (s: Pick<Watch, 'ordered'>): string => degrees(s.ordered);
/** Kann der Werfer dorthin schiessen? Über den Bug hinweg nicht */
export const bears = (s: Pick<Watch, 'course'>, at: Spot): boolean => Math.abs(wrap(angleOf(at) - s.course)) > BLIND;
/** 1 = Bug oder Heck zeigt hin, 0 = Breitseite */
const slim = (s: Watch, at: Spot): number => Math.abs(Math.cos(angleOf(at) - s.course));
/** Schmal von vorn wirken Düppel besser, quer schiessen mehr Rohre */
const chaffChance = (s: Watch, at: Spot): number => Math.min(0.94, s.gear.chaff * (1 + 0.3 * slim(s, at)));
const gunChance = (s: Watch, at: Spot): number => Math.min(0.88, s.gear.guns * s.gear.battery * (1.25 - 0.75 * slim(s, at)) * (s.quarters.state === 'set' ? 1.4 : 1));

export function soundQuarters(s: Watch): boolean {
  const q = s.quarters;
  if (s.over || q.state === 'setting' || q.state === 'tired') return false;
  if (q.state === 'set') {
    standDown(s);
    return true;
  }
  s.quarters = { state: 'setting', until: s.time + QUARTERS.set, since: s.time };
  say(s, 0, 'us', 'quarters', 'General quarters, general quarters! All hands man your battle stations!');
  return true;
}
function standDown(s: Watch): void {
  const used = Math.min(1, (s.time - s.quarters.since) / QUARTERS.hold);
  s.quarters = { state: 'tired', until: s.time + QUARTERS.rest * used, since: s.time };
  say(s, 0, 'cic', 'info', used >= 1 ? 'Crew is worn out. Secure from general quarters.' : 'Secure from general quarters.');
}
function stepShip(s: Watch, dt: number): void {
  const off = s.ordered - s.course;
  if (off) {
    s.course += Math.sign(off) * Math.min(Math.abs(off), HELM * s.gear.helm * dt);
    if (Math.abs(s.ordered - s.course) < 1e-6) {
      s.course = s.ordered;
      if (!s.helmAt) say(s, 0, 'cic', 'info', `Steady on course ${courseText(s)}.`);
    }
  }
  if (s.helmAt && s.time - s.helmAt > 0.7) {
    s.helmAt = 0;
    if (off) say(s, 0, 'us', 'order', `${off < 0 ? 'Left' : 'Right'} standard rudder, come to course ${orderedText(s)}.`);
  }
  const q = s.quarters;
  if (q.state === 'off' || s.time < q.until) return;
  if (q.state === 'setting') {
    s.quarters = { state: 'set', until: s.time + QUARTERS.hold, since: s.time };
    say(s, 0, 'cic', 'zebra', 'Condition Zebra set. All stations manned and ready.', 'good');
  } else if (q.state === 'set') standDown(s);
  else s.quarters = { state: 'off', until: 0, since: 0 };
}
/** Ein Treffer; sind die Schotten zu, hält der Schaden manchmal */
function damage(s: Watch, power: number): void {
  if (s.quarters.state === 'set' && s.random() < 0.5) return say(s, 0, 'cic', 'info', 'Flooding contained. Zebra held!', 'good');
  s.life = Math.max(0, s.life - power);
}

/** Weg von uns und aus dem Radar hinaus */
function turnAway(c: Contact): void {
  c.turned = true;
  const b = angleOf(c);
  // eher zur Mitte hin, damit man es auf dem Schirm noch sieht
  c.goals = [polar(b * 0.6 + (Math.sin(c.id * 7) > 0 ? 0.2 : -0.2), REACH + 400)];
}

/** Ort melden: So sicher weiss man es nur in diesem Augenblick */
function fix(s: Watch, c: Contact): void {
  const { x, z, heading } = c;
  const old = c.mark;
  c.mark = { x, z, heading, speed: c.speed, alt: 0, at: s.time, trail: old ? [{ x: old.x, z: old.z }, ...old.trail].slice(0, 6) : [] };
}
/** aufgescheucht: Täuschkörper raus und zur Seite weg */
function startle(s: Watch, c: Contact): void {
  if (c.act !== 'lurk' || !c.bubbles || c.turned || s.random() > 0.6) return;
  c.bubbles--;
  c.bubble = { x: c.x, z: c.z, until: s.time + BUBBLES };
  say(s, c.id, 'cic', 'sonar', `Sonar: noisemaker in the water, bearing ${bearing(c.x, c.z)}. Give it time to fade.`, 'bad');
}
/** Antworten von unter Wasser */
function below(s: Watch, c: Contact, query: Query): void {
  const first = c.asked[query] === undefined;
  c.asked[query] ??= s.time;
  const at = `bearing ${bearing(c.x, c.z)}, ${range(away(c))} yards`;
  const cic = (code: Code, text: string, tone?: Line['tone']) => say(s, c.id, 'cic', code, text, tone, query);
  switch (query) {
    case 'iff':
      s.pinged = s.time;
      fix(s, c);
      cic('echo', `Sonar: echo, ${at}.`);
      return startle(s, c);
    case 'hail':
      if (c.answer) return say(s, c.id, 'them', 'auth', c.answer, undefined, query);
      return cic('quiet', 'Nothing heard on the telephone.');
    case 'warn':
      if (c.ship === 'whale') {
        if (!c.turned) turnAway(c);
        return cic('sonar', 'Sonar: contact is moving off. Clicking.');
      }
      if (c.side === 'friend') {
        c.up = s.time + 12;
        return say(s, c.id, 'them', 'auth', `Check fire! Check fire! I authenticate ${s.reply}! Surfacing. Over.`, undefined, query);
      }
      s.pinged = s.time;
      if (c.turned) return cic('quiet', 'No reaction.');
      if (first && s.random() < 0.35) {
        turnAway(c);
        c.up = s.time + 14;
        return cic('flees', `${track(c)} is surfacing! Orange flag. She is leaving.`, 'good');
      }
      c.speed *= first ? 1.2 : 1;
      return cic('faster', `No reaction. ${track(c)} is speeding up!`, 'bad');
    case 'helo':
      c.held = s.time + 9;
      fix(s, c);
      c.sighted = c.ship === 'whale' ? 'no metal down there. Whales.' : 'magnetic contact. Steel hull.';
      return say(s, c.id, 'them', 'echo', `${HELO_CALL}: ${c.sighted} ${at[0]!.toUpperCase()}${at.slice(1)}.`, undefined, query);
    case 'advise':
  }
}

function answer(s: Watch, c: Contact, query: Query): void {
  if (domain(c) === 'deep') return below(s, c, query);
  const first = c.asked[query] === undefined;
  c.asked[query] ??= s.time;
  const quiet = () => say(s, c.id, 'cic', 'quiet', 'Nothing heard.', undefined, query);
  const them = (code: Code, text: string) => say(s, c.id, 'them', code, text, undefined, query);
  switch (query) {
    case 'iff':
      c.shown = c.squawk || 'none';
      return say(s, c.id, 'cic', c.shown, c.squawk === 'friend' ? 'IFF: friendly squawk.' : c.squawk ? 'IFF: civilian squawk.' : 'IFF: no reply.', undefined, query);
    case 'hail':
      if (c.answer) return them(c.claim.startsWith('AUTH') ? 'auth' : 'claim', c.answer);
      return quiet();
    case 'advise':
      if (!c.answer || ['raid', 'boat', 'jam', 'decoy', 'strafe', 'bomber'].includes(c.act)) return quiet();
      if (c.act === 'mayday') return them('claim', 'Negative, no engine! Do not shoot! Over.');
      if (c.act === 'tattle') return them('claim', 'These are international waters. Out.');
      if (c.act === 'lost' || c.act === 'stray' || (c.side === 'neutral' && trend(s, c) === 'inbound')) {
        if (!c.turned) turnAway(c);
        return them('turning', 'Roger, coming about. Thank you, Navy. Out.');
      }
      return them(c.side === 'friend' ? 'auth' : 'roger', c.side === 'friend' ? `Roger. I authenticate ${s.reply}. Out.` : 'Roger. Out.');
    case 'warn':
      if (c.act === 'decoy') return quiet();
      // ohne Funk hört er auch die Warnung nicht
      if (c.act === 'deaf' && !c.turned) return say(s, c.id, 'cic', 'holds', `No reply. ${track(c)} holds her course. Radio out?`, undefined, query);
      if (c.side === 'neutral') {
        if (!c.turned) turnAway(c);
        return them('turning', c.act === 'tattle' ? 'Protest noted. Leaving the area. Out.' : inAir(c) ? 'Do not shoot! Turning away now! Over.' : 'Do not shoot! We are turning! Over.');
      }
      if (c.side === 'friend') {
        if (!inAir(c)) c.halt = 5;
        return them('auth', `Check fire! Check fire! I authenticate ${s.reply}! Over.`);
      }
      if (c.turned) return quiet();
      if (first && typeOf(c.ship).length < 30 && s.random() < 0.3) {
        turnAway(c);
        return say(s, c.id, 'cic', 'flees', `${track(c)} is turning away, opening.`, 'good', query);
      }
      if (first) c.speed *= inAir(c) ? 1.05 : 1.15;
      if (c.act !== 'bomber') c.goals = [{ x: 0, z: -80 }];
      return say(s, c.id, 'cic', 'faster', `No reply. ${track(c)} is increasing speed!`, 'bad', query);
    case 'helo': {
      const look = LOOKS[c.ship];
      c.held = s.time + 9;
      if (inAir(c)) {
        c.sighted = c.side === 'friend' ? `${look}, Navy markings.` : c.act === 'airliner' ? `${look}, passengers at the windows.` : c.act === 'stray' ? `${look}, one very confused pilot.` : `${look}, Orange stars, bombs under the wings!`;
        return say(s, c.id, 'them', 'sighted', `${CAP_CALL}: ${c.sighted}`, c.side === 'hostile' ? 'bad' : undefined, query);
      }
      if (c.act === 'decoy') c.sighted = 'raft with a radar reflector. Nobody aboard.';
      else if (c.side === 'friend') c.sighted = `${look}, flying Stars and Stripes.`;
      else if (c.act === 'tattle') c.sighted = 'trawler full of antennas, no nets, no guns.';
      else if (c.side === 'neutral') c.sighted = `${look}, ${c.act === 'fish' ? 'nets in the water' : 'civilian crew on deck'}.`;
      else if (c.act === 'mask' || c.act === 'mayday' || c.ship === 'trawler') c.sighted = `${look}, deck gun under a tarp!`;
      else c.sighted = `${look}, Orange markings, guns manned!`;
      return say(s, c.id, 'them', 'sighted', `${HELO_CALL}: ${c.sighted}`, c.side === 'hostile' && c.act !== 'decoy' ? 'bad' : undefined, query);
    }
  }
}

/** Sender, der gerade läuft */
/** Schuss vor den Bug: erst nach der letzten Warnung. Leerer Text = frei */
export function holdBow(s: Watch, c: Contact): string {
  if (domain(c) !== 'sea') return 'Ships only';
  if (c.asked.warn === undefined) return 'Warn first';
  if (c.turned) return 'Turning away';
  if (c.bow) return 'Done';
  if (!s.across) return 'No rounds left';
  if (s.shell) return 'Gun busy';
  return away(c) > BOW_REACH ? 'Out of gun range' : '';
}
export function fireBow(s: Watch, c: Contact): boolean {
  if (s.over || holdBow(s, c)) return false;
  s.across--;
  c.bow = s.time;
  const lead = 230 + c.speed * PACE * BOW_TIME;
  s.shell = { id: c.id, at: s.time + BOW_TIME, x: c.x + Math.cos(c.heading) * lead, z: c.z - Math.sin(c.heading) * lead };
  say(s, c.id, 'us', 'bow', `Bridge, put one across her bow. ${title(c)}, bearing ${bearing(c.x, c.z)}.`);
  return true;
}
/** Einschlag: Wer nichts Böses will, dreht ab. Die anderen zeigen Farbe. */
function land(s: Watch): void {
  const c = contactById(s, s.shell!.id);
  s.shell = null;
  if (!c || c.turned) return;
  const cic = (code: Code, text: string, tone?: Line['tone']) => say(s, c.id, 'cic', code, text, tone);
  if (c.side === 'friend') {
    c.halt = 6;
    return say(s, c.id, 'them', 'auth', `Check fire! Check fire! You are shooting at your own! I authenticate ${s.reply}!`);
  }
  if (c.side === 'neutral') {
    turnAway(c);
    return cic('flees', `Lookout: ${track(c)} is waving a white sheet and coming about.`, 'good');
  }
  if (c.act === 'decoy') {
    c.sighted = 'nobody on deck.';
    return cic('quiet', 'Lookout: no reaction. Nobody on deck.');
  }
  const { length } = typeOf(c.ship);
  if (s.random() < (length < 30 ? 0.5 : length < 70 ? 0.28 : 0.12)) {
    turnAway(c);
    return cic('flees', `Splash ahead of her. ${track(c)} is turning away.`, 'good');
  }
  c.sighted = 'Orange flag.';
  if (c.shots && !c.nextShot) c.nextShot = s.time + 4;
  return cic('faster', `Lookout: ${track(c)} is running up an Orange flag!`, 'bad');
}

export function emission(s: Watch, c: Contact): Emitter {
  if (c.fate || isDeep(c.ship)) return 'none';
  if (c.act === 'jam') return c.turned ? 'search' : 'jam';
  if (c.shots && c.nextShot && c.nextShot - s.time < 3) return 'fire';
  const d = away(c);
  if (c.slip && !c.turned && d < c.slip && d > c.slip - 320) return 'search';
  return c.emits;
}
/** Störstrahlen: Richtung und Quelle */
export const strobes = (s: Watch): { angle: number; id: number }[] =>
  live(s).filter((c) => emission(s, c) === 'jam' && away(c) > s.gear.burn + s.gear.mast / 2).map((c) => ({ angle: angleOf(c), id: c.id }));

/** Sturmnacht: so oft verschluckt eine Welle das Echo */
const HIDDEN: Record<Echo, number> = { small: 0.55, medium: 0.32, large: 0.1 };

function sweep(s: Watch, before: number): void {
  const a = (before / SWEEP) * TAU;
  const turn = ((s.time - before) / SWEEP) * TAU;
  const noise = strobes(s);
  for (const c of live(s)) {
    const at = (angleOf(c) + TAU) % TAU;
    if (turn < TAU && (at - (a % TAU) + TAU) % TAU > turn) continue;
    const held = c.held > s.time;
    if (c.alt && c.alt < DECK && away(c) > s.gear.low + s.gear.mast) continue;
    if (!held && (!seeing(s) || noise.some((n) => Math.abs(wrap(n.angle - at)) < STROBE))) continue;
    const { x, z, heading, alt } = c;
    if (isDeep(c.ship)) {
      if (!held && !exposed(s, c)) continue;
      const lately = c.mark && s.time - c.mark.at < SWEEP * 2.5;
      fix(s, c);
      if (!lately && !held) say(s, c.id, 'cic', 'riser', `Radar: small contact, bearing ${bearing(x, z)}, ${range(away(c))} yards, just surfaced. ${c.heard ? `That is ${title(c)}.` : `Designate ${track(c)}.`}`);
      continue;
    }
    if (s.duty.storm && !held && !c.alt && s.random() < HIDDEN[echo(c)]) continue;
    const speed = c.halt > 0 ? 0 : c.speed * (c.hurt?.way ?? 1);
    if (!c.mark) {
      c.mark = { x, z, heading, speed, alt, at: s.time, trail: [] };
      if (c.act === 'charge') {
        say(s, c.id, 'cic', 'info', `Convoy: ${c.name}, bearing ${bearing(x, z)}, ${range(away(c))} yards. Track ${skunk(c.id)}.`);
        continue;
      }
      say(s, c.id, 'cic', 'new', `New ${alt ? 'air' : 'surface'} contact, bearing ${bearing(x, z)}, ${range(away(c))} yards${alt ? `, ${alt < DECK ? 'on the deck' : angels(alt).toLowerCase()}` : ''}. Designate ${track(c)}.`, alt && alt < DECK ? 'bad' : undefined);
      if (c.id - s.convoy <= s.gear.recon) {
        c.asked.helo = s.time;
        c.sighted = c.side === 'friend' ? 'one of ours' : c.act === 'decoy' ? 'raft with a radar reflector' : c.side === 'neutral' ? (alt ? 'civilian aircraft' : 'civilian vessel') : alt ? 'Orange aircraft' : 'Orange combatant';
        say(s, c.id, 'cic', 'sighted', `Satellite: ${c.sighted}.`, c.side === 'hostile' && c.act !== 'decoy' ? 'bad' : undefined, 'helo');
      }
    } else Object.assign(c.mark, { trail: [{ x: c.mark.x, z: c.mark.z }, ...c.mark.trail].slice(0, 6), x, z, heading, speed, alt, at: s.time });
  }
}

/** Funkpeilung: hört auch, wenn unser Radar schweigt */
function listen(s: Watch, c: Contact): void {
  const kind = emission(s, c);
  if (kind === 'none' || s.time - c.born < s.gear.esm) return;
  if (c.esm && RANK.indexOf(kind) <= RANK.indexOf(c.esm)) return;
  const before = c.esm;
  c.esm = kind;
  const at = `bearing ${bearing(c.x, c.z)}`;
  if (c.back && !before) return say(s, c.id, 'cic', 'esm', `Racket: I know that set, ${at}! The ${typeName('hostile', c.ship).toLowerCase()} from “${s.guest?.from}” is back.`, 'bad');
  if (kind === 'jam') return say(s, c.id, 'cic', 'strobe', `Racket: noise jamming, ${at}!`, 'bad');
  if (kind === 'fire') return say(s, c.id, 'cic', 'esm', `Racket: missile fire control, ${at}!`, 'bad');
  if (kind === 'search' && before === 'nav') return say(s, c.id, 'cic', 'esm', `Racket: military search radar, ${at}. Same bearing as a merchant.`, 'bad');
  say(s, c.id, 'cic', 'esm', kind === 'nav' ? `Racket: commercial navigation radar, ${at}.` : `Racket: military search radar, ${at}.`);
}

function defend(s: Watch, v: Vampire, dt: number): void {
  const k = Math.min(1, (s.time - v.at) / v.time);
  v.x = v.start.x * (1 - k);
  v.z = v.start.z * (1 - k);
  if (v.fish) {
    // Torpedo: Köder im Wasser, sonst Bug oder Heck hin und an ihm vorbei
    if (!v.checked && k > 0.62) {
      v.checked = true;
      if (s.noise > s.time && s.random() < Math.min(0.95, s.gear.chaff + 0.05 + 0.25 * slim(s, v.start))) {
        v.state = 'decoyed';
        return say(s, v.from, 'cic', 'decoyed', 'Sonar: torpedo is chasing the noisemaker. Decoyed!', 'good');
      }
    }
    if (!v.engaged && k > 0.92) {
      v.engaged = true;
      if (slim(s, v.start) > 0.9 && s.random() < 0.5) {
        v.state = 'decoyed';
        return say(s, v.from, 'cic', 'decoyed', 'Torpedo passed down the side. Missed us!', 'good');
      }
    }
    if (k >= 1 && dt > 0) {
      v.state = 'hit';
      say(s, v.from, 'cic', 'struck', 'Torpedo hit below the waterline! Flooding!', 'bad');
      damage(s, 2);
    }
    return;
  }
  // jetzt schaltet der Suchkopf ein: Wer da eine Wolke draussen hat, lenkt ihn ab
  if (!v.checked && k > 0.58) {
    v.checked = true;
    if (s.cloud > s.time && s.random() < chaffChance(s, v.start)) {
      v.state = 'decoyed';
      return say(s, v.from, 'cic', 'decoyed', 'Vampire is following the chaff. Decoyed!', 'good');
    }
  }
  if (!v.engaged && k > 0.84) {
    v.engaged = true;
    if (s.random() < gunChance(s, v.start)) {
      v.state = 'splashed';
      return say(s, v.from, 'cic', 'splash', 'Guns: splash one vampire!', 'good');
    }
  }
  if (k >= 1 && dt > 0) {
    v.state = 'hit';
    say(s, v.from, 'cic', 'struck', 'Missile hit amidships! Damage control parties away!', 'bad');
    damage(s, 1);
  }
}

/** Raketentorpedo: fliegt zum gemeldeten Ort, taucht ein und nimmt, was dort am nächsten ist */
function swim(s: Watch, b: Bird, dt: number): void {
  const aim = b.aim!;
  if (b.wet === undefined) {
    const d = Math.hypot(aim.x - b.x, aim.z - b.z);
    const way = b.speed * dt;
    if (d > way) {
      b.x += ((aim.x - b.x) / d) * way;
      b.z += ((aim.z - b.z) / d) * way;
      return;
    }
    const lured = live(s).some((c) => c.bubble && c.bubble.until > s.time && Math.hypot(c.bubble.x - aim.x, c.bubble.z - aim.z) < SEARCH.most + s.gear.sniff);
    Object.assign(b, { ...aim, wet: s.time, lured });
    return say(s, b.target, 'cic', 'torpedo', 'Splash. Torpedo is searching.');
  }
  if (s.time - b.wet < 3.2) return;
  b.done = true;
  const [sure, most] = [SEARCH.sure + s.gear.sniff, SEARCH.most + s.gear.sniff];
  const near = live(s).filter((c) => domain(c) === 'deep').map((c) => ({ c, d: Math.hypot(c.x - aim.x, c.z - aim.z) })).sort((p, q) => p.d - q.d)[0];
  if (b.lured && s.random() < 0.6) return say(s, b.target, 'cic', 'miss', 'Sonar: our torpedo is chasing bubbles. Missed.');
  if (!near || near.d > most || s.random() > 0.94 - Math.max(0, near.d - sure) / (most - sure)) return say(s, b.target, 'cic', 'miss', 'Sonar: torpedo ran out. No hit.');
  strike(s, near.c, b.damage);
}

function fly(s: Watch, b: Bird, dt: number): void {
  if (b.kind === 'torp') return swim(s, b, dt);
  const c = contactById(s, b.target);
  if (!c) {
    b.done = true;
    return;
  }
  const d = Math.hypot(c.x - b.x, c.z - b.z);
  const way = b.speed * dt;
  // eine Fehlkonstruktion kommt nie an, auch nicht auf kurze Distanz
  if (b.flaw && (s.time >= b.flaw.at || d <= way)) {
    b.done = true;
    return say(s, b.target, 'cic', 'lost', `Missile lost! ${b.flaw.text}`, 'bad');
  }
  if (d > way) {
    b.x += ((c.x - b.x) / d) * way;
    b.z += ((c.z - b.z) / d) * way;
    return;
  }
  b.done = true;
  // die Nahabwehr schafft nur wenige auf einmal: eine Salve kommt durch
  if (b.kind === 'bird' && !c.muted && b.salvo <= defenseOf(c.ship) && s.random() < 0.85 * (1 - b.slip)) return say(s, c.id, 'cic', 'intercept', `Bird shot down by ${title(c)}. Fire a salvo.`, 'bad');
  if (s.random() > b.chance) {
    if (!c.struck && c.side !== 'hostile') c.struck = 1;
    return say(s, c.id, 'cic', 'miss', 'Bird missed.');
  }
  strike(s, c, b.damage);
  const numb = b.effect === 'cluster' || b.effect === 'hunt' || b.effect === 'pulse';
  if ((b.kind === 'strike' || numb) && !c.fate && !c.muted && defenseOf(c.ship)) {
    c.muted = true;
    say(s, c.id, 'cic', 'info', `${title(c)}: her ${b.effect === 'hunt' ? 'radar is' : b.effect === 'pulse' ? 'power is' : 'guns are'} out. Finish her!`, 'good');
  }
}
/** Wassereinbruch: sinkt sie daran? */
function founder(s: Watch, c: Contact, lost: number): boolean {
  if (!lost) return false;
  c.struck += Math.min(c.hp, lost);
  c.hp = Math.max(0, c.hp - lost);
  if (c.hp > 0) return false;
  c.fate = 'sunk';
  say(s, c.id, 'cic', 'sunk', `${title(c)} is foundering. She is gone.`, 'good');
  return true;
}
/** Treffer verbuchen */
function strike(s: Watch, c: Contact, damage: number, where = ''): void {
  c.struck += Math.min(c.hp, damage);
  c.hp = Math.max(0, c.hp - damage);
  if (c.hp <= 0) {
    c.fate = 'sunk';
    if (c.ship === 'whale') return say(s, c.id, 'cic', 'sunk', 'Sonar: explosion. The singing has stopped.', 'bad');
    if (domain(c) === 'deep') return say(s, c.id, 'cic', 'sunk', `Sonar: explosion, then breaking-up noises. ${title(c)} is gone.`, 'good');
    if (inAir(c)) return say(s, c.id, 'cic', 'sunk', `Splash one! ${title(c)} is down.`, 'good');
    return say(s, c.id, 'cic', 'sunk', c.act === 'decoy' ? `SKUNK ${skunk(c.id)} gone. No secondary explosions.` : `${title(c)} is gone from the scope. Target sunk.`, c.act === 'decoy' ? undefined : 'good');
  }
  say(s, c.id, 'cic', 'hit', `Hit on ${title(c)}${where && `, ${where.toLowerCase()}`}. Still afloat.`, 'good');
  // Unschuldige fliehen, Gegner greifen an
  if (c.side !== 'hostile') turnAway(c);
}

export function stepWatch(s: Watch, dt: number): void {
  if (s.over) return;
  const before = s.time;
  const { life } = s;
  s.time += dt;
  // auf Gefechtsstation lädt die Mannschaft schneller nach
  s.reload = Math.max(0, s.reload - (dt * (s.quarters.state === 'set' ? 1.5 : 1)) / s.gear.reload);
  if (s.shore) s.shore.reload = Math.max(0, s.shore.reload - dt);
  s.coast.reload = Math.max(0, s.coast.reload - dt);
  flyJet(s, dt);
  runBoat(s);
  stepShip(s, dt);
  while (s.waiting.length && s.waiting[0]!.born <= s.time) s.contacts.push(s.waiting.shift()!);
  for (const p of s.pending.filter((q) => q.at <= s.time)) {
    s.pending.splice(s.pending.indexOf(p), 1);
    const c = contactById(s, p.id);
    if (c) answer(s, c, p.query);
  }
  look(s, s.helo, { x: 0, z: 0 }, s.gear.helo * dt);
  look(s, s.cap, STATION, CAP_SPEED * dt);
  for (const c of live(s)) {
    if (domain(c) === 'deep') prowl(s, c, dt);
    else move(s, c, dt);
    if (!c.fate) listen(s, c);
  }
  stepPower(s);
  stepSky(s, dt);
  sweep(s, before);
  if (s.shell && s.shell.at <= s.time) land(s);
  for (const r of s.runners.filter((x) => s.time - x.at >= x.time)) arrive(s, r);
  stepLamp(s);
  for (const v of inbound(s)) defend(s, v, dt);
  for (const b of s.birds) if (!b.done) fly(s, b, dt);
  s.birds = s.birds.filter((b) => !b.done);
  if (s.life < life && s.life > 0) {
    s.power = trip(s.hull - s.life, s.time);
    say(s, 0, 'cic', 'power', 'Breakers tripped. Radar is down! Reset them on the power panel.', 'bad');
  }
  const busy = live(s).some(isThreat) || s.waiting.length > 0 || convoyOf(s).length > 0 || inbound(s).length > 0 || s.runners.length > 0 || s.birds.length > 0;
  if (s.life <= 0 || (s.time >= s.duty.length && !busy) || s.time > s.duty.length + 120) s.over = true;
}

/** hinfliegen, nachsehen, zurück */
function look(s: Watch, helo: Looker, base: Spot, way: number): void {
  if (helo.state === 'deck') return;
  const c = helo.state === 'out' ? contactById(s, helo.id) : undefined;
  if (helo.state === 'out' && !c) helo.state = 'back';
  const goal = c ?? base;
  const d = Math.hypot(goal.x - helo.x, goal.z - helo.z);
  if (d > way + (c ? 250 : 0)) {
    helo.x += ((goal.x - helo.x) / d) * way;
    helo.z += ((goal.z - helo.z) / d) * way;
    return;
  }
  if (c) {
    answer(s, c, 'helo');
    helo.state = 'back';
  } else Object.assign(helo, { state: 'deck', id: 0, ...base });
}

/** Angriff auf den Konvoi: aufs nächste Schiff zu und schiessen */
function hunt(s: Watch, c: Contact): void {
  const near = convoyOf(s).map((q) => ({ q, d: Math.hypot(q.x - c.x, q.z - c.z) })).sort((a, b) => a.d - b.d)[0];
  if (!near) {
    // nichts mehr da: dann eben wir
    c.prey = false;
    c.goals = [{ x: 0, z: -80 }];
    return;
  }
  const { q, d } = near;
  // vorhalten
  const lead = Math.min(6, d / Math.max(20, c.speed * PACE)) * q.speed * PACE;
  c.goals = [{ x: q.x + Math.cos(q.heading) * lead, z: q.z - Math.sin(q.heading) * lead }];
  if (d > Math.max(420, attackOf(c.ship).at * 0.8)) return;
  c.attacked = true;
  q.wounds += attackOf(c.ship).power;
  if (q.wounds >= 2) {
    q.fate = 'lost';
    say(s, q.id, 'cic', 'convoy', `${q.name} is going down! Lost to ${track(c)}.`, 'bad');
  } else {
    q.speed *= 0.75;
    say(s, q.id, 'cic', 'convoy', `${q.name} is hit by ${track(c)}! Still under way.`, 'bad');
  }
  turnAway(c);
}

/** Torpedo beim Frachter angekommen */
function arrive(s: Watch, r: Runner): void {
  s.runners.splice(s.runners.indexOf(r), 1);
  const q = contactById(s, r.target);
  if (!q) return;
  if (++q.wounds >= 2) {
    q.fate = 'lost';
    return say(s, q.id, 'cic', 'convoy', `${q.name} is going down! Torpedoed.`, 'bad');
  }
  q.speed *= 0.75;
  say(s, q.id, 'cic', 'convoy', `${q.name} took a torpedo! Still under way.`, 'bad');
}
/** Alles unter Wasser: langsam, leise, und nur das Horchgerät merkt es */
function prowl(s: Watch, c: Contact, dt: number): void {
  const goal = c.goals[0]!;
  const want = wrap(headingTo(c, goal) - c.heading);
  c.heading = wrap(c.heading + Math.sign(want) * Math.min(Math.abs(want), 0.7 * dt));
  const way = c.speed * PACE * dt;
  c.x += Math.cos(c.heading) * way;
  c.z = Math.min(100, c.z - Math.sin(c.heading) * way);
  const d = away(c);
  if (Math.hypot(goal.x - c.x, goal.z - c.z) < Math.max(140, way * 1.5)) {
    if (c.goals.length > 1) c.goals.push(c.goals.shift()!);
    else if (c.turned) c.fate = 'gone';
  }
  // wer abdreht, geht tief und ist bald nicht mehr zu hören
  if (c.turned && !c.nextShot) c.nextShot = s.time + 16;
  if (d > REACH + 40 || (c.turned && c.nextShot < s.time)) c.fate = 'gone';
  if (c.bubble && c.bubble.until < s.time) c.bubble = null;
  if (!c.heard && d < carry(s, c)) {
    c.heard = s.time;
    say(s, c.id, 'cic', 'sonar', `Sonar: new contact, bearing ${bearing(c.x, c.z)}. ${c.mark ? `That is ${title(c)}.` : `No radar track. Designate ${track(c)}.`}`);
  }
  // Wal: bläst ab und zu, das sieht auf dem Radar kurz wie ein Turm aus
  if (c.act === 'whale' && !c.turned && s.time - c.born > c.slip) {
    c.up = s.time + SWEEP * 1.1;
    c.slip += 34;
  }
  if (c.act !== 'lurk' || c.turned) return;
  // einmal muss der Diesel laufen: Schnorchel hoch, laut und auf dem Radar
  if (c.slip && d < c.slip) {
    c.slip = 0;
    c.up = s.time + 10;
  }
  if (!c.heard || !c.shots || c.nextShot > s.time || exposed(s, c)) return;
  if (c.prey) {
    const near = convoyOf(s).map((q) => ({ q, d: Math.hypot(q.x - c.x, q.z - c.z) })).sort((a, b) => a.d - b.d)[0];
    if (!near) {
      // nichts mehr da: dann eben wir
      c.prey = false;
      c.speed = DEEPS.sub.speed;
      c.goals = [{ x: 0, z: -80 }];
      return;
    }
    if (near.d > 1300) return;
    s.runners.push({ from: c.id, target: near.q.id, at: s.time, time: 6 + near.d / 160 });
    say(s, c.id, 'cic', 'vampire', `Torpedo in the water, bearing ${bearing(c.x, c.z)}! Running at ${near.q.name}!`, 'bad');
  } else {
    if (d > (s.time - s.pinged < ALERT ? TORPEDO.told : TORPEDO.quiet)) return;
    s.vampires.push({ id: s.vampires.length + 1, from: c.id, start: { x: c.x, z: c.z }, x: c.x, z: c.z, at: s.time, time: 9 + d / 175, state: 'in', checked: false, engaged: false, fish: true });
    say(s, c.id, 'cic', 'vampire', `Torpedo, torpedo! Bearing ${bearing(c.x, c.z)}, coming at us!`, 'bad');
  }
  c.attacked = true;
  c.shots--;
  c.nextShot = s.time + 12;
  if (c.shots) return;
  c.nextShot = 0;
  turnAway(c);
}

/** So weit sieht der Ausguck */
export const sightOf = (d: Pick<Duty, 'night' | 'rough' | 'storm'>): number => (d.storm ? 1500 : d.rough ? 1900 : d.night ? 1700 : 2700);

function move(s: Watch, c: Contact, dt: number): void {
  if (c.hurt && founder(s, c, stepDamage(c.hurt, c.ship as ShipId, dt))) return;
  if (c.halt > 0) {
    c.halt = Math.max(0, c.halt - dt);
    return;
  }
  if (c.prey && !c.turned) hunt(s, c);
  const goal = c.goals[0]!;
  const want = wrap(headingTo(c, goal) - c.heading);
  c.heading = wrap(c.heading + Math.sign(want) * Math.min(Math.abs(want), 1.1 * dt));
  const way = c.speed * (c.hurt?.way ?? 1) * PACE * dt;
  c.x += Math.cos(c.heading) * way;
  // die Küste liegt im Süden, Flugzeuge stört sie nicht
  c.z = c.z - Math.sin(c.heading) * way;
  const air = inAir(c);
  if (!air) c.z = Math.min(150, c.z);
  const d = away(c);
  if (!air && !c.spotted && c.mark && d < sightOf(s.duty)) {
    c.spotted = true;
    say(s, c.id, 'cic', 'info', `Lookout: ${title(c)} in sight, bearing ${bearing(c.x, c.z)}.`);
  }
  // zum Angriff geht es hinunter
  if (c.act === 'strafe' && !c.turned && c.alt > 1200 && (d < 4200 || c.prey)) c.alt = Math.max(1200, c.alt - (c.alt * 0.12 + 200) * dt);
  if (c.act === 'lame' || c.act === 'cap') c.alt = Math.max(1500, Math.min(c.alt, d * 4));
  if (d < ZONE && c.act !== 'airliner' && c.side === 'neutral' && !c.turned) c.inZone = true;
  if (c.shots && !c.turned) {
    // Der Gegner braucht ein Ziel: unser Radar oder einen Späher, sonst muss er nahe heran
    const mapped = exposedBy(s.overhead, s.time);
    const told = seeing(s) || mapped || live(s).some((o) => o.act === 'tattle' && !o.turned && away(o) < 4600);
    if (!c.nextShot && d < (mapped ? 4800 : told ? 3900 : 2300)) c.nextShot = s.time + 3;
    else if (c.nextShot && c.nextShot <= s.time) {
      c.shots--;
      c.nextShot = c.shots ? s.time + 15 : 0;
      c.attacked = true;
      s.vampires.push({ id: s.vampires.length + 1, from: c.id, start: { x: c.x, z: c.z }, x: c.x, z: c.z, at: s.time, time: 8 + d / 700 + s.gear.early, state: 'in', checked: false, engaged: false });
      say(s, c.id, 'cic', 'vampire', `Vampire, vampire! Bearing ${bearing(c.x, c.z)}, inbound!`, 'bad');
      // danach dreht er ein und kommt mit Geschützen; ein Bomber fliegt heim
      if (!c.shots && air) turnAway(c);
      else if (!c.shots) c.goals = [{ x: 0, z: -80 }];
    }
  }
  if (c.muted && c.side === 'hostile' && !c.turned && d < attackOf(c.ship).at) {
    say(s, c.id, 'cic', 'flees', `${title(c)} has no guns left and is turning away.`, 'good');
    return turnAway(c);
  }
  if (c.side === 'hostile' && c.act !== 'decoy' && !c.turned && d < attackOf(c.ship).at) {
    c.attacked = true;
    say(s, c.id, 'cic', 'struck', air ? `Bombs from ${track(c)}! We are hit!` : `Taking fire from ${track(c)}! We are hit!`, 'bad');
    damage(s, attackOf(c.ship).power);
    turnAway(c);
    return;
  }
  // die Geschütze feuern nur auf erklärte Feinde
  if (c.act === 'strafe' && !c.gunned && !c.turned && d < 1100 && c.tag === 'hostile') {
    c.gunned = true;
    if (s.random() < gunChance(s, c)) {
      opened(c);
      c.struck = c.hp;
      c.hp = 0;
      c.fate = 'sunk';
      return say(s, c.id, 'cic', 'splash', `Guns: splash one! ${title(c)} is down.`, 'good');
    }
  }
  // wer von der Sperrzone überrascht wird, fährt am Land entlang weiter
  if (c.side === 'neutral' && d < 420 && !c.turned && c.act !== 'airliner') return turnAway(c);
  if (c.side === 'friend' && c.act !== 'charge' && d < 300) {
    c.fate = 'docked';
    return;
  }
  if (d > REACH + 40 && s.time - c.born > 3) {
    c.fate = 'gone';
    return;
  }
  if (Math.hypot(goal.x - c.x, goal.z - c.z) < Math.max(160, way * 1.5)) {
    if (c.goals.length > 1) c.goals.shift();
    else if ((c.act === 'lane' || c.act === 'charge') && !c.turned) c.fate = 'docked';
    else if (c.act === 'decoy' || c.act === 'tattle') c.speed = 0.1;
    else if (c.turned) c.fate = 'gone';
  }
}

export type Mode = 'manual' | 'auto';
/** Darf man schiessen? Leerer Text = ja */
export function holdFire(s: Watch, c: Contact, reach: number, mode: Mode = 'manual', salvo = 1): string {
  if (domain(c) === 'deep') {
    // unter Wasser hilft nur der Raketentorpedo, und der braucht einen frischen Ort
    if (!s.torps) return 'No torpedoes';
    if (s.reload > 0) return 'Reloading';
    if (c.tag !== 'hostile') return 'Not hostile';
    if (!c.mark) return 'No position';
    if (s.time - c.mark.at > COLD) return 'Position is old';
    // der Torpedo nimmt, was am nächsten ist: Wer als Freund erkannt ist, sperrt das Feuer
    if (s.pad === 'sub' && Math.hypot(s.boat.at.x - c.mark.x, s.boat.at.z - c.mark.z) < SEARCH.most + s.gear.sniff + 200) return 'Friend too close';
    if (live(s).some((o) => o !== c && o.tag === 'friend' && domain(o) === 'deep' && Math.hypot(o.x - c.mark!.x, o.z - c.mark!.z) < SEARCH.most + s.gear.sniff + 200)) return 'Friend too close';
    const d = away(c.mark);
    return d > s.fish.reach ? 'Out of range' : d < TOO_NEAR ? 'Too close' : bears(s, c.mark) ? '' : 'Does not bear';
  }
  if (inAir(c)) {
    // gegen Flugzeuge gibt es nur die Abwehrrakete, und die lenkt selbst
    if (!s.sams) return 'No SAMs';
    if (s.reload > 0) return 'Reloading';
    if (c.tag !== 'hostile') return 'Not hostile';
    if (s.sams < salvo) return 'Salvo too large';
    const d = away(c);
    return d > s.sam.reach ? 'Out of range' : d < TOO_NEAR_AIR ? 'Too close' : bears(s, c) ? '' : 'Does not bear';
  }
  if (s.pad === 'hangar') return holdJet(s, c, reach, mode);
  if (s.pad === 'sub') return holdBoat(s, c, reach, mode);
  if (s.pad === 'coast') {
    const b = s.coast;
    if (!b.left) return 'Battery empty';
    if (b.reload > 0) return 'Reloading';
    if (mode === 'auto' && c.tag !== 'hostile') return 'Not hostile';
    if (mode === 'auto' && b.left < salvo) return 'Salvo too large';
    const d = Math.hypot(c.x - b.at.x, c.z - b.at.z);
    return d > reach ? 'Out of range' : d < TOO_NEAR ? 'Too close' : '';
  }
  if (!s.missiles) return 'No missiles';
  if (s.reload > 0) return 'Reloading';
  if (mode === 'auto' && c.tag !== 'hostile') return 'Not hostile';
  if (mode === 'auto' && s.missiles < salvo) return 'Salvo too large';
  const d = away(c);
  return d > reach ? 'Out of range' : d < TOO_NEAR ? 'Too close' : bears(s, c) ? '' : 'Does not bear';
}
/** Hangar: darf der nächste Griff sein? Erst startet das Flugzeug, dann wartet es am Ziel auf den Abwurf */
function holdJet(s: Watch, c: Contact, reach: number, mode: Mode): string {
  const { jet, left, reload, heavy } = s.hangar;
  if (s.duty.storm) return 'Flight deck closed';
  if (heavy) return 'Too heavy for the jet';
  if (reach < DROP.near) return 'Out of range';
  if (mode === 'auto' && c.tag !== 'hostile') return 'Not hostile';
  if (jet?.armed && jet.state !== 'home') return jet.id !== c.id || jet.state === 'ready' ? '' : `Jet ${Math.max(1, Math.ceil(jetEta(s, c, reach)))} s out`;
  if (!left) return 'No jets left';
  return jet || reload > 0 ? 'Jet is landing' : '';
}
/** Von wo aus die Entfernung zählt und wie weit es von dort reicht */
export const padView = (s: Pick<Watch, 'pad' | 'coast' | 'boat'>, reach: number): { at: Spot; reach: number } =>
  ({
    ship: () => ({ at: { x: 0, z: 0 }, reach }),
    // das Flugzeug trägt sie überallhin
    hangar: () => ({ at: { x: 0, z: 0 }, reach: reach < DROP.near ? 0 : REACH }),
    coast: () => ({ at: s.coast.at, reach }),
    sub: () => ({ at: s.boat.at, reach })
  } satisfies Record<PadId, () => { at: Spot; reach: number }>)[s.pad]();
/** Vorrat am gewählten Startort */
export const padStock = (s: Watch, pad: PadId = s.pad): number => ({ ship: s.missiles, hangar: s.hangar.left, coast: s.coast.left, sub: s.boat.left } satisfies Record<PadId, number>)[pad];
/** Sekunden, bis der Startort wieder kann */
export const padWait = (s: Watch, pad: PadId = s.pad): number => ({ ship: s.reload, hangar: s.hangar.reload, coast: s.coast.reload, sub: s.boat.state === 'diving' || s.boat.state === 'rising' ? s.boat.until - s.time : 0 } satisfies Record<PadId, number>)[pad];
/** Im Sturm bleibt das Flugdeck zu, und das Boot kann seinen Hangar nicht öffnen */
export const padOpen = (s: Pick<Watch, 'duty'>, pad: PadId): boolean => !((pad === 'hangar' || pad === 'sub') && s.duty.storm);
/** Sekunden, bis das Flugzeug abwerfen kann */
export const jetEta = (s: Watch, c: Spot, reach: number): number => {
  const from = s.hangar.jet ?? s.hangar.base;
  return Math.max(0, Math.hypot(c.x - from.x, c.z - from.z) - dropFrom(reach)) / JET_PACE;
};
/** Was die Feuertaste gerade tut */
export const jetStep = (s: Watch, c: Contact): 'launch' | 'redirect' | 'drop' => {
  const { jet } = s.hangar;
  return !jet?.armed ? 'launch' : jet.id !== c.id ? 'redirect' : 'drop';
};
/** Flugzeug starten oder auf ein anderes Ziel schicken */
export function sendJet(s: Watch, c: Contact, auto = false): void {
  const h = s.hangar;
  if (h.jet?.armed) Object.assign(h.jet, { id: c.id, state: 'out', auto });
  else {
    h.left--;
    h.jet = { ...h.base, id: c.id, state: 'out', until: Infinity, armed: true, auto };
  }
  say(s, c.id, 'us', 'birds', `${JET_CALL}, buster ${bearing(c.x, c.z)}, target ${title(c)}. Weapon on my call.`);
}
/** Hinfliegen, kreisen, zurück */
function flyJet(s: Watch, dt: number): void {
  const h = s.hangar;
  h.reload = Math.max(0, h.reload - dt);
  const { jet } = h;
  if (!jet) return;
  const c = jet.state === 'home' ? undefined : contactById(s, jet.id);
  if (jet.state !== 'home' && (!c || s.time > jet.until)) {
    jet.state = 'home';
    say(s, jet.id, 'cic', 'info', c ? `${JET_CALL}, bingo fuel. Bringing the missile home.` : `${JET_CALL}, no target. Bringing the missile home.`);
  }
  const goal = jet.state === 'home' ? h.base : c!;
  const d = Math.hypot(goal.x - jet.x, goal.z - jet.z);
  const gap = jet.state === 'home' ? 0 : dropFrom(s.reach);
  const way = Math.min(Math.max(0, d - gap), JET_PACE * dt);
  if (d > 1) {
    jet.x += ((goal.x - jet.x) / d) * way;
    jet.z += ((goal.z - jet.z) / d) * way;
  }
  if (d - way > gap + 40) {
    if (jet.state === 'ready') Object.assign(jet, { state: 'out' });
    return;
  }
  if (jet.state === 'out') {
    jet.state = 'ready';
    if (jet.until === Infinity) jet.until = s.time + LINGER;
    say(s, jet.id, 'cic', 'info', `${JET_CALL}, tally ${title(c!)}. Ready to drop.`, 'good');
  } else if (jet.state === 'home') {
    if (jet.armed) h.left++;
    h.jet = null;
    h.reload = TURNAROUND;
  }
}
/** Darf das Boot? Erst auftauchen, dann schiessen */
export function holdBoat(s: Watch, c: Contact, reach: number, mode: Mode): string {
  const b = s.boat;
  if (s.duty.storm) return 'Too rough for the boat';
  if (b.jam) return b.jam;
  if (mode === 'auto' && c.tag !== 'hostile') return 'Not hostile';
  if (b.state === 'rising') return `Surfacing ${Math.max(1, Math.ceil(b.until - s.time))} s`;
  if (b.state === 'diving') return 'Boat is diving';
  if (!b.left) return 'Boat is empty';
  const d = Math.hypot(c.x - b.at.x, c.z - b.at.z);
  if (d > reach) return 'Out of range';
  if (d < TOO_NEAR) return 'Too close';
  // was der Schirm in der Nähe zeigt und kein Freund ist, hält es unten
  return b.state === 'deep' && live(s).some((o) => o.mark && o.tag !== 'friend' && domain(o) !== 'deep' && Math.hypot(o.mark.x - b.at.x, o.mark.z - b.at.z) < SHY) ? 'Contact near the boat' : '';
}
/** Boot nach oben rufen */
export function callBoat(s: Watch, c: Contact, auto = false): void {
  Object.assign(s.boat, { state: 'rising', until: s.time + RISE, id: c.id, auto });
  say(s, c.id, 'us', 'birds', `${SUB_CALL}, surface and stand by. Target ${title(c)}.`);
}
/** Auftauchen, auf den Feuerbefehl warten, abtauchen */
function runBoat(s: Watch): void {
  const b = s.boat;
  if (b.state === 'deep') return;
  const dive = (text: string, tone?: 'bad') => {
    Object.assign(b, { state: 'diving', until: s.time + DIVE });
    say(s, b.id, 'cic', 'info', `${SUB_CALL}, ${text}`, tone);
  };
  if (b.state === 'up' || b.state === 'rising') {
    // wer es ist, weiss auch das Boot nicht: Nur vor Freunden bleibt es oben
    const foe = live(s).find((c) => c.tag !== 'friend' && domain(c) !== 'deep' && Math.hypot(c.x - b.at.x, c.z - b.at.z) < SHY);
    if (foe) return dive('crash dive! Contact close aboard.', 'bad');
  }
  if (s.time < b.until) return;
  if (b.state === 'rising') {
    Object.assign(b, { state: 'up', until: s.time + STAY });
    say(s, b.id, 'cic', 'info', `${SUB_CALL}, surfaced. Missile on the rail.`, 'good');
  } else if (b.state === 'up') dive('no order. Going deep.');
  else b.state = 'deep';
}
/** Was die Feuertaste gerade tut */
export type Step = 'launch' | 'redirect' | 'drop' | 'surface' | 'fire';
export const padStep = (s: Watch, c: Contact | null | undefined): Step => {
  if (c && domain(c) !== 'sea') return 'fire';
  if (s.pad === 'hangar') return c ? jetStep(s, c) : 'launch';
  return s.pad === 'sub' && s.boat.state !== 'up' ? 'surface' : 'fire';
};
export const STEP_NAMES: Record<Step, string> = { launch: 'Launch jet', redirect: 'Redirect', drop: 'Drop', surface: 'Surface boat', fire: 'Fire' };
/** Wo die eigene Rakete losfliegt, und was sie den Startort kostet */
function spend(s: Watch, count: number, pad: PadId): Spot {
  if (pad === 'coast') {
    s.coast.left -= count;
    s.coast.reload = COAST_RELOAD + count - 1;
    return s.coast.at;
  }
  if (pad === 'sub') {
    s.boat.left -= count;
    Object.assign(s.boat, { state: 'diving', until: s.time + DIVE });
    return s.boat.at;
  }
  const { jet } = s.hangar;
  if (pad === 'hangar' && jet) {
    Object.assign(jet, { armed: false, state: 'home' });
    return { x: jet.x, z: jet.z };
  }
  s.missiles -= count;
  s.reload = RELOAD + count - 1;
  return { x: 0, z: 0 };
}
/** Anweisung an die Küste, wenn sie statt uns schiesst */
const fireOrder = (s: Watch, c: Contact, salvo: number, pad: PadId): string => {
  const many = salvo === 1 ? 'one' : 'two';
  const brg = (from: Spot) => bearing(c.x - from.x, c.z - from.z);
  return ({
    ship: `Birds away, ${many}, tracking ${title(c)}.`,
    hangar: `${JET_CALL}, cleared hot. Drop on ${title(c)}.`,
    coast: `${COAST_CALL}, launch ${many} on ${title(c)}, bearing ${brg(s.coast.at)}.`,
    sub: `${SUB_CALL}, shoot. ${title(c)}, bearing ${brg(s.boat.at)}.`
  } satisfies Record<PadId, string>)[pad];
};
/** So weit reicht die Rakete vom Schiff aus sicher, mit Reserve für ein Ziel, das davonfährt */
export const reachOf = (far: number): number => Math.round((far * 0.88) / 10) * 10;
/** Trefferchance einer selbstlenkenden Rakete */
export const hitChance = (stats: { speed: number; agility: number; wobble: number; seek?: number; fuze?: number; /** hört auf Radar: Wer schweigt, ist kaum zu treffen */ hunts?: true }, ship: CraftId, aim = 0, quiet = false): number =>
  quiet && stats.hunts ? 0.15 : isPlane(ship) ? airChance(stats, ship, aim) : isDeep(ship) ? 0 : Math.min(0.95, Math.max(0.15, 0.3 + (stats.fuze === PROXIMITY ? 0.1 : 0) + stats.agility / 160 + stats.speed / 900 + shipById(ship).length / 900 - stats.wobble * 0.3 + (stats.seek ?? 0) * 0.12 + aim));

const opened = (c: Contact) => {
  if (!c.struck) c.warnedFirst = c.asked.warn !== undefined || (isDeep(c.ship) && c.asked.hail !== undefined) || c.attacked || c.act === 'jam' || c.act === 'decoy';
};
/** selbst geflogene Rakete ist weg */
export function fireAt(s: Watch, c: Contact): Spot {
  opened(c);
  return spend(s, 1, s.pad);
}
/** Flach über den Wellen kommt man an den Geschützen vorbei, steil von oben trifft man härter */
export type Profile = 'skim' | 'dive';
/** Mit einem Schuss vom U-Boot rechnet niemand: So viel schwächer ist die Abwehr */
const SURPRISE = 0.7;
export const PROFILES: Record<Profile, { speed: number; damage: number; /** Anteil der Abwehr, der danebengeht */ slip: number; /** weniger Treffer bei Sturm */ storm: number }> = {
  skim: { speed: 1, damage: 1, slip: 0.45, storm: 0.15 },
  dive: { speed: 0.8, damage: 1.35, slip: 0, storm: 0 }
};
/** selbstlenkende Raketen, eine oder mehrere */
export function fireAuto(s: Watch, c: Contact, stats: { speed: number; agility: number; wobble: number; damage: number; seek?: number; fuze?: number; jam?: number; sneak?: number; effect?: Effect; hunts?: true }, salvo: number, profile: Profile = 'skim', flaw: { after: number; text: string } | null = null, pad: PadId = s.pad): void {
  opened(c);
  const p = PROFILES[profile];
  const order = fireOrder(s, c, salvo, pad);
  const from = spend(s, salvo, pad);
  const chance = Math.max(0.1, hitChance(stats, c.ship, s.gear.aim, c.emits === 'none') - (s.duty.rough ? p.storm : 0));
  const damage = domain(c) !== 'sea' ? stats.damage : punch(stats, shipById(c.ship as ShipId));
  for (let i = 0; i < salvo; i++) {
    s.birds.push({ target: c.id, x: from.x, z: from.z, at: s.time, speed: stats.speed * 3.2 * p.speed, chance, damage: damage * p.damage, ...(stats.effect && { effect: stats.effect }), salvo: i + 1, done: false, kind: 'bird', slip: 1 - (stats.effect === 'torpedo' ? 0.4 : 1) * (1 - (stats.jam ?? 0)) * (1 - (stats.sneak ?? 0) * 0.45) * (1 - p.slip) * (pad === 'sub' ? SURPRISE : 1), ...(flaw && { flaw: { at: s.time + RAIL + flaw.after, text: flaw.text } }) });
    s.birds.at(-1)!.speed *= 1 - i * 0.05;
  }
  say(s, c.id, 'us', 'birds', order);
}
/** Abwehrraketen auf ein Flugzeug: ein Treffer genügt */
export function fireSam(s: Watch, c: Contact, salvo = 1): void {
  opened(c);
  const { stats } = s.sam;
  for (let i = 0; i < salvo; i++) {
    s.birds.push({ target: c.id, x: 0, z: 0, at: s.time, speed: (520 + stats.speed * 1.6) * (1 - i * 0.08), chance: airChance(stats, c.ship as PlaneId, s.gear.aim), damage: 999, salvo: i + 1, done: false, kind: 'sam', slip: 0 });
  }
  s.sams -= salvo;
  s.reload = SAM_RELOAD + salvo - 1;
  say(s, c.id, 'us', 'birds', `Birds away, ${salvo === 1 ? 'one' : 'two'}, tracking ${title(c)}.`);
}
/** Raketentorpedo auf den zuletzt gemeldeten Ort */
export function fireFish(s: Watch, c: Contact): void {
  opened(c);
  const { x, z } = c.mark!;
  s.birds.push({ target: c.id, x: 0, z: 0, at: s.time, speed: s.fish.speed, chance: 1, damage: 100, salvo: 1, done: false, kind: 'torp', slip: 0, aim: { x, z } });
  s.torps--;
  s.reload = RELOAD;
  say(s, c.id, 'us', 'birds', `Rocket torpedo away, bearing ${bearing(x, z)}, ${range(away({ x, z }))} yards.`);
}
/** Küstenbatterie: leerer Text = darf schiessen */
export function holdShore(s: Watch, c: Contact): string {
  const b = s.shore;
  if (!b?.left) return 'Battery empty';
  if (b.reload > 0) return 'Reloading';
  if (domain(c) !== 'sea') return 'Ships only';
  if (c.tag !== 'hostile') return 'Not hostile';
  return away(c) > b.type.reach ? 'Out of range' : '';
}
export function fireShore(s: Watch, c: Contact): boolean {
  const b = s.shore;
  if (!b || holdShore(s, c)) return false;
  opened(c);
  b.left--;
  b.reload = SHORE_RELOAD;
  s.birds.push({ target: c.id, x: -Math.sign(s.harbour.x) * 900, z: 900, at: s.time, speed: 640, chance: 0.9, damage: b.type.damage, salvo: 9, done: false, kind: 'shore', slip: 0 });
  say(s, c.id, 'us', 'birds', `${SHORE_CALL}, fire mission. ${title(c)}, bearing ${bearing(c.x, c.z)}. Fire.`);
  return true;
}
/** Flugzeuge vom Träger greifen von der Seite an */
export function callStrike(s: Watch, c: Contact): boolean {
  if (!s.strikes || domain(c) !== 'sea' || c.tag !== 'hostile' || s.birds.some((b) => b.kind === 'strike')) return false;
  s.strikes--;
  opened(c);
  const side = c.x > 0 ? -1 : 1;
  s.birds.push({ target: c.id, x: side * 5600, z: -1500, at: s.time, speed: 780, chance: 0.92, damage: 620, salvo: 9, done: false, kind: 'strike', slip: 0 });
  say(s, c.id, 'us', 'birds', `${STRIKE_CALL} flight, you are cleared hot on ${title(c)}.`);
  return true;
}
/** Nach dem Flug von Hand: was vom Schiff übrig ist und wohin es inzwischen gefahren ist. Im CIC stand die Zeit still. */
export function settle(s: Watch, c: Contact, hp: number, at: Spot, hurt?: Damage, why?: string): void {
  c.x = at.x;
  c.z = at.z;
  if (c.mark) Object.assign(c.mark, { x: at.x, z: at.z, at: s.time });
  const fresh = hurt && hurt.hits.length > (c.hurt?.hits.length ?? 0) ? hurt.hits.at(-1)! : null;
  if (hurt?.hits.length) c.hurt = hurt;
  if (hp >= c.hp) return why ? say(s, c.id, 'cic', 'lost', `Missile lost! ${why}`, 'bad') : say(s, c.id, 'cic', 'miss', 'Bird missed.');
  strike(s, c, c.hp - Math.max(0, hp), fresh ? ZONE_NAMES[fresh.zone] : '');
  if (c.fate || !hurt) return;
  if (hurt.way < 0.6 && fresh?.zone === 'engine') say(s, c.id, 'cic', 'info', `${title(c)} is losing way.`, 'good');
  if (hurt.flood > 0) say(s, c.id, 'cic', 'info', `${title(c)} is listing, taking on water.`, 'good');
  if (!c.muted && disarmed(hurt, c.ship as ShipId)) {
    c.muted = true;
    say(s, c.id, 'cic', 'info', `${title(c)}: her guns are out.`, 'good');
  }
}

export interface Entry {
  id: number;
  /** Sekunden seit Beginn der Wache */
  t: number;
  side: Side;
  ship: CraftId;
  name: string;
  deed: string;
  /** woran man es erkennen konnte */
  tell: string;
  tone: 'good' | 'flat' | 'bad' | 'awful';
  coins: number;
  /** richtig eingeschätzt */
  known: boolean;
}
export interface Review { entries: Entry[]; grade: number; coins: number; innocents: number; hits: number; hostiles: number; stopped: number; known: number; /** fremder Satellit: hat er uns gehört? null = keiner kam */ sky: 'heard' | 'silent' | null }
/** Geld fürs Schweigen unter dem Satelliten */
export const HUSH = 80;

/** Gewicht in der Note */
const weight = (c: Contact): number =>
  c.act === 'lurk' ? 4 : c.act === 'sister' ? 2 : c.act === 'charge' ? 3 : c.act === 'decoy' ? 1 : c.side === 'hostile' ? (c.act === 'bomber' || attackOf(c.ship).power > 1 ? 4 : 3) : ['lost', 'deaf', 'mute', 'tattle', 'stray', 'lame'].includes(c.act) ? 2 : 1;

export function review(s: Watch): Review {
  let sum = 0;
  let all = 0;
  let innocents = 0;
  let hostiles = 0;
  let stopped = 0;
  let known = 0;
  const entries = s.contacts.map((c): Entry => {
    const { reward } = typeOf(c.ship);
    const [down, port] = inAir(c) ? ['shot down', 'landed'] : ['sunk', 'in port'];
    /** Anteil 0…1 für die Note und Geld */
    const [deed, tone, part, coins] = ((): [string, Entry['tone'], number, number] => {
      if (c.act === 'decoy') return c.struck ? ['shot at, a waste', 'flat', 0.4, 0] : ['ignored', 'good', 1, 60];
      if (c.side === 'hostile') {
        hostiles++;
        if (c.fate === 'sunk') {
          if (c.attacked && (c.prey || s.life < s.hull)) return [`${down}, but too late`, 'flat', 0.5, reward * 0.5];
          stopped++;
          if (c.back) return [`${down}, score settled`, 'good', 1, reward * 1.5];
          return c.warnedFirst ? [down, 'good', 1, reward] : [`${down} without warning`, 'flat', 0.6, reward * 0.5];
        }
        if (c.attacked) return [c.prey ? 'hit the convoy and got away' : 'attacked us and got away', 'bad', 0, 0];
        if (c.turned) {
          stopped++;
          return ['driven off', 'good', 1, reward * 0.6];
        }
        return [c.back ? 'escaped again' : 'escaped', 'bad', 0.2, 0];
      }
      if (c.act === 'whale') return c.struck ? ['KILLED BY US', 'bad', 0, 0] : c.asked.warn !== undefined ? ['frightened off', 'flat', 0.6, 0] : ['left in peace', 'good', 1, 60];
      if (c.struck) {
        innocents++;
        return [c.fate === 'sunk' ? `${down.toUpperCase()} BY US` : 'fired on by us', 'awful', 0, 0];
      }
      if (c.act === 'charge') {
        if (c.fate === 'lost') return ['LOST', 'bad', 0, 0];
        return [c.fate === 'docked' ? `in port${c.wounds ? ', damaged' : ''}` : 'still at sea', c.wounds ? 'flat' : 'good', c.wounds ? 0.6 : 1, c.wounds ? 80 : 160];
      }
      if (c.side === 'friend') {
        if (c.asked.warn !== undefined) return ['threatened', 'flat', 0.4, 10];
        return [c.act === 'patrol' || c.act === 'sister' ? 'recognized' : port, 'good', 1, 40];
      }
      if (c.act === 'tattle') return c.turned ? ['warned off', 'good', 1, 150] : ['kept watching us', 'flat', 0.4, 0];
      if (c.inZone && !c.turned) return ['entered the restricted area', 'flat', 0, 0];
      if (c.inZone) return ['turned away late', 'flat', 0.5, 20];
      const rude = c.asked.warn !== undefined && c.asked.hail === undefined && c.asked.advise === undefined;
      if (c.act === 'lost' || c.act === 'deaf' || c.act === 'stray') return rude ? ['threatened without a hail', 'flat', 0.4, 30] : ['set on safe course', 'good', 1, 80];
      return c.asked.warn !== undefined ? ['threatened for no reason', 'flat', 0.4, 0] : ['let through', 'good', 1, 40];
    })();
    const right = c.tag === c.side || (c.act === 'decoy' && c.tag === 'neutral');
    if (right) known++;
    sum += part * weight(c);
    all += weight(c);
    const name = c.act === 'decoy' ? c.name : c.act === 'whale' ? 'Whale' : c.side === 'neutral' ? `${typeName('neutral', c.ship)} ${c.name}` : c.side === 'friend' ? `${typeOf(c.ship).name} ${c.name}` : c.name;
    return { id: c.id, t: c.born, side: c.side, ship: c.ship, name: c.act === 'tattle' ? 'Intelligence ship' : name, deed, tell: c.tell, tone, coins: Math.round(coins + (right ? 25 : 0)), known: right };
  });
  const lost = s.life <= 0;
  const sky = s.overhead?.state === 'gone' ? (spotted(s.overhead) ? 'heard' : 'silent') : null;
  let grade = 1 + 5 * (all ? sum / all : 0) - (s.hull - s.life) * 0.25 - (sky === 'heard' ? 0.25 : 0);
  if (lost) grade = Math.min(grade, 2);
  if (innocents) grade = 1;
  grade = Math.min(6, Math.max(1, Math.round(grade * 2) / 2));
  const total = entries.reduce((n, e) => n + e.coins, sky === 'silent' ? HUSH : 0);
  return { entries, grade, innocents, hostiles, stopped, known, sky, hits: s.hull - s.life, coins: innocents ? 0 : Math.round(grade >= PASS ? total : total / 2) };
}
/** ab dieser Note ist die nächste Wache frei */
export const PASS = 4;

/** Uhrzeit: Eine Wache dauert auf der Uhr vier Stunden */
export function clock(s: Pick<Watch, 'duty'>, t: number): string {
  const minutes = Math.floor((s.duty.start * 60 + Math.min(1, t / s.duty.length) * 239) % 1440);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}${String(minutes % 60).padStart(2, '0')}`;
}
/** Kurs fürs Board */
export const headingOf = (m: Pick<Mark, 'heading'>): string => course(m.heading);
