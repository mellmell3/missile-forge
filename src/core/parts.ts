/** Raketenteile. Alles erfunden, nur Spielwerte. */

/** Fach im Regal der Werkstatt */
import type { Bait } from './lures.ts';
import type { RegionId } from './regions.ts';

export type Shelf = 'nose' | 'body' | 'wings' | 'engine' | 'stage';
export const SHELVES: readonly Shelf[] = ['nose', 'body', 'wings', 'engine', 'stage'];
/** dieselben Fächer beim Bau einer Trägerrakete */
export const SPACE_NAMES: Record<Shelf, string> = { nose: 'Payload', body: 'Tanks', wings: 'Extras', engine: 'Engines', stage: 'Staging' };
export const SHELF_NAMES: Record<Shelf, string> = { nose: 'Warhead', body: 'Airframe', wings: 'Fins', engine: 'Propulsion', stage: 'Staging' };

/** Teile, die hintereinander stecken */
export type SectionId =
  | 'nose-1' | 'nose-2' | 'nose-3' | 'nose-4' | 'nose-5' | 'nose-6' | 'nose-7' | 'nose-8' | 'nose-9' | 'nose-10' | 'nose-11' | 'nose-12' | 'nose-13' | 'nose-14'
  | 'body-1' | 'body-2' | 'body-3' | 'body-4' | 'body-5' | 'body-6' | 'charge-1' | 'charge-2' | 'charge-3' | 'brain-1' | 'ballast-1'
  | 'seek-1' | 'seek-2' | 'seek-3' | 'seek-4' | 'seek-5' | 'jam-1'
  | 'engine-1' | 'engine-2' | 'engine-3' | 'engine-4' | 'engine-5' | 'engine-6' | 'engine-7' | 'engine-8' | 'engine-9'
  | 'engine-11' | 'body-7' | 'body-8' | 'joint-1' | 'bus-1' | 'bus-2'
  | 'sat-8' | 'unit-1' | 'unit-2' | 'unit-3' | 'unit-4' | 'unit-5' | 'unit-6' | 'unit-7' | 'unit-8'
  | 'split-1' | 'split-2' | 'truss-1' | 'truss-2' | 'tail-1' | 'shield-1' | 'gyro-1' | 'engine-10' | 'mount-2' | 'mount-3' | 'mount-4'
  | 'sat-1' | 'sat-2' | 'sat-3' | 'sat-4' | 'sat-5' | 'sat-6' | 'sat-7' | 'cap-1' | 'moon-1' | 'tank-1' | 'tank-2' | 'tank-3' | 'comp-1' | 'ring-1' | 'bell-1' | 'bell-2' | 'bell-3' | 'bell-4' | 'bell-5'
  | 'cone-1' | 'tank-4' | 'can-1' | 'can-2' | 'bell-6' | 'bell-7' | 'ring-2' | 'truss-3' | 'gyro-2'
  | 'cap-2' | 'tow-1' | 'chute-1' | 'heat-1' | 'retro-1';
/** Rettungsteile rund um die bemannte Kapsel: Fluchtturm, Schirm, Hitzeschild, Bremsraketen */
export type Rescue = 'tower' | 'chute' | 'shield' | 'retro';
/** Was eine Spitze ausser Sprengen kann: Panzer durchschlagen, viele kleine Ladungen streuen, auf Radar zufliegen, Elektronik lahmlegen */
export type Effect = 'pierce' | 'cluster' | 'hunt' | 'pulse' | 'torpedo';
export const EFFECT_NAMES: Record<Effect, string> = { pierce: 'Armor piercing', cluster: 'Bomblets', hunt: 'Radar hunter', pulse: 'Blackout', torpedo: 'Torpedo' };
/** Teile, die im Kreis aussen am Rumpf sitzen: fin = bewegliche Ruder, wing = feste Flügel, boost = Zusatzraketen, pod = Abwurftanks,
 * arm = trägt einen eigenen Stapel, line und strut = Leitung und Strebe, die man an einen solchen Träger legt, rcs = kleine Lenkdüsen */
export type FinId = 'fin-1' | 'fin-2' | 'fin-3' | 'fin-4' | 'fin-5' | 'fin-6' | 'spin-1' | 'wing-1' | 'wing-2' | 'wing-3' | 'wing-4' | 'wing-5' | 'wing-6' | 'boost-1' | 'boost-2' | 'pod-1' | 'strap-1' | 'strap-2' | 'vane-1' | 'brake-1' | 'arm-1' | 'arm-2' | 'line-1' | 'strut-1' | 'rcs-1' | 'boost-3' | 'vane-2' | 'strap-3' | 'arm-3' | 'arm-4' | 'sun-1' | 'sun-2' | 'dish-1' | 'leg-1';
export type PartId = SectionId | FinId;

/** Material: Alu ist normal, Stahl hält mehr Flak aus, Carbon ist leicht und heikel, Titan beides ein wenig, Tarnhaut sieht das Radar spät */
export type Metal = 'steel' | 'titan' | 'carbon' | 'stealth';
export const METALS: Record<Metal, { name: string; price: number; /** Gewicht der Hülle */ mass: number; /** Schaden durch Flak */ soft: number; /** wird erst später gesehen, 0…1 */ sneak?: number }> = {
  steel: { name: 'Steel', price: 400, mass: 1.35, soft: 0.72 },
  titan: { name: 'Titanium', price: 900, mass: 0.86, soft: 0.84 },
  carbon: { name: 'Carbon', price: 1200, mass: 0.68, soft: 1.3 },
  stealth: { name: 'Stealth Skin', price: 3600, mass: 1.05, soft: 1.05, sneak: 1 }
};
/** Lacke; 0 = ab Werk */
export const COLORS: readonly { name: string; hex: number }[] = [
  { name: 'Bare', hex: 0 }, { name: 'White', hex: 0xb9bcb8 }, { name: 'Sand', hex: 0x9a8560 }, { name: 'Olive', hex: 0x4e5838 },
  { name: 'Navy', hex: 0x2c4560 }, { name: 'Red', hex: 0x86281e }, { name: 'Orange', hex: 0xb5611c }, { name: 'Black', hex: 0x1d2023 }
];
/** Muster; 0 = keines */
export const WRAPS: readonly string[] = ['Plain', 'Camouflage', 'Bands', 'Checker'];

/** Anpassungen an einem Teil. Fehlt etwas, gilt der Normalzustand; so bleiben Baupläne vergleichbar. */
export interface Trim {
  /** Schritte: Tanks und Ladungen je 10 cm länger, Flossen je 12 % Spannweite */
  readonly size?: number;
  readonly metal?: Metal;
  readonly color?: number;
  readonly wrap?: number;
  /** Tank: so viele Viertel fehlen */
  readonly fill?: number;
  /** Antrieb: so viele Zehntel gedrosselt; brennt dafür länger */
  readonly limit?: number;
  /** Kranz: Anzahl rundherum, wenn anders als üblich */
  readonly count?: number;
  /** um die Längsachse gedreht, in Grad */
  readonly turn?: number;
  /** Rumpfteil verkehrt herum eingebaut; ein Antrieb schiebt dann rückwärts */
  readonly flip?: number;
  /** Seitenträger: Treibstoffleitung zum Rumpf */
  readonly feed?: number;
  /** Seitenträger: mit Streben abgestützt */
  readonly brace?: number;
  /** Satellit: Solarflügel, 0 = klein … 2 = gross; länger im Dienst, aber schwerer */
  readonly cells?: number;
  /** eigener Satellit: hohe Bahn statt tiefer */
  readonly high?: number;
  /** Trennring: so nah am Ziel fällt die Stufe ab, auch wenn noch Treibstoff da ist (Nummer in DROPS); Mehrfachträger: lässt die Köpfe los (Nummer + 1) */
  readonly drop?: number;
  /** Zündfolge von Hand: in diesem Schritt zündet der Antrieb oder der Seitenstapel, in diesem löst sich der Trennring; 10 = nie, siehe staging.ts */
  readonly go?: number;
  readonly cut?: number;
  /** Spitze: Zünder (Nummer in FUZES) */
  readonly fuze?: number;
  /** Suchkopf: wohin er am Schiff zielt (Nummer in AIMS) */
  readonly aim?: number;
  /** zweite Farbe des Musters, 0 = passend zur ersten */
  readonly tint?: number;
  /** Aufschrift auf dem Rumpf (Nummer in DECALS) und die Nummer der Rakete */
  readonly decal?: number;
  readonly serial?: number;
}
/** Meter bis zum Ziel; 0 = erst wenn die Stufe leer ist */
export const DROPS: readonly number[] = [0, 457, 914, 1372, 1829];
export const FUZES = ['Contact', 'Delay', 'Proximity'] as const;
/** verzögert geht tief hinein, aber durch kleine Boote hindurch; auf Abstand trifft leichter, aber nur mit Splittern */
export const DELAY = 1;
export const PROXIMITY = 2;
export const AIMS = ['Center', 'Waterline', 'Engine', 'Bridge'] as const;
/** Wärme zieht zur Maschine, Radar sieht nur den Rumpf; wer ein Bild hat, kann wählen */
const AIMS_OF: Partial<Record<PartId, readonly number[]>> = { 'seek-1': [0, 2], 'seek-2': [0, 1], 'seek-3': [0, 1, 2, 3], 'seek-4': [0, 1, 2, 3] };
export const aimsOf = (id: PartId): readonly number[] => AIMS_OF[id] ?? [];
export const DECALS = ['None', 'Number', 'Kills', 'Star', 'Navy', 'Spade', 'Bolt'] as const;
/** Gewicht je Stufe Solarflügel in kg */
export const CELL_MASS = 160;
/** Symmetrie: so viele Teile rundherum */
export const RINGS: readonly number[] = [1, 2, 3, 4, 6];
export const TURN_STEP = 15;
/** mit Umschalt */
export const TURN_FINE = 5;
export const SPAN_STEP = 0.12;
export const LENGTH_STEP = 0.1;

