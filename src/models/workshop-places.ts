/** Werkstatt: wo jedes Teil liegt, auch lose und auseinandergezogen, und sein Umriss */
import { type Object3D, Vector3 } from 'three';
import type { Module, Stray } from '../contracts.ts';
import { type Design, type Fin, layout, lengthOf, type Section, type Spot } from '../core/design.ts';
import { angleOf, finPart, isFin, type PartId, ringOf, type SectionId, sectionOf, sectionPart, type Trim } from '../core/parts.ts';
import { rackLength, stackOf } from '../core/racks.ts';
import { type createCaps, neighbor } from './missiles.ts';
import { PI } from './workshop-room.ts';
import { clamp, eachVertex } from './workshop-thumbs.ts';

// ───────────────────────────── Werkstatt ─────────────────────────────

/** Äusserste Punkte eines Teils, für die der Bildausschnitt gerechnet wird (Raum des Teils, einmal je Teil) */
type Item = { readonly id: PartId } & Trim;
export const long = (item: Item): number => sectionOf(item as Item & { id: SectionId }).length;
/** Länge eines Stücks; ein Kranz zählt wie ein kurzes Teil */
export const longOf = (what: Stray['what']): number => (Array.isArray(what) ? lengthOf(what as Design) : 0.5);
const outlines = new Map<string, Float32Array>();
export function outline(item: Item, group: Object3D): Float32Array {
  const { id } = item;
  const key = `${id}/${item.size ?? 0}`;
  const known = outlines.get(key);
  if (known) return known;
  const slices = 7;
  const sectors = 16;
  const [z0, z1] = isFin(id) ? [-finPart(id).reach[0], finPart(id).reach[1]] : [0, long(item)];
  const best = new Float32Array(slices * sectors * 4).fill(-1);
  group.updateWorldMatrix(true, true);
  const root = group.matrixWorld.clone().invert();
  eachVertex(group, (p) => {
    p.applyMatrix4(root);
    const s = clamp(Math.floor(((p.z - z0) / (z1 - z0)) * slices), 0, slices - 1);
    const a = Math.floor(((Math.atan2(p.y, p.x) + PI) / (2 * PI)) * sectors) % sectors;
    const r = Math.hypot(p.x, p.y);
    const at = (s * sectors + a) * 4;
    if (r <= best[at]!) return;
    best.set([r, p.x, p.y, p.z], at);
  });
  const out: number[] = [];
  for (let i = 0; i < best.length; i += 4) if (best[i]! >= 0) out.push(best[i + 1]!, best[i + 2]!, best[i + 3]!);
  const points = new Float32Array(out);
  outlines.set(key, points);
  return points;
}
/** Zwei sortierte Reihen paaren, ohne die Reihenfolge zu kreuzen; kürzester Weg gewinnt */
export function pairUp(a: readonly number[], b: readonly number[]): [number, number][] {
  if (a.length > b.length) return pairUp(b, a).map(([i, k]) => [k, i]);
  const memo = new Map<string, { cost: number; pairs: [number, number][] }>();
  const best = (i: number, k: number): { cost: number; pairs: [number, number][] } => {
    if (i === a.length) return { cost: 0, pairs: [] };
    const key = `${i},${k}`;
    const known = memo.get(key);
    if (known) return known;
    const next = best(i + 1, k + 1);
    let out = { cost: Math.abs(a[i]! - b[k]!) + next.cost, pairs: [[i, k] as [number, number], ...next.pairs] };
    if (b.length - k > a.length - i) {
      const skip = best(i, k + 1);
      if (skip.cost < out.cost) out = skip;
    }
    memo.set(key, out);
    return out;
  };
  return best(0, 0).pairs;
}
/** Ein Teil im Bild; Ort im Raum der Rakete (z = 0 am Ständer), federt zum Ziel */
export interface View {
  item: Item;
  /** Anpassungen, mit denen das Modell gebaut ist */
  look: string;
  module: Module;
  /** Teil im Bauplan, null = hängt am Zeiger oder schwebt lose daneben */
  spot: Spot | null;
  /** schwebt lose: Teil n von diesem Stück */
  lie: Stray | null;
  n: number;
  /** gekippt um die Querachse, im Bogenmass; geht an der Rakete auf 0 */
  lean: number;
  at: Vector3;
  goal: Vector3;
  speed: Vector3;
  /** Drehung um die Längsachse; copy = die wievielte rundherum, nur an Seitenträgern */
  roll: number;
  copy: number;
  /** vorderstes oder hinterstes Teil: Man sähe hinein */
  open: boolean;
  /** Flossen fliegen von aussen ein: 0.6 → 0 */
  spread: number;
  /** Platten an den offenen Enden, solange alles auseinandergezogen ist */
  caps?: ReturnType<typeof createCaps> | undefined;
}
/** Lücke zwischen auseinandergezogenen Teilen in m */
export const APART = 0.3;
export interface Place {
  item: Item;
  spot: Spot | null;
  z: number;
  /** Teil davor, für die Verkleidung am Trennring */
  behind?: SectionId | undefined;
  /** am Seitenstapel: Winkel, und die wievielte Kopie */
  angle?: number;
  copy?: number;
  open?: boolean;
  lie?: Stray;
  n?: number;
}
export const isOpen = (list: readonly Section[], i: number): boolean =>
  !sectionPart(list[i]!.id).space && ((i === 0 && sectionPart(list[i]!.id).kind !== 'nose') || (i === list.length - 1 && (sectionPart(list[i]!.id).kind !== 'engine' || !!list[i]!.flip)));
/** Stück, das nicht an der Rakete ist, um seine Mitte */
export function apiece(what: readonly Section[] | Item): Place[] {
  const out: Place[] = [];
  if (Array.isArray(what)) {
    const design = what as Design;
    const part = layout(design);
    const mid = part.length / 2;
    design.forEach((s, i) => out.push({ item: s, spot: null, z: part.starts[i]! - mid, behind: neighbor(design, i), open: isOpen(design, i) }));
    for (const f of part.fins) out.push({ item: f.item, spot: null, z: f.z - mid }, ...besides(f.item, null, f.z - mid));
  } else out.push({ item: what as Item, spot: null, z: 0 }, ...besides(what as Fin, null, 0));
  return out;
}
/** Teile an einem Seitenträger bei z, einmal je Kopie */
export function besides(arm: Fin, spot: Spot | null, z: number): Place[] {
  const stack = stackOf(arm);
  const n = ringOf(arm);
  let at = z - rackLength(stack) / 2;
  return stack.flatMap((item, sub) => {
    const front = at;
    at += sectionOf(item).length;
    return Array.from({ length: n }, (_, copy): Place => ({ item, spot: spot && { ...spot, sub }, z: front, angle: angleOf(arm) + (copy / n) * 2 * PI, copy, open: isOpen(stack, sub) }));
  });
}
