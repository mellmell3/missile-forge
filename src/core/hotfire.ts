/**
 * Prüfstand: Die Rakete ist fest eingespannt und spielt ihre Zündfolge am Boden durch. Gerechnet wird nichts Neues: Es sind dieselben Abschnitte wie im Flug.
 * Was nur die Luft anrichtet (überschlagen, herumziehen, in Kurven brechen), sieht man hier nicht.
 */
import { layout, legsOf, sameSpot, stagesOf, type Design, type Leg, type Spot } from './design.ts';
import { TITLES, type Fault } from './faults.ts';
import { finPart, partById, ringOf, sectionPart, type PartId } from './parts.ts';
import { racksOf, stackOf } from './racks.ts';

/** So lange brennt der ganze Versuch höchstens, in Sekunden; längere laufen schneller ab */
export const LONGEST = 14;
/** Pause vor dem ersten Zünden, und so lange bleibt danach alles liegen */
export const COUNT = 1.2;
export const REST = 2.6;
/** Pause zwischen zwei Stufen am geschlossenen Ring */
const GAP = 0.45;

export interface Blaze {
  leg: number;
  /** Schritt der Zündfolge, ab 0 */
  step: number;
  stage: number;
  /** Sekunden seit dem Start; warm = der Ring dazwischen ist offen, es gibt keine Pause */
  start: number;
  end: number;
  /** Antriebe im Rumpf, Seitenstapel (samt ihren brennenden Teilen) und Zusatzraketen, die jetzt brennen */
  core: readonly number[];
  sides: readonly { spot: Spot; motors: readonly number[] }[];
  boost: readonly Spot[];
  /** Schub je Gewicht; 1 = gerade genug zum Fliegen */
  push: number;
  /** Antriebe, die neu dazukommen, und ob einer vom Abschnitt davor ohne Pause weiterbrennt */
  fresh: readonly string[];
  carry: boolean;
  /** fällt am Ende ab: alles ab diesem Teil, und einzelne Kränze */
  drop: { from: number | null; spots: readonly Spot[] };
}
export interface HotFire {
  blazes: readonly Blaze[];
  /** so viel schneller als in Wirklichkeit */
  pace: number;
  /** hier ist Schluss: Knall, oder alles verbrannt */
  end: number;
  bang: { fault: Fault; title: string } | null;
  /** verbrannte Flossen: ab wann, und welche */
  scorch: { at: number; section: number; fins?: PartId | undefined; text: string } | null;
  /** zum Schluss zündet nichts (mehr) */
  dud: { cause: Fault['cause']; text: string } | null;
}

const stepOf = (l: Leg, stages: number): number => l.step ?? stages - 1 - l.stage;

