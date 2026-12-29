/**
 * Startorte für die eigene Rakete: die Schiene auf dem Schiff, ein Flugzeug aus dem Hangar, ein Lastwagen an der Küste oder ein U-Boot.
 * Jeder hat einen eigenen Vorrat und eine eigene Schwäche: Das Schiff schiesst nicht über den Bug, das Flugzeug braucht Zeit und trägt nicht alles,
 * die Küste liegt hinter uns und lädt langsam nach. Das U-Boot liegt vorn beim Gegner, muss zum Schiessen aber auftauchen und hat nur einen
 * engen Hangar an Deck, wie die Boote der fünfziger Jahre.
 */
import type { Spot } from './watch.ts';

export type PadId = 'ship' | 'hangar' | 'coast' | 'sub';
export const PADS: readonly PadId[] = ['ship', 'hangar', 'coast', 'sub'];
export const isPad = (x: unknown): x is PadId => PADS.includes(x as PadId);
export const PAD_NAMES: Record<PadId, string> = { ship: 'Ship', hangar: 'Hangar', coast: 'Coast', sub: 'Sub' };
export const JET_CALL = 'MUSTANG';
export const COAST_CALL = 'RAWHIDE';
export const SUB_CALL = 'SANDSHARK';

/** Aus dieser Entfernung wirft das Flugzeug ab, weiter braucht die Rakete nicht zu kommen */
export const DROP = { far: 1700, near: 700 };
export const JET_PACE = 560;
/** So lange kreist es über dem Ziel, bis der Treibstoff knapp wird */
export const LINGER = 26;
/** Bis nach der Landung das nächste bereitsteht */
export const TURNAROUND = 5;
export const COAST_RELOAD = 9;
/** U-Boot: Auftauchen und Rakete auf die Schiene, so lange bleibt es höchstens oben, Abtauchen; s */
export const RISE = 7;
export const STAY = 20;
export const DIVE = 10;
/** Kommt ein Gegner näher, taucht es sofort; m */
export const SHY = 700;
export const SUB_STOCK = 2;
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
/** U-Boot mit unserer Rakete */
export interface Boat {
  left: number;
  at: Spot;
  /** deep = getaucht und bereit, up = oben, schussbereit */
  state: 'deep' | 'rising' | 'up' | 'diving';
  until: number;
  /** Ziel, für das es auftaucht */
  id: number;
  /** selbstlenkend: schiesst, sobald es oben ist */
  auto: boolean;
  /** warum die geplante Rakete nicht hineinpasst; leer = passt */
  jam: string;
}
export interface Coastal { left: number; at: Spot; reload: number }

/** So weit muss die Rakete von hier aus kommen, wenn sie es vom Schiff aus bis range müsste */
export const needFrom = (pad: PadId, range: number): number =>
  ({ ship: range, hangar: DROP.near, coast: range + 900, sub: Math.max(750, Math.round((range * 0.55) / 50) * 50) } satisfies Record<PadId, number>)[pad];
/** Abstand zum Ziel beim Abwurf; eine Rakete, die nicht einmal so weit kommt, nützt nichts */
export const dropFrom = (reach: number): number => Math.min(DROP.far, reach * 0.8);
