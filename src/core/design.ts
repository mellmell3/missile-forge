/**
 * Baukasten: Eine Rakete ist ein Stapel aus Teilen, vorne die Spitze, hinten der Antrieb.
 * Ruder und Flügel sitzen zu viert aussen an einem Rumpfteil und wandern mit ihm mit.
 * Alle Funktionen geben einen neuen Bauplan zurück; null = passt nicht.
 */
import {
  angleOf, cleanTrim, DROPS, finOf, finPart, isFin, METALS, partById, ringOf, sectionOf, sectionPart,
  type FinId, type Metal, type PartId, type SectionId, type Stats, type Trim
} from './parts.ts';
import { isManual, manualLegs, qualms } from './staging.ts';
import { FALLS, faultOf, hasRush, inKnots, plumbing, rushOf, TITLES, tiltOf, WEAK, type Fault } from './faults.ts';
import { busOf, headDamage, headsWeigh } from './bus.ts';
import { clashes, clusterOf, isArm, isAside, phasesOf, RACK_LENGTH, RACK_PARTS, rackLength, racksOf, sideDamage, stackOf, team, type Rack } from './racks.ts';

/** at = Mitte der Flosse in Metern ab Vorderkante des Teils, an dem sie sitzt */
export interface Fin extends Trim {
  readonly id: FinId;
  readonly at: number;
  /** Seitenträger: was daran hängt, von vorn nach hinten; diese Teile tragen selbst keine Flossen */
  readonly stack?: readonly Section[];
  /** nur im Flug: Tanks sind leer */
  readonly spent?: true;
}
export interface Section extends Trim { readonly id: SectionId; readonly fins: readonly Fin[] }
/** Flossenkranz ohne festen Platz, mit seinen Anpassungen */
export type Loose = { readonly id: FinId; readonly stack?: readonly Section[] } & Trim;
export type Design = readonly Section[];
/** Ein Teil im Bauplan: das Teil selbst, eine Flosse daran oder ein Teil im Stapel dieses Seitenträgers */
export interface Spot { readonly section: number; readonly fin?: number; readonly sub?: number }
export const sameSpot = (a: Spot | null | undefined, b: Spot | null | undefined): boolean => !!a && !!b && a.section === b.section && a.fin === b.fin && a.sub === b.sub;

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
/** so viele Rettungsteile stecken vor der Spitze; 0 auch, wenn es keine Spitze gibt */
export function crownAt(design: Design): number {
  const i = design.findIndex((s) => kindOf(s) !== 'rescue');
  return i > 0 && kindOf(design[i]) === 'nose' ? i : 0;
}
/** Nummer der bemannten Kapsel, wenn sie oben sitzt, sonst -1 */
export function cabinAt(design: Design): number {
  const i = crownAt(design);
  return design[i] && sectionPart(design[i]!.id).crew ? i : -1;
}
/** letztes Teil, das zur Kapsel gehört: Schild und Bremsraketen direkt darunter */
export function podEnd(design: Design): number {
  let i = cabinAt(design);
  if (i < 0) return -1;
  while (kindOf(design[i + 1]) === 'rescue') i++;
  return i;
}
/** letztes Teil des eigenen Satelliten: alle Geräte direkt hinter dem Rahmen; -1 = keiner */
export function kitEnd(design: Design): number {
  let i = crownAt(design);
  if (design[i]?.id !== 'sat-8') return -1;
  while (kindOf(design[i + 1]) === 'cargo') i++;
  return i;
}
/** dorthin kommen Flügel und Schüssel von selbst: vorn an den Rahmen, ganz hinten an die Geräte */
function seatOf(design: Design, kind: 'panel' | 'dish'): number {
  const { starts } = layout(design);
  const end = kitEnd(design);
  return kind === 'panel' ? starts[crownAt(design)]! + FRAME_NOSE + 0.1 : starts[end]! + sectionOf(design[end]!).length - 0.1;
}
const tipped = (design: Design): boolean => kindOf(design[crownAt(design)]) === 'nose';
const loose = (item: FinId | Loose): Loose => (typeof item === 'string' ? { id: item } : item);
/** + 0 macht aus -0 eine gewöhnliche Null */
const cents = (v: number) => Math.round(v * 100) / 100 + 0;

/** so weit läuft der offene Rahmen vorn spitz zu */
export const FRAME_NOSE = 0.26;
/** so lang ist die Düse einer Feststoffdose; dort hält keine Flosse */
const CAN_TAIL = 0.34;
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
    // hinter Trennring und Antrieb fängt eine neue Rumpfwand an; an Haltern und Heckkegeln sitzt nichts
    if (kind === 'split' || kind === 'engine' || kind === 'mount' || kind === 'bus' || kind === 'tail' || kind === 'rescue') zone = null;
    else if (kind !== 'nose' || s.id === 'sat-8') {
      // am offenen Rahmen halten Flügel und Schüssel, sobald er so breit ist wie der Rumpf
      if (s.id === 'sat-8') zones.push(zone = [z + FRAME_NOSE, z + length]);
      else if (zone) (zone as [number, number])[1] = z + length;
      else zones.push(zone = [z, z + length]);
    }
    // eine Feststoffdose ist bis kurz vor der Düse glatter Rumpf
    if (sectionPart(s.id).solid) {
      if (zones.length && Math.abs(zones.at(-1)![1] - z) < 1e-6) zones.at(-1)![1] = z + length - CAN_TAIL;
      else zones.push([z, z + length - CAN_TAIL]);
    }
    s.fins.forEach((f, fin) => fins.push({ spot: { section, fin }, id: f.id, item: f, z: z + f.at }));
    z += length;
  });
  // ohne Rumpf: die Naht hinter der Spitze
  const crown = crownAt(design);
  const seam = kindOf(design[crown]) === 'nose' ? starts[crown]! + sectionPart(design[crown]!.id).length : 0;
  if (!zones.length) zones.push([seam, seam]);
  return { length: z, starts, hull: [zones[0]![0], zones.at(-1)![1]], zones, fins: fins.sort((a, b) => a.z - b.z) };
}
export const lengthOf = (design: Design): number => design.reduce((n, s) => n + sectionOf(s).length, 0);
/** Länge samt Seitenstapeln, die vorn oder hinten überstehen */
export function overall(design: Design): number {
  const { length, starts } = layout(design);
  const racks = racksOf(design, starts);
  return Math.max(length, ...racks.map((r) => r.front + r.length)) - Math.min(0, ...racks.map((r) => r.front));
}

