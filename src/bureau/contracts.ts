/** Contracts: a target, what it takes to hit it, and the limits the customer sets. */
import type { ShipId } from '../core/ships.ts';
import type { JetTier } from '../core/jets.ts';
import { SEEKERS, type Design, type Foe } from './parts.ts';
import { rate, type Ratings } from './ratings.ts';

export interface Contract {
  id: string; name: string; brief: string; foe: Foe; from: 'ship' | 'air';
  /** must reach: km away, km up, Mach, 0…100 */
  range: number; alt: number; speed: number; agility: number; trick: number; punch: number; /** ships shoot back at what they see early */ stealth?: number;
  /** may not exceed: kg, m, thousand dollars */
  weight: number; length: number; cost: number;
  pay: number; ship?: ShipId; jet?: JetTier;
}
export const CONTRACTS: readonly Contract[] = [
  { id: 'drone', name: 'First shot', brief: 'Knock down a slow target drone.', foe: 'drone', from: 'ship', range: 15, alt: 4, speed: 1.5, agility: 20, trick: 0, punch: 20, weight: 900, length: 5, cost: 160, pay: 400, jet: 1 },
  { id: 'dogfight', name: 'Close quarters', brief: 'A light missile for our fighters. It has to out-turn anything.', foe: 'fighter', from: 'air', range: 12, alt: 6, speed: 2, agility: 68, trick: 25, punch: 6, weight: 110, length: 3.2, cost: 60, pay: 500, jet: 4 },
  { id: 'defense', name: 'Fleet defense', brief: 'Attack jets are diving on the fleet. Stop them well before they can drop.', foe: 'jet', from: 'ship', range: 35, alt: 12, speed: 2.4, agility: 50, trick: 45, punch: 45, weight: 700, length: 4.8, cost: 150, pay: 700, jet: 2 },
  { id: 'patrol', name: 'Fast attack', brief: 'Sink a patrol boat before it gets within gun range.', foe: 'ship', from: 'ship', range: 28, alt: 0, speed: 0.8, agility: 30, trick: 40, punch: 100, weight: 900, length: 5.5, cost: 180, pay: 800, ship: 'patrol' },
  { id: 'bomber', name: 'High and far', brief: 'A bomber cruises high above, sure that nobody can reach it.', foe: 'bomber', from: 'ship', range: 60, alt: 18, speed: 3, agility: 35, trick: 45, punch: 70, weight: 1500, length: 8, cost: 300, pay: 1100, jet: 4 },
  { id: 'radar', name: 'Lights out', brief: 'Take out the radar ship that is watching our every move.', foe: 'radar', from: 'air', range: 38, alt: 0, speed: 2, agility: 30, trick: 60, stealth: 40, punch: 45, weight: 420, length: 4.2, cost: 150, pay: 1200, ship: 'corvette' },
  { id: 'skimmer', name: 'Last line', brief: 'A sea-skimming missile is coming in. There is only time for one shot.', foe: 'skimmer', from: 'ship', range: 11, alt: 0, speed: 3, agility: 76, trick: 0, punch: 12, weight: 300, length: 3.8, cost: 130, pay: 1300 },
  { id: 'frigate', name: 'Over the horizon', brief: 'Sink a frigate so far away that we cannot even see it.', foe: 'ship', from: 'ship', range: 120, alt: 0, speed: 0.8, agility: 35, trick: 70, stealth: 50, punch: 150, weight: 850, length: 5.5, cost: 300, pay: 1800, ship: 'frigate' },
  { id: 'intercept', name: 'Long arm', brief: 'Our fighters want to win before the enemy even knows they are there.', foe: 'jet', from: 'air', range: 52, alt: 18, speed: 3.4, agility: 45, trick: 70, punch: 40, weight: 520, length: 4.5, cost: 210, pay: 2200, jet: 3 },
  { id: 'flagship', name: 'Flagship', brief: 'A cruiser, heavily defended. Hit it hard, from far away, and faster than it can react.', foe: 'ship', from: 'ship', range: 90, alt: 0, speed: 2.8, agility: 40, trick: 70, stealth: 25, punch: 260, weight: 3200, length: 9, cost: 620, pay: 4000, ship: 'cruiser' }
];

