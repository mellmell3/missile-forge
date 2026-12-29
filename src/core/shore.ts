/** Küste der Landziele: eine einzige Höhenfunktion für Bild und Flug. Erfundene Inseln, +z zeigt aufs Meer hinaus, y = 0 ist der Wasserspiegel. */
import type { LandId } from './ships.ts';

export interface Spot { x: number; z: number }
interface Shore {
  /** Höhe der ebenen Bauplätze */
  level: number;
  /** Radius eines Platzes; an jedem Ort kann das Ziel oder eine Attrappe stehen */
  room: number;
  spots: readonly Spot[];
  /** Strandlinie in der Mitte */
  coast: number;
  hills: number;
  seed: number;
  /** Kaimauer: halbe Länge und Kante */
  quay?: { half: number; z: number };
}
export const SHORES: Record<LandId, Shore> = {
  station: { level: 14, room: 40, spots: [{ x: -270, z: -30 }, { x: 10, z: -110 }, { x: 285, z: -50 }], coast: 170, hills: 1, seed: 41 },
  bunker: { level: 20, room: 38, spots: [{ x: -255, z: -90 }, { x: 30, z: -40 }, { x: 290, z: -120 }], coast: 150, hills: 1.35, seed: 87 },
  base: { level: 3.4, room: 60, spots: [{ x: 0, z: 30 }], coast: 130, hills: 0.85, seed: 19, quay: { half: 185, z: 84 } }
};
export const levelOf = (id: LandId): number => SHORES[id].level;
/** Ausdehnung des Netzes */
export const EXTENT = { x: 1060, back: -1120, front: 330 };
const FLOOR = -13;

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const grids = new Map<number, Float32Array>();
/** weiches Rauschen 0…1, wiederholbar */
export function hills(seed: number, x: number, z: number): number {
  let grid = grids.get(seed);
  if (!grid) {
    let s = (seed * 7919) >>> 0;
    grid = new Float32Array(4096).map(() => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    });
    grids.set(seed, grid);
  }
  const [i, j] = [Math.floor(x), Math.floor(z)];
  const [a, b] = [smooth(0, 1, x - i), smooth(0, 1, z - j)];
  const at = (p: number, q: number): number => grid[(q & 63) * 64 + (p & 63)]!;
  return mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b);
}
/** Höhe über dem Meer (darunter negativ) und Abstand zur Strandlinie, landeinwärts positiv */
export function shoreAt(id: LandId, x: number, z: number): { y: number; inland: number } {
  const s = SHORES[id];
  const n = (scale: number, shift: number): number => hills(s.seed, x / scale + shift, z / scale + shift * 0.7);
  const line = s.coast + (hills(s.seed, x / 150 + 5, 2.5) - 0.5) * 110 + (hills(s.seed, x / 46, 11.3) - 0.5) * 30 - smooth(400, 980, Math.abs(x)) * 640;
  const inland = Math.min(line - z, (EXTENT.x - 40 - Math.abs(x)) * 0.8, z - EXTENT.back - 60);
  let y = inland < 0 ? Math.max(FLOOR, inland * 0.12) : Math.min(inland, 24) * 0.075;
  if (inland > 0) {
    y += smooth(18, 80, inland) * (s.level - 1.8);
    y += smooth(30, 120, inland) * ((n(38, 3) - 0.5) * 8 + (n(13, 8) - 0.5) * 2.4) * Math.min(1, s.level / 10);
    const ridge = 1 - Math.abs(n(82, 9) - 0.5) * 2;
    y += smooth(190, 640, inland) * (30 + 110 * n(240, 2)) * (0.55 + 0.45 * ridge) * s.hills;
  }
  for (const p of s.spots) y = mix(y, s.level, smooth(s.room + 62, s.room, Math.hypot(x - p.x, z - p.z)));
  if (s.quay) {
    // aufgeschüttete Hafenfläche, davor ausgebaggert
    const { half, z: edge } = s.quay;
    const wide = smooth(half + 70, half, Math.abs(x));
    y = mix(y, z < edge + 3 ? s.level : FLOOR + 3, wide * smooth(-95, -50, z));
  }
  return { y, inland };
}
export const groundAt = (id: LandId, x: number, z: number): number => shoreAt(id, x, z).y;
