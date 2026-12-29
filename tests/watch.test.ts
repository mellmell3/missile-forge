import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DUTIES, levelOf, type Duty, type DutyId } from '../src/core/duties.ts';
import {
  ask, attackOf, away, resetBreaker, bears, courseText, callStrike, canAsk, clock, contactById, cpa, designate, domain, emission, fireAt, fireAuto, fireBow, fireFish, fireSam, hitChance, holdFire, inAir, inbound, launchChaff, lureFor, live, menace, newWatch, PASS, reachOf, REACH, review, SAM_RELOAD, seeded, setRadar, settle, sideOf, speedOf,
  soundQuarters, stepWatch, SWEEP, trend, turnShip, typeName, WAIT, type Contact, type Query, type Review, type Watch
} from '../src/core/watch.ts';
import { isPlane, PLANES } from '../src/core/planes.ts';
import { carry, isDeep, kindOf, spectrum, TOP_HZ, TORPEDO, traces, VOICES, type Voice } from '../src/core/sonar.ts';
import { shipById, type ShipId } from '../src/core/ships.ts';
import { mark } from '../src/core/units.ts';

const duty = (id: DutyId): Duty => DUTIES[levelOf(id)]!;
/** Was man im CIC weiss; Entscheide dürfen nur davon abhängen */
interface Seen { /** hat auf die letzte Warnung den Kurs gehalten: vielleicht kein Funk */ holds: boolean; bow: boolean; convoy: boolean; id: number; far: number; to: string; pass: number; shown: Contact['shown']; air: boolean; alt: number; claim: string; esm: Contact['esm']; sighted: string; knots: number; asked: Contact['asked']; since: number; /** nur unter Wasser: Klangbild */ voice: Voice['kind'] | null }
type Verdict = Query | 'fire' | 'bow' | null;
type Policy = (c: Seen, s: Watch) => Verdict;

/** Eine Wache nach festem Vorgehen; ein Blick alle 0,8 s, wie ein Mensch */
function play(duty: Duty, seed: number, policy: Policy, rocket = { damage: 0, aim: 0.85, speed: 150 }, chaff = true, strikes = true): { watch: Watch; review: Review } {
  const s = newWatch(duty, seed);
  const dice = seeded(seed ^ 0x5bd1);
  const range = reachOf(duty.range / 0.88);
  // Schaden so, dass das stärkste Schiff mit zwei Treffern sinkt
  const damage = rocket.damage || shipById(duty.toughest).hp / 2;
  let next = 0;
  for (let i = 0; i < 9000 && !s.over; i++) {
    stepWatch(s, 1 / 12);
    if (chaff && inbound(s).some((v) => (s.time - v.at) / v.time > 0.35 && !v.checked)) launchChaff(s);
    if (s.time < next) continue;
    next = s.time + 0.8;
    // Handgriffe: eine Sicherung je Blick, rot bleibt draussen; unter dem fremden Satelliten schweigt das Radar
    if (!process.env.FAUL) {
      const fuse = s.power ? s.power.open.findIndex((o, k) => o && k !== s.power!.short) : -1;
      if (fuse >= 0) resetBreaker(s, fuse);
      const over = !!s.overhead && s.time >= s.overhead.rise - 1 && s.time < s.overhead.set;
      if (over === s.radiating) setRadar(s, !over);
    }
    // wer dem Konvoi zu nahe kommt, eilt am meisten
    const hurry = (c: Contact) => away(c.mark ?? c) - (menace(s, c) ? 3000 : 0);
    const list = live(s).filter((c) => c.mark || c.heard).sort((a, b) => hurry(a) - hurry(b));
    for (const c of list) {
      const heard = s.lines.some((l) => l.id === c.id && l.from === 'them' && l.query === 'hail');
      // die eigenen Frachter kennt man
      if (c.act === 'charge') continue;
      // erkannte eigene Boote markieren, das sperrt den Torpedo
      if (domain(c) === 'deep' && heard && c.claim === `AUTH ${s.reply}`) designate(s, c.id, 'friend');
      const act = policy({
        holds: s.lines.some((l) => l.id === c.id && l.code === 'holds'), bow: !!c.bow, convoy: !!menace(s, c), id: c.id, far: away(c.mark ?? c), to: trend(s, c), pass: c.mark ? cpa(c.mark).pass : 0, shown: c.shown, air: inAir(c), alt: c.mark?.alt ?? 0, claim: heard ? c.claim : '', esm: c.esm, sighted: c.sighted, knots: speedOf(c, c.mark?.speed ?? 0), voice: domain(c) === 'deep' ? kindOf(s, c) : null,
        asked: c.asked, since: s.time - Math.max(0, ...Object.values(c.asked))
      }, s);
      if (!act) continue;
      if (act === 'fire') {
        if (domain(c) === 'deep') {
          designate(s, c.id, 'hostile');
          if (s.birds.some((b) => b.kind === 'torp')) continue;
          // erst ein frischer Ort: Hubschrauber, sonst ein Ping
          if (!c.mark || s.time - c.mark.at > 4) {
            const q = c.held > s.time ? null : canAsk(s, c.id, 'helo') ? 'helo' : s.helo.id === c.id ? null : 'iff';
            if (q && canAsk(s, c.id, q)) ask(s, c.id, q);
            continue;
          }
          if (holdFire(s, c, range)) continue;
          fireFish(s, c);
          break;
        }
        if (inAir(c)) {
          designate(s, c.id, 'hostile');
          if (holdFire(s, c, range, 'auto') || s.birds.some((b) => b.target === c.id)) continue;
          fireSam(s, c);
          break;
        }
        // grosse Schiffe überlässt man den Flugzeugen, solange welche da sind
        if (strikes && ['corvette', 'frigate'].includes(c.ship) && c.mark!.at > s.time - SWEEP * 2) {
          designate(s, c.id, 'hostile');
          if (callStrike(s, c)) break;
        }
        if (holdFire(s, c, range)) continue;
        fireAt(s, c);
        // während des Flugs fährt das Schiff weiter
        const way = (c.halt > 0 ? 0 : shipById(c.ship as ShipId).speed) * (3 + away(c) / rocket.speed);
        settle(s, c, dice() < rocket.aim ? c.hp - damage : c.hp, { x: c.x + Math.cos(c.heading) * way, z: c.z - Math.sin(c.heading) * way });
        break;
      }
      if (act === 'bow') {
        if (fireBow(s, c)) break;
        continue;
      }
      if (canAsk(s, c.id, act)) {
        ask(s, c.id, act);
        break;
      }
    }
  }
  assert.ok(s.over, 'Wache endet');
  return { watch: s, review: review(s) };
}

