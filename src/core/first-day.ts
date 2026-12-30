/** Der erste Tag: was die Werkbank schon zeigt und welche drei Handgriffe zum ersten Flug führen. */
import { STARTER, stagesOf, type Design } from './design.ts';
import { partById, type PartId } from './parts.ts';
import { techOf } from './research.ts';
import type { Save } from './save.ts';

/** hat schon getroffen: ein Ziel zerstört oder eine Wache bestanden */
export const blooded = (save: Pick<Save, 'sunk' | 'marks'>): boolean => Object.keys(save.sunk).length + Object.keys(save.marks).length > 0;

export interface BenchTools {
  /** Symmetrie, Raster, Schwerpunkt, Rat und die Regale für Stufen und Baugruppen */
  basics: boolean;
  tunnel: boolean;
  /** Stufen und Zündfolge */
  stages: boolean;
  hotfire: boolean;
}
/** Werkzeuge kommen, wenn man sie braucht oder ihr Fach erforscht hat */
export function benchTools(save: Pick<Save, 'sunk' | 'marks' | 'era' | 'tech' | 'owned'>, design: Design): BenchTools {
  // wer Teile aus einem Fach gekauft hat, kennt es auch
  const bought = save.owned.filter((id) => partById(id)!.price > 0 && !partById(id)!.space).map((id) => techOf(id)).filter((t) => t.cost > 0);
  const basics = blooded(save) || save.era > 0 || bought.length > 0;
  const studied = (letter: string) => save.tech.some((id) => id[0] === letter) || bought.some((t) => t.id[0] === letter && Number.isFinite(t.cost));
  const stages = studied('s') || stagesOf(design).length > 1;
  return { basics, tunnel: basics && (save.era > 0 || studied('f')), stages, hotfire: stages || studied('e') };
}

/** dieses Teil steckt man zuerst an: gehört einem schon, passt immer noch unter das erste Flugzeug und bringt Reichweite */
export const FIRST_PART: PartId = 'body-6';
export type GuideStep = 'part' | 'line' | 'launch';
export const GUIDE: Record<GuideStep, { n: number; text: string; why: string }> = {
  part: { n: 1, text: 'Drag the Tank XS onto the missile', why: 'More fuel, more range' },
  line: { n: 2, text: 'Go to the flight line', why: 'Pick a target there' },
  launch: { n: 3, text: 'Launch', why: 'Then steer it onto the ship' }
};
/** nächster Handgriff, abgelesen am Zustand; null = der Führer schweigt */
export function guideStep(save: Pick<Save, 'guided' | 'design'>, bay: 'build' | 'line'): GuideStep | null {
  if (save.guided) return null;
  if (bay === 'line') return 'launch';
  return JSON.stringify(save.design) === JSON.stringify(STARTER) ? 'part' : 'line';
}
