/** Forschung: vom Zweiten Weltkrieg bis heute. Projekte kosten Forschungspunkte und geben Teile, Flugzeuge oder Ausrüstung frei. */
import { jetNeeded, type JetTier } from './jets.ts';
import { PARTS, type Metal, type PartId } from './parts.ts';
import type { Design } from './design.ts';
import { DUTIES, type DutyId } from './duties.ts';
import { SHIPS, type TargetId } from './ships.ts';
import { BASIC_GEAR, type Gear } from './watch.ts';

export type Lane = 'warhead' | 'airframe' | 'fins' | 'engine' | 'stage' | 'brain' | 'air' | 'cic' | 'space';
export const LANES: readonly { id: Lane; name: string }[] = [
  { id: 'warhead', name: 'Warheads' }, { id: 'airframe', name: 'Airframe' }, { id: 'fins', name: 'Fins' }, { id: 'engine', name: 'Propulsion' },
  { id: 'stage', name: 'Staging' }, { id: 'brain', name: 'Guidance' }, { id: 'air', name: 'Aircraft' }, { id: 'cic', name: 'CIC' }, { id: 'space', name: 'Space' }
];
export const ERAS: readonly { from: number; name: string }[] = [
  { from: 1944, name: 'World War II' }, { from: 1948, name: 'Early Jet Age' }, { from: 1956, name: 'Space Race' }, { from: 1964, name: 'Vietnam Era' },
  { from: 1972, name: 'D\u00e9tente' }, { from: 1980, name: 'Late Cold War' }, { from: 1990, name: 'Digital Age' }, { from: 2006, name: 'Today' }
];
export const eraOf = (year: number): number => ERAS.findLastIndex((e) => year >= e.from);

export interface Tech {
  id: string;
  lane: Lane;
  year: number;
  name: string;
  /** ein Satz fürs Dossier */
  about: string;
  /** 0 = von Anfang an da */
  cost: number;
  needs: readonly string[];
  parts?: readonly PartId[];
  metals?: readonly Metal[];
  jet?: JetTier;
  /** verbessert die Ausrüstung im CIC */
  gear?: Partial<Gear>;
}
const LETTERS: Record<string, Lane> = { w: 'warhead', a: 'airframe', f: 'fins', e: 'engine', s: 'stage', b: 'brain', p: 'air', c: 'cic', r: 'space' };
const t = (id: string, year: number, name: string, cost: number, needs: string, about: string, gives: Pick<Tech, 'parts' | 'metals' | 'jet' | 'gear'> = {}): Tech =>
  ({ id, lane: LETTERS[id[0]!]!, year, name, cost, needs: needs.split(' ').filter(Boolean), about, ...gives });

