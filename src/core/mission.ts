import type { Wide } from './recorder.ts';
import { closeness, PAY, type RunId } from './attack.ts';
import { newDamage, type Damage, type Zone } from './damage.ts';
import { statsOf, type Design } from './design.ts';
import type { ShipDef } from './ships.ts';

/** Was aus einer Rakete geworden ist */
export interface Shot {
  outcome: 'hit' | 'sunk' | 'miss' | 'shot' | 'abort' | 'guard' | 'mock' | 'jet' | 'fail';
  /** selbst verschuldet: was passiert ist und warum */
  fail?: { title: string; why: string };
  zone: Zone | null;
  /** so nah kam sie an die Bordwand, in Metern */
  near: number;
  /** daneben: auf welcher Seite, mit der Spur von oben */
  wide?: Wide;
  /** Startgewicht in kg */
  mass: number;
  seeker: boolean;
  /** lange dicht über den Wellen geflogen */
  low: boolean;
  /** Begleitschiff ausser Gefecht gesetzt oder versenkt */
  silenced: boolean;
  /** wie angeflogen und aus welchem Abstand abgeworfen, in m */
  run?: RunId;
  from?: number;
  /** so war sie gebaut */
  design?: Design;
  /** Mehrfachträger: so viele Köpfe haben das Ziel getroffen */
  heads?: { hit: number; of: number };
}

export interface Mission {
  ship: ShipDef;
  hp: number;
  left: number;
  /** so viele gab es zu Beginn */
  issued: number;
  hits: number;
  dealt: number;
  /** wo es getroffen ist und was ausgefallen ist */
  damage: Damage;
  /** jede Rakete, die am Ziel oder daneben war */
  shots: Shot[];
  /** Zulagen: Tiefflug, ausgeschaltete Begleitschiffe */
  extra: Extra[];
}
export interface Extra { label: string; coins: number; /** erfüllter Befehl, eigene Zeile auf der Abrechnung */ order?: true }
export interface Payout { ship: number; hits: number; spare: number; extra: readonly Extra[]; total: number }

export const newMission = (ship: ShipDef): Mission => ({ ship, hp: ship.hp, left: ship.missiles, issued: ship.missiles, hits: 0, dealt: 0, damage: newDamage(), shots: [], extra: [] });

/** n = Raketen auf einmal */
export function fire(m: Mission, n = 1): boolean {
  if (m.left < n || m.hp <= 0) return false;
  m.left -= n;
  return true;
}

/** Bleibt nach einem Treffer weniger als dieser Anteil übrig, geben sie das Schiff auf: kein Verlieren um ein paar Punkte */
export const DOOMED = 0.02;
const taken = (m: Mission, lost: number): number => (lost > 0 && m.hp - lost <= m.ship.hp * DOOMED ? m.hp : Math.max(0, lost));

/** Gibt true zurück, wenn das Schiff sinkt. */
export function applyHit(m: Mission, damage: number): boolean {
  const dealt = taken(m, damage);
  m.hp -= dealt;
  m.dealt += dealt;
  m.hits++;
  return m.hp <= 0;
}

/** Wassereinbruch: Schaden ohne neuen Treffer. Gibt true zurück, wenn das Schiff daran sinkt. */
export function seep(m: Mission, lost: number): boolean {
  if (m.hp <= 0) return false;
  const dealt = taken(m, lost);
  m.hp -= dealt;
  m.dealt += dealt;
  return m.hp <= 0;
}

/** So viele Treffer braucht es, bis das Schiff sinkt */
export const hitsFor = (hp: number, damage: number): number => (damage > 0 ? Math.max(1, Math.ceil((hp * (1 - DOOMED)) / damage)) : Infinity);

/** Zulage gutschreiben; gleiche zählen zusammen */
export function award(m: Mission, label: string, coins: number, order = false): void {
  const same = !order && m.extra.find((e) => e.label === label);
  if (same) same.coins += coins;
  else m.extra.push({ label, coins, ...(order && { order: true as const }) });
}
/** So viele Meter dicht über den Wellen braucht es für die Zulage, und so viel gibt sie je Treffer */
export const SKIM = { meters: 700, height: 22 };
export const skimPay = (ship: ShipDef): number => Math.max(10, Math.round((ship.reward * 0.08) / 10) * 10);

