/**
 * Der Aufstieg vom Zweiten Weltkrieg bis heute: Jeder Zeitabschnitt hat feste Missionen auf See, an Land, in der Zentrale und im Weltraum.
 * Sind alle erfüllt, beginnt der nächste, und erst dann lässt sich seine Technik erforschen. Technik der Zeit, keine echten Ereignisse.
 */
import { DUTIES, levelOf, type DutyId } from './duties.ts';
import type { Order, RuleId } from './orders.ts';
import type { SatId } from './satellites.ts';
import type { TargetId } from './ships.ts';

export interface Task { name: string; order: Order }
const ship = (name: string, target: TargetId, rule: RuleId = 'any', n = 0): Task => ({ name, order: { kind: 'ship', ship: target, rule, n } });
const watch = (name: string, duty: DutyId, n = 4): Task => ({ name, order: { kind: 'watch', duty, n } });
const space = (name: string, sat: SatId | 'moon-1' | 'cap-2'): Task => ({ name, order: { kind: 'space', sat } });

/** je Abschnitt aus research.ts; die Reihenfolge ist die, in der man sie am besten fliegt */
export const CAMPAIGN: readonly (readonly Task[])[] = [
  [ship('Coast Patrol', 'dinghy'), ship('Night Raiders', 'speedboat'), watch('Radar Picket', 'first'), ship('Blockade', 'trawler')],
  [ship('Open Water', 'patrol'), watch('Air Defense', 'bogey'), ship('Under the Radar', 'patrol', 'low')],
  [ship('Blind Spot', 'station'), space('First Orbit', 'sat-1'), watch('Missile Alert', 'vampire'), ship('Convoy Killer', 'corvette')],
  [ship('Arctic Passage', 'frigate'), watch('Safe Conduct', 'convoy'), ship('Clean Sweep', 'station', 'few', 2), space('High Ground', 'sat-3')],
  [ship('Ice Station', 'bunker'), watch('White Noise', 'strobe'), ship('Heavy Metal', 'cruiser'), space('Moonshot', 'moon-1')],
  [ship('Flat Top', 'carrier'), watch('Sea Skimmers', 'deck'), ship('Closed Harbor', 'base')],
  [ship('Last Giant', 'battleship'), watch('Storm Front', 'storm'), ship('Precision', 'carrier', 'few', 6)],
  [watch('All Hands', 'quarters', 5), space('Early Warning', 'sat-6'), ship('Masterpiece', 'battleship', 'few', 7)]
];
/** Lohn je Mission, nach Abschnitt */
const PAY: readonly { coins: number; science: number }[] = [
  { coins: 120, science: 10 }, { coins: 350, science: 16 }, { coins: 700, science: 22 }, { coins: 1300, science: 28 },
  { coins: 2400, science: 34 }, { coins: 4000, science: 40 }, { coins: 6000, science: 48 }, { coins: 9000, science: 60 }
];
export const taskPay = (era: number): { coins: number; science: number } => PAY[era]!;

/** era = laufender Abschnitt, CAMPAIGN.length = alles geschafft; missions = Namen der erfüllten Missionen dieses Abschnitts */
export interface Campaign { era: number; missions: string[] }
export const tasksOf = (c: Pick<Campaign, 'era'>): readonly Task[] => CAMPAIGN[c.era] ?? [];
export const taskDone = (c: Campaign, t: Task): boolean => c.missions.includes(t.name);
export const nextTask = (c: Campaign): Task | undefined => tasksOf(c).find((t) => !taskDone(c, t));
/** Hakt ab, was gerade erfüllt wurde. opened = neuer Abschnitt, der damit beginnt */
export function advance(c: Campaign, met: (o: Order) => boolean): { done: Task[]; era: number; opened: number | null } {
  const { era } = c;
  const done = tasksOf(c).filter((t) => !taskDone(c, t) && met(t.order));
  c.missions.push(...done.map((t) => t.name));
  if (!done.length || nextTask(c)) return { done, era, opened: null };
  c.era++;
  c.missions = [];
  return { done, era, opened: c.era };
}

const levels = (era: number): number[] => tasksOf({ era }).flatMap(({ order }) => (order.kind === 'watch' ? [levelOf(order.duty)] : []));
/** Wachen, die ein Abschnitt von sich aus öffnet: bis zu seiner Mission … */
export const watchFrom = (era: number): number => Math.max(0, ...CAMPAIGN.slice(0, era + 1).flatMap((_, i) => levels(i)));
/** … und weiter als bis vor die Mission des nächsten geht es noch nicht */
export const watchTo = (era: number): number => (era + 1 < CAMPAIGN.length ? Math.min(...levels(era + 1)) - 1 : DUTIES.length - 1);
/** frühester Abschnitt, in dem diese Wache offen sein kann */
export const watchEra = (level: number): number => CAMPAIGN.findIndex((_, era) => watchTo(era) >= Math.min(level, DUTIES.length - 1));
