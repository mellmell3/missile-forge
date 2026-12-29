/**
 * Bauaufträge des Bureau of Ordnance: zwei oder drei Werte, die eine Rakete zugleich erreichen muss, bewiesen durch einen Treffer.
 * Jeder Auftrag entsteht aus einer Rakete, die sich mit den eigenen Teilen wirklich bauen lässt; er ist also immer zu schaffen.
 */
import { balanceOf, layout, lengthOf, mount, MAX_LENGTH, plain, report, stagesOf, statsOf, type Design, partsIn, piecesIn } from './design.ts';
import { tooMuch, type JetDef } from './jets.ts';
import { partById, PARTS, type FinId, type PartId, type SectionId, type SectionPart } from './parts.ts';
import type { Mission } from './mission.ts';
import { feet, knots, num, pounds, yards } from './units.ts';

export type SpecKey = 'mass' | 'long' | 'range' | 'speed' | 'damage' | 'agility' | 'parts' | 'stages' | 'has';
export type Spec = { key: Exclude<SpecKey, 'has'>; n: number } | { key: 'has'; part: PartId };
export interface Contract {
  /** Deckname */
  word: string;
  specs: readonly Spec[];
  coins: number;
  science: number;
}

interface Rule {
  /** Wert der Rakete in der Einheit der Anzeige */
  of(design: Design, stats: ReturnType<typeof statsOf>): number;
  /** Obergrenze statt Mindestwert */
  most?: true;
  /** auf so viel gerundet; so viel Luft lässt der Auftrag; Vergleichsgrösse für die Suche */
  step: number;
  slack: number;
  full: number;
  text(n: number): string;
}
const WORDY = ['Zero', 'One', 'Two', 'Three', 'Four'];
export const SPECS: Record<Exclude<SpecKey, 'has'>, Rule> = {
  mass: { of: (d) => pounds(balanceOf(d).mass), most: true, step: 25, slack: 0.05, full: 1700, text: (n) => `Under ${num(n)} lb` },
  long: { of: (d) => feet(lengthOf(d)), most: true, step: 1, slack: 0.02, full: 22, text: (n) => `Under ${n} ft` },
  range: { of: (_, s) => yards(s.range), step: 100, slack: 0.06, full: 6500, text: (n) => `${num(n)} yd range` },
  speed: { of: (_, s) => knots(s.speed), step: 10, slack: 0.04, full: 560, text: (n) => `${n} kn` },
  damage: { of: (_, s) => s.damage, step: 10, slack: 0.05, full: 700, text: (n) => `Damage ${n}` },
  agility: { of: (_, s) => s.agility, step: 1, slack: 0.06, full: 50, text: (n) => `Agility ${n} °/s` },
  parts: { of: (d) => piecesIn(d).length, most: true, step: 1, slack: 0, full: 14, text: (n) => `${n} parts at most` },
  stages: { of: (d) => stagesOf(d).length, step: 1, slack: 0, full: 3, text: (n) => `${WORDY[n] ?? n} stages` }
};
const KEYS = Object.keys(SPECS) as (keyof typeof SPECS)[];

export const specText = (s: Spec): string => (s.key === 'has' ? `Built with ${partById(s.part)!.name}` : SPECS[s.key].text(s.n));
/** Welche Bedingungen dieser Bau erfüllt, der Reihe nach */
export function checked({ specs }: Pick<Contract, 'specs'>, design: Design): boolean[] {
  const stats = report(design).some((i) => i.level === 'stop') ? null : statsOf(design);
  return specs.map((s) => {
    if (s.key === 'has') return partsIn(design).includes(s.part);
    if (!stats) return false;
    const { of, most } = SPECS[s.key];
    const value = of(design, stats);
    return most ? value <= s.n : value >= s.n;
  });
}
export const fits = (c: Pick<Contract, 'specs'>, design: Design): boolean => checked(c, design).every(Boolean);
/** Bewiesen ist es, wenn genau so eine Rakete in diesem Einsatz getroffen hat */
export const proven = (c: Contract, m: Mission): boolean => m.shots.some((s) => (s.outcome === 'hit' || s.outcome === 'sunk') && !!s.design && fits(c, s.design));

