/** Wache: Radar, Waffen und Kontakte in der Zeit */
import { stepDamage } from './damage.ts';
import { exposedBy } from './overhead.ts';
import { angels, DECK } from './planes.ts';
import type { ShipId } from './ships.ts';
import { ALERT, carry, DEEPS, exposed, isDeep, SEARCH, TORPEDO } from './sonar.ts';
import { bearing, range, skunk } from './units.ts';
import {
  angleOf, attackOf, away, type Bird, type Contact, contactById, convoyOf, defenseOf, domain, echo, emission, headingTo, HIDDEN, inAir, live,
  type Looker, PACE, RANK, REACH, type Runner, say, seeing, sightOf, type Spot, STROBE, strobes, SWEEP, TAU, title, track, typeName, type Watch, wrap,
  ZONE
} from './watch-base.ts';
import { opened } from './watch-fire.ts';
import { answer, fix, turnAway } from './watch-radio.ts';
import { damage, gunChance } from './watch-ship.ts';

export function sweep(s: Watch, before: number): void {
  const a = (before / SWEEP) * TAU;
  const turn = ((s.time - before) / SWEEP) * TAU;
  const noise = strobes(s);
  for (const c of live(s)) {
    const at = (angleOf(c) + TAU) % TAU;
    if (turn < TAU && (at - (a % TAU) + TAU) % TAU > turn) continue;
    const held = c.held > s.time;
    if (c.alt && c.alt < DECK && away(c) > s.gear.low + s.gear.mast) continue;
    if (!held && (!seeing(s) || noise.some((n) => Math.abs(wrap(n.angle - at)) < STROBE))) continue;
    const { x, z, heading, alt } = c;
    if (isDeep(c.ship)) {
      if (!held && !exposed(s, c)) continue;
      const lately = c.mark && s.time - c.mark.at < SWEEP * 2.5;
      fix(s, c);
      if (!lately && !held) say(s, c.id, 'cic', 'riser', `Radar: small contact, bearing ${bearing(x, z)}, ${range(away(c))} yards, just surfaced. ${c.heard ? `That is ${title(c)}.` : `Designate ${track(c)}.`}`);
      continue;
    }
    if (s.duty.storm && !held && !c.alt && s.random() < HIDDEN[echo(c)]) continue;
    const speed = c.halt > 0 ? 0 : c.speed * (c.hurt?.way ?? 1);
    if (!c.mark) {
      c.mark = { x, z, heading, speed, alt, at: s.time, trail: [] };
      if (c.act === 'charge') {
        say(s, c.id, 'cic', 'info', `Convoy: ${c.name}, bearing ${bearing(x, z)}, ${range(away(c))} yards. Track ${skunk(c.id)}.`);
        continue;
      }
      say(s, c.id, 'cic', 'new', `New ${alt ? 'air' : 'surface'} contact, bearing ${bearing(x, z)}, ${range(away(c))} yards${alt ? `, ${alt < DECK ? 'on the deck' : angels(alt).toLowerCase()}` : ''}. Designate ${track(c)}.`, alt && alt < DECK ? 'bad' : undefined);
      if (c.id - s.convoy <= s.gear.recon) {
        c.asked.helo = s.time;
        c.sighted = c.side === 'friend' ? 'one of ours' : c.act === 'decoy' ? 'raft with a radar reflector' : c.side === 'neutral' ? (alt ? 'civilian aircraft' : 'civilian vessel') : alt ? 'Orange aircraft' : 'Orange combatant';
        say(s, c.id, 'cic', 'sighted', `Satellite: ${c.sighted}.`, c.side === 'hostile' && c.act !== 'decoy' ? 'bad' : undefined, 'helo');
      }
    } else Object.assign(c.mark, { trail: [{ x: c.mark.x, z: c.mark.z }, ...c.mark.trail].slice(0, 6), x, z, heading, speed, alt, at: s.time });
  }
}
/** Funkpeilung: hört auch, wenn unser Radar schweigt */
export function listen(s: Watch, c: Contact): void {
  const kind = emission(s, c);
  if (kind === 'none' || s.time - c.born < s.gear.esm) return;
  if (c.esm && RANK.indexOf(kind) <= RANK.indexOf(c.esm)) return;
  const before = c.esm;
  c.esm = kind;
  const at = `bearing ${bearing(c.x, c.z)}`;
  if (c.back && !before) return say(s, c.id, 'cic', 'esm', `Racket: I know that set, ${at}! The ${typeName('hostile', c.ship).toLowerCase()} from “${s.guest?.from}” is back.`, 'bad');
  if (kind === 'jam') return say(s, c.id, 'cic', 'strobe', `Racket: noise jamming, ${at}!`, 'bad');
  if (kind === 'fire') return say(s, c.id, 'cic', 'esm', `Racket: missile fire control, ${at}!`, 'bad');
  if (kind === 'search' && before === 'nav') return say(s, c.id, 'cic', 'esm', `Racket: military search radar, ${at}. Same bearing as a merchant.`, 'bad');
  say(s, c.id, 'cic', 'esm', kind === 'nav' ? `Racket: commercial navigation radar, ${at}.` : `Racket: military search radar, ${at}.`);
}
/** Raketentorpedo: fliegt zum gemeldeten Ort, taucht ein und nimmt, was dort am nächsten ist */
function swim(s: Watch, b: Bird, dt: number): void {
  const aim = b.aim!;
  if (b.wet === undefined) {
    const d = Math.hypot(aim.x - b.x, aim.z - b.z);
    const way = b.speed * dt;
    if (d > way) {
      b.x += ((aim.x - b.x) / d) * way;
      b.z += ((aim.z - b.z) / d) * way;
      return;
    }
    const lured = live(s).some((c) => c.bubble && c.bubble.until > s.time && Math.hypot(c.bubble.x - aim.x, c.bubble.z - aim.z) < SEARCH.most + s.gear.sniff);
    Object.assign(b, { ...aim, wet: s.time, lured });
    return say(s, b.target, 'cic', 'torpedo', 'Splash. Torpedo is searching.');
  }
  if (s.time - b.wet < 3.2) return;
  b.done = true;
  const [sure, most] = [SEARCH.sure + s.gear.sniff, SEARCH.most + s.gear.sniff];
  const near = live(s).filter((c) => domain(c) === 'deep').map((c) => ({ c, d: Math.hypot(c.x - aim.x, c.z - aim.z) })).sort((p, q) => p.d - q.d)[0];
  if (b.lured && s.random() < 0.6) return say(s, b.target, 'cic', 'miss', 'Sonar: our torpedo is chasing bubbles. Missed.');
  if (!near || near.d > most || s.random() > 0.94 - Math.max(0, near.d - sure) / (most - sure)) return say(s, b.target, 'cic', 'miss', 'Sonar: torpedo ran out. No hit.');
  strike(s, near.c, b.damage);
}
export function fly(s: Watch, b: Bird, dt: number): void {
  if (b.kind === 'torp') return swim(s, b, dt);
  const c = contactById(s, b.target);
  if (!c) {
    b.done = true;
    return;
  }
  const d = Math.hypot(c.x - b.x, c.z - b.z);
  const way = b.speed * dt;
  // eine Fehlkonstruktion kommt nie an, auch nicht auf kurze Distanz
  if (b.flaw && (s.time >= b.flaw.at || d <= way)) {
    b.done = true;
    return say(s, b.target, 'cic', 'lost', `Missile lost! ${b.flaw.text}`, 'bad');
  }
  if (d > way) {
    b.x += ((c.x - b.x) / d) * way;
    b.z += ((c.z - b.z) / d) * way;
    return;
  }
  b.done = true;
  // die Nahabwehr schafft nur wenige auf einmal: eine Salve kommt durch
  if (b.kind === 'bird' && !c.muted && b.salvo <= defenseOf(c.ship) && s.random() < 0.85 * (1 - b.slip)) return say(s, c.id, 'cic', 'intercept', `Bird shot down by ${title(c)}. Fire a salvo.`, 'bad');
  if (s.random() > b.chance) {
    if (!c.struck && c.side !== 'hostile') c.struck = 1;
    return say(s, c.id, 'cic', 'miss', 'Bird missed.');
  }
  strike(s, c, b.damage);
  const numb = b.effect === 'cluster' || b.effect === 'hunt' || b.effect === 'pulse';
  if ((b.kind === 'strike' || numb) && !c.fate && !c.muted && defenseOf(c.ship)) {
    c.muted = true;
    say(s, c.id, 'cic', 'info', `${title(c)}: her ${b.effect === 'hunt' ? 'radar is' : b.effect === 'pulse' ? 'power is' : 'guns are'} out. Finish her!`, 'good');
  }
}
/** Wassereinbruch: sinkt sie daran? */
function founder(s: Watch, c: Contact, lost: number): boolean {
  if (!lost) return false;
  c.struck += Math.min(c.hp, lost);
  c.hp = Math.max(0, c.hp - lost);
  if (c.hp > 0) return false;
  c.fate = 'sunk';
  say(s, c.id, 'cic', 'sunk', `${title(c)} is foundering. She is gone.`, 'good');
  return true;
}
/** Treffer verbuchen */
export function strike(s: Watch, c: Contact, damage: number, where = ''): void {
  c.struck += Math.min(c.hp, damage);
  c.hp = Math.max(0, c.hp - damage);
  if (c.hp <= 0) {
    c.fate = 'sunk';
    if (c.ship === 'whale') return say(s, c.id, 'cic', 'sunk', 'Sonar: explosion. The singing has stopped.', 'bad');
    if (domain(c) === 'deep') return say(s, c.id, 'cic', 'sunk', `Sonar: explosion, then breaking-up noises. ${title(c)} is gone.`, 'good');
    if (inAir(c)) return say(s, c.id, 'cic', 'sunk', `Splash one! ${title(c)} is down.`, 'good');
    return say(s, c.id, 'cic', 'sunk', c.act === 'decoy' ? `SKUNK ${skunk(c.id)} gone. No secondary explosions.` : `${title(c)} is gone from the scope. Target sunk.`, c.act === 'decoy' ? undefined : 'good');
  }
  say(s, c.id, 'cic', 'hit', `Hit on ${title(c)}${where && `, ${where.toLowerCase()}`}. Still afloat.`, 'good');
  // Unschuldige fliehen, Gegner greifen an
  if (c.side !== 'hostile') turnAway(c);
}
/** hinfliegen, nachsehen, zurück */
export function look(s: Watch, helo: Looker, base: Spot, way: number): void {
  if (helo.state === 'deck') return;
  const c = helo.state === 'out' ? contactById(s, helo.id) : undefined;
  if (helo.state === 'out' && !c) helo.state = 'back';
  const goal = c ?? base;
  const d = Math.hypot(goal.x - helo.x, goal.z - helo.z);
  if (d > way + (c ? 250 : 0)) {
    helo.x += ((goal.x - helo.x) / d) * way;
    helo.z += ((goal.z - helo.z) / d) * way;
    return;
  }
  if (c) {
    answer(s, c, 'helo');
    helo.state = 'back';
  } else Object.assign(helo, { state: 'deck', id: 0, ...base });
}
/** Angriff auf den Konvoi: aufs nächste Schiff zu und schiessen */
function hunt(s: Watch, c: Contact): void {
  const near = convoyOf(s).map((q) => ({ q, d: Math.hypot(q.x - c.x, q.z - c.z) })).sort((a, b) => a.d - b.d)[0];
  if (!near) {
    // nichts mehr da: dann eben wir
    c.prey = false;
    c.goals = [{ x: 0, z: -80 }];
    return;
  }
  const { q, d } = near;
  // vorhalten
  const lead = Math.min(6, d / Math.max(20, c.speed * PACE)) * q.speed * PACE;
  c.goals = [{ x: q.x + Math.cos(q.heading) * lead, z: q.z - Math.sin(q.heading) * lead }];
  if (d > Math.max(420, attackOf(c.ship).at * 0.8)) return;
  c.attacked = true;
  q.wounds += attackOf(c.ship).power;
  if (q.wounds >= 2) {
    q.fate = 'lost';
    say(s, q.id, 'cic', 'convoy', `${q.name} is going down! Lost to ${track(c)}.`, 'bad');
  } else {
    q.speed *= 0.75;
    say(s, q.id, 'cic', 'convoy', `${q.name} is hit by ${track(c)}! Still under way.`, 'bad');
  }
  turnAway(c);
}
/** Torpedo beim Frachter angekommen */
export function arrive(s: Watch, r: Runner): void {
  s.runners.splice(s.runners.indexOf(r), 1);
  const q = contactById(s, r.target);
  if (!q) return;
  if (++q.wounds >= 2) {
    q.fate = 'lost';
    return say(s, q.id, 'cic', 'convoy', `${q.name} is going down! Torpedoed.`, 'bad');
  }
  q.speed *= 0.75;
  say(s, q.id, 'cic', 'convoy', `${q.name} took a torpedo! Still under way.`, 'bad');
}
/** Alles unter Wasser: langsam, leise, und nur das Horchgerät merkt es */
export function prowl(s: Watch, c: Contact, dt: number): void {
  const goal = c.goals[0]!;
  const want = wrap(headingTo(c, goal) - c.heading);
  c.heading = wrap(c.heading + Math.sign(want) * Math.min(Math.abs(want), 0.7 * dt));
  const way = c.speed * PACE * dt;
  c.x += Math.cos(c.heading) * way;
  c.z = Math.min(100, c.z - Math.sin(c.heading) * way);
  const d = away(c);
  if (Math.hypot(goal.x - c.x, goal.z - c.z) < Math.max(140, way * 1.5)) {
    if (c.goals.length > 1) c.goals.push(c.goals.shift()!);
    else if (c.turned) c.fate = 'gone';
  }
  // wer abdreht, geht tief und ist bald nicht mehr zu hören
  if (c.turned && !c.nextShot) c.nextShot = s.time + 16;
  if (d > REACH + 40 || (c.turned && c.nextShot < s.time)) c.fate = 'gone';
  if (c.bubble && c.bubble.until < s.time) c.bubble = null;
  if (!c.heard && d < carry(s, c)) {
    c.heard = s.time;
    say(s, c.id, 'cic', 'sonar', `Sonar: new contact, bearing ${bearing(c.x, c.z)}. ${c.mark ? `That is ${title(c)}.` : `No radar track. Designate ${track(c)}.`}`);
  }
  // Wal: bläst ab und zu, das sieht auf dem Radar kurz wie ein Turm aus
  if (c.act === 'whale' && !c.turned && s.time - c.born > c.slip) {
    c.up = s.time + SWEEP * 1.1;
    c.slip += 34;
  }
  if (c.act !== 'lurk' || c.turned) return;
  // einmal muss der Diesel laufen: Schnorchel hoch, laut und auf dem Radar
  if (c.slip && d < c.slip) {
    c.slip = 0;
    c.up = s.time + 10;
  }
  if (!c.heard || !c.shots || c.nextShot > s.time || exposed(s, c)) return;
  if (c.prey) {
    const near = convoyOf(s).map((q) => ({ q, d: Math.hypot(q.x - c.x, q.z - c.z) })).sort((a, b) => a.d - b.d)[0];
    if (!near) {
      // nichts mehr da: dann eben wir
      c.prey = false;
      c.speed = DEEPS.sub.speed;
      c.goals = [{ x: 0, z: -80 }];
      return;
    }
    if (near.d > 1300) return;
    s.runners.push({ from: c.id, target: near.q.id, at: s.time, time: 6 + near.d / 160 });
    say(s, c.id, 'cic', 'vampire', `Torpedo in the water, bearing ${bearing(c.x, c.z)}! Running at ${near.q.name}!`, 'bad');
  } else {
    if (d > (s.time - s.pinged < ALERT ? TORPEDO.told : TORPEDO.quiet)) return;
    s.vampires.push({ id: s.vampires.length + 1, from: c.id, start: { x: c.x, z: c.z }, x: c.x, z: c.z, at: s.time, time: 9 + d / 175, state: 'in', checked: false, engaged: false, fish: true });
    say(s, c.id, 'cic', 'vampire', `Torpedo, torpedo! Bearing ${bearing(c.x, c.z)}, coming at us!`, 'bad');
  }
  c.attacked = true;
  c.shots--;
  c.nextShot = s.time + 12;
  if (c.shots) return;
  c.nextShot = 0;
  turnAway(c);
}
export function move(s: Watch, c: Contact, dt: number): void {
  if (c.hurt && founder(s, c, stepDamage(c.hurt, c.ship as ShipId, dt))) return;
  if (c.halt > 0) {
    c.halt = Math.max(0, c.halt - dt);
    return;
  }
  if (c.prey && !c.turned) hunt(s, c);
  const goal = c.goals[0]!;
  const want = wrap(headingTo(c, goal) - c.heading);
  c.heading = wrap(c.heading + Math.sign(want) * Math.min(Math.abs(want), 1.1 * dt));
  const way = c.speed * (c.hurt?.way ?? 1) * PACE * dt;
  c.x += Math.cos(c.heading) * way;
  // die Küste liegt im Süden, Flugzeuge stört sie nicht
  c.z = c.z - Math.sin(c.heading) * way;
  const air = inAir(c);
  if (!air) c.z = Math.min(150, c.z);
  const d = away(c);
  if (!air && !c.spotted && c.mark && d < sightOf(s.duty)) {
    c.spotted = true;
    say(s, c.id, 'cic', 'info', `Lookout: ${title(c)} in sight, bearing ${bearing(c.x, c.z)}.`);
  }
  // zum Angriff geht es hinunter
  if (c.act === 'strafe' && !c.turned && c.alt > 1200 && (d < 4200 || c.prey)) c.alt = Math.max(1200, c.alt - (c.alt * 0.12 + 200) * dt);
  if (c.act === 'lame' || c.act === 'cap') c.alt = Math.max(1500, Math.min(c.alt, d * 4));
  if (d < ZONE && c.act !== 'airliner' && c.side === 'neutral' && !c.turned) c.inZone = true;
  if (c.shots && !c.turned) {
    // Der Gegner braucht ein Ziel: unser Radar oder einen Späher, sonst muss er nahe heran
    const mapped = exposedBy(s.overhead, s.time);
    const told = seeing(s) || mapped || live(s).some((o) => o.act === 'tattle' && !o.turned && away(o) < 4600);
    if (!c.nextShot && d < (mapped ? 4800 : told ? 3900 : 2300)) c.nextShot = s.time + 3;
    else if (c.nextShot && c.nextShot <= s.time) {
      c.shots--;
      c.nextShot = c.shots ? s.time + 15 : 0;
      c.attacked = true;
      s.vampires.push({ id: s.vampires.length + 1, from: c.id, start: { x: c.x, z: c.z }, x: c.x, z: c.z, at: s.time, time: 8 + d / 700 + s.gear.early, state: 'in', checked: false, engaged: false });
      say(s, c.id, 'cic', 'vampire', `Vampire, vampire! Bearing ${bearing(c.x, c.z)}, inbound!`, 'bad');
      // danach dreht er ein und kommt mit Geschützen; ein Bomber fliegt heim
      if (!c.shots && air) turnAway(c);
      else if (!c.shots) c.goals = [{ x: 0, z: -80 }];
    }
  }
  if (c.muted && c.side === 'hostile' && !c.turned && d < attackOf(c.ship).at) {
    say(s, c.id, 'cic', 'flees', `${title(c)} has no guns left and is turning away.`, 'good');
    return turnAway(c);
  }
  if (c.side === 'hostile' && c.act !== 'decoy' && !c.turned && d < attackOf(c.ship).at) {
    c.attacked = true;
    say(s, c.id, 'cic', 'struck', air ? `Bombs from ${track(c)}! We are hit!` : `Taking fire from ${track(c)}! We are hit!`, 'bad');
    damage(s, attackOf(c.ship).power);
    turnAway(c);
    return;
  }
  // die Geschütze feuern nur auf erklärte Feinde
  if (c.act === 'strafe' && !c.gunned && !c.turned && d < 1100 && c.tag === 'hostile') {
    c.gunned = true;
    if (s.random() < gunChance(s, c)) {
      opened(c);
      c.struck = c.hp;
      c.hp = 0;
      c.fate = 'sunk';
      return say(s, c.id, 'cic', 'splash', `Guns: splash one! ${title(c)} is down.`, 'good');
    }
  }
  // wer von der Sperrzone überrascht wird, fährt am Land entlang weiter
  if (c.side === 'neutral' && d < 420 && !c.turned && c.act !== 'airliner') return turnAway(c);
  if (c.side === 'friend' && c.act !== 'charge' && d < 300) {
    c.fate = 'docked';
    return;
  }
  if (d > REACH + 40 && s.time - c.born > 3) {
    c.fate = 'gone';
    return;
  }
  if (Math.hypot(goal.x - c.x, goal.z - c.z) < Math.max(160, way * 1.5)) {
    if (c.goals.length > 1) c.goals.shift();
    else if ((c.act === 'lane' || c.act === 'charge') && !c.turned) c.fate = 'docked';
    else if (c.act === 'decoy' || c.act === 'tattle') c.speed = 0.1;
    else if (c.turned) c.fate = 'gone';
  }
}
