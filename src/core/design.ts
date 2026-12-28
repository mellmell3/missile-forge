/**
 * Baukasten: Eine Rakete ist ein Stapel aus Teilen, vorne die Spitze, hinten der Antrieb.
 * Ruder und Flügel sitzen zu viert aussen an einem Rumpfteil und wandern mit ihm mit.
 * Alle Funktionen geben einen neuen Bauplan zurück; null = passt nicht.
 */
import {
  cleanTrim, finOf, finPart, isFin, METALS, partById, sectionOf, sectionPart,
  type FinId, type Metal, type PartId, type SectionId, type Stats, type Trim
} from './parts.ts';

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
const plain = (id: SectionId, trim: Trim = {}): Section => ({ id, ...cleanTrim(id, trim), fins: [] });
const loose = (item: FinId | Loose): Loose => (typeof item === 'string' ? { id: item } : item);
/** + 0 macht aus -0 eine gewöhnliche Null */
const cents = (v: number) => Math.round(v * 100) / 100 + 0;

export interface Layout {
  length: number;
  /** Vorderkante jedes Teils, gemessen ab der Spitze */
  starts: number[];
  /** Bereich mit glatter Rumpfwand, nur dort halten Flossen */
  hull: readonly [number, number];
  fins: { spot: Spot; id: FinId; item: Fin; z: number }[];
}
export function layout(design: Design): Layout {
  let z = 0;
  const starts: number[] = [];
  const fins: Layout['fins'] = [];
  let hull: [number, number] | null = null;
  design.forEach((s, section) => {
    const { length, kind } = sectionOf(s);
    starts.push(z);
    if (kind !== 'nose' && kind !== 'engine') hull = [hull ? (hull as [number, number])[0] : z, z + length];
    s.fins.forEach((f, fin) => fins.push({ spot: { section, fin }, id: f.id, item: f, z: z + f.at }));
    z += length;
  });
  // ohne Rumpf: die Naht hinter der Spitze
  const seam = kindOf(design[0]) === 'nose' ? sectionPart(design[0]!.id).length : 0;
  return { length: z, starts, hull: hull ?? [seam, seam], fins: fins.sort((a, b) => a.z - b.z) };
}
export const lengthOf = (design: Design): number => design.reduce((n, s) => n + sectionOf(s).length, 0);

/** Freier Platz für eine Flosse, so nah wie möglich bei z (ab der Spitze) */
function freeSpot(design: Design, id: FinId, z: number): number | null {
  const { hull, fins } = layout(design);
  const [front, back] = finPart(id).reach;
  const lo = hull[0] + front;
  const hi = hull[1] - back;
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
  const { starts } = layout(design);
  let host = own ?? 0;
  if (own === undefined) design.forEach((s, i) => {
    const kind = kindOf(s);
    if (kind !== 'nose' && kind !== 'engine' && z >= starts[i]! - 1e-6) host = i;
  });
  const fin: Fin = { id: item.id, ...cleanTrim(item.id, item), at: cents(z - starts[host]!) };
  return design.map((s, i) => (i === host ? { ...s, fins: [...s.fins, fin].sort((a, b) => a.at - b.at) } : s));
}

/** Flosse an die nächste freie Stelle bei z hängen, in 5-cm-Schritten */
export function mount(design: Design, item: FinId | Loose, z: number): Design | null {
  const fin = loose(item);
  const start = layout(design).hull[0];
  const at = freeSpot(design, fin.id, start + Math.round((z - start) / SNAP) * SNAP);
  return at === null ? null : hang(design, fin, at);
}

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

/** Stellen, an denen ein Rumpfteil hineinpasst: index im Stapel und Lage ab der Spitze */
export function joints(design: Design): { index: number; z: number }[] {
  const { starts, length } = layout(design);
  const first = kindOf(design[0]) === 'nose' ? 1 : 0;
  const last = kindOf(design.at(-1)) === 'engine' ? design.length - 1 : design.length;
  return Array.from({ length: Math.max(1, last - first + 1) }, (_, i) => ({ index: first + i, z: starts[first + i] ?? length }));
}

/** Rumpfteil einsetzen (index wird passend begrenzt). Spitze und Antrieb ersetzen ihren Vorgänger. */
export function insert(design: Design, item: SectionId | Section, index = Infinity): Design | null {
  const s = typeof item === 'string' ? plain(item) : item;
  const kind = kindOf(s);
  let out: Section[];
  if (kind === 'nose') out = [s, ...design.filter((d) => kindOf(d) !== 'nose')];
  else if (kind === 'engine') out = [...design.filter((d) => kindOf(d) !== 'engine'), s];
  else {
    const spots = joints(design);
    const at = Math.min(spots.at(-1)!.index, Math.max(spots[0]!.index, index));
    out = [...design.slice(0, at), s, ...design.slice(at)];
  }
  return lengthOf(out) > MAX_LENGTH + 1e-6 ? null : tidy(out);
}

