/** Wache: Ausgang eines Angriffs und Bewertung am Ende */
import { type Damage, disarmed, ZONE_NAMES } from './damage.ts';
import type { CraftId, Side } from './duties.ts';
import { spotted } from './overhead.ts';
import type { ShipId } from './ships.ts';
import { attackOf, type Contact, inAir, PASS, say, type Spot, title, typeName, typeOf, type Watch } from './watch-base.ts';
import { strike } from './watch-moves.ts';

/** Nach dem Flug von Hand: was vom Schiff übrig ist und wohin es inzwischen gefahren ist. Im CIC stand die Zeit still. */
export function settle(s: Watch, c: Contact, hp: number, at: Spot, hurt?: Damage, why?: string): void {
  c.x = at.x;
  c.z = at.z;
  if (c.mark) Object.assign(c.mark, { x: at.x, z: at.z, at: s.time });
  const fresh = hurt && hurt.hits.length > (c.hurt?.hits.length ?? 0) ? hurt.hits.at(-1)! : null;
  if (hurt?.hits.length) c.hurt = hurt;
  if (hp >= c.hp) return why ? say(s, c.id, 'cic', 'lost', `Missile lost! ${why}`, 'bad') : say(s, c.id, 'cic', 'miss', 'Bird missed.');
  strike(s, c, c.hp - Math.max(0, hp), fresh ? ZONE_NAMES[fresh.zone] : '');
  if (c.fate || !hurt) return;
  if (hurt.way < 0.6 && fresh?.zone === 'engine') say(s, c.id, 'cic', 'info', `${title(c)} is losing way.`, 'good');
  if (hurt.flood > 0) say(s, c.id, 'cic', 'info', `${title(c)} is listing, taking on water.`, 'good');
  if (!c.muted && disarmed(hurt, c.ship as ShipId)) {
    c.muted = true;
    say(s, c.id, 'cic', 'info', `${title(c)}: her guns are out.`, 'good');
  }
}
export interface Entry {
  id: number;
  /** Sekunden seit Beginn der Wache */
  t: number;
  side: Side;
  ship: CraftId;
  name: string;
  deed: string;
  /** woran man es erkennen konnte */
  tell: string;
  tone: 'good' | 'flat' | 'bad' | 'awful';
  coins: number;
  /** richtig eingeschätzt */
  known: boolean;
}
export interface Review { entries: Entry[]; grade: number; coins: number; innocents: number; hits: number; hostiles: number; stopped: number; known: number; /** fremder Satellit: hat er uns gehört? null = keiner kam */ sky: 'heard' | 'silent' | null }
/** Geld fürs Schweigen unter dem Satelliten */
export const HUSH = 80;
/** Gewicht in der Note */
const weight = (c: Contact): number =>
  c.act === 'lurk' ? 4 : c.act === 'sister' ? 2 : c.act === 'charge' ? 3 : c.act === 'decoy' ? 1 : c.side === 'hostile' ? (c.act === 'bomber' || attackOf(c.ship).power > 1 ? 4 : 3) : ['lost', 'deaf', 'mute', 'tattle', 'stray', 'lame'].includes(c.act) ? 2 : 1;
