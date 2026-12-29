/** Rückkehr der ersten Stufe: fällt mit dem Heck voran, bremst mit dem eigenen Triebwerk und setzt auf Beinen auf. x = seitlich, y = Höhe der Füsse über dem Platz. */
import { layout, stagesOf, type Design, type Issue } from './design.ts';
import { finPart, partById, ringOf, sectionOf, sectionPart } from './parts.ts';
import type { SiteId } from './sites.ts';

const G = 9.80665;
/** so schnell fällt sie ohne Schub in dichter Luft */
export const FALL = 185;
/** Drosseln geht nur bis hierher */
export const LEAST = 0.3;
const TILT = { lit: 0.27, free: 0.17 };
/** Seitenkraft der Luft beim schrägen Fallen, m/s² je rad bei vollem Tempo; im eigenen Strahl bleibt davon fast nichts */
const LIFT = 52;
/** hier klappen die Beine aus */
export const LEGS_AT = 260;
/** Landeplatz: halbes Mass; dot = der Punkt in der Mitte */
export const PAD = { half: 26, dot: 7 };
/** Mitte des Platzes neben dem Startplatz, y = Höhe der Fläche über dem Meer (ohne den Hub der Plattform) */
export const LANDING: Record<SiteId, { x: number; y: number; z: number; land: boolean }> = {
  cape: { x: -150, y: 3.6, z: 250, land: true },
  west: { x: -150, y: 3.6, z: 250, land: true },
  sea: { x: -40, y: 6.4, z: 250, land: false }
};

/** push = Beschleunigung bei vollem Schub in m/s², burn = so viele Sekunden reicht der Treibstoff dafür */
export interface Booster { push: number; burn: number; /** Beine zu weit oben: Sie steht auf dem Triebwerk */ short?: true }
/** dot = genau auf den Punkt, pad = auf dem Platz, rough = hart, Beine verbogen, beside = heil daneben, tipped = umgefallen, hard = zerschellt, sea = im Wasser */
export type Touch = 'dot' | 'pad' | 'rough' | 'beside' | 'tipped' | 'hard' | 'sea';
export interface Homing {
  t: number; x: number; y: number; vx: number; vy: number;
  /** Neigung in rad: positiv = Spitze nach rechts */
  lean: number;
  gas: number; lit: boolean; burn: number;
  /** 0 = angelegt … 1 = ausgeklappt */
  legs: number;
  out: Touch | null;
  /** Sinktempo beim Aufsetzen */
  hit: number;
}
/** Wer steht noch? */
export const stands = (t: Touch): boolean => t === 'dot' || t === 'pad' || t === 'rough' || t === 'beside';

/** so weit unter ihrem Ansatz stehen die ausgeklappten Füsse, im Massstab des Bauplans */
export const LEG_DOWN = 0.7;
/** Füsse höher als die Düse */
const tooHigh = (d: Design): boolean => {
  const { fins, length } = layout(d);
  return !fins.some((f) => finPart(f.id).kind === 'leg' && f.z + LEG_DOWN > length - 0.06);
};
const legged = (d: Design, from: number, to: number): boolean => d.slice(from, to + 1).some((s) => s.fins.some((f) => finPart(f.id).kind === 'leg'));
/** erste Stufe, die allein zurückkommen kann, ohne was seitlich hängt. null = keine Beine, oder sie taugt nicht dazu */
export function homingOf(d: Design): { plan: Design; booster: Booster; price: number } | null {
  const stages = stagesOf(d);
  const last = stages.at(-1);
  if (!last || stages.length < 2 || !legged(d, last.from, last.to)) return null;
  const mine = d.slice(last.from, last.to + 1);
  const motor = sectionPart(mine.at(-1)!.id);
  if (motor.kind !== 'engine' || motor.solid || !motor.thrust || mine.at(-1)!.flip) return null;
  // Zusatzraketen und Seitenstapel sind längst weg
  const plan = mine.map((s) => ({ ...s, fins: s.fins.filter((f) => !['boost', 'arm', 'line', 'strut', 'pod'].includes(finPart(f.id).kind)) }));
  const mass = plan.reduce((m, s) => m + sectionOf(s).mass + s.fins.reduce((n, f) => n + finPart(f.id).mass, 0), 0);
  const price = plan.reduce((m, s) => m + partById(s.id)!.price + s.fins.reduce((n, f) => n + finPart(f.id).price, 0), 0);
  // ein starkes Triebwerk zündet nur so viele Kammern, wie es braucht
  return { plan, price, booster: { ...(tooHigh(plan) && { short: true as const }), push: Math.min(30, Math.max(19, motor.thrust.sea / (mass * 1.15))), burn: 34 } };
}
/** Rat dazu auf der Werkbank */
export function legAdvice(d: Design): Issue[] {
  const stages = stagesOf(d);
  const last = stages.at(-1);
  const out: Issue[] = [];
  d.forEach((s, section) => s.fins.forEach((f, fin) => {
    if (finPart(f.id).kind !== 'leg') return;
    const put = (text: string) => out.push({ level: 'warn', spot: { section, fin }, text });
    if (section < last!.from) return put('Legs belong on the first stage');
    if (stages.length < 2) return put('Only a stage that drops can come back');
    const motor = sectionPart(d[last!.to]!.id);
    if (motor.kind === 'engine' && motor.solid) put('A solid stage cannot land');
    else if (tooHigh(d)) put('Legs too high up, they end above the engine');
    else if (ringOf(f) < 3) put('It takes three legs to stand');
  }));
  return out;
}

