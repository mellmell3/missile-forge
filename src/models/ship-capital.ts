/** Gemeinsames der grossen Schiffe: Spantform, Reihen, das drehende Gitterradar. */
import { mix, smooth, type Builder, type V3 } from './ship-build.ts';
import { STEEL } from './ship-kit.ts';

export const bilge = (mid: number) => (t: number, s: number): number => {
  const n = 1.3 + mid * smooth(0, 0.28, s) * smooth(1, 0.5, s);
  return (1 - (1 - t) ** n) ** (1 / n);
};
export const range = (from: number, to: number, count: number): number[] => Array.from({ length: count }, (_, i) => mix(from, to, i / Math.max(1, count - 1)));
/** Gitterantenne: gewölbtes Feld aus Stäben, dreht um den Ursprung */
export function sail(b: Builder, wide: number, tall: number): void {
  b.paint(0x5b6468, STEEL).cyl([0, -1.6, 0], [0, 0, 0], 0.42, 0.36, 16);
  b.soft(-0.2, -0.3, 0, 1.3, 0.7, 1.5, 0.1, 2);
  const at = (u: number, v: number): V3 => [0.9 - 1.5 * u * u, 0.4 + v * tall, (u * wide) / 2];
  b.paint(0x8c9498, { rough: 0.45, metal: 0.5, wear: 0.3 });
  b.fine(() => {
    for (let i = 0; i <= 6; i++) b.tube(range(-1, 1, 9).map((u) => at(u, i / 6)), i % 6 ? 0.05 : 0.09, 5);
    for (let i = 0; i <= 14; i++) b.tube([at(i / 7 - 1, 0), at(i / 7 - 1, 0.5), at(i / 7 - 1, 1)], i % 7 ? 0.035 : 0.08, 5);
  });
  b.paint(0x5b6468, STEEL);
  for (const z of [-1, 1]) b.cyl([0, 0.1, 0.4 * z], [0.3, 0.6 + tall * 0.4, wide * 0.27 * z], 0.07, 0.06, 6);
  b.cyl([0.2, 0.2, 0], [2.6, 0.7, 0], 0.09, 0.07, 6);
  b.soft(2.6, 0.45, 0, 0.5, 0.6, 0.8, 0.08, 1);
}
