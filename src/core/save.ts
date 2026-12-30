import { RUN_IDS, SALVOS, type RunId, type Salvo } from './attack.ts';
import { ALL_JETS, jetFor, type JetTier } from './jets.ts';
import { parseGrudge } from './grudge.ts';
import { drawContract, packContract, parseContract, proven, type Contract } from './contracts.ts';
import { NAVY_FISH, type Fish } from './sonar.ts';
import { cleanName, design as planOf, lacking, NAME_MAX, ROCKETS, type Craft } from './blueprint.ts';
import { fromLoadout, missing, parseDesign, STARTER, statsOf, type Design } from './design.ts';
import { cleanNumber, cleanTail, PAINTS, type Livery, type PaintId, type Paints } from './livery.ts';
import { NAVY_ISSUE, type Interceptor } from './planes.ts';
import { isPad, type PadId } from './pads.ts';
import { reachOf } from './watch.ts';
import { METALS, onBench, PARTS, partById, type Metal, type Part, type PartId } from './parts.ts';
import { newRibbons, RANKS, rankOf, RIBBONS, type Rank, type Ribbon } from './career.ts';
import { advance, CAMPAIGN, taskPay, tasksOf, watchEra, watchFrom, watchTo, type Task } from './campaign.ts';
import { DUTIES, FIRST_TWELVE, type CraftId, type DutyId } from './duties.ts';
import type { Mission } from './mission.ts';
import { DAILY, daily, draft, idOf, parseOrder, reward, SLOTS, type Order, type Reach } from './orders.ts';
import { blooded } from './first-day.ts';
import { earned, eraBefore, eraOf, FIRSTS, implied, inTime, jetsOf, knows, paidFor, techById, techOf, techOfMetal, watchScience, withNeeds, type Progress } from './research.ts';
import { ageAll, dropFilm, parseSats, SPACE_FIRSTS, type Sat } from './satellites.ts';
import { nextCost, parseRefits, type RefitId, type Refits } from './refit.ts';
import { isSite, SITES, siteById, type SiteId } from './sites.ts';
import { flagOpen, flagship, isRegion, REGIONS, type RegionId } from './regions.ts';
import { findShip, LAND, shipById, SHIPS, TARGETS, type LandId, type ShipDef, type TargetId } from './ships.ts';

