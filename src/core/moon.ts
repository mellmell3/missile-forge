/**
 * Mondsonde: ungebremst auf den Mond, die Kameras voraus. Wer den Einschlagpunkt verschieben will, muss früh zünden:
 * Je tiefer die Sonde ist, desto weniger bringt derselbe Stoss. Kilometer, Sekunden, Winkel in rad.
 */
export const MOON = 1737;
const GM = 4902.8;
/** Resttempo weit weg vom Mond */
const COAST = 1.1;
/** Hier gehen die Kameras an */
export const START = 2400;
/** So lange dauert im Spiel ein Fall auf den e-ten Teil; am Schluss läuft die Zeit echt */
const TAU = 7.5;
/** Stoss: so schnell wandert der Einschlagpunkt im Bild; so lange reicht das Gas */
export const PUSH = 0.036;
export const GAS = 13;

export interface Approach {
  /** Höhe */
  h: number;
  /** Einschlagpunkt neben dem Ziel, x rechts und y oben im Bild */
  x: number;
  y: number;
  /** Düsen −1 … 1, laufen kurz nach */
  jetX: number;
  jetY: number;
  gas: number;
  /** gespielte und echte Sekunden seit dem Einschalten */
  t: number;
  real: number;
  down: boolean;
}
export const speedAt = (h: number): number => Math.sqrt(COAST ** 2 + (2 * GM) / (MOON + h));
/** Zeitraffer in dieser Höhe */
export const warpAt = (h: number): number => Math.max(1, h / (speedAt(h) * TAU));
/** Echte Sekunden bis zum Einschlag */
export function timeLeft(h: number): number {
  let t = 0;
  for (let i = 0, z = h; i < 40; i++, z -= h / 40) t += h / 40 / speedAt(z - h / 80);
  return t;
}

/** Bahn beim Brennschluss: trifft sie den Mond? apo und far in Metern; aided = mit Autopilot genauer. null = vorbei */
export function aimAfter(apo: number, far: number, aided: boolean, random: () => number): { x: number; y: number } | null {
  const off = (apo - far) / far;
  if (!(off > -0.07 && off < 0.25)) return null;
  const wide = (aided ? 170 : 330) + Math.abs(off) * 2200 + random() * 90;
  const way = random() * Math.PI * 2;
  return { x: Math.cos(way) * wide, y: Math.sin(way) * wide * 0.75 };
}
export const newApproach = (at: { x: number; y: number }): Approach => ({ h: START, ...at, jetX: 0, jetY: 0, gas: 1, t: 0, real: 0, down: false });

export function stepApproach(a: Approach, steer: { x: number; y: number }, dt: number): void {
  if (a.down) return;
  const lag = Math.min(1, dt * 9);
  const has = a.gas > 0 ? 1 : 0;
  const size = Math.max(1, Math.hypot(steer.x, steer.y));
  a.jetX += ((steer.x / size) * has - a.jetX) * lag;
  a.jetY += ((steer.y / size) * has - a.jetY) * lag;
  a.gas = Math.max(0, a.gas - (Math.min(1, Math.hypot(steer.x, steer.y)) * dt) / GAS);
  a.x += a.jetX * PUSH * a.h * dt;
  a.y += a.jetY * PUSH * a.h * dt;
  const warp = warpAt(a.h);
  a.t += dt;
  a.real += dt * warp;
  a.h -= speedAt(a.h) * warp * dt;
  if (a.h <= 0) {
    a.h = 0;
    a.down = true;
  }
}
export const missOf = (a: Pick<Approach, 'x' | 'y'>): number => Math.hypot(a.x, a.y);
/** bis hier zählt es als «auf den Punkt», bis da als im Zielgebiet */
export const SPOT = 12;
export const AREA = 80;
/** Fernsehbilder bisher: sechs Kameras, zusammen etwa vier Bilder in der Sekunde */
export const framesOf = (real: number): number => 1 + Math.floor(real * 4.1);

/** Ort im Bild (−1 … 1 über die halbe Höhe) für einen Punkt, der so viele km neben dem Einschlagpunkt liegt; tan = halber Bildwinkel */
export function project(dx: number, dy: number, h: number, tan: number): { x: number; y: number; behind: boolean } {
  const s = Math.hypot(dx, dy);
  if (s < 1e-9) return { x: 0, y: 0, behind: false };
  const angle = Math.min(Math.PI / 2, s / MOON);
  const deep = h + MOON * (1 - Math.cos(angle));
  const r = (MOON * Math.sin(angle)) / deep / tan;
  // hinter dem Horizont
  return { x: (dx / s) * r, y: (dy / s) * r, behind: Math.cos(angle) < MOON / (MOON + h) };
}