const ours = (c: Seen, s: Watch) => c.shown === 'friend' || c.claim === `AUTH ${s.reply}` || /Stars/.test(c.sighted);
/** Flugzeuge: Zivile Kennung ist echt; schnell, tief und auf uns zu ist es nicht. Es bleibt weniger Zeit. */
const carefulAir: Policy = (c, s) => {
  const proven = c.esm === 'fire' || /Orange/.test(c.sighted) || (/^AUTH/.test(c.claim) && !ours(c, s));
  if (c.shown === 'civil') return null;
  if (!c.shown) return 'iff';
  const fast = c.knots > 200;
  if (proven || (fast && c.alt < 500)) return c.asked.warn === undefined ? 'warn' : 'fire';
  if (c.asked.hail === undefined) return 'hail';
  if (c.asked.helo === undefined && fast && canAsk(s, c.id, 'helo')) return 'helo';
  if (c.to !== 'inbound' && !c.convoy) return null;
  if (c.asked.warn === undefined) return c.since > 1.2 ? (fast ? 'warn' : 'advise') : null;
  return fast && c.since > 1.6 && c.asked.hail !== undefined && c.alt < 9500 ? 'fire' : null;
};
/** Unter Wasser: Klangbild lesen, anrufen, dann erst schiessen */
const carefulDeep: Policy = (c, s) => {
  if (c.voice === 'whale' || ours(c, s)) return null;
  if (c.asked.hail === undefined) return 'hail';
  return c.since > 1.2 && c.voice !== 'own' ? 'fire' : null;
};
/** Wer auf uns zufährt, wird der Reihe nach geprüft; alle Hinweise zählen */
const careful: Policy = (c, s) => {
  if (c.voice) return carefulDeep(c, s);
  if (ours(c, s) || /reflector|passengers|confused/.test(c.sighted)) return null;
  if (c.air) return carefulAir(c, s);
  if (/MERIDIAN/.test(c.claim)) return c.asked.warn === undefined ? 'warn' : null;
  const proven = c.esm === 'jam' || c.esm === 'fire' || /Orange|deck gun/.test(c.sighted) || (/^AUTH/.test(c.claim) && !ours(c, s));
  if (proven) return c.asked.warn === undefined && c.far > 2600 ? 'warn' : c.asked.warn !== undefined && c.since < 1.6 ? null : 'fire';
  if (!c.shown) return 'iff';
  if (c.asked.hail === undefined) return 'hail';
  // stumm mit Militärradar oder ein Widerspruch: der Hubschrauber schaut nach
  const odd = c.esm === 'search' || (/ADRIFT/.test(c.claim) && c.knots > 6) || (!c.claim && c.knots < 6);
  if (odd && c.asked.helo === undefined && canAsk(s, c.id, 'helo')) return 'helo';
  if (c.to !== 'inbound' && !c.convoy) return null;
  if (c.asked.advise === undefined && c.far > 2800 && !c.convoy) return 'advise';
  if (c.asked.warn === undefined) return c.since > 1.5 ? 'warn' : null;
  if (c.holds) return c.bow ? null : 'bow';
  return c.since > 1.6 ? 'fire' : null;
};
const none: Policy = () => null;
const everyone: Policy = () => 'fire';
/** Alle sofort bedrohen, die herankommen */
const blunt: Policy = (c, s) => (ours(c, s) || c.to !== 'inbound' ? null : c.asked.warn === undefined ? 'warn' : c.since > 1.6 ? 'fire' : null);
/** Wer keine Kennung sendet und herankommt, wird beschossen */
const trigger: Policy = (c) => (c.to !== 'inbound' ? null : !c.shown ? 'iff' : c.shown === 'none' ? 'fire' : null);

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
/** mehr Wachen mit N=400 */
const N = Number(process.env.N ?? 80);
const results = (duty: Duty, policy: Policy) => Array.from({ length: N }, (_, i) => play(duty, i * 7919 + 13, policy).review);

