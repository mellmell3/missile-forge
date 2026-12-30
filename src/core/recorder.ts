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

/** Spur jedes Schusses von oben, damit man nach einem Fehlschuss sieht, wo sie vorbeiging. Gehört nicht zum Testgelände. */
export interface Trace {
  tape: Tape;
  path: { x: number; z: number }[];
  /** als sie am nächsten war: Lage des Schiffs und Richtung der Rakete */
  at: { x: number; z: number; heading: number; dx: number; dz: number } | null;
}
export const newTrace = (): Trace => ({ tape: newTape(), path: [], at: null });
export function traceStep(trace: Trace, f: Flight, target: Vec3, heading: number): void {
  const { tape } = trace;
  const [n, near] = [tape.samples.length, tape.near];
  tapeStep(tape, f, target);
  if (tape.samples.length > n) trace.path.push({ x: f.pos.x, z: f.pos.z });
  if (tape.near !== near) {
    const d = direction(f);
    const flat = Math.hypot(d.x, d.z) || 1;
    trace.at = { x: target.x, z: target.z, heading, dx: d.x / flat, dz: d.z / flat };
  }
}
/** Fehlschuss für die Karte: alles so gedreht, dass die Rakete nach oben fliegt und das Schiff in der Mitte liegt */
export interface Wide {
  side: Miss['side'];
  /** Meter bis zur Bordwand */
  gap: number;
  /** Treibstoff war aus, bevor sie ankam */
  dry: boolean;
  /** rechts und voraus, in Metern vom Schiff aus */
  path: { x: number; y: number }[];
  /** Drehung des Bugs gegen die Flugrichtung, im Uhrzeigersinn von oben */
  turn: number;
}
/** gap = Abstand zur Bordwand; size = halbe Länge des Ziels */
export function wideOf(trace: Trace, gap: number, size: number, dry: boolean): Wide | null {
  const miss = closeTape(trace.tape, false, size);
  const { at, path } = trace;
  if (!miss || !at || path.length < 2) return null;
  const { dx, dz } = at;
  const see = (p: { x: number; z: number }) => ({ x: (p.x - at.x) * -dz + (p.z - at.z) * dx, y: (p.x - at.x) * dx + (p.z - at.z) * dz });
  const bow = { x: Math.cos(at.heading), z: -Math.sin(at.heading) };
  const nose = see({ x: at.x + bow.x, z: at.z + bow.z });
  return { side: miss.side, gap: Number.isFinite(gap) ? gap : miss.distance, dry: dry && miss.side === 'short', path: path.map(see), turn: Math.atan2(nose.x, nose.y) };
}
/** Karte zur Spur, in Punkten eines Bildes: das Schiff, die engste Stelle und so viel vom Weg, wie danebenpasst */
export function trailMap(w: Wide, ship: { length: number; beam: number }, width = 220, height = 132) {
  const end = w.path.at(-1)!;
  const close = w.path.reduce((a, b) => (Math.hypot(b.x, b.y) < Math.hypot(a.x, a.y) ? b : a));
  const half = ship.length / 2;
  // flog sie noch weit weiter, zählt der Einschlag nicht mehr zum Bild
  const reach = 2 * Math.max(Math.hypot(close.x, close.y), ship.length);
  const last = Math.hypot(end.x, end.y) < reach ? [end] : [];
  const seen = [close, ...last, { x: 0, y: -reach * 0.35 }];
  const xs = [-half, half, ...seen.map((p) => p.x)];
  const ys = [-half, half, ...seen.map((p) => p.y)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min((width - 44) / (x1 - x0), (height - 40) / (y1 - y0), 1.6);
  const round = (n: number) => Math.round(n * 10) / 10;
  const see = (p: { x: number; y: number }) => ({ x: round(width / 2 + (p.x - (x0 + x1) / 2) * k), y: round(height / 2 - 4 - (p.y - (y0 + y1) / 2) * k) });
  const at = see({ x: 0, y: 0 });
  // ganz kurz vor dem Einschlag endet die Aufzeichnung; der Weg davor läuft unten aus dem Bild
  const line = w.path.map(see).filter((p) => p.y < height + 90 && p.y > -90 && p.x > -200 && p.x < width + 200);
  const long = Math.max(7, half * k);
  const yards = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].filter((n) => n * 0.9144 * k <= 74).at(-1) ?? 5;
  return {
    width, height, end: last.length ? see(end) : null, close: see(close), path: line.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(''),
    ship: { ...at, turn: Math.round((w.turn * 180) / Math.PI), half: { length: round(long), beam: round(Math.max(2.5, (long * ship.beam) / ship.length)) } },
    // Massstab in der Ecke, in der das Schiff nicht liegt
    scale: { yards, px: round(yards * 0.9144 * k), left: at.x > width / 2 }
  };
}
