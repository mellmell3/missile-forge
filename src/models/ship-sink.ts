/** Bewegung der beiden Schiffshälften beim Sinken. Reine Rechnung, ohne three. */
import type { Box } from '../core/flight.ts';

export interface HalfPlan {
  /** 1 = Vorschiff, -1 = Heck */
  dir: 1 | -1;
  /** Schwerpunkt der Hälfte (x) */
  pivot: number;
  /** Sekunden bis ganz unter Wasser */
  time: number;
  pitch: number;
  roll: number;
  yaw: number;
  /** Auseinandertreiben in Metern */
  drift: number;
  /** Höhe des Bauwerks an der Bruchstelle: so viel mehr Abstand braucht es beim Kippen */
  tall: number;
  /** Ruck der Explosion: gebrochenes Ende hebt sich (rad) */
  jolt: number;
  /** Endlage unter der Oberfläche */
  depth: number;
  /** Takt des Auf und Ab in rad/s, Weite in Metern */
  beat: number;
  bob: number;
}
export interface HalfPose { x: number; y: number; z: number; pitch: number; roll: number; yaw: number }

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const soft = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * t * (t * (6 * t - 15) + 10);
};

/** Höchster Punkt der gedrehten Kästen, gemessen vom Schwerpunkt aus */
function highest(boxes: readonly Box[], pivot: number, pitch: number, roll: number): number {
  const [sp, cp, sr, cr] = [Math.sin(pitch), Math.cos(pitch), Math.sin(roll), Math.cos(roll)];
  let top = -Infinity;
  for (const b of boxes) {
    for (let i = 0; i < 8; i++) {
      const x = (i & 1 ? b.max[0] : b.min[0]) - pivot;
      const y = i & 2 ? b.max[1] : b.min[1];
      const z = i & 4 ? b.max[2] : b.min[2];
      top = Math.max(top, sp * x + cp * (cr * y - sr * z));
    }
  }
  return top;
}

/** Alles, was tiefer liegt als das tiefste Wellental */
export const BELOW = 2.4;

export function planHalf(dir: 1 | -1, cut: number, length: number, boxes: readonly Box[], tall: number, time: number, bias: number): HalfPlan {
  const end = (dir * length) / 2;
  const size = Math.abs(end - cut);
  const share = size / length;
  // das kürzere Stück stellt sich steiler auf
  const pitch = dir * (1.2 - share * 0.9) * (length > 60 ? 0.95 : 1);
  const roll = bias * (length > 60 ? 0.38 : 0.6) * (dir > 0 ? 1 : -0.75);
  const own: Box[] = [];
  for (const b of boxes) {
    const lo = dir > 0 ? Math.max(b.min[0], cut) : b.min[0];
    const hi = dir > 0 ? b.max[0] : Math.min(b.max[0], cut);
    if (hi > lo) own.push({ min: [lo, b.min[1], b.min[2]], max: [hi, b.max[1], b.max[2]] });
  }
  const pivot = cut + dir * size * 0.46;
  return {
    dir, pivot, time: time * (share > 0.5 ? 1 : 0.9),
    pitch, roll, // Bruchflächen drehen sich zur Einschlagseite
    yaw: bias * dir * (length > 60 ? 0.3 : 0.45),
    drift: 0.7 + length * 0.055, tall,
    jolt: length > 60 ? 0.055 : length > 20 ? 0.13 : 0.24,
    depth: highest(own, pivot, pitch, roll) + BELOW,
    beat: 5.2 / Math.sqrt(length / 7), bob: 0.12 + length * 0.006
  };
}

/** Lage der Hälfte t Sekunden nach dem Bruch */
export function poseHalf(p: HalfPlan, t: number, out: HalfPose): HalfPose {
  const f = Math.max(0, t) / p.time;
  const calm = Math.exp(-t / (p.time * 0.28));
  const beat = 0.3 + p.time * 0.06;
  const kick = (t / beat) * Math.exp(1 - t / beat);
  // läuft voll: erst träge, dann immer schneller
  const flood = clamp01((f - 0.04) / 0.96);
  const sinkTo = 0.05 * soft(0, 0.35, f) + 0.95 * flood ** 3.1;
  const lean = soft(0, 0.96, f);
  out.pitch = p.pitch * lean - p.dir * p.jolt * kick + p.dir * p.jolt * 0.5 * Math.sin(p.beat * t) * calm;
  out.roll = p.roll * soft(0.05, 1, f) + p.roll * 0.18 * Math.sin(p.beat * 0.8 * t) * calm;
  out.yaw = p.yaw * soft(-0.12, 0.75, f);
  out.x = p.dir * (p.drift * (1 - Math.exp(-t / (p.time * 0.2))) + p.tall * Math.abs(Math.sin(p.pitch * lean)) * 0.62);
  out.y = -p.depth * sinkTo + p.bob * Math.sin(p.beat * t + 0.6) * calm * (1 - flood) + p.bob * kick * 0.8;
  out.z = Math.sign(p.roll) * p.drift * 0.25 * soft(0, 1, f);
  if (f >= 1) out.y -= (f - 1) * p.time * 4;
  return out;
}

/** Sekunden vom Bruch bis ganz weg: 4 s Schlauchboot … 13 s Fregatte */
export const sinkTime = (length: number): number => 4 + 9 * Math.min(1, Math.max(0, (length - 7) / 135)) ** 0.55;
