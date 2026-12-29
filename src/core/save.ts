import { cleanName, design as planOf, ROCKETS, type Craft } from './blueprint.ts';
import { fromLoadout, parseDesign, STARTER, type Design } from './design.ts';
import { METALS, PARTS, partById, type Metal, type PartId } from './parts.ts';
import { DUTIES } from './duties.ts';
import { earned, FIRSTS, implied, knows, paidFor, techOf, techOfMetal, watchScience, withNeeds, type Progress } from './research.ts';
import { ageAll, parseSats, SPACE_FIRSTS, type Sat } from './satellites.ts';
import { isSite, SITES, siteById, type SiteId } from './sites.ts';
import { SHIPS, shipById, type ShipId } from './ships.ts';

export type Steering = 'finger' | 'tilt';
export interface Save extends Progress {
  version: 1;
  coins: number;
  owned: PartId[];
  /** gekaufte Materialien, für alle Teile */
  metals: Metal[];
  /** kann auch unfertig sein */
  design: Design;
  /** Name dieser Rakete und die Mappe mit Bauplänen */
  craft: string;
  crafts: Craft[];
  /** Trägerrakete, ihr Name und ihre Mappe */
  rocket: Design;
  rocketName: string;
  rockets: Craft[];
  /** Satelliten im Dienst */
  sats: Sat[];
  /** Startplätze, die uns gehören, und der gewählte */
  sites: SiteId[];
  site: SiteId;
  sunk: Partial<Record<ShipId, number>>;
  target: ShipId;
  /** Bestmarken, die schon Punkte brachten */
  firsts: string[];
  /** beste Note je bestandener Schicht der Zentrale, der Reihe nach */
  grades: number[];
  steering: Steering;
  sound: boolean;
}

const KEY = 'missile-forge';
/** Kopie des letzten Spielstands vor dem Baukasten */
export const BACKUP = 'missile-forge-1.2';
/** … und vor der Forschung */
export const BACKUP_2 = 'missile-forge-2.2';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Erste Trägerrakete; ihre Teile gibt es mit dem Raumfahrtprogramm */
export const FIRST_ROCKET: Design = planOf(ROCKETS[0]!.text);
export const newSave = (): Save => ({
  version: 1, coins: 0, owned: PARTS.filter((p) => p.price === 0 && !p.space).map((p) => p.id),
  metals: [], design: STARTER, craft: 'Trainer', crafts: [], rocket: FIRST_ROCKET, rocketName: ROCKETS[0]!.name, rockets: [], sats: [], sites: ['cape'], site: 'cape', sunk: {}, target: 'dinghy', science: 0, tech: [], firsts: [], grades: [], steering: 'finger', sound: true
});

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** Bis Stand 1.2 waren Ruder und Flügel ein Teil */
const WAS: Record<string, PartId[]> = { 'wings-1': ['fin-1'], 'wings-2': ['fin-2', 'wing-2'], 'wings-3': ['fin-3', 'wing-3'] };

/** Rakete aus einem Stand vor dem Baukasten */
function oldDesign(raw: Record<string, unknown>, owned: PartId[]): Design {
  // der lange Körper besteht jetzt aus Tank L und Tank M
  if (owned.includes('body-3') && !owned.includes('body-2')) owned.push('body-2');
  const old = (raw.loadout ?? {}) as Record<string, unknown>;
  const had = (slot: string) => {
    const id = String(old[slot]);
    return id.startsWith(`${slot}-`) && (WAS[id] ?? [id]).every((p) => owned.includes(p as PartId)) ? id : `${slot}-1`;
  };
  return fromLoadout({ nose: had('nose'), body: had('body'), wings: had('wings'), engine: had('engine') });
}

