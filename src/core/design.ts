/**
 * Baukasten: Eine Rakete ist ein Stapel aus Teilen, vorne die Spitze, hinten der Antrieb.
 * Ruder und Flügel sitzen zu viert aussen an einem Rumpfteil und wandern mit ihm mit.
 * Alle Funktionen geben einen neuen Bauplan zurück; null = passt nicht.
 */
import {
  cleanTrim, DROPS, finOf, finPart, isFin, METALS, partById, sectionOf, sectionPart,
  type FinId, type Metal, type PartId, type SectionId, type Stats, type Trim
} from './parts.ts';
import { FALLS, faultOf, plumbing, tiltOf, WEAK, type Fault } from './faults.ts';

/** at = Mitte der Flosse in Metern ab Vorderkante des Teils, an dem sie sitzt */
export interface Fin extends Trim { readonly id: FinId; readonly at: number }
export interface Section extends Trim { readonly id: SectionId; readonly fins: readonly Fin[] }
/** Flossenkranz ohne festen Platz, mit seinen Anpassungen */
export type Loose = { readonly id: FinId } & Trim;
export type Design = readonly Section[];
/** Ein Teil im Bauplan: das Teil selbst oder eine Flosse daran */
export interface Spot { readonly section: number; readonly fin?: number }

/** Länger passt die Rakete unter kein Flugzeug */
export const MAX_LENGTH = 6.6;
/** Durchmesser, Mass für die Flugruhe */
export const CALIBER = 0.45;
const SNAP = 0.05;
/** Luft zwischen zwei Flossenkränzen */
const GAP = 0.02;
/** Lagen sind auf Zentimeter gerundet */
const ROUND = 0.011;

const kindOf = (s: Section | undefined) => (s ? sectionPart(s.id).kind : undefined);
export const plain = (id: SectionId, trim: Trim = {}): Section => ({ id, ...cleanTrim(id, trim), fins: [] });
const loose = (item: FinId | Loose): Loose => (typeof item === 'string' ? { id: item } : item);
/** + 0 macht aus -0 eine gewöhnliche Null */
const cents = (v: number) => Math.round(v * 100) / 100 + 0;

export interface Layout {
  length: number;
  /** Vorderkante jedes Teils, gemessen ab der Spitze */
  starts: number[];
  /** Bereich mit glatter Rumpfwand, nur dort halten Flossen */
  hull: readonly [number, number];
  /** dasselbe je Stufe, von vorn nach hinten */
  zones: (readonly [number, number])[];
  fins: { spot: Spot; id: FinId; item: Fin; z: number }[];
}
export function layout(design: Design): Layout {
  let z = 0;
  const starts: number[] = [];
  const fins: Layout['fins'] = [];
  const zones: [number, number][] = [];
  let zone: [number, number] | null = null;
  design.forEach((s, section) => {
    const { length, kind } = sectionOf(s);
    starts.push(z);
    // hinter Trennring und Antrieb fängt eine neue Rumpfwand an
    if (kind === 'split' || kind === 'engine') zone = null;
    else if (kind !== 'nose') {
      if (zone) (zone as [number, number])[1] = z + length;
      else zones.push(zone = [z, z + length]);
    }
    s.fins.forEach((f, fin) => fins.push({ spot: { section, fin }, id: f.id, item: f, z: z + f.at }));
    z += length;
  });
  // ohne Rumpf: die Naht hinter der Spitze
  const seam = kindOf(design[0]) === 'nose' ? sectionPart(design[0]!.id).length : 0;
  if (!zones.length) zones.push([seam, seam]);
  return { length: z, starts, hull: [zones[0]![0], zones.at(-1)![1]], zones, fins: fins.sort((a, b) => a.z - b.z) };
}
export const lengthOf = (design: Design): number => design.reduce((n, s) => n + sectionOf(s).length, 0);

/** Stufen von vorn nach hinten, from und to einschliesslich. Der Trennring gehört zur Stufe hinter ihm. */
export interface Stage { readonly from: number; readonly to: number }
export function stagesOf(design: Design): Stage[] {
  const out: Stage[] = [];
  let from = 0;
  design.forEach((s, i) => {
    if (kindOf(s) !== 'split' || i === 0) return;
    out.push({ from, to: i - 1 });
    from = i;
  });
  out.push({ from, to: design.length - 1 });
  return out;
}
export const stageAt = (design: Design, section: number): number => Math.max(0, stagesOf(design).findIndex((s) => section >= s.from && section <= s.to));
/** Nummer, wie man sie nennt: Stufe 1 brennt zuerst, also ganz hinten */
export const stageNumber = (design: Design, stage: number): number => stagesOf(design).length - stage;
/** Spitze zuoberst, je Stufe höchstens ein Antrieb am Ende, danach nur noch ein Trennring. part = Baugruppe: darf mit einem Trennring anfangen */
function inOrder(design: Design, part = false): boolean {
  let motor = false;
  return design.every((s, i) => {
    const kind = kindOf(s);
    if (kind === 'nose') return i === 0;
    if (kind === 'split') {
      motor = false;
      return i > 0 ? kindOf(design[i - 1]) !== 'split' : part;
    }
    if (motor) return false;
    motor = kind === 'engine';
    return true;
  });
}

