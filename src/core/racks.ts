/**
 * Seitenstapel: Pylone und Seitentrenner sitzen wie Booster aussen am Rumpf und tragen einen eigenen Stapel aus Rumpfteilen.
 * Hier steht, wer wann brennt und aus welchem Tank. Eine Ebene tief, alle Kopien rundherum sind gleich.
 */
import { angleOf, finOf, finPart, ringOf, sectionOf, sectionPart, type FinId, type Trim } from './parts.ts';
import { plumbing } from './faults.ts';
import type { Design, Fin, Section, Spot } from './design.ts';

/** So viele Teile und so lang darf ein Seitenstapel sein */
export const RACK_PARTS = 8;
export const RACK_LENGTH = 4.2;
/** Eine Ladung an der Seite trifft nur zu einem Viertel, und alle zusammen bringen höchstens ein Viertel der stärksten Ladung: Mehr davon ersetzt keine Forschung */
const BESIDE = 0.25;
/** main = Ladung im Rumpf, beside = jede einzelne Ladung an der Seite */
export const sideDamage = (main: number, beside: readonly number[]): number =>
  Math.round(BESIDE * Math.min(beside.reduce((n, d) => n + d, 0), Math.max(main, ...beside)));
/** Mehrere Antriebe zusammen: jeder weitere bringt weniger; ein einzelner bleibt, wie er ist */
const TEAM = 0.4;
const EPS = 1e-6;

export const isArm = (f: { readonly id: FinId }): boolean => finPart(f.id).kind === 'arm';
/** Passt an diesen Seitenträger: keine Trennringe, Halter und Mehrfachträger, keine Nutzlast, kein Staustrahler, und nur Teile von der gleichen Werkbank */
export const isAside = (s: { readonly id: Section['id'] }, arm: { readonly id: FinId }): boolean => {
  const p = sectionPart(s.id);
  return !['split', 'mount', 'bus', 'cargo'].includes(p.kind) && !p.rush && !!p.space === !!finPart(arm.id).space && !(p.space && p.kind === 'nose' && (p.orbit || p.range));
};
export const stackOf = (f: Partial<Pick<Fin, 'stack'>>): readonly Section[] => f.stack ?? [];
export const rackLength = (stack: readonly Section[]): number => stack.reduce((n, s) => n + sectionOf(s).length, 0);

export interface Rack {
  /** Platz im ganzen Bauplan */
  spot: Spot;
  fin: Fin;
  /** so viele rundherum, und Winkel des ersten */
  n: number;
  angle: number;
  /** Vorderkante und Länge, in Metern ab der Spitze */
  front: number;
  length: number;
  stack: readonly Section[];
  /** fällt ab, wenn er leer ist */
  drops: boolean;
  /** Treibstoffleitung zum Rumpf */
  line: boolean;
  /** Gewicht einer Kopie, und so viel Querbeschleunigung in m/s² hält ihr Träger aus */
  mass: number;
  hold: number;
  /** Antriebe im Stapel, die Treibstoff bekommen könnten */
  motors: number[];
  power: number;
  thrift: number;
  /** nutzbarer Treibstoff einer Kopie, in Metern Reichweite */
  fuel: number;
}
/** mit Streben hält ein Träger so viel mehr */
export const BRACE = 2.6;
/** Der Antrieb dieser Stufe hat seinen Treibstoff selbst */
export function solidCore(design: Design, section: number): boolean {
  const end = design.findIndex((s, i) => i > section && sectionPart(s.id).kind === 'split');
  const start = design.findLastIndex((s, i) => i <= section && sectionPart(s.id).kind === 'split');
  const motors = design.slice(Math.max(0, start), end < 0 ? undefined : end).map((s) => sectionPart(s.id)).filter((p) => p.kind === 'engine');
  return motors.length > 0 && motors.every((p) => p.solid);
}
/** alle Seitenstapel ab Teil from; leere Pylone zählen nicht */
export function racksOf(design: Design, starts: readonly number[], from = 0): Rack[] {
  return design.flatMap((s, section) => s.fins.flatMap((fin, k): Rack[] => {
    const stack = stackOf(fin);
    if (section < from || !stack.length) return [];
    const { lit, fed } = plumbing(stack);
    // ein Feststoffantrieb im Rumpf kann nichts trinken, einer an der Seite nichts abgeben
    const line = !!fin.feed && !solidCore(design, section) && !stack.some((x) => sectionPart(x.id).solid);
    const mass = stack.reduce((n, x) => n + sectionOf(x).mass + (fin.spent ? 0 : sectionOf(x).fuel ?? 0), 0);
    // mit Leitung bekommt auch ein Antrieb ohne eigenen Tank etwas ab
    const motors = lit.length ? lit : line ? stack.flatMap((x, i) => (sectionPart(x.id).kind === 'engine' ? [i] : [])) : [];
    const engines = motors.map((i) => sectionOf(stack[i]!));
    const length = rackLength(stack);
    return [{
      spot: { section, fin: k }, fin, n: ringOf(fin), angle: angleOf(fin), front: starts[section]! + fin.at - length / 2, length, stack,
      drops: !!finPart(fin.id).drops, line, motors, mass,
      hold: (finOf(fin).hold! * (fin.brace ? BRACE : 1)) / (mass * (1 + length / 4)),
      power: engines.reduce((n, e) => n + (e.power ?? 0), 0), thrift: engines.reduce((n, e) => n * (e.thrift ?? 1), 1),
      fuel: stack.reduce((n, x, i) => n + (!fin.spent && (lit.length ? fed.has(i) : line) ? sectionOf(x).range ?? 0 : 0), 0)
    }];
  }));
}

