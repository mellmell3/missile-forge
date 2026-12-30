/** Aufträge: kurze Befehle mit einer Bedingung. Sie hängen am Brett und zählen von selbst, sobald sie erfüllt sind. */
import { planOf } from './damage.ts';
import { DUTIES, levelOf, type DutyId } from './duties.ts';
import { GUARDS } from './escort.ts';
import { GUNS } from './flak.ts';
import { spent, type Mission } from './mission.ts';
import { AGAIN, knows, techOf, type Progress } from './research.ts';
import { findShip, isLand, shipById, type TargetId } from './ships.ts';
import { mark } from './units.ts';
import { isSat, satName, type LoadId, type SatId } from './satellites.ts';

export type RuleId = 'any' | 'few' | 'clean' | 'bridge' | 'engine' | 'gun' | 'low' | 'light' | 'hand' | 'escort' | 'blind';
/** ship = Schiff versenken, watch = Wache mit Note, space = Satellit in die Bahn, Sonde auf den Mond oder Mensch hin und zurück */
export type Order =
  | { kind: 'ship'; ship: TargetId; rule: RuleId; n: number }
  | { kind: 'watch'; duty: DutyId; n: number }
  | { kind: 'space'; sat: SatId | 'moon-1' | 'cap-2' };

/** Mit so vielen Raketen geht es, wenn die Rakete gut ist (siehe tests/orders) */
const FEW: Partial<Record<TargetId, number>> = { dinghy: 1, speedboat: 1, trawler: 2, patrol: 2, corvette: 3, frigate: 3, cruiser: 4, carrier: 6, battleship: 7, station: 2, bunker: 4, base: 6 };
/** Höchstgewicht je Rakete in Pfund */
const LIGHT: Partial<Record<TargetId, number>> = { speedboat: 650, trawler: 700, patrol: 850, corvette: 1000, frigate: 1150, cruiser: 1250, carrier: 1250, battleship: 1550, station: 900, bunker: 1400, base: 1300 };
export const POUND = 0.45359;