/** Freier Platz für eine Flosse, so nah wie möglich bei z (ab der Spitze) */
function freeSpot(design: Design, id: FinId, z: number): number | null {
  const { zones, fins } = layout(design);
  const [front, back] = finPart(id).reach;
  let best: number | null = null;
  for (const zone of zones) {
    const at = spotIn(zone, fins, front, back, z);
    if (at !== null && (best === null || Math.abs(at - z) < Math.abs(best - z))) best = at;
  }
  return best;
}
function spotIn(zone: readonly [number, number], fins: Layout['fins'], front: number, back: number, z: number): number | null {
  const lo = zone[0] + front;
  const hi = zone[1] - back;
  if (hi < lo - ROUND) return null;
  const free = (at: number) => at > lo - ROUND && at < hi + ROUND && fins.every((f) => {
    const [a, b] = finPart(f.id).reach;
    return at + back + GAP < f.z - a + ROUND || at - front - GAP > f.z + b - ROUND;
  });
  if (free(z)) return z;
  const want = Math.min(hi, Math.max(lo, z));
  const tries = [want, lo, hi];
  for (let at = lo; at < hi; at += SNAP) tries.push(at);
  for (const f of fins) {
    const [a, b] = finPart(f.id).reach;
    tries.push(f.z - a - back - GAP, f.z + b + front + GAP);
  }
  let best: number | null = null;
  for (const at of tries) {
    if (!free(at)) continue;
    if (best === null || Math.abs(at - want) < Math.abs(best - want)) best = at;
  }
  return best;
}

/** own = Teil, an dem die Flosse schon sitzt; sonst das, dessen Vorderkante davor liegt */
function hang(design: Design, item: Loose, z: number, own?: number): Design {
  return hung(design, item, z, own).design;
}
/** Bauplan mit dem Teil und wo es jetzt sitzt */
export interface Placed { design: Design; spot: Spot }
function hung(design: Design, item: Loose, z: number, own?: number): Placed {
  const { starts } = layout(design);
  let host = own ?? 0;
  if (own === undefined) design.forEach((s, i) => {
    const kind = kindOf(s);
    if (kind !== 'nose' && kind !== 'engine' && kind !== 'split' && z >= starts[i]! - 1e-6) host = i;
  });
  const fin: Fin = { id: item.id, ...cleanTrim(item.id, item), at: cents(z - starts[host]!) };
  const fins = [...design[host]!.fins, fin].sort((a, b) => a.at - b.at);
  return { design: design.map((s, i) => (i === host ? { ...s, fins } : s)), spot: { section: host, fin: fins.indexOf(fin) } };
}

/** Flosse an die nächste freie Stelle bei z hängen, in 5-cm-Schritten */
export function mountAt(design: Design, item: FinId | Loose, z: number, step = SNAP): Placed | null {
  const fin = loose(item);
  const start = layout(design).hull[0];
  const at = freeSpot(design, fin.id, start + Math.round((z - start) / step) * step);
  return at === null ? null : hung(design, fin, at);
}
export const mount = (design: Design, item: FinId | Loose, z: number): Design | null => mountAt(design, item, z)?.design ?? null;

/** Nach dem Umstecken: Flossen, die sich jetzt in die Quere kommen, rutschen zur nächsten freien Stelle */
function tidy(design: Design): Design {
  const { fins } = layout(design);
  let out: Design = design.map((s) => ({ ...s, fins: [] }));
  // zuerst alles, was bleiben kann, sonst schiebt die vorderste Flosse alle anderen weiter
  const later: typeof fins = [];
  for (const f of fins) {
    const at = freeSpot(out, f.id, f.z);
    if (at !== null && Math.abs(at - f.z) < ROUND) out = hang(out, f.item, f.z, f.spot.section);
    else later.push(f);
  }
  for (const f of later) {
    const at = freeSpot(out, f.id, f.z);
    if (at !== null) out = hang(out, f.item, at);
  }
  return out;
}

