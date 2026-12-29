/**
 * Pannen, die sich aus dem Bau ergeben. Kein Würfel: Dieselbe Rakete scheitert immer gleich, damit man daraus lernt.
 * Hier steht nur, was passiert und warum. Den Flug rechnet flight.ts, das Bild macht game/battle.ts.
 */
import { angleOf, finPart, partById, ringOf, sectionPart, type PartId } from './parts.ts';
import type { Design, Section } from './design.ts';

/**
 * burn = Strahl trifft das Teil dahinter · none = kein Antrieb · dry = Antrieb ohne Tank · weak = zu schwer für den Antrieb
 * tumble = überschlägt sich · spin = Schub nur auf einer Seite · scorch = Booster verbrennt die Flossen dahinter
 * snap = Seitenstapel reisst ab · break = Gitterstück bricht; beides erst in harten Kurven
 */
export type Cause = 'burn' | 'none' | 'dry' | 'weak' | 'tumble' | 'spin' | 'scorch' | 'snap' | 'break';
export interface Fault {
  readonly cause: Cause;
  /** Sekunden nach dem Zünden dieses Abschnitts */
  readonly after: number;
  /** Teil, an dem es liegt */
  readonly section: number;
  /** Ursache in einem Satz, für den Bericht danach */
  readonly text: string;
  /** Flossen, die sie dabei verliert */
  readonly fins?: PartId;
  /** nur im Fahrtwind, nicht am Prüfstand */
  readonly air?: true;
}
/** Überschrift nach dem Flug */
export const TITLES: Record<Cause, string> = {
  burn: 'Blew up', none: 'No motor', dry: 'No ignition', weak: 'Too heavy', tumble: 'Flipped over', spin: 'Spun out', scorch: 'Lost its fins', snap: 'Tore apart', break: 'Broke in two'
};
/** diese hier sind sofort vorbei, die anderen fliegen noch taumelnd weiter oder fallen einfach */
export const EXPLODES: readonly Cause[] = ['burn', 'break'];
export const FALLS: readonly Cause[] = ['none', 'dry', 'weak'];

const kindOf = (s: Section | undefined) => (s ? sectionPart(s.id).kind : undefined);
const nameOf = (id: PartId) => partById(id)!.name;

export interface Pipes {
  /** Antriebe, die Treibstoff bekommen */
  lit: number[];
  /** Tanks, die an einem Antrieb hängen */
  fed: Set<number>;
}
/** Wer ab from an welchem Tank hängt. Trennringe, Spitzen, Antriebe und Gitter lassen keinen Treibstoff durch, alles andere schon. */
export function plumbing(design: Design, from = 0): Pipes {
  const lit: number[] = [];
  const fed = new Set<number>();
  const open = (i: number) => i >= from && i < design.length && !['split', 'nose', 'engine', 'frame'].includes(kindOf(design[i])!);
  design.forEach((s, i) => {
    if (i < from || kindOf(s) !== 'engine') return;
    // hat seinen Treibstoff bei sich
    if (sectionPart(s.id).solid) {
      lit.push(i);
      fed.add(i);
      return;
    }
    const tanks: number[] = [];
    for (let k = i - 1; open(k); k--) if (kindOf(design[k]) === 'tank') tanks.push(k);
    for (let k = i + 1; open(k); k++) if (kindOf(design[k]) === 'tank') tanks.push(k);
    if (!tanks.length) return;
    lit.push(i);
    tanks.forEach((k) => fed.add(k));
  });
  return { lit, fed };
}

/** Zündet dieser Staustrahler erst mit Anlauf? 0 = nein */
export const rushOf = (s: Section | undefined): number => (s ? sectionPart(s.id).rush ?? 0 : 0);
export const hasRush = (design: Design): boolean => design.some((s) => rushOf(s));
const KNOTS = 1.944;
/** Tempo rund in Knoten, für den Bericht */
export const inKnots = (speed: number): number => Math.round((speed * KNOTS) / 10) * 10;
/** heikler Treibstoff direkt vor dem Antrieb i, ein Halter dazwischen zählt nicht; -1 = keiner */
export function cooking(stack: readonly Section[], i: number): number {
  let k = i - 1;
  while (kindOf(stack[k]) === 'mount') k--;
  return stack[k] && sectionPart(stack[k]!.id).cooks ? k : -1;
}

/** So viel weniger Kraft je Kilo, und sie sinkt schneller, als man sie hochziehen kann */
export const WEAK = 0.095;
/** Abstand Druckpunkt zu Schwerpunkt in Durchmessern, ab dem sie sich überschlägt; Kreisel eingerechnet */
export const FLIP = -0.35;
/** Ein Lenkcomputer hält sie etwas länger auf Kurs. Gilt für den Flug und den Windkanal gleich */
export const holdOf = (margin: number, smart: boolean): number => margin + (smart ? 0.9 : 0) - FLIP;
const REF_MASS = 270;
/** Grad je Sekunde, um die ein einseitiger Booster die Rakete herumdrückt */
const LEVER = 1.55;

