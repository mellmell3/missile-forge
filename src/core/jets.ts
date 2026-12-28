import type { PartId } from './parts.ts';

/** Trägerflugzeuge, erfunden. Je grösser die Raketenteile, desto moderner der Jet. */
export type JetTier = 1 | 2 | 3 | 4;
export interface JetDef {
  tier: JetTier;
  name: string;
  /** Tempo beim Abwurf in m/s */
  speed: number;
}

export const JETS: readonly JetDef[] = [
  { tier: 1, name: 'Krähe', speed: 85 },
  { tier: 2, name: 'Bussard', speed: 105 },
  { tier: 3, name: 'Falke', speed: 125 },
  { tier: 4, name: 'Eule', speed: 145 }
];

/** Ab diesem Teil braucht es mindestens diesen Jet. */
const NEEDS: Partial<Record<PartId, JetTier>> = {
  'nose-2': 2, 'body-2': 2, 'nose-3': 3, 'body-3': 3, 'nose-4': 4
};

/** Der Jet, den diese Teile brauchen: für die montierten der Träger, für alle gekauften der beste bisher */
export function jetFor(parts: readonly PartId[]): JetDef {
  const tier = parts.reduce<number>((best, id) => Math.max(best, NEEDS[id] ?? 1), 1);
  return JETS[tier - 1]!;
}
