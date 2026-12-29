/**
 * Aufstieg in die Umlaufbahn, reine Rechnung in der Bahnebene. Ort und Tempo stehen im Raum still (drehen nicht mit der Erde).
 * Echte Erde, erfundene Raketen. Meter, Sekunden, Kilogramm, Newton, Winkel in rad.
 */
export const EARTH = 6_371_000;
const MU = 3.986e14;
const G0 = 9.80665;
/** Drehung der Erde am Äquator in m/s */
export const SPIN = 465;
export const STEP = 0.05;
/** So viel g darf die Nutzlast spüren: flüssige Triebwerke drosseln von selbst */
export const MAX_G = 6;
/** ab hier zählt es als Weltraum */
export const SPACE = 100_000;

/** Was eine Stufe mitbringt; side = Seitenbooster, die mit ihr brennen und einzeln abfallen */
export interface Tank { dry: number; fuel: number; /** Schub in N am Meer und im Vakuum */ sea: number; vac: number; /** Ausströmtempo im Vakuum in m/s */ flow: number }
export interface Stage extends Tank {
  side?: Tank;
  /** Feststoff: nicht drosselbar, einmal aus ist aus */
  solid?: true;
  /** zündet nicht sauber: Der Strahl trifft das Teil dahinter, text sagt welches */
  blast?: string;
  /** warum diese Stufe nie schiebt */
  dead?: string;
  /** Seitenbooster stehen nur auf einer Seite: So schnell drückt es die Nase weg, in rad/s */
  lean?: number;
  /** schwächstes Gitterstück: trägt above kg und hält hold N aus */
  weak?: { above: number; hold: number; name: string };
  /** ohne Verzögerung zünden: offener Trennring */
  hot?: true;
}
/** von unten nach oben: [0] zündet am Boden */
export interface Vehicle { stages: readonly Stage[]; payload: number; /** cw · Fläche in m² */ drag: number; /** Drehen in rad/s */ turn: number; /** so viel Schrägwind hält sie aus: Staudruck × Winkel */ tough: number; /** Flossen vor dem Schwerpunkt: Der Fahrtwind dreht sie immer weiter weg, rad/s je 10 kPa. Fehlt = stabil */ upset?: number }

/** blast = Strahl trifft die eigene Rakete · pad = brennt am Startplatz durch · dud = zündet nicht · snap = Gitterstück knickt ein */
export type End = 'orbit' | 'broke' | 'crash' | 'reentry' | 'blast' | 'pad' | 'dud' | 'snap';
export interface Ascent {
  t: number;
  x: number; y: number;
  vx: number; vy: number;
  /** Nase über dem örtlichen Horizont */
  pitch: number;
  /** Erddrehung in der Bahnebene in rad/s */
  spin: number;
  stage: number;
  /** Rest je Stufe, und in den Seitenboostern der laufenden */
  fuel: number[];
  side: number;
  /** Seitenbooster hängen noch dran */
  strapped: boolean;
  /** hält am Boden, bis der Schub reicht */
  held: boolean;
  throttle: number;
  burning: boolean;
  /** Sekunden seit der letzten Trennung; solange gleitet sie */
  coast: number;
  /** Staudruck in Pa, höchster bisher, Anströmwinkel */
  q: number; maxQ: number; slip: number;
  /** Beschleunigung durch Schub in g */
  g: number;
  end: End | null;
  /** Sekunden, die der Strahl schon auf den Starttisch brennt oder nichts zündet */
  wait?: number;
}

export const altitude = (a: Pick<Ascent, 'x' | 'y'>): number => Math.hypot(a.x, a.y) - EARTH;
/** Luftdichte in kg/m³ */
export const air = (h: number): number => (h > 140_000 ? 0 : 1.225 * Math.exp(-h / (h < 11_000 ? 8_900 - h * 0.09 : 7_300)));

/** Wohin es gehen soll */
export interface Goal {
  /** Höhe, in der die Rakete flach wird und beschleunigt, in m */
  low: number;
  /** höchster Punkt der Bahn; gleich low = Kreis */
  far: number;
  /** Testflug ohne Umlaufbahn: Weite über Grund als Winkel in rad, sonst 0 */
  range: number;
}
export const circle = (height: number): Goal => ({ low: height, far: height, range: 0 });
/** Tempo in Höhe low, damit die Bahn bis far reicht */
export const speedFor = (low: number, far: number): number => Math.sqrt(2 * MU * (1 / (EARTH + low) - 1 / (2 * EARTH + low + far)));
/** Sparsamster Wurf über den Winkel range: Tempo und Steigwinkel beim Brennschluss */
export const throwFor = (range: number): { speed: number; angle: number } => {
  const s = Math.sin(range / 2);
  return { speed: Math.sqrt((MU / EARTH) * ((2 * s) / (1 + s))), angle: (Math.PI - range) / 4 };
};