interface Common {
  shelf: Shelf; name: string; price: number; /** Gewicht leer in kg */ mass: number; drag: number;
  /** kleinster und grösster Schritt für size */
  steps?: readonly [number, number];
  /** kommt in Tagesaufträgen nicht vor */
  extra?: true;
  /** Beute: gibt es nicht zu kaufen, nur vom Flaggschiff dieses Seegebiets; price ist dann ohne Bedeutung */
  loot?: RegionId;
  /** Teil einer Trägerrakete: Modell 1:10, Gewicht, Schub und Treibstoff in echten Kilogramm und Newton; drag = cw · Fläche in m² */
  space?: true;
  /** liegt in beiden Regalen */
  both?: true;
  fuel?: number;
  thrust?: Thrust;
}
/** Schub am Meer und im Vakuum in N, isp im Vakuum in s; thin = so viel wiegt sein Treibstoff im gleichen Tank */
export interface Thrust { sea: number; vac: number; isp: number; thin?: number }
export interface SectionPart extends Common {
  id: SectionId;
  kind: 'nose' | 'tank' | 'charge' | 'brain' | 'ballast' | 'seek' | 'jam' | 'engine' | 'split' | 'frame' | 'tail' | 'shield' | 'gyro' | 'mount' | 'bus' | 'rescue' | 'cargo';
  /** Länge in Metern */
  length: number;
  damage?: number;
  effect?: Effect;
  /** Reichweite, die der Treibstoff etwa bringt */
  range?: number;
  /** Tempo, das der Antrieb einer leichten Rakete gibt */
  power?: number;
  /** Antrieb: Reichweite mal so viel */
  thrift?: number;
  /** Antrieb schwenkt, Kreisel dreht: lenkt mit */
  turn?: number;
  /** Gitterstück, Gelenk oder dünner Tank: so viel Kraft hält es quer aus, in N */
  hold?: number;
  /** Staustrahler: zündet erst, wenn sie schon so schnell ist, in m/s */
  rush?: number;
  /** heikler Treibstoff: geht hoch, wenn ein brennender Antrieb direkt anliegt */
  cooks?: true;
  /** Gelenk: lenkt nur mit, wenn vorne und hinten etwas daran hängt */
  bends?: true;
  /** Antrieb mit eigenem Treibstoff: braucht keinen Tank und teilt nicht */
  solid?: true;
  /** offener Trennring: Die obere Stufe zündet, ohne zu warten */
  hot?: true;
  /** Halter: so viele Antriebe sitzen dahinter; Mehrfachträger: so viele Köpfe davor */
  count?: number;
  /** Sucher: lenkt selbst mit, 0…1, und ab welcher Entfernung in m */
  seek?: number;
  /** womit Schiffe diesen Suchkopf täuschen */
  bait?: Bait;
  lock?: number;
  /** Störsender: Anteil der Flak, der danebengeht */
  jam?: number;
  /** Spitze: ab welchem Flugzeug sie mitfliegt */
  jet?: 1 | 2 | 3 | 4;
  /** Satellit: Bahnhöhe in km, in die er gehört; far = so weit hinaus soll die Bahn reichen */
  orbit?: number;
  /** Mensch an Bord: Die Nutzlast soll wieder herunter */
  crew?: true;
  rescue?: Rescue;
  /** Fluchtturm und Bremsraketen: Impuls in N·s */
  kick?: number;
  /** Gerät für den eigenen Satelliten: so viel Strom braucht es, und es leistet dasselbe wie dieser fertige */
  watts?: number;
  like?: 'sat-2' | 'sat-3' | 'sat-4' | 'sat-5' | 'sat-6' | 'sat-7';
  /** Batterie: so viel Strom reicht über die Nacht */
  store?: number;
  /** Gasdüsen: so viele Wachen länger auf der Bahn */
  stay?: number;
  /** Schirm: cw · Fläche offen, in m² */
  cloth?: number;
  far?: number;
}
export interface FinPart extends Common {
  id: FinId;
  kind: 'fin' | 'wing' | 'boost' | 'pod' | 'brake' | 'arm' | 'line' | 'strut' | 'rcs' | 'panel' | 'dish' | 'leg';
  /** Solarflügel: Strom, alle zusammen */
  watts?: number;
  /** Träger: so viel Kraft hält er quer aus, in N */
  hold?: number;
  /** Flosse: reisst ab, sobald sie schneller ist, in m/s */
  rips?: number;
  /** Drallraketen: Die Rakete dreht sich um sich selbst, schiefer Schub hebt sich auf */
  spins?: true;
  /** Träger: lässt seinen Stapel los, wenn er leer ist */
  drops?: true;
  /** üblich so viele rundherum */
  count?: number;
  /** Zusatzrakete: Tempo dazu, solange sie brennt */
  power?: number;
  /** Zusatzrakete oder Abwurftank: so weit, dann fällt sie ab */
  range?: number;
  /** Platz am Rumpf vor und hinter der Mitte in Metern */
  reach: readonly [number, number];
  /** Auftrieb: zieht den Druckpunkt zu sich */
  lift: number;
  /** Kraft der Ruder, 0 = fest */
  turn: number;
  /** lange Flügel tragen weiter: Anteil mehr Reichweite */
  glide?: number;
  /** Bremsklappen: offen nehmen sie so viel vom Tempo weg, 0…1 */
  brake?: number;
}
export type Part = SectionPart | FinPart;

