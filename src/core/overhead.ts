/**
 * Fremder Satellit über dem Schiff: Wer dann mit dem Radar sendet, wird geortet.
 * Vorbild sind die Warnungen der Navy vor Überflügen: Der Funkraum weiss, wann er kommt, und hört ihn piepsen.
 */
export interface Overhead {
  rise: number;
  set: number;
  /** so lange hat er unser Radar gehört, in s */
  heard: number;
  state: 'due' | 'near' | 'over' | 'gone';
}
/** so viele Sekunden vorher meldet ihn der Funkraum */
export const NOTICE = 10;
/** so lange darf das Radar unter ihm noch laufen */
export const SLACK = 2.5;
/** so lange kennen sie danach unseren Ort */
export const KNOWN = 60;
export const newOverhead = (pass: readonly [number, number] | undefined): Overhead | null => (pass ? { rise: pass[0], set: pass[1], heard: 0, state: 'due' } : null);
export const spotted = (o: Overhead): boolean => o.heard > SLACK;
/** Gibt den neuen Zustand zurück, wenn er wechselt */
export function stepOverhead(o: Overhead, time: number, dt: number, radiating: boolean): Overhead['state'] | null {
  const now = time >= o.set ? 'gone' : time >= o.rise ? 'over' : time >= o.rise - NOTICE ? 'near' : 'due';
  if (now === 'over' && radiating) o.heard += dt;
  if (now === o.state) return null;
  return (o.state = now);
}
/** Kennt der Gegner gerade unseren Ort, auch wenn das Radar schweigt? */
export const exposedBy = (o: Overhead | null, time: number): boolean => !!o && spotted(o) && time < o.set + KNOWN;
