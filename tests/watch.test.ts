import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DUTIES, levelOf, type Duty, type DutyId } from '../src/core/duties.ts';
import {
  ask, ATTACK, away, callStrike, canAsk, clock, contactById, cpa, designate, emission, fireAt, fireAuto, holdFire, inbound, launchChaff, live, newWatch, PASS, reachOf, REACH, review, seeded, setRadar, settle, sideOf,
  stepWatch, SWEEP, trend, typeName, WAIT, type Contact, type Query, type Review, type Watch
} from '../src/core/watch.ts';
import { shipById } from '../src/core/ships.ts';
import { mark } from '../src/core/units.ts';

const duty = (id: DutyId): Duty => DUTIES[levelOf(id)]!;
/** Was man im CIC weiss; Entscheide dürfen nur davon abhängen */
interface Seen { id: number; far: number; to: string; pass: number; shown: Contact['shown']; claim: string; esm: Contact['esm']; sighted: string; knots: number; asked: Contact['asked']; since: number }
type Verdict = Query | 'fire' | null;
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
    const list = live(s).filter((c) => c.mark).sort((a, b) => away(a.mark!) - away(b.mark!));
    for (const c of list) {
      const heard = s.lines.some((l) => l.id === c.id && l.from === 'them' && l.query === 'hail');
      const act = policy({
        id: c.id, far: away(c.mark!), to: trend(s, c), pass: cpa(c.mark!).pass, shown: c.shown, claim: heard ? c.claim : '', esm: c.esm, sighted: c.sighted, knots: c.mark!.speed * 1.944,
        asked: c.asked, since: s.time - Math.max(0, ...Object.values(c.asked))
      }, s);
      if (!act) continue;
      if (act === 'fire') {
        // grosse Schiffe überlässt man den Flugzeugen, solange welche da sind
        if (strikes && ['corvette', 'frigate'].includes(c.ship) && c.mark!.at > s.time - SWEEP * 2) {
          designate(s, c.id, 'hostile');
          if (callStrike(s, c)) break;
        }
        if (holdFire(s, c, range)) continue;
        fireAt(s, c);
        // während des Flugs fährt das Schiff weiter
        const way = (c.halt > 0 ? 0 : shipById(c.ship).speed) * (3 + away(c) / rocket.speed);
        settle(s, c, dice() < rocket.aim ? c.hp - damage : c.hp, { x: c.x + Math.cos(c.heading) * way, z: c.z - Math.sin(c.heading) * way });
        break;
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
/** Wer auf uns zufährt, wird der Reihe nach geprüft; alle Hinweise zählen */
const careful: Policy = (c, s) => {
  if (ours(c, s) || /reflector/.test(c.sighted)) return null;
  if (/MERIDIAN/.test(c.claim)) return c.asked.warn === undefined ? 'warn' : null;
  const proven = c.esm === 'jam' || c.esm === 'fire' || /Orange|deck gun/.test(c.sighted) || (/^AUTH/.test(c.claim) && !ours(c, s));
  if (proven) return c.asked.warn === undefined && c.far > 2600 ? 'warn' : c.asked.warn !== undefined && c.since < 1.6 ? null : 'fire';
  if (!c.shown) return 'iff';
  if (c.asked.hail === undefined) return 'hail';
  // stumm mit Militärradar oder ein Widerspruch: der Hubschrauber schaut nach
  const odd = c.esm === 'search' || (/ADRIFT/.test(c.claim) && c.knots > 6) || (!c.claim && c.knots < 6);
  if (odd && c.asked.helo === undefined && canAsk(s, c.id, 'helo')) return 'helo';
  if (c.to !== 'inbound') return null;
  if (c.asked.advise === undefined && c.far > 2800) return 'advise';
  if (c.asked.warn === undefined) return c.since > 1.5 ? 'warn' : null;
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
  for (const duty of DUTIES) {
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
      const time = (REACH - ATTACK[c.ship].at) / (c.speed * 10);
      assert.ok(time > ladder + 6, `${c.ship} ${c.act}: ${time.toFixed(1)} s`);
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
      if (c.side === 'neutral') assert.ok(c.turned, c.act);
      if (c.side === 'friend') assert.ok(s.lines.some((l) => l.id === c.id && l.text.includes(s.reply)));
    }
  }
  assert.equal(seen.size, 16);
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
      fireAuto(s, c, stats, salvo);
      until(s, () => !s.birds.length, 20);
      if (c.fate === 'sunk') sunk++;
    }
    return sunk / 120;
  };
  const [one, two] = [rate(1), rate(2)];
  assert.ok(one < 0.3 && two > 0.6, `${one} ${two}`);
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
