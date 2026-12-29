/** Suchkopf: zieht die Rakete sanft zum Ziel. Wer selbst lenkt, hat Vorrang. */
import type { Flight } from './flight.ts';
import type { Stats } from './parts.ts';

/** So weit darf das Ziel neben der Nase liegen, in rad */
export const CONE = 0.62;
export interface Aim { x: number; y: number; z: number; /** Geschwindigkeit des Ziels */ vx: number; vz: number }

/** Lenkung mit Suchkopf; lock = er sieht das Ziel */
export function homing(f: Flight, stats: Pick<Stats, 'seek' | 'lock' | 'agility'>, target: Aim, hand: { x: number; y: number }): { x: number; y: number; lock: boolean } {
  if (!stats.seek || f.phase !== 'burn') return { ...hand, lock: false };
  const dist = Math.hypot(target.x - f.pos.x, target.y - f.pos.y, target.z - f.pos.z);
  if (dist > (stats.lock ?? 0)) return { ...hand, lock: false };
  // Treffpunkt statt jetziger Ort
  const eta = dist / Math.max(60, f.speed);
  const x = target.x + target.vx * eta - f.pos.x;
  const y = target.y + f.fall * eta * 0.5 - f.pos.y;
  const z = target.z + target.vz * eta - f.pos.z;
  let yaw = Math.atan2(-x, -z) - f.yaw;
  yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  const pitch = Math.atan2(y, Math.hypot(x, z)) - f.pitch;
  if (Math.hypot(yaw, pitch) > CONE) return { ...hand, lock: false };
  const max = Math.max(0.05, (stats.agility * Math.PI) / 180);
  const pull = (error: number, own: number) => {
    const auto = Math.max(-1, Math.min(1, (error * 2) / max)) * stats.seek!;
    return own + auto * (1 - Math.min(1, Math.abs(own)));
  };
  return { x: pull(-yaw, hand.x), y: pull(pitch, hand.y), lock: true };
}
