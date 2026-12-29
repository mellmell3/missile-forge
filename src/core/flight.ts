import type { Trouble } from './design.ts';
import { EXPLODES, FALLS, type Fault } from './faults.ts';
import type { Stats } from './parts.ts';

export interface Vec3 { x: number; y: number; z: number }
/** Kasten im Schiffsraum: +X Bug, +Y oben (0 = Wasserlinie), +Z Steuerbord */
export interface Box { min: [number, number, number]; max: [number, number, number] }

/** Fester Zeitschritt der Simulation */
export const STEP = 1 / 120;
/** Sekunden freier Fall, bevor der Antrieb zündet */
export const DROP_TIME = 0.75;
export const LAUNCH_ALTITUDE = 330;
/** Start vom Deck des eigenen Schiffs: Mitte der Rakete auf der Schiene, Steigung, Brennzeit und Schub der Startstufe */
export const RAMP = { height: 7.4, pitch: 0.6 };
export const BOOST_TIME = 1.9;
const BOOST = 66;
/** So lange legt sich die Rakete nach der Startstufe von selbst flach */
const TIP_OVER = 2.6;
const MAX_PITCH = 1.35;
const CEILING = 700;
/** So lange fahren die Bremsklappen aus */
const FLAPS = 0.25;
/** Drehung in rad/s, mit der die wackligste Rakete pendelt */
const SHAKE = 0.6;

export interface Flight {
  pos: Vec3;
  /** rad; Blickrichtung = (-sin yaw·cos pitch, sin pitch, -cos yaw·cos pitch) */
  yaw: number;
  pitch: number;
  /** nur fürs Auge */
  roll: number;
  yawRate: number;
  pitchRate: number;
  speed: number;
  fall: number;
  time: number;
  /** mit Antrieb geflogene Meter */
  flown: number;
  /** kam vom Startgerät an Deck */
  ramp?: boolean;
  /** Abschnitt des Flugs: zählt hoch, wenn eine Stufe oder Zusatzraketen abfallen */
  leg?: number;
  /** Meter, bei denen dieser Abschnitt begann */
  since?: number;
  /** Sekunden ohne Schub nach einer Trennung */
  coast?: number;
  /** Bremsklappen: 0 = angelegt … 1 = offen */
  brake?: number;
  /** Sekunden, die der laufende Abschnitt schon brennt */
  lit?: number;
  /** wie überlastet die schwächste Stelle ist: 0 = gar nicht … 1 = sie gibt nach */
  strain?: number;
  /** ausser Kontrolle: warum und seit wie vielen Sekunden */
  loose?: { fault: Fault; since: number };
  /** Rakete zerstört sich hier selbst */
  fail?: Fault;
  phase: 'drop' | 'boost' | 'burn' | 'empty';
}
/** So lange überschlägt sie sich, bevor sie auseinanderfliegt */
export const TUMBLE = 1.5;
/** Zerlegt sich gerade: Ursache, sonst null */
export const hasFailed = (f: Flight): Fault | null => f.fail ?? null;
/** Drehung um die Querachse beim Überschlagen, nur fürs Auge */
export const flipOf = (f: Flight): number => (f.loose ? 3.4 * f.loose.since ** 1.7 : 0);
/** Eigener Antrieb zündet erst nach dem Abwurf oder der Startstufe; vorher lenkt sie kaum */
export const isFree = (f: Flight): boolean => f.phase === 'burn' || f.phase === 'empty';

/** Vom Startgerät bei 0/0 in Richtung yaw; sink = so viel tiefer als auf dem Zerstörer */
export function launchFromRamp(yaw: number, sink = 0): Flight {
  return {
    pos: { x: 0, y: RAMP.height - sink, z: 0 },
    yaw, pitch: RAMP.pitch, roll: 0, yawRate: 0, pitchRate: 0,
    speed: 6, fall: 0, time: 0, flown: 0, phase: 'boost'
  };
}

