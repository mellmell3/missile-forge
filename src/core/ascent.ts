/**
 * Aufstieg in die Umlaufbahn, reine Rechnung in der Bahnebene. Ort und Tempo stehen im Raum still (drehen nicht mit der Erde).
 * Echte Erde, erfundene Raketen. Meter, Sekunden, Kilogramm, Newton, Winkel in rad.
 */
export const EARTH = 6_371_000;
export const MU = 3.986e14;
const G0 = 9.80665;
/** Drehung der Erde am Äquator in m/s */
export const SPIN = 465;
export const STEP = 0.05;
/** So viel g darf die Nutzlast spüren: flüssige Triebwerke drosseln von selbst */
export const MAX_G = 6;
/** ab hier zählt es als Weltraum */
export const SPACE = 100_000;

/** Was eine Stufe mitbringt */
export interface Tank { dry: number; fuel: number; /** Schub in N am Meer und im Vakuum */ sea: number; vac: number; /** Ausströmtempo im Vakuum in m/s */ flow: number;
  /** Feststoff: nicht drosselbar, einmal aus ist aus */
  solid?: true;
}
/** Was seitlich an einer Stufe hängt und mit ihr zündet: alle Kopien zusammen gerechnet */
export interface Side extends Tank {
  name: string;
  /** so viele rundherum */
  copies: number;
  /** fällt auf Befehl ab; sonst fest verschraubt */
  drops: boolean;
  /** hat einen Antrieb */
  motor: boolean;
  /** Leitung: Der Rumpf trinkt zuerst von hier, und ein Antrieb ohne eigenen Tank trinkt aus dem Rumpf */
  line?: true;
  /** hebt sich rundherum nicht auf: So schnell drückt es die Nase weg, in rad/s nach zwei Seiten. Was gegenübersteht, zählt dagegen */
  lean?: { readonly x: number; readonly y: number };
  /** so viel Kraft hält der Träger einer Kopie aus, in N; fehlt = reisst nie ab */
  hold?: number;
  braced?: true;
  blast?: string;
  /** Platz im Bauplan; fehlt bei Zusatzraketen */
  spot?: { readonly section: number; readonly fin: number };
}
/** Zustand davon im Flug */
export interface Pack { left: number; on: boolean; /** kam mit eigenem Treibstoff */ readonly had: boolean; readonly drops: boolean; readonly motor: boolean; readonly line: boolean }
export interface Stage extends Tank {
  sides?: readonly Side[];
  /** zündet nicht sauber: Der Strahl trifft das Teil dahinter, text sagt welches */
  blast?: string;
  /** warum diese Stufe nie schiebt */
  dead?: string;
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
  /** Rest je Stufe, und was seitlich an der laufenden hängt */
  fuel: number[];
  packs: Pack[];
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
  /** woran sie zerbrach, in einem Satz */
  cause?: string;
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
  /** Mensch an Bord: dort wartet das Bergungsschiff, Winkel im Raum ab dem Startplatz */
  home?: number;
}
export const circle = (height: number): Goal => ({ low: height, far: height, range: 0 });
/** Tempo in Höhe low, damit die Bahn bis far reicht */
export const speedFor = (low: number, far: number): number => Math.sqrt(2 * MU * (1 / (EARTH + low) - 1 / (2 * EARTH + low + far)));
/** Sparsamster Wurf über den Winkel range: Tempo und Steigwinkel beim Brennschluss */
export const throwFor = (range: number): { speed: number; angle: number } => {
  const s = Math.sin(range / 2);
  return { speed: Math.sqrt((MU / EARTH) * ((2 * s) / (1 + s))), angle: (Math.PI - range) / 4 };
};