/** Stelle im Stapel: index und Lage ab der Spitze */
export interface Slot { index: number; z: number }
/** Stellen, an denen diese Teile (eines oder ein Stück Rakete) hineinpassen. Spitze und Antrieb ersetzen ihren Vorgänger in der Stufe. */
export function slots(design: Design, chunk: readonly Section[], free = false): Slot[] {
  const { starts, length } = layout(design);
  const slot = (index: number): Slot => ({ index, z: starts[index] ?? length });
  // frei gebaut: an jede Naht. Nur eine Spitze hat vorne nichts zum Anstecken.
  if (free) {
    if (kindOf(chunk[0]) === 'nose') return [slot(0)];
    return Array.from({ length: design.length + 1 }, (_, i) => slot(i)).filter(({ index }) => index > 0 || kindOf(design[0]) !== 'nose');
  }
  if (chunk.length === 1) {
    const kind = kindOf(chunk[0]);
    if (kind === 'nose') return [slot(0)];
    if (kind === 'engine') return stagesOf(design).map(({ to }) => slot(kindOf(design[to]) === 'engine' ? to : to + 1));
  }
  if (kindOf(chunk[0]) === 'nose') return [slot(0)];
  return Array.from({ length: design.length + 1 }, (_, i) => slot(i)).filter(({ index }) => inOrder([...design.slice(0, index), ...chunk, ...design.slice(index)]));
}
/** Stellen für ein einfaches Rumpfteil */
export const joints = (design: Design): Slot[] => slots(design, [plain('ballast-1')]);

/** Teile einsetzen, an der passenden Stelle, die am nächsten bei index liegt. null = zu lang oder nirgends Platz */
export function insertAt(design: Design, chunk: readonly Section[], index = Infinity, free = false): Placed | null {
  const places = slots(design, chunk, free);
  if (!places.length) return null;
  const { index: at } = places.reduce((a, b) => (Math.abs(b.index - index) < Math.abs(a.index - index) || index === Infinity ? b : a));
  const kind = chunk.length === 1 ? kindOf(chunk[0]) : undefined;
  let swap = (kind === 'nose' || (kind === 'engine' && !free)) && kindOf(design[at]) === kind ? 1 : 0;
  // eine ganze vorderste Stufe löst die alte ab; ihr Antrieb bleibt, wenn die neue keinen hat
  if (free) swap = kindOf(chunk[0]) === 'nose' && kindOf(design[0]) === 'nose' ? 1 : 0;
  else if (chunk.length > 1 && kindOf(chunk[0]) === 'nose' && design.length) {
    const { to } = stagesOf(design)[0]!;
    swap = to + (kindOf(design[to]) === 'engine' && kindOf(chunk.at(-1)) !== 'engine' ? 0 : 1);
  }
  const out = [...design.slice(0, at), ...chunk, ...design.slice(at + swap)];
  return lengthOf(out) > MAX_LENGTH + 1e-6 ? null : { design: tidy(out), spot: { section: at } };
}
export const insert = (design: Design, item: SectionId | Section, index = Infinity): Design | null =>
  insertAt(design, [typeof item === 'string' ? plain(item) : item], index)?.design ?? null;

/** So viele Teile gehen mit, wenn man dieses abnimmt: ein Trennring hinter einem Antrieb nimmt seine ganze Stufe mit */
export function chunkAt(design: Design, section: number, free = false): readonly Section[] {
  if (free) return design.slice(section, section + 1);
  if (kindOf(design[section]) !== 'split' || kindOf(design[section - 1]) !== 'engine') return design.slice(section, section + 1);
  const { from, to } = stagesOf(design).find((s) => s.from === section)!;
  return design.slice(from, to + 1);
}
export function remove(design: Design, spot: Spot, free = false): Design {
  if (spot.fin !== undefined) return design.map((s, i) => (i === spot.section ? { ...s, fins: s.fins.filter((_, k) => k !== spot.fin) } : s));
  const count = chunkAt(design, spot.section, free).length;
  const rest = design.filter((_, i) => i < spot.section || i >= spot.section + count);
  if (free) return tidy(rest);
  // ein Trennring braucht vorne etwas zum Abtrennen
  return tidy(rest.filter((s, i) => kindOf(s) !== 'split' || (i > 0 && kindOf(rest[i - 1]) !== 'split')));
}

export const itemAt = (design: Design, spot: Spot): Section | Fin | undefined =>
  (spot.fin === undefined ? design[spot.section] : design[spot.section]?.fins[spot.fin]);
export const idAt = (design: Design, spot: Spot): PartId | undefined => itemAt(design, spot)?.id;

/** Beim Austauschen übernimmt das neue Teil Lack und Material des alten, nicht aber die Grösse */
export function heir(design: Design, id: PartId, stage = stagesOf(design).length - 1): Trim {
  const { kind } = partById(id)!;
  const { from, to } = stagesOf(design)[stage]!;
  const old = isFin(id) ? layout(design).fins.filter((f) => finPart(f.id).kind === kind && f.spot.section >= from && f.spot.section <= to).at(-1)?.item
    : kind === 'nose' ? design.find((s) => kindOf(s) === kind) : kind === 'engine' ? design.slice(from, to + 1).find((s) => kindOf(s) === kind) : undefined;
  return cleanTrim(id, { ...old, size: undefined, count: undefined, turn: undefined });
}