export const PARTS: readonly Part[] = [
  { id: 'nose-1', shelf: 'nose', kind: 'nose', name: 'Stub', price: 0, mass: 45, drag: 0.5, length: 0.56, damage: 60 },
  { id: 'nose-2', shelf: 'nose', kind: 'nose', name: 'Wedge', price: 250, mass: 75, drag: 0.3, length: 1.12, damage: 110, jet: 2 },
  { id: 'nose-3', shelf: 'nose', kind: 'nose', name: 'Hammer', price: 900, mass: 150, drag: 0.6, length: 0.92, damage: 240, jet: 3 },
  { id: 'nose-4', shelf: 'nose', kind: 'nose', name: 'Titan', price: 2400, mass: 260, drag: 0.7, length: 1.24, damage: 400, jet: 4 },
  { id: 'nose-5', shelf: 'nose', kind: 'nose', name: 'Needle', price: 500, mass: 55, drag: 0.2, length: 1.5, damage: 80, jet: 2 },
  { id: 'nose-6', shelf: 'nose', kind: 'nose', name: 'Chisel', price: 1600, mass: 205, drag: 0.5, length: 1.3, damage: 320, jet: 3, effect: 'pierce' },
  { id: 'nose-7', shelf: 'nose', kind: 'nose', name: 'Tandem', price: 4200, mass: 210, drag: 0.42, length: 1.42, damage: 470, jet: 3, effect: 'pierce' },
  { id: 'nose-8', shelf: 'nose', kind: 'nose', name: 'Dagger', price: 6000, mass: 105, drag: 0.18, length: 1.26, damage: 390, jet: 2 },
  { id: 'nose-9', shelf: 'nose', kind: 'nose', name: 'Moth', price: 1200, mass: 85, drag: 0.3, length: 1.2, damage: 95, jet: 2, effect: 'hunt', seek: 0.6, lock: 4200 },
  { id: 'nose-10', shelf: 'nose', kind: 'nose', name: 'Scatter', price: 1500, mass: 165, drag: 0.45, length: 1.28, damage: 150, jet: 3, effect: 'cluster' },
  { id: 'nose-11', shelf: 'nose', kind: 'nose', name: 'Static', price: 5200, mass: 90, drag: 0.32, length: 1.1, damage: 0, jet: 2, effect: 'pulse' },
  { id: 'nose-12', shelf: 'nose', kind: 'nose', name: 'Barracuda', price: 2600, mass: 235, drag: 0.46, length: 1.62, damage: 230, jet: 3, effect: 'torpedo' },
  { id: 'nose-13', shelf: 'nose', kind: 'nose', name: 'Wolf Tooth', price: 1, loot: 'ocean', mass: 140, drag: 0.36, length: 1.2, damage: 255, jet: 2, effect: 'pierce' },
  { id: 'body-1', shelf: 'body', kind: 'tank', name: 'Tank S', price: 0, mass: 20, drag: 0.03, length: 0.9, fuel: 40, range: 580, steps: [0, 5] },
  { id: 'body-2', shelf: 'body', kind: 'tank', name: 'Tank M', price: 200, mass: 32, drag: 0.05, length: 1.5, fuel: 80, range: 1300, steps: [0, 7] },
  { id: 'body-3', shelf: 'body', kind: 'tank', name: 'Tank L', price: 800, mass: 45, drag: 0.07, length: 2.3, fuel: 135, range: 2360, steps: [0, 7] },
  { id: 'body-4', shelf: 'body', kind: 'tank', name: 'Carbon Tank', price: 2400, mass: 18, drag: 0.04, length: 1.5, fuel: 90, range: 1900, steps: [0, 7] },
  { id: 'body-5', shelf: 'body', kind: 'tank', name: 'Smuggler', price: 1, loot: 'home', mass: 30, drag: 0.04, length: 1, fuel: 62, range: 1010, steps: [0, 5] },
  { id: 'charge-1', shelf: 'body', kind: 'charge', name: 'Charge S', price: 300, mass: 55, drag: 0.02, length: 0.4, damage: 40, steps: [0, 3] },
  { id: 'charge-2', shelf: 'body', kind: 'charge', name: 'Charge M', price: 1000, mass: 120, drag: 0.03, length: 0.8, damage: 100, steps: [0, 3] },
  { id: 'charge-3', shelf: 'body', kind: 'charge', name: 'Charge L', price: 2200, mass: 205, drag: 0.04, length: 1.2, damage: 165, steps: [0, 3] },
  { id: 'brain-1', shelf: 'body', kind: 'brain', name: 'Guidance', price: 600, mass: 18, drag: 0.02, length: 0.36 },
  { id: 'ballast-1', shelf: 'body', kind: 'ballast', name: 'Ballast', price: 40, mass: 60, drag: 0.01, length: 0.2 },
  { id: 'seek-1', shelf: 'body', kind: 'seek', name: 'Heat Seeker', price: 700, mass: 16, drag: 0.02, length: 0.32, seek: 0.3, lock: 900, bait: 'flare' },
  { id: 'seek-2', shelf: 'body', kind: 'seek', name: 'Radar Seeker', price: 1500, mass: 26, drag: 0.02, length: 0.44, seek: 0.5, lock: 1500, bait: 'chaff' },
  { id: 'seek-3', shelf: 'body', kind: 'seek', name: 'Image Seeker', price: 3000, mass: 13, drag: 0.02, length: 0.32, seek: 0.75, lock: 2200 },
  { id: 'seek-4', shelf: 'body', kind: 'seek', name: 'Network Link', price: 5200, mass: 9, drag: 0.02, length: 0.28, seek: 1, lock: 9000 },
  { id: 'seek-5', shelf: 'body', kind: 'seek', name: 'Cold Eye', price: 1, loot: 'ice', mass: 30, drag: 0.02, length: 0.4, seek: 0.55, lock: 2800 },
  { id: 'jam-1', shelf: 'body', kind: 'jam', name: 'Jammer', price: 1800, mass: 32, drag: 0.03, length: 0.46, jam: 0.35 },
  { id: 'fin-1', shelf: 'wings', kind: 'fin', name: 'Tail Fins', price: 0, mass: 10, drag: 0.06, reach: [0.2, 0.2], lift: 10, turn: 39, steps: [-2, 3] },
  { id: 'fin-2', shelf: 'wings', kind: 'fin', name: 'Broad Fins', price: 80, mass: 14, drag: 0.06, reach: [0.13, 0.17], lift: 13, turn: 48, steps: [-2, 3] },
  { id: 'fin-3', shelf: 'wings', kind: 'fin', name: 'Grid Fins', price: 350, mass: 24, drag: 0.13, reach: [0.11, 0.11], lift: 16, turn: 63, steps: [-2, 2] },
  { id: 'fin-4', shelf: 'wings', kind: 'fin', name: 'Canards', price: 1300, mass: 9, drag: 0.04, reach: [0.13, 0.15], lift: 4, turn: 60, steps: [-2, 2] },
  { id: 'fin-5', shelf: 'wings', kind: 'fin', name: 'Folding Fins', price: 240, mass: 18, drag: 0.05, reach: [0.12, 0.66], lift: 12, turn: 45, steps: [-2, 2] },
  { id: 'wing-1', shelf: 'wings', kind: 'wing', name: 'Strakes', price: 60, mass: 12, drag: 0.03, reach: [0.6, 0.6], lift: 6, turn: 0, steps: [-2, 4] },
  { id: 'wing-2', shelf: 'wings', kind: 'wing', name: 'Delta Wings', price: 120, mass: 22, drag: 0.05, reach: [0.76, 0.76], lift: 16, turn: 0, steps: [-2, 3] },
  { id: 'wing-3', shelf: 'wings', kind: 'wing', name: 'Cross Wings', price: 350, mass: 30, drag: 0.08, reach: [0.43, 0.43], lift: 20, turn: 0, steps: [-3, 0] },
  { id: 'wing-4', shelf: 'wings', kind: 'wing', name: 'Ring Wing', price: 480, mass: 20, drag: 0.05, reach: [0.2, 0.2], lift: 17, turn: 0, steps: [-2, 2] },
  { id: 'wing-5', shelf: 'wings', kind: 'wing', name: 'Folding Wings', price: 900, mass: 26, drag: 0.03, reach: [0.26, 0.8], lift: 12, turn: 0, glide: 0.16, steps: [-3, 0] },
  { id: 'wing-6', shelf: 'wings', kind: 'wing', name: 'Typhoon', price: 1, loot: 'reef', mass: 44, drag: 0.05, reach: [0.62, 0.62], lift: 18, turn: 0, glide: 0.22, steps: [-2, 1] },
  { id: 'engine-1', shelf: 'engine', kind: 'engine', name: 'Spark', price: 0, mass: 35, drag: 0, length: 0.52, power: 130 },
  { id: 'engine-2', shelf: 'engine', kind: 'engine', name: 'Gale', price: 300, mass: 50, drag: 0, length: 0.78, power: 178 },
  { id: 'engine-3', shelf: 'engine', kind: 'engine', name: 'Bolt', price: 1100, mass: 70, drag: 0.03, length: 0.9, power: 230 },
  { id: 'engine-4', shelf: 'engine', kind: 'engine', name: 'Turbojet', price: 650, mass: 55, drag: 0.05, length: 0.95, power: 136, thrift: 1.4 },
  { id: 'engine-5', shelf: 'engine', kind: 'engine', name: 'Vector', price: 2600, mass: 85, drag: 0.01, length: 0.86, power: 205, turn: 24 },
  { id: 'engine-6', shelf: 'engine', kind: 'engine', name: 'Pulsejet', price: 120, mass: 40, drag: 0.07, length: 1.05, power: 112, thrift: 1.25 },
  { id: 'engine-7', shelf: 'engine', kind: 'engine', name: 'Twin Pulse', price: 3400, mass: 62, drag: 0, length: 0.72, power: 218, thrift: 1.12 },
  { id: 'engine-8', shelf: 'engine', kind: 'engine', name: 'Scramjet', price: 7200, mass: 90, drag: 0.02, length: 1.2, power: 305, thrift: 0.95 },
  { id: 'engine-9', shelf: 'engine', kind: 'engine', name: 'Ember', price: 1, loot: 'ash', mass: 112, drag: 0.02, length: 1.02, power: 262, thrift: 1.1 },
  { id: 'split-1', shelf: 'stage', kind: 'split', name: 'Decoupler', price: 150, mass: 14, drag: 0.02, length: 0.14 },
  { id: 'split-2', shelf: 'stage', kind: 'split', name: 'Lattice Ring', price: 420, mass: 8, drag: 0.05, length: 0.3 },
  { id: 'boost-1', shelf: 'stage', kind: 'boost', name: 'Booster S', price: 450, mass: 52, drag: 0.09, reach: [0.46, 0.46], lift: 3, turn: 0, count: 2, power: 55, range: 700 },
  { id: 'boost-2', shelf: 'stage', kind: 'boost', name: 'Booster M', price: 1400, mass: 120, drag: 0.13, reach: [0.7, 0.7], lift: 5, turn: 0, count: 2, power: 90, range: 1200 },
  { id: 'pod-1', shelf: 'stage', kind: 'pod', name: 'Drop Tanks', price: 380, mass: 70, drag: 0.1, reach: [0.52, 0.52], lift: 3, turn: 0, count: 2, range: 1300 },
  // Trägerraketen
  { id: 'sat-1', space: true, shelf: 'nose', kind: 'nose', name: 'Beacon', price: 0, mass: 420, drag: 3.2, length: 0.62, orbit: 200 },
  { id: 'sat-2', space: true, shelf: 'nose', kind: 'nose', name: 'Weather Eye', price: 1600, mass: 1500, drag: 3.6, length: 0.86, orbit: 300 },
  { id: 'sat-3', space: true, shelf: 'nose', kind: 'nose', name: 'Recon', price: 3200, mass: 2900, drag: 4, length: 1.14, orbit: 240 },
  { id: 'sat-4', space: true, shelf: 'nose', kind: 'nose', name: 'Star Fix', price: 2600, mass: 800, drag: 3.4, length: 0.8, orbit: 220, far: 1100 },
  { id: 'sat-5', space: true, shelf: 'nose', kind: 'nose', name: 'Relay', price: 3600, mass: 1100, drag: 3.6, length: 0.9, orbit: 220, far: 8000 },
  { id: 'sat-6', space: true, shelf: 'nose', kind: 'nose', name: 'Red Eye', price: 6400, mass: 1700, drag: 4, length: 1.2, orbit: 220, far: 20_000 },
  { id: 'sat-7', space: true, shelf: 'nose', kind: 'nose', name: 'Ferret', price: 2800, mass: 1300, drag: 3.6, length: 0.96, orbit: 260 },
  { id: 'cap-1', space: true, shelf: 'nose', kind: 'nose', name: 'Test Capsule', price: 1200, mass: 1200, drag: 3, length: 0.8, range: 1 },
  { id: 'moon-1', space: true, shelf: 'nose', kind: 'nose', name: 'Moon Dart', price: 4400, mass: 380, drag: 3.2, length: 0.8, orbit: 185, far: 378_000 },
  { id: 'tank-1', space: true, shelf: 'body', kind: 'tank', name: 'Tank A', price: 0, mass: 6200, drag: 0.2, length: 0.6, fuel: 80_000, steps: [-3, 6] },
  { id: 'tank-2', space: true, shelf: 'body', kind: 'tank', name: 'Tank B', price: 900, mass: 11_000, drag: 0.3, length: 1.2, fuel: 164_000, steps: [-3, 8] },
  { id: 'tank-3', space: true, shelf: 'body', kind: 'tank', name: 'Balloon Tank', price: 3400, mass: 5600, drag: 0.3, length: 1.2, fuel: 168_000, steps: [-6, 6] },
  { id: 'comp-1', space: true, shelf: 'wings', kind: 'brain', name: 'Autopilot Ring', price: 700, mass: 380, drag: 0.1, length: 0.14 },
  { id: 'vane-1', space: true, shelf: 'wings', kind: 'fin', name: 'Stabilizers', price: 200, mass: 900, drag: 0.9, reach: [0.2, 0.2], lift: 12, turn: 20, steps: [-2, 3] },
  { id: 'bell-1', space: true, shelf: 'engine', kind: 'engine', name: 'Solo', price: 0, mass: 2600, drag: 0.2, length: 0.5, thrust: { sea: 1.68e6, vac: 1.9e6, isp: 292 } },
  { id: 'bell-4', space: true, shelf: 'engine', kind: 'engine', name: 'High Bell', price: 0, mass: 900, drag: 0.1, length: 0.5, thrust: { sea: 1.6e5, vac: 6.2e5, isp: 326 } },
  { id: 'bell-2', space: true, shelf: 'engine', kind: 'engine', name: 'Quartet', price: 2200, mass: 6200, drag: 0.5, length: 0.56, thrust: { sea: 4.3e6, vac: 4.8e6, isp: 298 } },
  { id: 'bell-5', space: true, shelf: 'engine', kind: 'engine', name: 'Cold Bell', price: 4800, mass: 1500, drag: 0.1, length: 0.6, thrust: { sea: 2e5, vac: 7.4e5, isp: 446, thin: 0.4 } },
  { id: 'bell-3', space: true, shelf: 'engine', kind: 'engine', name: 'Nonet', price: 7800, mass: 8600, drag: 0.4, length: 0.5, thrust: { sea: 7.2e6, vac: 7.9e6, isp: 311 } },
  { id: 'ring-1', space: true, shelf: 'stage', kind: 'split', name: 'Interstage', price: 0, mass: 900, drag: 0.1, length: 0.16 },
  { id: 'strap-1', space: true, shelf: 'stage', kind: 'boost', name: 'Strap-On S', price: 900, mass: 7600, drag: 1.4, reach: [0.4, 0.4], lift: 3, turn: 0, count: 2, fuel: 44_000, thrust: { sea: 1.5e6, vac: 1.66e6, isp: 262 } },
  { id: 'strap-2', space: true, shelf: 'stage', kind: 'boost', name: 'Strap-On L', price: 3800, mass: 21_000, drag: 2, reach: [0.95, 0.95], lift: 5, turn: 0, count: 2, fuel: 148_000, thrust: { sea: 4.4e6, vac: 4.9e6, isp: 268 } },
  // am Schluss der Liste: Zufallsraketen und Aufträge ziehen nach Reihenfolge
  { id: 'brake-1', shelf: 'wings', kind: 'brake', name: 'Air Brakes', price: 420, mass: 16, drag: 0.05, reach: [0.12, 0.4], lift: 2, turn: 0, brake: 0.46, steps: [-1, 2] },
  { id: 'nose-14', shelf: 'nose', kind: 'nose', name: 'Nose Cone', extra: true, price: 0, mass: 7, drag: 0.1, length: 0.5, damage: 0 },
  { id: 'body-6', shelf: 'body', kind: 'tank', name: 'Tank XS', extra: true, price: 0, mass: 10, drag: 0.02, length: 0.4, fuel: 16, range: 220, steps: [0, 4] },
  { id: 'arm-1', shelf: 'stage', kind: 'arm', name: 'Pylon', price: 0, mass: 8, drag: 0.03, reach: [0.17, 0.17], lift: 1, turn: 0, count: 2, hold: 42_000 },
  { id: 'arm-2', shelf: 'stage', kind: 'arm', name: 'Drop Pylon', price: 260, mass: 13, drag: 0.03, reach: [0.17, 0.17], lift: 1, turn: 0, count: 2, drops: true, hold: 36_000 },
  { id: 'line-1', shelf: 'stage', kind: 'line', name: 'Fuel Line', both: true, price: 160, mass: 4, drag: 0.02, reach: [0.12, 0.12], lift: 0, turn: 0, count: 2 },
  { id: 'strut-1', shelf: 'stage', kind: 'strut', name: 'Strut', both: true, price: 0, mass: 6, drag: 0.02, reach: [0.12, 0.12], lift: 0, turn: 0, count: 2 },
  { id: 'truss-1', shelf: 'body', kind: 'frame', name: 'Girder', extra: true, price: 0, mass: 7, drag: 0.05, length: 0.5, hold: 46_000, steps: [0, 5] },
  { id: 'truss-2', shelf: 'body', kind: 'frame', name: 'Box Beam', extra: true, price: 260, mass: 24, drag: 0.03, length: 0.5, hold: 170_000, steps: [0, 5] },
  { id: 'tail-1', shelf: 'body', kind: 'tail', name: 'Tail Cone', extra: true, price: 60, mass: 6, drag: -0.05, length: 0.4 },
  { id: 'shield-1', shelf: 'body', kind: 'shield', name: 'Blast Plate', extra: true, price: 180, mass: 26, drag: 0.09, length: 0.12 },
  { id: 'gyro-1', shelf: 'body', kind: 'gyro', name: 'Gyro Wheel', extra: true, price: 900, mass: 38, drag: 0.02, length: 0.32, turn: 15 },
  { id: 'engine-10', shelf: 'engine', kind: 'engine', name: 'Solid Can', extra: true, price: 180, mass: 42, drag: 0, length: 1.2, power: 165, fuel: 58, range: 820, solid: true },
  { id: 'mount-2', shelf: 'engine', kind: 'mount', name: 'Twin Mount', extra: true, price: 220, mass: 12, drag: 0.04, length: 0.22, count: 2 },
  { id: 'mount-3', shelf: 'engine', kind: 'mount', name: 'Triple Mount', extra: true, price: 700, mass: 18, drag: 0.06, length: 0.22, count: 3 },
  { id: 'mount-4', shelf: 'engine', kind: 'mount', name: 'Quad Mount', extra: true, price: 1500, mass: 25, drag: 0.08, length: 0.22, count: 4 },
  { id: 'rcs-1', shelf: 'wings', kind: 'rcs', name: 'Thruster Quad', extra: true, price: 1100, mass: 20, drag: 0.03, reach: [0.1, 0.1], lift: 0, turn: 24 },
  { id: 'boost-3', shelf: 'stage', kind: 'boost', name: 'Kicker', extra: true, price: 120, mass: 34, drag: 0.07, reach: [0.27, 0.27], lift: 2, turn: 0, count: 4, power: 42, range: 260 },
  { id: 'cone-1', space: true, shelf: 'nose', kind: 'nose', name: 'Empty Cone', price: 0, mass: 160, drag: 3, length: 0.6 },
  { id: 'tank-4', space: true, shelf: 'body', kind: 'tank', name: 'Long Tank', price: 1900, mass: 17_000, drag: 0.5, length: 2, fuel: 276_000, steps: [-6, 6] },
  { id: 'truss-3', space: true, shelf: 'wings', kind: 'frame', name: 'Tower Truss', price: 0, mass: 700, drag: 0.7, length: 0.5, hold: 1.5e6, steps: [0, 5] },
  { id: 'gyro-2', space: true, shelf: 'wings', kind: 'gyro', name: 'Big Wheels', price: 900, mass: 1100, drag: 0.1, length: 0.24, turn: 90 },
  { id: 'vane-2', space: true, shelf: 'wings', kind: 'fin', name: 'Tail Fins', price: 700, mass: 2400, drag: 1.8, reach: [0.32, 0.32], lift: 30, turn: 34, steps: [-2, 3] },
  { id: 'can-1', space: true, shelf: 'engine', kind: 'engine', name: 'Solid Stage', price: 2600, mass: 11_800, drag: 0.4, length: 1.3, solid: true, fuel: 122_000, thrust: { sea: 3.2e6, vac: 3.6e6, isp: 268 } },
  { id: 'can-2', space: true, shelf: 'engine', kind: 'engine', name: 'Upper Solid', price: 1500, mass: 2100, drag: 0.2, length: 0.74, solid: true, fuel: 24_000, thrust: { sea: 2.6e5, vac: 7e5, isp: 289 } },
  { id: 'bell-6', space: true, shelf: 'engine', kind: 'engine', name: 'Twin Bell', price: 1200, mass: 4600, drag: 0.4, length: 0.54, thrust: { sea: 3.1e6, vac: 3.45e6, isp: 290 } },
  { id: 'bell-7', space: true, shelf: 'engine', kind: 'engine', name: 'Pip', price: 300, mass: 210, drag: 0.1, length: 0.34, thrust: { sea: 1.5e4, vac: 1.2e5, isp: 318 } },
  { id: 'ring-2', space: true, shelf: 'stage', kind: 'split', name: 'Hot Ring', price: 600, mass: 460, drag: 0.4, length: 0.2, hot: true },
  { id: 'strap-3', space: true, shelf: 'stage', kind: 'boost', name: 'Strap-On XS', price: 300, mass: 2100, drag: 0.7, reach: [0.24, 0.24], lift: 2, turn: 0, count: 3, fuel: 13_000, thrust: { sea: 4.8e5, vac: 5.4e5, isp: 254 } },
  { id: 'arm-3', space: true, shelf: 'stage', kind: 'arm', name: 'Side Mount', price: 0, mass: 500, drag: 0.3, reach: [0.17, 0.17], lift: 1, turn: 0, count: 2, hold: 2.6e6 },
  { id: 'arm-4', space: true, shelf: 'stage', kind: 'arm', name: 'Drop Mount', price: 500, mass: 760, drag: 0.3, reach: [0.17, 0.17], lift: 1, turn: 0, count: 2, drops: true, hold: 2.2e6 },
  { id: 'cap-2', space: true, shelf: 'nose', kind: 'nose', name: 'Crew Capsule', price: 2400, mass: 1500, drag: 3, length: 0.42, orbit: 200, crew: true },
  { id: 'tow-1', space: true, shelf: 'wings', kind: 'rescue', rescue: 'tower', name: 'Escape Tower', price: 700, mass: 420, drag: 0.6, length: 0.5, kick: 4.6e5 },
  { id: 'chute-1', space: true, shelf: 'wings', kind: 'rescue', rescue: 'chute', name: 'Parachute', price: 200, mass: 110, drag: 0.2, length: 0.2, cloth: 560, steps: [-1, 2] },
  { id: 'heat-1', space: true, shelf: 'wings', kind: 'rescue', rescue: 'shield', name: 'Heat Shield', price: 500, mass: 260, drag: 0.1, length: 0.1 },
  { id: 'retro-1', space: true, shelf: 'wings', kind: 'rescue', rescue: 'retro', name: 'Retro Pack', price: 400, mass: 240, drag: 0.1, length: 0.14, kick: 3.6e5 },
  // Teile mit einem Haken: gut, solange man an ihn denkt
  { id: 'engine-11', shelf: 'engine', kind: 'engine', name: 'Stovepipe', extra: true, price: 340, mass: 36, drag: 0.04, length: 1.15, power: 240, thrift: 1.3, rush: 160 / 1.944 },
  { id: 'body-7', shelf: 'body', kind: 'tank', name: 'Hot Mix', extra: true, price: 220, mass: 34, drag: 0.05, length: 1.5, fuel: 92, range: 2050, steps: [0, 7], cooks: true },
  { id: 'body-8', shelf: 'body', kind: 'tank', name: 'Eggshell', extra: true, price: 160, mass: 6, drag: 0.04, length: 1.5, fuel: 84, range: 1450, steps: [0, 7], hold: 17_000 },
  { id: 'joint-1', shelf: 'body', kind: 'gyro', name: 'Flex Joint', extra: true, price: 260, mass: 15, drag: 0.03, length: 0.34, turn: 34, hold: 24_000, bends: true },
  { id: 'spin-1', shelf: 'wings', kind: 'rcs', name: 'Spin Motors', extra: true, price: 140, mass: 14, drag: 0.03, reach: [0.1, 0.1], lift: 0, turn: 0, spins: true },
  { id: 'fin-6', shelf: 'wings', kind: 'fin', name: 'Plywood Fins', extra: true, price: 20, mass: 4, drag: 0.05, reach: [0.3, 0.3], lift: 15, turn: 56, steps: [-2, 3], rips: 310 / 1.944 },
  { id: 'bus-1', shelf: 'nose', kind: 'bus', name: 'Twin Bus', extra: true, price: 1100, mass: 26, drag: 0.07, length: 0.42, count: 2 },
  { id: 'bus-2', shelf: 'nose', kind: 'bus', name: 'Triple Bus', extra: true, price: 2600, mass: 38, drag: 0.1, length: 0.42, count: 3 },
  // Satellit aus eigenen Teilen: Rahmen unter der Verkleidung, Geräte dahinter, Flügel und Schüssel an der Seite
  { id: 'sat-8', space: true, shelf: 'nose', kind: 'nose', name: 'Open Frame', price: 400, mass: 180, drag: 3.2, length: 0.62, orbit: 230 },
  { id: 'unit-1', space: true, shelf: 'nose', kind: 'cargo', name: 'Battery', price: 200, mass: 150, drag: 0.1, length: 0.12, store: 3 },
  { id: 'unit-2', space: true, shelf: 'nose', kind: 'cargo', name: 'Gas Jets', price: 300, mass: 280, drag: 0.1, length: 0.16, stay: 4 },
  { id: 'unit-3', space: true, shelf: 'nose', kind: 'cargo', name: 'Cloud Cam', price: 700, mass: 420, drag: 0.1, length: 0.2, watts: 1, like: 'sat-2' },
  { id: 'unit-4', space: true, shelf: 'nose', kind: 'cargo', name: 'Long Lens', price: 1700, mass: 1300, drag: 0.1, length: 0.34, watts: 2, like: 'sat-3' },
  { id: 'unit-5', space: true, shelf: 'nose', kind: 'cargo', name: 'Radio Ear', price: 1300, mass: 480, drag: 0.1, length: 0.2, watts: 1, like: 'sat-7' },
  { id: 'unit-6', space: true, shelf: 'nose', kind: 'cargo', name: 'Star Clock', price: 1200, mass: 300, drag: 0.1, length: 0.16, watts: 1, like: 'sat-4' },
  { id: 'unit-7', space: true, shelf: 'nose', kind: 'cargo', name: 'Repeater', price: 1700, mass: 420, drag: 0.1, length: 0.2, watts: 2, like: 'sat-5' },
  { id: 'unit-8', space: true, shelf: 'nose', kind: 'cargo', name: 'Heat Eye', price: 3000, mass: 700, drag: 0.1, length: 0.26, watts: 2, like: 'sat-6' },
  { id: 'sun-1', space: true, shelf: 'nose', kind: 'panel', name: 'Solar Panels', price: 300, mass: 90, drag: 0.3, reach: [0.1, 0.1], lift: 0, turn: 0, count: 2, watts: 2 },
  { id: 'sun-2', space: true, shelf: 'nose', kind: 'panel', name: 'Long Panels', price: 900, mass: 240, drag: 0.5, reach: [0.15, 0.15], lift: 0, turn: 0, count: 2, watts: 4 },
  { id: 'dish-1', space: true, shelf: 'nose', kind: 'dish', name: 'Dish', price: 500, mass: 70, drag: 0.2, reach: [0.095, 0.095], lift: 0, turn: 0, count: 1 },
  { id: 'leg-1', space: true, shelf: 'wings', kind: 'leg', name: 'Landing Legs', price: 3600, mass: 3400, drag: 0.7, reach: [0.82, 0.12], lift: 1, turn: 0, count: 4 }
];