test('Prüfen lohnt sich, Schiessen auf alle und Nichtstun nicht', () => {
  for (const duty of DUTIES.filter((d) => !process.env.WACHE || process.env.WACHE.split(',').includes(d.id))) {
    const all = [careful, none, everyone, trigger, blunt].map((p) => results(duty, p)) as [Review[], Review[], Review[], Review[], Review[]];
    const [good] = all;
    const grades = all.map((r) => mean(r.map((e) => e.grade)));
    const passed = all.map((r) => r.filter((e) => e.grade >= PASS).length / N);
    if (process.env.ZEIGEN) console.log(duty.name.padEnd(18), 'Note', grades.map((g) => g.toFixed(1)).join(' / '), 'bestanden', passed.map((p) => Math.round(p * 100) + '%').join(' / '), 'Geld', all.map((r) => Math.round(mean(r.map((e) => e.coins)))).join(' / '), 'Unschuldige', mean(good.map((e) => e.innocents)).toFixed(2), 'Treffer', mean(good.map((e) => e.hits)).toFixed(2), 'gestoppt', mean(good.map((e) => e.stopped / e.hostiles)).toFixed(2));
    if (process.env.NUR) continue;
    assert.ok(good.reduce((n, e) => n + e.innocents, 0) <= N * 0.02, `${duty.name}: wer prüft, trifft keine Unschuldigen`);
    assert.ok(passed[0]! > 0.8, `${duty.name}: mit Prüfen schaffbar (${passed[0]})`);
    assert.ok(passed[1]! < 0.1 && passed[2]! < 0.08, `${duty.name}: Nichtstun und Losballern reichen (fast) nie (${passed[1]}, ${passed[2]})`);
    assert.ok(grades[4]! < grades[0]! - 0.3, `${duty.name}: höflich fragen bringt die bessere Note`);
    assert.ok(passed[3]! < passed[0]! - 0.3, `${duty.name}: nur auf die Kennung zu achten reicht nicht (${passed[3]})`);
  }
});

test('Zwei grüne Haken auf dem Befehl genügen, die Startrakete schafft die erste Wache', () => {
  for (const duty of DUTIES) {
    const damage = shipById(duty.toughest).hp / duty.hits + 0.01;
    const passed = Array.from({ length: N }, (_, i) => play(duty, i * 7919 + 13, careful, { damage, aim: 0.85, speed: 140 }).review.grade >= PASS).filter(Boolean).length / N;
    if (process.env.ZEIGEN) console.log(duty.name.padEnd(18), 'knapp genügend:', Math.round(passed * 100) + '%');
    if (!process.env.NUR) assert.ok(passed > 0.72, `${duty.name}: knapp genügend reicht (${passed})`);
  }
  assert.ok(shipById(duty('first').toughest).hp / 60 <= duty('first').hits && reachOf(1740) >= duty('first').range);
});

