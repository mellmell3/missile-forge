/** Eingaben in Ruderausschläge umrechnen (ohne Browser, darum testbar) */
export interface Steer { x: number; y: number }

const clamp1 = (v: number) => Math.min(1, Math.max(-1, v));
/** fein in der Mitte, voll am Rand */
export const curve = (v: number): number => Math.sign(v) * Math.pow(Math.min(1, Math.abs(v)), 1.45);

/** Finger: Weg seit dem Aufsetzen in Pixeln, y nach unten */
export function fromDrag(dx: number, dy: number, radius: number): Steer {
  const len = Math.hypot(dx, dy);
  const k = len > radius ? 1 / len : 1 / radius;
  return { x: curve(dx * k), y: curve(-dy * k) };
}

/** Eine Achse der Tasten: Richtung, Haltedauer und geglätteter Ausschlag */
export interface KeyAxis { way: number; held: number; out: number }
export const keyAxis = (): KeyAxis => ({ way: 0, held: 0, out: 0 });
/**
 * Tasten: beim Antippen fein, beim Halten voll. held = Sekunden, seit die Richtung gedrückt ist.
 * Werte aus einer Simulation mit Reaktionszeit; steiler wird es bei kleinen Booten ungenau.
 */
export const fromKey = (held: number): number => Math.min(1, 0.35 + Math.max(0, held) * 0.5);
export function stepKey(a: KeyAxis, sum: number, dt: number): number {
  const way = Math.sign(sum);
  a.held = way === a.way ? a.held + dt : 0;
  a.way = way;
  a.out += (way * fromKey(a.held) - a.out) * (1 - Math.exp(-dt / 0.04));
  return a.out;
}

const RAD = Math.PI / 180;
/** Lage des Handys: roll = rechts tiefer, pitch = Oberkante zu dir, in rad (angle = Drehung des Bildschirms) */
export function attitude(beta: number, gamma: number, angle: number): { roll: number; pitch: number } {
  const b = beta * RAD;
  const g = gamma * RAD;
  const a = angle * RAD;
  const up = [-Math.cos(b) * Math.sin(g), Math.sin(b), Math.cos(b) * Math.cos(g)] as const;
  const right = Math.cos(a) * up[0] - Math.sin(a) * up[1];
  const top = Math.sin(a) * up[0] + Math.cos(a) * up[1];
  return { roll: Math.asin(clamp1(-right)), pitch: Math.atan2(top, up[2]) };
}

export function fromTilt(now: { roll: number; pitch: number }, zero: { roll: number; pitch: number }): Steer {
  let dp = now.pitch - zero.pitch;
  if (dp > Math.PI) dp -= 2 * Math.PI;
  if (dp < -Math.PI) dp += 2 * Math.PI;
  return { x: curve(clamp1((now.roll - zero.roll) / (24 * RAD))), y: curve(clamp1(dp / (20 * RAD))) };
}