/** Teil anpassen; null = würde zu lang. Flossen in der hinteren Hälfte bleiben hinten. */
export function trimAt(design: Design, spot: Spot, change: Trim): Design | null {
  const item = itemAt(design, spot);
  if (!item) return null;
  const trim = cleanTrim(item.id, { ...item, ...change });
  if ('at' in item) {
    const fin: Fin = { id: item.id, ...trim, at: item.at };
    return design.map((s, i) => (i === spot.section ? { ...s, fins: s.fins.map((f, k) => (k === spot.fin ? fin : f)) } : s));
  }
  const next: Section = { id: item.id, ...trim, fins: item.fins };
  const was = sectionOf(item).length;
  const grown = sectionOf(next).length - was;
  const fins = grown ? item.fins.map((f) => ({ ...f, at: f.at > was / 2 ? cents(f.at + grown) : f.at })) : item.fins;
  const out = design.map((s, i) => (i === spot.section ? { ...next, fins } : s));
  if (!grown) return out;
  return lengthOf(out) > MAX_LENGTH + 1e-6 ? null : tidy(out);
}
/** Lack, Muster oder Material für die ganze Rakete */
export const trimAll = (design: Design, change: Omit<Trim, 'size'>): Design => design.map((s) => ({
  id: s.id, ...cleanTrim(s.id, { ...s, ...change }),
  fins: s.fins.map((f) => ({ id: f.id, ...cleanTrim(f.id, { ...f, ...change }), at: f.at }))
}));

/**
 * Antippen: Teil an der besten Stelle anstecken. Spitze, Antrieb, Ruder und Flügel tauschen das vorhandene aus.
 * stage = Stufe, an der gerade gebaut wird; ohne Angabe die hinterste
 */
export function addAt(design: Design, id: PartId, stage?: number): Placed | null {
  const stages = stagesOf(design);
  const now = Math.min(stage ?? Infinity, stages.length - 1);
  const { from, to } = stages[now]!;
  const own = (section: number) => section >= from && section <= to;
  if (!isFin(id)) {
    const { kind } = sectionPart(id);
    if (kind === 'nose') return insertAt(design, [plain(id, heir(design, id))]);
    if (kind === 'engine') {
      // zuerst dort, wo noch keiner ist
      const bare = stage === undefined ? stages.findLastIndex((s) => kindOf(design[s.to]) !== 'engine') : -1;
      const to2 = stages[bare < 0 ? now : bare]!.to;
      return insertAt(design, [plain(id, heir(design, id, bare < 0 ? now : bare))], to2 + 0.4);
    }
    // neuer Trennring: hinter die gewählte Stufe, dort beginnt die nächste
    if (kind === 'split') return insertAt(design, [plain(id)], to + 1);
    // Ladung und Elektronik nach vorn, Tanks nach hinten: so bleibt das Gewicht vorn
    let index: number;
    if (kind !== 'tank') index = design.findIndex((s, i) => kindOf(s) === 'tank' && (stage === undefined || own(i)));
    // Ruder hinten bleiben hinten: der Tank kommt vor das Stück, an dem sie sitzen
    else index = layout(design).fins.findLast((f) => own(f.spot.section) && finPart(f.id).kind !== 'boost' && finPart(f.id).kind !== 'pod')?.spot.section ?? -1;
    return insertAt(design, [plain(id)], index >= 0 ? index : kindOf(design[to]) === 'engine' ? to : to + 1);
  }
  const { zones, fins } = layout(design);
  const kind = finPart(id).kind;
  const old = fins.filter((f) => finPart(f.id).kind === kind && own(f.spot.section)).at(-1);
  if (old) return mountAt(remove(design, old.spot), { id, ...heir(design, id, now) }, old.z);
  const { starts, length } = layout(design);
  const zone = zones.find(([a]) => a >= (starts[from] ?? 0) - 1e-6 && a < (starts[to + 1] ?? length)) ?? zones.at(-1)!;
  return mountAt(design, id, kind === 'fin' ? zone[1] : kind === 'wing' ? zone[0] + (zone[1] - zone[0]) * 0.62 : (zone[0] + zone[1]) / 2);
}
/** Frei anstecken, ohne mitzudenken: hinter das gewählte Teil, sonst ganz ans Ende. Ist ein gleichartiges Teil gewählt, wird es getauscht. */
export function attach(design: Design, id: PartId, spot: Spot | null): Placed | null {
  const now = spot && itemAt(design, spot);
  if (isFin(id)) {
    if (!design.length) return null;
    if (now && spot!.fin !== undefined && finPart((now as Fin).id).kind === finPart(id).kind) {
      const { z } = layout(design).fins.find((f) => f.spot.section === spot!.section && f.spot.fin === spot!.fin)!;
      return mountAt(remove(design, spot!), { id, ...cleanTrim(id, { ...now, size: undefined, count: undefined, turn: undefined }) }, z);
    }
    const { starts, zones } = layout(design);
    return mountAt(design, id, spot && design[spot.section] ? starts[spot.section]! + sectionOf(design[spot.section]!).length / 2 : zones.at(-1)![1]);
  }
  const { kind } = sectionPart(id);
  if (kind === 'nose') return insertAt(design, [plain(id, heir(design, id))], 0, true);
  if (now && spot!.fin === undefined && kindOf(now as Section) === kind && kind === 'engine') {
    const next = plain(id, { ...now, size: undefined, limit: undefined });
    const out = design.map((s, i) => (i === spot!.section ? next : s));
    return lengthOf(out) > MAX_LENGTH + 1e-6 ? null : { design: tidy(out), spot: { section: spot!.section } };
  }
  return insertAt(design, [plain(id)], spot ? spot.section + 1 : Infinity, true);
}
export const add = (design: Design, id: PartId, stage?: number): Design | null => addAt(design, id, stage)?.design ?? null;

