/** Turns a design into simple game ratings. Balanced for fun, not taken from any real missile. */
import { BURNS, KINDS, NOSES, PATHS, SEEKERS, WORKS, type Design, type Section } from './parts.ts';

export interface Ratings {
  weight: number; length: number; cost: number;
  /** km */ reach: number; /** times the speed of sound */ speed: number; /** km */ ceiling: number;
  /** 0…100 */ agility: number; trick: number; punch: number; steady: number;
  /** 0…100: how late the target notices it */ stealth: number;
  /** where it balances, metres from the tip */ balance: number;
  cruises: boolean;
  /** cannot be launched like this */ faults: string[]; tips: string[];
}
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const size = (s: Section): number => s.dia * s.dia * s.len * 100;
/** 0…100, rising ever more slowly */
const score = (x: number): number => 100 * (1 - Math.exp(-Math.max(0, x)));

export function startsOf(d: Design): number[] {
  let x = 0;
  return d.sections.map((s) => (x += s.len) - s.len);
}
export function rate(d: Design, fromAir = false): Ratings {
  const nose = d.sections[0]!;
  const seeker = SEEKERS[nose.seeker!];
  const length = d.sections.reduce((n, s) => n + s.len, 0);
  const wide = Math.max(...d.sections.map((s) => s.dia));
  let weight = seeker.weight;
  let cost = seeker.cost;
  let moment = 0;
  let [push, pace, brain, bang, area, steer, tail, steps] = [0, 0, 0, 0, 0, 0, 0, 0];
  let at = 0;
  d.sections.forEach((s, i) => {
    const v = size(s) * (s.kind === 'nose' ? NOSES[s.shape!].room : 1);
    weight += v * KINDS[s.kind].weight;
    moment += v * KINDS[s.kind].weight * (at + s.len / 2);
    at += s.len;
    cost += v * KINDS[s.kind].cost;
    if (i) steps += Math.abs(s.dia - d.sections[i - 1]!.dia);
    if (s.kind === 'motor') { push += v * BURNS[s.burn!].reach; pace += v * BURNS[s.burn!].speed; }
    if (s.kind === 'booster') { push += v * 1.15; pace += v * 1.1; }
    if (s.kind === 'cruise') push += v * 4.5;
    if (s.kind === 'guidance') brain += v;
    if (s.kind === 'warhead') bang += v;
  });
  const xs = startsOf(d);
  for (const f of d.fins) {
    const i = d.sections.findIndex((s) => s.id === f.sec);
    if (i < 0) continue;
    const a = ((f.root + f.tip) / 2) * f.span * f.count;
    area += a;
    // fins on the booster are gone when it matters
    if (f.steers && d.sections[i]!.kind !== 'booster') steer += a;
    tail += a * ((xs[i]! + f.pos * d.sections[i]!.len) / length - 0.45);
    weight += a * 18;
    moment += a * 18 * (xs[i]! + d.sections[i]!.len * f.pos);
    cost += a * 12 + (f.steers ? 5 : 0);
  }
  const cruises = d.sections.some((s) => s.kind === 'cruise');
  const sleek = NOSES[nose.shape!].sleek * clamp(0.7 + (nose.len / nose.dia) * 0.13, 0.75, 1.05) * clamp(1 - steps * 0.5, 0.6, 1) * clamp(1.08 - (area / (length * wide)) * 0.22, 0.6, 1);
  const path = cruises ? 'low' : (d.sections.find((s) => s.kind === 'guidance')?.path ?? 'straight');
  const way = PATHS[path];
  const balance = moment / weight;
  const order = d.sections.map((s) => s.kind);
  const engine = order.findIndex((k) => k === 'motor' || k === 'cruise' || k === 'booster');
  // the usual order from tip to tail pays off: seeker, brain, warhead, engine
  const wired = order[1] === 'guidance' ? 1 : 0.7;
  const shielded = engine >= 0 && order.lastIndexOf('warhead') > engine ? 0.6 : 1;
  const lift = (fromAir ? 1.5 : 1) * (cruises ? 1 : way.reach);
  const share = (push * 14) / weight;
  const reach = 60 * share ** 1.5 * sleek * (weight / 500) ** 0.4 * lift;
  const speed = cruises ? Math.min(0.92, 0.62 + share * 0.09) : 4.6 * ((pace * 14) / weight) ** 0.8 * sleek * (fromAir ? 1.15 : 1) * way.speed;
  const agility = score((steer * 760) / weight ** 0.85) * clamp(0.55 + brain / (weight * 0.012 + 0.6) * 0.45, 0.55, 1) * wired;
  const steady = clamp(50 + (tail / (length * wide)) * 420 + (0.55 - balance / length) * 120, 0, 100);
  const silent = WORKS[nose.seeker!].beam;
  const stealth = clamp(62 - wide * 70 - length * 1.5 + way.hide + (silent === 'heat' || silent === 'listen' ? 12 : silent === 'ship' ? -8 : 0) + speed * 4, 0, 100);
  const faults: string[] = [];
  const tips: string[] = [];
  if (!brain) faults.push('Needs a guidance section');
  if (!bang) faults.push('Needs a warhead');
  if (!push) faults.push('Needs an engine');
  if (cruises && !d.sections.some((s) => s.kind === 'booster') && !fromAir) faults.push('A cruise engine launched from a ship needs a booster');
  if (!steer) faults.push(d.fins.some((f) => f.steers) ? 'Steering fins drop off with the booster: put some further forward' : 'No fins that steer');
  if (nose.dia < seeker.minDia) faults.push(`${seeker.name} needs a nose at least ${Math.round(seeker.minDia * 100)} cm wide`);
  if (steady < 60) faults.push('It would tumble: bigger tail fins, fins further back, or more weight near the nose');
  if (wired < 1) tips.push('Guidance works better right behind the nose');
  if (shielded < 1) tips.push('A warhead behind an engine loses much of its punch');
  if (cruises && d.sections.some((s) => s.path === 'arc')) tips.push('A cruise engine always flies low');
  if (steps > 0.03) tips.push('Uneven widths slow it down');
  if (sleek < 0.8) tips.push('A slimmer nose or smaller fins would add speed');
  if (brain && agility < 50) tips.push('Bigger steering fins make it more agile');
  return { weight, length, cost, reach, speed, ceiling: path === 'low' ? 3 : clamp(speed * 5 + reach * 0.1, 0, 30), agility, trick: seeker.trick, punch: bang * 12 * shielded, steady, stealth, balance, cruises, faults, tips };
}
