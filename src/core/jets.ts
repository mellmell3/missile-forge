import { balanceOf, lengthOf, type Design } from './design.ts';
import { sectionPart } from './parts.ts';

/** Trägerflugzeuge, erfunden. Je grösser und schwerer die Rakete, desto moderner der Jet. */
export type JetTier = 1 | 2 | 3 | 4;
export interface JetDef {
  tier: JetTier;
  name: string;
  /** Tempo beim Abwurf in m/s */
  speed: number;
}

export const JETS: readonly JetDef[] = [
  { tier: 1, name: 'AT-3 Crow', speed: 85 },
  { tier: 2, name: 'A-24 Buzzard', speed: 105 },
  { tier: 3, name: 'F-31 Falcon', speed: 125 },
  { tier: 4, name: 'F-42 Night Owl', speed: 145 }
];

/** Der Jet, der diese Rakete tragen kann: nach Gewicht, Länge und Dicke der Spitze */
export function jetFor(design: Design): JetDef {
  const { mass } = balanceOf(design);
  const length = lengthOf(design);
  const nose = Math.max(1, ...design.map((s) => sectionPart(s.id).jet ?? 1));
  const weight = mass < 330 ? 1 : mass < 450 ? 2 : mass < 620 ? 3 : 4;
  const long = length < 4.4 ? 1 : length < 5 ? 2 : 3;
  return JETS[Math.max(nose, weight, long) - 1]!;
}