const WORDS = ['LANTERN', 'BLUEBIRD', 'TIN DRUM', 'CASTAWAY', 'IRON KITE', 'NIGHTJAR', 'SAWTOOTH', 'WINDFALL', 'PAPER MOON', 'LONGSHOT', 'SNOWSHOE', 'FIREFLY', 'DRAGNET', 'HIGH NOON', 'CROSSBOW', 'STARLING', 'GREY GOOSE', 'JACKKNIFE', 'OVERCOAT', 'SKYLARK', 'QUICKSAND', 'TELLTALE', 'BIG DIPPER', 'HORNPIPE'] as const;

/** Spielstand: LANTERN|mass:650,range:3000|450|12 */
export const packContract = (c: Contract): string => [c.word, c.specs.map((s) => `${s.key}:${s.key === 'has' ? s.part : s.n}`).join(), c.coins, c.science].join('|');
export function parseContract(text: unknown): Contract | null {
  if (typeof text !== 'string') return null;
  const [word = '', list = '', coins, science] = text.split('|');
  const specs = list.split(',').flatMap((x): Spec[] => {
    const [key, v = ''] = x.split(':');
    if (key === 'has') return partById(v) && !partById(v)!.space ? [{ key, part: v as PartId }] : [];
    const known = KEYS.find((k) => k === key);
    const n = Number(v);
    return known && Number.isInteger(n) && n > 0 && n < 20_000 ? [{ key: known, n }] : [];
  });
  const whole = (x: unknown, most: number) => Math.min(most, Math.max(0, Math.round(Number(x)) || 0));
  if (!(WORDS as readonly string[]).includes(word) || specs.length < 2 || specs.length > 3 || specs.length !== list.split(',').length) return null;
  return { word, specs, coins: whole(coins, 9000), science: whole(science, 99) };
}

/** Eine zufällige Rakete aus den eigenen Teilen, die ruhig fliegt und die das Flugzeug tragen kann */
export function wildCraft(owned: readonly PartId[], random: () => number, jet?: JetDef, needs?: PartId): Design | null {
  // leere Spitze und Minitank bleiben draussen: Damit wird kein Auftrag besser
  const have = PARTS.filter((p) => !p.space && p.id !== 'nose-14' && p.id !== 'body-6' && owned.includes(p.id) && !(jet && 'jet' in p && (p.jet ?? 1) > jet.carry.nose));
  const of = (...kinds: string[]) => have.filter((p): p is SectionPart => 'length' in p && kinds.includes(p.kind)).map((p) => p.id as SectionId);
  const rings = have.filter((p) => 'reach' in p);
  const steer = rings.filter((p) => 'turn' in p && (p.turn ?? 0) > 0).map((p) => p.id as FinId);
  const wings = rings.filter((p) => 'kind' in p && p.kind === 'wing').map((p) => p.id as FinId);
  const [noses, tanks, engines, extras, splits] = [of('nose'), of('tank'), of('engine'), of('charge', 'brain', 'seek'), of('split')];
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  if (!noses.length || !tanks.length || !engines.length || !steer.length) return null;
  for (let tries = 0; tries < 120; tries++) {
    const ids: SectionId[] = [pick(noses)];
    if (extras.length) for (let i = Math.floor(random() * 2.6); i > 0; i--) ids.push(pick(extras));
    for (let i = 1 + Math.floor(random() * 2.4); i > 0; i--) ids.push(pick(tanks));
    ids.push(pick(engines));
    if (splits.length && random() < 0.3) ids.push(pick(splits), pick(tanks), pick(engines));
    if (needs && !ids.includes(needs as SectionId) && sectionLike(needs)) {
      const kind = (partById(needs) as SectionPart).kind;
      const at = ids.findIndex((id) => (partById(id) as SectionPart).kind === kind);
      if (at < 0) ids.splice(1, 0, needs as SectionId);
      else ids[at] = needs as SectionId;
    }
    let design: Design = ids.map((id) => plain(id));
    if (lengthOf(design) > Math.min(MAX_LENGTH, jet?.carry.length ?? MAX_LENGTH)) continue;
    // Leitwerk an jede Stufe, Flügel nur manchmal
    const { hull } = layout(design);
    const cut = stagesOf(design).length > 1 ? hull[1] - lengthOf(design.slice(stagesOf(design)[1]!.from)) : null;
    const put = (id: FinId, z: number) => { design = mount(design, id, z) ?? design; };
    if (cut !== null) put(pick(steer), cut - 0.24);
    put(needs && steer.includes(needs as FinId) ? (needs as FinId) : pick(steer), hull[1] - 0.2 - random() * 0.12);
    if (wings.length && (random() < 0.4 || wings.includes(needs as FinId))) put(wings.includes(needs as FinId) ? (needs as FinId) : pick(wings), hull[0] + (hull[1] - hull[0]) * (0.4 + random() * 0.3));
    if (needs && !partsIn(design).includes(needs)) continue;
    if ((jet && tooMuch(jet, design)) || report(design).length || !statsOf(design).damage) continue;
    return design;
  }
  return null;
}
const sectionLike = (id: PartId): boolean => 'length' in partById(id)!;