/** Der Buchstabe der Kennung ist die Reihe: w Spitzen, a Rumpf, f Flossen, e Antrieb, s Stufen, b Lenkung, p Flugzeuge, c Zentrale, r Weltraum */
export const TECHS: readonly Tech[] = [
  t('w0', 1944, 'Blast Warhead', 0, '', 'A bomb with a television eye. It is a start.', { parts: ['nose-1', 'nose-14'] }),
  t('w1', 1945, 'Booster Charge', 8, 'w0', 'Stack more explosive behind the warhead.', { parts: ['charge-1'] }),
  t('w2', 1950, 'Ogive Nose', 16, 'w0 p1', 'Slim noses cut the air instead of pushing it.', { parts: ['nose-2'] }),
  t('w3', 1961, 'Heavy Blast', 34, 'w2 p3', 'For ships that shrug off the small stuff.', { parts: ['nose-3', 'charge-2'] }),
  t('w13', 1963, 'Rocket Torpedo', 40, 'w3', 'Flies there, swims the rest. No gun can stop it under water.', { parts: ['nose-12'] }),
  t('w4', 1965, 'Spike Nose', 40, 'w2', 'Borrowed from supersonic test aircraft.', { parts: ['nose-5'] }),
  t('w10', 1966, 'Radar Hunter', 46, 'w2', 'Listens for enemy radar and flies straight down the beam.', { parts: ['nose-9'] }),
  t('w5', 1968, 'Wound Casing', 48, 'w3', 'Steel wire around the biggest charge yet.', { parts: ['charge-3', 'bus-1'] }),
  t('w11', 1971, 'Submunitions', 56, 'w3', 'Many small bangs instead of one big one.', { parts: ['nose-10', 'bus-2'] }),
  t('w6', 1978, 'Penetrator', 66, 'w3 w4', 'Goes through the hull first, then goes off.', { parts: ['nose-6'] }),
  t('w7', 1985, 'Capital Ship Warhead', 84, 'w5 p4', 'Built for frigates and anything bigger.', { parts: ['nose-4'] }),
  t('w8', 1997, 'Tandem Charge', 100, 'w6', 'Two warheads, a fraction of a second apart.', { parts: ['nose-7'] }),
  t('w12', 2012, 'Microwave Head', 118, 'w8', 'Burns out circuits, not people.', { parts: ['nose-11'] }),
  t('w9', 2014, 'Faceted Warhead', 130, 'w8', 'Half the weight of the old heads, nearly the same punch.', { parts: ['nose-8'] }),

  t('a0', 1944, 'Riveted Airframe', 0, '', 'Aluminum tube, rivets and a fuel tank.', { parts: ['body-1', 'ballast-1', 'body-6', 'arm-1', 'strut-1', 'truss-1'] }),
  t('a1', 1947, 'Standard Tank', 10, 'a0', 'One longer tank instead of two short ones.', { parts: ['body-2', 'tail-1'] }),
  t('a2', 1951, 'Steel Casing', 16, 'a0', 'Heavy, but splinters bounce off.', { metals: ['steel'] }),
  t('a3', 1957, 'Long Tank', 26, 'a1', 'Most fuel per foot.', { parts: ['body-3', 'truss-2', 'body-7', 'body-8'] }),
  t('a4', 1966, 'Titanium', 42, 'a2', 'Lighter than steel, tougher than aluminum.', { metals: ['titan'] }),
  t('a5', 1979, 'Carbon Fiber', 62, 'a4', 'The lightest hull there is. Fragile.', { metals: ['carbon'] }),
  t('a6', 1989, 'Stealth Skin', 92, 'a5 p4', 'Enemy guns see the missile much later.', { metals: ['stealth'] }),
  t('a7', 1999, 'Composite Tank', 104, 'a5 a3', 'Wound shell, more fuel, less weight.', { parts: ['body-4'] }),

  t('f0', 1944, 'Tail Fins', 0, '', 'Four fins and a pair of strakes.', { parts: ['fin-1', 'wing-1', 'fin-6'] }),
  t('f1', 1949, 'Swept Surfaces', 14, 'f0', 'Delta wings and wider fins from the jet designers.', { parts: ['fin-2', 'wing-2'] }),
  t('f2', 1958, 'Cross Wings', 26, 'f1', 'Big wings for hard turns.', { parts: ['wing-3', 'joint-1'] }),
  t('f7', 1954, 'Air Brakes', 20, 'f1', 'Perforated flaps from old dive bombers. Slow down, turn tighter.', { parts: ['brake-1'] }),
  t('f8', 1955, 'Folding Fins', 18, 'f1', 'Lie flat along the hull. They fit the hangar of a submarine.', { parts: ['fin-5'] }),
  t('f3', 1966, 'Ring Wing', 36, 'f2', 'A wing without tips.', { parts: ['wing-4'] }),
  t('f4', 1972, 'Grid Fins', 52, 'f2', 'Lattice fins bite even at odd angles.', { parts: ['fin-3', 'rcs-1'] }),
  t('f5', 1980, 'Folding Wings', 68, 'f3', 'Wings that open after release.', { parts: ['wing-5'] }),
  t('f6', 1992, 'Canards', 88, 'f4', 'Small fins at the nose for quick corrections.', { parts: ['fin-4'] }),

  t('e0', 1944, 'Solid Motor', 0, '', 'Lights once, burns out, done.', { parts: ['engine-1', 'engine-10'] }),
  t('e1', 1945, 'Pulsejet', 8, 'e0', 'A buzzing pipe that sips cheap fuel.', { parts: ['engine-6'] }),
  t('e2', 1950, 'Bell Nozzle', 18, 'e0', 'Shaped nozzles turn heat into speed.', { parts: ['engine-2', 'mount-2'] }),
  t('e3', 1957, 'Turbojet', 28, 'e1', 'A small jet engine for long trips.', { parts: ['engine-4', 'engine-11'] }),
  t('e4', 1962, 'Ramjet', 36, 'e2', 'No moving parts, just speed.', { parts: ['engine-3', 'mount-3'] }),
  t('e5', 1974, 'Thrust Vectoring', 60, 'e4', 'The nozzle steers, too.', { parts: ['engine-5', 'mount-4'] }),
  t('e6', 1987, 'Twin-Pulse Motor', 84, 'e5', 'A second burn when it matters.', { parts: ['engine-7'] }),
  t('e7', 2019, 'Scramjet', 150, 'e6 a7', 'Combustion at supersonic speed.', { parts: ['engine-8'] }),

  t('s0', 1949, 'Decoupler', 16, 'e0 a1', 'Drop what is empty. Fly on with the rest.', { parts: ['split-1'] }),
  t('s1', 1952, 'Strap-On Boosters', 20, 's0', 'More push at the start.', { parts: ['boost-1', 'boost-3', 'arm-2', 'spin-1'] }),
  t('s2', 1953, 'Drop Tanks', 18, 's0', 'Fuel you can throw away.', { parts: ['pod-1', 'line-1', 'shield-1'] }),
  t('s3', 1959, 'Heavy Staging', 34, 's1', 'Truss decoupler and medium boosters.', { parts: ['split-2', 'boost-2'] }),

  t('b0', 1944, 'Radio Command', 0, '', 'You watch the picture and steer by radio.'),
  t('b1', 1953, 'Gyro Autopilot', 22, 'b0', 'Keeps a nervous missile level.', { parts: ['brain-1', 'gyro-1'] }),
  t('b2', 1959, 'Heat Seeker', 32, 'b1', 'Pulls toward hot exhausts in the last half mile.', { parts: ['seek-1'] }),
  t('b3', 1970, 'Radar Seeker', 50, 'b2', 'Its own small radar finds the target.', { parts: ['seek-2'] }),
  t('b4', 1977, 'Jammer', 62, 'b3', 'More flak goes wide.', { parts: ['jam-1'] }),
  t('b5', 1994, 'Image Seeker', 96, 'b3', 'Recognizes ships by their outline.', { parts: ['seek-3'] }),
  t('b6', 2011, 'Network Link', 130, 'b5', 'Gets its target from everyone who can see it.', { parts: ['seek-4'] }),

  t('p0', 1944, 'TBF Avenger', 0, '', 'Carrier torpedo bomber. One big radial, three men, one turret.', { jet: 0 }),
  t('p1', 1950, 'F9F Panther', 16, 'p0', 'First jet on deck. Straight wings, tanks on the tips.', { jet: 1 }),
  t('p2', 1956, 'A-4 Skyhawk', 28, 'p1', 'Small, tough, four racks.', { jet: 2 }),
  t('p3', 1961, 'F-4 Phantom II', 38, 'p2', 'Two engines, two men, room for heavy missiles.', { jet: 3 }),
  t('p4', 1983, 'F/A-18 Hornet', 88, 'p3', 'Fighter and bomber in one. Carries anything.', { jet: 4 }),
  t('p5', 2019, 'F-35C Lightning II', 140, 'p4', 'Radar hardly sees it. The missile hides inside.', { jet: 5 }),

  t('c0', 1944, 'Radar Picket', 0, '', 'One scope, one radio, one very long night.'),
  t('c1', 1954, 'Fast Chaff', 22, 'c0', 'Clouds bloom sooner and fool more missiles.', { gear: { chaff: 0.72 } }),
  t('ca', 1958, 'Acoustic Homing', 24, 'c0', 'Our torpedoes hear a boat from farther away.', { gear: { sniff: 140 } }),
  t('c2', 1961, 'Turbine Helo', 32, 'c0', 'BLACKBIRD gets there faster.', { gear: { helo: 900 } }),
  t('c3', 1968, 'Burn-Through Radar', 44, 'c0', 'Sees through jamming from farther out.', { gear: { burn: 3800 } }),
  t('c9', 1972, 'Look-Down Radar', 50, 'c3', 'Finds jets that hug the waves.', { gear: { low: 5000 } }),
  t('c4', 1975, 'Signal Library', 56, 'c3', 'Names a radar by its voice in seconds.', { gear: { esm: 3.5 } }),
  t('cb', 1976, 'Towed Array', 58, 'ca', 'A mile of microphones on a cable. Hears boats much sooner.', { gear: { ears: 1.3 } }),
  t('c5', 1980, 'Gatling Defense', 72, 'c1', 'Guns that aim themselves at incoming missiles.', { gear: { guns: 0.5 } }),
  t('c6', 1991, 'Fire Control Computer', 92, 'c4', 'Our missiles hit more often.', { gear: { aim: 0.12 } }),
  t('c7', 2009, 'Smart Decoys', 120, 'c1 c6', 'Floating decoys that look like us.', { gear: { chaff: 0.88 } }),
  t('c8', 2021, 'Laser Defense', 150, 'c5 c6', 'Silent, and it never runs out.', { gear: { guns: 0.72 } }),

  t('r0', 1957, 'Space Program', 26, 's0', 'A small rocket, a small satellite and a pad by the sea.', { parts: ['sat-1', 'tank-1', 'bell-1', 'bell-4', 'ring-1', 'cone-1', 'truss-3'] }),
  t('r1', 1958, 'Solid Strap-Ons', 24, 'r0', 'Extra push for the first two minutes.', { parts: ['strap-1', 'strap-3', 'vane-1', 'arm-3'] }),
  t('rf', 1961, 'Solid Stages', 34, 'r9 r1', 'Stand for years in the ground, fly within a minute.', { parts: ['can-1', 'can-2', 'ring-2'] }),
  t('r2', 1960, 'Weather Satellite', 34, 'r1', 'Sees the storm before the fleet does.', { parts: ['sat-2', 'sat-8', 'unit-1', 'unit-3', 'sun-1'] }),
  t('r9', 1959, 'Ocean Test Range', 24, 'r0', 'Shoot across the ocean, land in the empty sea.', { parts: ['cap-1', 'bell-6', 'bell-7'] }),
  t('r3', 1962, 'Ascent Autopilot', 30, 'r0 b1', 'Four gyros and a tape. It flies better than you.', { parts: ['comp-1', 'gyro-2'] }),
  t('rg', 1962, 'Man in Space', 44, 'r9 r1', 'One seat, and everything it takes to bring it home.', { parts: ['cap-2', 'tow-1', 'chute-1', 'heat-1', 'retro-1'] }),
  t('ra', 1962, 'Ferret Satellite', 36, 'r2', 'Listens to every radar on the coast.', { parts: ['sat-7', 'unit-5'] }),
  t('r4', 1964, 'Engine Cluster', 40, 'r1', 'Four chambers fed by one pump.', { parts: ['bell-2', 'tank-2', 'vane-2', 'arm-4'] }),
  t('rb', 1964, 'Navigation Satellite', 40, 'r2', 'A lighthouse for missiles.', { parts: ['sat-4', 'unit-6', 'dish-1'] }),
  t('r5', 1965, 'Spy Satellite', 52, 'r4 r2', 'A camera the size of a bus.', { parts: ['sat-3', 'unit-4', 'unit-2'] }),
  t('rc', 1966, 'Relay Satellite', 46, 'rb r4', 'Climbs very high and stays in view for hours.', { parts: ['sat-5', 'unit-7', 'sun-2'] }),
  t('re', 1967, 'Moon Probe', 60, 'r5', 'Three stages, one very long shot. Hits the moon and films all the way.', { parts: ['moon-1'] }),
  t('r6', 1968, 'Hydrogen Stage', 58, 'r4', 'The lightest fuel there is, colder than anything on earth.', { parts: ['bell-5'] }),
  t('rd', 1970, 'Early Warning', 60, 'rc r6', 'Sees a launch the moment it happens.', { parts: ['sat-6', 'unit-8'] }),
  t('r7', 1973, 'Heavy Launcher', 64, 'r6', 'Thin steel tanks and very large solids.', { parts: ['tank-3', 'tank-4', 'strap-2'] }),
  t('rl', 1985, 'Landing Legs', 88, 'r3 r4', 'A first stage that comes back and stands next to its pad.', { parts: ['leg-1'] }),
  t('r8', 2010, 'Nine-Engine Stage', 120, 'r7', 'Many small engines, built on a line.', { parts: ['bell-3'] })
];
const BY_ID = new Map(TECHS.map((x) => [x.id, x]));
export const techById = (id: string): Tech | undefined => BY_ID.get(id);
const PART_TECH = new Map<PartId, Tech>(TECHS.flatMap((x) => (x.parts ?? []).map((p) => [p, x] as const)));
const METAL_TECH = new Map<Metal, Tech>(TECHS.flatMap((x) => (x.metals ?? []).map((m) => [m, x] as const)));
/** Beute steht in keinem Forschungsplan: nie erforscht, nie zu kaufen */
export const SPOILS: Tech = { id: 'spoils', lane: 'air', year: 1951, name: 'Captured parts', cost: Infinity, needs: [], about: '' };
export const techOf = (id: PartId): Tech => PART_TECH.get(id) ?? SPOILS;
export const techOfMetal = (metal: Metal): Tech => METAL_TECH.get(metal)!;
export const techOfJet = (tier: JetTier): Tech => TECHS.find((x) => x.jet === tier)!;