/** Baujahr (für die Forschung) und ein Satz für das Regal */
export const LORE: Record<PartId, readonly [year: number, about: string]> = {
  'nose-1': [1944, 'Cast bomb nose with a television eye under the chin. Small charge, forgiving and cheap.'],
  'nose-2': [1950, 'Slim cone. Less drag, a bit more punch.'],
  'nose-3': [1961, 'Fat blast head. Hits hard, flies like a barn door.'],
  'nose-4': [1985, 'The heaviest head on the shelf. Needs a big aircraft.'],
  'nose-5': [1965, 'Long spike for speed. Little room for explosives.'],
  'nose-6': [1978, 'Hardened tip that digs in before it goes off.'],
  'nose-7': [1997, 'Two charges. The first opens the hull, the second goes in.'],
  'nose-8': [2014, 'Faceted, light and vicious. Small aircraft can carry it.'],
  'nose-9': [1966, 'Flies toward any radar that is switched on, and puts it out.'],
  'nose-10': [1971, 'Bursts into dozens of bomblets. Clears guns and antennas off the deck.'],
  'nose-12': [1963, 'A torpedo by airmail. Drop it short of the ship and let it swim. Works on submarines too.'],
  'nose-11': [2012, 'No explosives. One microwave burst, and everything electric goes dark.'],
  'nose-13': [1972, 'Forged tip out of the Grey Wolf’s magazine. Digs in, and light jets can carry it.'],
  'body-1': [1944, 'Short riveted tank. Good for upper stages.'],
  'body-2': [1947, 'The everyday tank.'],
  'body-3': [1957, 'Most fuel per foot, but one long piece.'],
  'body-4': [1999, 'Wound composite shell. Lighter, holds more.'],
  'body-5': [1951, 'The Sea Rat hid fuel in these. Short, with a lot inside.'],
  'charge-1': [1945, 'Extra explosive behind the warhead.'],
  'charge-2': [1961, 'Extra explosive, ribbed casing.'],
  'charge-3': [1968, 'Extra explosive, wound casing. Very heavy.'],
  'brain-1': [1953, 'Gyros and tubes. Calms a nervous missile, turns tighter.'],
  'ballast-1': [1944, 'Steel discs. Moves the center of mass.'],
  'seek-1': [1959, 'Looks for hot exhausts. Flares fool it.'],
  'seek-2': [1970, 'Finds the ship from farther out. Chaff fools it.'],
  'seek-3': [1994, 'Camera and computer. Recognizes the ship and holds on.'],
  'seek-4': [2011, 'Talks to ships and satellites. Flies itself from launch.'],
  'seek-5': [1983, 'Seeker from the Ice King, chilled with nitrogen. Flares do not fool it.'],
  'jam-1': [1977, 'Confuses enemy fire control. More flak goes wide.'],
  'fin-1': [1944, 'Sheet metal steering fins. Best at the very back.'],
  'fin-2': [1949, 'Wide steering fins with more bite.'],
  'fin-3': [1972, 'Lattice fins. Strong steering, lots of drag.'],
  'fin-4': [1992, 'Small fins up front. Quick on the nose.'],
  'fin-5': [1955, 'Fold flat for a tight hangar. Open after launch.'],
  'wing-1': [1944, 'Low strips along the hull. Steady the flight.'],
  'wing-2': [1949, 'Swept wings. Pull the center of pressure aft.'],
  'wing-3': [1958, 'Large cross wings for tight turns.'],
  'wing-4': [1966, 'A ring instead of wings. Compact lift.'],
  'wing-5': [1980, 'Fold out after release. More range.'],
  'wing-6': [1976, 'Long crescents from the Monsoon’s hangar. They carry far.'],
  'engine-1': [1944, 'Small solid motor. Slow but free.'],
  'engine-2': [1950, 'Rocket motor with a proper bell.'],
  'engine-3': [1962, 'Ramjet with four intakes. Brings its own starter.'],
  'engine-4': [1957, 'Jet engine. Slow, but sips fuel.'],
  'engine-5': [1974, 'Swivel nozzle. Steers without fins.'],
  'engine-6': [1945, 'Loud buzzing pipe. Slow, but goes a long way for its price.'],
  'engine-7': [1987, 'Solid motor with a second burn. Fast and clean.'],
  'engine-8': [2019, 'Burns at supersonic speed. Nothing else keeps up.'],
  'engine-9': [1988, 'Ceramic motor from the Firebrand. Runs white hot and does not melt.'],
  'split-1': [1949, 'Cuts off everything behind it when that stage burns out.'],
  'split-2': [1959, 'Open truss decoupler. The next motor lights right through it.'],
  'nose-14': [1944, 'Just a cone. Cuts the air, does not explode.'],
  'body-6': [1946, 'A sip of fuel for tight spots.'],
  'engine-11': [1957, 'Hollow pipe, no moving parts. A booster has to push it to 160 kn first.'],
  'body-7': [1957, 'Mixed with metal powder. Goes far, cooks off next to a burning motor.'],
  'body-8': [1957, 'Walls like a soda can. Weighs nothing, folds in hard turns.'],
  'joint-1': [1958, 'The hull bends in the middle. Fuel passes. Too much weight tears it.'],
  'spin-1': [1952, 'Rolls the missile like a rifle bullet. Crooked thrust evens out, turns get wider.'],
  'fin-6': [1944, 'Birch and glue. Light, grips well, tears off above 310 kn.'],
  'bus-1': [1968, 'Two small warheads instead of one. Lets go near the target.'],
  'bus-2': [1971, 'Three small warheads side by side. Let go too early, they fly past.'],
  'arm-1': [1946, 'Bolts a whole stack of parts to the side. Stays on.'],
  'arm-2': [1952, 'Holds a side stack and lets go when it is empty.'],
  'line-1': [1953, 'Drop it on a side stack. The core drinks from there first.'],
  'strut-1': [1945, 'Two rods from hull to side stack. Drop it on one that shakes.'],
  'truss-1': [1944, 'Steel lattice. Weighs nothing, snaps under heavy noses. Fuel does not pass.'],
  'truss-2': [1955, 'The same with real beams. Holds almost anything.'],
  'tail-1': [1947, 'Closes an open tail. Only helps at the very end.'],
  'shield-1': [1954, 'Flared steel collar. Exhaust from the side stops here.'],
  'gyro-1': [1964, 'Spinning wheels turn the missile. No fins, no lever, no air.'],
  'engine-10': [1946, 'Fuel and motor in one can. Needs no tank, shares with nobody.'],
  'mount-2': [1952, 'The motor behind it comes twice. More push, thirstier.'],
  'mount-3': [1963, 'The motor behind it comes three times.'],
  'mount-4': [1976, 'The motor behind it comes four times. Bring fuel.'],
  'rcs-1': [1969, 'Small steering jets. They turn, but do not steady.'],
  'boost-3': [1950, 'Four little rockets for one good shove.'],
  'brake-1': [1954, 'Perforated flaps from old dive bombers. Hold Space to slow down and turn tighter.'],
  'boost-1': [1952, 'Strapped to the side. Extra speed, then falls away.'],
  'boost-2': [1959, 'Big strap-on boosters for heavy missiles.'],
  'pod-1': [1953, 'Outside tanks. Used first, then dropped.'],
  'sat-1': [1957, 'A ball, a battery and a radio. It beeps, the world listens.'],
  'sat-2': [1960, 'Television cameras for clouds. Carrier planes fly in any weather.'],
  'sat-3': [1965, 'Drops its film by parachute. Names ships before they are in range.'],
  'sat-4': [1964, 'A clock and a radio. Every missile knows where it is.'],
  'sat-5': [1966, 'Hangs over the fleet for hours and passes every word along.'],
  'sat-6': [1970, 'Watches for hot exhaust from very far out.'],
  'sat-7': [1962, 'Listens to every radar it passes. Only works over the pole.'],
  'cap-1': [1959, 'Instruments behind a heat shield. Aim for the empty sea.'],
  'moon-1': [1967, 'Six television cameras and no brakes. It films until it hits the moon.'],
  'tank-1': [1957, 'Kerosene below, liquid oxygen above.'],
  'tank-2': [1964, 'Twice the tank, less wall per gallon.'],
  'tank-3': [1973, 'Steel thinner than a coin. Only pressure keeps it round.'],
  'comp-1': [1962, 'Flies the climb by itself.'],
  'vane-1': [1958, 'Keep a rocket straight in thick air.'],
  'bell-1': [1957, 'One big chamber. Enough for a small satellite.'],
  'bell-4': [1957, 'Long nozzle for thin air. Useless at the pad.'],
  'bell-2': [1964, 'Four chambers, one roar.'],
  'bell-5': [1968, 'Burns hydrogen. Very light fuel, very big tanks.'],
  'bell-3': [2010, 'Nine small engines. One may fail.'],
  'ring-1': [1957, 'Holds two stages together until it does not.'],
  'strap-1': [1958, 'Solid rockets on the side. They fall off empty.'],
  'strap-2': [1973, 'Once lit, nothing stops them.'],
  'cone-1': [1957, 'Paint, tin and air. For flights that carry nothing.'],
  'tank-4': [1973, 'One very long tank. Bends less than two short ones.'],
  'can-1': [1962, 'Fuel cast like rubber. No tank, no throttle, no second try.'],
  'can-2': [1962, 'The small one for thin air. Shut it down once and it is done.'],
  'bell-6': [1959, 'Two chambers share one pump.'],
  'bell-7': [1959, 'Size of a bucket. For the last little push.'],
  'ring-2': [1959, 'Open truss. The next stage lights before the old one is gone.'],
  'truss-3': [1957, 'Red steel from the launch tower. Fuel does not pass, and it folds.'],
  'gyro-2': [1962, 'Heavy wheels turn the whole rocket, even without air.'],
  'vane-2': [1964, 'Big steel fins. At the tail they steady, at the nose they kill.'],
  'strap-3': [1958, 'Small solids, three at a time.'],
  'arm-3': [1958, 'Bolts a whole stack to the side. It stays there to the end.'],
  'arm-4': [1964, 'Holds a side stack until you let it go.'],
  'cap-2': [1962, 'One seat, one window. It has to come back.'],
  'tow-1': [1962, 'Pulls the capsule off a rocket that blows up. Sits on the very top.'],
  'chute-1': [1962, 'Opens low and slow, or it tears. Goes on top of the capsule.'],
  'heat-1': [1962, 'Burns away so the capsule does not. Goes right under it.'],
  'retro-1': [1962, 'Three small rockets for the way down. Goes under the heat shield.'],
  'sat-8': [1960, 'An empty frame with a small radio. What it does is up to you.'],
  'unit-1': [1960, 'Carries the satellite through the night side.'],
  'unit-2': [1965, 'Little puffs of gas keep it up longer.'],
  'unit-3': [1960, 'Photographs the weather. Low orbits only.'],
  'unit-4': [1965, 'Counts ships from orbit. Low orbits only, and hungry.'],
  'unit-5': [1962, 'Hears coast radars, but only on an orbit over the pole.'],
  'unit-6': [1964, 'Ticks for our missiles. Needs a high orbit.'],
  'unit-7': [1966, 'Passes our calls along. Needs a high orbit.'],
  'unit-8': [1970, 'Sees a launch by its heat. Needs a high orbit.'],
  'sun-1': [1960, 'Folded for the ride, open in orbit.'],
  'sun-2': [1966, 'Twice the power, and more than twice the weight.'],
  'dish-1': [1964, 'High up nobody hears you without one.'],
  'leg-1': [1985, 'Four legs and fuel for the way down. Bring the first stage home.']
};