test('Jeder Gegner verrät sich, bevor er trifft', () => {
  for (const duty of DUTIES) for (let i = 0; i < 120; i++) {
    const s = newWatch(duty, i * 101);
    assert.notEqual(s.reply, s.stale);
    const ladder = WAIT.hail + WAIT.advise + WAIT.warn + 4;
    for (const c of s.waiting) {
      assert.equal(c.side, sideOf(c.act));
      if (c.side !== 'hostile') continue;
      assert.ok(c.tell, 'Erklärung fürs Log');
      assert.ok(!c.squawk && !c.answer.includes(s.reply), 'kennt die richtige Antwort nie');
      if (c.act === 'decoy') continue;
      if (c.act === 'bomber') continue;
      if (isDeep(c.ship)) {
        // hörbar, bevor es schiessen kann, auch wenn wir gepingt haben
        assert.ok(carry(s, c) > TORPEDO.told + 300 || c.prey, `gehört ab ${carry(s, c)}`);
        assert.ok(away(c) > TORPEDO.told + 500 || c.prey, 'liegt nicht schon vor uns');
        assert.ok((away(c) - TORPEDO.quiet) / (c.speed * 10) > 30 || c.prey, 'Zeit zum Horchen, Anrufen und Orten');
        continue;
      }
      // Tiefflieger verraten sich mit Höhe und Tempo, da genügt eine kurze Prüfung
      const low = c.alt > 0 && c.alt < 500;
      const time = ((low ? s.gear.low : REACH) - attackOf(c.ship).at) / (c.speed * 10);
      assert.ok(time > (low ? 13 : ladder + 6), `${c.ship} ${c.act}: ${time.toFixed(1)} s`);
    }
  }
});

test('Antworten: Freunde kennen das Wort, Neutrale drehen ab, alle Rollen kommen vor', () => {
  const seen = new Set<string>();
  for (const duty of DUTIES) for (let i = 0; i < 40; i++) {
    const s = newWatch(duty, i);
    const done = new Set<number>();
    while (!s.over) {
      stepWatch(s, 1 / 20);
      const c = live(s).find((e) => !done.has(e.id) && away(e) < 5200);
      if (!c || !ask(s, c.id, 'warn')) continue;
      done.add(c.id);
      while (s.pending.length && !s.over) stepWatch(s, 1 / 20);
      if (s.over) break;
      if (!contactById(s, c.id)) continue;
      seen.add(c.act);
      if (c.act === 'deaf') {
        // ohne Funk: erst der Schuss vor den Bug hilft
        assert.ok(!c.turned && s.lines.some((l) => l.id === c.id && l.code === 'holds'));
        for (let k = 0; k < 900 && !fireBow(s, c) && !c.fate; k++) stepWatch(s, 1 / 20);
        for (let k = 0; k < 60 && s.shell; k++) stepWatch(s, 1 / 20);
        if (!c.bow || s.shell || c.fate) continue;
      }
      if (c.side === 'neutral') assert.ok(c.turned, c.act);
      if (c.side === 'friend') assert.ok(s.lines.some((l) => l.id === c.id && l.text.includes(s.reply)));
    }
  }
  assert.equal(seen.size, 26);
});

test('Log: Unschuldige zu treffen heisst schlechteste Note und kein Geld, daneben ist noch gut gegangen', () => {
  for (const side of ['neutral', 'friend'] as const) for (const dealt of [10, 9999, 0]) {
    const s = newWatch(duty('word'), 5);
    while (!live(s).some((c) => c.side === side)) stepWatch(s, 0.1);
    const c = live(s).find((e) => e.side === side)!;
    const stock = s.missiles;
    fireAt(s, c);
    settle(s, c, c.hp - dealt, c);
    assert.equal(s.missiles, stock - 1);
    assert.equal(holdFire(s, c, 99999), 'Reloading');
    while (!s.over) stepWatch(s, 0.1);
    const r = review(s);
    if (dealt) assert.deepEqual([r.grade, r.coins, r.innocents], [1, 0, 1], side);
    else assert.equal(r.innocents, 0);
  }
  assert.equal(typeName('neutral', 'trawler'), 'Fishing vessel');
  assert.equal(mark(6), '4.0');
  assert.equal(mark(4), '2.5');
  assert.equal(mark(1), '0.0');
});

/** Einen Kontakt allein auf den Schirm stellen */
const alone = (id: DutyId, act: Contact['act'], seed = 3) => {
  for (let i = seed; i < seed + 60; i++) {
    const s = newWatch(duty(id), i);
    const c = s.waiting.find((e) => e.act === act);
    if (!c) continue;
    s.waiting = [];
    c.born = 0;
    c.id = 1;
    s.contacts = [c];
    return { s, c };
  }
  throw new Error(`${act} fehlt`);
};
const until = (s: Watch, stop: () => boolean, max = 120) => { for (let t = 0; t < max && !stop() && !s.over; t += 0.05) stepWatch(s, 0.05); };

