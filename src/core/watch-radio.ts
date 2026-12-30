/** Wache: anfragen, markieren, Antworten der anderen */
import { BUBBLES } from './sonar.ts';
import { bearing, range } from './units.ts';
import {
  angleOf, away, CAP_CALL, type Code, type Contact, contactById, domain, HELO_CALL, inAir, type Line, LOOKS, polar, type Query, REACH, say, STATION,
  type Tag, track, trend, typeOf, WAIT, type Watch
} from './watch-base.ts';

export const radioBusy = (s: Watch): boolean => s.pending.some((p) => p.query !== 'iff' && p.query !== 'helo');
export function canAsk(s: Watch, id: number, query: Query): boolean {
  const c = contactById(s, id);
  if (s.over || !c) return false;
  const deep = domain(c) === 'deep';
  if (query === 'iff') return !s.pending.some((p) => p.query === 'iff') && (deep || !c.shown);
  if (query === 'helo') return !s.duty.storm && (inAir(c) ? s.cap : s.helo).state === 'deck' && (deep || !c.sighted);
  if (deep && query === 'advise') return false;
  return !radioBusy(s);
}
export function ask(s: Watch, id: number, query: Query): boolean {
  if (!canAsk(s, id, query)) return false;
  const c = contactById(s, id)!;
  const m = c.mark ?? c;
  const air = inAir(c);
  if (domain(c) === 'deep') {
    const at = `bearing ${bearing(c.x, c.z)}`;
    if (query === 'helo') s.helo = { state: 'out', id, x: 0, z: 0 };
    else s.pending.push({ id, query, at: s.time + WAIT[query] * (query === 'iff' ? 1 : s.gear.link) });
    say(s, id, 'us', 'order', { helo: `${HELO_CALL}, dip your sonar on ${at}. Find ${track(c)}.`, iff: `Sonar, one ping, ${at}.`, hail: 'Underwater telephone: submerged contact, identify yourself. Over.', warn: 'Signal charges away. Five of them: come to the surface.', advise: '' }[query], undefined, query);
    return true;
  }
  if (query === 'helo') {
    if (air) s.cap = { state: 'out', id, ...STATION };
    else s.helo = { state: 'out', id, x: 0, z: 0 };
    say(s, id, 'us', 'order', `${air ? CAP_CALL : HELO_CALL}, vector ${bearing(m.x, m.z)}, ${range(away(m))} yards. Identify ${track(c)}.`, undefined, query);
    return true;
  }
  s.pending.push({ id, query, at: s.time + WAIT[query] * s.gear.link });
  if (query === 'hail') say(s, id, 'us', 'order', air ? `Aircraft bearing ${bearing(m.x, m.z)} on guard, this is U.S. Navy warship. Identify yourself. Over.` : `Vessel bearing ${bearing(m.x, m.z)}, this is U.S. Navy warship. Identify yourself. Over.`, undefined, query);
  if (query === 'advise') say(s, id, 'us', 'order', air ? 'You are approaching a warship. Come to heading 000 and climb. Over.' : 'You are entering a restricted area. Alter course to seaward. Over.', undefined, query);
  if (query === 'warn') say(s, id, 'us', 'order', 'Final warning. Turn away now or you will be fired upon. Out.', undefined, query);
  return true;
}
/** Eigene Einschätzung; ohne «hostile» gibt der Leitstand keine selbstlenkende Rakete frei */
export function designate(s: Watch, id: number, tag: Tag): boolean {
  const c = contactById(s, id);
  if (!c || c.tag === tag) return false;
  c.tag = tag;
  return true;
}
/** Weg von uns und aus dem Radar hinaus */
export function turnAway(c: Contact): void {
  c.turned = true;
  const b = angleOf(c);
  // eher zur Mitte hin, damit man es auf dem Schirm noch sieht
  c.goals = [polar(b * 0.6 + (Math.sin(c.id * 7) > 0 ? 0.2 : -0.2), REACH + 400)];
}
/** Ort melden: So sicher weiss man es nur in diesem Augenblick */
export function fix(s: Watch, c: Contact): void {
  const { x, z, heading } = c;
  const old = c.mark;
  c.mark = { x, z, heading, speed: c.speed, alt: 0, at: s.time, trail: old ? [{ x: old.x, z: old.z }, ...old.trail].slice(0, 6) : [] };
}
/** aufgescheucht: Täuschkörper raus und zur Seite weg */
function startle(s: Watch, c: Contact): void {
  if (c.act !== 'lurk' || !c.bubbles || c.turned || s.random() > 0.6) return;
  c.bubbles--;
  c.bubble = { x: c.x, z: c.z, until: s.time + BUBBLES };
  say(s, c.id, 'cic', 'sonar', `Sonar: noisemaker in the water, bearing ${bearing(c.x, c.z)}. Give it time to fade.`, 'bad');
}
/** Antworten von unter Wasser */
function below(s: Watch, c: Contact, query: Query): void {
  const first = c.asked[query] === undefined;
  c.asked[query] ??= s.time;
  const at = `bearing ${bearing(c.x, c.z)}, ${range(away(c))} yards`;
  const cic = (code: Code, text: string, tone?: Line['tone']) => say(s, c.id, 'cic', code, text, tone, query);
  switch (query) {
    case 'iff':
      s.pinged = s.time;
      fix(s, c);
      cic('echo', `Sonar: echo, ${at}.`);
      return startle(s, c);
    case 'hail':
      if (c.answer) return say(s, c.id, 'them', 'auth', c.answer, undefined, query);
      return cic('quiet', 'Nothing heard on the telephone.');
    case 'warn':
      if (c.ship === 'whale') {
        if (!c.turned) turnAway(c);
        return cic('sonar', 'Sonar: contact is moving off. Clicking.');
      }
      if (c.side === 'friend') {
        c.up = s.time + 12;
        return say(s, c.id, 'them', 'auth', `Check fire! Check fire! I authenticate ${s.reply}! Surfacing. Over.`, undefined, query);
      }
      s.pinged = s.time;
      if (c.turned) return cic('quiet', 'No reaction.');
      if (first && s.random() < 0.35) {
        turnAway(c);
        c.up = s.time + 14;
        return cic('flees', `${track(c)} is surfacing! Orange flag. She is leaving.`, 'good');
      }
      c.speed *= first ? 1.2 : 1;
      return cic('faster', `No reaction. ${track(c)} is speeding up!`, 'bad');
    case 'helo':
      c.held = s.time + 9;
      fix(s, c);
      c.sighted = c.ship === 'whale' ? 'no metal down there. Whales.' : 'magnetic contact. Steel hull.';
      return say(s, c.id, 'them', 'echo', `${HELO_CALL}: ${c.sighted} ${at[0]!.toUpperCase()}${at.slice(1)}.`, undefined, query);
    case 'advise':
  }
}
export function answer(s: Watch, c: Contact, query: Query): void {
  if (domain(c) === 'deep') return below(s, c, query);
  const first = c.asked[query] === undefined;
  c.asked[query] ??= s.time;
  const quiet = () => say(s, c.id, 'cic', 'quiet', 'Nothing heard.', undefined, query);
  const them = (code: Code, text: string) => say(s, c.id, 'them', code, text, undefined, query);
  switch (query) {
    case 'iff':
      c.shown = c.squawk || 'none';
      return say(s, c.id, 'cic', c.shown, c.squawk === 'friend' ? 'IFF: friendly squawk.' : c.squawk ? 'IFF: civilian squawk.' : 'IFF: no reply.', undefined, query);
    case 'hail':
      if (c.answer) return them(c.claim.startsWith('AUTH') ? 'auth' : 'claim', c.answer);
      return quiet();
    case 'advise':
      if (!c.answer || ['raid', 'boat', 'jam', 'decoy', 'strafe', 'bomber'].includes(c.act)) return quiet();
      if (c.act === 'mayday') return them('claim', 'Negative, no engine! Do not shoot! Over.');
      if (c.act === 'tattle') return them('claim', 'These are international waters. Out.');
      if (c.act === 'lost' || c.act === 'stray' || (c.side === 'neutral' && trend(s, c) === 'inbound')) {
        if (!c.turned) turnAway(c);
        return them('turning', 'Roger, coming about. Thank you, Navy. Out.');
      }
      return them(c.side === 'friend' ? 'auth' : 'roger', c.side === 'friend' ? `Roger. I authenticate ${s.reply}. Out.` : 'Roger. Out.');
    case 'warn':
      if (c.act === 'decoy') return quiet();
      // ohne Funk hört er auch die Warnung nicht
      if (c.act === 'deaf' && !c.turned) return say(s, c.id, 'cic', 'holds', `No reply. ${track(c)} holds her course. Radio out?`, undefined, query);
      if (c.side === 'neutral') {
        if (!c.turned) turnAway(c);
        return them('turning', c.act === 'tattle' ? 'Protest noted. Leaving the area. Out.' : inAir(c) ? 'Do not shoot! Turning away now! Over.' : 'Do not shoot! We are turning! Over.');
      }
      if (c.side === 'friend') {
        if (!inAir(c)) c.halt = 5;
        return them('auth', `Check fire! Check fire! I authenticate ${s.reply}! Over.`);
      }
      if (c.turned) return quiet();
      if (first && typeOf(c.ship).length < 30 && s.random() < 0.3) {
        turnAway(c);
        return say(s, c.id, 'cic', 'flees', `${track(c)} is turning away, opening.`, 'good', query);
      }
      if (first) c.speed *= inAir(c) ? 1.05 : 1.15;
      if (c.act !== 'bomber') c.goals = [{ x: 0, z: -80 }];
      return say(s, c.id, 'cic', 'faster', `No reply. ${track(c)} is increasing speed!`, 'bad', query);
    case 'helo': {
      const look = LOOKS[c.ship];
      c.held = s.time + 9;
      if (inAir(c)) {
        c.sighted = c.side === 'friend' ? `${look}, Navy markings.` : c.act === 'airliner' ? `${look}, passengers at the windows.` : c.act === 'stray' ? `${look}, one very confused pilot.` : `${look}, Orange stars, bombs under the wings!`;
        return say(s, c.id, 'them', 'sighted', `${CAP_CALL}: ${c.sighted}`, c.side === 'hostile' ? 'bad' : undefined, query);
      }
      if (c.act === 'decoy') c.sighted = 'raft with a radar reflector. Nobody aboard.';
      else if (c.side === 'friend') c.sighted = `${look}, flying Stars and Stripes.`;
      else if (c.act === 'tattle') c.sighted = 'trawler full of antennas, no nets, no guns.';
      else if (c.side === 'neutral') c.sighted = `${look}, ${c.act === 'fish' ? 'nets in the water' : 'civilian crew on deck'}.`;
      else if (c.act === 'mask' || c.act === 'mayday' || c.ship === 'trawler') c.sighted = `${look}, deck gun under a tarp!`;
      else c.sighted = `${look}, Orange markings, guns manned!`;
      return say(s, c.id, 'them', 'sighted', `${HELO_CALL}: ${c.sighted}`, c.side === 'hostile' && c.act !== 'decoy' ? 'bad' : undefined, query);
    }
  }
}
/** Einschlag: Wer nichts Böses will, dreht ab. Die anderen zeigen Farbe. */
export function land(s: Watch): void {
  const c = contactById(s, s.shell!.id);
  s.shell = null;
  if (!c || c.turned) return;
  const cic = (code: Code, text: string, tone?: Line['tone']) => say(s, c.id, 'cic', code, text, tone);
  if (c.side === 'friend') {
    c.halt = 6;
    return say(s, c.id, 'them', 'auth', `Check fire! Check fire! You are shooting at your own! I authenticate ${s.reply}!`);
  }
  if (c.side === 'neutral') {
    turnAway(c);
    return cic('flees', `Lookout: ${track(c)} is waving a white sheet and coming about.`, 'good');
  }
  if (c.act === 'decoy') {
    c.sighted = 'nobody on deck.';
    return cic('quiet', 'Lookout: no reaction. Nobody on deck.');
  }
  const { length } = typeOf(c.ship);
  if (s.random() < (length < 30 ? 0.5 : length < 70 ? 0.28 : 0.12)) {
    turnAway(c);
    return cic('flees', `Splash ahead of her. ${track(c)} is turning away.`, 'good');
  }
  c.sighted = 'Orange flag.';
  if (c.shots && !c.nextShot) c.nextShot = s.time + 4;
  return cic('faster', `Lookout: ${track(c)} is running up an Orange flag!`, 'bad');
}
