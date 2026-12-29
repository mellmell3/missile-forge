/** Morselampe: Auf Anruf blinkt ein eigenes Schiff den ersten Buchstaben der heutigen Antwort zurück. */
import { skunk } from './units.ts';
import { away, domain, say, type Contact, type Watch } from './watch.ts';

export const MORSE: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--',
  N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..'
};
/** so schreibt man ihn auf */
export const signs = (letter: string): string => [...(MORSE[letter] ?? '')].map((s) => (s === '.' ? '\u2022' : '\u2013')).join(' ');
/** Dauer eines Punkts in s */
const UNIT = 0.26;
/** bis die Gegenstelle antwortet; so oft wiederholt sie */
const WAIT = 2.6;
const TIMES = 3;
/** Lampen sieht man nur aus dieser Nähe */
export const LAMP_REACH = 4600;

/** an und aus in Punktlängen, samt Pause danach */
const beats = (letter: string): number[] => [...MORSE[letter]!].flatMap((s) => [s === '.' ? 1 : 3, 1]);
const length = (letter: string): number => (beats(letter).reduce((n, x) => n + x, 0) + 5) * UNIT;

/** Was die Gegenstelle blinkt; '' = sie bleibt dunkel */
export function replyOf(s: Pick<Watch, 'reply' | 'stale'>, c: Pick<Contact, 'side' | 'act'>): string {
  if (c.side === 'friend') return s.reply[0]!;
  return c.act === 'spy' ? s.stale[0]! : '';
}
/** '' = darf blinken, sonst warum nicht */
export function holdLamp(s: Watch, c: Contact | undefined): string {
  if (!c || c.fate) return 'No target';
  if (domain(c) !== 'sea') return 'Ships only';
  if (s.lamp) return 'Waiting';
  if (c.flashed) return 'Asked';
  return away(c) > LAMP_REACH ? 'Too far' : '';
}
export function flash(s: Watch, c: Contact): void {
  if (holdLamp(s, c)) return;
  c.flashed = true;
  s.lamp = { id: c.id, at: s.time, letter: replyOf(s, c) };
  say(s, c.id, 'us', 'order', `Signal bridge: challenge SKUNK ${skunk(c.id)} by flashing light.`);
}
/** Schritt der Wache: Ergebnis melden, wenn die Gegenstelle fertig ist */
export function stepLamp(s: Watch): void {
  const l = s.lamp;
  if (!l) return;
  const over = l.letter ? WAIT + TIMES * length(l.letter) : WAIT + 5;
  if (s.time - l.at < over) return;
  s.lamp = null;
  const c = s.contacts.find((e) => e.id === l.id);
  if (!c || c.fate) return;
  say(s, l.id, 'cic', 'info', l.letter ? `Signal bridge: SKUNK ${skunk(l.id)} flashes  ${signs(l.letter)}` : `Signal bridge: SKUNK ${skunk(l.id)} stays dark.`);
}
/** Leuchtet die Lampe drüben gerade? */
export function lit(s: Watch, id: number): boolean {
  const l = s.lamp;
  if (!l || l.id !== id || !l.letter) return false;
  let t = s.time - l.at - WAIT;
  if (t < 0) return false;
  t = (t % length(l.letter)) / UNIT;
  for (const [i, n] of beats(l.letter).entries()) {
    if (t < n) return i % 2 === 0;
    t -= n;
  }
  return false;
}
/** Blinkt unsere eigene Lampe? */
export const calling = (s: Watch): boolean => !!s.lamp && s.time - s.lamp.at < WAIT * 0.7 && Math.sin(s.time * 26) > -0.2;
