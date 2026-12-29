/**
 * Filmkapsel: Der Aufklärungssatellit wirft seinen Film ab, ein Transportflugzeug schleppt Haken an zwei Stangen und fischt ihn
 * am Fallschirm aus der Luft. Meter, Sekunden. Das Flugzeug fliegt nach −z und sinkt von selbst so schnell wie der Schirm.
 */
export const SPEED = 62;
export const FALL = 7.6;
/** Anlauf je Versuch, Versuche und wie lange die Kehrtwende dauert (der Schirm sinkt weiter) */
export const RUN = 1080;
export const PASSES = 3;
export const TURN = 135;
export const START = 3650;
/** So weit hinter und unter dem Flugzeug schleppen die Haken; Kasten, in den die Schirmspitze gehört */
export const HOOK = { back: 21, low: 3, high: 10.5, half: 4.6 } as const;
/** Mitte des Kastens unter der Flugachse */
export const DROP = (HOOK.low + HOOK.high) / 2;
/** Schirm: Halbmesser und Länge der Leinen samt Kapsel */
export const CANOPY = { r: 4.4, long: 15 } as const;
const SIDE = 27;
const CLIMB = 15;

export type Outcome = 'clean' | 'caught' | 'struck' | 'high' | 'low' | 'wide';
export interface Grab {
  pass: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  /** über dem Sinken des Schirms */
  vy: number;
  /** Schirmspitze */
  cx: number;
  cy: number;
  t: number;
  /** Böen: Versatz im Takt, je Anflug anders */
  phase: number;
  /** null = noch im Anflug */
  out: Outcome | null;
}
const gust = (g: Grab, k: number): number => (0.6 + g.pass * 0.7) * (Math.sin(g.t * 1.3 + g.phase * k) + 0.6 * Math.sin(g.t * 2.9 + g.phase * 3.1 * k));
/** Schirm treibt und pendelt, bei jedem Anflug stärker */
const drift = (g: Grab): number => (g.pass - 1) * 1.1 * Math.cos(g.t * 0.62 + g.phase);

export function newGrab(random: () => number, pass = 1, cy = START): Grab {
  const side = random() < 0.5 ? -1 : 1;
  const x = side * (45 + random() * 60);
  const up = (random() < 0.5 ? -1 : 1) * (18 + random() * 26);
  return { pass, x, y: cy + DROP + up, z: RUN, vx: 0, vy: 0, cx: 0, cy, t: 0, phase: random() * Math.PI * 2, out: null };
}
/** Wie die Schirmspitze neben der Mitte des Hakenkastens liegt: x rechts, y darüber */
export const offOf = (g: Grab): { x: number; y: number } => ({ x: g.cx - g.x, y: g.cy - (g.y - DROP) });

export function stepGrab(g: Grab, steer: { x: number; y: number }, dt: number): void {
  if (g.out) return;
  const before = g.z;
  g.t += dt;
  g.vx += (Math.max(-1, Math.min(1, steer.x)) * SIDE - g.vx) * (1 - Math.exp(-dt / 0.55));
  g.vy += (Math.max(-1, Math.min(1, steer.y)) * CLIMB - g.vy) * (1 - Math.exp(-dt / 0.5));
  g.x += (g.vx + gust(g, 1)) * dt;
  g.y += (g.vy + gust(g, 2) * 0.7 - FALL) * dt;
  g.z -= SPEED * dt;
  g.cx += drift(g) * dt;
  g.cy -= FALL * dt;
  const above = g.y - g.cy;
  const side = Math.abs(g.x - g.cx);
  // zuerst käme das Flugzeug selbst an den Schirm
  if (before > 0 && g.z <= 0 && above < 2.4 && above > -CANOPY.long && side < 8.5) g.out = 'struck';
  else if (g.z <= -HOOK.back) g.out = judge(above, side);
}
function judge(above: number, side: number): Outcome {
  if (side > HOOK.half) return 'wide';
  if (above > HOOK.high) return 'high';
  if (above < HOOK.low) return 'low';
  return side < 1.7 && Math.abs(above - DROP) < 1.9 ? 'clean' : 'caught';
}
export const holds = (out: Outcome | null): boolean => out === 'clean' || out === 'caught';
/** Noch ein Anflug? Nach einem Treffer am Schirm ist er zerrissen und fällt ins Meer. */
export function again(g: Grab, random: () => number): Grab | null {
  if (!g.out || holds(g.out) || g.out === 'struck' || g.pass >= PASSES) return null;
  return newGrab(random, g.pass + 1, g.cy - TURN * FALL);
}
export interface Prize { coins: number; science: number }
/** Trocken gefangen, sauber gefangen oder nass aus dem Meer gefischt */
export const prizeOf = (out: Outcome): Prize =>
  out === 'clean' ? { coins: 1800, science: 40 } : out === 'caught' ? { coins: 1400, science: 30 } : { coins: 300, science: 8 };
