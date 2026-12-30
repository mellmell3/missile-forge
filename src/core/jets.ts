import { balanceOf, overall, piecesIn, type Design } from './design.ts';
import { partById } from './parts.ts';

/** Trägerflugzeuge nach echten Vorbildern der US Navy, die Zahlen sind Spielwerte. Ein neueres trägt schwerere und längere Raketen und ist schneller. */
export type JetTier = 0 | 1 | 2 | 3 | 4 | 5;
export interface JetDef {
  tier: JetTier;
  name: string;
  /** Baujahr */
  year: number;
  /** Tempo beim Abwurf in m/s */
  speed: number;
  /** trägt höchstens: Gewicht in kg, Länge in m, Klasse der Spitze */
  carry: { mass: number; length: number; nose: number };
  /** Aufhängungen: so viele Raketen auf einmal */
  rails: 1 | 2 | 4;
  /** im tiefen Anflug: Schaden mal so viel, Tarnung 0…1 */
  soft: number;
  sneak?: number;
}

export const JETS: readonly JetDef[] = [
  { tier: 0, name: 'TBF Avenger', year: 1944, speed: 85, carry: { mass: 330, length: 4.4, nose: 1 }, rails: 1, soft: 3 },
  { tier: 1, name: 'F9F Panther', year: 1950, speed: 95, carry: { mass: 390, length: 5, nose: 2 }, rails: 2, soft: 3 },
  { tier: 2, name: 'A-4 Skyhawk', year: 1956, speed: 105, carry: { mass: 500, length: 5.8, nose: 2 }, rails: 4, soft: 1.7 },
  { tier: 3, name: 'F-4 Phantom II', year: 1961, speed: 125, carry: { mass: 760, length: 6.7, nose: 3 }, rails: 2, soft: 2.5 },
  { tier: 4, name: 'F/A-18 Hornet', year: 1983, speed: 145, carry: { mass: Infinity, length: Infinity, nose: 4 }, rails: 4, soft: 2.4, sneak: 0.2 },
  { tier: 5, name: 'F-35C Lightning II', year: 2019, speed: 155, carry: { mass: Infinity, length: Infinity, nose: 4 }, rails: 2, soft: 2.2, sneak: 0.6 }
];
export const ALL_JETS: readonly JetTier[] = JETS.map((j) => j.tier);
export const jetByTier = (tier: JetTier): JetDef => JETS.find((j) => j.tier === tier)!;

/** Warum dieses Flugzeug die Rakete nicht tragen kann; null = geht */
export function tooMuch(jet: JetDef, design: Design): 'heavy' | 'long' | 'wide' | null {
  const { carry } = jet;
  if (Math.max(1, ...piecesIn(design).map(({ id }) => { const p = partById(id)!; return ('jet' in p && p.jet) || 1; })) > carry.nose) return 'wide';
  if (balanceOf(design).mass > carry.mass) return 'heavy';
  return overall(design) > carry.length ? 'long' : null;
}
/** Das älteste Flugzeug, das diese Rakete tragen kann */
export const jetNeeded = (design: Design): JetDef => JETS.find((j) => !tooMuch(j, design)) ?? JETS.at(-1)!;
/** Das gewählte Flugzeug fliegt, sonst das neueste vorhandene, ob es sie tragen kann oder nicht */
export const jetFor = (tiers: readonly JetTier[], wanted?: JetTier): JetDef => JETS.find((j) => j.tier === wanted && tiers.includes(j.tier)) ?? JETS.filter((j) => tiers.includes(j.tier)).at(-1) ?? JETS[0]!;
