/** Satelliten im Dienst: was sie der Zentrale bringen und wie lange sie leben. Alles erfunden. */
import { LOW_ORBIT, type End, type Orbit } from './ascent.ts';
import { partById, sectionPart, type SectionId } from './parts.ts';
import { BESIDE } from './crew.ts';
import { SPOT } from './moon.ts';
import type { SiteId } from './sites.ts';
import type { Touch } from './landing.ts';
import type { Gear } from './watch.ts';

export type SatId = 'sat-1' | 'sat-2' | 'sat-3' | 'sat-4' | 'sat-5' | 'sat-6' | 'sat-7' | 'sat-8';
/** alles, was oben auf der Rakete sitzen kann */
export type LoadId = SatId | 'cap-1' | 'cap-2' | 'moon-1';
export interface Sat {
  id: SatId;
  /** Höhen in km */
  apo: number;
  peri: number;
  /** so viele Wachen hält er noch */
  left: number;
  /** Film an Bord: nach der ersten Wache ist er voll, siehe dropFilm */
  film?: boolean;
  /** selbst gebaut: leistet dasselbe wie diese fertigen, arbeitet vielleicht nur jede zweite Wache, und heisst so */
  does?: SatId[];
  naps?: true;
  name?: string;
}
/** Wirkung im CIC und was dort auf der Tafel steht. best = von dort hält er länger, only = taugt nur von dort */
export interface Service { gear: Partial<Gear>; does: string; code: string; best?: SiteId; only?: SiteId }
export const SERVICE: Record<SatId, Service> = {
  'sat-1': { gear: {}, does: 'Research only', code: 'BEACON' },
  'sat-2': { gear: { strikes: 1, helo: 1.35 }, does: 'One more air strike, faster helo', code: 'WEATHER', best: 'west' },
  'sat-3': { gear: { recon: 4 }, does: 'Names the first four tracks', code: 'RECON', best: 'west' },
  'sat-4': { gear: { aim: 0.1 }, does: 'Guided missiles hit more often', code: 'NAV', best: 'sea' },
  'sat-5': { gear: { link: 0.5 }, does: 'Answers come twice as fast', code: 'RELAY', best: 'sea' },
  'sat-6': { gear: { early: 6 }, does: 'Six more seconds against vampires', code: 'WARNING', best: 'sea' },
  'sat-7': { gear: { esm: 1 }, does: 'Names every radar at once', code: 'FERRET', only: 'west' },
  'sat-8': { gear: {}, does: 'What you put on board', code: 'OWN' }
};
/** was ein eigener Satellit leistet, in einem Wort */
export const WORK: Record<SatId, string> = {
  'sat-1': 'beacon', 'sat-2': 'weather', 'sat-3': 'recon', 'sat-4': 'navigation', 'sat-5': 'relay', 'sat-6': 'warning', 'sat-7': 'radar ear', 'sat-8': 'own'
};
/** Wachen mehr vom besten Startplatz aus */
export const BONUS = 2;
/** hohe Bahnen stehen lange über der Flotte, tiefe ziehen einmal durch */
export const isHigh = (s: Sat): boolean => (s.id === 'sat-8' ? s.apo >= HIGH : !!sectionPart(s.id).far);
/** ab hier gilt eine Bahn für eigene Satelliten als hoch, in km */
export const HIGH = 5000;
/** schläft in dieser Wache auf der Nachtseite */
export const asleep = (s: Sat): boolean => !!s.naps && s.left % 2 === 1;
/** was er in dieser Wache leistet */
export const serves = (s: Sat): readonly SatId[] => (s.id !== 'sat-8' ? [s.id] : asleep(s) ? [] : s.does ?? []);
export const titleOf = (s: Sat): string => s.name ?? satName(s.id);
/** Kürzel auf der Tafel */
export const signOf = (s: Sat): string => (s.id !== 'sat-8' ? SERVICE[s.id].code : asleep(s) ? 'OWN DARK' : `OWN ${(s.does ?? []).map((x) => SERVICE[x].code).slice(0, 2).join(' ')}`);
export const isSat = (id: unknown): id is SatId => typeof id === 'string' && id in SERVICE;
export const satName = (id: SatId): string => partById(id)!.name;

