/** Mensch an Bord: was die Rettungsteile taugen, so wie sie gesteckt sind, und der Weg zurück ins Meer. Alles erfunden. */
import { air, altitude, EARTH, MU, orbitOf, type Ascent } from './ascent.ts';
import { cabinAt, podEnd, type Design } from './design.ts';
import { sectionOf, sectionPart } from './parts.ts';

export interface Pod {
  /** Nummer der Kapsel im Bauplan und des letzten Teils, das mit ihr geht */
  cabin: number;
  last: number;
  /** so viele Teile vorn nimmt der Turm mit, wenn er geht; 0 = kein Turm */
  crown: number;
  /** alles zusammen, was der Turm mitnimmt, was mit den Bremsraketen abfällt, in kg */
  mass: number;
  above: number;
  below: number;
  /** ab diesem Teil fällt alles mit den Bremsraketen ab; last + 1 = keine */
  rear: number;
  /** Impulse in N·s */
  pull: number;
  retro: number;
  shield: boolean;
  /** cw · Fläche aller Schirme, die noch da sind, wenn man sie braucht */
  cloth: number;
  /** Schirm hängt ungeschützt im heissen Luftstrom */
  bare: boolean;
  /** Schirm dabei, aber an der falschen Stelle: so geht er verloren */
  gone: 'tower' | 'retro' | null;
  /** Schild dabei, aber an der falschen Stelle */
  loose: boolean;
}
/** null = niemand an Bord, oder die Kapsel steckt nicht oben */
export function podOf(d: Design): Pod | null {
  const cabin = cabinAt(d);
  if (cabin < 0) return null;
  const last = podEnd(d);
  const is = (i: number, what: string) => sectionPart(d[i]!.id).rescue === what;
  const all = d.slice(0, last + 1).map((_, i) => i);
  const kg = (list: readonly number[]) => list.reduce((n, i) => n + sectionOf(d[i]!).mass, 0);
  const crown = all.filter((i) => i < cabin && is(i, 'tower')).reduce((n, i) => Math.max(n, i + 1), 0);
  const first = all.find((i) => i > cabin && is(i, 'retro'));
  const rear = first ?? last + 1;
  const shield = all.find((i) => i > cabin && i < rear && is(i, 'shield'));
  const chutes = all.filter((i) => is(i, 'chute'));
  // was über dem Turm steckt, zieht er mit weg; was unter den Bremsraketen steckt, fällt mit ihnen
  const kept = chutes.filter((i) => i >= crown && i < rear);
  const lost = chutes.find((i) => !kept.includes(i));
  return {
    cabin, last, crown, mass: kg(all), above: kg(all.filter((i) => i < crown)), below: kg(all.filter((i) => i >= rear)), rear,
    pull: all.filter((i) => i < cabin && is(i, 'tower')).reduce((n, i) => n + sectionOf(d[i]!).kick!, 0),
    retro: all.filter((i) => i > cabin && is(i, 'retro')).reduce((n, i) => n + sectionOf(d[i]!).kick!, 0),
    shield: shield !== undefined, loose: shield === undefined && all.some((i) => is(i, 'shield')),
    cloth: kept.reduce((n, i) => n + sectionOf(d[i]!).cloth!, 0), bare: kept.length > 0 && kept.every((i) => i > (shield ?? cabin)),
    gone: kept.length || lost === undefined ? null : lost < crown ? 'tower' : 'retro'
  };
}

/** Brenndauer von Turm und Bremsraketen in s */
export const PULL_TIME = 1.6;
export const RETRO_TIME = 12;
/** cw · Fläche der Kapsel in m², stumpfe Seite voraus */
const FACE = 9;
/** schneller aufgemacht, reisst der Schirm, in m/s */
export const RIP = 150;
/** so lange braucht er bis ganz offen, in s */
const BLOOM = 2.6;
/** Der Autopilot macht hier auf, in m */
export const OPEN_AT = 3_000;
/** ohne Schild, mit Schild: mehr Hitze hält sie nicht aus; 1 = gewöhnliche Rückkehr aus tiefer Bahn */
export const BARE_HEAT = 0.3;
export const SHIELD_HEAT = 2.4;
/** mehr überlebt niemand, in g */
export const CRUSH = 22;
/** härter aufs Wasser tut weh, ab da ist es ein Aufprall, in m/s */
export const ROUGH = 9;
export const HARD = 18;
/** tiefer bleibt keine Bahn oben */
const AIR_TOP = 100_000;