/** Schrittweise verschieben: Rumpfteil um einen Platz, Flosse um 10 cm. way = -1 nach vorn, 1 nach hinten */
export function shift(design: Design, spot: Spot, way: -1 | 1, free = false): { design: Design; spot: Spot } | null {
  const id = idAt(design, spot);
  if (!id) return null;
  if (isFin(id)) {
    const from = layout(design).fins.find((f) => f.spot.section === spot.section && f.spot.fin === spot.fin)!;
    const { at: _, ...item } = from.item;
    const rest = remove(design, spot);
    // über andere Flossen hinwegspringen
    for (let d = 0.1; d < MAX_LENGTH; d += 0.1) {
      const next = mountAt(rest, item, from.z + way * d);
      if (!next) continue;
      const z = layout(next.design).starts[next.spot.section]! + (itemAt(next.design, next.spot) as Fin).at;
      if ((z - from.z) * way > 0.04) return next;
    }
    return null;
  }
  const kind = sectionPart(id).kind;
  const part = design[spot.section]!;
  const rest = design.filter((_, i) => i !== spot.section);
  if (kind === 'nose' || (kind === 'engine' && !free)) return null;
  const places = slots(rest, [part], free).filter((s) => (s.index - spot.section) * way > 0);
  const to = way > 0 ? places[0] : places.at(-1);
  if (!to) return null;
  return { design: tidy([...rest.slice(0, to.index), part, ...rest.slice(to.index)]), spot: { section: to.index } };
}
/** Bericht der Prüfer: stop = so fliegt sie nicht, warn = geht, ist aber nicht gut. spot = Teil, um das es geht */
export interface Issue { level: 'stop' | 'warn'; text: string; spot?: Spot; stage?: number }
export function report(design: Design): Issue[] {
  const out: Issue[] = [];
  const stages = stagesOf(design);
  const many = stages.length > 1;
  const stop = (text: string, stage?: number) => out.push({ level: 'stop', stage, text: many && stage !== undefined ? `Stage ${stages.length - stage}: ${text[0]!.toLowerCase()}${text.slice(1)}` : text });
  const within = (stage: number, kind: string) => design.slice(stages[stage]!.from, stages[stage]!.to + 1).some((s) => kindOf(s) === kind);
  if (!design.some((s) => kindOf(s) === 'nose')) stop('No warhead');
  if (!inOrder(design)) stop('Parts in the wrong order');
  for (let i = stages.length - 1; i >= 0; i--) if (!within(i, 'engine')) stop('No motor', i);
  for (let i = stages.length - 1; i >= 0; i--) if (!within(i, 'tank')) stop('No fuel tank', i);
  // die vorderste Stufe fliegt am Schluss allein
  const last = design.slice(0, stages[0]!.to + 1);
  if (!layout(last).fins.some((f) => finPart(f.id).turn > 0) && !last.some((s) => sectionPart(s.id).turn)) stop('No control fins', 0);
  if (out.length) return out;
  for (const leg of legsOf(design)) {
    const name = many ? `Stage ${stages.length - leg.stage}` : 'Missile';
    if (leg.side) continue;
    if (leg.balance.mood === 'wild') out.push({ level: 'warn', stage: leg.stage, text: `${name} is unstable` });
    else if (leg.balance.mood === 'stiff') out.push({ level: 'warn', stage: leg.stage, text: `${name} is sluggish` });
    if (leg.range < 400) out.push({ level: 'warn', stage: leg.stage, text: `${name} burns out quickly` });
  }
  design.forEach((s, section) => {
    if (section <= stages[0]!.to) return;
    const kind = kindOf(s);
    if (kind === 'charge') out.push({ level: 'warn', spot: { section }, text: `${sectionPart(s.id).name} drops off before impact` });
    if (kind === 'brain' || kind === 'seek' || kind === 'jam') out.push({ level: 'warn', spot: { section }, text: `${sectionPart(s.id).name} drops off with its stage` });
  });
  return out;
}
/** Was einer Rakete fehlt, die ohne Panne fliegen soll. Selbst gebaute dürfen trotzdem starten, siehe grounded() */
export const missing = (design: Design): string | null => report(design).find((i) => i.level === 'stop')?.text ?? null;