/** Ein Abschnitt, in dem sich nichts ändert */
export interface Phase {
  /** so weit käme ein einzelner Antrieb in dieser Zeit */
  span: number;
  core: boolean;
  /** Nummern der Seitenstapel, die brennen, und die danach leer sind */
  lit: number[];
  empty: number[];
}
/**
 * Alles zündet gleichzeitig. Mit Leitung trinkt der Rumpf zuerst aus den Seitentanks und spart seinen eigenen;
 * ohne Leitung brennt jeder für sich, und Seitentanks ohne Antrieb nützen nichts.
 */
export function phasesOf(core: { fuel: number; engines: number; thrift: number }, racks: readonly Rack[]): Phase[] {
  let own = core.fuel;
  const left = racks.map((r) => r.fuel * r.n);
  const alive = racks.map(() => true);
  const out: Phase[] = [];
  for (let k = 0; k < 2 * racks.length + 2; k++) {
    const feeders = racks.flatMap((r, i) => (alive[i] && r.line && left[i]! > EPS ? [i] : []));
    const main = core.engines > 0 && (own > EPS || feeders.length > 0);
    const lit = racks.flatMap((r, i) => (alive[i] && r.motors.length && (left[i]! > EPS || (r.line && own > EPS)) ? [i] : []));
    if (!main && !lit.length) break;
    let ownDrain = 0;
    const drain = racks.map(() => 0);
    if (main) {
      const rate = core.engines / core.thrift;
      if (feeders.length) for (const i of feeders) drain[i]! += rate / feeders.length;
      else ownDrain += rate;
    }
    for (const i of lit) {
      const rate = (racks[i]!.n * racks[i]!.motors.length) / racks[i]!.thrift;
      if (left[i]! > EPS) drain[i]! += rate;
      else ownDrain += rate;
    }
    const span = Math.min(ownDrain ? own / ownDrain : Infinity, ...drain.map((d, i) => (d ? left[i]! / d : Infinity)));
    own -= ownDrain * span;
    const empty: number[] = [];
    drain.forEach((d, i) => {
      if (!d) return;
      left[i]! -= d * span;
      if (left[i]! > EPS) return;
      left[i] = 0;
      empty.push(i);
      if (racks[i]!.drops) alive[i] = false;
    });
    out.push({ span, core: main, lit, empty });
  }
  return out;
}

/** Kraft mehrerer Antriebe zusammen, und wie viel schneller als der stärkste allein */
export function team(powers: readonly number[]): { power: number; gain: number } {
  const top = Math.max(0, ...powers);
  if (!top) return { power: 0, gain: 1 };
  const gain = (powers.reduce((a, b) => a + b, 0) / top) ** TEAM;
  return { power: top * gain, gain };
}

/** So viele Antriebe sitzen an dieser Stelle: ein Halter davor vervielfacht sie */
export const clusterOf = (stack: readonly Section[], i: number): number =>
  (sectionPart(stack[i]!.id).kind === 'engine' && stack[i - 1] && sectionPart(stack[i - 1]!.id).kind === 'mount' ? sectionPart(stack[i - 1]!.id).count! : 1);

/** Wie oft sich Seitenstapel mit anderen, mit Boostern oder Zusatztanks in die Quere kommen; ohne Seitenträger immer 0 */
export function clashes(design: Design, starts: readonly number[]): number {
  if (!design.some((s) => s.fins.some(isArm))) return 0;
  const all = design.flatMap((s, i) => s.fins.flatMap((f) => {
    const p = finPart(f.id);
    if (!['arm', 'boost', 'pod'].includes(p.kind)) return [];
    const half = isArm(f) ? Math.max(p.reach[0], rackLength(stackOf(f)) / 2) : p.reach[0];
    const z = starts[i]! + f.at;
    const n = ringOf(f);
    return [{ a: z - half, b: z + half, angles: Array.from({ length: n }, (_, k) => angleOf(f) + (k / n) * 2 * Math.PI) }];
  }));
  return all.reduce((n, p, i) => n + all.slice(i + 1).filter((q) => p.a < q.b - 0.02 && q.a < p.b - 0.02 && p.angles.some((x) => q.angles.some((y) => Math.cos(x - y) > 0.72))).length, 0);
}

/** Nur was zur Anpassung gehört, samt Stapel; für Teile, die umgehängt werden */
export type Held = { readonly id: FinId; readonly stack?: readonly Section[] } & Trim;