export interface Fall {
  /** restliche Brenndauer */
  pull: number;
  retro: number;
  firing: boolean;
  /** Der Turm hängt noch dran: Spitze voraus, wenig Luftwiderstand */
  tower: boolean;
  /** Bremsraketen noch dran */
  pack: boolean;
  chute: 'packed' | 'open' | 'torn' | 'none';
  /** 0…1 entfaltet */
  bloom: number;
  /** jetzt und schlimmste bisher */
  heat: number;
  hot: number;
  g: number;
  peak: number;
  /** Tempo beim Aufsetzen in m/s */
  speed: number;
  /** Winkel im Raum, wo der Schirm aufging oder aufgehen sollte: dort misst man den Abstand zum Schiff */
  at: number | null;
  end: 'water' | 'burned' | 'crushed' | 'hit' | null;
}
/** Kapsel löst sich. tower = der Turm zieht sie weg */
export const letGo = (pod: Pod, tower = false): Fall => ({
  pull: tower && pod.pull ? PULL_TIME : 0, retro: pod.retro ? RETRO_TIME : 0, firing: false, tower: tower && pod.pull > 0, pack: pod.retro > 0, chute: pod.cloth ? 'packed' : 'none', bloom: 0,
  heat: 0, hot: 0, g: 0, peak: 0, speed: 0, at: null, end: null
});
export const weightOf = (pod: Pod, f: Fall): number => pod.mass - (f.tower ? 0 : pod.above) - (f.pack || !pod.retro ? 0 : pod.below);
/** kreist noch: Von selbst kommt sie nicht herunter */
export const aloft = (a: Ascent): boolean => orbitOf(a).peri > AIR_TOP;
export const fireRetros = (f: Fall): void => { f.firing = f.retro > 0; };
/** true = offen, false = gerissen */
export function openChute(a: Ascent, f: Fall): boolean {
  if (f.chute !== 'packed' || f.tower) return false;
  f.chute = speedOf(a) > RIP ? 'torn' : 'open';
  return f.chute === 'open';
}
/** Tempo gegen die Luft */
const windOf = (a: Ascent): [number, number] => [a.vx - a.spin * a.y, a.vy + a.spin * a.x];
export const speedOf = (a: Ascent): number => Math.hypot(...windOf(a));

const G0 = 9.80665;
/** Ein Schritt im freien Fall. Der Ort steht in a, damit Karte und Anzeige weiterlaufen */
export function stepFall(a: Ascent, pod: Pod, f: Fall, dt: number): void {
  if (f.end) return;
  a.t += dt;
  const pullAt = (x: number, y: number): [number, number] => { const k = -MU / Math.hypot(x, y) ** 3; return [k * x, k * y]; };
    // ganz oben hat der Turm ausgedient
  if (f.tower && f.pull <= 0 && a.vx * a.x + a.vy * a.y < 0) f.tower = false;
  const mass = weightOf(pod, f);
  // Schwerkraft in zwei halben Schritten: so stimmt die Bahn auch mit grossen Schritten
  const [gx, gy] = pullAt(a.x, a.y);
  a.vx += gx * dt / 2;
  a.vy += gy * dt / 2;
  let push = 0;
  // ungenutzte Bremsraketen fallen ab, bevor es heiss wird
  if (f.pack && !f.firing && altitude(a) < AIR_TOP && a.vx * a.x + a.vy * a.y < 0) {
    f.pack = false;
    f.retro = 0;
  }
  if (f.firing) {
    const v = Math.hypot(a.vx, a.vy);
    const span = Math.min(dt, f.retro);
    push = pod.retro / RETRO_TIME / mass;
    a.vx -= (a.vx / v) * push * span;
    a.vy -= (a.vy / v) * push * span;
    f.retro -= span;
    if (f.retro <= 1e-9) {
      f.retro = 0;
      f.firing = f.pack = false;
    }
  }
  if (f.pull > 0) {
    // hoch und ein Stück aufs Meer hinaus
    const span = Math.min(dt, f.pull);
    const r = Math.hypot(a.x, a.y);
    const [ux, uy] = [a.x / r, a.y / r];
    push = pod.pull / PULL_TIME / mass;
    a.vx += (ux * 0.93 + uy * 0.37) * push * span;
    a.vy += (uy * 0.93 - ux * 0.37) * push * span;
    f.pull = Math.max(0, f.pull - span);
  }
  // Luft: halb-implizit, damit der Schirm sie nie rückwärts wirft
  const h = altitude(a);
  const rho = air(Math.max(0, h));
  const [wx, wy] = windOf(a);
  const speed = Math.hypot(wx, wy);
  if (f.chute === 'open') f.bloom = Math.min(1, f.bloom + dt / BLOOM);
  const area = (f.tower ? 2 : FACE) + (f.chute === 'open' ? pod.cloth * f.bloom ** 2 : f.chute === 'torn' ? 6 : 0);
  const k = 1 - 1 / (1 + (0.5 * rho * area * speed * dt) / mass);
  a.vx -= wx * k;
  a.vy -= wy * k;
  a.x += a.vx * dt;
  a.y += a.vy * dt;
  const [hx, hy] = pullAt(a.x, a.y);
  a.vx += hx * dt / 2;
  a.vy += hy * dt / 2;
  a.q = 0.5 * rho * speed ** 2;
  f.g = (speed * k) / dt / G0 + push / G0;
  // der kurze Ruck vom Turm zählt nicht als Last beim Eintauchen
  if (!push) f.peak = Math.max(f.peak, f.g);
  f.heat = HEAT * Math.sqrt(rho) * speed ** 3;
  f.hot = Math.max(f.hot, f.heat);
  if (f.heat > (pod.shield && (!f.pack || !pod.retro) ? SHIELD_HEAT : BARE_HEAT)) f.end = 'burned';
  else if (f.g > CRUSH && !push) f.end = 'crushed';
  else if (f.chute === 'packed' && pod.bare && f.heat > 0.05) f.chute = 'none';
  // am Schirm treibt sie mit der Luft: ab dann bleibt sie über dem gleichen Fleck
  if (f.at === null && f.pull <= 0 && (altitude(a) <= OPEN_AT || f.chute === 'open')) f.at = Math.atan2(a.x, a.y);
  if (f.end || altitude(a) > 0) return;
  f.speed = speedOf(a);
  f.end = f.speed > HARD ? 'hit' : 'water';
}
/** so eingestellt, dass eine gewöhnliche Rückkehr aus 200 km rund 1 ergibt */
const HEAT = 1.55e-10;

