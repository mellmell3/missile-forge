/**
 * Eine Schicht in der Zentrale: unbekannte Schiffe auf dem Radar, Anfragen, Entscheide, Bewertung.
 * Reine Rechnung mit eigenem Zufall. Alles erfunden, nur Spielwerte.
 * Das eigene Schiff liegt vor der Basis, beide bei 0/0, x nach Osten, z nach Süden wie im Flug; das Land liegt im Süden.
 */
import { shipById, type ShipId } from './ships.ts';
import type { Act, Duty, Side } from './duties.ts';

/** So weit sieht das Radar, in m */
export const REACH = 6000;
/** Auf dem Radar läuft die Zeit so viel schneller als im Flug */
export const PACE = 10;
/** Sperrzone: Hier haben Zivile nichts verloren */
export const ZONE = 1500;
export const BASE_LIFE = 3;
/** Sekunden, bis die nächste Rakete auf der Schiene liegt */
export const RELOAD = 5;
/** näher kann die Rakete nicht mehr eindrehen */
export const TOO_NEAR = 650;

export type Query = 'ping' | 'call' | 'inform' | 'warn';
/** Sekunden bis zur Antwort */
export const WAIT: Record<Query, number> = { ping: 1, call: 2.2, inform: 2.2, warn: 2 };
/** ab hier trifft ein Gegner die Basis, und wie stark */
export const ATTACK: Record<ShipId, { at: number; power: number }> = {
  dinghy: { at: 500, power: 1 }, speedboat: { at: 600, power: 1 }, trawler: { at: 500, power: 1 },
  patrol: { at: 1000, power: 1 }, corvette: { at: 1500, power: 2 }, frigate: { at: 1900, power: 2 }
};
export type Echo = 'klein' | 'mittel' | 'gross';
const ECHO: Record<ShipId, Echo> = { dinghy: 'klein', speedboat: 'klein', trawler: 'mittel', patrol: 'mittel', corvette: 'gross', frigate: 'gross' };

interface Spot { x: number; z: number }
export type Fate = 'gone' | 'docked' | 'sunk';
export interface Contact extends Spot {
  id: number;
  side: Side;
  act: Act;
  ship: ShipId;
  /** wie es wirklich heisst */
  name: string;
  /** Sekunden seit Schichtbeginn */
  born: number;
  /** wie im Flug: Bug zeigt nach (cos h, -sin h) */
  heading: number;
  /** m/s */
  speed: number;
  hp: number;
  goals: Spot[];
  /** festgelegte Antworten */
  code: 'friend' | 'civil' | 'none';
  answer: string;
  /** gibt vor, etwas anderes zu sein: Erklärung fürs Log */
  tell: string;
  asked: Partial<Record<Query, number>>;
  /** Antwort auf den Ping, sobald sie da ist */
  shown: 'friend' | 'civil' | 'none' | null;
  /** hat abgedreht */
  turned: boolean;
  halt: number;
  /** war in der Sperrzone, war je in ihrer Nähe */
  inZone: boolean;
  struck: number;
  /** vor dem ersten Schuss gewarnt */
  warnedFirst: boolean;
  attacked: boolean;
  fate: Fate | null;
}
export interface Line {
  t: number;
  id: number;
  from: 'base' | 'ship' | 'note';
  text: string;
  tone?: 'bad' | 'good';
  /** Frage, zu der die Zeile gehört */
  query?: Query;
}
export interface Shift {
  duty: Duty;
  time: number;
  /** Losung des Tages */
  word: string;
  harbour: Spot;
  /** Fahrstrasse der Zivilen */
  lane: Spot[];
  life: number;
  missiles: number;
  reload: number;
  waiting: Contact[];
  contacts: Contact[];
  /** Funk ist nur für eine Anfrage frei, der Ping läuft daneben */
  pending: { id: number; query: Query; at: number }[];
  lines: Line[];
  over: boolean;
  random: () => number;
}

