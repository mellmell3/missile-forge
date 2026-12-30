/** Wache: schiessen von Schiff, Flugzeug, Küste und Boot */
import { punch } from './damage.ts';
import type { CraftId } from './duties.ts';
import { COAST_CALL, COAST_RELOAD, DIVE, DROP, dropFrom, JET_CALL, JET_PACE, LINGER, type PadId, RISE, SHY, STAY, SUB_CALL, TURNAROUND } from './pads.ts';
import { type Effect, PROXIMITY } from './parts.ts';
import { airChance, isPlane, type PlaneId } from './planes.ts';
import { shipById, type ShipId } from './ships.ts';
import { COLD, isDeep, SEARCH } from './sonar.ts';
import { bearing, range } from './units.ts';
import {
  away, bears, BOW_REACH, type Contact, contactById, domain, inAir, live, PACE, REACH, RELOAD, SAM_RELOAD, say, SHORE_CALL, type Spot, STRIKE_CALL,
  title, TOO_NEAR, TOO_NEAR_AIR, type Watch
} from './watch-base.ts';
import { RAIL } from './watch-ship.ts';

const SHORE_RELOAD = 14;
const BOW_TIME = 1.8;
/** Sender, der gerade läuft */
/** Schuss vor den Bug: erst nach der letzten Warnung. Leerer Text = frei */
export function holdBow(s: Watch, c: Contact): string {
  if (domain(c) !== 'sea') return 'Ships only';
  if (c.asked.warn === undefined) return 'Warn first';
  if (c.turned) return 'Turning away';
  if (c.bow) return 'Done';
  if (!s.across) return 'No rounds left';
  if (s.shell) return 'Gun busy';
  return away(c) > BOW_REACH ? 'Out of gun range' : '';
}
export function fireBow(s: Watch, c: Contact): boolean {
  if (s.over || holdBow(s, c)) return false;
  s.across--;
  c.bow = s.time;
  const lead = 230 + c.speed * PACE * BOW_TIME;
  s.shell = { id: c.id, at: s.time + BOW_TIME, x: c.x + Math.cos(c.heading) * lead, z: c.z - Math.sin(c.heading) * lead };
  say(s, c.id, 'us', 'bow', `Bridge, put one across her bow. ${title(c)}, bearing ${bearing(c.x, c.z)}.`);
  return true;
}
export type Mode = 'manual' | 'auto';
/** Darf man schiessen? Leerer Text = ja */
export function holdFire(s: Watch, c: Contact, reach: number, mode: Mode = 'manual', salvo = 1): string {
  if (domain(c) === 'deep') {
    // unter Wasser hilft nur der Raketentorpedo, und der braucht einen frischen Ort
    if (!s.torps) return 'No torpedoes';
    if (s.reload > 0) return 'Reloading';
    if (c.tag !== 'hostile') return 'Not hostile';
    if (!c.mark) return 'No position';
    if (s.time - c.mark.at > COLD) return 'Position is old';
    // der Torpedo nimmt, was am nächsten ist: Wer als Freund erkannt ist, sperrt das Feuer
    if (s.pad === 'sub' && Math.hypot(s.boat.at.x - c.mark.x, s.boat.at.z - c.mark.z) < SEARCH.most + s.gear.sniff + 200) return 'Friend too close';
    if (live(s).some((o) => o !== c && o.tag === 'friend' && domain(o) === 'deep' && Math.hypot(o.x - c.mark!.x, o.z - c.mark!.z) < SEARCH.most + s.gear.sniff + 200)) return 'Friend too close';
    const d = away(c.mark);
    return d > s.fish.reach ? 'Out of range' : d < TOO_NEAR ? 'Too close' : bears(s, c.mark) ? '' : 'Does not bear';
  }
  if (inAir(c)) {
    // gegen Flugzeuge gibt es nur die Abwehrrakete, und die lenkt selbst
    if (!s.sams) return 'No SAMs';
    if (s.reload > 0) return 'Reloading';
    if (c.tag !== 'hostile') return 'Not hostile';
    if (s.sams < salvo) return 'Salvo too large';
    const d = away(c);
    return d > s.sam.reach ? 'Out of range' : d < TOO_NEAR_AIR ? 'Too close' : bears(s, c) ? '' : 'Does not bear';
  }
  if (s.pad === 'hangar') return holdJet(s, c, reach, mode);
  if (s.pad === 'sub') return holdBoat(s, c, reach, mode);
  if (s.pad === 'coast') {
    const b = s.coast;
    if (!b.left) return 'Battery empty';
    if (b.reload > 0) return 'Reloading';
    if (mode === 'auto' && c.tag !== 'hostile') return 'Not hostile';
    if (mode === 'auto' && b.left < salvo) return 'Salvo too large';
    const d = Math.hypot(c.x - b.at.x, c.z - b.at.z);
    return d > reach ? 'Out of range' : d < TOO_NEAR ? 'Too close' : '';
  }
  if (!s.missiles) return 'No missiles';
  if (s.reload > 0) return 'Reloading';
  if (mode === 'auto' && c.tag !== 'hostile') return 'Not hostile';
  if (mode === 'auto' && s.missiles < salvo) return 'Salvo too large';
  const d = away(c);
  return d > reach ? 'Out of range' : d < TOO_NEAR ? 'Too close' : bears(s, c) ? '' : 'Does not bear';
}
/** Hangar: darf der nächste Griff sein? Erst startet das Flugzeug, dann wartet es am Ziel auf den Abwurf */
function holdJet(s: Watch, c: Contact, reach: number, mode: Mode): string {
  const { jet, left, reload, heavy } = s.hangar;
  if (s.duty.storm) return 'Flight deck closed';
  if (heavy) return 'Too heavy for the jet';
  if (reach < DROP.near) return 'Out of range';
  if (mode === 'auto' && c.tag !== 'hostile') return 'Not hostile';
  if (jet?.armed && jet.state !== 'home') return jet.id !== c.id || jet.state === 'ready' ? '' : `Jet ${Math.max(1, Math.ceil(jetEta(s, c, reach)))} s out`;
  if (!left) return 'No jets left';
  return jet || reload > 0 ? 'Jet is landing' : '';
}
/** Von wo aus die Entfernung zählt und wie weit es von dort reicht */
export const padView = (s: Pick<Watch, 'pad' | 'coast' | 'boat'>, reach: number): { at: Spot; reach: number } =>
  ({
    ship: () => ({ at: { x: 0, z: 0 }, reach }),
    // das Flugzeug trägt sie überallhin
    hangar: () => ({ at: { x: 0, z: 0 }, reach: reach < DROP.near ? 0 : REACH }),
    coast: () => ({ at: s.coast.at, reach }),
    sub: () => ({ at: s.boat.at, reach })
  } satisfies Record<PadId, () => { at: Spot; reach: number }>)[s.pad]();