/** spin = Tempo der Erddrehung in Flugrichtung, m/s */
export function onPad(v: Vehicle, ground: number): Ascent {
  const spin = ground / EARTH;
  return {
    t: 0, x: 0, y: EARTH, vx: spin * EARTH, vy: 0, pitch: Math.PI / 2, spin, stage: 0, fuel: v.stages.map((s) => s.fuel), side: v.stages[0]!.side?.fuel ?? 0,
    strapped: !!v.stages[0]!.side, held: true, throttle: 1, burning: false, coast: 0, q: 0, maxQ: 0, slip: 0, g: 0, end: null
  };
}
export function massOf(v: Vehicle, a: Ascent): number {
  let m = v.payload;
  for (let i = a.stage; i < v.stages.length; i++) {
    const s = v.stages[i]!;
    m += s.dry + a.fuel[i]!;
    if (s.side && (i > a.stage || a.strapped)) m += s.side.dry + (i > a.stage ? s.side.fuel : a.side);
  }
  return m;
}
/** Schub der laufenden Stufe in dieser Höhe */
export function thrustOf(v: Vehicle, a: Ascent, h = altitude(a)): { main: number; side: number } {
  const s = v.stages[a.stage];
  if (!s || !a.burning) return { main: 0, side: 0 };
  const p = Math.exp(-Math.max(0, h) / 7_600);
  const at = (t: Tank) => Math.max(0, t.vac + (t.sea - t.vac) * p);
  const side = s.side && a.strapped && a.side > 0 ? at(s.side) : 0;
  if (a.fuel[a.stage]! <= 0) return { main: 0, side };
  if (s.solid) return { main: at(s), side };
  return { main: Math.min(at(s) * a.throttle, Math.max(at(s) * 0.15, MAX_G * G0 * massOf(v, a) - side)), side };
}
export const ignite = (a: Ascent): void => { a.burning = true; };
export const cut = (a: Ascent): void => { a.burning = false; };
/** Nächstes abwerfen: zuerst die Seitenbooster, dann die Stufe. Gibt zurück, was fällt; null = nichts mehr */
export function drop(v: Vehicle, a: Ascent): 'side' | 'stage' | null {
  if (a.end || a.held) return null;
  if (a.strapped) {
    a.strapped = false;
    a.side = 0;
    return 'side';
  }
  if (a.stage >= v.stages.length - 1) return null;
  a.stage++;
  a.strapped = !!v.stages[a.stage]!.side;
  a.side = v.stages[a.stage]!.side?.fuel ?? 0;
  a.coast = v.stages[a.stage]!.hot ? 0.25 : 1.6;
  return 'stage';
}
/** Winkel zwischen Nase und Flugrichtung in der Luft */
export function airspeed(a: Ascent): { vx: number; vy: number; speed: number } {
  const vx = a.vx - a.spin * a.y;
  const vy = a.vy + a.spin * a.x;
  return { vx, vy, speed: Math.hypot(vx, vy) };
}
/** Tempo nach oben und waagrecht, im Raum */
export function climb(a: Ascent): { up: number; along: number } {
  const r = Math.hypot(a.x, a.y);
  return { up: (a.vx * a.x + a.vy * a.y) / r, along: (a.vx * a.y - a.vy * a.x) / r };
}
export interface Orbit { apo: number; peri: number; ecc: number; /** Umlauf in s, unendlich = verlässt die Erde */ period: number }
/** Bahn aus Ort und Tempo; Höhen über dem Meer */
export function orbitOf(a: Pick<Ascent, 'x' | 'y' | 'vx' | 'vy'>): Orbit {
  const r = Math.hypot(a.x, a.y);
  const energy = (a.vx ** 2 + a.vy ** 2) / 2 - MU / r;
  const spin = a.x * a.vy - a.y * a.vx;
  const ecc = Math.sqrt(Math.max(0, 1 + (2 * energy * spin * spin) / MU ** 2));
  const p = (spin * spin) / MU;
  const peri = p / (1 + ecc) - EARTH;
  if (energy >= 0) return { apo: Infinity, peri, ecc, period: Infinity };
  const half = -MU / (2 * energy);
  return { apo: half * (1 + ecc) - EARTH, peri, ecc, period: 2 * Math.PI * Math.sqrt(half ** 3 / MU) };
}
/** Wo sie ohne weiteren Schub ins Meer fällt: Winkel über Grund ab Startplatz und Sekunden bis dahin. null = gar nicht */
export function impactOf(a: Ascent): { angle: number; time: number } | null {
  const r = Math.hypot(a.x, a.y);
  const h = a.vx * a.y - a.vy * a.x;
  const energy = (a.vx ** 2 + a.vy ** 2) / 2 - MU / r;
  if (h <= 0 || energy >= 0) return null;
  const half = -MU / (2 * energy);
  const p = (h * h) / MU;
  const ecc = Math.sqrt(Math.max(0, 1 - p / half));
  if (half * (1 - ecc) >= EARTH || ecc < 1e-6) return null;
  const at = (radius: number) => Math.acos(Math.min(1, Math.max(-1, (p / radius - 1) / ecc)));
  const now = at(Math.max(r, EARTH)) * (a.vx * a.x + a.vy * a.y >= 0 ? 1 : -1);
  const end = 2 * Math.PI - at(EARTH);
  const mean = (nu: number) => {
    const e = 2 * Math.atan2(Math.sqrt(1 - ecc) * Math.sin(nu / 2), Math.sqrt(1 + ecc) * Math.cos(nu / 2));
    return e - ecc * Math.sin(e);
  };
  const from = now < 0 ? now + 2 * Math.PI : now;
  const time = (mean(end) - mean(from)) * Math.sqrt(half ** 3 / MU);
  return { angle: Math.atan2(a.x, a.y) + end - from - a.spin * (a.t + time), time };
}
export const circular = (h: number): number => Math.sqrt(MU / (EARTH + h));