/** Stufen von vorn nach hinten, from und to einschliesslich. Der Trennring gehört zur Stufe hinter ihm. */
export interface Stage { readonly from: number; readonly to: number }
export function stagesOf(design: Design): Stage[] {
  const out: Stage[] = [];
  let from = 0;
  // die Kapsel löst sich selbst: Ein Ring direkt darunter macht aus ihr keine Stufe
  const pod = Math.max(podEnd(design), kitEnd(design));
  design.forEach((s, i) => {
    if (kindOf(s) !== 'split' || i === 0 || (pod >= 0 && i === pod + 1)) return;
    out.push({ from, to: i - 1 });
    from = i;
  });
  out.push({ from, to: design.length - 1 });
  return out;
}
export const stageAt = (design: Design, section: number): number => Math.max(0, stagesOf(design).findIndex((s) => section >= s.from && section <= s.to));
/** Nummer, wie man sie nennt: Stufe 1 brennt zuerst, also ganz hinten */
export const stageNumber = (design: Design, stage: number): number => stagesOf(design).length - stage;
/** Spitze zuoberst, je Stufe höchstens ein Antrieb am Ende, danach nur noch ein Trennring */
function inOrder(design: Design): boolean {
  let motor = false;
  return design.every((s, i) => {
    const kind = kindOf(s);
    if (kind === 'nose') return i === 0;
    if (kind === 'split') {
      motor = false;
      return i > 0 && kindOf(design[i - 1]) !== 'split';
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
    if ((!['nose', 'engine', 'split', 'mount', 'bus', 'tail', 'rescue'].includes(kind!) || sectionPart(s.id).solid || s.id === 'sat-8') && z >= starts[i]! - 1e-6) host = i;
  });
  const fin: Fin = { id: item.id, ...cleanTrim(item.id, item), at: cents(z - starts[host]!), ...(item.stack?.length && { stack: item.stack }) };
  const fins = [...design[host]!.fins, fin].sort((a, b) => a.at - b.at);
  return { design: design.map((s, i) => (i === host ? { ...s, fins } : s)), spot: { section: host, fin: fins.indexOf(fin) } };
}

/** Flosse an die nächste freie Stelle bei z hängen, in 5-cm-Schritten */
export function mountAt(design: Design, item: FinId | Loose, z: number, step = SNAP): Placed | null {
  const fin = loose(item);
  // Leitung und Strebe sitzen nie allein, siehe pipe()
  if (isLink(fin.id)) return null;
  const start = layout(design).hull[0];
  const at = freeSpot(design, fin.id, start + Math.round((z - start) / step) * step);
  if (at === null) return null;
  const out = hung(design, fin, at);
  if (!isArm(fin) || !tighter(design, out.design)) return out;
  // quer dazu ist vielleicht noch Platz
  const aside = hung(design, { ...fin, turn: across(fin) }, at);
  return tighter(design, aside.design) ? null : aside;
}
/** quer zu sich selbst gedreht */
const across = (fin: Loose): number => (fin.turn ?? 0) + (ringOf(fin) > 2 ? 180 / ringOf(fin) : 90);
const jams = (design: Design): number => clashes(design, layout(design).starts);
/** Seitenstapel stossen nach diesem Griff öfter aneinander als vorher */
const tighter = (before: Design, after: Design): boolean => jams(after) > jams(before);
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
  // Seitenstapel, die sich jetzt berühren, drehen quer, wenn dort Platz ist; sonst stecken sie ineinander, bis man sie selbst löst
  for (const { spot, item } of jams(out) ? layout(out).fins.filter((f) => isArm(f.item)) : []) {
    const next = out.map((s, i) => (i === spot.section ? { ...s, fins: s.fins.map((f, k) => (k === spot.fin ? { ...f, ...cleanTrim(f.id, { ...item, turn: across(item) }) } : f)) } : s));
    if (jams(next) < jams(out)) out = next;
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
    const crown = crownAt(design);
    const tip = chunk.findIndex((s) => kindOf(s) === 'nose');
    // vor der Spitze sitzen nur Rettungsteile
    // ohne alte Spitze darf sie an jede Naht zwischen die Rettungsteile
    if (tip >= 0) return tip || tipped(design) ? [slot(tip ? 0 : crown)] : Array.from({ length: leadOf(design) + 1 }, (_, i) => slot(i));
    const ahead = chunk.every((s) => kindOf(s) === 'rescue');
    return Array.from({ length: design.length + 1 }, (_, i) => slot(i)).filter(({ index }) => ahead || index > crown || !tipped(design));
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

/** Rettungsteile ganz vorn, auch ohne Spitze dahinter */
const leadOf = (design: Design): number => {
  const i = design.findIndex((s) => kindOf(s) !== 'rescue');
  return i < 0 ? design.length : i;
};
/** Teile einsetzen, an der passenden Stelle, die am nächsten bei index liegt. null = zu lang oder nirgends Platz */
export function insertAt(design: Design, chunk: readonly Section[], index = Infinity, free = false): Placed | null {
  const places = slots(design, chunk, free);
  if (!places.length) return null;
  const { index: at } = places.reduce((a, b) => (Math.abs(b.index - index) < Math.abs(a.index - index) || index === Infinity ? b : a));
  const kind = chunk.length === 1 ? kindOf(chunk[0]) : undefined;
  let swap = (kind === 'nose' || (kind === 'engine' && !free)) && kindOf(design[at]) === kind ? 1 : 0;
  // eine ganze vorderste Stufe löst die alte ab; ihr Antrieb bleibt, wenn die neue keinen hat
  if (free) {
    const tip = chunk.findIndex((s) => kindOf(s) === 'nose');
    // bringt die Spitze ihre eigenen Rettungsteile mit, gehen die alten davor weg
    swap = tip < 0 ? 0 : tip ? (tipped(design) ? crownAt(design) + 1 : leadOf(design)) : tipped(design) ? 1 : 0;
  }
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
  if (spot.sub !== undefined) return restack(design, spot, (stack) => stack.filter((_, k) => k !== spot.sub));
  if (spot.fin !== undefined) return design.map((s, i) => (i === spot.section ? { ...s, fins: s.fins.filter((_, k) => k !== spot.fin) } : s));
  const count = chunkAt(design, spot.section, free).length;
  const rest = design.filter((_, i) => i < spot.section || i >= spot.section + count);
  if (free) return tidy(rest);
  // ein Trennring braucht vorne etwas zum Abtrennen
  return tidy(rest.filter((s, i) => kindOf(s) !== 'split' || (i > 0 && kindOf(rest[i - 1]) !== 'split')));
}

/** Stapel eines Seitenträgers ändern */
function restack(design: Design, spot: Spot, change: (stack: readonly Section[]) => readonly Section[]): Design {
  return design.map((s, i) => (i !== spot.section ? s : {
    ...s, fins: s.fins.map((f, k) => {
      if (k !== spot.fin) return f;
      const { stack: _, ...arm } = f;
      const stack = change(stackOf(f));
      return stack.length ? { ...arm, stack } : arm;
    })
  }));
}
/** Teile in einen Seitenstapel stecken; eine Spitze geht nur ganz nach vorn und löst die alte ab. null = kein Platz oder nichts für die Seite */
export function stackAt(design: Design, arm: Spot, chunk: readonly Section[], index = Infinity): Placed | null {
  const fin = design[arm.section]?.fins[arm.fin ?? -1];
  // Flossen haben an der Seite keinen Platz und dürfen nicht still verschwinden
  if (!fin || !isArm(fin) || !chunk.length || chunk.some((s) => !isAside(s, fin) || s.fins.length)) return null;
  const old = stackOf(fin);
  const tip = kindOf(chunk[0]) === 'nose';
  const capped = kindOf(old[0]) === 'nose';
  const at = tip ? 0 : Math.max(capped ? 1 : 0, Math.min(old.length, index));
  const next = [...old.slice(0, at), ...chunk, ...old.slice(at + (tip && capped ? 1 : 0))];
  if (next.length > RACK_PARTS || rackLength(next) > RACK_LENGTH + 1e-6) return null;
  const out = restack(design, arm, () => next);
  return tighter(design, out) ? null : { design: out, spot: { section: arm.section, fin: arm.fin!, sub: at } };
}
/** Nähte an allen Seitenstapeln, in Metern ab der Spitze; ein leerer Träger hat genau eine */
export interface SideSlot { arm: Spot; index: number; z: number; angle: number; n: number }
export function sideSlots(design: Design, chunk: readonly Section[]): SideSlot[] {
  if (!chunk.length) return [];
  const tip = kindOf(chunk[0]) === 'nose';
  return layout(design).fins.flatMap(({ item, spot, z }) => {
    if (!isArm(item) || !chunk.every((s) => isAside(s, item))) return [];
    const stack = stackOf(item);
    const base = { arm: spot, angle: angleOf(item), n: ringOf(item) };
    let at = z - rackLength(stack) / 2;
    const out: SideSlot[] = [{ ...base, index: 0, z: at }];
    stack.forEach((s, i) => out.push({ ...base, index: i + 1, z: at += sectionOf(s).length }));
    return tip ? out.slice(0, 1) : kindOf(stack[0]) === 'nose' ? out.slice(1) : out;
  });
}

export const itemAt = (design: Design, spot: Spot): Section | Fin | undefined => {
  const fin = spot.fin === undefined ? undefined : design[spot.section]?.fins[spot.fin];
  return spot.fin === undefined ? design[spot.section] : spot.sub === undefined ? fin : fin?.stack?.[spot.sub];
};
/** Seitenträger, zu dem dieses Teil gehört */
export const armAt = (design: Design, spot: Spot | null): Spot | null => {
  const fin = spot && spot.fin !== undefined && design[spot.section]?.fins[spot.fin];
  return fin && isArm(fin) ? { section: spot!.section, fin: spot!.fin! } : null;
};
export const idAt = (design: Design, spot: Spot): PartId | undefined => itemAt(design, spot)?.id;

/** Beim Austauschen übernimmt das neue Teil Lack und Material des alten, nicht aber die Grösse */
export function heir(design: Design, id: PartId, stage = stagesOf(design).length - 1): Trim {
  const { kind } = partById(id)!;
  const { from, to } = stagesOf(design)[stage]!;
  const old = isFin(id) ? layout(design).fins.filter((f) => finPart(f.id).kind === kind && f.spot.section >= from && f.spot.section <= to).at(-1)?.item
    : kind === 'nose' ? design.find((s) => kindOf(s) === kind) : kind === 'engine' ? design.slice(from, to + 1).find((s) => kindOf(s) === kind) : undefined;
  return cleanTrim(id, { ...old, size: undefined, count: undefined, turn: undefined, flip: undefined });
}

/** Rumpfteil um die Längsachse drehen; was daran sitzt, dreht mit */
export const rolled = (s: Section, by: number): Section => ({
  id: s.id, ...cleanTrim(s.id, { ...s, turn: (s.turn ?? 0) + by }), fins: s.fins.map((f) => ({ ...swung(f, by), at: f.at }))
});
/** dasselbe für einen Kranz */
export const swung = <T extends Loose>(f: T, by: number): Loose => ({ id: f.id, ...cleanTrim(f.id, { ...f, turn: (f.turn ?? 0) + by }), ...(f.stack && { stack: f.stack }) });
/** Teil an der Rakete drehen, in Grad; null = stösst irgendwo an */
export function turnAt(design: Design, spot: Spot, by: number): Design | null {
  const item = itemAt(design, spot);
  if (!item) return null;
  if ('at' in item || spot.sub !== undefined) return trimAt(design, spot, { turn: (item.turn ?? 0) + by });
  const out = design.map((s, i) => (i === spot.section ? rolled(s, by) : s));
  return item.fins.some(isArm) && tighter(design, out) ? null : out;
}

/** Teil anpassen; null = würde zu lang. Flossen in der hinteren Hälfte bleiben hinten. */
export function trimAt(design: Design, spot: Spot, change: Trim): Design | null {
  const item = itemAt(design, spot);
  if (!item) return null;
  const trim = cleanTrim(item.id, { ...item, ...change });
  if (spot.sub !== undefined) {
    const next: Section = { id: item.id as SectionId, ...trim, fins: [] };
    const out = restack(design, spot, (stack) => stack.map((s, k) => (k === spot.sub ? next : s)));
    const stack = stackOf(out[spot.section]!.fins[spot.fin!]!);
    return change.size !== undefined && (rackLength(stack) > RACK_LENGTH + 1e-6 || tighter(design, out)) ? null : out;
  }
  if ('at' in item) {
    const fin: Fin = { id: item.id, ...trim, at: item.at, ...(item.stack && { stack: item.stack }) };
    const out = design.map((s, i) => (i === spot.section ? { ...s, fins: s.fins.map((f, k) => (k === spot.fin ? fin : f)) } : s));
    return isArm(fin) && (change.count || change.turn !== undefined) && tighter(design, out) ? null : out;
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
  fins: s.fins.map((f) => ({
    id: f.id, ...cleanTrim(f.id, { ...f, ...change }), at: f.at,
    ...(f.stack && { stack: f.stack.map((x) => ({ id: x.id, ...cleanTrim(x.id, { ...x, ...change }), fins: [] })) })
  }))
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
    // Halter gehören vor den Antrieb; ein neuer löst den alten ab
    if (kind === 'mount') {
      const old = design.findIndex((s, i) => own(i) && kindOf(s) === kind);
      return old >= 0 ? swapAt(design, id, { section: old }) : insertAt(design, [plain(id)], kindOf(design[to]) === 'engine' ? to : to + 1);
    }
    if (kind === 'tail') return insertAt(design, [plain(id)], to + 1);
    // der Mehrfachträger gehört direkt hinter die Spitze
    // Geräte gehören hinter den Rahmen
    if (kind === 'cargo') return insertAt(design, [plain(id)], Math.max(kitEnd(design), tipped(design) ? crownAt(design) : -1) + 1, true);
    if (kind === 'bus') return kindOf(design[1]) === kind ? swapAt(design, id, { section: 1 }) : insertAt(design, [plain(id)], tipped(design) ? 1 : 0);
    // Ladung und Elektronik nach vorn, Tanks nach hinten: so bleibt das Gewicht vorn
    let index: number;
    if (kind !== 'tank' && kind !== 'shield') index = design.findIndex((s, i) => kindOf(s) === 'tank' && (stage === undefined || own(i)));
    // Ruder hinten bleiben hinten: der Tank kommt vor das Stück, an dem sie sitzen
    else index = layout(design).fins.findLast((f) => own(f.spot.section) && finPart(f.id).kind !== 'boost' && finPart(f.id).kind !== 'pod')?.spot.section ?? -1;
    return insertAt(design, [plain(id)], index >= 0 ? index : kindOf(design[to]) === 'engine' ? to : to + 1);
  }
  const { zones, fins } = layout(design);
  const kind = finPart(id).kind;
  // Flügel vorn an den Rahmen, die Schüssel dahinter
  if ((kind === 'panel' || kind === 'dish') && kitEnd(design) >= 0 && !fins.some((f) => f.id === id)) return mountAt(design, id, seatOf(design, kind), 0.01);
  const old = fins.filter((f) => finPart(f.id).kind === kind && own(f.spot.section)).at(-1);
  if (old) return mountAt(remove(design, old.spot), { id, ...heir(design, id, now) }, old.z);
  const { starts, length } = layout(design);
  const zone = zones.find(([a]) => a >= (starts[from] ?? 0) - 1e-6 && a < (starts[to + 1] ?? length)) ?? zones.at(-1)!;
  return mountAt(design, id, kind === 'fin' || kind === 'leg' ? zone[1] : kind === 'wing' ? zone[0] + (zone[1] - zone[0]) * 0.62 : (zone[0] + zone[1]) / 2);
}
/** Frei anstecken, ohne mitzudenken: hinter das gewählte Teil, sonst ganz ans Ende. Ist ein gleichartiges Teil gewählt, wird es getauscht. */
export function attach(design: Design, id: PartId, spot: Spot | null): Placed | null {
  const now = spot && itemAt(design, spot);
  const arm = armAt(design, spot);
  if (isLink(id)) return pipe(design, arm, id);
  if (isFin(id)) {
    if (!design.length) return null;
    if (now && spot!.sub === undefined && spot!.fin !== undefined && finPart((now as Fin).id).kind === finPart(id).kind) {
      const { z } = layout(design).fins.find((f) => f.spot.section === spot!.section && f.spot.fin === spot!.fin)!;
      const { stack } = now as Fin;
      return mountAt(remove(design, spot!), { id, ...cleanTrim(id, { ...now, size: undefined, ...(!isArm({ id }) && { count: undefined, turn: undefined }) }), ...(stack && { stack }) }, z);
    }
    const { starts, zones } = layout(design);
    const { kind } = finPart(id);
    if (!spot && (kind === 'panel' || kind === 'dish') && kitEnd(design) >= 0) return mountAt(design, id, seatOf(design, kind), 0.01);
    return mountAt(design, id, spot && design[spot.section] ? starts[spot.section]! + sectionOf(design[spot.section]!).length / 2 : zones.at(-1)![1]);
  }
  const { kind } = sectionPart(id);
  // am Seitenträger gewählt: dort weiterbauen
  if (arm) {
    const { sub } = spot!;
    if (sub !== undefined && kind === 'engine' && kindOf(now as Section) === kind) {
      if (!isAside({ id }, itemAt(design, arm) as Fin)) return null;
      const out = restack(design, arm, (stack) => stack.map((s, k) => (k === sub ? plain(id) : s)));
      return rackLength(stackOf(itemAt(out, arm) as Fin)) > RACK_LENGTH + 1e-6 || tighter(design, out) ? null : { design: out, spot: spot! };
    }
    return stackAt(design, arm, [plain(id)], sub === undefined ? Infinity : sub + 1);
  }
  if (kind === 'nose') {
    // zwischen Schirm und Schild, falls die noch stehen
    const lead = design.slice(0, leadOf(design));
    const under = lead.findIndex((s) => ['shield', 'retro'].includes(sectionPart(s.id).rescue!));
    return insertAt(design, [plain(id, heir(design, id))], under < 0 ? lead.length : under, true);
  }
  // nichts Bestimmtes gewählt: dorthin, wo es zur Kapsel gehört
  const cabin = cabinAt(design);
  if (kind === 'rescue' && cabin >= 0 && (!spot || (spot.fin === undefined && spot.section === cabin))) {
    const at = { tower: 0, chute: cabin, shield: cabin + 1, retro: podEnd(design) + 1 }[sectionPart(id).rescue!];
    return insertAt(design, [plain(id)], at, true);
  }
  if (now && spot!.fin === undefined && kindOf(now as Section) === kind && ['engine', 'mount', 'bus'].includes(kind)) return swapAt(design, id, spot!);
  // nichts gewählt oder die Spitze: dort, wo er etwas nützt
  if (kind === 'bus' && (!spot || (spot.fin === undefined && !spot.section))) return addAt(design, id);
  if (kind === 'cargo' && !spot) return addAt(design, id);
  if (kind === 'mount' && spot?.fin === undefined) {
    // ein Halter gehört vor den Antrieb, auch wenn der gewählt oder das letzte Teil ist
    const at = spot?.section ?? design.length - 1;
    const old = [at, at - 1].find((i) => kindOf(design[i]) === 'mount');
    if (old !== undefined && (old === at || kindOf(design[at]) === 'engine')) return swapAt(design, id, { section: old });
    if (kindOf(design[at]) === 'engine') return insertAt(design, [plain(id)], at, true);
  }
  return insertAt(design, [plain(id)], spot ? spot.section + 1 : Infinity, true);
}
/** Rumpfteil gegen ein gleichartiges tauschen; Lack und Material bleiben */
function swapAt(design: Design, id: SectionId, { section }: Spot): Placed | null {
  const next = plain(id, { ...design[section]!, size: undefined, limit: undefined });
  const out = design.map((s, i) => (i === section ? next : s));
  return lengthOf(out) > MAX_LENGTH + 1e-6 ? null : { design: tidy(out), spot: { section } };
}
export const add = (design: Design, id: PartId, stage?: number): Design | null => addAt(design, id, stage)?.design ?? null;

/** Leitung und Strebe sind keine eigenen Teile am Rumpf, sondern gehören zu einem Seitenträger */
export type LinkId = 'line-1' | 'strut-1';
export const LINKS: Record<LinkId, 'feed' | 'brace'> = { 'line-1': 'feed', 'strut-1': 'brace' };
export const isLink = (id: PartId): id is LinkId => id in LINKS;
/** Leitung oder Strebe an einen Seitenträger legen; ohne Angabe an den ersten, der noch keine hat */
export function pipe(design: Design, arm: Spot | null, id: LinkId = 'line-1'): Placed | null {
  const key = LINKS[id];
  const at = arm ?? layout(design).fins.find((f) => isArm(f.item) && !f.item[key])?.spot ?? null;
  const item = at && itemAt(design, at);
  if (!item || (item as Fin)[key]) return null;
  return { design: trimAt(design, at, { [key]: 1 })!, spot: at };
}

/** Schrittweise verschieben: Rumpfteil um einen Platz, Flosse um 10 cm. way = -1 nach vorn, 1 nach hinten */
export function shift(design: Design, spot: Spot, way: -1 | 1, free = false): { design: Design; spot: Spot } | null {
  const id = idAt(design, spot);
  if (!id) return null;
  if (spot.sub !== undefined) {
    const stack = stackOf(design[spot.section]!.fins[spot.fin!]!);
    const to = spot.sub + way;
    if (!stack[to] || [stack[spot.sub]!, stack[to]].some((s) => kindOf(s) === 'nose')) return null;
    return { design: restack(design, spot, (list) => list.map((s, k) => (k === to ? list[spot.sub!]! : k === spot.sub ? list[to]! : s))), spot: { ...spot, sub: to } };
  }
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
  const within = (stage: number, kind: string) => design.slice(stages[stage]!.from, stages[stage]!.to + 1).some((s) => kindOf(s) === kind || (kind === 'tank' && sectionPart(s.id).solid));
  if (!design.some((s) => kindOf(s) === 'nose')) stop('No warhead');
  if (!inOrder(design)) stop('Parts in the wrong order');
  // auch ein Seitenstapel kann die Stufe schieben
  const racks = racksOf(design, layout(design).starts);
  const aside = (stage: number, test: (r: Rack) => boolean) => racks.some((r) => r.spot.section >= stages[stage]!.from && r.spot.section <= stages[stage]!.to && test(r));
  for (let i = stages.length - 1; i >= 0; i--) if (!within(i, 'engine') && !aside(i, (r) => r.motors.length > 0)) stop('No motor', i);
  for (let i = stages.length - 1; i >= 0; i--) if (!within(i, 'tank') && !aside(i, (r) => r.fuel > 0)) stop('No fuel tank', i);
  // die vorderste Stufe fliegt am Schluss allein
  const last = design.slice(0, stages[0]!.to + 1);
  if (!layout(last).fins.some((f) => finPart(f.id).turn > 0) && !last.some((s) => sectionPart(s.id).turn)) stop('No control fins', 0);
  if (out.length) return out;
  // je Stufe nur einmal, auch wenn sie in mehreren Abschnitten fliegt
  // der Staustrahler, der nie auf Tempo kommt
  if (hasRush(design)) {
    const lit = new Set(legsOf(design).flatMap((l) => l.lit));
    design.forEach((s, section) => { if (rushOf(s) && !lit.has(section)) out.push({ level: 'warn', spot: { section }, text: `${sectionPart(s.id).name} needs a ${inKnots(rushOf(s))} kn push first` }); });
  }
  const said = new Set<string>();
  const warn = (stage: number, text: string) => { if (!said.has(text)) out.push({ level: 'warn', stage, text }); said.add(text); };
  for (const leg of legsOf(design)) {
    const name = many ? `Stage ${stages.length - leg.stage}` : 'Missile';
    if (leg.side) continue;
    if (leg.balance.mood === 'wild') warn(leg.stage, `${name} is unstable`);
    else if (leg.balance.mood === 'stiff') warn(leg.stage, `${name} is sluggish`);
    if (leg.range < 400 && (leg.range || !isManual(design))) warn(leg.stage, `${name} burns out quickly`);
  }
  for (const { spot, item } of layout(design).fins) if (isArm(item)) {
    const stack = stackOf(item);
    const { lit } = plumbing(stack);
    const has = (kind: string) => stack.some((s) => kindOf(s) === kind);
    if (!stack.length) out.push({ level: 'warn', spot, text: `${finPart(item.id).name} carries nothing` });
    else if (has('engine') && !lit.length && !item.feed) out.push({ level: 'warn', spot, text: 'Side motor has no fuel' });
    else if (has('tank') && !lit.length && !item.feed) out.push({ level: 'warn', spot, text: 'Side tanks need a fuel line' });
    if (ringOf(item) === 1 && stack.length) out.push({ level: 'warn', spot, text: 'Side stack pulls to one side' });
    if (!said.has('beside') && stack.some((s) => sectionPart(s.id).damage)) {
      said.add('beside');
      out.push({ level: 'warn', spot, text: 'Side warheads add only a quarter' });
    }
  }
  design.forEach((s, section) => {
    if (kindOf(s) === 'mount' && kindOf(design[section + 1]) !== 'engine') out.push({ level: 'warn', spot: { section }, text: `${sectionPart(s.id).name} holds no motor` });
    if (kindOf(s) === 'bus' && (section !== 1 || !busOf(design))) out.push({ level: 'warn', spot: { section }, text: section === 1 && sectionPart(design[0]!.id).effect === 'torpedo' ? `${sectionPart(design[0]!.id).name} does not fit the bus` : `${sectionPart(s.id).name} holds no warhead` });
    if (kindOf(s) === 'charge' && section <= stages[0]!.to && busOf(design)) out.push({ level: 'warn', spot: { section }, text: `${sectionPart(s.id).name} stays on the bus` });
  });
  // Folge von Hand: was nie drankommt oder zu früh abfällt
  for (const q of qualms(design)) out.push({ level: 'warn', ...q });
  // was in harten Kurven nachgibt, je Stelle einmal
  const loose = new Set<string>();
  for (const { snap, speed, agility } of legsOf(design)) {
    if (!snap || snap.limit >= speed * agility * RAD || loose.has(JSON.stringify(snap.spot))) continue;
    loose.add(JSON.stringify(snap.spot));
    out.push({ level: 'warn', spot: snap.spot, text: snap.fault.cause === 'snap' ? 'Side stack tears off in hard turns' : `${sectionPart(design[snap.spot.section]!.id).name} snaps in hard turns` });
  }
  // Pannen an der Seite und hinter Gittern sieht man dem Stapel nicht an
  const bad = racks.length || isManual(design) || fussy(design) ? verdict(design) : null;
  if (bad) out.push({ level: 'stop', spot: { section: bad.section }, text: TITLES[bad.cause] });
  design.forEach((s, section) => {
    if (section <= stages[0]!.to) return;
    const kind = kindOf(s);
    if (kind === 'charge') out.push({ level: 'warn', spot: { section }, text: `${sectionPart(s.id).name} drops off before impact` });
    if (kind === 'brain' || kind === 'seek' || kind === 'jam') out.push({ level: 'warn', spot: { section }, text: `${sectionPart(s.id).name} drops off with its stage` });
  });
  return out;
}
/** Hat Teile, denen man die Panne nicht am Stapel ansieht */
const fussy = (design: Design): boolean => design.some((s) => {
  const p = sectionPart(s.id);
  return p.kind === 'frame' || p.cooks || p.hold || p.rush || (s.flip && p.kind === 'engine') || s.fins.some((f) => finPart(f.id).rips);
});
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
    // auch der Treibstoff einer Feststoffdose kommt mehrfach
    const heads = i ? null : busOf(design);
    const n = heads ? headsWeigh(heads) : clusterOf(design, i);
    weigh(p.mass * n + (p.fuel ?? 0) * (p.solid ? n : 1), mid);
    if (p.kind === 'nose') push(2.4, mid);
    // ohne Spitze drückt die Luft auf die flache Stirn
    else if (i === 0 && !crownAt(design)) push(2.4, 0);
  });
  for (const f of fins) {
    const p = finOf(f.item);
    weigh(p.mass + (p.fuel ?? 0), f.z);
    push(p.lift, f.z);
    const stack = stackOf(f.item);
    if (!stack.length) continue;
    const n = ringOf(f.item);
    const long = rackLength(stack);
    let z = f.z - long / 2;
    for (const s of stack) {
      const q = sectionOf(s);
      weigh((q.mass + (f.item.spent ? 0 : q.fuel ?? 0)) * n, z + q.length / 2);
      if (q.kind === 'nose') push(0.8 * n, z);
      z += q.length;
    }
    push(1.6 * long * n, f.z);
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
export interface Trouble { /** Schub je Gewicht, gemessen an dem, was es zum Fliegen braucht; 1 = gerade genug */ push?: number; fault?: Fault; /** dreht sich im Flug um sich selbst */ rolls?: true; tilt?: { x: number; y: number }; sag?: number; snap?: Snap }
/** Was zuerst nachgibt: ab limit m/s² quer zum Flug, spot = Seitenträger oder Gitterstück */
export interface Snap { readonly limit: number; readonly spot: Spot; readonly fault: Fault }
const RAD = Math.PI / 180;
/** mitten in der Rakete steht ein Heckkegel nur im Weg */
const STUMP = 0.12;
const wake = (p: { kind: string; drag: number }, last: boolean) => (p.kind === 'tail' && !last ? STUMP : p.drag);
/** Die schwächste Stelle von allem, was noch zusammenhängt */
function weakest(design: Design, racks: readonly Rack[]): Snap | null {
  const out: Snap[] = racks.map((r) => ({
    limit: r.hold, spot: r.spot,
    fault: { cause: 'snap', after: 0, section: r.spot.section, text: `The turn was too hard for the ${finPart(r.fin.id).name}. ${r.fin.brace ? 'The side stack is too heavy.' : 'A strut would help.'}` }
  }));
  design.forEach((s, section) => {
    const { hold } = sectionOf(s);
    if (!hold) return;
    // es zählt die leichtere Hälfte: Sie hängt an der schwereren
    const load = [design.slice(0, section), design.slice(section + 1)].map((half) => (half.length ? balanceOf(half).mass * (1 + lengthOf(half) / 4) : 0));
    const least = Math.min(...load);
    if (least) out.push({ limit: hold / least, spot: { section }, fault: { cause: 'break', after: 0, section, text: `The ${sectionPart(s.id).name} snapped in the turn. Too much weight on it.` } });
  });
  return out.sort((a, b) => a.limit - b.limit)[0] ?? null;
}
/** Gelenk an Stelle i: Es knickt nur, wenn auf beiden Seiten etwas hängt; genau in der Mitte am besten */
function bendOf(design: Design, i: number): number {
  const [front, back] = [design.slice(0, i), design.slice(i + 1)].map((half) => (half.length ? balanceOf(half).mass : 0)) as [number, number];
  return front + back ? (2 * Math.min(front, back)) / (front + back) : 0;
}
/** Dreht sie sich um sich selbst? */
export const spins = (design: Design): boolean => design.some((s) => s.fins.some((f) => finPart(f.id).spins));
/** so viel bleibt im Drall vom Zug zur Seite übrig */
const ROLL = 0.1;
const evenOut = ({ x, y }: { x: number; y: number }): { x: number; y: number } | null => (Math.hypot(x, y) * ROLL < 1 ? null : { x: Math.round(x * ROLL * 10) / 10, y: Math.round(y * ROLL * 10) / 10 });
/** Widerstand einer flachen Stirn */
const BLUNT = 0.9;
/** Was mit Seitenstapeln gerade brennt: span wie in Phase, core = Antriebe im Rumpf, lit = brennende Stapel */
interface Burn { span: number; core: readonly number[]; lit: readonly Rack[] }
/** Widerstand der Seitenstapel: Sie fliegen teils im Windschatten; eine flache Stirn kostet mehr */
const BESIDE = 0.7;
const FLAT = 0.35;
/** Schub eines ganzen Bündels: über diesem Wert zählt nur noch ein Teil */
const PLENTY = 300;
const tame = (power: number): number => (power > PLENTY ? PLENTY + (power - PLENTY) * 0.45 : power);
/** mehrere kleine Köpfe nebeneinander stehen mehr im Wind als eine Spitze */
const HEADS_DRAG = 1.35;
/** Widerstand Stück für Stück; spot null = die flache Stirn ohne Spitze. Die Summe ist der Widerstand im Flug */
export function dragOf(design: Design): { spot: Spot | null; drag: number }[] {
  const out: { spot: Spot | null; drag: number }[] = [];
  if (design[0] && kindOf(design[0]) !== 'nose') out.push({ spot: null, drag: BLUNT });
  design.forEach((s, section) => out.push({ spot: { section }, drag: wake(sectionOf(s), section === design.length - 1) * (section || !busOf(design) ? 1 : HEADS_DRAG) }));
  for (const f of layout(design).fins) {
    out.push({ spot: f.spot, drag: finOf(f.item).drag });
    const stack = stackOf(f.item);
    if (!stack.length) continue;
    const n = ringOf(f.item);
    stack.forEach((s, sub) => out.push({ spot: { ...f.spot, sub }, drag: wake(sectionOf(s), sub === stack.length - 1) * n * BESIDE }));
    if (kindOf(stack[0]) !== 'nose') out.push({ spot: { ...f.spot, sub: 0 }, drag: FLAT * n });
  }
  return out;
}
/** Zug zur Seite ohne jeden Schub, nur durch die Luft: So steht sie im Windkanal */
export function dragTilt(design: Design): { x: number; y: number } | null {
  const lone = racksOf(design, layout(design).starts).filter((q) => q.n === 1).map((q) => ({ angle: q.angle, n: -4 - 4 * q.length }));
  return tiltOf(design, 0, undefined, balanceOf(design).mass, lone);
}
/** design = was noch dranhängt, ab from brennt es; side = zusätzlich diese Kränze */
export function measure(design: Design, from: number, side?: 'boost' | 'pod', burn?: Burn): Stats & Trouble {
  const { mass, weight, margin } = balanceOf(design);
  const { fins, length, starts } = layout(design);
  const own = plumbing(design, from);
  // über eine Leitung brennt auch ein Antrieb ohne eigenen Tank
  const pipes = burn ? { ...own, lit: [...burn.core] } : own;
  const bus = busOf(design);
  let damage = 0;
  /** Ladungen an der Seite */
  const beside: number[] = [];
  let range = 0;
  let power = 0;
  const drag = dragOf(design).reduce((n, q) => n + q.drag, 0);
  let turn = 0;
  let lift = 0;
  let smart = false;
  let thrift = 1;
  // mehrere Antriebe an einem Halter: mehr Schub, aber sie trinken alle
  let crowd = 1;
  const cores: number[] = [];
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
    // was hinter dem Träger steckt, bleibt zurück, wenn er die Köpfe loslässt
    damage += !bus ? p.damage ?? 0 : i ? 0 : bus.n * headDamage(p.damage ?? 0, bus);
    smart ||= p.kind === 'brain';
    if (p.kind === 'gyro') turn = Math.hypot(turn, p.turn! * (p.bends ? bendOf(design, i) : 1));
    if (p.seek && p.seek > (eye?.seek ?? 0)) {
      eye = p;
      look = s.aim ?? 0;
    }
    if (p.jam) quiet *= 1 - p.jam;
    if (pipes.fed.has(i) && !side) range += p.range ?? 0;
    if (pipes.lit.includes(i)) {
      const all = Array.from({ length: clusterOf(design, i) }, () => p.power ?? 0);
      const { power: sum, gain } = team(all);
      // viele starke Antriebe auf einmal: irgendwann schiebt mehr Schub kaum noch
      power += all.length > 1 ? tame(sum) : sum;
      // Feststoffdosen bringen ihren Treibstoff mit, alle anderen teilen sich die Tanks
      crowd *= p.solid ? gain : gain / all.length;
      cores.push(...all);
      thrift *= p.thrift ?? 1;
      if (p.turn) steer(p.turn, starts[i]! + p.length);
    }
    skin(s.metal, p.length);
  });
  for (const f of fins) {
    const p = finOf(f.item);
    lift += p.lift;
    glide = Math.max(glide, p.glide ?? 0);
    if (p.brake) open *= 1 - p.brake;
    if (p.turn) steer(p.turn, f.z);
    const stack = stackOf(f.item);
    if (stack.length) {
      const n = ringOf(f.item);
      for (const s of stack) {
        const q = sectionOf(s);
        if (q.damage) beside.push(...Array.from({ length: n }, () => q.damage!));
        smart ||= q.kind === 'brain';
        if (q.kind === 'gyro' && !q.bends) turn = Math.hypot(turn, q.turn! * Math.sqrt(n));
        if (q.jam) quiet *= 1 - q.jam;
        if (q.seek && q.seek > (eye?.seek ?? 0)) {
          eye = q;
          look = s.aim ?? 0;
        }
        skin(s.metal, q.length * 0.5);
      }
    }
    if (side && p.kind === side && f.spot.section >= from) {
      power += p.power ?? 0;
      if (side === 'boost' || pipes.lit.length) range = side === 'pod' ? range + p.range! : Math.max(range, p.range!);
    }
    skin(f.item.metal, 0.3);
  }
  if (!mass) return { speed: 0, range: 0, damage: 0, agility: 0, wobble: 0, soft: 1 };
  let work = range * thrift * (side === 'boost' ? 1 : crowd);
  if (burn) {
    const all = [...cores.filter(Boolean), ...burn.lit.flatMap((r) => Array.from({ length: r.n * r.motors.length }, () => r.power / r.motors.length))];
    const { power: sum, gain } = team(all);
    // Zusatzraketen schieben obendrauf und bestimmen, wie lange der Abschnitt dauert
    power = side ? tame(power + sum - team(cores.filter(Boolean)).power) : sum;
    if (!side) work = burn.span * gain;
    for (const r of burn.lit) for (const i of r.motors) {
      const { turn: swing } = sectionPart(r.stack[i]!.id);
      if (swing) steer(swing, r.front + r.length);
    }
  }
  const slim = REF.drag / Math.max(0.2, drag);
  const light = REF.mass / mass;
  const nervous = clamp(1.2 - 0.08 * margin, 0.78, 1.16);
  const speed = power * slim ** 0.16 * light ** 0.05;
  // ein Stapel allein auf einer Seite zieht die Rakete herum: brennend nach der einen, tot nach der anderen
  const racks = racksOf(design, starts);
  const spread = (q: Rack) => Array.from({ length: q.n }, (_, i) => q.angle + (i / q.n) * 2 * Math.PI);
  const lone = racks.filter((q) => q.n === 1).map((q) => {
    const hot = burn?.lit.find((r) => r.front === q.front && r.angle === q.angle);
    return { angle: q.angle, n: hot ? hot.power * 0.75 : -4 - 4 * q.length };
  });
  // im Drall hebt sich schiefer Zug fast auf, aber sie lenkt träger
  const rolls = spins(design);
  const pull = tiltOf(design, from, side, mass, lone);
  const tilt = pull && rolls ? evenOut(pull) : pull;
  const agility = turn * light ** 0.52 * (1 + lift / 160) * nervous * (smart ? 1.12 : 1) * (rolls ? 0.72 : 1);
  const nimble = Math.round(AGILE * Math.tanh(agility / AGILE));
  const fault = faultOf(design, { from, speed, side, pipes, power, mass, margin, smart, agility: nimble, tilt,
    ...(burn && { racks: burn.lit.map((q) => ({ stack: q.stack, section: q.spot.section, motors: q.motors, tail: q.front + q.length, angles: spread(q),
      behind: racks.filter((o) => o.front > q.front + q.length - 0.05).map((o) => ({ id: o.stack[0]!.id, z: o.front, angles: spread(o) })) })) }), z: (section, at) => starts[section]! + at });
  const snap = weakest(design, racks);
  return {
    speed: Math.round(speed),
    range: Math.round((work * (1 + glide) * slim ** 0.1 * light ** 0.03) / 10) * 10,
    damage: damage + sideDamage(damage, beside),
    agility: nimble,
    wobble: clamp((CALM - margin - (smart ? 0.9 : 0)) / 1.8, 0, 1) * (rolls ? 0.4 : 1),
    soft: Math.round((soft / area) * 100) / 100,
    ...(eye && { seek: eye.seek!, lock: eye.lock!, ...(eye.bait && { bait: eye.bait }), ...(eye.effect === 'hunt' && { hunts: true as const }), ...(look && { aim: look }) }),
    ...(design[0] && sectionPart(design[0].id).effect && { effect: sectionPart(design[0].id).effect! }),
    ...(design[0]?.fuze && { fuze: design[0].fuze }),
    ...(quiet < 1 && { jam: Math.round((1 - quiet) * 100) / 100 }),
    ...(sneak && { sneak: Math.round((sneak / area) * 100) / 100 }),
    ...(fault && { fault }),
    push: Math.round((power / mass / WEAK) * 100) / 100,
    ...(tilt && { tilt }),
    ...(rolls && { rolls }),
    ...(fault?.cause === 'weak' && { sag: Math.round((1 - power / mass / WEAK) * 60 + 28) }),
    // was jede Kurve aushält, muss niemand wissen
    ...(snap && snap.limit < speed * nimble * RAD * 1.6 && { snap: { ...snap, limit: Math.round(snap.limit * 10) / 10 } }),
    ...(bus && { bus }),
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
  /** Antriebe im Rumpf, die brennen (Nummer des Teils) */
  lit: readonly number[];
  /** Seitenstapel, die brennen, und die am Ende dieses Abschnitts abfallen. last = danach ist auch die Stufe leer */
  racks?: { lit: readonly Spot[]; gone: readonly Spot[]; last: boolean };
  /** Folge von Hand: Nummer des Schritts, und ab welchem Teil danach alles abfällt; null = nichts */
  step?: number;
  cut?: number | null;
  /** der nächste Antrieb zündet durch den offenen Ring, ohne Pause */
  hot?: true;
  balance: Balance;
}
/** Tanks und Antriebe im Rumpf dieser Stufe */
export function corePool(design: Design, from: number): { fuel: number; motors: number[]; engines: number; thrift: number } {
  const { lit, fed } = plumbing(design, from);
  // ohne eigenen Tank kann ihn immer noch eine Leitung füttern
  const motors = lit.length ? lit : design.flatMap((s, i) => (i >= from && kindOf(s) === 'engine' ? [i] : []));
  return {
    fuel: [...fed].reduce((n, i) => n + (sectionOf(design[i]!).range ?? 0) * (sectionPart(design[i]!.id).solid ? clusterOf(design, i) : 1), 0), motors,
    engines: motors.reduce((n, i) => n + clusterOf(design, i), 0),
    thrift: motors.reduce((n, i) => n * (sectionOf(design[i]!).thrift ?? 1), 1)
  };
}
/** Kränze einer Stufe weglassen, sobald sie leer sind */
export const strip = (design: Design, from: number, gone: readonly string[]): Design =>
  design.map((s, i) => (i >= from && s.fins.some((f) => gone.includes(finPart(f.id).kind)) ? { ...s, fins: s.fins.filter((f) => !gone.includes(finPart(f.id).kind)) } : s));