/** Vorrat am gewählten Startort */
export const padStock = (s: Watch, pad: PadId = s.pad): number => ({ ship: s.missiles, hangar: s.hangar.left, coast: s.coast.left, sub: s.boat.left } satisfies Record<PadId, number>)[pad];
/** Sekunden, bis der Startort wieder kann */
export const padWait = (s: Watch, pad: PadId = s.pad): number => ({ ship: s.reload, hangar: s.hangar.reload, coast: s.coast.reload, sub: s.boat.state === 'diving' || s.boat.state === 'rising' ? s.boat.until - s.time : 0 } satisfies Record<PadId, number>)[pad];
/** Im Sturm bleibt das Flugdeck zu, und das Boot kann seinen Hangar nicht öffnen */
export const padOpen = (s: Pick<Watch, 'duty'>, pad: PadId): boolean => !((pad === 'hangar' || pad === 'sub') && s.duty.storm);
/** Sekunden, bis das Flugzeug abwerfen kann */
export const jetEta = (s: Watch, c: Spot, reach: number): number => {
  const from = s.hangar.jet ?? s.hangar.base;
  return Math.max(0, Math.hypot(c.x - from.x, c.z - from.z) - dropFrom(reach)) / JET_PACE;
};
/** Was die Feuertaste gerade tut */
export const jetStep = (s: Watch, c: Contact): 'launch' | 'redirect' | 'drop' => {
  const { jet } = s.hangar;
  return !jet?.armed ? 'launch' : jet.id !== c.id ? 'redirect' : 'drop';
};
/** Flugzeug starten oder auf ein anderes Ziel schicken */
export function sendJet(s: Watch, c: Contact, auto = false): void {
  const h = s.hangar;
  if (h.jet?.armed) Object.assign(h.jet, { id: c.id, state: 'out', auto });
  else {
    h.left--;
    h.jet = { ...h.base, id: c.id, state: 'out', until: Infinity, armed: true, auto };
  }
  say(s, c.id, 'us', 'birds', `${JET_CALL}, buster ${bearing(c.x, c.z)}, target ${title(c)}. Weapon on my call.`);
}
/** Hinfliegen, kreisen, zurück */
export function flyJet(s: Watch, dt: number): void {
  const h = s.hangar;
  h.reload = Math.max(0, h.reload - dt);
  const { jet } = h;
  if (!jet) return;
  const c = jet.state === 'home' ? undefined : contactById(s, jet.id);
  if (jet.state !== 'home' && (!c || s.time > jet.until)) {
    jet.state = 'home';
    say(s, jet.id, 'cic', 'info', c ? `${JET_CALL}, bingo fuel. Bringing the missile home.` : `${JET_CALL}, no target. Bringing the missile home.`);
  }
  const goal = jet.state === 'home' ? h.base : c!;
  const d = Math.hypot(goal.x - jet.x, goal.z - jet.z);
  const gap = jet.state === 'home' ? 0 : dropFrom(s.reach);
  const way = Math.min(Math.max(0, d - gap), JET_PACE * dt);
  if (d > 1) {
    jet.x += ((goal.x - jet.x) / d) * way;
    jet.z += ((goal.z - jet.z) / d) * way;
  }
  if (d - way > gap + 40) {
    if (jet.state === 'ready') Object.assign(jet, { state: 'out' });
    return;
  }
  if (jet.state === 'out') {
    jet.state = 'ready';
    if (jet.until === Infinity) jet.until = s.time + LINGER;
    say(s, jet.id, 'cic', 'info', `${JET_CALL}, tally ${title(c!)}. Ready to drop.`, 'good');
  } else if (jet.state === 'home') {
    if (jet.armed) h.left++;
    h.jet = null;
    h.reload = TURNAROUND;
  }
}
/** Darf das Boot? Erst auftauchen, dann schiessen */
export function holdBoat(s: Watch, c: Contact, reach: number, mode: Mode): string {
  const b = s.boat;
  if (s.duty.storm) return 'Too rough for the boat';
  if (b.jam) return b.jam;
  if (mode === 'auto' && c.tag !== 'hostile') return 'Not hostile';
  if (b.state === 'rising') return `Surfacing ${Math.max(1, Math.ceil(b.until - s.time))} s`;
  if (b.state === 'diving') return 'Boat is diving';
  if (!b.left) return 'Boat is empty';
  const d = Math.hypot(c.x - b.at.x, c.z - b.at.z);
  if (d > reach) return 'Out of range';
  if (d < TOO_NEAR) return 'Too close';
  // was der Schirm in der Nähe zeigt und kein Freund ist, hält es unten
  return b.state === 'deep' && live(s).some((o) => o.mark && o.tag !== 'friend' && domain(o) !== 'deep' && Math.hypot(o.mark.x - b.at.x, o.mark.z - b.at.z) < SHY) ? 'Contact near the boat' : '';
}
/** Boot nach oben rufen */
export function callBoat(s: Watch, c: Contact, auto = false): void {
  Object.assign(s.boat, { state: 'rising', until: s.time + RISE, id: c.id, auto });
  say(s, c.id, 'us', 'birds', `${SUB_CALL}, surface and stand by. Target ${title(c)}.`);
}
/** Auftauchen, auf den Feuerbefehl warten, abtauchen */
export function runBoat(s: Watch): void {
  const b = s.boat;
  if (b.state === 'deep') return;
  const dive = (text: string, tone?: 'bad') => {
    Object.assign(b, { state: 'diving', until: s.time + DIVE });
    say(s, b.id, 'cic', 'info', `${SUB_CALL}, ${text}`, tone);
  };
  if (b.state === 'up' || b.state === 'rising') {
    // wer es ist, weiss auch das Boot nicht: Nur vor Freunden bleibt es oben
    const foe = live(s).find((c) => c.tag !== 'friend' && domain(c) !== 'deep' && Math.hypot(c.x - b.at.x, c.z - b.at.z) < SHY);
    if (foe) return dive('crash dive! Contact close aboard.', 'bad');
  }
  if (s.time < b.until) return;
  if (b.state === 'rising') {
    Object.assign(b, { state: 'up', until: s.time + STAY });
    say(s, b.id, 'cic', 'info', `${SUB_CALL}, surfaced. Missile on the rail.`, 'good');
  } else if (b.state === 'up') dive('no order. Going deep.');
  else b.state = 'deep';
}
/** Was die Feuertaste gerade tut */
export type Step = 'launch' | 'redirect' | 'drop' | 'surface' | 'fire';
export const padStep = (s: Watch, c: Contact | null | undefined): Step => {
  if (c && domain(c) !== 'sea') return 'fire';
  if (s.pad === 'hangar') return c ? jetStep(s, c) : 'launch';
  return s.pad === 'sub' && s.boat.state !== 'up' ? 'surface' : 'fire';
};
export const STEP_NAMES: Record<Step, string> = { launch: 'Launch jet', redirect: 'Redirect', drop: 'Drop', surface: 'Surface boat', fire: 'Fire' };
/** Wo die eigene Rakete losfliegt, und was sie den Startort kostet */
function spend(s: Watch, count: number, pad: PadId): Spot {
  if (pad === 'coast') {
    s.coast.left -= count;
    s.coast.reload = COAST_RELOAD + count - 1;
    return s.coast.at;
  }
  if (pad === 'sub') {
    s.boat.left -= count;
    Object.assign(s.boat, { state: 'diving', until: s.time + DIVE });
    return s.boat.at;
  }
  const { jet } = s.hangar;
  if (pad === 'hangar' && jet) {
    Object.assign(jet, { armed: false, state: 'home' });
    return { x: jet.x, z: jet.z };
  }
  s.missiles -= count;
  s.reload = RELOAD + count - 1;
  return { x: 0, z: 0 };
}
/** Anweisung an die Küste, wenn sie statt uns schiesst */
const fireOrder = (s: Watch, c: Contact, salvo: number, pad: PadId): string => {
  const many = salvo === 1 ? 'one' : 'two';
  const brg = (from: Spot) => bearing(c.x - from.x, c.z - from.z);
  return ({
    ship: `Birds away, ${many}, tracking ${title(c)}.`,
    hangar: `${JET_CALL}, cleared hot. Drop on ${title(c)}.`,
    coast: `${COAST_CALL}, launch ${many} on ${title(c)}, bearing ${brg(s.coast.at)}.`,
    sub: `${SUB_CALL}, shoot. ${title(c)}, bearing ${brg(s.boat.at)}.`
  } satisfies Record<PadId, string>)[pad];
};
/** Trefferchance einer selbstlenkenden Rakete */
export const hitChance = (stats: { speed: number; agility: number; wobble: number; seek?: number; fuze?: number; /** hört auf Radar: Wer schweigt, ist kaum zu treffen */ hunts?: true }, ship: CraftId, aim = 0, quiet = false): number =>
  quiet && stats.hunts ? 0.15 : isPlane(ship) ? airChance(stats, ship, aim) : isDeep(ship) ? 0 : Math.min(0.95, Math.max(0.15, 0.3 + (stats.fuze === PROXIMITY ? 0.1 : 0) + stats.agility / 160 + stats.speed / 900 + shipById(ship).length / 900 - stats.wobble * 0.3 + (stats.seek ?? 0) * 0.12 + aim));
