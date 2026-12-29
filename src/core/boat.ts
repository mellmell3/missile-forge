/** Der Hangar an Deck des U-Boots: ein enges Rohr. Was nicht hineinpasst, bleibt an Land. */
import { overall, piecesIn, type Design } from './design.ts';
import { finPart, isFin, type FinId } from './parts.ts';

/** innere Länge in m */
export const BERTH = 5.5;
/** Flossen und Flügel, die schmal genug sind oder sich falten */
const SLIM: readonly FinId[] = ['fin-1', 'fin-3', 'fin-4', 'fin-5', 'wing-1', 'wing-4', 'wing-5', 'brake-1', 'rcs-1', 'spin-1', 'boost-3', 'line-1', 'strut-1'];
export type Misfit = 'long' | 'stacks' | 'wide';
export const MISFIT: Record<Misfit, string> = { long: 'Too long for the boat', stacks: 'No room for side stacks', wide: 'Wings too wide' };
/** Warum diese Rakete nicht ins Boot passt; null = passt */
export function misfit(design: Design): Misfit | null {
  if (overall(design) > BERTH) return 'long';
  const fins = piecesIn(design).map((p) => p.id).filter((id): id is FinId => isFin(id));
  if (fins.some((id) => ['arm', 'boost', 'pod'].includes(finPart(id).kind) && !SLIM.includes(id))) return 'stacks';
  return fins.some((id) => !SLIM.includes(id)) ? 'wide' : null;
}
