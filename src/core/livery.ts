import type { JetTier } from './jets.ts';
import { jetByTier } from './jets.ts';

/** Lackierungen der eigenen Flugzeuge, Bordnummer und Heckkennung. Reine Zier, fliegt nicht anders. */
export type PaintId = 'factory' | 'sea' | 'silver' | 'gull' | 'jungle' | 'arctic' | 'ghost' | 'night';
export interface PaintJob { id: PaintId; name: string; year: number }
export const PAINTS: readonly PaintJob[] = [
  { id: 'factory', name: 'Factory', year: 1944 },
  { id: 'sea', name: 'Sea Blue', year: 1944 },
  { id: 'silver', name: 'Bare Metal', year: 1950 },
  { id: 'gull', name: 'Gull Gray', year: 1956 },
  { id: 'jungle', name: 'Jungle', year: 1961 },
  { id: 'arctic', name: 'Arctic', year: 1961 },
  { id: 'ghost', name: 'Ghost Gray', year: 1983 },
  { id: 'night', name: 'Night', year: 1983 }
];
export const paintById = (id: PaintId): PaintJob => PAINTS.find((p) => p.id === id)!;

export interface Livery { number: string; tail: string }
/** Was auf dem Flugzeug zu sehen ist; kills = Schiffe unter der Kanzel */
export interface JetLook extends Livery { paint: PaintId; kills: number }
export const LIVERY: Livery = { number: '104', tail: 'MF' };
/** mehr Marken passen nicht unter die Kanzel */
export const MOST_KILLS = 24;

export const cleanNumber = (text: string): string => text.replace(/[^0-9]/g, '').slice(0, 3);
export const cleanTail = (text: string): string => text.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);

export type Paints = Partial<Record<JetTier, PaintId>>;
/** Farbe gibt es, sobald das neueste eigene Flugzeug so jung ist */
export const paintOpen = (paint: PaintJob, jets: readonly JetTier[]): boolean => jets.some((t) => jetByTier(t).year >= paint.year);

export function lookOf(save: { paint?: Paints; livery?: Livery; sunk: Readonly<Record<string, number | undefined>> }, tier: JetTier): JetLook {
  const sunk = Object.values(save.sunk).reduce<number>((n, x) => n + (x ?? 0), 0);
  return { ...(save.livery ?? LIVERY), paint: save.paint?.[tier] ?? 'factory', kills: Math.min(MOST_KILLS, sunk) };
}