/** Nimmt nur, was gültig ist; Kaputtes fällt auf den Anfang zurück. */
export function parseSave(text: string | null): Save {
  const save = newSave();
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text ?? '') as Record<string, unknown>;
  } catch {
    return save;
  }
  if (!raw || typeof raw !== 'object' || raw.version !== 1) return save;
  save.coins = count(raw.coins);
  if (Array.isArray(raw.owned)) {
    for (const id of raw.owned) {
      for (const next of WAS[String(id)] ?? [id]) {
        const part = typeof next === 'string' ? partById(next) : undefined;
        if (part && !save.owned.includes(part.id)) save.owned.push(part.id);
      }
    }
  }
  const metals = Array.isArray(raw.metals) ? raw.metals : [];
  save.metals = (Object.keys(METALS) as Metal[]).filter((m) => metals.includes(m));
  if (raw.design === undefined) save.design = oldDesign(raw, save.owned);
  else save.design = parseDesign(raw.design, save.owned, save.metals) ?? STARTER;
  // Stand vor den Bauplänen: ein eigener Entwurf heisst nicht wie der mitgelieferte
  save.craft = cleanName(raw.craft) || (JSON.stringify(save.design) === JSON.stringify(STARTER) ? save.craft : 'Untitled');
  for (const c of Array.isArray(raw.crafts) ? raw.crafts.slice(0, CRAFTS_MAX) : []) {
    const { name, design } = (c ?? {}) as Record<string, unknown>;
    const plan = parseDesign(design, save.owned, save.metals);
    if (plan && cleanName(name)) keep(save, { name: cleanName(name), design: plan });
  }
  const sunk = (raw.sunk ?? {}) as Record<string, unknown>;
  for (const ship of SHIPS) {
    const n = count(sunk[ship.id]);
    if (n) save.sunk[ship.id] = n;
  }
  const target = shipById(String(raw.target));
  if (target && isUnlocked(save, target.id)) save.target = target.id;
  if (Array.isArray(raw.grades)) {
    const list = raw.grades.slice(0, DUTIES.length);
    const bad = list.findIndex((g) => typeof g !== 'number' || !(g >= 4 && g <= 6));
    save.grades = list.slice(0, bad < 0 ? undefined : bad) as number[];
  }
  // Gekauftes bleibt immer benutzbar: es gilt als erforscht, samt allem davor
  save.tech = Array.isArray(raw.tech) ? withNeeds([...raw.tech.map(String), ...paidFor(save.owned, save.metals)]) : implied(save.owned, save.metals, [save.design, ...save.crafts.map((c) => c.design)]);
  save.science = Array.isArray(raw.tech) ? count(raw.science) : earned(save.sunk, save.grades);
  grantFree(save);
  if (raw.rocket !== undefined) {
    save.rocket = parseDesign(raw.rocket, save.owned, save.metals, true) ?? FIRST_ROCKET;
    save.rocketName = cleanName(raw.rocketName) || 'Untitled';
  }
  for (const c of Array.isArray(raw.rockets) ? raw.rockets.slice(0, CRAFTS_MAX) : []) {
    const { name, design } = (c ?? {}) as Record<string, unknown>;
    const plan = parseDesign(design, save.owned, save.metals, true);
    if (plan && cleanName(name)) keep(save, { name: cleanName(name), design: plan }, 'rockets');
  }
  save.sats = parseSats(raw.sats);
  if (Array.isArray(raw.sites)) save.sites = SITES.filter((x) => !x.price || (raw.sites as unknown[]).includes(x.id)).map((x) => x.id);
  if (isSite(raw.site) && save.sites.includes(raw.site)) save.site = raw.site;
  if (Array.isArray(raw.firsts)) save.firsts = [...FIRSTS, ...SPACE_FIRSTS].filter((f) => (raw.firsts as unknown[]).includes(f.id)).map((f) => f.id);
  if (raw.steering === 'tilt') save.steering = 'tilt';
  // ältere Spielstände kennen das Feld nicht: Ton an
  if (raw.sound === false) save.sound = false;
  return save;
}

export function loadSave(store: Store): Save {
  try {
    const text = store.getItem(KEY);
    if (text && !text.includes('"design"') && store.getItem(BACKUP) === null) store.setItem(BACKUP, text);
    if (text?.includes('"design"') && !text.includes('"tech"') && store.getItem(BACKUP_2) === null) store.setItem(BACKUP_2, text);
    return parseSave(text);
  } catch {
    return newSave();
  }
}

export function storeSave(store: Store, save: Save): boolean {
  try {
    store.setItem(KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

/** Ein Schiff ist frei, sobald das kleinere davor einmal versenkt wurde. */
export function isUnlocked(save: Save, id: ShipId): boolean {
  const i = SHIPS.findIndex((s) => s.id === id);
  return i === 0 || (i > 0 && (save.sunk[SHIPS[i - 1]!.id] ?? 0) > 0);
}

/** Teile ohne Preis kommen mit ihrem Projekt */
export function grantFree(save: Save): void {
  for (const p of PARTS) if (!p.price && !save.owned.includes(p.id) && knows(save, techOf(p.id))) save.owned.push(p.id);
}
/** Einmal kaufen, beliebig oft verbauen */
export function buy(save: Save, id: PartId): boolean {
  const part = partById(id);
  if (!part || save.owned.includes(id) || save.coins < part.price || !knows(save, techOf(id))) return false;
  save.coins -= part.price;
  save.owned.push(id);
  return true;
}

export function buySite(save: Save, id: SiteId): boolean {
  const { price } = siteById(id);
  if (save.sites.includes(id) || save.coins < price) return false;
  save.coins -= price;
  save.sites.push(id);
  return true;
}

export const CRAFTS_MAX = 40;
/** Bauplan ablegen; gleicher Name ersetzt den alten. false = Mappe voll */
export function keep(save: Save, craft: Craft, folder: 'crafts' | 'rockets' = 'crafts'): boolean {
  const list = save[folder];
  const i = list.findIndex((c) => c.name.toLowerCase() === craft.name.toLowerCase());
  if (i < 0 && list.length >= CRAFTS_MAX) return false;
  if (i < 0) list.push(craft);
  else list[i] = craft;
  return true;
}

export function buyMetal(save: Save, metal: Metal): boolean {
  if (save.metals.includes(metal) || save.coins < METALS[metal].price || !knows(save, techOfMetal(metal))) return false;
  save.coins -= METALS[metal].price;
  save.metals.push(metal);
  return true;
}

/** Forschungspunkte, die diese Wache jetzt bringen würde */
export const shiftScience = (save: Save, level: number, grade: number): number => (level > save.grades.length ? 0 : watchScience(level, grade, save.grades[level] ?? 0));
/** Schicht verbuchen: Coins, Forschungspunkte und beste Note; true = neue Schicht frei */
export function bookShift(save: Save, level: number, grade: number, coins: number): boolean {
  save.coins += Math.max(0, Math.round(coins));
  save.science += shiftScience(save, level, grade);
  ageAll(save.sats);
  if (grade < 4 || level > save.grades.length) return false;
  const next = level === save.grades.length;
  save.grades[level] = Math.max(save.grades[level] ?? 0, grade);
  return next && level + 1 < DUTIES.length;
}