/** Flug der Reihe nach: hinterste Stufe zuerst, je Stufe zuerst Zusatzraketen, dann Abwurftanks, dann der eigene Tank */
export function legsOf(design: Design): Leg[] {
  // ein Staustrahler wartet auf Anlauf, auch in der Folge von selbst
  if (isManual(design) || hasRush(design)) return manualLegs(design);
  const stages = stagesOf(design);
  const out: Leg[] = [];
  for (let stage = stages.length - 1; stage >= 0; stage--) {
    const { from, to } = stages[stage]!;
    const whole = design.slice(0, to + 1);
    const has = (kind: string) => whole.slice(from).some((s) => s.fins.some((f) => finPart(f.id).kind === kind));
    const drop = DROPS[(stage && design[from]!.drop) || 0]!;
    const bare = strip(whole, from, ['boost', 'pod']);
    // brennt an der Seite etwas mit oder hängt Treibstoff daran, zählt jeder Seitentank einzeln
    // Grossraketen rechnen anders, siehe rocket.ts
    const racks = design[0] && sectionPart(design[0].id).space ? [] : racksOf(whole, layout(whole).starts, from);
    const arms = racks.map((r) => r.fin);
    const leg = (now: Design, side?: 'boost' | 'pod', burn?: Burn) => {
      const l: Leg = { ...measure(now, from, side, burn), stage, ...(side && { side }), ...(drop && { drop }), lit: burn ? burn.core : plumbing(now, from).lit, balance: balanceOf(now) };
      // gezählt wird im ganzen Bauplan: Abgeworfenes hat die Plätze verschoben
      const weak = l.snap?.spot;
      const at = weak?.fin === undefined ? -1 : arms.indexOf(now[weak.section]!.fins[weak.fin]!);
      if (at >= 0) l.snap = { ...l.snap!, spot: racks[at]!.spot };
      out.push(l);
      return l;
    };
    const pool = corePool(bare, from);
    const work = phasesOf(pool, racks);
    const aside = racks.some((r) => r.motors.length || (r.line && r.fuel));
    // Zusatzraketen und Abwurftanks zuerst; was an der Seite steckt, zündet gleich mit
    for (const side of ['boost', 'pod'] as const) {
      if (!has(side)) continue;
      const now = side === 'pod' ? strip(whole, from, ['boost']) : whole;
      const [first] = work;
      if (!aside || !first) leg(now, side);
      else leg(now, side, { span: first.span, core: first.core ? pool.motors : [], lit: first.lit.map((i) => racks[i]!) }).racks = { lit: first.lit.map((i) => racks[i]!.spot), gone: [], last: false };
    }
    if (!aside) {
      leg(bare);
      continue;
    }
    let now = bare;
    work.forEach((phase, k) => {
      const l = leg(now, undefined, { span: phase.span, core: phase.core ? pool.motors : [], lit: phase.lit.map((i) => racks[i]!) });
      const gone = phase.empty.filter((i) => racks[i]!.drops);
      l.racks = { lit: phase.lit.map((i) => racks[i]!.spot), gone: gone.map((i) => racks[i]!.spot), last: k === work.length - 1 };
      const off = gone.map((i) => arms[i]!);
      for (const i of phase.empty) if (!racks[i]!.drops) {
        const [was, dry]: [Fin, Fin] = [arms[i]!, { ...arms[i]!, spent: true }];
        arms[i] = dry;
        now = now.map((s) => (s.fins.includes(was) ? { ...s, fins: s.fins.map((f) => (f === was ? dry : f)) } : s));
      }
      now = now.map((s) => (s.fins.some((f) => off.includes(f)) ? { ...s, fins: s.fins.filter((f) => !off.includes(f)) } : s));
    });
    if (!work.length) leg(bare);
  }
  // durch den offenen Ring zündet die nächste Stufe, bevor er loslässt
  out.forEach((l, i) => { if (out[i + 1] && out[i + 1]!.stage !== l.stage && design[stages[l.stage]!.from]!.id === 'split-2') l.hot = true; });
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
  const { stage: _, balance: __, side: ___, drop: ____, fault: _____, tilt: ______, sag: _______, lit: ________, racks: _________, snap: __________, step: _s, cut: _c, hot: _h, push: _p, ...last } = legs.at(-1)!;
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
export const piecesIn = (design: Design): (Section | Fin)[] => design.flatMap((s) => [s, ...s.fins.flatMap((f): (Section | Fin)[] => [f, ...stackOf(f)])]);
export const partsIn = (design: Design): PartId[] => [...new Set(piecesIn(design).flatMap((x): PartId[] => [x.id, ...(Object.keys(LINKS) as LinkId[]).filter((id) => x[LINKS[id]])]))];

/** Gespeicherten Bauplan lesen; owned und metals = was montiert sein darf, part = Baugruppe. null = unbrauchbar */
export function parseDesign(raw: unknown, owned: readonly PartId[], metals: readonly Metal[] = [], space = false, part = false): Design | null {
  if (!Array.isArray(raw) || raw.length > 24) return null;
  const out: Section[] = [];
  const fins: { item: Loose; host: number; at: number }[] = [];
  let z = 0;
  /** Teile an einem Seitenträger; was nicht passt, fällt samt allem dahinter weg */
  const beside = (list: unknown, arm: FinId): Section[] => {
    const stack: Section[] = [];
    for (const x of Array.isArray(list) ? list.slice(0, RACK_PARTS) : []) {
      const { id } = (x ?? {}) as { id?: unknown };
      const p = typeof id === 'string' ? partById(id) : undefined;
      if (!p || !('length' in p) || !owned.includes(p.id) || !isAside({ id: p.id }, { id: arm }) || (p.kind === 'nose' && stack.length)) break;
      stack.push(plain(p.id, cleanTrim(p.id, x as Trim, metals)));
      if (rackLength(stack) > RACK_LENGTH + 1e-6) stack.pop();
    }
    return stack;
  };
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
        if (isLink(fin.id)) continue;
        const stack = fin.kind === 'arm' ? beside((f as { stack?: unknown }).stack, fin.id) : [];
        const { feed, brace, ...trim } = cleanTrim(fin.id, f as Trim, metals);
        fins.push({ item: { id: fin.id, ...trim, ...(feed && owned.includes('line-1') && { feed }), ...(brace && owned.includes('strut-1') && { brace }), ...(stack.length && { stack }) }, host: i, at });
      }
    }
    out.push(section);
    z += length;
  }
  // auch falsch Zusammengestecktes bleibt, wie es ist; nur eine Spitze steckt immer vorn, höchstens hinter Rettungsteilen
  if (z > MAX_LENGTH + 1e-6 || out.some((s, i) => kindOf(s) === 'nose' && i !== leadOf(out))) return null;
  let design: Design = out;
  for (const f of fins) {
    const z = layout(design).starts[f.host]! + f.at;
    // nur, wo sie wirklich Platz hat (zwei Rundungen dürfen sich addieren); bei einer Baugruppe prüft das erst das Einsetzen
    if (part || Math.abs((freeSpot(design, f.item.id, z) ?? Infinity) - z) < 2 * ROUND) design = hang(design, f.item, z, f.host);
  }
  return design;
}