/** frisch gezündete Stufe: alles hängt noch dran und ist voll */
export const packsOf = (s: Stage | undefined): Pack[] => (s?.sides ?? []).map((x) => ({ left: x.fuel, on: true, had: x.fuel > 0, drops: x.drops, motor: x.motor, line: !!x.line }));
/** hängt noch dran und nützt etwas: brennt, füttert den Rumpf oder trinkt von ihm. Was leer ist und abfallen kann, trinkt nicht mehr mit */
const useful = (p: Pack, own: number): boolean => p.on && (p.left > 0 ? p.motor || p.line : p.motor && p.line && own > 0 && !(p.drops && p.had));
/** Wer brennt und wer den Rumpf füttert */
interface Team { main: boolean; lit: boolean[]; feeders: number }
function teamOf(s: Stage, own: number, packs: readonly Pack[]): Team {
  const feeders = packs.reduce((n, p) => n + Number(p.on && p.line && p.left > 0), 0);
  return { main: s.vac > 0 && (own > 0 || feeders > 0), lit: packs.map((p) => p.motor && useful(p, own)), feeders };
}
/** spin = Tempo der Erddrehung in Flugrichtung, m/s */
export function onPad(v: Vehicle, ground: number): Ascent {
  const spin = ground / EARTH;
  return {
    t: 0, x: 0, y: EARTH, vx: spin * EARTH, vy: 0, pitch: Math.PI / 2, spin, stage: 0, fuel: v.stages.map((s) => s.fuel), packs: packsOf(v.stages[0]),
    held: true, throttle: 1, burning: false, coast: 0, q: 0, maxQ: 0, slip: 0, g: 0, end: null
  };
}
export function massOf(v: Vehicle, a: Ascent): number {
  let m = v.payload;
  for (let i = a.stage; i < v.stages.length; i++) {
    const s = v.stages[i]!;
    m += s.dry + a.fuel[i]!;
    s.sides?.forEach((x, k) => {
      const p = i > a.stage ? null : a.packs[k]!;
      if (!p || p.on) m += x.dry + (p ? p.left : x.fuel);
    });
  }
  return m;
}
/** Schub der laufenden Stufe in dieser Höhe: Rumpf, alles Seitliche zusammen, und je Gruppe */
export function thrustOf(v: Vehicle, a: Ascent, h = altitude(a)): { main: number; side: number; each: readonly number[] } {
  const s = v.stages[a.stage];
  if (!s || !a.burning) return { main: 0, side: 0, each: [] };
  const p = Math.exp(-Math.max(0, h) / 7_600);
  const at = (t: Tank) => Math.max(0, t.vac + (t.sea - t.vac) * p);
  const team = teamOf(s, a.fuel[a.stage]!, a.packs);
  // Seitliche mit flüssigem Treibstoff drosseln mit
  const each = (s.sides ?? []).map((x, i) => (team.lit[i] ? at(x) * (x.solid ? 1 : a.throttle) : 0));
  const side = each.reduce((n, x) => n + x, 0);
  if (!team.main) return { main: 0, side, each };
  if (s.solid) return { main: at(s), side, each };
  return { main: Math.min(at(s) * a.throttle, Math.max(at(s) * 0.15, MAX_G * G0 * massOf(v, a) - side)), side, each };
}
export const ignite = (a: Ascent): void => { a.burning = true; };
export const cut = (a: Ascent): void => { a.burning = false; };
/** hängt seitlich noch etwas, das man abwerfen kann */
export const droppable = (a: Ascent): boolean => a.packs.some((p) => p.on && p.drops);
/** Nächstes abwerfen: zuerst, was seitlich nichts mehr nützt, dann der Rest an der Seite, dann die Stufe. Gibt zurück, was fällt; null = nichts mehr */
export function drop(v: Vehicle, a: Ascent): 'side' | 'stage' | null {
  if (a.end || a.held) return null;
  const loose = a.packs.filter((p) => p.on && p.drops);
  const idle = loose.filter((p) => !useful(p, a.fuel[a.stage]!));
  if (loose.length) {
    for (const p of idle.length ? idle : loose) {
      p.on = false;
      p.left = 0;
    }
    return 'side';
  }
  if (a.stage >= v.stages.length - 1) return null;
  a.stage++;
  a.packs = packsOf(v.stages[a.stage]);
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
  const s = v.stages[a.stage]!;
  // wer trinkt woraus: vor dem Verbrauch festgehalten
  const team = teamOf(s, a.fuel[a.stage]!, a.packs);
  const { main, side, each } = a.coast > 0 ? { main: 0, side: 0, each: [] } : thrustOf(v, a, h);
  // eine Feststoffstufe lässt sich ausblasen, aber nicht wieder anzünden
  if (s.solid && !a.burning && a.fuel[a.stage]! < s.fuel) a.fuel[a.stage] = 0;
  const blast = (main && s.blast) || s.sides?.find((x, i) => each[i] && x.blast)?.blast;
  if (blast) {
    a.end = 'blast';
    a.cause = blast;
    return;
  }
  const thin = Math.exp(-Math.max(0, h) / 7_600);
  const rate = (t: Tank, push: number) => (t.vac / t.flow) * (push / Math.max(1, t.vac + (t.sea - t.vac) * thin));
  // mit Leitung trinkt der Rumpf zuerst aus den Seitentanks und spart seinen eigenen
  let own = main && !team.feeders ? rate(s, main) : 0;
  s.sides?.forEach((x, i) => {
    const p = a.packs[i]!;
    const use = each[i] ? rate(x, each[i]!) : 0;
    if (each[i] && p.left <= 0) own += use;
    else if (p.left > 0) p.left = Math.max(0, p.left - (main && p.on && p.line ? use + rate(s, main) / team.feeders : use) * dt);
  });
  if (own) a.fuel[a.stage] = Math.max(0, a.fuel[a.stage]! - own * dt);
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
      a.cause = `The ${weak.name} folded under the weight above it.`;
      return;
    }
  }
  // jeder Seitenträger überträgt, was sein Stapel mehr oder weniger schiebt als der Rest
  for (let i = a.stage; i < v.stages.length; i++) {
    // weiter oben hängen sie noch voll und schieben nicht
    const torn = v.stages[i]!.sides?.find((x, k) => x.hold && (i > a.stage ? loadOf(x, x.fuel, 0, a.g * G0) : a.packs[k]!.on ? loadOf(x, a.packs[k]!.left, each[k] ?? 0, a.g * G0) : 0) > x.hold);
    if (!torn) continue;
    a.end = 'snap';
    a.cause = `The ${torn.name} tore off under the load.${torn.braced ? '' : ' It had no strut.'}`;
    return;
  }
  const w = airspeed(a);
  let kick = main || side ? leanOf(s.sides, (x, i) => a.packs[i]!.on && (!!each[i] || !x.motor)) : 0;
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

