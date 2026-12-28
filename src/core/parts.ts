/** Raketenteile. Alles erfunden, nur Spielwerte. */

/** Fach im Regal der Werkstatt */
export type Shelf = 'nose' | 'body' | 'wings' | 'engine';
export const SHELVES: readonly Shelf[] = ['nose', 'body', 'wings', 'engine'];
export const SHELF_NAMES: Record<Shelf, string> = { nose: 'Warhead', body: 'Airframe', wings: 'Fins', engine: 'Propulsion' };

/** Teile, die hintereinander stecken */
export type SectionId =
  | 'nose-1' | 'nose-2' | 'nose-3' | 'nose-4' | 'nose-5' | 'nose-6'
  | 'body-1' | 'body-2' | 'body-3' | 'charge-1' | 'charge-2' | 'charge-3' | 'brain-1' | 'ballast-1'
  | 'engine-1' | 'engine-2' | 'engine-3' | 'engine-4' | 'engine-5';
/** Teile, die zu viert aussen am Rumpf sitzen: fin = bewegliche Ruder, wing = feste Flügel */
export type FinId = 'fin-1' | 'fin-2' | 'fin-3' | 'wing-1' | 'wing-2' | 'wing-3' | 'wing-4' | 'wing-5';
export type PartId = SectionId | FinId;

/** Material: Alu ist normal, Stahl hält mehr Flak aus, Carbon ist leicht und heikel */
export type Metal = 'steel' | 'carbon';
export const METALS: Record<Metal, { name: string; price: number; /** Gewicht der Hülle */ mass: number; /** Schaden durch Flak */ soft: number }> = {
  steel: { name: 'Steel', price: 400, mass: 1.35, soft: 0.72 },
  carbon: { name: 'Carbon', price: 1200, mass: 0.68, soft: 1.3 }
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
}
export const SPAN_STEP = 0.12;
export const LENGTH_STEP = 0.1;

interface Common {
  shelf: Shelf; name: string; price: number; /** Gewicht leer in kg */ mass: number; drag: number;
  /** kleinster und grösster Schritt für size */
  steps?: readonly [number, number];
}
export interface SectionPart extends Common {
  id: SectionId;
  kind: 'nose' | 'tank' | 'charge' | 'brain' | 'ballast' | 'engine';
  /** Länge in Metern */
  length: number;
  damage?: number;
  /** Treibstoff in kg und die Reichweite, die er etwa bringt */
  fuel?: number;
  range?: number;
  /** Tempo, das der Antrieb einer leichten Rakete gibt */
  power?: number;
  /** Antrieb: Reichweite mal so viel */
  thrift?: number;
  /** Antrieb: schwenkt und lenkt mit */
  turn?: number;
  /** Spitze: ab welchem Jet sie mitfliegt */
  jet?: 1 | 2 | 3 | 4;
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
  /** lange Flügel tragen weiter: Anteil mehr Reichweite */
  glide?: number;
}
export type Part = SectionPart | FinPart;