/** era = laufender Zeitabschnitt; der nächste beginnt mit den Missionen, siehe campaign.ts */
export interface Progress { tech: string[]; science: number; era: number; plane?: JetTier }
/** von Anfang an da */
export const BASICS: readonly string[] = TECHS.filter((x) => !x.cost).map((x) => x.id);
export const knows = (p: Progress, tech: Tech): boolean => !tech.cost || p.tech.includes(tech.id);
/** Zeitabschnitt ist offen */
export const eraOpen = (p: Pick<Progress, 'era'>, era: number): boolean => era <= p.era;
/** Teil oder Material stammt aus einer Zeit, die schon begonnen hat */
export const inTime = (p: Pick<Progress, 'era'>, tech: Tech): boolean => eraOpen(p, eraOf(tech.year));
/** Spielstand ohne Missionen: so weit, wie er nach der alten Regel war (drei Projekte öffnen die nächste Zeit) */
export function eraBefore(tech: readonly string[], begun: boolean): number {
  if (!begun && !tech.length) return 0;
  let era = 1;
  while (era + 1 < ERAS.length && TECHS.filter((x) => x.cost && eraOf(x.year) === era && tech.includes(x.id)).length >= 3) era++;
  return Math.max(era, ...TECHS.filter((x) => tech.includes(x.id)).map((x) => eraOf(x.year)));
}
export type State = 'done' | 'ready' | 'poor' | 'locked';
/** poor = nur die Punkte fehlen */
export function stateOf(p: Progress, tech: Tech): State {
  if (knows(p, tech)) return 'done';
  if (!tech.needs.every((id) => knows(p, BY_ID.get(id)!)) || !eraOpen(p, eraOf(tech.year))) return 'locked';
  return p.science >= tech.cost ? 'ready' : 'poor';
}
/** so viele Projekte sind gerade bezahlbar */
export const affordable = (p: Progress): number => TECHS.filter((x) => stateOf(p, x) === 'ready').length;
/** Projekt abschliessen. Ein neues Flugzeug geht gleich in Dienst: Die Wahl eines älteren gilt nur bis dahin */
export function study(p: Progress, id: string): boolean {
  const tech = BY_ID.get(id);
  if (!tech || stateOf(p, tech) !== 'ready') return false;
  p.science -= tech.cost;
  p.tech.push(id);
  if (tech.jet !== undefined) delete p.plane;
  return true;
}
/** Projekt samt allem, was davor kommt */
export function withNeeds(ids: Iterable<string>): string[] {
  const out = new Set<string>();
  const visit = (id: string) => {
    const tech = BY_ID.get(id);
    if (!tech || out.has(id)) return;
    tech.needs.forEach(visit);
    if (tech.cost) out.add(id);
  };
  for (const id of ids) visit(id);
  return TECHS.filter((x) => out.has(x.id)).map((x) => x.id);
}
export const jetsOf = (p: Progress): JetTier[] => TECHS.filter((x) => x.jet !== undefined && knows(p, x)).map((x) => x.jet!);
/** In diesem Jahr steht das Programm */
export const yearOf = (p: Progress): number => Math.max(1944, ...TECHS.filter((x) => p.tech.includes(x.id)).map((x) => x.year));
/** Ausrüstung im CIC mit allem, was erforscht ist */
export function gearOf(p: Progress): Gear {
  const gear: Gear = { ...BASIC_GEAR };
  for (const { gear: more } of TECHS.filter((x) => x.gear && knows(p, x))) {
    for (const key of Object.keys(more!) as (keyof Gear)[]) gear[key] = key === 'esm' ? Math.min(gear[key], more![key]!) : Math.max(gear[key], more![key]!);
  }
  return gear;
}
/** Was ein Spielstand schon können muss: alles Gekaufte samt dem, was davor kommt */
export const paidFor = (owned: readonly PartId[], metals: readonly Metal[]): string[] => withNeeds([...owned.map((id) => PART_TECH.get(id)?.id ?? ''), ...metals.map((m) => METAL_TECH.get(m)?.id ?? '')]);
/** … und die Flugzeuge für seine Raketen */
export function implied(owned: readonly PartId[], metals: readonly Metal[], designs: readonly Design[]): string[] {
  const noses = PARTS.filter((x) => 'jet' in x && owned.includes(x.id)).map((x) => ('jet' in x && x.jet) || 1);
  const tier = Math.max(noses.length ? Math.max(...noses.map((n) => (n === 1 ? 0 : n === 2 ? 1 : n))) : 0, ...designs.map((d) => (d.length ? jetNeeded(d).tier : 0))) as JetTier;
  return withNeeds([...paidFor(owned, metals), techOfJet(tier).id]);
}