export const opened = (c: Contact) => {
  if (!c.struck) c.warnedFirst = c.asked.warn !== undefined || (isDeep(c.ship) && c.asked.hail !== undefined) || c.attacked || c.act === 'jam' || c.act === 'decoy';
};
/** selbst geflogene Rakete ist weg */
export function fireAt(s: Watch, c: Contact): Spot {
  opened(c);
  return spend(s, 1, s.pad);
}
/** Flach über den Wellen kommt man an den Geschützen vorbei, steil von oben trifft man härter */
export type Profile = 'skim' | 'dive';
/** Mit einem Schuss vom U-Boot rechnet niemand: So viel schwächer ist die Abwehr */
const SURPRISE = 0.7;
export const PROFILES: Record<Profile, { speed: number; damage: number; /** Anteil der Abwehr, der danebengeht */ slip: number; /** weniger Treffer bei Sturm */ storm: number }> = {
  skim: { speed: 1, damage: 1, slip: 0.45, storm: 0.15 },
  dive: { speed: 0.8, damage: 1.35, slip: 0, storm: 0 }
};
/** selbstlenkende Raketen, eine oder mehrere */
export function fireAuto(s: Watch, c: Contact, stats: { speed: number; agility: number; wobble: number; damage: number; seek?: number; fuze?: number; jam?: number; sneak?: number; effect?: Effect; hunts?: true }, salvo: number, profile: Profile = 'skim', flaw: { after: number; text: string } | null = null, pad: PadId = s.pad): void {
  opened(c);
  const p = PROFILES[profile];
  const order = fireOrder(s, c, salvo, pad);
  const from = spend(s, salvo, pad);
  const chance = Math.max(0.1, hitChance(stats, c.ship, s.gear.aim, c.emits === 'none') - (s.duty.rough ? p.storm : 0));
  const damage = domain(c) !== 'sea' ? stats.damage : punch(stats, shipById(c.ship as ShipId));
  for (let i = 0; i < salvo; i++) {
    s.birds.push({ target: c.id, x: from.x, z: from.z, at: s.time, speed: stats.speed * 3.2 * p.speed, chance, damage: damage * p.damage, ...(stats.effect && { effect: stats.effect }), salvo: i + 1, done: false, kind: 'bird', slip: 1 - (stats.effect === 'torpedo' ? 0.4 : 1) * (1 - (stats.jam ?? 0)) * (1 - (stats.sneak ?? 0) * 0.45) * (1 - p.slip) * (pad === 'sub' ? SURPRISE : 1), ...(flaw && { flaw: { at: s.time + RAIL + flaw.after, text: flaw.text } }) });
    s.birds.at(-1)!.speed *= 1 - i * 0.05;
  }
  say(s, c.id, 'us', 'birds', order);
}
/** Abwehrraketen auf ein Flugzeug: ein Treffer genügt */
export function fireSam(s: Watch, c: Contact, salvo = 1): void {
  opened(c);
  const { stats } = s.sam;
  for (let i = 0; i < salvo; i++) {
    s.birds.push({ target: c.id, x: 0, z: 0, at: s.time, speed: (520 + stats.speed * 1.6) * (1 - i * 0.08), chance: airChance(stats, c.ship as PlaneId, s.gear.aim), damage: 999, salvo: i + 1, done: false, kind: 'sam', slip: 0 });
  }
  s.sams -= salvo;
  s.reload = SAM_RELOAD + salvo - 1;
  say(s, c.id, 'us', 'birds', `Birds away, ${salvo === 1 ? 'one' : 'two'}, tracking ${title(c)}.`);
}
/** Raketentorpedo auf den zuletzt gemeldeten Ort */
export function fireFish(s: Watch, c: Contact): void {
  opened(c);
  const { x, z } = c.mark!;
  s.birds.push({ target: c.id, x: 0, z: 0, at: s.time, speed: s.fish.speed, chance: 1, damage: 100, salvo: 1, done: false, kind: 'torp', slip: 0, aim: { x, z } });
  s.torps--;
  s.reload = RELOAD;
  say(s, c.id, 'us', 'birds', `Rocket torpedo away, bearing ${bearing(x, z)}, ${range(away({ x, z }))} yards.`);
}
/** Küstenbatterie: leerer Text = darf schiessen */
export function holdShore(s: Watch, c: Contact): string {
  const b = s.shore;
  if (!b?.left) return 'Battery empty';
  if (b.reload > 0) return 'Reloading';
  if (domain(c) !== 'sea') return 'Ships only';
  if (c.tag !== 'hostile') return 'Not hostile';
  return away(c) > b.type.reach ? 'Out of range' : '';
}
export function fireShore(s: Watch, c: Contact): boolean {
  const b = s.shore;
  if (!b || holdShore(s, c)) return false;
  opened(c);
  b.left--;
  b.reload = SHORE_RELOAD;
  s.birds.push({ target: c.id, x: -Math.sign(s.harbour.x) * 900, z: 900, at: s.time, speed: 640, chance: 0.9, damage: b.type.damage, salvo: 9, done: false, kind: 'shore', slip: 0 });
  say(s, c.id, 'us', 'birds', `${SHORE_CALL}, fire mission. ${title(c)}, bearing ${bearing(c.x, c.z)}. Fire.`);
  return true;
}
/** Flugzeuge vom Träger greifen von der Seite an */
export function callStrike(s: Watch, c: Contact): boolean {
  if (!s.strikes || domain(c) !== 'sea' || c.tag !== 'hostile' || s.birds.some((b) => b.kind === 'strike')) return false;
  s.strikes--;
  opened(c);
  const side = c.x > 0 ? -1 : 1;
  s.birds.push({ target: c.id, x: side * 5600, z: -1500, at: s.time, speed: 780, chance: 0.92, damage: 620, salvo: 9, done: false, kind: 'strike', slip: 0 });
  say(s, c.id, 'us', 'birds', `${STRIKE_CALL} flight, you are cleared hot on ${title(c)}.`);
  return true;
}
