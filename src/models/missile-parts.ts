/** Raketen: alle Formen in einem Verzeichnis, samt Trägerraketen, Satellit und Beute */
import { BufferGeometry, Matrix4 } from 'three';
import { angleOf, type FinId, isFin, type PartId, ringOf, type SectionId, sectionOf, spanOf, type Trim } from '../core/parts.ts';
import { cargoShapes } from './cargo.ts';
import { BODY, lattice } from './missile-body.ts';
import { ENGINE, FLAMES, SWIVEL } from './missile-engine.ts';
import { type FinPlan, FINS, strapOn } from './missile-fins.ts';
import {
  type Along, Builder, curve, DARK_IRON, geometries, GLASS, heat, hoop, IRON, JOINT_IN, jointOut, lengthOf, paint, R, rod, SOOT, STEEL, strut, studs,
  tone, VOID
} from './missile-kit.ts';
import { NOSE } from './missile-nose.ts';
import { rocketShapes } from './rockets.ts';
import { spoilShapes } from './spoils.ts';

// Trägerraketen
const TOOLS = { R, paint, tone, curve, hoop, studs, strut, rod, heat, strapOn, lattice, JOINT_IN, jointOut, STEEL, IRON, DARK_IRON, VOID, SOOT, GLASS };
export type Tools = typeof TOOLS;
export const SPACE = rocketShapes(TOOLS);
Object.assign(NOSE, SPACE.nose);
Object.assign(BODY, SPACE.body);
Object.assign(ENGINE, SPACE.engine);
// eigener Satellit
export const CARGO = cargoShapes(TOOLS);
Object.assign(NOSE, CARGO.nose);
Object.assign(BODY, CARGO.body);
// Beute
const SPOILS = spoilShapes(TOOLS, lengthOf);
Object.assign(NOSE, SPOILS.nose);
Object.assign(BODY, SPOILS.body);
Object.assign(ENGINE, SPOILS.engine);
export const RINGS_OF: Record<FinId, FinPlan> = { ...FINS, ...SPACE.fins, ...SPOILS.fins, ...CARGO.fins };
// ───────────────────────────── Zusammenbau ─────────────────────────────

/** Winkel rundherum */
export const anglesOf = (id: FinId, trim: Trim): number[] => {
  const n = ringOf({ id, ...trim });
  const a = angleOf({ id, ...trim });
  return Array.from({ length: n }, (_, i) => a + (i / n) * 2 * Math.PI);
};
/** ausziehbares Rohr von 0 bis 1 entlang +Y */
export const LEG_STRUT = (b: Builder): void => {
  b.at(new Matrix4().makeRotationX(-Math.PI / 2), () => b.turn([paint(0x8d918c, 0.5, 0.35), [0, 0], [0.017, 0], [0.017, 0.52], STEEL, [0.012, 0.525], [0.012, 1], [0, 1]], 14, 0.001));
};
export function shape(id: SectionId, trim: Trim): (b: Builder) => void {
  const body = BODY[id];
  if (!body) return (NOSE[id] ?? ENGINE[id])!;
  const { length } = sectionOf({ id, ...trim });
  const k = length / lengthOf(id);
  return (b) => body(b, length, (z) => z * k);
}
/** Nur die Form eines Teils, ohne Material: für Prüfungen */
export function partShapes(id: PartId, trim: Trim = {}): BufferGeometry[] {
  const make = (draw: (b: Builder) => void) => {
    const b = new Builder(trim);
    draw(b);
    return b.build();
  };
  if (!isFin(id)) return [shape(id, trim), ...(id === 'engine-5' ? [SWIVEL] : [])].map(make);
  const plan = RINGS_OF[id];
  const y: Along = (m) => R + m * spanOf(trim.size);
  const [first = 0] = anglesOf(id, trim);
  const out: BufferGeometry[] = [];
  if (plan.fixed) out.push(make((b) => plan.fixed!(b, y, (draw) => b.around(ringOf({ id, ...trim }), first, draw))));
  if (plan.blade) out.push(make((b) => plan.blade!(b, y)));
  return out;
}
export const shapesKept = (): number => geometries.size;
export const hasFlame = (id: PartId): boolean => id in FLAMES;
