/** Wache: das eigene Schiff mit Strom, Kurs, Düppeln, Gefechtsbereitschaft und Schaden */
import { spotted, stepOverhead } from './overhead.ts';
import { mended, press } from './power.ts';
import { BUBBLES } from './sonar.ts';
import { angleOf, clock, courseText, HELM, inbound, orderedText, QUARTERS, RUDDER, say, seeing, type Spot, type Vampire, type Watch } from './watch-base.ts';

/** So lange schiebt die Startstufe, bevor der eigene Antrieb zündet */
export const RAIL = 2;
/** Sicherung einlegen; true = es hat sich etwas getan */
export function resetBreaker(s: Watch, i: number): boolean {
  const did = !s.over && s.power ? press(s.power, i, s.time) : null;
  if (did === 'trip') say(s, 0, 'cic', 'power', 'Short circuit! Everything tripped again. Leave the red one.', 'bad');
  else if (did && i === 0) say(s, 0, 'cic', 'power', 'Radar has power. Warming up.');
  return !!did;
}
export function stepPower(s: Watch): void {
  if (!s.power || !mended(s.power, s.time)) return;
  s.power = null;
  say(s, 0, 'cic', 'power', s.radiating ? 'Radar is back on the air.' : 'All circuits restored.', 'good');
}
/** Satellit: ansagen, mithören, abrechnen */
export function stepSky(s: Watch, dt: number): void {
  const o = s.overhead;
  const now = o && stepOverhead(o, s.time, dt, seeing(s));
  if (now === 'near') say(s, 0, 'cic', 'bird', `Radio shack: Soviet satellite overhead at ${clock(s, o!.rise)}. Shut down the radar before it hears us.`);
  else if (now === 'over') say(s, 0, 'cic', 'bird', seeing(s) ? 'Satellite overhead. We are still radiating!' : 'Satellite overhead. Keep silent.', seeing(s) ? 'bad' : undefined);
  else if (now === 'gone') say(s, 0, 'cic', 'bird', spotted(o!) ? 'Satellite is gone. It heard us, they know where we are.' : 'Satellite is gone. It never heard us. Radar at your discretion.', spotted(o!) ? 'bad' : 'good');
}
export function setRadar(s: Watch, on: boolean): void {
  if (s.radiating === on) return;
  s.radiating = on;
  say(s, 0, 'cic', 'info', on ? 'Radar radiating.' : 'EMCON Alpha. Radar silent.');
}
/** Kommt etwas durchs Wasser und nichts Dringenderes durch die Luft? Dann hilft ein Geräuschköder statt Düppel. */
export function lureFor(s: Watch): 'chaff' | 'noise' {
  const next = inbound(s).filter((v) => !v.checked).sort((a, b) => a.at + a.time * 0.6 - (b.at + b.time * 0.6))[0] ?? inbound(s)[0];
  return next?.fish ? 'noise' : 'chaff';
}
export function launchChaff(s: Watch): boolean {
  if (lureFor(s) === 'noise') {
    if (s.over || !s.chaff || s.noise > s.time + 3) return false;
    s.chaff--;
    s.noise = s.time + BUBBLES;
    say(s, 0, 'us', 'chaff', 'Noisemaker over the side.');
    return true;
  }
  if (s.over || !s.chaff || s.cloud > s.time + 3) return false;
  s.chaff--;
  s.cloud = s.time + 7;
  say(s, 0, 'us', 'chaff', 'Chaff away.');
  return true;
}
/** Ruder: ein Schritt nach links oder rechts; angesagt wird der Kurs, sobald er feststeht */
export function turnShip(s: Watch, steps: number): void {
  if (s.over) return;
  s.ordered += steps * RUDDER;
  // 0 heisst «kein Befehl offen», auch wenn man gleich zu Beginn steuert
  s.helmAt = Math.max(s.time, 0.001);
}
/** 1 = Bug oder Heck zeigt hin, 0 = Breitseite */
const slim = (s: Watch, at: Spot): number => Math.abs(Math.cos(angleOf(at) - s.course));
/** Schmal von vorn wirken Düppel besser, quer schiessen mehr Rohre */
const chaffChance = (s: Watch, at: Spot): number => Math.min(0.94, s.gear.chaff * (1 + 0.3 * slim(s, at)));
export const gunChance = (s: Watch, at: Spot): number => Math.min(0.88, s.gear.guns * s.gear.battery * (1.25 - 0.75 * slim(s, at)) * (s.quarters.state === 'set' ? 1.4 : 1));
export function soundQuarters(s: Watch): boolean {
  const q = s.quarters;
  if (s.over || q.state === 'setting' || q.state === 'tired') return false;
  if (q.state === 'set') {
    standDown(s);
    return true;
  }
  s.quarters = { state: 'setting', until: s.time + QUARTERS.set, since: s.time };
  say(s, 0, 'us', 'quarters', 'General quarters, general quarters! All hands man your battle stations!');
  return true;
}
function standDown(s: Watch): void {
  const used = Math.min(1, (s.time - s.quarters.since) / QUARTERS.hold);
  s.quarters = { state: 'tired', until: s.time + QUARTERS.rest * used, since: s.time };
  say(s, 0, 'cic', 'info', used >= 1 ? 'Crew is worn out. Secure from general quarters.' : 'Secure from general quarters.');
}
export function stepShip(s: Watch, dt: number): void {
  const off = s.ordered - s.course;
  if (off) {
    s.course += Math.sign(off) * Math.min(Math.abs(off), HELM * s.gear.helm * dt);
    if (Math.abs(s.ordered - s.course) < 1e-6) {
      s.course = s.ordered;
      if (!s.helmAt) say(s, 0, 'cic', 'info', `Steady on course ${courseText(s)}.`);
    }
  }
  if (s.helmAt && s.time - s.helmAt > 0.7) {
    s.helmAt = 0;
    if (off) say(s, 0, 'us', 'order', `${off < 0 ? 'Left' : 'Right'} standard rudder, come to course ${orderedText(s)}.`);
  }
  const q = s.quarters;
  if (q.state === 'off' || s.time < q.until) return;
  if (q.state === 'setting') {
    s.quarters = { state: 'set', until: s.time + QUARTERS.hold, since: s.time };
    say(s, 0, 'cic', 'zebra', 'Condition Zebra set. All stations manned and ready.', 'good');
  } else if (q.state === 'set') standDown(s);
  else s.quarters = { state: 'off', until: 0, since: 0 };
}
/** Ein Treffer; sind die Schotten zu, hält der Schaden manchmal */
export function damage(s: Watch, power: number): void {
  if (s.quarters.state === 'set' && s.random() < 0.5) return say(s, 0, 'cic', 'info', 'Flooding contained. Zebra held!', 'good');
  s.life = Math.max(0, s.life - power);
}
export function defend(s: Watch, v: Vampire, dt: number): void {
  const k = Math.min(1, (s.time - v.at) / v.time);
  v.x = v.start.x * (1 - k);
  v.z = v.start.z * (1 - k);
  if (v.fish) {
    // Torpedo: Köder im Wasser, sonst Bug oder Heck hin und an ihm vorbei
    if (!v.checked && k > 0.62) {
      v.checked = true;
      if (s.noise > s.time && s.random() < Math.min(0.95, s.gear.chaff + 0.05 + 0.25 * slim(s, v.start))) {
        v.state = 'decoyed';
        return say(s, v.from, 'cic', 'decoyed', 'Sonar: torpedo is chasing the noisemaker. Decoyed!', 'good');
      }
    }
    if (!v.engaged && k > 0.92) {
      v.engaged = true;
      if (slim(s, v.start) > 0.9 && s.random() < 0.5) {
        v.state = 'decoyed';
        return say(s, v.from, 'cic', 'decoyed', 'Torpedo passed down the side. Missed us!', 'good');
      }
    }
    if (k >= 1 && dt > 0) {
      v.state = 'hit';
      say(s, v.from, 'cic', 'struck', 'Torpedo hit below the waterline! Flooding!', 'bad');
      damage(s, 2);
    }
    return;
  }
  // jetzt schaltet der Suchkopf ein: Wer da eine Wolke draussen hat, lenkt ihn ab
  if (!v.checked && k > 0.58) {
    v.checked = true;
    if (s.cloud > s.time && s.random() < chaffChance(s, v.start)) {
      v.state = 'decoyed';
      return say(s, v.from, 'cic', 'decoyed', 'Vampire is following the chaff. Decoyed!', 'good');
    }
  }
  if (!v.engaged && k > 0.84) {
    v.engaged = true;
    if (s.random() < gunChance(s, v.start)) {
      v.state = 'splashed';
      return say(s, v.from, 'cic', 'splash', 'Guns: splash one vampire!', 'good');
    }
  }
  if (k >= 1 && dt > 0) {
    v.state = 'hit';
    say(s, v.from, 'cic', 'struck', 'Missile hit amidships! Damage control parties away!', 'bad');
    damage(s, 1);
  }
}