/** Der einzige Grund, gar nicht zu starten: Es ist nichts da */
export const grounded = (design: Design): string | null => (design.length ? null : 'Nothing on the bench');

export interface Balance {
  /** Startgewicht in kg */
  mass: number;
  /** Schwerpunkt und Druckpunkt der Luft, ab der Spitze */
  weight: number;
  air: number;
  /** Abstand der beiden in Durchmessern; klein = nervös, gross = träge */
  margin: number;
  mood: 'wild' | 'calm' | 'stiff';
}
export function balanceOf(design: Design): Balance {
  const { starts, fins, length } = layout(design);
  let mass = 0;
  let moment = 0;
  let lift = 0;
  let pull = 0;
  const weigh = (kg: number, z: number) => { mass += kg; moment += kg * z; };
  const push = (n: number, z: number) => { lift += n; pull += n * z; };
  design.forEach((s, i) => {
    const p = sectionOf(s);
    const mid = starts[i]! + p.length / 2;
    weigh(p.mass + (p.fuel ?? 0), mid);
    if (p.kind === 'nose') push(2.4, mid);
    // ohne Spitze drückt die Luft auf die flache Stirn
    else if (i === 0) push(2.4, 0);
  });
  for (const f of fins) {
    const p = finOf(f.item);
    weigh(p.mass + (p.fuel ?? 0), f.z);
    push(p.lift, f.z);
  }
  const weight = mass ? moment / mass : length / 2;
  const air = lift ? pull / lift : length / 2;
  const smart = design.some((s) => kindOf(s) === 'brain') ? 0.9 : 0;
  const margin = (air - weight) / CALIBER;
  return { mass, weight, air, margin, mood: margin + smart < CALM ? 'wild' : margin > STIFF ? 'stiff' : 'calm' };
}
/** Unter so vielen Durchmessern Abstand wackelt die Rakete, darüber wird sie träge */
const CALM = 0.7;
const STIFF = 4.2;

/** Vergleichsrakete für die Zahlen im Regal: Stummel, drei Tank S, Ruder, Funke */
const REF = { mass: 270, drag: 0.65 };
/** mehr geht auch mit den besten Rudern nicht */
const AGILE = 60;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** was beim Fliegen schiefgeht: Panne, Zug zur Seite in Grad je Sekunde, Sinken in m/s */
export interface Trouble { fault?: Fault; tilt?: { x: number; y: number }; sag?: number }
/** Widerstand einer flachen Stirn */
const BLUNT = 0.9;
/** design = was noch dranhängt, ab from brennt es; side = zusätzlich diese Kränze */
function measure(design: Design, from: number, side?: 'boost' | 'pod'): Stats & Trouble {
  const { mass, weight, margin } = balanceOf(design);
  const { fins, length, starts } = layout(design);
  const pipes = plumbing(design, from);
  let damage = 0;
  let range = 0;
  let power = 0;
  let drag = design[0] && kindOf(design[0]) !== 'nose' ? BLUNT : 0;
  let turn = 0;
  let lift = 0;
  let smart = false;
  let thrift = 1;
  let glide = 0;
  let open = 1;
  // Ruder wirken über den Hebel zum Schwerpunkt; ein zweiter Kranz hilft nur noch wenig
  const steer = (force: number, z: number) => { turn = Math.hypot(turn, force * clamp(Math.abs(z - weight) / (length * 0.38), 0.25, 1.15)); };
  // Material wiegt nach Länge, ein Flossenkranz zählt wie 30 cm Rumpf
  let area = 0;
  let soft = 0;
  let sneak = 0;
  const skin = (metal: Metal | undefined, long: number) => {
    area += long;
    soft += long * (metal ? METALS[metal].soft : 1);
    if (metal) sneak += long * (METALS[metal].sneak ?? 0);
  };
  // nur der beste Sucher zählt, Störsender nehmen je weniger
  let eye: ReturnType<typeof sectionPart> | undefined;
  let look = 0;
  let quiet = 1;
  design.forEach((s, i) => {
    const p = sectionOf(s);
    damage += p.damage ?? 0;
    drag += p.drag;
    smart ||= p.kind === 'brain';
    if (p.seek && p.seek > (eye?.seek ?? 0)) {
      eye = p;
      look = s.aim ?? 0;
    }
    if (p.jam) quiet *= 1 - p.jam;
    if (pipes.fed.has(i) && !side) range += p.range ?? 0;
    if (pipes.lit.includes(i)) {
      power += p.power ?? 0;
      thrift *= p.thrift ?? 1;
      if (p.turn) steer(p.turn, starts[i]! + p.length);
    }
    skin(s.metal, p.length);
  });
  for (const f of fins) {
    const p = finOf(f.item);
    drag += p.drag;
    lift += p.lift;
    glide = Math.max(glide, p.glide ?? 0);
    if (p.brake) open *= 1 - p.brake;
    if (p.turn) steer(p.turn, f.z);
    if (side && p.kind === side && f.spot.section >= from) {
      power += p.power ?? 0;
      if (side === 'boost' || pipes.lit.length) range = side === 'pod' ? range + p.range! : Math.max(range, p.range!);
    }
    skin(f.item.metal, 0.3);
  }
  if (!mass) return { speed: 0, range: 0, damage: 0, agility: 0, wobble: 0, soft: 1 };
  const slim = REF.drag / Math.max(0.2, drag);
  const light = REF.mass / mass;
  const nervous = clamp(1.2 - 0.08 * margin, 0.78, 1.16);
  const speed = power * slim ** 0.16 * light ** 0.05;
  const tilt = tiltOf(design, from, side, mass);
  const agility = turn * light ** 0.52 * (1 + lift / 160) * nervous * (smart ? 1.12 : 1);
  const nimble = Math.round(AGILE * Math.tanh(agility / AGILE));
  const fault = faultOf(design, { from, side, pipes, power, mass, margin, smart, agility: nimble, tilt, z: (section, at) => starts[section]! + at });
  return {
    speed: Math.round(speed),
    range: Math.round((range * thrift * (1 + glide) * slim ** 0.1 * light ** 0.03) / 10) * 10,
    damage,
    agility: nimble,
    wobble: clamp((CALM - margin - (smart ? 0.9 : 0)) / 1.8, 0, 1),
    soft: Math.round((soft / area) * 100) / 100,
    ...(eye && { seek: eye.seek!, lock: eye.lock!, ...(eye.bait && { bait: eye.bait }), ...(eye.effect === 'hunt' && { hunts: true as const }), ...(look && { aim: look }) }),
    ...(design[0] && sectionPart(design[0].id).effect && { effect: sectionPart(design[0].id).effect! }),
    ...(design[0]?.fuze && { fuze: design[0].fuze }),
    ...(quiet < 1 && { jam: Math.round((1 - quiet) * 100) / 100 }),
    ...(sneak && { sneak: Math.round((sneak / area) * 100) / 100 }),
    ...(fault && { fault }),
    ...(tilt && { tilt }),
    ...(fault?.cause === 'weak' && { sag: Math.round((1 - power / mass / WEAK) * 60 + 28) }),
    ...(open < 1 && { brake: Math.min(0.68, Math.round((1 - open) * 100) / 100) })
  };
}