/** Tiefe Bahnen bremst die Luft, hohe halten lange */
export const lifeOf = (periKm: number): number => (periKm < 160 ? 2 : periKm < 200 ? 4 : periKm < 260 ? 6 : 8);
/** Bahn taugt für diesen Satelliten: tiefster Punkt über der Luft, nicht weit neben der Vorgabe, richtige Richtung */
export function placed(id: SectionId, o: Orbit, site: SiteId = 'cape'): 'good' | 'off' | null {
  if (!isSat(id) || !(o.peri >= LOW_ORBIT)) return null;
  // was seine Geräte dort taugen, sagt cargo.ts
  if (id === 'sat-8') return 'good';
  const { orbit, far } = sectionPart(id);
  const { only } = SERVICE[id];
  if (only && only !== site) return 'off';
  if (far) return o.apo >= far * 900 && o.apo <= far * 2000 ? 'good' : 'off';
  return o.peri >= orbit! * 700 && o.apo <= orbit! * 1600 ? 'good' : 'off';
}
export const LIFE_MAX = 14;
/** Neuer Satellit löst den alten der gleichen Art ab, wenn er länger hält. Daneben ausgesetzt lebt er halb so lang. cells = Solarflügel */
export function deploy(sats: Sat[], id: SatId, o: Orbit, site: SiteId = 'cape', cells = 0): Sat {
  const life = lifeOf(o.peri / 1000) + (SERVICE[id].best === site ? BONUS : 0) + cells * 2;
  const sat: Sat = { id, apo: Math.round(Math.min(o.apo, 9e8) / 1000), peri: Math.round(o.peri / 1000), left: Math.min(LIFE_MAX, placed(id, o, site) === 'good' ? life : Math.max(1, Math.floor(life / 2))) };
  if (id === 'sat-3') sat.film = true;
  const i = sats.findIndex((s) => s.id === id);
  if (i < 0) sats.push(sat);
  else if (sats[i]!.left <= sat.left) sats[i] = sat;
  // der alte bleibt und bekommt den neuen Film
  else if (sat.film) sats[i]!.film = true;
  return sat;
}
/** Eigener Satellit: löst den alten eigenen immer ab, wenn er etwas leistet; ein toter kommt gar nicht erst auf die Liste */
export function deployOwn(sats: Sat[], sat: Sat): void {
  if (!sat.does?.length) return;
  const i = sats.findIndex((s) => s.id === 'sat-8');
  if (i < 0) sats.push(sat);
  else sats[i] = sat;
}
/** Nach der ersten Wache ist der Film voll: true = seine Kapsel kommt jetzt herunter */
export function dropFilm(sats: Sat[]): boolean {
  const full = sats.find((s) => s.film);
  delete full?.film;
  return !!full;
}
/** Eine Wache ist vorbei. Gibt die Satelliten zurück, die jetzt verglühen. */
export function ageAll(sats: Sat[]): Sat[] {
  for (const s of sats) s.left--;
  const gone = sats.filter((s) => s.left <= 0);
  sats.splice(0, sats.length, ...sats.filter((s) => s.left > 0));
  return gone;
}
/** Überflug: Minuten nach Wachbeginn. Je höher die Bahn, desto länger der Umlauf. */
export function passOf(s: Sat, start: number): number {
  const period = (2 * Math.PI * Math.sqrt((6371 + (s.apo + s.peri) / 2) ** 3 / 398600)) / 60;
  return Math.round(12 + ((start * 60 + s.apo * 7 + s.peri * 3) % Math.min(200, period)));
}
/** Ausrüstung samt Satelliten */
export function withSats(gear: Gear, sats: readonly Sat[]): Gear {
  const out = { ...gear };
  // zwei, die dasselbe leisten, helfen nicht doppelt
  for (const id of new Set(sats.flatMap(serves))) {
    const more = SERVICE[id].gear;
    if (more.strikes) out.strikes += more.strikes;
    if (more.helo) out.helo = Math.round(out.helo * more.helo);
    if (more.recon) out.recon = Math.max(out.recon, more.recon);
    if (more.aim) out.aim += more.aim;
    if (more.esm) out.esm = Math.min(out.esm, more.esm);
    if (more.link) out.link = Math.min(out.link, more.link);
    if (more.early) out.early += more.early;
  }
  return out;
}
/** Dienste, die man selbst zusammenstecken kann */
const SERVED: readonly SatId[] = ['sat-2', 'sat-3', 'sat-4', 'sat-5', 'sat-6', 'sat-7'];
export function parseSats(raw: unknown): Sat[] {
  const out: Sat[] = [];
  for (const s of Array.isArray(raw) ? raw : []) {
    const { id, apo, peri, left, film, does, naps, name } = (s ?? {}) as Record<string, unknown>;
    const whole = (v: unknown, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= hi;
    if (isSat(id) && whole(apo, 1e6) && whole(peri, 1e6) && whole(left, LIFE_MAX) && !out.some((x) => x.id === id)) {
      const kit = id === 'sat-8' ? SERVED.filter((x) => Array.isArray(does) && does.includes(x)) : null;
      if (kit && !kit.length) continue;
      out.push({
        id, apo, peri, left, ...(film === true && id === 'sat-3' ? { film } : {}), ...(kit && { does: kit }), ...(kit && naps === true ? { naps } : {}),
        ...(kit && typeof name === 'string' && name.trim() ? { name: name.trim().slice(0, 22) } : {})
      });
    }
  }
  return out;
}

// ───────────── Bestmarken ─────────────
export interface Launch {
  /** höchster Punkt bisher und höchster der Bahn, in km */
  top: number;
  apo: number;
  end: End | null;
  orbit: 'good' | 'off' | null;
  /** null = nichts an Bord */
  id: LoadId | null;
  site: SiteId;
  g: number;
  /** woran es lag, in einem Satz */
  why?: string | null;
  hand: boolean;
  /** Testflug: so weit neben der Mitte des Zielgebiets, in km */
  miss: number | null;
  /** Mondsonde: so weit neben dem Ziel eingeschlagen, in km; fehlt oder null = den Mond nicht erreicht */
  moon?: number | null;
  /** erste Stufe zurück; fehlt = kam nicht zurück */
  back?: Touch;
  /** Mensch an Bord; fehlt oder null = niemand */
  crew?: Crew | null;
}
/** Wie es der Besatzung erging. from = woher die Kapsel kam: aus der Bahn, von einem Sprung, vom Fluchtturm; off = km neben dem Schiff */
export interface Crew { way: 'home' | 'lost' | 'stranded'; from: 'orbit' | 'hop' | 'tower'; /** hart aufgesetzt */ rough: boolean; off: number | null; why: string | null }
/** Testflug: bis hier zählt es als Volltreffer, bis da als im Zielgebiet */
export const BULLSEYE = 20;
export const IN_AREA = 100;
export interface SpaceFirst { id: string; name: string; science: number; test(l: Launch): boolean }
export const SPACE_FIRSTS: readonly SpaceFirst[] = [
  { id: 'x-pad', name: 'First liftoff', science: 6, test: (l) => l.top > 1 },
  { id: 'x-space', name: 'First in space', science: 16, test: (l) => l.top >= 100 },
  { id: 'x-orbit', name: 'First satellite', science: 40, test: (l) => !!l.orbit },
  { id: 'x-hand', name: 'Orbit flown by hand', science: 24, test: (l) => !!l.orbit && l.hand },
  { id: 'x-weather', name: 'First weather picture', science: 30, test: (l) => !!l.orbit && l.id === 'sat-2' },
  { id: 'x-recon', name: 'First film from orbit', science: 40, test: (l) => !!l.orbit && l.id === 'sat-3' },
  { id: 'x-polar', name: 'First orbit over the pole', science: 30, test: (l) => !!l.orbit && l.site === 'west' },
  { id: 'x-high', name: 'First high orbit', science: 50, test: (l) => !!l.orbit && l.apo >= 5000 },
  { id: 'x-range', name: 'First ocean test shot', science: 30, test: (l) => l.miss !== null && l.miss <= IN_AREA },
  { id: 'x-bull', name: 'First bullseye', science: 30, test: (l) => l.miss !== null && l.miss <= BULLSEYE },
  // kein Start: siehe markCatch
  { id: 'x-catch', name: 'First film caught in the air', science: 40, test: () => false },
  { id: 'x-legs', name: 'First stage back on its feet', science: 60, test: (l) => l.back === 'dot' || l.back === 'pad' },
  { id: 'x-dot', name: 'First landing on the dot', science: 40, test: (l) => l.back === 'dot' },
  { id: 'x-moon', name: 'First on the moon', science: 80, test: (l) => typeof l.moon === 'number' },
  { id: 'x-spot', name: 'First hit on the marked spot', science: 50, test: (l) => typeof l.moon === 'number' && l.moon <= SPOT },
  { id: 'x-man', name: 'First man in space and back', science: 40, test: (l) => l.crew?.way === 'home' && l.top >= 100 },
  { id: 'x-round', name: 'First man in orbit and back', science: 60, test: (l) => l.crew?.way === 'home' && l.crew.from === 'orbit' },
  { id: 'x-deck', name: 'First splashdown beside the ship', science: 40, test: (l) => l.crew?.way === 'home' && l.crew.off !== null && l.crew.off <= BESIDE },
  { id: 'x-tower', name: 'First crew saved by the tower', science: 24, test: (l) => l.crew?.way === 'home' && l.crew.from === 'tower' }
];
/** Kapsel trocken gefangen: Bestmarke, wenn es die erste ist */
export function markCatch(done: string[]): SpaceFirst[] {
  if (done.includes('x-catch')) return [];
  done.push('x-catch');
  return SPACE_FIRSTS.filter((f) => f.id === 'x-catch');
}
/** Punkte ohne Bestmarke: auch ein Fehlstart lehrt etwas */
export const launchScience = (l: Launch): number => (l.end === 'dud' ? 0 : l.crew?.way === 'home' ? (l.crew.from === 'orbit' ? 14 : l.top >= 100 ? 8 : 4) : typeof l.moon === 'number' ? (l.moon <= SPOT ? 20 : 14) : l.orbit === 'good' || (l.miss !== null && l.miss <= BULLSEYE) ? 10 : l.orbit || (l.miss !== null && l.miss <= IN_AREA) ? 7 : l.top >= 100 ? 5 : l.top > 1 ? 3 : 1);
export function newSpaceFirsts(done: string[], l: Launch): SpaceFirst[] {
  const out = SPACE_FIRSTS.filter((f) => !done.includes(f.id) && f.test(l));
  done.push(...out.map((f) => f.id));
  return out;
}
