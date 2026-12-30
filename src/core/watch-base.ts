/** Wache: Grössen, Datenformen und kleine Rechnungen, auf denen alle Teile aufbauen */
import type { Damage } from './damage.ts';
import type { Act, CraftId, Duty, Side } from './duties.ts';
import type { Overhead } from './overhead.ts';
import type { Boat, Coastal, Hangar, PadId } from './pads.ts';
import type { Effect } from './parts.ts';
import { type Interceptor, isPlane, PLANES } from './planes.ts';
import { hasRadar, type Power } from './power.ts';
import type { Battery } from './refit.ts';
import { shipById, type ShipId } from './ships.ts';
import { DEEPS, type Fish, isDeep } from './sonar.ts';
import { course, knots, skunk } from './units.ts';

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
export const TAU = Math.PI * 2;
export type Query = 'iff' | 'hail' | 'advise' | 'warn' | 'helo';
/** Sekunden bis zur Antwort; der Hubschrauber braucht so lange, wie der Weg ist */
export const WAIT: Record<Exclude<Query, 'helo'>, number> = { iff: 1, hail: 2.4, advise: 2.2, warn: 2 };
/** Eigene Einschätzung eines Kontakts */
export type Tag = 'unknown' | 'friend' | 'neutral' | 'hostile';
/** Was die Funkpeilung hört, vom Harmlosen zum Gefährlichen */
export type Emitter = 'none' | 'nav' | 'search' | 'fire' | 'jam';
export const EMITTER_NAMES: Record<Emitter, string> = { none: 'SILENT', nav: 'MERCHANT', search: 'MILITARY', fire: 'FIRE CTRL', jam: 'JAMMER' };
export const RANK: readonly Emitter[] = ['none', 'nav', 'search', 'fire', 'jam'];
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
export const typeOf = (id: CraftId): { name: string; length: number; speed: number; hp: number; reward: number } => (isPlane(id) ? PLANES[id] : isDeep(id) ? DEEPS[id] : shipById(id));
/** ab hier greift es uns an und wie stark; 0 = nie aus der Nähe */
export const attackOf = (id: CraftId): { at: number; power: number } => (isPlane(id) ? { at: PLANES[id].at, power: 1 } : isDeep(id) ? { at: 0, power: id === 'sub' ? 2 : 0 } : ATTACK[id]);
export const defenseOf = (id: CraftId): number => (isPlane(id) || isDeep(id) ? 0 : POINT_DEFENSE[id]);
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
export const HELM = (12 * Math.PI) / 180;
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
export const STATION: Spot = { x: -900, z: 1500 };
export const CAP_SPEED = 1100;
export const STRIKE_CALL = 'HAMMER';
export const SHORE_CALL = 'STONEWALL';
export const TRADE: Partial<Record<ShipId, string>> = { dinghy: 'small craft', speedboat: 'motor launch', trawler: 'fishing vessel', freighter: 'motor vessel' };
/** was der Hubschrauber aus der Nähe sieht */
export const LOOKS: Record<CraftId, string> = {
  sub: 'submarine', whale: 'whale',
  attack: 'single-seat jet', bomber: 'four-engine bomber', fighter: 'twin-tail fighter', airliner: 'four-engine airliner', prop: 'single-engine light plane',
  dinghy: 'open skiff', speedboat: 'motor boat', trawler: 'trawler', patrol: 'patrol boat', corvette: 'corvette', frigate: 'frigate', cruiser: 'heavy cruiser', carrier: 'aircraft carrier', battleship: 'battleship', freighter: 'cargo ship', raft: 'raft' };