export type Steering = 'finger' | 'tilt';
export interface Save extends Progress {
  version: 1;
  coins: number;
  /** Aufstieg: erfüllte Missionen des laufenden Zeitabschnitts, siehe campaign.ts */
  missions: string[];
  owned: PartId[];
  /** gekaufte Materialien, für alle Teile */
  metals: Metal[];
  /** kann auch unfertig sein */
  design: Design;
  /** Bauplan im Werfer gegen Flugzeuge; leer = Rakete der Navy */
  sam: string;
  /** Raketentorpedo gegen U-Boote: Name des Bauplans, '' = Navy */
  fish: string;
  /** Name dieser Rakete und die Mappe mit Bauplänen */
  craft: string;
  /** eigene Mappe; Entwürfe aus dem Versuchsbau dürfen Teile enthalten, die noch fehlen */
  crafts: Craft[];
  /** Versuchsbau: alles darf verbaut, aber nur auf dem Testgelände geflogen werden */
  proto: Design;
  protoName: string;
  /** Trägerrakete, ihr Name und ihre Mappe */
  rocket: Design;
  rocketName: string;
  rockets: Craft[];
  /** gespeicherte Baugruppen je Werkbank */
  kits: Craft[];
  rocketKits: Craft[];
  /** Satelliten im Dienst */
  sats: Sat[];
  /** eine Filmkapsel wartet darauf, gefangen zu werden */
  film: boolean;
  /** Startplätze, die uns gehören, und der gewählte */
  sites: SiteId[];
  site: SiteId;
  /** Umbauten am Schiff: Stufe je Bereich */
  refits: Refits;
  sunk: Partial<Record<TargetId, number>>;
  target: TargetId;
  /** statt des Ziels ist das Flaggschiff dieses Seegebiets gewählt */
  flag?: RegionId;
  /** versenkte Flaggschiffe je Seegebiet; sie zählen nicht als gewöhnliche Schiffe und schalten nichts frei */
  flags: Partial<Record<RegionId, number>>;
  /** meiste Schiffe in einer Endlosfahrt */
  patrol?: number;
  /** Bestmarken, die schon Punkte brachten */
  firsts: string[];
  /** beste Note je bestandener Wache, nach ihrem Namen */
  marks: Partial<Record<DutyId, number>>;
  /** Befehle am Brett ('' = Platz frei) und wie viele schon ausgegeben wurden */
  orders: string[];
  orderNo: number;
  /** Bauauftrag am Schwarzen Brett der Werkstatt, sein Laufzettel und wie viele schon geliefert sind */
  contract: string;
  /** Schiffe, die uns entwischt sind, siehe core/grudge.ts */
  grudges: string[];
  contractNo: number;
  contracts: number;
  /** Tagesbefehl: Datum, Befehl, erledigt */
  daily: { day: string; id: string; done: boolean };
  /** erfüllte Befehle und Tagesbefehle */
  ordersDone: number;
  dailies: number;
  /** Treffer hintereinander, jetzt und die längste Serie */
  streak: number;
  best: number;
  ribbons: string[];
  /** Dienstgrad, der schon gefeiert ist */
  rank: number;
  /** alles, was wir versenkt oder abgeschossen haben, auch auf Wache */
  kills: Partial<Record<Trophy, number>>;
  steering: Steering;
  /** der Führer durch den ersten Flug hat ausgedient, siehe first-day.ts */
  guided: boolean;
  sound: boolean;
  /** Lautstärke 0,05…1 */
  volume: number;
  /** Angriffsplan: Anflug, Raketen auf einmal, Flugzeug (fehlt = das neueste) */
  run: RunId;
  salvo: Salvo;
  plane?: JetTier;
  /** Startort in der Zentrale (fehlt = Schiff) */
  pad?: PadId;
  /** Hangar: Lackierung je Flugzeug (fehlt = ab Werk), Bordnummer und Heckkennung */
  paint?: Paints;
  livery?: Livery;
}