/** Zug zur Seite durch Teile, die nur auf einer Seite sitzen, in Grad je Sekunde; gegenüberliegende heben sich auf. pulls = Seitenstapel, n > 0 schiebt, n < 0 bremst */
export function tiltOf(design: Design, from: number, side: 'boost' | 'pod' | undefined, mass: number, pulls: readonly { angle: number; n: number }[] = []): { x: number; y: number } | null {
  let [x, y] = [0, 0];
  design.forEach((s, i) => s.fins.forEach((f) => {
    if (ringOf(f) !== 1) return;
    const p = finPart(f.id);
    if (p.kind === 'arm') return;
    const share = 1 / (p.count ?? 4);
    const push = p.kind === 'boost' ? (side === 'boost' && i >= from ? (p.power ?? 0) * share * 2 : 6) : p.kind === 'pod' ? 9 : p.lift * 0.35;
    const a = angleOf(f);
    // Schub rechts dreht nach links, Luftwiderstand rechts nach rechts
    const way = p.kind === 'boost' && side === 'boost' ? -1 : 1;
    x += Math.cos(a) * push * way;
    y += Math.sin(a) * push * way;
  }));
  for (const { angle, n } of pulls) {
    x -= Math.cos(angle) * n;
    y -= Math.sin(angle) * n;
  }
  const k = (LEVER * REF_MASS) / Math.max(120, mass);
  const [tx, ty] = [x * k, y * k];
  return Math.hypot(tx, ty) < 1 ? null : { x: Math.round(tx * 10) / 10, y: Math.round(ty * 10) / 10 };
}

/** Ein Prallblech zwischen a und b hält den Strahl von der Seite auf */
const shielded = (design: Design, a: number, b: number, z: (section: number, at: number) => number): boolean =>
  design.some((s, i) => kindOf(s) === 'shield' && z(i, 0) > a - 0.05 && z(i, 0) < b + 0.05);

/** Booster, dessen Strahl Flossen dahinter trifft */
function scorched(design: Design, from: number, z: (section: number, at: number) => number): { by: PartId; what: PartId; section: number } | null {
  const rings = design.flatMap((s, section) => s.fins.map((f) => ({ f, section, z: z(section, f.at), n: ringOf(f), a: angleOf(f) })));
  for (const b of rings) {
    if (finPart(b.f.id).kind !== 'boost' || b.section < from) continue;
    for (const t of rings) {
      if (t.z <= b.z || t.f.id === 'wing-4' || ['boost', 'pod'].includes(finPart(t.f.id).kind) || shielded(design, b.z, t.z, z)) continue;
      const hit = Array.from({ length: b.n }, (_, i) => b.a + (i / b.n) * 2 * Math.PI).some((a) =>
        Array.from({ length: t.n }, (_, i) => t.a + (i / t.n) * 2 * Math.PI).some((o) => Math.cos(a - o) > 0.97));
      if (hit) return { by: b.f.id, what: t.f.id, section: t.section };
    }
  }
  return null;
}

/** Flossen im Strahl eines Seitenstapels */
function singed(design: Design, r: Burning, z: (section: number, at: number) => number): { what: PartId; section: number } | null {
  for (const [section, s] of design.entries()) for (const f of s.fins) {
    const p = finPart(f.id);
    if (z(section, f.at) < r.tail - 0.05 || f.id === 'wing-4' || ['boost', 'pod', 'arm'].includes(p.kind) || shielded(design, r.tail - 0.3, z(section, f.at), z)) continue;
    const n = ringOf(f);
    if (r.angles.some((a) => Array.from({ length: n }, (_, i) => angleOf(f) + (i / n) * 2 * Math.PI).some((o) => Math.cos(a - o) > 0.97))) return { what: f.id, section };
  }
  return null;
}