export const typeName = (side: Side, craft: CraftId): string => {
  const trade = side === 'neutral' && !isPlane(craft) && !isDeep(craft) && TRADE[craft];
  return trade ? trade[0]!.toUpperCase() + trade.slice(1) : typeOf(craft).name;
};
/** unbekannt heisst ein Schiff SKUNK, ein Flugzeug BOGEY, ein Geräusch unter Wasser SIERRA */
export const track = (c: Pick<Contact, 'id' | 'ship'>): string => `${{ air: 'BOGEY', sea: 'SKUNK', deep: 'SIERRA' }[domain(c)]} ${skunk(c.id)}`;
/** Fahrt in Knoten, bei Flugzeugen auf ihr Tempo umgerechnet */
export const speedOf = (c: Pick<Contact, 'ship'>, speed: number): number => (isPlane(c.ship) ? Math.round((PLANES[c.ship].kts * speed) / PLANES[c.ship].speed / 10) * 10 : knots(speed));
export const away = (c: Spot): number => Math.hypot(c.x, c.z);
/** wo es sich bewegt: Ein U-Boot bleibt «deep», auch wenn es kurz auftaucht */
export const domain = (c: Pick<Contact, 'ship'>): 'sea' | 'air' | 'deep' => (isPlane(c.ship) ? 'air' : isDeep(c.ship) ? 'deep' : 'sea');
export const angleOf = (c: Spot): number => Math.atan2(c.x, -c.z);
export const headingTo = (from: Spot, to: Spot) => Math.atan2(-(to.z - from.z), to.x - from.x);
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Peilung 0 = Norden, rechtsherum in rad */
export const polar = (angle: number, distance: number): Spot => ({ x: Math.sin(angle) * distance, z: -Math.cos(angle) * distance });
const SIDES: Record<Act, Side> = {
  raid: 'hostile', mask: 'hostile', spy: 'hostile', creep: 'hostile', boat: 'hostile', jam: 'hostile', mayday: 'hostile', decoy: 'hostile', strafe: 'hostile', bomber: 'hostile', lurk: 'hostile',
  lane: 'neutral', fish: 'neutral', lost: 'neutral', deaf: 'neutral', tattle: 'neutral', airliner: 'neutral', stray: 'neutral', whale: 'neutral',
  patrol: 'friend', home: 'friend', mute: 'friend', charge: 'friend', cap: 'friend', lame: 'friend', sister: 'friend'
};
export const sideOf = (act: Act): Side => SIDES[act];
export const isSlow = (act: Act) => ['fish', 'lane', 'mask', 'creep', 'patrol', 'decoy', 'tattle', 'jam', 'airliner', 'stray', 'bomber', 'lurk', 'sister', 'whale'].includes(act);
/** Dieser Gegner kann uns noch gefährlich werden */
export const isThreat = (c: Contact) => c.side === 'hostile' && c.act !== 'decoy' && !c.turned;
/** So viele Warnschüsse hat das Geschütz frei, so weit reicht es und so lange fliegt die Granate */
export const ACROSS = 4;
export const BOW_REACH = 3600;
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
/** Sendet unser Radar gerade wirklich? */
export const seeing = (s: Pick<Watch, 'radiating' | 'power' | 'time'>): boolean => s.radiating && hasRadar(s.power, s.time);
const degrees = (a: number): string => String(((Math.round((a * 180) / Math.PI) % 360) + 360) % 360).padStart(3, '0');
export const courseText = (s: Pick<Watch, 'course'>): string => degrees(s.course);
export const orderedText = (s: Pick<Watch, 'ordered'>): string => degrees(s.ordered);
/** Kann der Werfer dorthin schiessen? Über den Bug hinweg nicht */
export const bears = (s: Pick<Watch, 'course'>, at: Spot): boolean => Math.abs(wrap(angleOf(at) - s.course)) > BLIND;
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
export const HIDDEN: Record<Echo, number> = { small: 0.55, medium: 0.32, large: 0.1 };
/** So weit sieht der Ausguck */
export const sightOf = (d: Pick<Duty, 'night' | 'rough' | 'storm'>): number => (d.storm ? 1500 : d.rough ? 1900 : d.night ? 1700 : 2700);
/** So weit reicht die Rakete vom Schiff aus sicher, mit Reserve für ein Ziel, das davonfährt */
export const reachOf = (far: number): number => Math.round((far * 0.88) / 10) * 10;
/** ab dieser Note ist die nächste Wache frei */
export const PASS = 4;
/** Uhrzeit: Eine Wache dauert auf der Uhr vier Stunden */
export function clock(s: Pick<Watch, 'duty'>, t: number): string {
  const minutes = Math.floor((s.duty.start * 60 + Math.min(1, t / s.duty.length) * 239) % 1440);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}${String(minutes % 60).padStart(2, '0')}`;
}
/** Kurs fürs Board */
export const headingOf = (m: Pick<Mark, 'heading'>): string => course(m.heading);
