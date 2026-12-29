/** Nebelwand: Das Schiff setzt Rauchbojen und dreht ab. Hitzesucher und Kameras sehen nichts mehr, Radar schon. */
import type { TargetId } from './ships.ts';

/** at = Abstand der Rakete in m, floats = Zahl der Bojen, turn = so weit dreht es ab (rad) */
export const SMOKE: Partial<Record<TargetId, { at: number; floats: number; turn: number; /** erst, wenn sie nur noch so viel Lebenspunkte hat (0…1) */ below?: number }>> = {
  cruiser: { at: 1750, floats: 7, turn: 0.42 },
  battleship: { at: 1900, floats: 9, turn: 0.25, below: 0.5 }
};
export const FLOAT = { every: 0.8, burn: 13 };
/** näher als das sieht der Suchkopf wieder etwas */
export const CLEAR = 330;
export interface Float { x: number; z: number; left: number }
export interface Smoke { left: number; wait: number; turn: number; out: Float[] }
export const newSmoke = (id: TargetId | null, side: 1 | -1 = 1): Smoke => {
  const s = id && SMOKE[id];
  return { left: s ? s.floats : 0, wait: 0, turn: s ? s.turn * side : 0, out: [] };
};
/** gap = Abstand der anfliegenden Rakete; gibt die Kursänderung in diesem Schritt zurück */
export function stepSmoke(k: Smoke, id: TargetId, ship: { x: number; z: number; heading: number; length: number }, gap: number, dt: number, drop: (f: Float) => void): number {
  for (const f of k.out) f.left -= dt;
  k.out = k.out.filter((f) => f.left > 0);
  const { at, floats, turn } = SMOKE[id] ?? { at: 0, floats: 0, turn: 0 };
  const lit = k.left < floats;
  if (!floats || (!lit && gap > at)) return 0;
  k.wait -= dt;
  if (k.left > 0 && k.wait <= 0) {
    k.wait = FLOAT.every;
    k.left--;
    // rundum verteilt: erst am Heck, dann neben dem Schiff
    const i = floats - k.left;
    const [c, s] = [Math.cos(ship.heading), Math.sin(ship.heading)];
    const along = ship.length * (-0.5 + 0.95 * (i / floats));
    const f: Float = { x: ship.x + c * along, z: ship.z - s * along, left: FLOAT.burn };
    k.out.push(f);
    drop(f);
  }
  const step = Math.sign(k.turn) * Math.min(Math.abs(k.turn), (Math.abs(turn) / 7) * dt);
  k.turn -= step;
  return step;
}
/** sieht dieser Suchkopf durch den Rauch? bait = seine Schwäche: Radar fällt auf Metallstreifen herein */
export const veiled = (k: Smoke, bait: 'flare' | 'chaff' | undefined, gap: number): boolean => k.out.length > 1 && bait !== 'chaff' && gap > CLEAR;