/** So lange hält der Starttisch den Strahl aus, und so lange wartet man auf eine Zündung, in s */
export const PAD_TIME = 9;
const DUD_TIME = 4;
/** Ein fester Schritt. steer = −1 … 1: Nase nach unten oder oben */
export function stepAscent(a: Ascent, v: Vehicle, steer: number, dt = STEP): void {
  if (a.end) return;
  a.t += dt;
  a.coast = Math.max(0, a.coast - dt);
  const r = Math.hypot(a.x, a.y);
  const h = r - EARTH;
  const [ux, uy] = [a.x / r, a.y / r];
  const mass = massOf(v, a);
  const { main, side } = a.coast > 0 ? { main: 0, side: 0 } : thrustOf(v, a, h);
  const s = v.stages[a.stage]!;
  // eine Feststoffstufe lässt sich ausblasen, aber nicht wieder anzünden
  if (s.solid && !a.burning && a.fuel[a.stage]! < s.fuel) a.fuel[a.stage] = 0;
  if (s.blast && main) {
    a.end = 'blast';
    return;
  }
  if (main) a.fuel[a.stage] = Math.max(0, a.fuel[a.stage]! - (s.vac / s.flow) * (main / Math.max(1, s.vac + (s.sea - s.vac) * Math.exp(-Math.max(0, h) / 7_600))) * dt);
  if (side) a.side = Math.max(0, a.side - (s.side!.vac / s.side!.flow) * dt);
  a.g = (main + side) / mass / G0;
  if (a.held) {
    if (main + side < mass * G0) {
      // steht noch am Turm und dreht mit der Erde mit
      const turn = a.spin * a.t;
      Object.assign(a, { x: Math.sin(turn) * EARTH, y: Math.cos(turn) * EARTH, vx: Math.cos(turn) * a.spin * EARTH, vy: -Math.sin(turn) * a.spin * EARTH });
      if (a.burning) a.wait = (a.wait ?? 0) + dt;
      if ((a.wait ?? 0) > (main + side ? PAD_TIME : DUD_TIME)) a.end = main + side ? 'pad' : 'dud';
      return;
    }
    a.held = false;
  }
  // was unter dem Gitterstück schiebt, drückt alles darüber dagegen
  for (let i = a.stage; i < v.stages.length; i++) {
    const { weak } = v.stages[i]!;
    if (weak && weak.above * a.g * G0 > weak.hold) {
      a.end = 'snap';
      return;
    }
  }
  const w = airspeed(a);
  let kick = side && s.lean ? s.lean : 0;
  if (v.upset && w.speed > 30) {
    const path = Math.atan2(w.vx * ux + w.vy * uy, w.vx * uy - w.vy * ux);
    // eine Böe genügt für den Anfang
    kick += (v.upset * Math.sin(a.pitch - path) + 0.004 * Math.sin(a.t * 1.3)) * (a.q / 10_000);
  }
  a.pitch = Math.min(Math.PI * 0.75, Math.max(-Math.PI / 2, a.pitch + (Math.min(1, Math.max(-1, steer)) * v.turn + kick) * dt));
  // Nase in Raumkoordinaten: hoch · sin + entlang · cos
  const [c, n] = [Math.cos(a.pitch), Math.sin(a.pitch)];
  const [nx, ny] = [ux * n + uy * c, uy * n - ux * c];
  const rho = air(h);
  a.q = 0.5 * rho * w.speed ** 2;
  a.maxQ = Math.max(a.maxQ, a.q);
  a.slip = w.speed > 30 ? Math.acos(Math.min(1, Math.max(-1, (w.vx * nx + w.vy * ny) / w.speed))) : 0;
  if (a.q * a.slip > v.tough) {
    a.end = 'broke';
    return;
  }
  const pull = MU / (r * r);
  const wind = w.speed ? (a.q * v.drag * (1 + 5 * Math.sin(Math.min(1.5, a.slip)))) / mass / w.speed : 0;
  const push = (main + side) / mass;
  a.vx += (push * nx - pull * ux - wind * w.vx) * dt;
  a.vy += (push * ny - pull * uy - wind * w.vy) * dt;
  a.x += a.vx * dt;
  a.y += a.vy * dt;
  // die Erde krümmt sich unter der Rakete weg: gehalten wird der Winkel zum Horizont
  if (Math.hypot(a.x, a.y) < EARTH - 1) a.end = h > 0 && a.maxQ > 40_000 && a.t > 120 ? 'reentry' : 'crash';
}