test('Funkstille: Radar aus heisst keine neuen Orte, und der Gegner muss näher heran', () => {
  const far = [true, false].map((on) => {
    const { s, c } = alone('vampire', 'boat');
    until(s, () => !!c.mark);
    setRadar(s, on);
    const at = c.mark!.at;
    until(s, () => s.vampires.length > 0);
    assert.ok(s.vampires.length, 'schiesst');
    if (!on) assert.equal(c.mark!.at, at, 'kein neues Echo');
    return away(s.vampires[0]!.start);
  }) as [number, number];
  assert.ok(far[0] > far[1] + 1200, far.join(' / '));
});

test('Düppel lenken ab, wenn sie zur rechten Zeit kommen', () => {
  const rate = (wait: number) => {
    let hits = 0;
    let n = 0;
    for (let i = 0; i < 160; i++) {
      const { s, c } = alone('vampire', 'boat', i);
      s.gear = { ...s.gear, guns: 0 };
      until(s, () => s.vampires.length > 0);
      const v = s.vampires[0];
      if (!v) continue;
      c.shots = 0;
      until(s, () => (s.time - v.at) / v.time > wait);
      if (wait < 1) launchChaff(s);
      until(s, () => v.state !== 'in');
      n++;
      if (v.state === 'hit') hits++;
    }
    return hits / n;
  };
  assert.ok(rate(0.4) < 0.55, 'rechtzeitig');
  assert.ok(rate(0.8) > 0.95 && rate(2) > 0.95, 'zu spät oder gar nicht');
});

test('Störer verdecken sich und andere, bis sie durchbrennen', () => {
  const { s, c } = alone('strobe', 'jam');
  until(s, () => away(c) < 3200);
  assert.equal(c.mark, null);
  assert.equal(c.esm, 'jam');
  assert.equal(emission(s, c), 'jam');
  until(s, () => away(c) < s.gear.burn - 400);
  assert.ok(c.mark, 'durchgebrannt');
});

test('Selbstlenkend: nur auf Feinde, Korvetten holen einzelne herunter, Salven kommen durch', () => {
  const stats = { speed: 200, agility: 45, wobble: 0, damage: 5000 };
  const rate = (salvo: number) => {
    let sunk = 0;
    for (let i = 0; i < 120; i++) {
      const { s, c } = alone('heavy', 'boat', i);
      s.random = seeded(i);
      until(s, () => away(c) < 3000);
      assert.equal(holdFire(s, c, 9999, 'auto', salvo), 'Not hostile');
      assert.ok(designate(s, c.id, 'hostile'));
      assert.equal(holdFire(s, c, 9999, 'auto', salvo), '');
      // steil von oben: Da zählt die Nahabwehr voll
      fireAuto(s, c, stats, salvo, 'dive');
      until(s, () => !s.birds.length, 20);
      if (c.fate === 'sunk') sunk++;
    }
    return sunk / 120;
  };
  const [one, two] = [rate(1), rate(2)];
  assert.ok(one < 0.3 && two > 0.6, `${one} ${two}`);
});

test('Schlecht gebaute Raketen kommen nie an und sagen, warum', () => {
  for (const speed of [300, 1200]) {
    const { s, c } = alone('heavy', 'boat', 3);
    s.random = seeded(3);
    until(s, () => away(c) < 3000);
    designate(s, c.id, 'hostile');
    const hp = c.hp;
    fireAuto(s, c, { speed, agility: 45, wobble: 0, damage: 5000 }, 2, 'skim', { after: 0.3, text: 'Too bad.' });
    until(s, () => !s.birds.length, 20);
    assert.equal(c.hp, hp, `${speed} m/s`);
    assert.equal(s.lines.filter((l) => l.code === 'lost' && l.text === 'Missile lost! Too bad.').length, 2);
  }
});

test('Luftangriff braucht einen Feind und ist nur einmal da', () => {
  const { s, c } = alone('strobe', 'raid');
  until(s, () => !!c.mark);
  assert.equal(callStrike(s, c), false);
  designate(s, c.id, 'hostile');
  assert.equal(callStrike(s, c), true);
  assert.equal(callStrike(s, c), false);
  until(s, () => !s.birds.length, 30);
  assert.ok(c.fate === 'sunk' || s.lines.some((l) => l.code === 'miss'));
});