/** Seitenstapel, wie er in diesem Abschnitt brennt: Winkel, Ende, Teile und was seitlich dahinter hängt */
export interface Burning { stack: readonly Section[]; section: number; motors: readonly number[]; angles: readonly number[]; tail: number; behind?: readonly { id: PartId; z: number; angles: readonly number[] }[] }
/** was measure() schon weiss */
export interface Known { from: number; speed: number; racks?: readonly Burning[]; side?: 'boost' | 'pod' | undefined; pipes: Pipes; power: number; mass: number; margin: number; smart: boolean; agility: number; tilt: { x: number; y: number } | null; z(section: number, at: number): number }
/** Die Panne dieses Abschnitts; die schlimmste zuerst. null = fliegt */
export function faultOf(design: Design, k: Known): Fault | null {
  const { from, pipes, power } = k;
  // verkehrt herum eingebaut: Der Strahl geht nach vorn
  for (const i of pipes.lit) if (design[i]!.flip) {
    const ahead = design[i - 1];
    const text = `${nameOf(design[i]!.id)} sat backwards`;
    return ahead ? { cause: 'burn', after: 0.32, section: i - 1, text: `${text} and fired into the ${nameOf(ahead.id)}.` } : { cause: 'tumble', after: 0.4, section: i, text: `${text} and pushed the wrong way.` };
  }
  for (const r of k.racks ?? []) for (const i of r.motors) if (r.stack[i]!.flip) return { cause: 'burn', after: 0.38, section: r.section, text: `${nameOf(r.stack[i]!.id)} on the side sat backwards.` };
  // der Strahl trifft, was dahinter hängt; nur ein Trennring am Ende der Stufe ist weit genug weg
  for (const i of pipes.lit) {
    const behind = design[i + 1];
    if (!behind) continue;
    // von Hand zu früh gezündet: Der Gitterring lässt die Flamme einen Moment lang hinaus, der geschlossene nicht
    if (kindOf(behind) === 'split') return { cause: 'burn', after: behind.id === 'split-2' ? 1.5 : 0.32, section: i + 1, text: `${nameOf(design[i]!.id)} lit while the ${nameOf(behind.id)} still held on.` };
    return { cause: 'burn', after: 0.32, section: i + 1, text: `${nameOf(design[i]!.id)} fired straight into the ${nameOf(behind.id)}.` };
  }
  for (const r of k.racks ?? []) for (const i of r.motors) {
    const behind = r.stack[i + 1];
    if (behind) return { cause: 'burn', after: 0.38, section: r.section, text: `${nameOf(r.stack[i]!.id)} on the side fired straight into the ${nameOf(behind.id)}.` };
  }
  // zwei Seitenstapel hintereinander: der vordere heizt dem hinteren ein
  for (const r of k.racks ?? []) {
    const next = r.motors.length ? r.behind?.find((o) => !shielded(design, r.tail - 0.3, o.z, k.z) && o.angles.some((a) => r.angles.some((b) => Math.cos(a - b) > 0.8))) : undefined;
    if (next) return { cause: 'burn', after: 0.45, section: r.section, text: `${nameOf(r.stack[r.motors.at(-1)!]!.id)} on the side fired straight into the ${nameOf(next.id)} behind it.` };
  }
  if (!power) {
    const motor = design.findIndex((s, i) => i >= from && kindOf(s) === 'engine');
    if (rushOf(design[motor]) && pipes.fed.size) return tooSlow(design, motor);
    return motor < 0 ? { cause: 'none', after: 0, section: design.length - 1, text: 'Nothing pushed. It just fell.' }
      : { cause: 'dry', after: 0, section: motor, text: `${nameOf(design[motor]!.id)} never lit. No tank feeds it.` };
  }
  if (holdOf(k.margin, k.smart) < 0) return { cause: 'tumble', after: 0.8, section: 0, text: 'The air pushed ahead of the center of mass.' };
  if (k.tilt && Math.hypot(k.tilt.x, k.tilt.y) > k.agility * 0.92) return { cause: 'spin', after: 0.55, section: from, text: k.side === 'boost' ? 'The booster pushed on one side only.' : k.racks?.length ? 'The side stack pushed on one side only.' : 'The drag sat on one side only.' };
  if (k.side === 'boost') {
    const hot = scorched(design, from, k.z);
    if (hot) return { cause: 'scorch', after: 1.1, section: hot.section, fins: hot.what, text: `${nameOf(hot.by)} burned off the ${nameOf(hot.what)}.` };
  }
  for (const r of k.racks ?? []) {
    const hot = r.motors.length ? singed(design, r, k.z) : null;
    if (hot) return { cause: 'scorch', after: 1.1, section: hot.section, fins: hot.what, text: `${nameOf(r.stack[r.motors.at(-1)!]!.id)} on the side burned off the ${nameOf(hot.what)}.` };
  }
  const wood = torn(design, k.speed);
  if (wood) return wood;
  if (power / k.mass < WEAK) return { cause: 'weak', after: 0, section: design.length - 1, text: 'The motor could not hold it up.' };
  // zuletzt, was erst nach einer Weile hochgeht
  for (const i of pipes.lit) {
    const at = cooking(design, i);
    if (at >= 0) return { cause: 'burn', after: COOK, section: at, text: `${nameOf(design[at]!.id)} cooked off right next to the ${nameOf(design[i]!.id)}.` };
  }
  for (const r of k.racks ?? []) for (const i of r.motors) {
    const at = cooking(r.stack, i);
    if (at >= 0) return { cause: 'burn', after: COOK, section: r.section, text: `${nameOf(r.stack[at]!.id)} on the side cooked off right next to the ${nameOf(r.stack[i]!.id)}.` };
  }
  return null;
}
/** so lange hält heikler Treibstoff die Hitze aus */
const COOK = 1.2;
/** Der Staustrahler wartet vergeblich auf Fahrtwind */
export const tooSlow = (design: Design, motor: number): Fault =>
  ({ cause: 'dry', after: 0, section: motor, text: `${nameOf(design[motor]!.id)} never lit. It needs a ${inKnots(rushOf(design[motor]))} kn push first.` });
/** Flossen, die bei diesem Tempo abreissen */
function torn(design: Design, speed: number): Fault | null {
  for (const [section, s] of design.entries()) for (const f of s.fins) {
    const { rips } = finPart(f.id);
    if (rips && speed > rips) return { cause: 'scorch', after: 1.1, section, fins: f.id, air: true, text: `The ${nameOf(f.id)} tore off above ${inKnots(rips)} kn.` };
  }
  return null;
}