export function newHoming(random: () => number): Homing {
  const side = random() < 0.5 ? -1 : 1;
  return { t: 0, x: side * (90 + random() * 130), y: 2250, vx: -side * random() * 9, vy: -178, lean: 0, gas: 0.8, lit: false, burn: 0, legs: 0, out: null, hit: 0 };
}
/** so hoch muss sie spätestens zünden, wenn sie mit diesem Schub bremst */
export function stopping(h: Homing, b: Booster, gas = 1): number {
  // die Luft hilft am Anfang mit
  let [y, v] = [0, -h.vy];
  while (v > 0 && y < 6000) {
    v -= (b.push * gas - G + G * (v / FALL) ** 2) * 0.05;
    y += Math.max(0, v) * 0.05;
  }
  return y;
}
/** steer −1…1 = dorthin soll sie, gas −1…1 = Hebel ziehen oder schieben */
export function stepHoming(h: Homing, b: Booster, steer: number, gas: number, dt: number, land = true): void {
  if (h.out) return;
  h.t += dt;
  h.gas = Math.min(1, Math.max(LEAST, h.gas + gas * dt * 0.85));
  if (h.lit && h.burn >= b.burn) h.lit = false;
  // ohne Schub wirkt die Luft: Dann muss sie sich nach der anderen Seite neigen
  const want = h.lit ? steer * TILT.lit : -steer * TILT.free;
  h.lean += (want - h.lean) * (1 - Math.exp(-dt / 0.4));
  const speed = Math.hypot(h.vx, h.vy);
  const thick = (speed / FALL) ** 2;
  let ax = -(G * thick * h.vx) / Math.max(1, speed) - h.vx * 0.05 - Math.sin(h.lean) * LIFT * thick * (h.lit ? 0.12 : 1);
  let ay = -G - (G * thick * h.vy) / Math.max(1, speed);
  if (h.lit) {
    h.burn += dt * h.gas;
    ax += b.push * h.gas * Math.sin(h.lean);
    ay += b.push * h.gas * Math.cos(h.lean);
  }
  h.vx += ax * dt;
  h.vy += ay * dt;
  h.x += h.vx * dt;
  h.y += h.vy * dt;
  if (h.y < LEGS_AT) h.legs = Math.min(1, h.legs + dt / 1.9);
  if (h.y > 0) return;
  h.y = 0;
  h.hit = Math.max(0, -h.vy);
  const off = Math.abs(h.x);
  const on = off <= PAD.half;
  const side = Math.abs(h.vx);
  h.lit = false;
  h.out = !on && !land ? 'sea' : h.hit > 9 || side > 7 || h.legs < 0.9 ? 'hard' : b.short || Math.abs(h.lean) > 0.2 || side > 3.4 ? 'tipped' : !on ? 'beside' : h.hit > 4.5 ? 'rough' : off <= PAD.dot ? 'dot' : 'pad';
}
/** fliegt selbst: gibt Steuer und Hebel zurück und zündet, wenn es Zeit ist */
export function pilotHoming(h: Homing, b: Booster): { steer: number; gas: number } {
  if (!h.lit && h.burn < b.burn && h.y < stopping(h, b, 0.84) + 30) h.lit = true;
  const left = Math.max(1.5, h.y / Math.max(8, -h.vy * 0.6));
  // Seite: bis unten bei null ankommen und dort stillstehen
  const ax = Math.max(-5, Math.min(5, (-6 * h.x) / left ** 2 - (4 * h.vx) / left));
  if (!h.lit) return { steer: Math.max(-1, Math.min(1, ax / (LIFT * TILT.free * (Math.hypot(h.vx, h.vy) / FALL) ** 2))), gas: 0 };
  const steer = Math.max(-1, Math.min(1, ax / (b.push * h.gas * TILT.lit)));
  const aim = -Math.sqrt(2 * (b.push * 0.8 - G) * Math.max(0, h.y - 3)) - 1.6;
  const need = (G + (aim - h.vy) * 1.4 + (h.y > 3 ? b.push * 0.8 - G : 0)) / b.push;
  return { steer, gas: Math.max(-1, Math.min(1, (need - h.gas) * 9)) };
}
/** Bergungsprämie: Anteil am Preis der Stufe */
export const salvage = (t: Touch, price: number): number => {
  const part = t === 'dot' ? 0.34 : t === 'pad' ? 0.26 : t === 'rough' ? 0.12 : t === 'beside' ? 0.14 : 0;
  return part ? Math.round((part * Math.max(3000, price)) / 10) * 10 : 0;
};
export const landingScience = (t: Touch): number => (t === 'dot' ? 14 : t === 'pad' ? 10 : stands(t) ? 6 : 2);