/** Rat nach einem Einsatz, in dem die Geschütze zu viel erwischt haben: immer das, was man noch nicht versucht hat */
export function flakTip(m: Mission): { lost: number; tip: string } | null {
  const lost = m.shots.filter((s) => s.outcome === 'shot');
  if (m.hp <= 0 || lost.length < 2) return null;
  const tip = !m.shots.some((s) => s.low || s.run === 'low') ? 'Skim the waves. Their guns see you late.'
    : !m.shots.some((s) => s.design && statsOf(s.design).jam) ? 'A jammer spoils their aim.'
    : 'Send several at once, or blind their radar first with a Radar Hunter.';
  return { lost: lost.length, tip };
}

/** verbrauchte Raketen; aus einer Salve zählen auch jene, die niemand mehr gebraucht hat */
export const spent = (m: Mission): number => Math.max(m.shots.length, m.issued - m.left);
export const isOver = (m: Mission): boolean => m.hp <= 0 || m.left <= 0;

/** Coins nach Schiffsgrösse, Treffern und übrigen Raketen */
export function payout(m: Mission): Payout {
  const sunk = m.hp <= 0;
  const ship = sunk ? Math.round(m.ship.reward * 0.7) : 0;
  const hits = Math.round((m.ship.reward * 0.3 * m.dealt) / m.ship.hp);
  const spare = sunk ? Math.round(m.ship.reward * 0.15 * m.left) : 0;
  // verlorene Flugzeuge kosten, aber nie mehr, als der Einsatz bringt
  return { ship, hits, spare, extra: m.extra, total: Math.max(0, ship + hits + spare + m.extra.reduce((n, e) => n + e.coins, 0)) };
}

/** Volltreffer: Räume, die weh tun */
const VITAL: readonly (Zone | null)[] = ['magazine', 'bridge', 'engine'];
/** Bis so weit neben der Bordwand gibt ein Fehlschuss noch etwas */
export const CLOSE = 60;
/** ab so vielen Treffern hintereinander gibt es eine Zulage */
export const STREAK = 3;
const tens = (n: number): number => Math.round(n / 10) * 10;
/** Treffer hintereinander nach diesem Einsatz, und wie viele davon über der Schwelle lagen */
export function streakOver(shots: readonly Shot[], before: number): { now: number; best: number; paid: number } {
  let now = before;
  let best = before;
  let paid = 0;
  for (const { outcome } of shots) {
    now = outcome === 'hit' || outcome === 'sunk' || outcome === 'guard' ? now + 1 : 0;
    best = Math.max(best, now);
    if (now >= STREAK) paid++;
  }
  return { now, best, paid };
}
/** Zulagen am Ende des Einsatzes: Volltreffer, Serie, knapp daneben */
export function bonuses(m: Mission, before: number): Extra[] {
  const { reward } = m.ship;
  const vital = m.shots.filter((s) => VITAL.includes(s.zone) && s.outcome !== 'guard').length;
  const { now, best, paid } = streakOver(m.shots, before);
  const struck = m.shots.filter((s) => s.outcome === 'hit' || s.outcome === 'sunk');
  const close = struck.reduce((n, s) => n + (s.run === 'low' ? closeness(s.from ?? Infinity) : 0), 0);
  const far = struck.filter((s) => s.run === 'far').length;
  const near = m.shots.reduce((n, s) => n + (s.outcome === 'miss' ? Math.max(0, 1 - s.near / CLOSE) : 0), 0);
  return [
    { label: vital > 1 ? `${vital} direct hits` : 'Direct hit', coins: tens(vital * reward * 0.03) },
    { label: `${Math.max(now, best)} hits in a row`, coins: tens(paid * reward * 0.02) },
    { label: 'Low run', coins: tens(Math.min(close, PAY.most) * reward * PAY.close) },
    { label: far > 1 ? `${far} long shots` : 'Long shot', coins: tens(Math.min(far, PAY.most) * reward * PAY.far) },
    { label: 'Near miss', coins: tens(near * reward * 0.03) }
  ].filter((e) => e.coins > 0);
}