const BY_ID = new Map<string, Part>(PARTS.map((p) => [p.id, p]));
/** Beute aus diesem Seegebiet */
export const lootOf = (region: RegionId): Part => PARTS.find((p) => p.loot === region)!;
export const partById = (id: string): Part | undefined => BY_ID.get(id);
export const sectionPart = (id: SectionId): SectionPart => BY_ID.get(id) as SectionPart;
export const finPart = (id: FinId): FinPart => BY_ID.get(id) as FinPart;
export const isFin = (id: PartId): id is FinId => 'reach' in BY_ID.get(id)!;
/** Anteil des Gewichts, der Hülle ist und nicht Sprengstoff oder Maschine */
const SHELL: Record<Part['kind'], number> = { nose: 0.35, tank: 1, charge: 0.35, brain: 0.5, ballast: 0, seek: 0.5, jam: 0.5, engine: 0.5, fin: 1, wing: 1, brake: 1, split: 0.8, boost: 0.3, pod: 0.6, arm: 1, line: 0, strut: 0, rescue: 0, rcs: 0.4, frame: 1, tail: 1, shield: 0, gyro: 0.4, mount: 0.7, bus: 0.6, cargo: 0, panel: 0, dish: 0, leg: 0 };
export const hasMetal = (id: PartId): boolean => SHELL[BY_ID.get(id)!.kind] > 0;
const metalMass = (p: Part, metal?: Metal) => (metal ? 1 + (METALS[metal].mass - 1) * SHELL[p.kind] : 1);

