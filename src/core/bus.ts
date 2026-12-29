/** Mehrfachträger: trägt mehrere kleinere Köpfe und lässt sie vor dem Ziel einzeln los. Alles erfunden. */
import type { Design, Section, Trouble } from './design.ts';
import { DROPS, sectionPart, type SectionId, type Stats } from './parts.ts';

/** n Köpfe, losgelassen at Meter vor dem Ziel */
export interface Bus { readonly n: number; readonly at: number }
/** So viel von seiner Spitze steckt in jedem einzelnen Kopf */
const HEAD: Record<number, number> = { 2: 0.62, 3: 0.46 };
/** So weit fliegen zwei Köpfe auseinander, in rad: früh losgelassen heisst breit gestreut */
export const FAN = 0.036;
/** Die anderen Köpfe sind einen Hauch schneller und kommen zuerst an */
export const EAGER = 1.05;
/** Lenkung eines einzelnen Kopfs in Grad je Sekunde */
const TURN = 26;

/** Diese Spitze passt mehrfach darauf: ein Sprengkopf, der fliegt und nicht schwimmt */
export const fitsBus = (id: SectionId): boolean => {
  const p = sectionPart(id);
  return p.kind === 'nose' && !p.space && p.effect !== 'torpedo' && (!!p.damage || !!p.effect);
};
export const releaseOf = (s: Pick<Section, 'drop'>): number => DROPS[(s.drop ?? 0) + 1]!;
/** Trägt vorn mehrere Köpfe? Der Träger gehört direkt hinter die Spitze */
export function busOf(design: Design): Bus | null {
  const [nose, bus] = design;
  if (!nose || !bus || sectionPart(bus.id).kind !== 'bus' || !fitsBus(nose.id)) return null;
  return { n: sectionPart(bus.id).count!, at: releaseOf(bus) };
}
/** Schaden eines Kopfs, und wie viel alle zusammen wiegen, gemessen an einer ganzen Spitze */
export const headDamage = (whole: number, bus: Bus): number => Math.round(whole * HEAD[bus.n]!);
export const headsWeigh = (bus: Bus): number => bus.n * HEAD[bus.n]!;
/** Abstand zwischen zwei Köpfen, wenn sie ankommen, in Metern */
export const spreadOf = (bus: Bus): number => bus.at * Math.sin(FAN);
/** Richtung jedes Kopfs gegen den Kurs des Trägers, in rad, passend zu seinem Platz; der erste fliegt mit der Kamera */
export const headings = (n: number): number[] => (n === 2 ? [-0.5, 0.5] : [0, 1, -1]).map((k) => k * FAN);
/** So fliegt ein Kopf allein: ohne Antrieb, ohne Sucher, er sinkt langsam */
export const headStats = (s: Stats & Trouble): Stats & Trouble & { dart: true } => ({
  speed: 0, range: 0, damage: s.bus ? Math.round(s.damage / s.bus.n) : s.damage, agility: TURN, wobble: 0, soft: s.soft, dart: true,
  ...(s.effect && { effect: s.effect }), ...(s.fuze && { fuze: s.fuze }), ...(s.sneak && { sneak: s.sneak })
});
