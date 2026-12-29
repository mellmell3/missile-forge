/** Satelliten im Dienst: was sie der Zentrale bringen und wie lange sie leben. Alles erfunden. */
import { LOW_ORBIT, type End, type Orbit } from './ascent.ts';
import { partById, sectionPart, type SectionId } from './parts.ts';
import type { Gear } from './watch.ts';

export type SatId = 'sat-1' | 'sat-2' | 'sat-3';
export interface Sat {
  id: SatId;
  /** Höhen in km */
  apo: number;
  peri: number;
  /** so viele Wachen hält er noch */
  left: number;
}
/** Wirkung im CIC und was dort auf der Tafel steht */
export const SERVICE: Record<SatId, { gear: Partial<Gear>; does: string; code: string }> = {
  'sat-1': { gear: {}, does: 'Research only', code: 'BEACON' },
  'sat-2': { gear: { strikes: 1, helo: 1.35 }, does: 'One more air strike, faster helo', code: 'WEATHER' },
  'sat-3': { gear: { recon: 4 }, does: 'Names the first four tracks', code: 'RECON' }
};
export const isSat = (id: unknown): id is SatId => typeof id === 'string' && id in SERVICE;
export const satName = (id: SatId): string => partById(id)!.name;

/** Tiefe Bahnen bremst die Luft, hohe halten lange */
export const lifeOf = (periKm: number): number => (periKm < 160 ? 2 : periKm < 200 ? 4 : periKm < 260 ? 6 : 8);
/** Bahn taugt für diesen Satelliten: tiefster Punkt über der Luft, nicht weit neben der Vorgabe */
export function placed(id: SectionId, o: Orbit): 'good' | 'off' | null {
  if (!isSat(id) || !(o.peri >= LOW_ORBIT)) return null;
  const want = sectionPart(id).orbit! * 1000;
  return o.peri >= want * 0.7 && o.apo <= want * 1.6 ? 'good' : 'off';
}
/** Neuer Satellit löst den alten der gleichen Art ab, wenn er länger hält. Daneben ausgesetzt lebt er halb so lang. */
export function deploy(sats: Sat[], id: SatId, o: Orbit): Sat {
  const life = lifeOf(o.peri / 1000);
  const sat: Sat = { id, apo: Math.round(Math.min(o.apo, 9e8) / 1000), peri: Math.round(o.peri / 1000), left: placed(id, o) === 'good' ? life : Math.max(1, Math.floor(life / 2)) };
  const i = sats.findIndex((s) => s.id === id);
  if (i < 0) sats.push(sat);
  else if (sats[i]!.left <= sat.left) sats[i] = sat;
  return sat;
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
  for (const s of sats) {
    const more = SERVICE[s.id].gear;
    if (more.strikes) out.strikes += more.strikes;
    if (more.helo) out.helo = Math.round(out.helo * more.helo);
    if (more.recon) out.recon = Math.max(out.recon, more.recon);
  }
  return out;
}
export function parseSats(raw: unknown): Sat[] {
  const out: Sat[] = [];
  for (const s of Array.isArray(raw) ? raw : []) {
    const { id, apo, peri, left } = (s ?? {}) as Record<string, unknown>;
    const whole = (v: unknown, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= hi;
    if (isSat(id) && whole(apo, 1e6) && whole(peri, 1e6) && whole(left, 12) && !out.some((x) => x.id === id)) out.push({ id, apo, peri, left });
  }
  return out;
}

// ───────────── Bestmarken ─────────────
export interface Launch { /** höchster Punkt in km */ top: number; end: End | null; orbit: 'good' | 'off' | null; id: SatId; g: number; hand: boolean }
export interface SpaceFirst { id: string; name: string; science: number; test(l: Launch): boolean }
export const SPACE_FIRSTS: readonly SpaceFirst[] = [
  { id: 'x-pad', name: 'First liftoff', science: 6, test: (l) => l.top > 1 },
  { id: 'x-space', name: 'First in space', science: 16, test: (l) => l.top >= 100 },
  { id: 'x-orbit', name: 'First satellite', science: 40, test: (l) => !!l.orbit },
  { id: 'x-hand', name: 'Orbit flown by hand', science: 24, test: (l) => !!l.orbit && l.hand },
  { id: 'x-weather', name: 'First weather picture', science: 30, test: (l) => !!l.orbit && l.id === 'sat-2' },
  { id: 'x-recon', name: 'First film from orbit', science: 40, test: (l) => !!l.orbit && l.id === 'sat-3' }
];
/** Punkte ohne Bestmarke: auch ein Fehlstart lehrt etwas */
export const launchScience = (l: Launch): number => (l.orbit === 'good' ? 10 : l.orbit ? 7 : l.top >= 100 ? 5 : l.top > 1 ? 3 : 1);
export function newSpaceFirsts(done: string[], l: Launch): SpaceFirst[] {
  const out = SPACE_FIRSTS.filter((f) => !done.includes(f.id) && f.test(l));
  done.push(...out.map((f) => f.id));
  return out;
}