/** Werte eines Rumpfteils mit seinen Anpassungen */
export function sectionOf(s: { readonly id: SectionId } & Trim): SectionPart {
  const p = sectionPart(s.id);
  if (s.high) return { ...p, orbit: 220, far: 8000 };
  if (s.cells) return { ...p, mass: p.mass + s.cells * CELL_MASS };
  if (!s.size && !s.metal && !s.fill && !s.limit) return p;
  const full = 1 - (s.fill ?? 0) / 4;
  const open = 1 - (s.limit ?? 0) / 10;
  // doppelt so lang = doppelt so viel drin; nie besser als mehr Teile
  const k = (p.length + (s.size ?? 0) * LENGTH_STEP) / p.length;
  const more = (v: number | undefined) => (v === undefined ? undefined : v * k);
  return {
    ...p, length: Math.round(p.length * k * 100) / 100, drag: p.drag * k, mass: p.mass * k * metalMass(p, s.metal),
    fuel: more(p.fuel && p.fuel * full), ...(p.cloth && { cloth: p.cloth * k }), range: more(p.range && p.range * full), ...(p.hold && { hold: p.hold / k }), damage: p.damage === undefined ? undefined : Math.round(p.damage * k),
    ...(s.limit && p.power && { power: p.power * open, thrift: (p.thrift ?? 1) * (1 + (1 - open) * 0.7) }),
    ...(s.limit && p.thrust && { thrust: { ...p.thrust, sea: p.thrust.sea * open, vac: p.thrust.vac * open } })
  };
}
/** Werte einer Flosse mit ihren Anpassungen; der Platz am Rumpf bleibt gleich */
export function finOf(f: { readonly id: FinId } & Trim): FinPart {
  const p = finPart(f.id);
  if (!f.size && !f.metal && !f.count) return p;
  const k = spanOf(f.size);
  const n = ringOf(f) / ringOf({ id: f.id });
  return {
    ...p, mass: p.mass * k * metalMass(p, f.metal) * n, drag: p.drag * k ** 1.4 * n, lift: p.lift * k ** 1.2 * n, turn: p.turn * k ** 0.6 * n ** 0.6, glide: (p.glide ?? 0) * k * n ** 0.5,
    ...(p.brake && { brake: 1 - (1 - p.brake) ** (k * n) }),
    ...(p.watts && { watts: p.watts * n }),
    ...(p.power && { power: p.power * n }),
    ...(p.fuel && { fuel: p.fuel * n }),
    ...(p.thrust && { thrust: { ...p.thrust, sea: p.thrust.sea * n, vac: p.thrust.vac * n } }),
    // Zusatzraketen brennen alle gleichzeitig, Tanks laufen nacheinander leer
    ...(p.range && { range: p.kind === 'pod' ? p.range * n : p.range })
  };
}
/** Anzahl rundherum */
export const ringOf = (f: { readonly id: FinId } & Trim): number => f.count ?? finPart(f.id).count ?? 4;
/** Winkel des ersten Teils im Kranz in rad: Flossen als X, Zusatzraketen und Tanks seitlich */
export const angleOf = (f: { readonly id: FinId } & Trim): number => {
  const { kind } = finPart(f.id);
  const n = ringOf(f);
  const base = kind === 'boost' || kind === 'pod' || kind === 'arm' || kind === 'panel' ? 0 : n === 4 ? Math.PI / 4 : Math.PI / 2;
  return base + ((f.turn ?? 0) * Math.PI) / 180;
};
export const spanOf = (size = 0): number => 1 + size * SPAN_STEP;