const KEY = 'missile-forge';
/** Kopie des letzten Spielstands vor dem Baukasten */
export const BACKUP = 'missile-forge-1.2';
/** … und vor der Forschung */
export const BACKUP_2 = 'missile-forge-2.2';
/** … und als die Noten noch nach der Reihenfolge gespeichert waren */
export const BACKUP_3 = 'missile-forge-2.5';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Erste Trägerrakete; ihre Teile gibt es mit dem Raumfahrtprogramm */
export const FIRST_ROCKET: Design = planOf(ROCKETS[0]!.text);
export const newSave = (): Save => ({
  version: 1, era: 0, missions: [], coins: 0, owned: PARTS.filter((p) => p.price === 0 && !p.space).map((p) => p.id),
  metals: [], design: STARTER, sam: '', fish: '', craft: 'Trainer', crafts: [], proto: STARTER, protoName: 'Prototype', rocket: FIRST_ROCKET, rocketName: ROCKETS[0]!.name, rockets: [], kits: [], rocketKits: [], sats: [], sites: ['cape'], site: 'cape', refits: {}, sunk: {}, target: 'dinghy', science: 0, tech: [], firsts: [], marks: {},
  orders: [], orderNo: 0, film: false, grudges: [], contract: '', contractNo: 0, contracts: 0, daily: { day: '', id: '', done: false }, ordersDone: 0, dailies: 0, streak: 0, best: 0, ribbons: [], rank: 0, kills: {}, flags: {}, steering: 'finger', guided: false, sound: true, volume: 1, run: 'level', salvo: 1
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

/** Für Mappe und Versuchsbau: alles, was es gibt */
const MISSILE_PARTS: readonly PartId[] = PARTS.filter((p) => !p.space).map((p) => p.id);
const ROCKET_PARTS: readonly PartId[] = PARTS.filter((p) => onBench(p, true)).map((p) => p.id);
const EVERY_METAL = Object.keys(METALS) as Metal[];
/** Spielstand, wie ihn der Versuchsbau sieht: alles gehört uns */
export const testbed = (save: Save): Save => {
  // nur, was es zu dieser Zeit schon gibt
  let [era, parts, metals]: [number, readonly PartId[], readonly Metal[]] = [-1, [], []];
  const now = () => {
    if (era === save.era) return;
    era = save.era;
    parts = MISSILE_PARTS.filter((id) => inTime(save, techOf(id)));
    metals = EVERY_METAL.filter((m) => inTime(save, techOfMetal(m)));
  };
  return new Proxy(save, { get: (s, key) => (key === 'owned' ? (now(), parts) : key === 'metals' ? (now(), metals) : Reflect.get(s, key)) });
};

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
  const flags = (raw.flags ?? {}) as Record<string, unknown>;
  for (const { id } of REGIONS) {
    const n = count(flags[id]);
    if (n) save.flags[id] = n;
  }
  capture(save);
  if (Array.isArray(raw.owned)) {
    for (const id of raw.owned) {
      for (const next of WAS[String(id)] ?? [id]) {
        const part = typeof next === 'string' ? partById(next) : undefined;
        // Beute gehört nur, wem das Flaggschiff gehört hat
        if (part && !part.loot && !save.owned.includes(part.id)) save.owned.push(part.id);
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
    const plan = parseDesign(design, MISSILE_PARTS, EVERY_METAL);
    if (plan && cleanName(name)) keep(save, { name: cleanName(name), design: plan });
  }
  if (raw.proto !== undefined) {
    save.proto = parseDesign(raw.proto, MISSILE_PARTS, EVERY_METAL) ?? STARTER;
    save.protoName = cleanName(raw.protoName) || 'Prototype';
  }
  const sunk = (raw.sunk ?? {}) as Record<string, unknown>;
  for (const ship of TARGETS) {
    const n = count(sunk[ship.id]);
    if (n) save.sunk[ship.id] = n;
  }
  const target = findShip(String(raw.target));
  if (target && isUnlocked(save, target.id)) save.target = target.id;
  if (count(raw.patrol)) save.patrol = count(raw.patrol);
  if (isRegion(raw.flag) && flagOpen(raw.flag, save.sunk)) save.flag = raw.flag;
  const passed = (g: unknown): g is number => typeof g === 'number' && g >= PASS && g <= 6;
  if (raw.marks && typeof raw.marks === 'object') {
    for (const { id } of DUTIES) {
      const g = (raw.marks as Record<string, unknown>)[id];
      if (passed(g)) save.marks[id] = g;
    }
  } else if (Array.isArray(raw.grades)) {
    // bis Stand 2.5: der Reihe nach, zwölf Wachen
    for (const [i, id] of FIRST_TWELVE.entries()) {
      const g: unknown = raw.grades[i];
      if (!passed(g)) break;
      save.marks[id] = g;
    }
  }
  // Gekauftes bleibt immer benutzbar: es gilt als erforscht, samt allem davor
  save.tech = Array.isArray(raw.tech) ? withNeeds([...raw.tech.map(String), ...paidFor(save.owned, save.metals)]) : implied(save.owned, save.metals, [save.design, ...save.crafts.map((c) => c.design)].filter((d) => !lacking(d, save).length));
  save.science = Array.isArray(raw.tech) ? count(raw.science) : earned(save.sunk, save.marks);
  // ohne Missionen gespeichert: Was schon offen war, bleibt offen, und alle Zeiten davor gelten als geschafft
  save.era = raw.era === undefined ? Math.max(eraBefore(save.tech, Object.keys(save.sunk).length + Object.keys(save.marks).length > 0), watchEra(DUTIES.findLastIndex((d) => save.marks[d.id]) + 1))
    : Math.max(Math.min(CAMPAIGN.length, count(raw.era)), ...save.tech.map((id) => eraOf(techById(id)!.year)));
  if (Array.isArray(raw.missions) && count(raw.era) === save.era) save.missions = tasksOf(save).filter((t) => (raw.missions as unknown[]).includes(t.name)).map((t) => t.name);
  grantFree(save);
  if (raw.rocket !== undefined) {
    save.rocket = parseDesign(raw.rocket, save.owned, save.metals, true) ?? FIRST_ROCKET;
    save.rocketName = cleanName(raw.rocketName) || 'Untitled';
  }
  for (const c of Array.isArray(raw.rockets) ? raw.rockets.slice(0, CRAFTS_MAX) : []) {
    const { name, design } = (c ?? {}) as Record<string, unknown>;
    const plan = parseDesign(design, ROCKET_PARTS, EVERY_METAL, true);
    if (plan && cleanName(name)) keep(save, { name: cleanName(name), design: plan }, 'rockets');
  }
  for (const [folder, own] of [['kits', false], ['rocketKits', true]] as const) {
    for (const c of Array.isArray(raw[folder]) ? raw[folder].slice(0, CRAFTS_MAX) : []) {
      const { name, design } = (c ?? {}) as Record<string, unknown>;
      const chunk = parseDesign(design, own ? save.owned : MISSILE_PARTS, own ? save.metals : EVERY_METAL, own, true);
      if (chunk?.length && cleanName(name)) keep(save, { name: cleanName(name), design: chunk }, folder);
    }
  }
  save.sam = cleanName(raw.sam);
  save.fish = cleanName(raw.fish);
  save.sats = parseSats(raw.sats);
  save.film = raw.film === true;
  if (Array.isArray(raw.sites)) save.sites = SITES.filter((x) => !x.price || (raw.sites as unknown[]).includes(x.id)).map((x) => x.id);
  if (isSite(raw.site) && save.sites.includes(raw.site)) save.site = raw.site;
  save.refits = parseRefits(raw.refits);
  if (Array.isArray(raw.firsts)) save.firsts = [...FIRSTS, ...SPACE_FIRSTS].filter((f) => (raw.firsts as unknown[]).includes(f.id)).map((f) => f.id);
  if (Array.isArray(raw.orders)) save.orders = raw.orders.slice(0, SLOTS).map((x) => (parseOrder(x) ? String(x) : ''));
  if (parseContract(raw.contract)) save.contract = String(raw.contract);
  if (Array.isArray(raw.grudges)) save.grudges = raw.grudges.filter((g: unknown): g is string => !!parseGrudge(g)).slice(0, 2);
  for (const key of ['orderNo', 'ordersDone', 'dailies', 'streak', 'best', 'contractNo', 'contracts'] as const) save[key] = count(raw[key]);
  save.best = Math.max(save.best, save.streak);
  const { day, id, done } = (raw.daily ?? {}) as Record<string, unknown>;
  if (typeof day === 'string' && /^\d{4}-\d\d-\d\d$/.test(day) && parseOrder(id)) save.daily = { day, id: String(id), done: done === true };
  const kills = (raw.kills ?? {}) as Record<string, unknown>;
  for (const id of TROPHIES) {
    const n = Math.max(count(kills[id]), id in save.sunk ? save.sunk[id as TargetId]! : 0);
    if (n) save.kills[id] = n;
  }
  if (Array.isArray(raw.ribbons)) save.ribbons = RIBBONS.filter((r) => (raw.ribbons as unknown[]).includes(r.id)).map((r) => r.id);
  // älterer Stand: Dienstgrad und Bänder gelten ohne Feier als schon verliehen
  if (raw.rank === undefined) {
    newRibbons(save.ribbons, save);
    save.rank = rankOf(save);
  } else save.rank = Math.min(RANKS.length - 1, count(raw.rank));
  if (raw.steering === 'tilt') save.steering = 'tilt';
  // ältere Spielstände kennen das Feld nicht: Wer schon getroffen oder umgebaut hat, braucht keinen Führer
  save.guided = raw.guided === undefined ? blooded(save) || save.era > 0 || JSON.stringify(save.design) !== JSON.stringify(STARTER) : raw.guided === true;
  if (RUN_IDS.includes(raw.run as RunId)) save.run = raw.run as RunId;
  if (SALVOS.includes(raw.salvo as Salvo)) save.salvo = raw.salvo as Salvo;
  if (ALL_JETS.includes(raw.plane as JetTier)) save.plane = raw.plane as JetTier;
  if (isPad(raw.pad) && raw.pad !== 'ship') save.pad = raw.pad;
  const paint = (raw.paint ?? {}) as Record<string, unknown>;
  for (const tier of ALL_JETS) if (PAINTS.some((x) => x.id === paint[tier] && x.id !== 'factory')) (save.paint ??= {})[tier] = paint[tier] as PaintId;
  const livery = raw.livery as Partial<Record<keyof Livery, unknown>> | undefined;
  if (typeof livery?.number === 'string' && typeof livery.tail === 'string') save.livery = { number: cleanNumber(livery.number), tail: cleanTail(livery.tail) };
  // ältere Spielstände kennen das Feld nicht: Ton an
  if (raw.sound === false) save.sound = false;
  if (typeof raw.volume === 'number' && raw.volume > 0 && raw.volume < 1) save.volume = Math.max(0.05, raw.volume);
  return save;
}

export function loadSave(store: Store): Save {
  try {
    const text = store.getItem(KEY);
    if (text && !text.includes('"design"') && store.getItem(BACKUP) === null) store.setItem(BACKUP, text);
    if (text?.includes('"design"') && !text.includes('"tech"') && store.getItem(BACKUP_2) === null) store.setItem(BACKUP_2, text);
    if (text?.includes('"grades"') && !text.includes('"marks"') && store.getItem(BACKUP_3) === null) store.setItem(BACKUP_3, text);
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

/** Was im Erkennungsbuch eine Seite hat: Kriegsschiffe, Frachter der Gegenseite, Angreifer aus der Luft, U-Boote und Ziele an Land */
export type Trophy = CraftId | LandId;
export const TROPHIES: readonly Trophy[] = [...SHIPS.map((s) => s.id), 'freighter', 'attack', 'bomber', 'sub', ...LAND.map((s) => s.id)];
export function countKill(save: Pick<Save, 'kills'>, id: Trophy): void {
  if (TROPHIES.includes(id)) save.kills[id] = (save.kills[id] ?? 0) + 1;
}

/** Woraus Befehle entstehen dürfen */
export const openings = (save: Save): Reach => ({
  tech: save.tech, science: save.science, era: save.era, ships: SHIPS.filter((s) => isUnlocked(save, s.id)).map((s) => s.id), land: LAND.filter((s) => isUnlocked(save, s.id)).map((s) => s.id), duties: DUTIES.slice(0, openTo(save) + 1).map((d) => d.id)
});
/** Was ausser diesem Platz noch am Brett hängt, samt Tagesbefehl */
const others = (save: Save, slot: number): Order[] => [...save.orders.filter((_, i) => i !== slot), save.daily.done ? '' : save.daily.id].flatMap((x) => parseOrder(x) ?? []);
/** Leere Plätze am Brett füllen, dazu der Befehl des Tages. Nur zwischen zwei Einsätzen, nie mittendrin. */
export function postOrders(save: Save, day: string): void {
  const reach = openings(save);
  if (save.daily.day !== day) save.daily = { day, id: idOf(daily(day, reach, save.orders)), done: false };
  for (let slot = 0; slot < SLOTS; slot++) if (!parseOrder(save.orders[slot])) save.orders[slot] = idOf(draft(slot, ++save.orderNo, reach, others(save, slot)));
  if (!parseContract(save.contract)) newContract(save);
}
/** ab so vielen Teilen im Lager und nach dem ersten Kutter meldet sich das Bureau of Ordnance */
export const BUREAU_FROM = 8;
export function newContract(save: Save): void {
  const owned = save.owned.filter((id) => !partById(id)!.space);
  if (owned.length < BUREAU_FROM || !save.sunk.trawler) return;
  const worth = Math.max(...openings(save).ships.map((id) => shipById(id).reward));
  const next = drawContract(++save.contractNo, { owned, jet: jetFor(jetsOf(save)), worth, now: save.design });
  if (next) save.contract = packContract(next);
}
/** Geliefert: Auftrag abhaken, Punkte gutschreiben; die Coins verbucht, wer abrechnet */
export function deliver(save: Save, m: Mission): Contract | null {
  const c = parseContract(save.contract);
  if (!c || !proven(c, m)) return null;
  save.contract = '';
  save.contracts++;
  save.science += c.science;
  return c;
}
/** anderen Befehl verlangen */
export function swapOrder(save: Save, slot: number): void {
  const old = save.orders[slot];
  // nie gleich wieder derselbe
  for (let i = 0; i < 6 && save.orders[slot] === old; i++) save.orders[slot] = idOf(draft(slot, ++save.orderNo, openings(save), others(save, slot)));
}
export interface Carried { order: Order; daily: boolean; coins: number; science: number; /** Mission des Aufstiegs */ task?: Task; /** letzte Mission ihrer Zeit: Dieser Abschnitt beginnt jetzt */ opened?: number }
/** Erfüllte Befehle abhaken und die Forschungspunkte gutschreiben; die Coins verbucht, wer abrechnet */
export function carryOut(save: Save, met: (o: Order) => boolean): Carried[] {
  const out: Carried[] = [];
  for (const [slot, id] of save.orders.entries()) {
    const order = parseOrder(id);
    if (!order || !met(order)) continue;
    save.orders[slot] = '';
    save.ordersDone++;
    out.push({ order, daily: false, ...reward(order) });
  }
  const order = parseOrder(save.daily.id);
  if (order && !save.daily.done && met(order)) {
    save.daily.done = true;
    save.dailies++;
    const { coins, science } = reward(order);
    out.push({ order, daily: true, coins: coins * DAILY, science: science * DAILY });
  }
  const { done, era, opened } = advance(save, met);
  for (const task of done) out.push({ order: task.order, daily: false, task, ...taskPay(era) });
  if (opened !== null) out.at(-1)!.opened = opened;
  for (const c of out) save.science += c.science;
  return out;
}
/** Nach dem Verbuchen: neue Bänder und eine Beförderung samt Antrittsgeld */
export interface Honors { ribbons: Ribbon[]; rank: Rank | null }
export function honors(save: Save, m?: Mission): Honors {
  const ribbons = newRibbons(save.ribbons, save, m);
  const now = rankOf(save);
  if (now <= save.rank) return { ribbons, rank: null };
  for (let i = save.rank + 1; i <= now; i++) save.coins += RANKS[i]!.pay;
  save.rank = now;
  return { ribbons, rank: RANKS[now]! };
}

/** Ein Schiff ist frei, sobald das kleinere davor einmal versenkt wurde. */
export function isUnlocked(save: Save, id: TargetId): boolean {
  const { opens } = shipById(id);
  if (opens) return (save.sunk[opens] ?? 0) > 0;
  const i = SHIPS.findIndex((s) => s.id === id);
  return i === 0 || (i > 0 && (save.sunk[SHIPS[i - 1]!.id] ?? 0) > 0);
}

/** das gewählte Ziel, auch ein Flaggschiff */
export const aimOf = (save: Pick<Save, 'target' | 'flag'>): ShipDef => (save.flag ? flagship(save.flag) : shipById(save.target));
/** Ziel wählen; was noch nicht offen ist, ändert nichts */
export function takeAim(save: Save, ship: Pick<ShipDef, 'id' | 'flag'>): boolean {
  if (ship.flag ? !flagOpen(ship.flag, save.sunk) : !isUnlocked(save, ship.id)) return false;
  if (ship.flag) save.flag = ship.flag;
  else {
    save.target = ship.id;
    delete save.flag;
  }
  return true;
}

/** Teile ohne Preis kommen mit ihrem Projekt */
export function grantFree(save: Save): void {
  for (const p of PARTS) if (!p.price && !save.owned.includes(p.id) && knows(save, techOf(p.id))) save.owned.push(p.id);
}
/** Teile von versenkten Flaggschiffen ins Regal legen; zurück kommt, was neu ist */
export function capture(save: Save): Part[] {
  const fresh = PARTS.filter((p) => p.loot && save.flags[p.loot] && !save.owned.includes(p.id));
  save.owned.push(...fresh.map((p) => p.id));
  return fresh;
}
/** Einmal kaufen, beliebig oft verbauen */
export function buy(save: Save, id: PartId): boolean {
  const part = partById(id);
  if (!part || part.loot || save.owned.includes(id) || save.coins < part.price || !knows(save, techOf(id))) return false;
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

/** nächste Stufe eines Umbaus kaufen */
export function buyRefit(save: Save, id: RefitId): boolean {
  const cost = nextCost(save.refits, id);
  if (cost === null || save.coins < cost) return false;
  save.coins -= cost;
  save.refits[id] = (save.refits[id] ?? 0) + 1;
  return true;
}

/** Bestellung für einen Entwurf: was noch fehlt, was es kostet und das erste Projekt, das erst erforscht werden muss */
export interface Bill { parts: PartId[]; metals: Metal[]; price: number; tech: string | null; /** Beute, die noch fehlt: das geht nur über das Flaggschiff dieses Gebiets */ loot: RegionId | null }
export function orderFor(save: Save, design: Design): Bill {
  const need = lacking(design, save);
  const parts = need.filter((id): id is PartId => !(id in METALS));
  const metals = need.filter((id): id is Metal => id in METALS);
  const loot = parts.map((id) => partById(id)!.loot).find(Boolean) ?? null;
  const sold = parts.filter((id) => !partById(id)!.loot);
  const open = [...sold.map(techOf), ...metals.map(techOfMetal)].filter((t) => !knows(save, t)).sort((a, b) => a.year - b.year)[0];
  return { parts, metals, price: sold.reduce((n, id) => n + partById(id)!.price, 0) + metals.reduce((n, m) => n + METALS[m].price, 0), tech: open?.id ?? null, loot };
}
/** alles Fehlende auf einmal kaufen */
export function placeOrder(save: Save, design: Design): boolean {
  const { parts, metals, price, tech, loot } = orderFor(save, design);
  if (tech || loot || save.coins < price) return false;
  return parts.every((id) => buy(save, id)) && metals.every((m) => buyMetal(save, m));
}

export const CRAFTS_MAX = 40;
/** Bauplan ablegen; gleicher Name ersetzt den alten. false = Mappe voll */
export function keep(save: Save, craft: Craft, folder: 'crafts' | 'rockets' | 'kits' | 'rocketKits' = 'crafts'): boolean {
  const list = save[folder];
  const i = list.findIndex((c) => c.name.toLowerCase() === craft.name.toLowerCase());
  if (i < 0 && list.length >= CRAFTS_MAX) return false;
  if (i < 0) list.push(craft);
  else list[i] = craft;
  return true;
}

/** Freier Name für einen Bauplan von aussen: ein gleich benannter anderer bleibt erhalten */
export function freeName(list: readonly Craft[], { name, design }: Craft): string {
  const same = JSON.stringify(design);
  for (let n = 1; ; n++) {
    const tail = n > 1 ? ` ${n}` : '';
    const text = cleanName(name.slice(0, NAME_MAX - tail.length) + tail);
    const old = list.find((c) => c.name.toLowerCase() === text.toLowerCase());
    if (!old || JSON.stringify(old.design) === same) return text;
  }
}

/** Was gegen Flugzeuge in den Werfer passt: die Rakete der Navy, die von der Werkbank und die ganze Mappe */
export function interceptors(save: Pick<Save, 'design' | 'craft' | 'crafts' | 'owned' | 'metals'>): Interceptor[] {
  const own = [{ name: save.craft, design: save.design }, ...save.crafts.filter((c) => c.name !== save.craft)];
  return [NAVY_ISSUE, ...own.filter((c) => !missing(c.design) && !lacking(c.design, save).length).map(({ name, design }) => {
    const stats = statsOf(design);
    return { name, stats, reach: Math.min(5200, reachOf(stats.range)) };
  })];
}
/** gibt es den gewählten Bauplan nicht mehr, liefert die Navy */
export const loadedSam = (save: Parameters<typeof interceptors>[0] & Pick<Save, 'sam'>): Interceptor => interceptors(save).find((x) => x.name === save.sam) ?? NAVY_ISSUE;

/** Was gegen U-Boote in den Werfer passt: die Rakete der Navy und eigene Baupläne mit Torpedospitze */
export function fishers(save: Parameters<typeof interceptors>[0]): Fish[] {
  const own = [{ name: save.craft, design: save.design }, ...save.crafts.filter((c) => c.name !== save.craft)];
  return [NAVY_FISH, ...own.filter((c) => !missing(c.design) && !lacking(c.design, save).length).map(({ name, design }) => ({ name, stats: statsOf(design) })).filter((c) => c.stats.effect === 'torpedo')
    .map(({ name, stats }) => ({ name, speed: Math.round(stats.speed * 3.2), reach: Math.min(5600, reachOf(stats.range)) }))];
}
export const loadedFish = (save: Parameters<typeof fishers>[0] & Pick<Save, 'fish'>): Fish => fishers(save).find((x) => x.name === save.fish) ?? NAVY_FISH;

export function buyMetal(save: Save, metal: Metal): boolean {
  if (save.metals.includes(metal) || save.coins < METALS[metal].price || !knows(save, techOfMetal(metal))) return false;
  save.coins -= METALS[metal].price;
  save.metals.push(metal);
  return true;
}

/** ab dieser Note gilt eine Wache als bestanden */
const PASS = 4;
/** beste Note, 0 = noch nicht bestanden */
export const markOf = (save: Pick<Save, 'marks'>, level: number): number => save.marks[DUTIES[level]!.id] ?? 0;
/** Bis zu dieser Wache darf man wählen: eine nach der letzten bestandenen. Später eingefügte Wachen davor sind offen. */
export function openTo(save: Pick<Save, 'marks' | 'era'>): number {
  const last = DUTIES.findLastIndex((d) => save.marks[d.id]);
  // die Zeit bestimmt, was es schon gibt; einmal bestanden bleibt offen, und die Wache der Mission ist es immer
  return Math.min(DUTIES.length - 1, Math.max(last, watchFrom(save.era), Math.min(last + 1, watchTo(save.era))));
}
/** die nächste Aufgabe: die erste noch nicht bestandene */
export const nextUp = (save: Pick<Save, 'marks'>): number => {
  const i = DUTIES.findIndex((d) => !save.marks[d.id]);
  return i < 0 ? DUTIES.length - 1 : i;
};

/** Forschungspunkte, die diese Wache jetzt bringen würde */
export const shiftScience = (save: Save, level: number, grade: number): number => (level > openTo(save) ? 0 : watchScience(level, grade, markOf(save, level)));
/** Schicht verbuchen: Coins, Forschungspunkte und beste Note; true = zum ersten Mal bestanden, und es geht weiter */
export function bookShift(save: Save, level: number, grade: number, coins: number): boolean {
  save.coins += Math.max(0, Math.round(coins));
  save.science += shiftScience(save, level, grade);
  if (dropFilm(save.sats)) save.film = true;
  ageAll(save.sats);
  if (grade < PASS || level > openTo(save)) return false;
  const before = markOf(save, level);
  save.marks[DUTIES[level]!.id] = Math.max(before, grade);
  return !before && level + 1 < DUTIES.length;
}