/** Brennzeit für so viel Δv ab hier, mit allen Stufen; reicht der Treibstoff nicht, zählt der Rest wie die letzte Stufe */
export function timeFor(v: Vehicle, a: Ascent, dv: number): number {
  let time = a.coast;
  let mass = massOf(v, a);
  let need = dv;
  for (let i = a.stage; i < v.stages.length; i++) {
    const s = v.stages[i]!;
    const rate = s.vac / s.flow;
    const fuel = a.fuel[i]!;
    const last = i === v.stages.length - 1;
    // tote Stufe: nur Ballast
    if (!rate) {
      if (last) return time + 30;
      time += 1.6;
      mass -= fuel + s.dry;
      continue;
    }
    const can = s.flow * Math.log(mass / Math.max(1, mass - fuel));
    if (need <= can || last) return time + (mass * (1 - Math.exp(-need / s.flow))) / rate;
    need -= can;
    time += fuel / rate + 1.6;
    mass -= fuel + s.dry;
  }
  return time;
}
/** Vorgabe für den Kurszeiger: so steil soll die Nase jetzt stehen */
export function guide(a: Ascent, v: Vehicle, goal: Goal): number {
  const h = altitude(a);
  const { up, along } = climb(a);
  const w = airspeed(a);
  if (w.speed < 55) return Math.PI / 2;
  const { main, side } = thrustOf(v, { ...a, burning: true }, h);
  const push = Math.max(2, (main + side) / massOf(v, a));
  // in dichter Luft ein fester Bogen, damit nichts quer steht
  const steep = (Math.PI / 2) * (1 - Math.min(1, Math.max(0, (h - 700) / 95_000)) ** 0.52);
  // … und nie weiter vom Fahrtwind weg, als die Rakete aushält
  const path = Math.atan2((w.vx * a.x + w.vy * a.y) / Math.hypot(a.x, a.y), (w.vx * a.y - w.vy * a.x) / Math.hypot(a.x, a.y));
  const room = (v.tough * 0.4) / Math.max(1, a.q);
  const safe = (pitch: number) => Math.min(path + room, Math.max(path - room, pitch));
  const r = Math.hypot(a.x, a.y);
  const weight = MU / (r * r) - along ** 2 / r;
  // schwache Raketen bleiben steiler, sonst sacken sie zurück
  const climbing = Math.asin(Math.min(1, Math.max(0, (weight + (160 + h / 60 - up) * 0.05) / push)));
  if (h < 45_000) return safe(Math.max(steep, 0.35, climbing));
  // darüber: am Ende der Brennzeit in Zielhöhe sein und nicht mehr steigen
  let want: number;
  if (goal.range) {
    // Testflug: beim Brennschluss im sparsamsten Winkel steigen
    const { speed, angle } = throwFor(goal.range);
    const go = Math.max(6, timeFor(v, a, Math.max(0, speed * Math.cos(angle) + a.spin * EARTH - along)));
    want = (speed * Math.sin(angle) - up) / go;
  } else {
    const go = Math.max(12, timeFor(v, a, Math.max(0, speedFor(goal.low, goal.far) - along)));
    want = go > 25 ? (6 * (goal.low - h)) / go ** 2 - (4 * up) / go : -up / go;
  }
  const lift = Math.asin(Math.min(0.8, Math.max(-0.5, (weight + want) / push)));
  const mix = Math.min(1, (h - 45_000) / 25_000);
  return safe(steep * (1 - mix) + lift * mix);
}
/** Zeit zum Abschalten: die Bahn ist überall hoch genug, oder der Testflug reicht bis ins Zielgebiet */
export function arrived(a: Ascent, goal: Goal): boolean {
  if (altitude(a) < SPACE) return false;
  if (goal.range) {
    const hit = impactOf(a);
    return !hit || hit.angle >= goal.range;
  }
  const { apo, peri } = orbitOf(a);
  const target = goal.low;
  if (goal.far > goal.low) return peri >= LOW_ORBIT && apo >= goal.far * 0.99;
  return peri >= target * 0.97 || (peri >= LOW_ORBIT && apo >= target * 1.06);
}
/** tiefer bremst die Luft zu stark */
export const LOW_ORBIT = 140_000;
/** Restliches Δv der laufenden und aller weiteren Stufen in m/s, im Vakuum */
export function reserve(v: Vehicle, a: Ascent): number {
  let above = v.payload;
  let dv = 0;
  for (let i = v.stages.length - 1; i >= a.stage; i--) {
    const s = v.stages[i]!;
    const side = s.side && (i > a.stage || a.strapped) ? { ...s.side, left: i > a.stage ? s.side.fuel : a.side } : null;
    dv += burn(s, a.fuel[i]!, above, side);
    above += s.dry + a.fuel[i]! + (side ? side.dry + side.left : 0);
  }
  return dv;
}
/** Δv einer Stufe unter der Last above; Seitenbooster brennen gleichzeitig */
function burn(s: Stage, fuel: number, above: number, side: (Tank & { left: number }) | null): number {
  const rate = s.vac / s.flow;
  let left = fuel;
  let dv = 0;
  if (side && side.left > 0) {
    const flow = side.vac / side.flow;
    const time = Math.min(side.left / flow, rate ? left / rate : Infinity);
    const m0 = above + s.dry + left + side.dry + side.left;
    const used = (rate + flow) * time;
    dv += ((s.vac + side.vac) / (rate + flow)) * Math.log(m0 / (m0 - used));
    left -= rate * time;
  }
  const m = above + s.dry + left;
  return dv + s.flow * Math.log(m / (m - left));
}

/** Bordrechner: lenkt dem Kurszeiger nach, wirft Leeres ab und schaltet in der Bahn ab */
export function autopilot(a: Ascent, v: Vehicle, goal: Goal): number {
  if (!a.held && spent(a)) drop(v, a);
  if (!a.held && a.burning && arrived(a, goal)) cut(a);
  return Math.min(1, Math.max(-1, ((guide(a, v, goal) - a.pitch) / v.turn) * 2));
}
/** Das unterste Stück ist leer und kann weg */
export const spent = (a: Ascent): boolean => (a.strapped && a.side <= 0) || (!a.strapped && a.fuel[a.stage]! <= 0 && a.stage < a.fuel.length - 1);
/** kein Treibstoff mehr, in keiner Stufe */
export const dry = (a: Ascent): boolean => a.stage === a.fuel.length - 1 && a.fuel[a.stage]! <= 0 && (!a.strapped || a.side <= 0);