export function remove(design: Design, spot: Spot): Design {
  if (spot.fin !== undefined) return design.map((s, i) => (i === spot.section ? { ...s, fins: s.fins.filter((_, k) => k !== spot.fin) } : s));
  return tidy(design.filter((_, i) => i !== spot.section));
}

export const itemAt = (design: Design, spot: Spot): Section | Fin | undefined =>
  (spot.fin === undefined ? design[spot.section] : design[spot.section]?.fins[spot.fin]);
export const idAt = (design: Design, spot: Spot): PartId | undefined => itemAt(design, spot)?.id;

/** Beim Austauschen übernimmt das neue Teil Lack und Material des alten, nicht aber die Grösse */
export function heir(design: Design, id: PartId): Trim {
  const { kind } = partById(id)!;
  const old = isFin(id) ? layout(design).fins.filter((f) => finPart(f.id).kind === kind).at(-1)?.item
    : kind === 'nose' || kind === 'engine' ? design.find((s) => kindOf(s) === kind) : undefined;
  return cleanTrim(id, { ...old, size: undefined });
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

/** Antippen: Teil an der besten Stelle anstecken. Spitze, Antrieb, Ruder und Flügel tauschen das vorhandene aus. */
export function add(design: Design, id: PartId): Design | null {
  if (!isFin(id)) {
    const kind = sectionPart(id).kind;
    if (kind === 'nose' || kind === 'engine') return insert(design, plain(id, heir(design, id)));
    // Ladung und Elektronik nach vorn, Tanks nach hinten: so bleibt das Gewicht vorn
    let index = Infinity;
    if (kind !== 'tank') index = design.findIndex((s) => kindOf(s) === 'tank');
    // Ruder hinten bleiben hinten: der Tank kommt vor das Stück, an dem sie sitzen
    else index = layout(design).fins.at(-1)?.spot.section ?? Infinity;
    return insert(design, id, index < 0 ? Infinity : index);
  }
  const { hull, fins } = layout(design);
  const kind = finPart(id).kind;
  const old = fins.filter((f) => finPart(f.id).kind === kind).at(-1);
  if (old) return mount(remove(design, old.spot), { id, ...heir(design, id) }, old.z);
  return mount(design, id, kind === 'fin' ? hull[1] : hull[0] + (hull[1] - hull[0]) * 0.62);
}

/** Schrittweise verschieben: Rumpfteil um einen Platz, Flosse um 10 cm. way = -1 nach vorn, 1 nach hinten */
export function shift(design: Design, spot: Spot, way: -1 | 1): { design: Design; spot: Spot } | null {
  const id = idAt(design, spot);
  if (!id) return null;
  if (isFin(id)) {
    const from = layout(design).fins.find((f) => f.spot.section === spot.section && f.spot.fin === spot.fin)!;
    const { at: _, ...item } = from.item;
    const rest = remove(design, spot);
    // über andere Flossen hinwegspringen
    for (let d = 0.1; d < MAX_LENGTH; d += 0.1) {
      const next = mount(rest, item, from.z + way * d);
      const now = next && findFin(next, id, from.z + way * d);
      if (next && now && (now.z - from.z) * way > 0.04) return { design: next, spot: now.spot };
    }
    return null;
  }
  const kind = sectionPart(id).kind;
  const target = spot.section + way;
  const other = kindOf(design[target]);
  if (kind === 'nose' || kind === 'engine' || !other || other === 'nose' || other === 'engine') return null;
  const out = [...design];
  [out[spot.section], out[target]] = [out[target]!, out[spot.section]!];
  return { design: tidy(out), spot: { section: target } };
}
function findFin(design: Design, id: FinId, z: number): Layout['fins'][number] | undefined {
  return layout(design).fins.filter((f) => f.id === id).sort((a, b) => Math.abs(a.z - z) - Math.abs(b.z - z))[0];
}

/** Was zum Fliegen noch fehlt */
export function missing(design: Design): string | null {
  const has = (kind: string) => design.some((s) => kindOf(s) === kind);
  if (!has('nose')) return 'Spitze fehlt';
  if (!has('engine')) return 'Antrieb fehlt';
  if (!has('tank')) return 'Tank fehlt';
  if (!layout(design).fins.some((f) => finPart(f.id).turn > 0) && !design.some((s) => sectionPart(s.id).turn)) return 'Ruder fehlen';
  return null;
}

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
  });
  for (const f of fins) {
    const p = finOf(f.item);
    weigh(p.mass, f.z);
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

export function statsOf(design: Design): Stats {
  const { mass, weight, margin } = balanceOf(design);
  const { fins, length, starts } = layout(design);
  let damage = 0;
  let range = 0;
  let power = 0;
  let drag = 0;
  let turn = 0;
  let lift = 0;
  let smart = false;
  let thrift = 1;
  let glide = 0;
  // Ruder wirken über den Hebel zum Schwerpunkt; ein zweiter Kranz hilft nur noch wenig
  const steer = (force: number, z: number) => { turn = Math.hypot(turn, force * clamp(Math.abs(z - weight) / (length * 0.38), 0.25, 1.15)); };
  // Material wiegt nach Länge, ein Flossenkranz zählt wie 30 cm Rumpf
  let area = 0;
  let soft = 0;
  const skin = (metal: Metal | undefined, long: number) => {
    area += long;
    soft += long * (metal ? METALS[metal].soft : 1);
  };
  design.forEach((s, i) => {
    const p = sectionOf(s);
    damage += p.damage ?? 0;
    range += p.range ?? 0;
    power += p.power ?? 0;
    drag += p.drag;
    smart ||= p.kind === 'brain';
    thrift *= p.thrift ?? 1;
    if (p.turn) steer(p.turn, starts[i]! + p.length);
    skin(s.metal, p.length);
  });
  for (const f of fins) {
    const p = finOf(f.item);
    drag += p.drag;
    lift += p.lift;
    glide = Math.max(glide, p.glide ?? 0);
    if (p.turn) steer(p.turn, f.z);
    skin(f.item.metal, 0.3);
  }
  if (!mass) return { speed: 0, range: 0, damage: 0, agility: 0, wobble: 0, soft: 1 };
  const slim = REF.drag / Math.max(0.2, drag);
  const light = REF.mass / mass;
  const nervous = clamp(1.2 - 0.08 * margin, 0.78, 1.16);
  const speed = power * slim ** 0.16 * light ** 0.05;
  const agility = turn * light ** 0.52 * (1 + lift / 160) * nervous * (smart ? 1.12 : 1);
  return {
    speed: Math.round(speed),
    range: Math.round((range * thrift * (1 + glide) * slim ** 0.1 * light ** 0.03) / 10) * 10,
    damage,
    agility: Math.round(AGILE * Math.tanh(agility / AGILE)),
    wobble: clamp((CALM - margin - (smart ? 0.9 : 0)) / 1.8, 0, 1),
    soft: Math.round((soft / area) * 100) / 100
  };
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

/** Gespeicherten Bauplan lesen; owned und metals = was montiert sein darf. null = unbrauchbar */
export function parseDesign(raw: unknown, owned: readonly PartId[], metals: readonly Metal[] = []): Design | null {
  if (!Array.isArray(raw) || raw.length > 24) return null;
  const out: Section[] = [];
  const fins: { item: Loose; host: number; at: number }[] = [];
  let z = 0;
  for (const [i, item] of raw.entries()) {
    const { id, fins: list } = (item ?? {}) as { id?: unknown; fins?: unknown };
    const part = typeof id === 'string' ? partById(id) : undefined;
    if (!part || !('length' in part) || !owned.includes(part.id)) return null;
    const section = plain(part.id, cleanTrim(part.id, item as Trim, metals));
    const { length } = sectionOf(section);
    if ((part.kind === 'nose' && i > 0) || (part.kind === 'engine' && i < raw.length - 1)) return null;
    for (const f of Array.isArray(list) ? list : []) {
      const { id: fid, at } = (f ?? {}) as { id?: unknown; at?: unknown };
      const fin = typeof fid === 'string' ? partById(fid) : undefined;
      if (fin && 'reach' in fin && owned.includes(fin.id) && typeof at === 'number' && at >= 0 && at <= length + ROUND) {
        fins.push({ item: { id: fin.id, ...cleanTrim(fin.id, f as Trim, metals) }, host: i, at });
      }
    }
    out.push(section);
    z += length;
  }
  if (z > MAX_LENGTH + 1e-6) return null;
  let design: Design = out;
  for (const f of fins) {
    const z = layout(design).starts[f.host]! + f.at;
    // nur, wo sie wirklich Platz hat
    if (freeSpot(design, f.item.id, z) === z) design = hang(design, f.item, z, f.host);
  }
  return design;
}