export type Need = 'seeker' | 'range' | 'alt' | 'speed' | 'agility' | 'trick' | 'stealth' | 'punch';
export interface Check { id: Need | 'weight' | 'length' | 'cost'; name: string; have: string; want: string; ok: boolean; /** limits block the launch, needs decide the hit */ limit: boolean; /** 0…1+ for the bar */ fill: number }
const n = (v: number, digits = 0): string => v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** judged by the number on screen, or 0.8 could fail against 0.8 */
const shown = (v: number, digits: number): number => Number(v.toFixed(digits));

export function checks(d: Design, c: Contract, r: Ratings = rate(d, c.from === 'air')): Check[] {
  const seeker = SEEKERS[d.sections[0]!.seeker!];
  const match = seeker.good.includes(c.foe) ? 2 : seeker.fair.includes(c.foe) ? 1 : 0;
  // a fair match is easier to trick
  const trick = r.trick * (match === 2 ? 1 : 0.85);
  const need = (id: Need, name: string, have: number, want: number, unit: string, digits = 0): Check => ({ id, name, have: n(have, digits) + unit, want: n(want, digits) + unit, ok: shown(have, digits) >= want, limit: false, fill: want ? have / want : 1 });
  const limit = (id: Check['id'], name: string, have: number, most: number, unit: string, digits = 0): Check => ({ id, name, have: n(have, digits) + unit, want: n(most, digits) + unit, ok: shown(have, digits) <= most, limit: true, fill: have / most });
  return [
    { id: 'seeker', name: 'Seeker match', have: ['Poor', 'Fair', 'Good'][match]!, want: 'Fair', ok: match > 0, limit: false, fill: match / 2 },
    need('range', 'Range', r.reach, c.range, ' km'),
    ...(c.alt ? [need('alt', 'Altitude', r.ceiling, c.alt, ' km')] : []),
    need('speed', 'Speed', r.speed, c.speed, ' Mach', 1),
    need('agility', 'Agility', r.agility, c.agility, ''),
    ...(c.trick ? [need('trick', 'Ignores decoys', trick, c.trick, '')] : []),
    ...(c.stealth ? [need('stealth', 'Stealth', r.stealth, c.stealth, '')] : []),
    need('punch', 'Punch', r.punch, c.punch, ''),
    limit('weight', 'Weight', r.weight, c.weight, ' kg'),
    limit('length', 'Length', r.length, c.length, ' m', 1),
    limit('cost', 'Unit cost', r.cost, c.cost, 'K')
  ];
}
export interface Verdict { ready: boolean; hit: boolean; /** first unmet need */ failed: Need | null; stars: number; checks: Check[] }
export function judge(d: Design, c: Contract): Verdict {
  const r = rate(d, c.from === 'air');
  const list = checks(d, c, r);
  const order: Need[] = ['seeker', 'range', 'alt', 'speed', 'stealth', 'trick', 'agility', 'punch'];
  const failed = order.find((id) => list.some((k) => k.id === id && !k.ok)) ?? null;
  const ready = !r.faults.length && list.every((k) => k.ok || !k.limit);
  const thrifty = Number(r.cost <= c.cost * 0.85) + Number(r.weight <= c.weight * 0.85);
  return { ready, hit: !failed, failed, stars: failed ? 0 : 1 + thrifty, checks: list };
}
export const FAILS: Record<Need, { title: string; tip: string }> = {
  seeker: { title: 'Never saw the target', tip: 'This seeker does not suit this target. Pick another one in the nose.' },
  range: { title: 'Fell short', tip: 'Use a longer motor, add a booster, or make the rest lighter.' },
  alt: { title: 'Could not climb high enough', tip: 'More speed takes it higher.' },
  speed: { title: 'Too slow to catch it', tip: 'Try a quick-burn motor, a slimmer nose, or less weight.' },
  trick: { title: 'Chased a decoy', tip: 'Choose a seeker that is harder to trick.' },
  agility: { title: 'Out-turned', tip: 'Bigger steering fins, or a longer guidance section.' },
  stealth: { title: 'Shot down on the way in', tip: 'They saw it early. Fly low, make it thinner, or make it faster.' },
  punch: { title: 'Hit, but not hard enough', tip: 'Make the warhead bigger.' }
};