// ───────────── Forschungspunkte ─────────────

/** Erstes Versenken bringt viel, danach noch ein wenig */
const FIRST: Record<TargetId, number> = { dinghy: 14, speedboat: 20, trawler: 28, patrol: 44, corvette: 66, frigate: 100, cruiser: 150, carrier: 230, battleship: 320, station: 60, bunker: 130, base: 230, freighter: 0, raft: 0 };
export const AGAIN: Record<TargetId, number> = { dinghy: 4, speedboat: 6, trawler: 8, patrol: 15, corvette: 26, frigate: 42, cruiser: 60, carrier: 90, battleship: 120, station: 24, bunker: 52, base: 90, freighter: 0, raft: 0 };
/** part = Anteil des Schadens; auch ein Fehlschuss lehrt etwas */
export const sortieScience = (ship: TargetId, sunkBefore: number, part: number, shots: number): number =>
  part >= 1 ? (sunkBefore ? AGAIN[ship] : FIRST[ship]) : Math.round(AGAIN[ship] * 0.6 * part) + Math.min(3, shots);
/** Wache: erstes Bestehen, bessere Note, Wiederholung */
export function watchScience(level: number, grade: number, best: number): number {
  if (grade < 4) return 3;
  const full = (22 + level * 8) * (1 + (grade - 4) * 0.25);
  return best >= 4 ? Math.round(Math.max(8 + level * 3, full - (22 + level * 8) * (1 + (best - 4) * 0.25))) : Math.round(full);
}