/** Ein Abschnitt des Flugs: so fliegt die Rakete, bis das Nächste abfällt */
export interface Leg extends Stats, Trouble {
  /** Stufe, die brennt (0 = vorderste) */
  stage: number;
  /** läuft mit diesen Kränzen, die danach abfallen */
  side?: 'boost' | 'pod';
  /** fällt spätestens so viele Meter vor dem Ziel ab */
  drop?: number;
  balance: Balance;
}
/** Kränze einer Stufe weglassen, sobald sie leer sind */
const strip = (design: Design, from: number, gone: readonly string[]): Design =>
  design.map((s, i) => (i >= from && s.fins.some((f) => gone.includes(finPart(f.id).kind)) ? { ...s, fins: s.fins.filter((f) => !gone.includes(finPart(f.id).kind)) } : s));
/** Flug der Reihe nach: hinterste Stufe zuerst, je Stufe zuerst Zusatzraketen, dann Abwurftanks, dann der eigene Tank */
export function legsOf(design: Design): Leg[] {
  const stages = stagesOf(design);
  const out: Leg[] = [];
  for (let stage = stages.length - 1; stage >= 0; stage--) {
    const { from, to } = stages[stage]!;
    const whole = design.slice(0, to + 1);
    const has = (kind: string) => whole.slice(from).some((s) => s.fins.some((f) => finPart(f.id).kind === kind));
    const drop = DROPS[(stage && design[from]!.drop) || 0]!;
    const leg = (now: Design, side?: 'boost' | 'pod') => out.push({ ...measure(now, from, side), stage, ...(side && { side }), ...(drop && { drop }), balance: balanceOf(now) });
    if (has('boost')) leg(whole, 'boost');
    if (has('pod')) leg(strip(whole, from, ['boost']), 'pod');
    leg(strip(whole, from, ['boost', 'pod']));
  }
  return out;
}
/**
 * Woran dieser Entwurf scheitert, wenn niemand eingreift: der erste Abschnitt, der die Rakete zerlegt, sonst fehlender Schub.
 * Eine tote Stufe allein ist noch keine Panne: Sie fällt ab, und die nächste zündet.
 */