test('Gleicher Zufall, gleiche Wache; die Uhr läuft vier Stunden', () => {
  const a = play(duty('vampire'), 77, careful).review;
  assert.deepEqual(a, play(duty('vampire'), 77, careful).review);
  assert.equal(clock({ duty: duty('first') }, 0), '0800');
  assert.equal(clock({ duty: duty('first') }, 999), '1159');
  assert.equal(clock({ duty: duty('colors') }, duty('colors').length / 2), '0159');
  assert.ok(SWEEP > 1);
});

test('Flugzeuge: genug Zeit für mindestens zwei Abwehrraketen der Navy', () => {
  for (const d of DUTIES) for (let i = 0; i < 60; i++) for (const c of newWatch(d, i * 37).waiting) {
    if (c.act !== 'strafe') continue;
    const s = newWatch(d, i * 37);
    const low = c.alt < 500;
    // im Bereich der Abwehr, nach der kurzen oder langen Prüfung, bis zum Bombenwurf
    const seen = low ? s.gear.low : REACH;
    const ready = seen - c.speed * 1.05 * 10 * (low ? 1 + 2 + SWEEP : 1 + 2.4 + 2 + SWEEP);
    const window = (Math.min(s.sam.reach, ready) - PLANES.attack.at) / (c.speed * 1.05 * 10);
    assert.ok(window > SAM_RELOAD + 1.5, `${d.id}: ${window.toFixed(1)} s für zwei Schüsse`);
  }
});

test('Abwehrraketen: nur gegen erklärte Feinde in der Luft, eigenes Magazin, Schiffe bekommen keine', () => {
  const { s, c } = alone('bogey', 'strafe');
  s.random = seeded(5);
  until(s, () => away(c) < 2800);
  assert.equal(holdFire(s, c, 9999, 'manual'), 'Not hostile');
  assert.equal(callStrike(s, c), false);
  designate(s, c.id, 'hostile');
  assert.equal(holdFire(s, c, 10, 'manual'), '', 'die Reichweite der Schiffsrakete ist egal');
  const [birds, sams] = [s.missiles, s.sams];
  fireSam(s, c);
  assert.deepEqual([s.missiles, s.sams], [birds, sams - 1]);
  assert.equal(holdFire(s, c, 10), 'Reloading');
  s.sams = 0;
  s.reload = 0;
  assert.equal(holdFire(s, c, 10), 'No SAMs');
  assert.ok(isPlane(c.ship));
});

test('Ruder: das Schiff dreht langsam, über den Bug kann der Werfer nicht schiessen', () => {
  const { s, c } = alone('vampire', 'boat');
  until(s, () => away(c) < 2500);
  assert.equal(holdFire(s, c, 9999), '');
  // Bug zum Gegner drehen
  turnShip(s, Math.round((Math.atan2(c.x, -c.z) - s.course) / (Math.PI / 6)));
  stepWatch(s, 0.5);
  assert.equal(holdFire(s, c, 9999), '', 'dreht nicht sofort');
  c.halt = 99;
  c.shots = 0;
  until(s, () => s.course === s.ordered, 30);
  assert.ok(!bears(s, c));
  assert.equal(holdFire(s, c, 9999), 'Does not bear');
  assert.equal(s.lines.filter((l) => /rudder/.test(l.text)).length, 1, 'eine Ansage für mehrere Schritte');
  assert.ok(s.lines.some((l) => l.text === `Steady on course ${courseText(s)}.`));
  // Befehl in der allerersten Sekunde wird auch gesprochen
  const early = newWatch(duty('bogey'), 3);
  turnShip(early, 1);
  for (let i = 0; i < 40; i++) stepWatch(early, 0.1);
  assert.ok(early.lines.some((l) => /standard rudder/.test(l.text)));
});

test('Bug voraus helfen Düppel, quer die Geschütze; Gefechtsalarm hilft beidem', () => {
  const run = (steps: number, chaff: boolean, alarm: boolean) => {
    let hits = 0;
    for (let i = 0; i < 300; i++) {
      const { s, c } = alone('vampire', 'boat', i % 40);
      s.random = seeded(i * 31 + 7);
      if (alarm) soundQuarters(s);
      until(s, () => s.vampires.length > 0);
      c.shots = 0;
      const v = s.vampires[0]!;
      s.course = s.ordered = Math.atan2(v.start.x, -v.start.z) + steps * (Math.PI / 2);
      until(s, () => (s.time - v.at) / v.time > 0.45);
      if (chaff) launchChaff(s);
      until(s, () => v.state !== 'in');
      if (s.life < 3) hits++;
    }
    return hits / 300;
  };
  const [bow, beam] = [run(0, true, false), run(1, true, false)];
  const [bare, wide, ready] = [run(0, false, false), run(1, false, false), run(1, false, true)];
  assert.ok(bow < beam - 0.03, `mit Düppeln: Bug ${bow}, quer ${beam}`);
  assert.ok(wide < bare - 0.12, `ohne Düppel: quer ${wide}, Bug ${bare}`);
  assert.ok(ready < wide - 0.1, `Alarm ${ready} statt ${wide}`);
});

