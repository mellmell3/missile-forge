/**
 * Eine Wache im CIC: unbekannte Schiffe auf dem Radar, Kennung, Funk, Funkpeilung, Entscheide, Bewertung.
 * Reine Rechnung mit eigenem Zufall. Alles erfunden, nur Spielwerte.
 * Das eigene Schiff liegt vor der Basis bei 0/0, x nach Osten, z nach Süden wie im Flug; das Land liegt im Süden.
 * Hier steht nur der Takt; die Teile liegen in watch-*.ts, und wer etwas braucht, holt es über diese Datei.
 */
import { trip } from './power.ts';
import { stepLamp } from './signal.ts';
import { knots } from './units.ts';
import { CAP_SPEED, contactById, convoyOf, domain, inbound, isThreat, live, say, STATION, type Watch } from './watch-base.ts';
import { flyJet, runBoat } from './watch-fire.ts';
import { arrive, fly, listen, look, move, prowl, sweep } from './watch-moves.ts';
import { answer, land } from './watch-radio.ts';
import { defend, stepPower, stepShip, stepSky } from './watch-ship.ts';
export { REACH, SWEEP, PACE, ZONE, SHIP_LIFE, RELOAD, SAM_RELOAD, TOO_NEAR, TOO_NEAR_AIR, STROBE, type Query, WAIT, type Tag, type Emitter, EMITTER_NAMES, ATTACK, POINT_DEFENSE, type Echo, attackOf, type Gear, BASIC_GEAR, type Spot, type Looker, type Fate, type Mark, type Contact, type Code, type Line, type Vampire, type Runner, type Bird, type Quarters, QUARTERS, BLIND, RUDDER, type Watch, seeded, OWN_SHIP, OWN_CALL, HELO_CALL, CAP_CALL, STRIKE_CALL, SHORE_CALL, typeName, speedOf, away, domain, sideOf, ACROSS, BOW_REACH, live, contactById, echo, inAir, inbound, title, convoyOf, menace, cpa, trend, say, seeing, courseText, orderedText, bears, emission, strobes, sightOf, reachOf, PASS, clock, headingOf } from './watch-base.ts';
export { newWatch } from './watch-setup.ts';
export { radioBusy, canAsk, ask, designate } from './watch-radio.ts';
export { resetBreaker, setRadar, lureFor, launchChaff, turnShip, soundQuarters } from './watch-ship.ts';
export { holdBow, fireBow, type Mode, holdFire, padView, padStock, padWait, padOpen, jetEta, jetStep, sendJet, holdBoat, callBoat, type Step, padStep, STEP_NAMES, hitChance, fireAt, type Profile, PROFILES, fireAuto, fireSam, fireFish, holdShore, fireShore, callStrike } from './watch-fire.ts';
export { settle, type Entry, type Review, HUSH, review } from './watch-review.ts';

export { knots };
export function stepWatch(s: Watch, dt: number): void {
  if (s.over) return;
  const before = s.time;
  const { life } = s;
  s.time += dt;
  // auf Gefechtsstation lädt die Mannschaft schneller nach
  s.reload = Math.max(0, s.reload - (dt * (s.quarters.state === 'set' ? 1.5 : 1)) / s.gear.reload);
  if (s.shore) s.shore.reload = Math.max(0, s.shore.reload - dt);
  s.coast.reload = Math.max(0, s.coast.reload - dt);
  flyJet(s, dt);
  runBoat(s);
  stepShip(s, dt);
  while (s.waiting.length && s.waiting[0]!.born <= s.time) s.contacts.push(s.waiting.shift()!);
  for (const p of s.pending.filter((q) => q.at <= s.time)) {
    s.pending.splice(s.pending.indexOf(p), 1);
    const c = contactById(s, p.id);
    if (c) answer(s, c, p.query);
  }
  look(s, s.helo, { x: 0, z: 0 }, s.gear.helo * dt);
  look(s, s.cap, STATION, CAP_SPEED * dt);
  for (const c of live(s)) {
    if (domain(c) === 'deep') prowl(s, c, dt);
    else move(s, c, dt);
    if (!c.fate) listen(s, c);
  }
  stepPower(s);
  stepSky(s, dt);
  sweep(s, before);
  if (s.shell && s.shell.at <= s.time) land(s);
  for (const r of s.runners.filter((x) => s.time - x.at >= x.time)) arrive(s, r);
  stepLamp(s);
  for (const v of inbound(s)) defend(s, v, dt);
  for (const b of s.birds) if (!b.done) fly(s, b, dt);
  s.birds = s.birds.filter((b) => !b.done);
  if (s.life < life && s.life > 0) {
    s.power = trip(s.hull - s.life, s.time);
    say(s, 0, 'cic', 'power', 'Breakers tripped. Radar is down! Reset them on the power panel.', 'bad');
  }
  const busy = live(s).some(isThreat) || s.waiting.length > 0 || convoyOf(s).length > 0 || inbound(s).length > 0 || s.runners.length > 0 || s.birds.length > 0;
  if (s.life <= 0 || (s.time >= s.duty.length && !busy) || s.time > s.duty.length + 120) s.over = true;
}
