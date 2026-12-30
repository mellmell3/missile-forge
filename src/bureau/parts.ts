/** Design Bureau: parts of a missile and their made-up game ratings. Nothing here models a real weapon. */
export type Kind = 'nose' | 'guidance' | 'warhead' | 'motor' | 'cruise' | 'booster' | 'spacer';
export type NoseShape = 'needle' | 'ogive' | 'round';
export type SeekerId = 'heat' | 'heat2' | 'radar' | 'radar2' | 'hunter';
export type Burn = 'quick' | 'steady' | 'long';
export type Path = 'straight' | 'arc' | 'low';
export type Foe = 'drone' | 'jet' | 'fighter' | 'bomber' | 'skimmer' | 'ship' | 'radar';

export interface Section { id: number; kind: Kind; len: number; dia: number; shape?: NoseShape; seeker?: SeekerId; burn?: Burn; /** guidance only */ path?: Path }
export interface FinSet { id: number; sec: number; /** 0 = front of its section, 1 = rear */ pos: number; count: number; root: number; tip: number; span: number; sweep: number; steers: boolean; turned: boolean }
export interface Design { name: string; paint: number; sections: Section[]; fins: FinSet[] }

/** [min, max] in metres */
export const LIMITS = { len: [0.1, 4], dia: [0.1, 0.8], span: [0.04, 0.9], root: [0.06, 2], tip: [0.02, 1.5], sweep: [0, 1.2] } as const;

export interface KindDef { name: string; about: string; len: number; /** points per unit of volume */ weight: number; cost: number; price: number }
export const KINDS: Record<Kind, KindDef> = {
  nose: { name: 'Nose', about: 'Holds the seeker. A slim shape is faster.', len: 0.6, weight: 5, cost: 2, price: 0 },
  guidance: { name: 'Guidance', about: 'The brain and battery. Works best right behind the nose. A longer one makes the missile more agile, up to a point.', len: 0.4, weight: 8, cost: 6, price: 0 },
  warhead: { name: 'Warhead', about: 'Bigger means more punch, and more weight. Belongs in front of the motors.', len: 0.35, weight: 18, cost: 4, price: 0 },
  motor: { name: 'Rocket motor', about: 'Speed and reach. Pick quick, steady or long burn.', len: 1.6, weight: 14, cost: 1.5, price: 0 },
  cruise: { name: 'Cruise engine', about: 'Huge reach, but always slower than sound. Flies low over the waves.', len: 1.3, weight: 9, cost: 5, price: 900 },
  booster: { name: 'Booster stage', about: 'Goes at the very back and drops off after launch.', len: 1.4, weight: 14, cost: 1.8, price: 500 },
  spacer: { name: 'Spacer', about: 'Light and empty. Makes room for fins.', len: 0.4, weight: 3, cost: 0.5, price: 0 }
};
export interface SeekerDef { name: string; about: string; /** 0…100 */ trick: number; weight: number; cost: number; minDia: number; price: number; good: readonly Foe[]; fair: readonly Foe[] }
export const SEEKERS: Record<SeekerId, SeekerDef> = {
  heat: { name: 'Heat seeker', about: 'Small and cheap. Likes hot engines, falls for flares.', trick: 30, weight: 5, cost: 12, minDia: 0.12, price: 0, good: ['fighter', 'jet', 'drone'], fair: ['bomber', 'skimmer'] },
  radar: { name: 'Radar, ship-guided', about: 'Your ship lights up the target. A good all-rounder.', trick: 50, weight: 14, cost: 25, minDia: 0.18, price: 0, good: ['drone', 'jet', 'bomber'], fair: ['ship', 'skimmer'] },
  heat2: { name: 'Thermal camera', about: 'Sees a picture instead of a hot spot. Very hard to trick.', trick: 85, weight: 10, cost: 45, minDia: 0.12, price: 600, good: ['fighter', 'jet', 'drone', 'skimmer'], fair: ['bomber', 'ship'] },
  radar2: { name: 'Radar, self-guided', about: 'Carries its own radar. Fire and forget, but heavy and costly.', trick: 72, weight: 26, cost: 70, minDia: 0.18, price: 1000, good: ['jet', 'bomber', 'ship', 'skimmer', 'drone'], fair: ['fighter', 'radar'] },
  hunter: { name: 'Radar hunter', about: 'Follows enemy radar signals home. Useless against anything else.', trick: 80, weight: 16, cost: 40, minDia: 0.18, price: 700, good: ['radar'], fair: [] }
};
export const NOSES: Record<NoseShape, { name: string; sleek: number; room: number }> = {
  needle: { name: 'Needle', sleek: 1, room: 0.6 },
  ogive: { name: 'Curved', sleek: 0.93, room: 0.8 },
  round: { name: 'Round', sleek: 0.76, room: 1 }
};
export const BURNS: Record<Burn, { name: string; speed: number; reach: number }> = {
  quick: { name: 'Quick', speed: 1.3, reach: 0.7 },
  steady: { name: 'Steady', speed: 1, reach: 1 },
  long: { name: 'Long', speed: 0.75, reach: 1.35 }
};
export const PATHS: Record<Path, { name: string; about: string; reach: number; speed: number; hide: number }> = {
  straight: { name: 'Straight', about: 'The shortest way. Quick, no surprises.', reach: 1, speed: 1.06, hide: 0 },
  arc: { name: 'High arc', about: 'Climbs, then dives. Goes much farther, but everyone sees it coming.', reach: 1.25, speed: 1, hide: -18 },
  low: { name: 'Low', about: 'Hugs the waves and is hard to spot. Costs range, and cannot reach high targets.', reach: 0.85, speed: 0.92, hide: 34 }
};
/** how a seeker works, for the flight display */
export const WORKS: Record<SeekerId, { beam: 'ship' | 'own' | 'heat' | 'listen'; on: number; line: string }> = {
  heat: { beam: 'heat', on: 0.45, line: 'Heat seeker sees a hot engine' },
  heat2: { beam: 'heat', on: 0.4, line: 'Camera has a picture of the target' },
  radar: { beam: 'ship', on: 0.05, line: 'Launcher radar lights up the target' },
  radar2: { beam: 'own', on: 0.62, line: 'Own radar on, launcher can turn away' },
  hunter: { beam: 'listen', on: 0.2, line: 'Listening to the enemy radar' }
};
/** radius share along the nose, 0 = tip … 1 = base */
export const noseAt = (shape: NoseShape, t: number): number => (shape === 'needle' ? t ** 0.85 : shape === 'ogive' ? Math.sin((t * Math.PI) / 2) ** 0.85 : Math.sqrt(1 - (1 - t) ** 2));

