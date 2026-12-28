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

/** Maus: Abstand von der Bildmitte */
export function fromMouse(x: number, y: number, width: number, height: number): Steer {
  const r = Math.min(width, height) * 0.42;
  const s = fromDrag(x - width / 2, y - height / 2, r);
  return Math.hypot(s.x, s.y) < 0.01 ? { x: 0, y: 0 } : s;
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
