/**
 * Startorte für die eigene Rakete: die Schiene auf dem Schiff, ein Flugzeug aus dem Hangar oder ein Lastwagen an der Küste.
 * Jeder hat einen eigenen Vorrat und eine eigene Schwäche: Das Schiff schiesst nicht über den Bug, das Flugzeug braucht Zeit und trägt nicht alles,
 * die Küste liegt hinter uns und lädt langsam nach.
 */
import type { Spot } from './watch.ts';

export type PadId = 'ship' | 'hangar' | 'coast';
export const PADS: readonly PadId[] = ['ship', 'hangar', 'coast'];
export const isPad = (x: unknown): x is PadId => PADS.includes(x as PadId);
export const PAD_NAMES: Record<PadId, string> = { ship: 'Ship', hangar: 'Hangar', coast: 'Coast' };
export const JET_CALL = 'MUSTANG';
export const COAST_CALL = 'RAWHIDE';

/** Aus dieser Entfernung wirft das Flugzeug ab, weiter braucht die Rakete nicht zu kommen */
export const DROP = { far: 1700, near: 700 };
export const JET_PACE = 560;
/** So lange kreist es über dem Ziel, bis der Treibstoff knapp wird */
export const LINGER = 26;
/** Bis nach der Landung das nächste bereitsteht */
export const TURNAROUND = 5;
export const COAST_RELOAD = 9;
/** Vorrat je Wache */
export const stockFor = (missiles: number): number => Math.max(2, Math.round(missiles / 3));

/** Flugzeug mit unserer Rakete */
export interface Sortie extends Spot {
  /** Ziel */
  id: number;
  /** out = auf dem Weg, ready = wartet auf den Abwurf, home = fliegt zurück */
  state: 'out' | 'ready' | 'home';
  /** wartet bis */
  until: number;
  /** hat die Rakete noch */
  armed: boolean;
  /** selbstlenkend: wirft ab, sobald es da ist */
  auto: boolean;
}
export interface Hangar { left: number; base: Spot; jet: Sortie | null; reload: number; /** die geplante Rakete passt nicht unter das Flugzeug */ heavy: boolean }
export interface Coastal { left: number; at: Spot; reload: number }

/** So weit muss die Rakete von hier aus kommen, wenn sie es vom Schiff aus bis range müsste */
export const needFrom = (pad: PadId, range: number): number => (pad === 'hangar' ? DROP.near : pad === 'coast' ? range + 900 : range);
/** Abstand zum Ziel beim Abwurf; eine Rakete, die nicht einmal so weit kommt, nützt nichts */
export const dropFrom = (reach: number): number => Math.min(DROP.far, reach * 0.8);