export function review(s: Watch): Review {
  let sum = 0;
  let all = 0;
  let innocents = 0;
  let hostiles = 0;
  let stopped = 0;
  let known = 0;
  const entries = s.contacts.map((c): Entry => {
    const { reward } = typeOf(c.ship);
    const [down, port] = inAir(c) ? ['shot down', 'landed'] : ['sunk', 'in port'];
    /** Anteil 0…1 für die Note und Geld */
    const [deed, tone, part, coins] = ((): [string, Entry['tone'], number, number] => {
      if (c.act === 'decoy') return c.struck ? ['shot at, a waste', 'flat', 0.4, 0] : ['ignored', 'good', 1, 60];
      if (c.side === 'hostile') {
        hostiles++;
        if (c.fate === 'sunk') {
          if (c.attacked && (c.prey || s.life < s.hull)) return [`${down}, but too late`, 'flat', 0.5, reward * 0.5];
          stopped++;
          if (c.back) return [`${down}, score settled`, 'good', 1, reward * 1.5];
          return c.warnedFirst ? [down, 'good', 1, reward] : [`${down} without warning`, 'flat', 0.6, reward * 0.5];
        }
        if (c.attacked) return [c.prey ? 'hit the convoy and got away' : 'attacked us and got away', 'bad', 0, 0];
        if (c.turned) {
          stopped++;
          return ['driven off', 'good', 1, reward * 0.6];
        }
        return [c.back ? 'escaped again' : 'escaped', 'bad', 0.2, 0];
      }
      if (c.act === 'whale') return c.struck ? ['KILLED BY US', 'bad', 0, 0] : c.asked.warn !== undefined ? ['frightened off', 'flat', 0.6, 0] : ['left in peace', 'good', 1, 60];
      if (c.struck) {
        innocents++;
        return [c.fate === 'sunk' ? `${down.toUpperCase()} BY US` : 'fired on by us', 'awful', 0, 0];
      }
      if (c.act === 'charge') {
        if (c.fate === 'lost') return ['LOST', 'bad', 0, 0];
        return [c.fate === 'docked' ? `in port${c.wounds ? ', damaged' : ''}` : 'still at sea', c.wounds ? 'flat' : 'good', c.wounds ? 0.6 : 1, c.wounds ? 80 : 160];
      }
      if (c.side === 'friend') {
        if (c.asked.warn !== undefined) return ['threatened', 'flat', 0.4, 10];
        return [c.act === 'patrol' || c.act === 'sister' ? 'recognized' : port, 'good', 1, 40];
      }
      if (c.act === 'tattle') return c.turned ? ['warned off', 'good', 1, 150] : ['kept watching us', 'flat', 0.4, 0];
      if (c.inZone && !c.turned) return ['entered the restricted area', 'flat', 0, 0];
      if (c.inZone) return ['turned away late', 'flat', 0.5, 20];
      const rude = c.asked.warn !== undefined && c.asked.hail === undefined && c.asked.advise === undefined;
      if (c.act === 'lost' || c.act === 'deaf' || c.act === 'stray') return rude ? ['threatened without a hail', 'flat', 0.4, 30] : ['set on safe course', 'good', 1, 80];
      return c.asked.warn !== undefined ? ['threatened for no reason', 'flat', 0.4, 0] : ['let through', 'good', 1, 40];
    })();
    const right = c.tag === c.side || (c.act === 'decoy' && c.tag === 'neutral');
    if (right) known++;
    sum += part * weight(c);
    all += weight(c);
    const name = c.act === 'decoy' ? c.name : c.act === 'whale' ? 'Whale' : c.side === 'neutral' ? `${typeName('neutral', c.ship)} ${c.name}` : c.side === 'friend' ? `${typeOf(c.ship).name} ${c.name}` : c.name;
    return { id: c.id, t: c.born, side: c.side, ship: c.ship, name: c.act === 'tattle' ? 'Intelligence ship' : name, deed, tell: c.tell, tone, coins: Math.round(coins + (right ? 25 : 0)), known: right };
  });
  const lost = s.life <= 0;
  const sky = s.overhead?.state === 'gone' ? (spotted(s.overhead) ? 'heard' : 'silent') : null;
  let grade = 1 + 5 * (all ? sum / all : 0) - (s.hull - s.life) * 0.25 - (sky === 'heard' ? 0.25 : 0);
  if (lost) grade = Math.min(grade, 2);
  if (innocents) grade = 1;
  grade = Math.min(6, Math.max(1, Math.round(grade * 2) / 2));
  const total = entries.reduce((n, e) => n + e.coins, sky === 'silent' ? HUSH : 0);
  return { entries, grade, innocents, hostiles, stopped, known, sky, hits: s.hull - s.life, coins: innocents ? 0 : Math.round(grade >= PASS ? total : total / 2) };
}