/** Name für eine zufällige Rakete */
export const wildName = (random: () => number): string => WORDS[Math.floor(random() * WORDS.length)]!.toLowerCase().replace(/\b./g, (c) => c.toUpperCase());

/** Zufall aus einer Zahl: gleiche Zahl, gleicher Auftrag */
const roll = (seed: number): (() => number) => {
  let s = (Math.imul(seed ^ 0x2f6b9d1, 0x5851f42d) >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
/** Was sich gegenseitig im Weg steht, ergibt gute Aufgaben */
const THEMES: readonly (readonly (keyof typeof SPECS)[])[] = [
  ['mass', 'range'], ['speed', 'mass'], ['damage', 'mass'], ['range', 'damage'], ['agility', 'damage'], ['long', 'damage'],
  ['parts', 'range'], ['speed', 'range'], ['long', 'speed'], ['mass', 'range', 'agility'], ['speed', 'damage', 'long'], ['stages', 'long', 'range'], ['stages', 'mass', 'speed']
];
const DRAWS = 45;
export interface Shop {
  owned: readonly PartId[];
  jet: JetDef;
  /** Prämie des grössten offenen Schiffs */
  worth: number;
  /** die Rakete auf der Werkbank soll es nicht schon können */
  now: Design;
}
export function drawContract(seed: number, { owned, jet, worth, now }: Shop): Contract | null {
  const random = roll(seed);
  const word = WORDS[seed % WORDS.length]!;
  let spare: Contract | null = null;
  for (let tries = 0; tries < 6; tries++) {
    const theme = THEMES[Math.floor(random() * THEMES.length)]!;
    // ab und zu muss ein bestimmtes Teil hinein
    const trial = random() < 0.3 ? PARTS.filter((p) => !p.space && p.price > 0 && owned.includes(p.id) && 'kind' in p && ['engine', 'nose', 'wing', 'seek'].includes(p.kind) && !['nose-11', 'nose-12'].includes(p.id)) : [];
    const part = trial.length ? trial[Math.floor(random() * trial.length)]!.id : undefined;
    let best: { design: Design; score: number } | null = null;
    for (let i = 0; i < DRAWS; i++) {
      const design = wildCraft(owned, random, jet, part);
      if (!design) continue;
      const stats = statsOf(design);
      const score = theme.reduce((n, k) => n + ((SPECS[k].most ? -1 : 1) * SPECS[k].of(design, stats)) / SPECS[k].full, 0);
      if ((!theme.includes('stages') || stagesOf(design).length > 1) && (!best || score > best.score)) best = { design, score };
    }
    if (!best) continue;
    const { design } = best;
    const stats = statsOf(design);
    const specs: Spec[] = theme.slice(0, part ? 2 : 3).map((key) => {
      const { of, most, step, slack } = SPECS[key];
      const v = of(design, stats);
      return { key, n: Math.max(step, most ? Math.ceil((v * (1 + slack)) / step) * step : Math.floor((v * (1 - slack)) / step) * step) };
    });
    if (part) specs.push({ key: 'has', part });
    const contract = { word, specs, coins: Math.max(100, Math.round((worth * (0.1 + 0.16 * specs.length)) / 10) * 10), science: 4 + 3 * specs.length };
    if (!fits(contract, now)) return contract;
    spare ??= contract;
  }
  return spare;
}