/** Was in einem Flug passiert ist */
export interface Telemetry { /** m/s */ speed: number; /** m */ flown: number; stages: number; boosts: number; hit: boolean; damage: number; sunk: boolean; homing: boolean }
export interface First { id: string; name: string; science: number; test(t: Telemetry): boolean }
export const FIRSTS: readonly First[] = [
  { id: 'hit', name: 'First hit', science: 6, test: (x) => x.hit },
  { id: 'stage', name: 'First stage separation', science: 16, test: (x) => x.stages >= 1 },
  { id: 'boost', name: 'First boosters dropped', science: 10, test: (x) => x.boosts >= 1 },
  { id: 'three', name: 'Three stages in one flight', science: 34, test: (x) => x.stages >= 2 },
  { id: 'homing', name: 'First homing hit', science: 18, test: (x) => x.homing && x.hit },
  { id: 'heavy', name: 'Damage 400 in one hit', science: 20, test: (x) => x.hit && x.damage >= 400 },
  { id: 'huge', name: 'Damage 700 in one hit', science: 45, test: (x) => x.hit && x.damage >= 700 },
  ...([[300, 8], [400, 18], [500, 34], [600, 70]] as const).map(([kn, science]): First => ({ id: `v${kn}`, name: `${kn} knots`, science, test: (x) => x.speed * 1.944 >= kn })),
  ...([[2000, 8], [3000, 18], [4000, 34], [6000, 70]] as const).map(([yd, science]): First => ({ id: `r${yd}`, name: `${yd.toLocaleString('en-US')} yards flown`, science, test: (x) => x.flown * 1.09361 >= yd }))
];
/** Neue Bestmarken aus diesem Flug, werden in done eingetragen */
export function newFirsts(done: string[], flight: Telemetry): First[] {
  const out = FIRSTS.filter((f) => !done.includes(f.id) && f.test(flight));
  done.push(...out.map((f) => f.id));
  return out;
}
/** Nachträglich für alles, was ein älterer Spielstand schon geschafft hat */
export const earned = (sunk: Partial<Record<TargetId, number>>, marks: Partial<Record<DutyId, number>>): number =>
  SHIPS.reduce((n, { id }) => n + (sunk[id] ? FIRST[id] : 0), 0) + DUTIES.reduce((n, d, i) => n + (marks[d.id] ? watchScience(i, marks[d.id]!, 0) : 0), 0);