test('Gefechtsalarm: braucht Zeit, hält eine Minute, dann ist die Mannschaft müde', () => {
  const { s } = alone('vampire', 'fish');
  assert.ok(soundQuarters(s));
  assert.equal(soundQuarters(s), false);
  until(s, () => s.quarters.state === 'set', 8);
  assert.ok(s.time > 4.5 && s.time < 6);
  until(s, () => s.quarters.state === 'tired', 90);
  assert.ok(s.time > 64 && s.time < 67);
  assert.equal(soundQuarters(s), false, 'müde');
  until(s, () => s.quarters.state === 'off', 60);
  assert.ok(soundQuarters(s));
  until(s, () => s.quarters.state === 'set', 8);
  assert.ok(soundQuarters(s), 'früher abblasen');
  assert.ok(s.quarters.state === 'tired' && s.quarters.until - s.time < 5, 'kurz gebraucht, kurz müde');
});

test('Spezialspitzen im CIC: Radarjäger trifft nur, wer sendet; Bomblets machen die Abwehr stumm', () => {
  const s = newWatch(duty('heavy'), 5);
  const c = [...s.contacts, ...s.waiting].find((x) => x.side === 'hostile' && x.ship === 'cruiser' || x.ship === 'frigate')!;
  const base = { speed: 200, agility: 25, wobble: 0 };
  assert.ok(hitChance({ ...base, hunts: true }, c.ship, 0, true) < 0.2 && hitChance({ ...base, hunts: true }, c.ship) > 0.4);
  assert.equal(hitChance(base, c.ship, 0, true), hitChance(base, c.ship));
  if (!s.contacts.includes(c)) s.contacts.push(c);
  Object.assign(c, { x: 900, z: -900, tag: 'hostile' });
  s.missiles = 9;
  for (let k = 0; k < 9 && !c.muted; k++) {
    fireAuto(s, c, { ...base, agility: 60, damage: 20, effect: 'cluster', jam: 1 }, 1);
    for (let i = 0; i < 400; i++) stepWatch(s, 0.05);
  }
  assert.ok(c.muted && !c.fate);
});

test('Unter Wasser: Radar sieht nichts, Ping und Hubschrauber geben einen Ort, der schnell alt wird', () => {
  const s = newWatch(duty('sierra'), 5);
  while (!live(s).some((c) => c.act === 'lurk' && c.heard)) stepWatch(s, 1 / 20);
  const c = live(s).find((x) => x.act === 'lurk')!;
  assert.ok(!c.mark && s.lines.some((l) => l.id === c.id && /No radar track. Designate SIERRA/.test(l.text)));
  designate(s, c.id, 'hostile');
  assert.equal(holdFire(s, c, 5000), 'No position');
  assert.ok(!canAsk(s, c.id, 'advise') && canAsk(s, c.id, 'iff'));
  ask(s, c.id, 'iff');
  for (let i = 0; i < 24; i++) stepWatch(s, 1 / 20);
  assert.ok(c.mark && !c.shown, 'Ort, aber keine Kennung');
  assert.equal(holdFire(s, c, 5000), '');
  assert.ok(canAsk(s, c.id, 'iff'), 'nochmals pingen geht');
  // ohne neue Ortung wird es zu alt
  const cold = structuredClone({ ...s, random: undefined }) as unknown as Watch;
  cold.random = () => 0.5;
  const old = contactById(cold, c.id)!;
  old.mark!.at -= 20;
  assert.equal(holdFire(cold, old, 5000), 'Position is old');
});