/** Nur gültige Anpassungen, Normales weggelassen, immer gleiche Reihenfolge */
export function cleanTrim(id: PartId, t: Trim, metals: readonly Metal[] = Object.keys(METALS) as Metal[]): Trim {
  const part = BY_ID.get(id)!;
  const [lo, hi] = part.steps ?? [0, 0];
  const whole = (v: unknown, max: number) => (typeof v === 'number' && Number.isInteger(v) && v > 0 && v < max ? v : 0);
  const size = typeof t.size === 'number' && Number.isInteger(t.size) ? Math.min(hi, Math.max(lo, t.size)) : 0;
  const color = whole(t.color, COLORS.length);
  const wrap = whole(t.wrap, WRAPS.length);
  const ring = 'reach' in part && part.id !== 'wing-4' && part.kind !== 'line' && part.kind !== 'strut';
  const feed = part.kind === 'arm' ? whole(t.feed, 2) : 0;
  const brace = part.kind === 'arm' ? whole(t.brace, 2) : 0;
  const fill = part.kind === 'tank' ? whole(t.fill, 4) : 0;
  const limit = part.kind === 'engine' ? whole(t.limit, 5) : 0;
  const cells = 'orbit' in part && part.orbit && id !== 'sat-8' ? whole(t.cells, 3) : 0;
  const high = id === 'sat-8' ? whole(t.high, 2) : 0;
  const drop = part.kind === 'bus' ? whole(t.drop, DROPS.length - 1) : part.kind === 'split' && !part.space ? whole(t.drop, DROPS.length) : 0;
  const go = ['engine', 'arm', 'boost'].includes(part.kind) && !part.space ? whole(t.go, 11) : 0;
  const cut = part.kind === 'split' && !part.space ? whole(t.cut, 11) : 0;
  const fuze = part.kind === 'nose' && !part.space ? whole(t.fuze, FUZES.length) : 0;
  const aim = aimsOf(id).includes(t.aim!) ? t.aim! : 0;
  const tint = wrap ? whole(t.tint, COLORS.length) : 0;
  const decal = hasDecal(id) ? whole(t.decal, DECALS.length) : 0;
  const serial = decal === 1 ? whole(t.serial, 100) : 0;
  const count = ring && RINGS.includes(t.count!) && t.count !== (part.count ?? 4) ? t.count : 0;
  // ein ganzer Schritt weiter sieht gleich aus
  const round = ring ? 360 / (count || ((part as { count?: number }).count ?? 4)) : 'length' in part ? 360 : 0;
  const turn = round && typeof t.turn === 'number' && t.turn % TURN_FINE === 0 ? ((t.turn % round) + round) % round : 0;
  const flip = canFlip(id) ? whole(t.flip, 2) : 0;
  return {
    ...(size && { size }),
    ...(t.metal && metals.includes(t.metal) && hasMetal(id) && { metal: t.metal }),
    ...(color && { color }),
    ...(wrap && { wrap }),
    ...(fill && { fill }),
    ...(limit && { limit }),
    ...(cells && { cells }),
    ...(high && { high }),
    ...(count && { count }),
    ...(turn && { turn }),
    ...(flip && { flip }),
    ...(feed && { feed }),
    ...(brace && { brace }),
    ...(drop && { drop }),
    ...(go && { go }),
    ...(cut && { cut }),
    ...(fuze && { fuze }),
    ...(aim && { aim }),
    ...(tint && { tint }),
    ...(decal && { decal }),
    ...(serial > 1 && { serial })
  };
}
/** Rumpfteile, die auch verkehrt herum an die Naht passen */
export const canFlip = (id: PartId): boolean => ['tank', 'charge', 'brain', 'ballast', 'seek', 'jam', 'engine', 'frame', 'shield', 'gyro'].includes(BY_ID.get(id)!.kind);
/** glatte Teile mit Platz für eine Aufschrift */
export const hasDecal = (id: PartId): boolean => id === 'charge-1' || BY_ID.get(id)!.kind === 'tank';
/** Kürzel für das Aussehen: gleiches Kürzel, gleiche Form */
export const trimKey = (t: Trim): string => `${t.size ?? 0}${t.metal ?? ''}/${t.color ?? 0}${t.wrap ?? 0}${t.tint ? `.${t.tint}` : ''}${t.decal ? 'd' : ''}${t.count || t.turn ? `/${t.count ?? 0}/${t.turn ?? 0}` : ''}${t.flip ? 'r' : ''}${t.feed ? 'p' : ''}${t.brace ? 'b' : ''}`;