/** So schnell drückt alles zusammen, was gerade seitlich hängt und schiebt oder zieht, die Nase weg, in rad/s; das Vorzeichen sagt, wohin */
export function leanOf(sides: readonly Side[] | undefined, active: (x: Side, i: number) => boolean): number {
  let [x, y] = [0, 0];
  sides?.forEach((s, i) => {
    if (!s.lean || !active(s, i)) return;
    x += s.lean.x;
    y += s.lean.y;
  });
  const size = Math.hypot(x, y);
  return size < 1e-6 ? 0 : (x < -1e-6 ? -1 : 1) * size;
}
/** Kraft auf den Träger einer Kopie in N: Schub der Kopie gegen das, was ihr Gewicht beim Beschleunigen braucht */
export const loadOf = (x: Side, left: number, push: number, pull: number): number => Math.abs(push - (x.dry + left) * pull) / x.copies;

/** Ein Abschnitt, in dem dieselben Antriebe brennen, im Vakuum mit vollem Schub */
export interface Span { time: number; dv: number; push: number; /** kg/s */ rate: number; /** Masse am Anfang und am Ende, samt allem darüber */ from: number; to: number; packs: readonly Pack[]; each: readonly number[] }
/** So läuft eine Stufe ab, wenn Leeres gleich abfällt; above = Masse darüber */
export function spansOf(s: Stage, fuel: number, packs: readonly Pack[], above: number): Span[] {
  const out: Span[] = [];
  const now = packs.map((p) => ({ ...p }));
  const sides = s.sides ?? [];
  let own = fuel;
  for (let k = 0; k < 2 * sides.length + 3; k++) {
    for (const p of now) if (p.on && p.drops && !useful(p, own)) Object.assign(p, { on: false, left: 0 });
    const team = teamOf(s, own, now);
    if (!team.main && !team.lit.some(Boolean)) break;
    const main = team.main ? s.vac / s.flow : 0;
    let ownDrain = team.main && !team.feeders ? main : 0;
    const drain = sides.map((x, i) => {
      const p = now[i]!;
      const use = team.lit[i] ? x.vac / x.flow : 0;
      if (use && p.left <= 0) { ownDrain += use; return 0; }
      return use + (team.main && p.on && p.line && p.left > 0 ? main / team.feeders : 0);
    });
    const time = Math.min(ownDrain ? own / ownDrain : Infinity, ...drain.map((d, i) => (d ? now[i]!.left / d : Infinity)));
    const each = sides.map((x, i) => (team.lit[i] ? x.vac : 0));
    const push = each.reduce((n, x) => n + x, team.main ? s.vac : 0);
    const rate = ownDrain + drain.reduce((n, d) => n + d, 0);
    const from = above + s.dry + own + sides.reduce((n, x, i) => n + (now[i]!.on ? x.dry + now[i]!.left : 0), 0);
    const to = from - rate * time;
    out.push({ time, dv: (push / rate) * Math.log(from / to), push, rate, from, to, packs: now.map((p) => ({ ...p })), each });
    own = own - ownDrain * time < 1e-3 ? 0 : own - ownDrain * time;
    drain.forEach((d, i) => { if (d) now[i]!.left = now[i]!.left - d * time < 1e-3 ? 0 : now[i]!.left - d * time; });
  }
  return out;
}
/** Seitenstapel statt nur Zusatzraketen: dann zählt jeder Abschnitt einzeln */
export const flanked = (s: Stage): boolean => !!s.sides?.some((x) => x.spot);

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
    if (flanked(s)) {
      const packs = i > a.stage ? packsOf(s) : a.packs;
      const all = s.dry + fuel + s.sides!.reduce((n, x, k) => n + (packs[k]!.on ? x.dry + packs[k]!.left : 0), 0);
      const spans = spansOf(s, fuel, packs, mass - all);
      for (const [k, span] of spans.entries()) {
        if (need <= span.dv || (last && k === spans.length - 1)) return time + (span.from * (1 - Math.exp((-need * span.rate) / span.push))) / span.rate;
        need -= span.dv;
        time += span.time;
      }
      if (last) return time + 30;
      time += 1.6;
      mass -= all;
      continue;
    }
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
    const packs = i > a.stage ? packsOf(s) : a.packs;
    const [x] = s.sides ?? [];
    dv += flanked(s) ? spansOf(s, a.fuel[i]!, packs, above).reduce((n, p) => n + p.dv, 0) : burn(s, a.fuel[i]!, above, x && packs[0]!.on ? { ...x, left: packs[0]!.left } : null);
    above += s.dry + a.fuel[i]! + (s.sides ?? []).reduce((n, y, k) => n + (packs[k]!.on ? y.dry + packs[k]!.left : 0), 0);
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
/** In der laufenden Stufe kann nichts mehr brennen */
export const burnt = (a: Ascent): boolean => a.fuel[a.stage]! <= 0 && !a.packs.some((p) => useful(p, 0));
/** Das unterste Stück ist leer und kann weg */
export const spent = (a: Ascent): boolean => a.packs.some((p) => p.on && p.drops && !useful(p, a.fuel[a.stage]!)) || (burnt(a) && !droppable(a) && a.stage < a.fuel.length - 1);
/** kein Treibstoff mehr, in keiner Stufe */
export const dry = (a: Ascent): boolean => a.stage === a.fuel.length - 1 && burnt(a);