export function hotFire(design: Design): HotFire | null {
  if (!design.length || (design[0] && sectionPart(design[0].id).space)) return null;
  const stages = stagesOf(design);
  const legs = legsOf(design);
  const racks = racksOf(design, layout(design).starts);
  const seconds = legs.map((l) => (l.speed ? l.range / l.speed : 0));
  // gerafft wird nur, was man wirklich sieht: Nach dem Knall kommt nichts mehr
  const burst = legs.findIndex((l) => l.fault?.cause === 'burn');
  const played = burst < 0 ? seconds : [...seconds.slice(0, burst), Math.min(legs[burst]!.fault!.after, seconds[burst]! || Infinity)];
  const total = played.reduce((a, b) => a + b, 0);
  const pace = Math.max(1, total / LONGEST);
  const blazes: Blaze[] = [];
  let at = COUNT;
  let bang: HotFire['bang'] = null;
  let scorch: HotFire['scorch'] = null;
  for (const [i, l] of legs.entries()) {
    const { from } = stages[l.stage]!;
    if (i >= played.length) break;
    const time = played[i]! / pace;
    const fins = (kind: string): Spot[] => design.flatMap((s, section) => (section < from || section > stages[l.stage]!.to ? [] : s.fins.flatMap((f, fin) => (finPart(f.id).kind === kind ? [{ section, fin }] : []))));
    const next = legs[i + 1];
    // von selbst fällt am Ende einer Stufe alles ab ihrem Ring; von Hand steht es dabei
    const cut = l.cut !== undefined ? l.cut : next && next.stage !== l.stage ? from : null;
    const { fault } = l;
    const old = blazes.at(-1);
    const blaze: Blaze = {
      leg: i, step: stepOf(l, stages.length), stage: l.stage, start: at, end: at + time, core: l.speed ? l.lit : [],
      sides: (l.racks?.lit ?? []).map((spot) => ({ spot, motors: racks.find((r) => sameSpot(r.spot, spot))?.motors ?? [] })), boost: l.side === 'boost' ? fins('boost') : [],
      push: l.speed ? l.push ?? 0 : 0, fresh: [], carry: false,
      drop: { from: cut, spots: [...(l.racks?.gone ?? []), ...(l.side && next ? fins(l.side) : [])] }
    };
    const was = old ? keysOf(old) : [];
    blazes.push({ ...blaze, fresh: keysOf(blaze).filter((k) => !was.includes(k)), carry: !!old && old.end === at && keysOf(blaze).some((k) => was.includes(k)) });
    if (fault?.cause === 'scorch' && !fault.air && !scorch) scorch = { at: at + Math.min(fault.after / pace, time * 0.8), section: fault.section, fins: fault.fins, text: fault.text };
    at += time;
    if (fault?.cause === 'burn') {
      bang = { fault, title: TITLES.burn };
      break;
    }
    if (cut !== null && !l.hot && next?.speed) at += GAP;
  }
  const dead = bang || blazes.at(-1)!.push ? null : legs.at(-1)!.fault ?? null;
  // die Sätze aus dem Flug passen hier nicht immer: Eingespannt fällt nichts
  const dud = dead && { cause: dead.cause, text: dead.cause === 'none' ? (total ? 'The last stage has no motor.' : 'No motor on board.') : dead.text };
  return { blazes, pace, end: at, bang, scorch, dud };
}
/** Brennende Antriebe, jeder mit seinem Platz: Zwei gleiche sind nicht derselbe */
function keysOf(b: Blaze): string[] {
  return [
    ...b.core.map((section) => `c${section}`), ...b.sides.filter((s) => s.motors.length).map(({ spot }) => `s${spot.section}.${spot.fin}`), ...b.boost.map((s) => `b${s.section}.${s.fin}`)
  ];
}
/** Abschnitt in diesem Augenblick; null = Pause oder vorbei */
export const blazeAt = (run: HotFire, time: number): Blaze | null => run.blazes.find((b) => time >= b.start && time < b.end) ?? null;
/** Was bis jetzt abgefallen ist */
export function droppedBy(run: HotFire, time: number): { from: number; spots: Spot[] } {
  let from = Infinity;
  const spots: Spot[] = [];
  for (const { end, drop } of run.blazes) if (time >= end) {
    if (drop.from !== null) from = Math.min(from, drop.from);
    spots.push(...drop.spots);
  }
  return { from, spots };
}
/** Schub mit Anlauf und Ausklang, wie ihn der Schreiber sieht */
export function pushAt(run: HotFire, time: number): number {
  const b = blazeAt(run, time);
  if (!b) return 0;
  const i = run.blazes.indexOf(b);
  // was weiterbrennt, geht nicht aus, wenn daneben etwas abfällt
  const from = b.carry ? run.blazes[i - 1]!.push : 0;
  const cut = run.blazes[i + 1]?.carry || (run.bang && !run.blazes[i + 1]);
  return (from + (b.push - from) * (1 - Math.exp(-(time - b.start) / 0.07))) * (cut ? 1 : Math.max(0, Math.min(1, (b.end - time) / 0.1)));
}

export interface Entry { at: number; text: string; bad?: boolean }
/** Protokoll wie im Bordbuch: was wann gezündet hat und was abgefallen ist */
export function logOf(run: HotFire, design: Design): Entry[] {
  const list: Entry[] = [];
  const name = (section: number) => partById(design[section]!.id)!.name;
  const fin = (s: Spot) => design[s.section]!.fins[s.fin!]!;
  const named = (b: Blaze, key: string): string => {
    if (key[0] === 'c') return name(Number(key.slice(1)));
    const [section, k] = key.slice(1).split('.').map(Number);
    const f = fin({ section: section!, fin: k! });
    const motor = b.sides.find((s) => key === `s${s.spot.section}.${s.spot.fin}`)?.motors[0];
    return `${partById(motor === undefined ? f.id : stackOf(f)[motor]!.id)!.name} \u00d7${ringOf(f)}`;
  };
  run.blazes.forEach((b, i) => {
    if (b.push && b.fresh.length) list.push({ at: b.start, text: `${b.fresh.map((k) => named(b, k)).join(' + ')} lit` });
    else if (!b.push && i < run.blazes.length - 1) list.push({ at: b.start, text: 'Nothing lit' });
    if (run.bang && i === run.blazes.length - 1) return;
    const { from, spots } = b.drop;
    if (from !== null) list.push({ at: b.end, text: `${name(from)} let go` });
    if (spots.length) list.push({ at: b.end, text: fin(spots[0]!) && finPart(fin(spots[0]!).id).kind === 'arm' ? 'Side stacks off' : `${partById(fin(spots[0]!).id)!.name} off` });
  });
  if (run.scorch) list.push({ at: run.scorch.at, text: 'Fins burned off', bad: true });
  if (run.dud) list.push({ at: run.end, text: run.dud.cause === 'none' ? 'No motor' : 'Nothing lit', bad: true });
  else list.push(run.bang ? { at: run.end, text: run.bang.title, bad: true } : { at: run.end, text: 'Burned out' });
  return list.sort((a, b) => a.at - b.at);
}
/** Sekunden seit dem ersten Zünden, in echter Zeit */
export const clockAt = (run: HotFire, time: number): number => (Math.min(time, run.end) - COUNT) * run.pace;