/** gehört auf diese Werkbank */
export const onBench = (p: Part, space: boolean): boolean => !!p.both || !!p.space === space;
/** space = Teile für Trägerraketen, sonst für Kampfraketen */
export const partsOf = (shelf: Shelf, space = false): Part[] => PARTS.filter((p) => p.shelf === shelf && onBench(p, space));

/** speed m/s · range m · damage Punkte · agility Grad/s */
export interface Stats {
  speed: number;
  range: number;
  damage: number;
  agility: number;
  /** 0 = fliegt ruhig … 1 = kaum zu halten */
  wobble: number;
  /** Schaden durch Flak: 1 = normal, kleiner = hält mehr aus */
  soft: number;
  /** Sucher: lenkt selbst mit (0…1), ab dieser Entfernung in m */
  seek?: number;
  /** womit Schiffe diesen Suchkopf täuschen */
  bait?: Bait;
  lock?: number;
  /** Sonderwirkung der Spitze; hunts = der Suchkopf hört auf Radar */
  effect?: Effect;
  hunts?: true;
  /** Zünder und Zielpunkt des Suchkopfs, wenn anders als üblich */
  fuze?: number;
  aim?: number;
  /** Anteil Flak, der danebengeht, und wie spät das Radar die Rakete sieht (0…1) */
  jam?: number;
  sneak?: number;
  /** offene Bremsklappen: um so viel langsamer, 0…1 */
  brake?: number;
  /** Mehrfachträger: damage teilt sich auf n Köpfe auf, die er at Meter vor dem Ziel loslässt */
  bus?: { readonly n: number; readonly at: number };
}
export type StatKey = 'speed' | 'range' | 'damage' | 'agility';
export const STAT_KEYS: readonly StatKey[] = ['speed', 'range', 'damage', 'agility'];
export const STAT_NAMES: Record<StatKey, string> = { speed: 'Speed', range: 'Range', damage: 'Damage', agility: 'Agility' };
export const STAT_UNITS: Record<StatKey, string> = { speed: 'kn', range: 'yd', damage: '', agility: '°/s' };
/** Volle Balkenlänge in der Werkstatt */
export const STAT_MAX: Record<StatKey, number> = { speed: 260, range: 5200, damage: 680, agility: 56 };