export const TWO_PI = 2 * Math.PI;
/** kürzester Weg von b nach a rund um die Erde, −π … π */
export const turnTo = (a: number, b: number): number => { const d = (((a - b) % TWO_PI) + TWO_PI) % TWO_PI; return d > Math.PI ? d - TWO_PI : d; };
/** Wo sie ins Meer fällt, mit Luft gerechnet: Winkel im Raum und Zeit bis dahin. fire = Bremsraketen jetzt zünden. null = kommt nicht herunter */
export function landingOf(now: Ascent, pod: Pod, was: Fall, fire = false): { angle: number; time: number } | null {
  const a = { ...now };
  const f = { ...was };
  if (fire) fireRetros(f);
  let t = 0;
  while (f.firing) { stepFall(a, pod, f, 0.5); t += 0.5; }
  if (aloft(a)) return null;
  // gerechnet wird, als hielte alles
  const safe: Pod = { ...pod, shield: true, retro: 0, below: 0, mass: weightOf(pod, f), above: 0, bare: false };
  for (let i = 0; i < 6000; i++) {
    const h = altitude(a);
    if (h <= OPEN_AT) break;
    const dt = h > 150_000 ? 5 : 0.5;
    f.end = null;
    stepFall(a, safe, f, dt);
    t += dt;
  }
  return { angle: Math.atan2(a.x, a.y), time: t };
}
/** Meter neben dem Schiff, minus = zu kurz */
export const offShip = (angle: number, home: number): number => turnTo(angle, home) * EARTH;
/** So nah am Schiff zählt es als Punktlandung, in km */
export const BESIDE = 40;

/** Warum es schiefging, in einem Satz. null = alles gut */
export function fallWhy(pod: Pod, f: Fall): string | null {
  if (f.end === 'burned') return pod.shield ? 'Too fast for the heat shield.' : pod.loose ? 'The heat shield was in the wrong place.' : 'No heat shield.';
  if (f.end === 'crushed') return `Too steep. ${Math.round(f.g)} g.`;
  if (f.end !== 'hit') return f.speed > ROUGH ? 'Small parachute, hard water.' : null;
  if (f.chute === 'torn') return 'Opened too fast. The parachute tore.';
  if (f.chute === 'packed') return 'The parachute never opened.';
  if (f.chute === 'open') return 'Opened too late.';
  return pod.gone === 'tower' ? 'The tower took the parachute with it.' : pod.gone === 'retro' ? 'The parachute left with the retro pack.' : pod.cloth ? 'The parachute burned under the capsule.' : 'No parachute.';
}
/** Rat beim Bauen */
export function podAdvice(d: Design): { level: 'stop' | 'warn'; section: number; text: string }[] {
  const pod = podOf(d);
  const out: { level: 'stop' | 'warn'; section: number; text: string }[] = [];
  if (!pod) return out;
  const say = (text: string, level: 'stop' | 'warn' = 'stop', section = pod.cabin) => out.push({ level, section, text });
  if (pod.gone === 'tower') say('The tower takes the parachute with it');
  else if (pod.gone === 'retro') say('The parachute drops off with the retros');
  else if (!pod.cloth) say('No parachute');
  else if (pod.bare) say('Parachute under the capsule burns');
  if (!pod.shield) say(pod.loose ? 'Heat shield must sit right under the capsule' : 'No heat shield');
  if (!pod.retro) say('No retro pack, no way down from orbit');
  if (!pod.pull) say('No escape tower', 'warn');
  return out;
}

