/** Begleitschiffe der grössten Ziele. Ein Treffer bringt sie zum Schweigen, zählt aber nicht als Treffer am Ziel. */
import type { ShipId, TargetId } from './ships.ts';

/** ahead = Meter voraus, side = Meter zum Schützen hin (negativ = dahinter) */
export interface Guard { id: ShipId; ahead: number; side: number }
export const GUARDS: Partial<Record<TargetId, readonly Guard[]>> = {
  cruiser: [{ id: 'patrol', ahead: 210, side: 420 }],
  carrier: [{ id: 'frigate', ahead: 190, side: 640 }, { id: 'corvette', ahead: -330, side: -420 }],
  battleship: [{ id: 'frigate', ahead: 240, side: 560 }, { id: 'frigate', ahead: -260, side: 420 }],
  // liegen am Kai und auf der Reede
  base: [{ id: 'patrol', ahead: -62, side: 66 }, { id: 'corvette', ahead: 205, side: 190 }]
};
/** Ab diesem Anteil Schaden ist es ausser Gefecht */
export const SILENT = 0.3;
/** Coins für ein Begleitschiff: ausser Gefecht oder versenkt */
export const guardPay = (reward: number, sunk: boolean): number => Math.round((reward * (sunk ? 0.4 : 0.12)) / 10) * 10;