export const PARTS: readonly Part[] = [
  { id: 'nose-1', shelf: 'nose', kind: 'nose', name: 'Stub', price: 0, mass: 45, drag: 0.5, length: 0.56, damage: 60 },
  { id: 'nose-2', shelf: 'nose', kind: 'nose', name: 'Wedge', price: 250, mass: 75, drag: 0.3, length: 1.12, damage: 110, jet: 2 },
  { id: 'nose-3', shelf: 'nose', kind: 'nose', name: 'Hammer', price: 900, mass: 150, drag: 0.6, length: 0.92, damage: 240, jet: 3 },
  { id: 'nose-4', shelf: 'nose', kind: 'nose', name: 'Titan', price: 2400, mass: 260, drag: 0.7, length: 1.24, damage: 400, jet: 4 },
  { id: 'nose-5', shelf: 'nose', kind: 'nose', name: 'Needle', price: 500, mass: 55, drag: 0.2, length: 1.5, damage: 80, jet: 2 },
  { id: 'nose-6', shelf: 'nose', kind: 'nose', name: 'Chisel', price: 1600, mass: 205, drag: 0.5, length: 1.3, damage: 320, jet: 3 },
  { id: 'body-1', shelf: 'body', kind: 'tank', name: 'Tank S', price: 0, mass: 20, drag: 0.03, length: 0.9, fuel: 40, range: 580, steps: [0, 5] },
  { id: 'body-2', shelf: 'body', kind: 'tank', name: 'Tank M', price: 200, mass: 32, drag: 0.05, length: 1.5, fuel: 80, range: 1300, steps: [0, 7] },
  { id: 'body-3', shelf: 'body', kind: 'tank', name: 'Tank L', price: 800, mass: 45, drag: 0.07, length: 2.3, fuel: 135, range: 2360, steps: [0, 7] },
  { id: 'charge-1', shelf: 'body', kind: 'charge', name: 'Charge S', price: 300, mass: 55, drag: 0.02, length: 0.4, damage: 40, steps: [0, 3] },
  { id: 'charge-2', shelf: 'body', kind: 'charge', name: 'Charge M', price: 1000, mass: 120, drag: 0.03, length: 0.8, damage: 100, steps: [0, 3] },
  { id: 'charge-3', shelf: 'body', kind: 'charge', name: 'Charge L', price: 2200, mass: 205, drag: 0.04, length: 1.2, damage: 165, steps: [0, 3] },
  { id: 'brain-1', shelf: 'body', kind: 'brain', name: 'Guidance', price: 600, mass: 18, drag: 0.02, length: 0.36 },
  { id: 'ballast-1', shelf: 'body', kind: 'ballast', name: 'Ballast', price: 40, mass: 60, drag: 0.01, length: 0.2 },
  { id: 'fin-1', shelf: 'wings', kind: 'fin', name: 'Tail Fins', price: 0, mass: 10, drag: 0.06, reach: [0.2, 0.2], lift: 10, turn: 39, steps: [-2, 3] },
  { id: 'fin-2', shelf: 'wings', kind: 'fin', name: 'Broad Fins', price: 80, mass: 14, drag: 0.06, reach: [0.13, 0.17], lift: 13, turn: 48, steps: [-2, 3] },
  { id: 'fin-3', shelf: 'wings', kind: 'fin', name: 'Grid Fins', price: 350, mass: 24, drag: 0.13, reach: [0.11, 0.11], lift: 16, turn: 63, steps: [-2, 2] },
  { id: 'wing-1', shelf: 'wings', kind: 'wing', name: 'Strakes', price: 60, mass: 12, drag: 0.03, reach: [0.6, 0.6], lift: 6, turn: 0, steps: [-2, 4] },
  { id: 'wing-2', shelf: 'wings', kind: 'wing', name: 'Delta Wings', price: 120, mass: 22, drag: 0.05, reach: [0.76, 0.76], lift: 16, turn: 0, steps: [-2, 3] },
  { id: 'wing-3', shelf: 'wings', kind: 'wing', name: 'Cross Wings', price: 350, mass: 30, drag: 0.08, reach: [0.43, 0.43], lift: 20, turn: 0, steps: [-3, 0] },
  { id: 'wing-4', shelf: 'wings', kind: 'wing', name: 'Ring Wing', price: 480, mass: 20, drag: 0.05, reach: [0.2, 0.2], lift: 17, turn: 0, steps: [-2, 2] },
  { id: 'wing-5', shelf: 'wings', kind: 'wing', name: 'Folding Wings', price: 900, mass: 26, drag: 0.03, reach: [0.26, 0.8], lift: 12, turn: 0, glide: 0.16, steps: [-3, 0] },
  { id: 'engine-1', shelf: 'engine', kind: 'engine', name: 'Spark', price: 0, mass: 35, drag: 0, length: 0.52, power: 130 },
  { id: 'engine-2', shelf: 'engine', kind: 'engine', name: 'Gale', price: 300, mass: 50, drag: 0, length: 0.78, power: 178 },
  { id: 'engine-3', shelf: 'engine', kind: 'engine', name: 'Bolt', price: 1100, mass: 70, drag: 0.03, length: 0.9, power: 230 },
  { id: 'engine-4', shelf: 'engine', kind: 'engine', name: 'Turbojet', price: 650, mass: 55, drag: 0.05, length: 0.95, power: 136, thrift: 1.4 },
  { id: 'engine-5', shelf: 'engine', kind: 'engine', name: 'Vector', price: 2600, mass: 85, drag: 0.01, length: 0.86, power: 205, turn: 24 }
];