/** speed = Tempo des Trägerflugzeugs */
export function launch(distance: number, yaw = 0, speed = 85): Flight {
  return {
    pos: { x: 0, y: LAUNCH_ALTITUDE, z: distance },
    yaw, pitch: 0, roll: 0, yawRate: 0, pitchRate: 0,
    speed, fall: 0, time: 0, flown: 0, phase: 'drop'
  };
}

export function direction(f: Flight): Vec3 {
  const c = Math.cos(f.pitch);
  return { x: -Math.sin(f.yaw) * c, y: Math.sin(f.pitch), z: -Math.cos(f.yaw) * c };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Werte eines Abschnitts; side = nur Zusätze fallen ab, der Antrieb läuft weiter */
export type LegStats = Stats & Trouble & { readonly side?: string; readonly drop?: number; readonly racks?: { readonly last: boolean }; readonly cut?: number | null; readonly hot?: true; /** einzelner Kopf eines Mehrfachträgers: gleitet, statt abzukippen */ readonly dart?: true };
/** So lange fliegt die Rakete nach einer Trennung ohne Schub */
export const COAST = 0.55;

/** steer: x rechts, y hoch, je -1…1. Mehrere Werte = mehrere Abschnitte der Reihe nach; togo = Meter bis zum Ziel. */
export function stepFlight(f: Flight, legs: LegStats | readonly LegStats[], steer: { x: number; y: number; brake?: boolean }, dt: number, togo = Infinity): void {
  const list = Array.isArray(legs) ? legs as readonly LegStats[] : [legs as LegStats];
  const stats = list[f.leg ?? 0]!;
  f.time += dt;
  if ((f.phase === 'drop' && f.time >= DROP_TIME) || (f.phase === 'boost' && f.time >= BOOST_TIME)) {
    f.ramp = f.phase === 'boost';
    f.phase = 'burn';
  }

  const burning = f.phase === 'burn';
  const dry = burning && (f.coast ?? 0) > 0;
  if (dry) f.coast! -= dt;
  trouble(f, stats, dt, burning && !dry);
  const loose = f.loose;
  const control = loose ? 0 : f.phase === 'drop' ? 0.25 : f.phase === 'boost' ? 0 : burning ? 1 : 0.45;
  const max = (stats.agility * Math.PI) / 180;
  const ease = 1 - Math.exp(-dt / 0.14);
  const sx = clamp(steer.x, -1, 1);
  const sy = clamp(steer.y, -1, 1);
  // schlecht ausgewogen: die Rakete pendelt schnell um die Achse und zieht dazu langsam weg
  const shake = !isFree(f) ? 0 : stats.wobble * SHAKE;
  // einseitiger Schub oder Luftwiderstand drückt sie herum; dagegenlenken geht, solange die Ruder stärker sind
  const pull = stats.tilt && isFree(f) ? { x: (stats.tilt.x * Math.PI) / 180, y: (stats.tilt.y * Math.PI) / 180 } : null;
  const wx = shake && shake * (Math.sin(f.time * 6.1) * 0.7 + Math.sin(f.time * 1.9 + 1) * 0.5);
  const wy = shake && shake * (Math.sin(f.time * 7.3 + 2) * 0.6 + Math.sin(f.time * 2.3) * 0.4);
  f.yawRate += (-sx * max * control + wx - (pull?.x ?? 0) - f.yawRate) * ease;
  f.pitchRate += (sy * max * control + wy + (pull?.y ?? 0) - f.pitchRate) * ease;
  f.yaw += f.yawRate * dt;
  f.pitch = clamp(f.pitch + f.pitchRate * dt, -MAX_PITCH, MAX_PITCH);
  if (f.ramp && f.time < BOOST_TIME + TIP_OVER) f.pitch += (-0.05 - f.pitch) * (1 - Math.exp(-dt / 0.65)) * (1 - Math.abs(sy));
  if (f.pos.y > CEILING && f.pitch > 0) f.pitch = Math.max(0, f.pitch - max * 1.5 * dt);
  const bank = max ? clamp((f.yawRate / max) * 0.95, -1, 1) : 0;
  f.roll += (bank - f.roll) * (1 - Math.exp(-dt / 0.2));

  load(f, stats, dt);

  // Klappen fahren in einer Viertelsekunde aus und bremsen: gleiche Drehung bei weniger Tempo = engere Kurve
  let drag = 0;
  if (stats.brake && (steer.brake || f.brake)) {
    f.brake = clamp((f.brake ?? 0) + (steer.brake && isFree(f) ? dt : -dt) / FLAPS, 0, 1);
    drag = stats.brake * f.brake;
  } else if (f.brake) f.brake = 0;

  if (f.phase === 'drop') f.fall += 9.81 * dt;
  else if (f.phase === 'boost') f.speed += BOOST * dt;
  else if (dry && !loose) f.speed = Math.max(55, f.speed - (9 + 60 * drag) * dt);
  else if (loose) {
    // quer zum Fahrtwind: bremst hart und sackt weg
    f.speed = Math.max(38, f.speed - 62 * dt);
    f.fall += 9 * dt;
  } else if (burning) {
    f.speed += (stats.speed * (1 - drag) - f.speed) * (1 - Math.exp(-dt / 0.7));
    f.fall += ((stats.sag ?? 0) - f.fall) * (1 - Math.exp(-dt / 0.45));
    // zu schwer für ihren Antrieb: hochziehen hilft nicht mehr
    if (stats.sag) f.pitch = Math.min(f.pitch, 0.18);
  } else if (stats.dart) {
    f.speed = Math.max(55, f.speed - 5 * dt);
    f.fall += 1.5 * dt;
  } else {
    // Antrieb leer: langsamer werden, Nase senkt sich, die Rakete fällt
    f.speed = Math.max(55, f.speed - (14 + 60 * drag) * dt);
    f.fall += 7 * dt;
    f.pitch = Math.max(-MAX_PITCH, f.pitch - 0.16 * dt);
  }

  const d = direction(f);
  f.pos.x += d.x * f.speed * dt;
  f.pos.y += (d.y * f.speed - f.fall) * dt;
  f.pos.z += d.z * f.speed * dt;
  if (f.phase === 'burn') {
    f.flown += f.speed * dt;
    // was taumelt, zündet nichts mehr
    if (f.loose) return;
    if (f.flown - (f.since ?? 0) < stats.range && togo > (stats.drop ?? 0)) return;
    if ((f.leg ?? 0) + 1 >= list.length) f.phase = 'empty';
    else {
      f.leg = (f.leg ?? 0) + 1;
      f.lit = 0;
      f.since = f.flown;
      // eine Pause gibt es nur, wenn sich hinten etwas löst
      f.coast = stats.hot || stats.side || stats.cut === null || (stats.racks && !stats.racks.last) ? 0 : COAST;
    }
  }
}

/** Panne dieses Abschnitts: kommt immer gleich lange nach dem Zünden */
function trouble(f: Flight, { fault }: LegStats, dt: number, lit: boolean): void {
  if (f.loose) {
    f.loose.since += dt;
    if (f.loose.since >= TUMBLE) f.fail = f.loose.fault;
    return;
  }
  if (!lit || !fault || FALLS.includes(fault.cause)) return;
  f.lit = (f.lit ?? 0) + dt;
  if (f.lit < fault.after) return;
  if (EXPLODES.includes(fault.cause)) f.fail = fault;
  else f.loose = { fault, since: 0 };
}

/** So schnell gibt die schwächste Stelle nach, wenn sie doppelt überlastet ist, und so schnell erholt sie sich */
const YIELD = 3;
const RELAX = 0.8;
/** Querkraft in dieser Kurve, gemessen an dem, was die schwächste Stelle aushält; 1 = gerade noch */
export const loadOf = (f: Pick<Flight, 'yawRate' | 'pitchRate' | 'speed'>, stats: Pick<LegStats, 'snap'>): number =>
  (stats.snap ? (Math.hypot(f.yawRate, f.pitchRate) * f.speed) / stats.snap.limit : 0);
/** Harte Kurven zerren an Trägern und Gittern; wer rechtzeitig nachlässt, dem passiert nichts */
function load(f: Flight, stats: LegStats, dt: number): void {
  if (!stats.snap || f.loose || f.fail || !isFree(f)) {
    if (f.strain) f.strain = Math.max(0, f.strain - RELAX * dt);
    return;
  }
  const over = loadOf(f, stats) - 1;
  f.strain = clamp((f.strain ?? 0) + (over > 0 ? over * YIELD : -RELAX) * dt, 0, 1);
  if (f.strain < 1) return;
  const { fault } = stats.snap;
  if (EXPLODES.includes(fault.cause)) f.fail = fault;
  else f.loose = { fault, since: 0 };
}
/** Suchkopf und Autopilot kennen die schwächste Stelle und ziehen nur so hart, wie sie es aushält; hand = was der Spieler selbst verlangt */
export function easeOff<T extends { x: number; y: number }>(steer: T, hand: { x: number; y: number }, f: Flight, stats: LegStats): T {
  const full = ((stats.agility * Math.PI) / 180) * f.speed;
  if (!stats.snap || !full) return steer;
  const most = Math.max((stats.snap.limit * 0.85) / full, Math.hypot(hand.x, hand.y));
  const now = Math.hypot(steer.x, steer.y);
  return now > most ? { ...steer, x: (steer.x * most) / now, y: (steer.y * most) / now } : steer;
}

/** Kleine Boote verzeihen mehr. */
export const hitMargin = (length: number): number => clamp(3.2 - length / 22, 0.7, 3.2);

/** Erste Berührung der Strecke a→b (Schiffsraum) mit einem Kasten; null = vorbei. */
export function sweepBoxes(a: Vec3, b: Vec3, boxes: readonly Box[], margin: number): Vec3 | null {
  const p = [a.x, a.y, a.z];
  const d = [b.x - a.x, b.y - a.y, b.z - a.z];
  let best = Infinity;
  for (const box of boxes) {
    let t0 = 0;
    let t1 = 1;
    for (let i = 0; i < 3 && t0 <= t1; i++) {
      const lo = box.min[i]! - margin;
      const hi = box.max[i]! + margin;
      if (Math.abs(d[i]!) < 1e-9) {
        if (p[i]! < lo || p[i]! > hi) t0 = 2;
        continue;
      }
      const u = (lo - p[i]!) / d[i]!;
      const v = (hi - p[i]!) / d[i]!;
      t0 = Math.max(t0, Math.min(u, v));
      t1 = Math.min(t1, Math.max(u, v));
    }
    if (t0 <= t1 && t0 < best) best = t0;
  }
  if (best > 1) return null;
  return { x: a.x + d[0]! * best, y: a.y + d[1]! * best, z: a.z + d[2]! * best };
}

/** Nächster Punkt auf (oder in) einem der Kästen, damit die Explosion am Schiff sitzt */
export function snapToBoxes(p: Vec3, boxes: readonly Box[]): Vec3 {
  let best = p;
  let bestD = Infinity;
  for (const { min, max } of boxes) {
    const q = { x: clamp(p.x, min[0], max[0]), y: clamp(p.y, min[1], max[1]), z: clamp(p.z, min[2], max[2]) };
    const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}

/** Weltpunkt → Schiffsraum (nur Ort und Kurs; Wellenschaukeln fängt der Rand auf) */
export function toShip(p: Vec3, ship: { x: number; y: number; z: number; heading: number }): Vec3 {
  const x = p.x - ship.x;
  const z = p.z - ship.z;
  const c = Math.cos(ship.heading);
  const s = Math.sin(ship.heading);
  return { x: c * x - s * z, y: p.y - ship.y, z: s * x + c * z };
}
