/** Satellit aus eigenen Teilen: Rahmen, Geräte dahinter, Flügel und Schüssel an der Seite. Was falsch zusammensteckt, schweigt. Alles erfunden. */
import type { Orbit } from './ascent.ts';
import { crownAt, kitEnd, type Design, type Issue } from './design.ts';
import { isArm } from './racks.ts';
import { finOf, sectionOf, sectionPart } from './parts.ts';
import { HIGH, lifeOf, LIFE_MAX, SERVICE, type Sat, type SatId } from './satellites.ts';
import { siteById, type SiteId } from './sites.ts';

/** So viel braucht das Funkgerät im Rahmen */
export const RADIO = 1;
/** Geräte, die Bilder machen oder lauschen, taugen nur bis hier, in km */
export const LOW_TOP = 1000;
/** weiter draussen kommt er nicht mehr zurück oder ist zu weit weg, in km */
export const FAR_TOP = 60_000;
const LOOKS: readonly SatId[] = ['sat-2', 'sat-3', 'sat-7'];

export interface Unit { section: number; name: string; watts: number; like: SatId }
export interface Kit {
  /** Nummer des Rahmens im Bauplan und des letzten Teils, das mit ihm geht */
  frame: number;
  last: number;
  /** alles zusammen in kg */
  mass: number;
  units: Unit[];
  /** Strom der Flügel und was Funk und Geräte brauchen */
  give: number;
  need: number;
  store: number;
  stay: number;
  dish: boolean;
}
/** null = kein eigener Satellit an der Spitze */
export function kitOf(d: Design): Kit | null {
  const last = kitEnd(d);
  if (last < 0) return null;
  const frame = crownAt(d);
  const kit: Kit = { frame, last, mass: 0, units: [], give: 0, need: RADIO, store: 0, stay: 0, dish: false };
  for (let section = frame; section <= last; section++) {
    const p = sectionOf(d[section]!);
    kit.mass += p.mass;
    kit.store += p.store ?? 0;
    kit.stay += p.stay ?? 0;
    if (p.like) kit.units.push({ section, name: p.name, watts: p.watts!, like: p.like });
    kit.need += p.watts ?? 0;
    for (const f of d[section]!.fins) {
      const q = finOf(f);
      if (!rides(q.kind) || isArm(f)) continue;
      kit.mass += q.mass;
      kit.give += q.watts ?? 0;
      kit.dish ||= q.kind === 'dish';
    }
  }
  return kit;
}
/** Seitenteile, die mit dem Satelliten gehen; Booster und Seitenstapel gehören zur Rakete */
export const rides = (kind: string): boolean => !['boost', 'arm', 'pod'].includes(kind);

/** Was der Satellit dort oben leistet */
export interface Run {
  does: SatId[];
  /** ohne Batterie über der Nachtseite tot: arbeitet nur jede zweite Wache */
  naps: boolean;
  /** so viele Wachen hält er */
  left: number;
  /** Geräte, die nichts bringen, mit Grund */
  idle: { name: string; section: number; why: string }[];
  /** warum er ganz schweigt */
  why: string | null;
}
/** o in km */
export function runKit(kit: Kit, o: { apo: number; peri: number }, site: SiteId = 'cape'): Run {
  const run: Run = { does: [], naps: false, left: Math.min(LIFE_MAX, lifeOf(o.peri) + kit.stay), idle: [], why: null };
  const far = o.apo > LOW_TOP;
  if (!kit.units.length) run.why = 'It works, but there is nothing on board to work with.';
  else if (!kit.give && !kit.store) run.why = 'No power on board. It went silent at once.';
  else if (kit.give && kit.give < RADIO) run.why = 'Too little power even for its radio.';
  else if (o.apo > FAR_TOP) run.why = 'Flung far away from the earth. It is no use out there.';
  else if (far && !kit.dish) run.why = 'Too far out for a whip antenna. Nobody hears it.';
  if (run.why) return run;
  // der Strom geht von vorn nach hinten; ohne Flügel hält die Batterie eine Wache
  let rest = kit.give ? kit.give - RADIO : Infinity;
  let used = RADIO;
  for (const u of kit.units) {
    const looks = LOOKS.includes(u.like);
    const why = rest < u.watts ? 'no power left for it' : looks && far ? 'too high to see anything' : !looks && o.apo < HIGH ? 'too low, it needs a high orbit'
      : SERVICE[u.like].only && SERVICE[u.like].only !== site ? `only over the pole, from ${siteById(SERVICE[u.like].only!).name}` : null;
    if (rest >= u.watts) [rest, used] = [rest - u.watts, used + u.watts];
    if (why) run.idle.push({ name: u.name, section: u.section, why });
    else if (!run.does.includes(u.like)) run.does.push(u.like);
  }
  if (!run.does.length) {
    const [x] = run.idle;
    run.why = `${x!.name}: ${x!.why}.`;
  }
  if (!kit.give) run.left = 1;
  // hoch oben ist fast immer Tag
  else run.naps = !far && kit.store < used;
  return run;
}
/** Fertig zum Eintragen; name = so heisst die Rakete */
export const ownSat = (run: Run, o: Orbit, name: string): Sat => ({
  id: 'sat-8', apo: Math.round(Math.min(o.apo, 9e8) / 1000), peri: Math.round(o.peri / 1000), left: run.left, does: run.does, ...(run.naps && { naps: true as const }), ...(name && { name })
});

/** Rat dazu; goal = die Bahn, in die er soll, in km */
export function kitAdvice(d: Design, goal: { apo: number; peri: number }, site: SiteId = 'cape'): Issue[] {
  const out: Issue[] = [];
  const kit = kitOf(d);
  const put = (text: string, section: number, fin?: number) => out.push({ level: 'warn', spot: { section, ...(fin !== undefined && { fin }) }, text });
  d.forEach((s, section) => {
    if (kit && section <= kit.last) return;
    if (sectionPart(s.id).kind === 'cargo') put(`${sectionPart(s.id).name} stays on the rocket${kit ? '' : ', it needs an Open Frame'}`, section);
    s.fins.forEach((f, fin) => { if (['panel', 'dish'].includes(finOf(f).kind)) put(`${finOf(f).name} stay${finOf(f).kind === 'dish' ? 's' : ''} on the rocket`, section, fin); });
  });
  if (!kit) return out;
  const run = runKit(kit, goal, site);
  if (run.why && !run.idle.length) put(run.why.replace(/\.$/, ''), kit.frame);
  for (const x of run.idle) put(`${x.name}: ${x.why}`, x.section);
  if (run.does.length && !kit.give) put('Battery only, dead after one watch', kit.frame);
  if (run.does.length && run.naps) put('Dark on the night side, it needs a battery', kit.frame);
  return out;
}