const BY_ID = new Map<string, Part>(PARTS.map((p) => [p.id, p]));
export const partById = (id: string): Part | undefined => BY_ID.get(id);
export const sectionPart = (id: SectionId): SectionPart => BY_ID.get(id) as SectionPart;
export const finPart = (id: FinId): FinPart => BY_ID.get(id) as FinPart;
export const isFin = (id: PartId): id is FinId => 'reach' in BY_ID.get(id)!;
/** Anteil des Gewichts, der Hülle ist und nicht Sprengstoff oder Maschine */
const SHELL: Record<Part['kind'], number> = { nose: 0.35, tank: 1, charge: 0.35, brain: 0.5, ballast: 0, engine: 0.5, fin: 1, wing: 1 };
export const hasMetal = (id: PartId): boolean => SHELL[BY_ID.get(id)!.kind] > 0;
const metalMass = (p: Part, metal?: Metal) => (metal ? 1 + (METALS[metal].mass - 1) * SHELL[p.kind] : 1);

/** Werte eines Rumpfteils mit seinen Anpassungen */
export function sectionOf(s: { readonly id: SectionId } & Trim): SectionPart {
  const p = sectionPart(s.id);
  if (!s.size && !s.metal) return p;
  // doppelt so lang = doppelt so viel drin; nie besser als mehr Teile
  const k = (p.length + (s.size ?? 0) * LENGTH_STEP) / p.length;
  const more = (v: number | undefined) => (v === undefined ? undefined : v * k);
  return {
    ...p, length: Math.round(p.length * k * 100) / 100, drag: p.drag * k, mass: p.mass * k * metalMass(p, s.metal),
    fuel: more(p.fuel), range: more(p.range), damage: p.damage === undefined ? undefined : Math.round(p.damage * k)
  };
}
/** Werte einer Flosse mit ihren Anpassungen; der Platz am Rumpf bleibt gleich */
export function finOf(f: { readonly id: FinId } & Trim): FinPart {
  const p = finPart(f.id);
  if (!f.size && !f.metal) return p;
  const k = spanOf(f.size);
  return { ...p, mass: p.mass * k * metalMass(p, f.metal), drag: p.drag * k ** 1.4, lift: p.lift * k ** 1.2, turn: p.turn * k ** 0.6, glide: (p.glide ?? 0) * k };
}
export const spanOf = (size = 0): number => 1 + size * SPAN_STEP;

/** Nur gültige Anpassungen, Normales weggelassen, immer gleiche Reihenfolge */
export function cleanTrim(id: PartId, t: Trim, metals: readonly Metal[] = ['steel', 'carbon']): Trim {
  const [lo, hi] = BY_ID.get(id)!.steps ?? [0, 0];
  const whole = (v: unknown, max: number) => (typeof v === 'number' && Number.isInteger(v) && v > 0 && v < max ? v : 0);
  const size = typeof t.size === 'number' && Number.isInteger(t.size) ? Math.min(hi, Math.max(lo, t.size)) : 0;
  const color = whole(t.color, COLORS.length);
  const wrap = whole(t.wrap, WRAPS.length);
  return {
    ...(size && { size }),
    ...(t.metal && metals.includes(t.metal) && hasMetal(id) && { metal: t.metal }),
    ...(color && { color }),
    ...(wrap && { wrap })
  };
}
/** Kürzel der Anpassungen, damit Gleiches gleich bleibt */
export const trimKey = (t: Trim): string => `${t.size ?? 0}${t.metal ?? ''}/${t.color ?? 0}${t.wrap ?? 0}`;

export const partsOf = (shelf: Shelf): Part[] => PARTS.filter((p) => p.shelf === shelf);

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
}
export type StatKey = 'speed' | 'range' | 'damage' | 'agility';
export const STAT_KEYS: readonly StatKey[] = ['speed', 'range', 'damage', 'agility'];
export const STAT_NAMES: Record<StatKey, string> = { speed: 'Speed', range: 'Range', damage: 'Damage', agility: 'Agility' };
export const STAT_UNITS: Record<StatKey, string> = { speed: 'kn', range: 'yd', damage: '', agility: '°/s' };
/** Volle Balkenlänge in der Werkstatt */
export const STAT_MAX: Record<StatKey, number> = { speed: 260, range: 5200, damage: 680, agility: 56 };