test('Raketentorpedo: nimmt das nächste Boot am Ort, Täuschkörper und weite Fehler retten es', () => {
  const run = (shift: number, bubble: boolean, roll: number) => {
    const s = newWatch(duty('sierra'), 5);
    while (!live(s).some((c) => c.act === 'lurk' && c.heard)) stepWatch(s, 1 / 20);
    const c = live(s).find((x) => x.act === 'lurk')!;
    c.speed = 0;
    designate(s, c.id, 'hostile');
    c.mark = { x: c.x + shift, z: c.z, heading: 0, speed: 0, alt: 0, at: s.time, trail: [] };
    s.course = Math.PI;
    s.ordered = Math.PI;
    if (bubble) c.bubble = { x: c.x, z: c.z, until: s.time + 9 };
    s.random = () => roll;
    fireFish(s, c);
    for (let i = 0; i < 400 && s.birds.length; i++) stepWatch(s, 1 / 20);
    return c.fate;
  };
  assert.equal(run(100, false, 0.5), 'sunk');
  assert.equal(run(700, false, 0.1), null);
  assert.equal(run(100, true, 0.3), null, 'jagt die Blasen');
  assert.equal(run(100, true, 0.7), 'sunk');
});

test('Torpedos auf uns: Geschütze helfen nicht, der Köder schon; ein Ping lockt sie früher heraus', () => {
  const fired = (ping: boolean) => {
    const s = newWatch(duty('sierra'), 11);
    while (!inbound(s).some((v) => v.fish)) {
      if (ping) s.pinged = s.time;
      stepWatch(s, 1 / 20);
      assert.ok(s.time < 150);
    }
    return s;
  };
  const [near, far] = [fired(false), fired(true)].map((s) => away(inbound(s).find((v) => v.fish)!.start));
  assert.ok(far! > near! + 500, `${far} / ${near}`);
  const end = (lure: boolean) => {
    const s = fired(false);
    const v = inbound(s).find((x) => x.fish)!;
    assert.equal(lureFor(s), 'noise');
    // Breitseite, damit nur der Köder zählt
    s.course = s.ordered = Math.atan2(v.start.x, -v.start.z) + Math.PI / 2;
    s.random = () => 0.4;
    while (v.state === 'in') {
      if (lure && (s.time - v.at) / v.time > 0.4 && s.noise < s.time) launchChaff(s);
      stepWatch(s, 1 / 20);
    }
    return v.state;
  };
  assert.equal(end(true), 'decoyed');
  assert.equal(end(false), 'hit');
});

test('Peilschreiber: jede hörbare Quelle hat eine Spur, Torpedos auch, Flugzeuge und Flösse nicht', () => {
  const s = newWatch(duty('silent'), 5);
  const seen = new Set<string>();
  for (let i = 0; i < 1800 && !s.over; i++) {
    stepWatch(s, 1 / 10);
    for (const t of traces(s)) {
      assert.ok(t.strength > 0 && t.strength <= 1 && Math.abs(t.at) <= 180);
      const c = s.contacts.find((e) => e.id === t.id);
      if (c) seen.add(c.act);
      else seen.add('fish');
      assert.ok(!c || (!c.fate && c.act !== 'decoy' && !c.alt));
    }
  }
  for (const act of ['lurk', 'sister', 'whale', 'fish']) assert.ok(seen.has(act), act);
});

test('Klangbild: die Linien stehen, wo die Karte sie zeigt; 50 und 60 Hz sind klar getrennt', () => {
  const out = new Float32Array(257);
  const top = (kind: Voice['kind']) => { spectrum(VOICES[kind], 3, out); const i = out.indexOf(Math.max(...out)); return ((i + 0.5) / out.length) * TOP_HZ; };
  assert.ok(Math.abs(top('battery') - 50) < 0.7 && Math.abs(top('own') - 60) < 0.7);
  spectrum(VOICES.battery, 3, out);
  const at = (hz: number) => out[Math.floor((hz / TOP_HZ) * out.length)]!;
  assert.ok(at(50) > 0.7 && at(60) < 0.1);
  for (const kind of Object.keys(VOICES) as Voice['kind'][]) { spectrum(VOICES[kind], 7, out); assert.ok(out.every((v) => v >= 0 && v <= 1), kind); }
});

test('Klangbilder: Freund und Feind unterscheiden sich im Brummen, nichts verrät es im Text', () => {
  const s = newWatch(duty('silent'), 3);
  for (let i = 0; i < 1000; i++) stepWatch(s, 1 / 10);
  const kinds = new Map(s.contacts.filter((c) => isDeep(c.ship)).map((c) => [c.act, kindOf({ time: 1e6 }, { ...c, up: 0 })]));
  assert.equal(kinds.get('lurk'), 'battery');
  assert.equal(kinds.get('sister'), 'own');
  assert.equal(kinds.get('whale'), 'whale');
  assert.ok(!s.lines.some((l) => /hertz|whale|submarine/i.test(l.text) && l.from === 'cic'));
});