interface Rule {
  /** Zusatz in der Bedingung; null = passt nicht zu diesem Schiff */
  fits(ship: TargetId, save: Progress): number | null;
  /** getippter Befehl, kurz für die Werkstatt */
  text(n: number): string;
  short(n: number): string;
  /** das Schiff ist versenkt, dazu das hier */
  done(m: Mission, n: number): boolean;
  /** Anteil der Prämie des Schiffs */
  pay: number;
}
const yes = (ok: boolean): number | null => (ok ? 0 : null);
const some = (n: number, one: string, many: string): string => (n === 1 ? one : many.replace('#', ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'][n] ?? String(n)));
export const RULES: Record<RuleId, Rule> = {
  /** nur in Missionen: Hauptsache versenkt */
  any: { fits: () => null, pay: 0.3, text: () => 'Any way you can.', short: () => 'any way you can', done: () => true },
  few: {
    fits: (ship) => FEW[ship] ?? null, pay: 0.5,
    text: (n) => some(n, 'One missile only.', '# missiles or fewer.'), short: (n) => some(n, 'one missile only', '# missiles or fewer').toLowerCase(),
    done: (m, n) => spent(m) <= n
  },
  clean: {
    fits: (ship) => yes(shipById(ship).missiles > 3), pay: 0.35,
    text: () => 'No misses, none shot down.', short: () => 'every shot a hit',
    done: (m) => m.shots.every((s) => s.outcome === 'hit' || s.outcome === 'sunk' || s.outcome === 'guard')
  },
  bridge: {
    fits: (ship) => yes(!!planOf(ship).bridge && !isLand(ship)), pay: 0.35, text: () => 'Hit her bridge on the way.', short: () => 'hit her bridge', done: (m) => m.shots.some((s) => s.zone === 'bridge')
  },
  // hinter dem Gürtel des Schlachtschiffs kaum zu treffen
  engine: {
    fits: (ship) => yes(!!planOf(ship).engine && ship !== 'battleship' && !isLand(ship)), pay: 0.35, text: () => 'Put one into her engine room.', short: () => 'hit her engine room', done: (m) => m.shots.some((s) => s.zone === 'engine')
  },
  gun: {
    fits: (ship) => yes((GUNS[ship]?.length ?? 0) > 1), pay: 0.4, text: () => 'Knock out a gun mount.', short: () => 'knock out a gun', done: (m) => m.damage.dead.length > 0
  },
  low: {
    fits: (ship) => yes(!!GUNS[ship]), pay: 0.35, text: () => 'Come in low, under the radar.', short: () => 'come in low',
    // tiefer Anflug mit Treffer oder eine Rakete, die lange über den Wellen lief
    done: (m) => m.shots.some((s) => s.low || (s.run === 'low' && (s.outcome === 'hit' || s.outcome === 'sunk')))
  },
  light: {
    fits: (ship) => LIGHT[ship] ?? null, pay: 0.4,
    text: (n) => `No missile over ${n.toLocaleString('en-US')} pounds.`, short: (n) => `missiles under ${n.toLocaleString('en-US')} lb`,
    done: (m, n) => m.shots.every((s) => s.mass <= n * POUND)
  },
  hand: {
    fits: (ship, save) => yes(knows(save, techOf('seek-1')) && shipById(ship).missiles > 3), pay: 0.3, text: () => 'No seekers. Steer by hand.', short: () => 'no seekers', done: (m) => m.shots.every((s) => !s.seeker)
  },
  escort: {
    fits: (ship) => yes(!!GUARDS[ship]), pay: 0.35, text: () => 'Silence one of the escorts too.', short: () => 'silence an escort', done: (m) => m.shots.some((s) => s.silenced)
  },
  blind: {
    fits: (ship, save) => yes(knows(save, techOf('nose-9')) && !!GUNS[ship] && !!planOf(ship).bridge), pay: 0.4, text: () => 'Take out the radar first.', short: () => 'destroy the radar', done: (m) => m.damage.dark
  }
};
const RULE_IDS = Object.keys(RULES) as RuleId[];
/** ab dieser Note zählt der Befehl für eine Wache */
const GOOD = 5;

export const idOf = (o: Order): string => (o.kind === 'ship' ? `ship:${o.ship}:${o.rule}:${o.n}` : o.kind === 'watch' ? `watch:${o.duty}:${o.n}` : `space:${o.sat}`);
/** Aus dem Spielstand; nur, was es noch gibt */
export function parseOrder(text: unknown): Order | null {
  if (typeof text !== 'string') return null;
  const [kind, a = '', b = '', c = ''] = text.split(':');
  if (kind === 'ship') {
    const ship = findShip(a);
    const rule = RULE_IDS.find((r) => r === b);
    const n = Number(c);
    return ship && rule && Number.isInteger(n) && n >= 0 && n < 5000 ? { kind, ship: ship.id, rule, n } : null;
  }
  if (kind === 'watch') return DUTIES.some((d) => d.id === a) && [5, 5.5, 6].includes(Number(b)) ? { kind, duty: a as DutyId, n: Number(b) } : null;
  return kind === 'space' && (isSat(a) || a === 'moon-1' || a === 'cap-2') ? { kind, sat: a } : null;
}

/** Überschrift und Bedingung für den Befehl auf Papier */
export function wording(o: Order): { task: string; rule: string } {
  if (o.kind === 'ship') return { task: `${isLand(o.ship) ? 'Destroy' : 'Sink'} one ${shipById(o.ship).name.toLowerCase()}.`, rule: RULES[o.rule].text(o.n) };
  if (o.kind === 'watch') return { task: `Stand the watch “${DUTIES[levelOf(o.duty)]!.name}”.`, rule: `Mark ${mark(o.n)} or better.` };
  if (o.sat === 'moon-1') return { task: 'Hit the moon.', rule: 'Pictures all the way down.' };
  if (o.sat === 'cap-2') return { task: 'Put a man into orbit.', rule: 'And bring him home.' };
  return { task: `Put a ${satName(o.sat)} into orbit.`, rule: 'Any good orbit will do.' };
}
/** alles in einer Zeile, für Missionen: Aufgabe und, falls es eine gibt, die Bedingung */
export function brief(o: Order): string {
  const task = wording(o).task.replace(/\.$/, '');
  const more = o.kind === 'ship' && o.rule !== 'any' ? RULES[o.rule].short(o.n) : o.kind === 'watch' && o.n > 4 ? `mark ${mark(o.n)} or better` : '';
  return more ? `${task}: ${more}` : task;
}
export const reward = (o: Order): { coins: number; science: number } => {
  if (o.kind === 'ship') {
    const { reward: full } = shipById(o.ship);
    return { coins: Math.max(20, Math.round((full * RULES[o.rule].pay) / 10) * 10), science: 3 + Math.round(AGAIN[o.ship] * 0.3) };
  }
  if (o.kind === 'watch') return { coins: 100 + 50 * levelOf(o.duty), science: 6 + levelOf(o.duty) };
  return o.sat === 'moon-1' ? { coins: 2400, science: 24 } : o.sat === 'cap-2' ? { coins: 2000, science: 24 } : { coins: 900, science: 16 };
};
/** Tagesbefehl: doppelt */
export const DAILY = 2;

/** Ist der Befehl mit diesem Einsatz erfüllt? */
export const meets = (o: Order, m: Mission): boolean => o.kind === 'ship' && m.ship.id === o.ship && m.hp <= 0 && m.shots.length > 0 && RULES[o.rule].done(m, o.n);
export const meetsWatch = (o: Order, duty: DutyId, grade: number): boolean => o.kind === 'watch' && o.duty === duty && grade >= o.n;
export const meetsSpace = (o: Order, sat: LoadId): boolean => o.kind === 'space' && o.sat === sat;

/** Zufall aus einer Zahl: gleiche Zahl, gleicher Befehl */
const roll = (seed: number): (() => number) => {
  let s = (Math.imul(seed ^ 0x5bd1e995, 0x2545f491) >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
/** Was der Spieler schon darf */
export interface Reach extends Progress { /** offene Schiffe, das neueste zuletzt */ ships: readonly TargetId[]; /** offene Ziele an Land */ land?: readonly TargetId[]; /** offene Wachen */ duties: readonly DutyId[] }
/** Befehl für ein Schiff; avoid = Bedingungen, die schon am Brett hängen */
function forShip(ship: TargetId, seed: number, save: Progress, avoid: readonly RuleId[]): Order {
  const fit = RULE_IDS.flatMap((rule) => {
    const n = RULES[rule].fits(ship, save);
    return n === null ? [] : [{ kind: 'ship' as const, ship, rule, n }];
  });
  const fresh = fit.filter((o) => !avoid.includes(o.rule));
  const from = fresh.length ? fresh : fit;
  return from[Math.floor(roll(seed)() * from.length)]!;
}
export const SLOTS = 3;
/** Platz 0: das grösste offene Schiff. Platz 1: irgendein offenes. Platz 2: Wache oder Satellit. */
export function draft(slot: number, seed: number, reach: Reach, others: readonly Order[] = []): Order {
  const random = roll(seed * 31 + slot);
  const avoid = others.flatMap((o) => (o.kind === 'ship' ? [o.rule] : []));
  if (slot === 2) {
    const sats = (['sat-1', 'sat-2', 'sat-3', 'sat-4', 'moon-1', 'cap-2'] as const).filter((id) => knows(reach, techOf(id)));
    if (sats.length && random() < 0.35) return { kind: 'space', sat: sats[Math.floor(random() * sats.length)]! };
    // eher eine der letzten Wachen
    const { duties } = reach;
    return { kind: 'watch', duty: duties[Math.max(0, duties.length - 1 - Math.floor(random() ** 1.6 * duties.length))]!, n: GOOD };
  }
  const { ships, land = [] } = reach;
  const taken = others.flatMap((o) => (o.kind === 'ship' ? [o.ship] : []));
  const free = ships.filter((s) => !taken.includes(s));
  // ab und zu ein Ziel an Land statt eines Schiffs
  const ashore = land.filter((s) => !taken.includes(s));
  if (slot === 1 && ashore.length && random() < 0.3) return forShip(ashore[Math.floor(random() * ashore.length)]!, seed * 17 + slot, reach, avoid);
  const ship = slot === 0 || !free.length ? ships.at(-1)! : free[Math.max(0, free.length - 1 - Math.floor(random() ** 1.4 * free.length))]!;
  return forShip(ship, seed * 17 + slot, reach, avoid);
}

/** Tag als Text, nach der Uhr des Geräts */
export const dayOf = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** taken = hängt schon am Brett */
export function daily(day: string, reach: Reach, taken: readonly string[] = []): Order {
  const seed = [...day].reduce((n, c) => (Math.imul(n, 33) + c.charCodeAt(0)) >>> 0, 5381);
  const { ships } = reach;
  const top = Math.max(0, ships.length - 4);
  const make = (n: number) => forShip(ships[top + Math.floor(roll(seed + 7 + n)() * (ships.length - top))]!, seed + n, reach, []);
  for (let n = 0; n < 12; n++) {
    const o = make(n);
    if (!taken.includes(idOf(o))) return o;
  }
  return make(0);
}