let last = 100;
export const freshId = (): number => ++last;
/** ids of a stored design must not collide with new ones */
export function claim(d: Design): Design {
  for (const x of [...d.sections, ...d.fins]) last = Math.max(last, x.id);
  return d;
}
export function newSection(kind: Kind, dia: number, len = KINDS[kind].len): Section {
  return { id: freshId(), kind, len, dia, ...(kind === 'nose' ? { shape: 'ogive' as const, seeker: 'radar' as const } : {}), ...(kind === 'guidance' ? { path: 'straight' as const } : {}), ...(kind === 'motor' ? { burn: 'steady' as const } : {}) };
}
export const newFins = (sec: Section, steers = false): FinSet => ({ id: freshId(), sec: sec.id, pos: 1, count: 4, root: Math.min(sec.len, sec.dia * 1.2), tip: sec.dia * 0.6, span: sec.dia * 0.8, sweep: sec.dia * 0.45, steers, turned: false });

export function starter(size: 'small' | 'medium' = 'medium'): Design {
  const dia = size === 'small' ? 0.14 : 0.32;
  const nose = newSection('nose', dia, size === 'small' ? 0.25 : 0.75);
  if (size === 'small') Object.assign(nose, { shape: 'round', seeker: 'heat' });
  const [brain, head, motor] = [newSection('guidance', dia, size === 'small' ? 0.35 : 0.45), newSection('warhead', dia, size === 'small' ? 0.3 : 0.4), newSection('motor', dia, size === 'small' ? 1.7 : 1.9)];
  const d: Design = { name: size === 'small' ? 'Sidekick' : 'Trainer', paint: 0xd9d6ca, sections: [nose, brain, head, motor], fins: [] };
  d.fins.push(newFins(motor, size !== 'small'));
  if (size === 'small') d.fins.push({ ...newFins(brain, true), pos: 0.3 });
  return d;
}