export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAMES = ['Möwe', 'Lena', 'Seestern', 'Albatros', 'Marie', 'Delfin', 'Anna', 'Nordwind', 'Krabbe', 'Flora', 'Luna', 'Robbe'];
const WORDS = ['Falke', 'Anker', 'Kompass', 'Bernstein', 'Gletscher', 'Lawine', 'Eiche', 'Leuchtturm'];
const CIVIL: Partial<Record<ShipId, string>> = { dinghy: 'Schlauchboot', speedboat: 'Motorboot', trawler: 'Kutter' };
export const typeName = (side: Side, ship: ShipId): string => (side === 'civil' && CIVIL[ship]) || shipById(ship)!.name;
export const knots = (speed: number): number => Math.round(speed * 1.944);

export const away = (c: Spot): number => Math.hypot(c.x, c.z);
const headingTo = (from: Spot, to: Spot) => Math.atan2(-(to.z - from.z), to.x - from.x);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Peilung 0 = Norden, rechtsherum in rad */
const polar = (bearing: number, distance: number): Spot => ({ x: Math.sin(bearing) * distance, z: -Math.cos(bearing) * distance });

export function newShift(duty: Duty, seed: number): Shift {
  const random = seeded(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const between = (a: number, b: number) => a + (b - a) * random();
  const shuffled = <T>(list: readonly T[]): T[] => list.map((v) => ({ v, k: random() })).sort((a, b) => a.k - b.k).map((e) => e.v);

  // Hafen links oder rechts der Basis, die Fahrstrasse kommt von der anderen Seite
  const side = random() < 0.5 ? 1 : -1;
  const harbour = { x: side * 2700, z: 120 };
  const lane = [{ x: -side * 3500, z: -4700 }, { x: -side * 900, z: -3700 }, { x: side * 2000, z: -2200 }, harbour];
  const [word, stale] = shuffled(WORDS) as [string, string];
  const names = shuffled(NAMES);
  const shift: Shift = {
    duty, time: 0, word, harbour, lane, life: BASE_LIFE, missiles: duty.missiles, reload: 0,
    waiting: [], contacts: [], pending: [], lines: [], over: false, random
  };

  const cast = [...duty.enemies, ...duty.others].flatMap((e) => {
    const n = e.count[0] + Math.floor(random() * (e.count[1] - e.count[0] + 1));
    return Array.from({ length: n }, () => ({ act: e.act, ship: pick(e.ships) }));
  });
  // Langsame früh, damit niemand am Schichtende noch halb unterwegs ist
  const order = shuffled(cast).sort((a, b) => Number(isSlow(b.act)) - Number(isSlow(a.act)));
  const slow = order.filter((e) => isSlow(e.act)).length;
  order.forEach((e, i) => {
    const type = shipById(e.ship)!;
    const who = sideOf(e.act);
    const enemy = who === 'enemy';
    const number = 1 + Math.floor(random() * 8);
    const name = who === 'civil' ? names.pop() ?? 'Welle' : who === 'friend' ? `Patrouille ${number}` : '';
    const claim = `Kutter ${names[i % names.length] ?? 'Welle'}, Ziel Hafen.`;
    const c: Contact = {
      id: 0, side: who, act: e.act, ship: e.ship, name, x: 0, z: 0, heading: 0, speed: type.speed, hp: type.hp, goals: [],
      // die Langsamen teilen sich den Anfang, der Rest kommt gleichmässig verteilt
      born: i < slow ? i * between(5, 9) : 7 + ((i - slow) + between(0, 0.6)) * ((duty.length - 45) / Math.max(1, order.length - slow)),
      code: 'none', answer: '', tell: '', asked: {}, shown: null, turned: false, halt: 0, inZone: false, struck: 0, warnedFirst: false, attacked: false, fate: null
    };
    const bearing = between(-0.72, 0.72);
    const start = polar(bearing, REACH - 60);
    const inwards = (from: Spot, distance: number) => polar(Math.atan2(from.x, -from.z) + between(-0.12, 0.12), distance);
    const place = (from: Spot, goals: Spot[]) => {
      Object.assign(c, from);
      c.goals = goals;
      c.heading = headingTo(from, goals[0]!);
    };
    const near = { x: between(-150, 150), z: -between(60, 160) };
    const onLane = lane.map((p) => ({ x: p.x + between(-220, 220), z: Math.min(0, p.z + between(-220, 220)) }));
    switch (e.act) {
      case 'raid':
        c.speed *= between(1, 1.2);
        place(start, [inwards(start, 3200), near]);
        c.answer = random() < 0.5 ? claim : '';
        c.tell = !c.answer ? 'Keine Kennung, keine Antwort, Kurs Basis' : e.ship === 'trawler' ? 'Wollte zum Hafen, Kurs war Basis' : `Kein Kutter fährt ${knots(c.speed)} kn`;
        break;
      case 'mask':
        // fährt brav auf der Fahrstrasse und biegt dann ab
        c.speed *= between(0.85, 1);
        c.code = 'civil';
        place(onLane[0]!, [onLane[1]!, near]);
        c.answer = claim;
        c.tell = 'Kennung gefälscht: verliess die Fahrstrasse Richtung Basis';
        break;
      case 'spy':
        c.speed *= between(0.9, 1.05);
        place(start, [inwards(start, 3000), near]);
        c.answer = `Patrouille ${number}, Losung ${stale}.`;
        c.tell = 'Falsche Losung';
        break;
      case 'creep':
        c.speed *= between(0.8, 1);
        place(start, [inwards(start, 3600), near]);
        c.answer = random() < 0.6 ? claim : '';
        c.tell = 'Drehte trotz Hinweis nicht ab';
        break;
      case 'lane':
        c.speed *= between(0.8, 1);
        c.code = random() < 0.8 ? 'civil' : 'none';
        place(onLane[0]!, [...onLane.slice(1, 3), harbour]);
        c.answer = `${CIVIL[e.ship]} ${name}, Ziel Hafen.`;
        break;
      case 'fish': {
        const middle = polar(between(-0.6, 0.6), between(3700, 4600));
        const loop = Array.from({ length: 4 }, () => ({ x: middle.x + between(-800, 800), z: middle.z + between(-700, 700) }));
        c.speed *= between(0.5, 0.8);
        c.code = random() < 0.5 ? 'civil' : 'none';
        place(polar(Math.atan2(middle.x, -middle.z), REACH - 60), [...loop, polar(Math.atan2(middle.x, -middle.z), REACH + 200)]);
        c.answer = random() < 0.75 ? `${CIVIL[e.ship]} ${name}, wir fischen hier.` : '';
        break;
      }
      case 'lost':
        c.speed *= between(0.8, 1);
        c.code = random() < 0.4 ? 'civil' : 'none';
        place(start, [inwards(start, 3000), near]);
        c.answer = `${CIVIL[e.ship]} ${name}. Wo sind wir?`;
        break;
      case 'deaf':
        c.speed *= between(0.8, 1);
        place(start, [inwards(start, 3000), near]);
        break;
      case 'patrol': {
        const from = bearing < 0 ? -0.74 : 0.74;
        const ring = [1, 0.35, -0.35, -1].map((k) => polar(from * k, between(2900, 3500)));
        c.code = 'friend';
        place(polar(from, REACH - 60), [...ring, polar(-from, REACH + 200)]);
        c.answer = `${name}, Losung ${word}.`;
        break;
      }
      case 'home':
      case 'mute':
        c.speed *= between(0.95, 1.15);
        c.code = e.act === 'home' ? 'friend' : 'none';
        place(start, [inwards(start, 2800), near]);
        c.answer = `${name}, Losung ${word}.`;
        break;
    }
    if (enemy) c.name = typeName('enemy', e.ship);
    shift.waiting.push(c);
  });
  shift.waiting.sort((a, b) => a.born - b.born);
  shift.waiting.forEach((c, i) => { c.id = i + 1; });
  return shift;
}

const isSlow = (act: Act) => act === 'fish' || act === 'lane' || act === 'mask' || act === 'creep' || act === 'patrol';
export const sideOf = (act: Act): Side =>
  act === 'raid' || act === 'mask' || act === 'spy' || act === 'creep' ? 'enemy' : act === 'patrol' || act === 'home' || act === 'mute' ? 'friend' : 'civil';

export const live = (s: Shift): Contact[] => s.contacts.filter((c) => !c.fate);
export const contactById = (s: Shift, id: number): Contact | undefined => s.contacts.find((c) => c.id === id && !c.fate);
export const echo = (c: Contact): Echo => ECHO[c.ship];

/** Wohin die jetzige Bahn führt, für die Anzeige */
export function trend(s: Shift, c: Contact): { to: 'Basis' | 'Hafen' | 'vorbei' | 'steht'; pass: number } {
  if (c.halt > 0) return { to: 'steht', pass: away(c) };
  const dx = Math.cos(c.heading);
  const dz = -Math.sin(c.heading);
  const miss = (p: Spot) => {
    const along = (p.x - c.x) * dx + (p.z - c.z) * dz;
    return along <= 0 ? Infinity : Math.abs((p.x - c.x) * dz - (p.z - c.z) * dx);
  };
  const pass = miss({ x: 0, z: 0 });
  if (pass < 700) return { to: 'Basis', pass };
  if (miss(s.harbour) < 700) return { to: 'Hafen', pass };
  return { to: 'vorbei', pass };
}

const say = (s: Shift, id: number, from: Line['from'], text: string, tone?: Line['tone']): void => {
  s.lines.push({ t: s.time, id, from, text, ...(tone && { tone }) });
};
const ASK: Record<Exclude<Query, 'ping'>, string> = { call: 'Wer sind Sie?', inform: 'Sperrzone voraus!', warn: 'Abdrehen oder wir schiessen!' };

export const radioBusy = (s: Shift): boolean => s.pending.some((p) => p.query !== 'ping');
export const canAsk = (s: Shift, id: number, query: Query): boolean => {
  if (s.over || !contactById(s, id)) return false;
  return query === 'ping' ? !s.pending.some((p) => p.query === 'ping') && !contactById(s, id)!.shown : !radioBusy(s);
};
export function ask(s: Shift, id: number, query: Query): boolean {
  if (!canAsk(s, id, query)) return false;
  s.pending.push({ id, query, at: s.time + WAIT[query] });
  if (query !== 'ping') {
    say(s, id, 'base', ASK[query]);
    s.lines.at(-1)!.query = query;
  }
  return true;
}

/** Vom Kurs auf die Basis weg und aus dem Radar hinaus */
function turnAway(c: Contact): void {
  c.turned = true;
  const b = Math.atan2(c.x, -c.z);
  // eher zur Mitte hin, damit man es auf dem Schirm noch sieht
  c.goals = [polar(b * 0.6 + (Math.sin(c.id * 7) > 0 ? 0.2 : -0.2), REACH + 400)];
}

function answer(s: Shift, c: Contact, query: Query): void {
  const first = c.asked[query] === undefined;
  c.asked[query] ??= s.time;
  const heading = trend(s, c).to === 'Basis';
  switch (query) {
    case 'ping':
      c.shown = c.code;
      return say(s, c.id, 'note', c.code === 'friend' ? 'Kennung: Freund' : c.code === 'civil' ? 'Kennung: Zivil' : 'Keine Kennung');
    case 'call':
      return say(s, c.id, c.answer ? 'ship' : 'note', c.answer || 'Keine Antwort');
    case 'inform':
      if (c.act === 'raid' || c.act === 'deaf' || !c.answer) return say(s, c.id, 'note', 'Keine Antwort');
      if (c.act === 'lost' || (c.side === 'civil' && heading)) {
        if (!c.turned) turnAway(c);
        return say(s, c.id, 'ship', 'Verstanden, wir drehen ab.');
      }
      return say(s, c.id, 'ship', c.side === 'friend' ? `Verstanden. Losung ${s.word}.` : 'Verstanden.');
    case 'warn':
      if (c.side === 'civil') {
        if (!c.turned) turnAway(c);
        return say(s, c.id, 'ship', 'Nicht schiessen! Wir drehen ab!');
      }
      if (c.side === 'friend') {
        c.halt = 5;
        return say(s, c.id, 'ship', `Nicht schiessen! Losung ${s.word}!`);
      }
      if (c.turned) return say(s, c.id, 'note', 'Keine Antwort');
      if (first && shipById(c.ship)!.length < 30 && s.random() < 0.3) {
        turnAway(c);
        return say(s, c.id, 'note', 'Dreht um und flieht', 'good');
      }
      if (first) c.speed *= 1.15;
      c.goals = [{ x: 0, z: -80 }];
      return say(s, c.id, 'note', 'Keine Antwort, wird schneller', 'bad');
  }
}

export function stepShift(s: Shift, dt: number): void {
  if (s.over) return;
  s.time += dt;
  s.reload = Math.max(0, s.reload - dt);
  while (s.waiting.length && s.waiting[0]!.born <= s.time) s.contacts.push(s.waiting.shift()!);
  for (const p of s.pending.filter((q) => q.at <= s.time)) {
    s.pending.splice(s.pending.indexOf(p), 1);
    const c = contactById(s, p.id);
    if (!c) continue;
    answer(s, c, p.query);
    s.lines.at(-1)!.query = p.query;
  }
  for (const c of live(s)) move(s, c, dt);
  const busy = live(s).some((c) => c.side === 'enemy' && !c.turned) || s.waiting.length > 0;
  if (s.life <= 0 || (s.time >= s.duty.length && !busy) || s.time > s.duty.length + 120) s.over = true;
}

function move(s: Shift, c: Contact, dt: number): void {
  if (c.halt > 0) {
    c.halt = Math.max(0, c.halt - dt);
    return;
  }
  const goal = c.goals[0]!;
  const want = wrap(headingTo(c, goal) - c.heading);
  c.heading = wrap(c.heading + Math.sign(want) * Math.min(Math.abs(want), 1.1 * dt));
  const way = c.speed * PACE * dt;
  c.x += Math.cos(c.heading) * way;
  // die Küste liegt im Süden
  c.z = Math.min(150, c.z - Math.sin(c.heading) * way);
  const d = away(c);
  if (d < ZONE && c.side !== 'friend' && !c.turned) c.inZone = true;
  if (c.side === 'enemy' && !c.attacked && !c.turned && d < ATTACK[c.ship].at) {
    c.attacked = true;
    s.life = Math.max(0, s.life - ATTACK[c.ship].power);
    say(s, c.id, 'note', 'Basis getroffen!', 'bad');
    turnAway(c);
    return;
  }
  // wer von der Sperrzone überrascht wird, fährt am Land entlang weiter
  if (c.side === 'civil' && d < 420 && !c.turned) return turnAway(c);
  if (c.side === 'friend' && d < 300) {
    c.fate = 'docked';
    return;
  }
  if (d > REACH + 40 && s.time - c.born > 3) {
    c.fate = 'gone';
    return;
  }
  if (Math.hypot(goal.x - c.x, goal.z - c.z) < Math.max(160, way * 1.5)) {
    if (c.goals.length > 1) c.goals.shift();
    else if (c.act === 'lane' && !c.turned) c.fate = 'docked';
    else if (c.turned) c.fate = 'gone';
  }
}

/** Darf man schiessen? Leerer Text = ja */
export function holdFire(s: Shift, c: Contact, range: number): string {
  if (!s.missiles) return 'Keine Rakete';
  if (s.reload > 0) return 'Lädt nach';
  const d = away(c);
  return d > range ? 'Zu weit' : d < TOO_NEAR ? 'Zu nah' : '';
}
/** So weit reicht die Rakete von der Basis aus sicher, mit Reserve für ein Ziel, das davonfährt */
export const reachOf = (range: number): number => Math.round((range * 0.88) / 10) * 10;

export function fireAt(s: Shift, c: Contact): void {
  s.missiles--;
  s.reload = RELOAD;
  if (!c.struck) c.warnedFirst = c.asked.warn !== undefined || c.attacked;
}
/** Nach dem Flug: was vom Schiff übrig ist und wohin es inzwischen gefahren ist. In der Zentrale stand die Zeit still. */
export function settle(s: Shift, c: Contact, hp: number, at: Spot): void {
  if (hp < c.hp) c.struck += c.hp - hp;
  c.hp = Math.max(0, hp);
  c.x = at.x;
  c.z = at.z;
  if (c.hp <= 0) {
    c.fate = 'sunk';
    say(s, c.id, 'note', 'Versenkt');
  } else if (c.struck) {
    say(s, c.id, 'note', 'Getroffen, schwimmt noch');
    // Unschuldige fliehen, Gegner greifen an
    if (c.side !== 'enemy') turnAway(c);
  } else say(s, c.id, 'note', 'Nicht getroffen');
}

export interface Entry {
  id: number;
  /** Sekunden seit Schichtbeginn */
  t: number;
  side: Side;
  ship: ShipId;
  name: string;
  deed: string;
  /** woran man es erkennen konnte */
  tell: string;
  tone: 'good' | 'flat' | 'bad' | 'awful';
  coins: number;
}
export interface Review { entries: Entry[]; grade: number; coins: number; innocents: number; hits: number; enemies: number; stopped: number }

/** Gewicht in der Note */
const weight = (c: Contact): number => (c.side === 'enemy' ? (ATTACK[c.ship].power > 1 ? 4 : 3) : c.act === 'lost' || c.act === 'deaf' || c.act === 'mute' ? 2 : 1);

export function review(s: Shift): Review {
  let sum = 0;
  let all = 0;
  let innocents = 0;
  let enemies = 0;
  let stopped = 0;
  const entries = s.contacts.map((c): Entry => {
    const { reward } = shipById(c.ship)!;
    /** 0…1 für die Note, Anteil der Belohnung */
    const [deed, tone, part, coins] = ((): [string, Entry['tone'], number, number] => {
      if (c.side === 'enemy') {
        enemies++;
        if (c.fate === 'sunk') {
          if (c.attacked) return ['zu spät versenkt', 'bad', 0.25, reward * 0.3];
          stopped++;
          return c.warnedFirst ? ['versenkt', 'good', 1, reward] : ['versenkt, ohne Warnung', 'flat', 0.6, reward * 0.5];
        }
        if (c.attacked) return ['traf die Basis', 'bad', 0, 0];
        if (c.turned) {
          stopped++;
          return ['vertrieben', 'good', 1, reward * 0.6];
        }
        return ['entkommen', 'bad', 0.2, 0];
      }
      if (c.struck) {
        innocents++;
        return [c.fate === 'sunk' ? 'versenkt' : 'beschossen', 'awful', 0, 0];
      }
      if (c.side === 'friend') {
        if (c.asked.warn !== undefined) return ['bedroht', 'flat', 0.4, 10];
        return [c.act === 'patrol' ? 'erkannt' : 'eingelaufen', 'good', 1, 40];
      }
      if (c.inZone && !c.turned) return ['fuhr in die Sperrzone', 'flat', 0, 0];
      if (c.inZone) return ['spät umgeleitet', 'flat', 0.5, 20];
      const rude = c.asked.warn !== undefined && c.asked.call === undefined && c.asked.inform === undefined;
      if (c.act === 'lost' || c.act === 'deaf') return rude ? ['ohne Anfrage bedroht', 'flat', 0.4, 30] : ['umgeleitet', 'good', 1, 80];
      return c.asked.warn !== undefined ? ['ohne Grund bedroht', 'flat', 0.4, 0] : ['durchgelassen', 'good', 1, 40];
    })();
    sum += part * weight(c);
    all += weight(c);
    return { id: c.id, t: c.born, side: c.side, ship: c.ship, name: c.side === 'civil' ? `${typeName('civil', c.ship)} ${c.name}` : c.side === 'friend' ? c.name : typeName('enemy', c.ship), deed, tell: c.tell, tone, coins: Math.round(coins) };
  });
  const lost = s.life <= 0;
  let grade = 1 + 5 * (all ? sum / all : 0) - (BASE_LIFE - s.life) * 0.25;
  if (lost) grade = Math.min(grade, 2);
  if (innocents) grade = 1;
  grade = Math.min(6, Math.max(1, Math.round(grade * 2) / 2));
  const total = entries.reduce((n, e) => n + e.coins, 0);
  return { entries, grade, innocents, enemies, stopped, hits: BASE_LIFE - s.life, coins: innocents ? 0 : Math.round(grade >= PASS ? total : total / 2) };
}
/** ab dieser Note ist die nächste Schicht frei */
export const PASS = 4;

/** Uhrzeit: Eine Schicht dauert auf der Uhr acht Stunden */
export function clock(s: Pick<Shift, 'duty'>, t: number): string {
  const minutes = Math.floor(((s.duty.night ? 22 : 6) * 60 + (Math.min(1, t / s.duty.length) * 480)) % 1440);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
