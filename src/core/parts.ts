/** Raketenteile. Alles erfunden, nur Spielwerte. */

/** Fach im Regal der Werkstatt */
export type Shelf = 'nose' | 'body' | 'wings' | 'engine';
export const SHELVES: readonly Shelf[] = ['nose', 'body', 'wings', 'engine'];
export const SHELF_NAMES: Record<Shelf, string> = { nose: 'Spitze', body: 'Rumpf', wings: 'Flügel', engine: 'Antrieb' };

/** Teile, die hintereinander stecken */
export type SectionId =
  | 'nose-1' | 'nose-2' | 'nose-3' | 'nose-4'
  | 'body-1' | 'body-2' | 'body-3' | 'charge-1' | 'charge-2' | 'brain-1'
  | 'engine-1' | 'engine-2' | 'engine-3';
/** Teile, die zu viert aussen am Rumpf sitzen: fin = bewegliche Ruder, wing = feste Flügel */
export type FinId = 'fin-1' | 'fin-2' | 'fin-3' | 'wing-1' | 'wing-2' | 'wing-3';
export type PartId = SectionId | FinId;

interface Common { shelf: Shelf; name: string; price: number; /** Gewicht leer in kg */ mass: number; drag: number }
export interface SectionPart extends Common {
  id: SectionId;
  kind: 'nose' | 'tank' | 'charge' | 'brain' | 'engine';
  /** Länge in Metern */
  length: number;
  damage?: number;
  /** Treibstoff in kg und die Reichweite, die er etwa bringt */
  fuel?: number;
  range?: number;
  /** Tempo, das der Antrieb einer leichten Rakete gibt */
  power?: number;
}
export interface FinPart extends Common {
  id: FinId;
  kind: 'fin' | 'wing';
  /** Platz am Rumpf vor und hinter der Mitte in Metern */
  reach: readonly [number, number];
  /** Auftrieb: zieht den Druckpunkt zu sich */
  lift: number;
  /** Kraft der Ruder, 0 = fest */
  turn: number;
}
export type Part = SectionPart | FinPart;

export const PARTS: readonly Part[] = [
  { id: 'nose-1', shelf: 'nose', kind: 'nose', name: 'Stummel', price: 0, mass: 45, drag: 0.5, length: 0.56, damage: 60 },
  { id: 'nose-2', shelf: 'nose', kind: 'nose', name: 'Keil', price: 250, mass: 75, drag: 0.3, length: 1.12, damage: 110 },
  { id: 'nose-3', shelf: 'nose', kind: 'nose', name: 'Hammer', price: 900, mass: 150, drag: 0.6, length: 0.92, damage: 240 },
  { id: 'nose-4', shelf: 'nose', kind: 'nose', name: 'Titan', price: 2400, mass: 260, drag: 0.7, length: 1.24, damage: 400 },
  { id: 'body-1', shelf: 'body', kind: 'tank', name: 'Tank S', price: 0, mass: 20, drag: 0.03, length: 0.9, fuel: 40, range: 580 },
  { id: 'body-2', shelf: 'body', kind: 'tank', name: 'Tank M', price: 200, mass: 32, drag: 0.05, length: 1.5, fuel: 80, range: 1300 },
  { id: 'body-3', shelf: 'body', kind: 'tank', name: 'Tank L', price: 800, mass: 45, drag: 0.07, length: 2.3, fuel: 135, range: 2360 },
  { id: 'charge-1', shelf: 'body', kind: 'charge', name: 'Ladung S', price: 300, mass: 55, drag: 0.02, length: 0.4, damage: 40 },
  { id: 'charge-2', shelf: 'body', kind: 'charge', name: 'Ladung M', price: 1000, mass: 120, drag: 0.03, length: 0.8, damage: 100 },
  { id: 'brain-1', shelf: 'body', kind: 'brain', name: 'Elektronik', price: 600, mass: 18, drag: 0.02, length: 0.36 },
  { id: 'fin-1', shelf: 'wings', kind: 'fin', name: 'Ruder', price: 0, mass: 10, drag: 0.06, reach: [0.2, 0.2], lift: 10, turn: 39 },
  { id: 'fin-2', shelf: 'wings', kind: 'fin', name: 'Breit', price: 80, mass: 14, drag: 0.06, reach: [0.13, 0.17], lift: 13, turn: 48 },
  { id: 'fin-3', shelf: 'wings', kind: 'fin', name: 'Gitter', price: 350, mass: 24, drag: 0.13, reach: [0.11, 0.11], lift: 16, turn: 63 },
  { id: 'wing-1', shelf: 'wings', kind: 'wing', name: 'Leiste', price: 60, mass: 12, drag: 0.03, reach: [0.6, 0.6], lift: 6, turn: 0 },
  { id: 'wing-2', shelf: 'wings', kind: 'wing', name: 'Delta', price: 120, mass: 22, drag: 0.05, reach: [0.76, 0.76], lift: 16, turn: 0 },
  { id: 'wing-3', shelf: 'wings', kind: 'wing', name: 'Kreuz', price: 350, mass: 30, drag: 0.08, reach: [0.43, 0.43], lift: 20, turn: 0 },
  { id: 'engine-1', shelf: 'engine', kind: 'engine', name: 'Funke', price: 0, mass: 35, drag: 0, length: 0.52, power: 130 },
  { id: 'engine-2', shelf: 'engine', kind: 'engine', name: 'Sturm', price: 300, mass: 50, drag: 0, length: 0.78, power: 178 },
  { id: 'engine-3', shelf: 'engine', kind: 'engine', name: 'Blitz', price: 1100, mass: 70, drag: 0.03, length: 0.9, power: 230 }
];

const BY_ID = new Map<string, Part>(PARTS.map((p) => [p.id, p]));
export const partById = (id: string): Part | undefined => BY_ID.get(id);
export const sectionPart = (id: SectionId): SectionPart => BY_ID.get(id) as SectionPart;
export const finPart = (id: FinId): FinPart => BY_ID.get(id) as FinPart;
export const isFin = (id: PartId): id is FinId => 'reach' in BY_ID.get(id)!;
export const partsOf = (shelf: Shelf): Part[] => PARTS.filter((p) => p.shelf === shelf);

/** speed m/s · range m · damage Punkte · agility Grad/s */
export interface Stats {
  speed: number;
  range: number;
  damage: number;
  agility: number;
  /** 0 = fliegt ruhig … 1 = kaum zu halten */
  wobble: number;
}
export type StatKey = 'speed' | 'range' | 'damage' | 'agility';
export const STAT_KEYS: readonly StatKey[] = ['speed', 'range', 'damage', 'agility'];
export const STAT_NAMES: Record<StatKey, string> = { speed: 'Tempo', range: 'Reichweite', damage: 'Schaden', agility: 'Wendigkeit' };
export const STAT_UNITS: Record<StatKey, string> = { speed: 'm/s', range: 'm', damage: '', agility: '°/s' };
/** Volle Balkenlänge in der Werkstatt */
export const STAT_MAX: Record<StatKey, number> = { speed: 240, range: 4200, damage: 560, agility: 56 };
