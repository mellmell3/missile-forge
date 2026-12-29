/** Flugschreiber: Bahn, Tempo und Kurven eines Testflugs, dazu wie weit daneben es war. */
import { direction, isFree, type Flight, type Vec3 } from './flight.ts';

export interface Sample {
  /** Sekunden seit dem Abwurf */
  t: number;
  /** Meter über Grund seit dem Abwurf und Höhe */
  along: number;
  y: number;
  speed: number;
  /** Kurve in Vielfachen der Erdanziehung */
  g: number;
}
export interface Note { t: number; along: number; y: number; text: string }
export interface Miss {
  /** kleinster Abstand zum Ziel in Metern */
  distance: number;
  /** kam zu kurz, ging vorbei oder darüber hinweg */
  side: 'short' | 'left' | 'right' | 'high';
}
export interface Tape {
  samples: Sample[];
  notes: Note[];
  miss: Miss | null;
  /** so nah kam sie bisher, und wo das Ziel dann lag: rechts und über der Rakete */
  near: { distance: number; right: number; up: number; ahead: number } | null;
  last: { x: number; z: number } | null;
}
export const newTape = (): Tape => ({ samples: [], notes: [], miss: null, near: null, last: null });

/** so oft wird aufgezeichnet */
export const EVERY = 0.1;
const G = 9.81;

/** Jeden Rechenschritt; schreibt nur alle EVERY Sekunden */
export function tapeStep(tape: Tape, f: Flight, target: Vec3): void {
  const { samples } = tape;
  const before = samples.at(-1);
  if (!before || f.time - before.t >= EVERY - 1e-6) {
    const along = before && tape.last ? before.along + Math.hypot(f.pos.x - tape.last.x, f.pos.z - tape.last.z) : 0;
    samples.push({ t: f.time, along, y: Math.max(0, f.pos.y), speed: f.speed, g: isFree(f) ? (Math.hypot(f.yawRate, f.pitchRate) * f.speed) / G : 0 });
    tape.last = { x: f.pos.x, z: f.pos.z };
  }
  const [dx, dy, dz] = [target.x - f.pos.x, target.y - f.pos.y, target.z - f.pos.z];
  const distance = Math.hypot(dx, dy, dz);
  if (tape.near && distance >= tape.near.distance) return;
  const d = direction(f);
  const flat = Math.hypot(d.x, d.z) || 1;
  tape.near = { distance, right: (dx * -d.z + dz * d.x) / flat, ahead: (dx * d.x + dz * d.z) / flat, up: dy };
}
/** Ereignis auf dem Streifen */
export function mark(tape: Tape, text: string): void {
  const s = tape.samples.at(-1);
  if (s) tape.notes.push({ t: s.t, along: s.along, y: s.y, text });
}
/** Flug zu Ende. hit = getroffen; size = halbe Länge des Ziels, so weit daneben zählt noch als «am Ziel vorbei» */
export function closeTape(tape: Tape, hit: boolean, size: number): Miss | null {
  const n = tape.near;
  if (hit || !n) return (tape.miss = null);
  // Ziel noch voraus: zu kurz. Sonst entscheidet, auf welcher Seite sie vorbeiging
  const side = n.ahead > Math.max(size, Math.abs(n.right)) ? 'short' : -n.up > Math.abs(n.right) ? 'high' : n.right > 0 ? 'left' : 'right';
  return (tape.miss = { distance: n.distance, side });
}
export interface Summary { speed: number; g: number; seconds: number; flown: number; top: number }
export const summary = (tape: Tape): Summary => {
  const { samples } = tape;
  const last = samples.at(-1);
  const max = (of: (s: Sample) => number) => samples.reduce((n, s) => Math.max(n, of(s)), 0);
  return { speed: max((s) => s.speed), g: max((s) => s.g), seconds: last?.t ?? 0, flown: last?.along ?? 0, top: max((s) => s.y) };
};
