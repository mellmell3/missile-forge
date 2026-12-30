/**
 * Radar des Ziels. Es führt die Geschütze und die Abfangraketen, verrät aber auch, wo das Schiff ist:
 * Eine Anti-Radar-Spitze fliegt darauf zu. Kluge Mannschaften schalten es dann ab, das hilft beiden Seiten ein wenig.
 */
import { planOf } from './damage.ts';
import { GUNS } from './flak.ts';
import type { TargetId } from './ships.ts';

/** näher als das merkt die Mannschaft, was auf sie zukommt; so oft schaltet sie ab, und so lange */
export const EMCON = { gap: 1900, odds: 0.55, silent: 6.5 };
/** Wo die Antenne am Modell wirklich steht; ohne Eintrag oben in der Mitte der Brücke. Muss im Trefferkasten liegen, sonst fliegt der Jäger daneben. */
const MAST: Partial<Record<TargetId, { x: number; y: number; z: number }>> = {
  patrol: { x: 1, y: 11.5, z: 0 }, corvette: { x: 14, y: 12, z: 0 }, frigate: { x: 24.5, y: 14, z: 0 }, cruiser: { x: 27, y: 24, z: 0 }, carrier: { x: -7, y: 38.5, z: 26.4 },
  station: { x: -1, y: 30, z: 0 }, base: { x: 56, y: 26.5, z: 0 }
};
/** Antenne im Schiffsraum; null = kein Feuerleitradar an Bord */
export function radarOf(id: TargetId): { x: number; y: number; z: number } | null {
  const { bridge } = planOf(id);
  return GUNS[id] && bridge ? (MAST[id] ?? { x: (bridge.x0 + bridge.x1) / 2, y: bridge.y1 - 1.5, z: 0 }) : null;
}
export interface Emcon { /** Sekunden, die es noch schweigt */ off: number; /** diese Rakete hat sie schon bemerkt */ tried: boolean }
export const newEmcon = (): Emcon => ({ off: 0, tried: false });
/** hunted = eine Anti-Radar-Rakete ist unterwegs; true, wenn das Radar in diesem Schritt ausgeht */
export function stepEmcon(e: Emcon, gap: number, hunted: boolean, dt: number, rnd: () => number): boolean {
  e.off = Math.max(0, e.off - dt);
  if (!hunted || e.tried || gap > EMCON.gap) return false;
  e.tried = true;
  if (rnd() >= EMCON.odds) return false;
  e.off = EMCON.silent;
  return true;
}