export function verdict(design: Design): Fault | null {
  if (!design.length) return null;
  const legs = legsOf(design);
  return legs.find((l) => l.fault && !FALLS.includes(l.fault.cause))?.fault ?? (legs.some((l) => l.range > 0 && l.speed > 0 && l.fault?.cause !== 'weak') ? null : legs.find((l) => l.fault)?.fault ?? null);
}
/** Werte der ganzen Rakete: Reichweite aller Stufen, Schaden und Wendigkeit am Ziel */
export function statsOf(design: Design): Stats {
  const legs = legsOf(design);
  const { stage: _, balance: __, side: ___, drop: ____, fault: _____, tilt: ______, sag: _______, ...last } = legs.at(-1)!;
  if (legs.length === 1) return last;
  const range = legs.reduce((n, l) => n + l.range, 0);
  const time = legs.reduce((n, l) => n + (l.speed ? l.range / l.speed : 0), 0);
  return { ...last, range, speed: time ? Math.round(range / time) : 0, wobble: Math.max(...legs.map((l) => l.wobble)) };
}

export type Loadout = { nose: string; body: string; wings: string; engine: string };
/** Baupläne von Stand 1.1 und 1.2 (ein Teil je Steckplatz) */
export function fromLoadout(old: Loadout): Design {
  const grade = (id: string, top: number) => clamp(Number(String(id).split('-')[1]) || 1, 1, top);
  const tanks: SectionId[][] = [['body-1', 'body-1', 'body-1'], ['body-2', 'body-2'], ['body-3', 'body-2']];
  const nose = `nose-${grade(old.nose, 4)}` as SectionId;
  const engine = `engine-${grade(old.engine, 3)}` as SectionId;
  let out: Design = [nose, ...tanks[grade(old.body, 3) - 1]!, engine].map((id) => plain(id));
  const { hull } = layout(out);
  const long = hull[1] - hull[0];
  const wings = grade(old.wings, 3);
  if (wings === 1) out = mount(out, 'fin-1', hull[1] - 0.34)!;
  if (wings === 2) out = mount(mount(out, 'fin-2', hull[1] - 0.2)!, 'wing-2', hull[1] - 1.12)!;
  if (wings === 3) out = mount(mount(out, 'fin-3', hull[1] - 0.24)!, 'wing-3', hull[0] + 0.12 + long * 0.36)!;
  return out;
}
/** Kürzel «4322» → Bauplan, für Prüfungen */
export const fromCode = (code: string): Design =>
  fromLoadout({ nose: `nose-${code[0]}`, body: `body-${code[1]}`, wings: `wings-${code[2]}`, engine: `engine-${code[3]}` });
export const STARTER: Design = fromCode('1111');

/** Alle Teile im Bauplan, jedes einmal */
export const partsIn = (design: Design): PartId[] => [...new Set(design.flatMap((s) => [s.id, ...s.fins.map((f) => f.id)]))];

/** Gespeicherten Bauplan lesen; owned und metals = was montiert sein darf, part = Baugruppe. null = unbrauchbar */
export function parseDesign(raw: unknown, owned: readonly PartId[], metals: readonly Metal[] = [], space = false, part = false): Design | null {
  if (!Array.isArray(raw) || raw.length > 24) return null;
  const out: Section[] = [];
  const fins: { item: Loose; host: number; at: number }[] = [];
  let z = 0;
  for (const [i, item] of raw.entries()) {
    const { id, fins: list } = (item ?? {}) as { id?: unknown; fins?: unknown };
    const own = typeof id === 'string' ? partById(id) : undefined;
    if (!own || !('length' in own) || !owned.includes(own.id) || !!own.space !== space) return null;
    const section = plain(own.id, cleanTrim(own.id, item as Trim, metals));
    const { length } = sectionOf(section);
    for (const f of Array.isArray(list) ? list : []) {
      const { id: fid, at } = (f ?? {}) as { id?: unknown; at?: unknown };
      const fin = typeof fid === 'string' ? partById(fid) : undefined;
      if (fin && 'reach' in fin && owned.includes(fin.id) && !!fin.space === space && typeof at === 'number' && at >= 0 && at <= length + ROUND) {
        fins.push({ item: { id: fin.id, ...cleanTrim(fin.id, f as Trim, metals) }, host: i, at });
      }
    }
    out.push(section);
    z += length;
  }
  // Kampfraketen dürfen auch falsch zusammengesteckt sein; nur eine Spitze steckt immer vorn
  if (z > MAX_LENGTH + 1e-6 || (space ? !inOrder(out, part) : out.some((s, i) => i && kindOf(s) === 'nose'))) return null;
  let design: Design = out;
  for (const f of fins) {
    const z = layout(design).starts[f.host]! + f.at;
    // nur, wo sie wirklich Platz hat (zwei Rundungen dürfen sich addieren); bei einer Baugruppe prüft das erst das Einsetzen
    if (part || Math.abs((freeSpot(design, f.item.id, z) ?? Infinity) - z) < 2 * ROUND) design = hang(design, f.item, z, f.host);
  }
  return design;
}
