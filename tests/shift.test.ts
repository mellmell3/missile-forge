import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DUTIES, type Duty } from '../src/core/duties.ts';
import {
  ask, ATTACK, away, canAsk, clock, contactById, fireAt, holdFire, live, newShift, PASS, reachOf, REACH, review, seeded, settle, sideOf, stepShift, trend, typeName, WAIT,
  type Contact, type Review, type Shift
} from '../src/core/shift.ts';
import { shipById } from '../src/core/ships.ts';

/** Was man auf dem Schirm sieht; Entscheide dürfen nur davon abhängen */
interface Seen { id: number; far: number; to: string; shown: Contact['shown']; text: string; asked: Contact['asked']; since: number }
type Verdict = 'ping' | 'call' | 'inform' | 'warn' | 'fire' | null;
type Policy = (c: Seen, s: Shift) => Verdict;

/** Eine Schicht nach festem Vorgehen; ein Blick alle 0,8 s, wie ein Mensch */
function play(duty: Duty, seed: number, policy: Policy, rocket = { damage: 0, aim: 0.85, speed: 150 }): { shift: Shift; review: Review } {
  const s = newShift(duty, seed);
  const dice = seeded(seed ^ 0x5bd1);
  const range = reachOf(duty.range / 0.88);
  // Schaden so, dass das stärkste Schiff mit zwei Treffern sinkt
  const damage = rocket.damage || shipById(duty.toughest)!.hp / 2;
  let next = 0;
  for (let i = 0; i < 9000 && !s.over; i++) {
    stepShift(s, 1 / 12);
    if (s.time < next) continue;
    next = s.time + 0.8;
    const list = live(s).sort((a, b) => away(a) - away(b));
    for (const c of list) {
      const text = s.lines.filter((l) => l.id === c.id && l.from === 'ship').map((l) => l.text).join(' ');
      const act = policy({ id: c.id, far: away(c), to: trend(s, c).to, shown: c.shown, text, asked: c.asked, since: s.time - Math.max(0, ...Object.values(c.asked)) }, s);
      if (!act) continue;
      if (act === 'fire') {
        if (holdFire(s, c, range)) continue;
        fireAt(s, c);
        // während des Flugs fährt das Schiff weiter
        const way = (c.halt > 0 ? 0 : shipById(c.ship)!.speed) * (3 + away(c) / rocket.speed);
        settle(s, c, dice() < rocket.aim ? c.hp - damage : c.hp, { x: c.x + Math.cos(c.heading) * way, z: c.z - Math.sin(c.heading) * way });
        break;
      }
      if (canAsk(s, c.id, act)) {
        ask(s, c.id, act);
        break;
      }
    }
  }
  assert.ok(s.over, 'Schicht endet');
  return { shift: s, review: review(s) };
}

/** Wer auf die Basis zufährt, wird der Reihe nach geprüft */
const careful: Policy = (c, s) => {
  if (c.shown === 'friend' || c.text.includes(`Losung ${s.word}`)) return null;
  if (c.to !== 'Basis' && !c.asked.warn) return null;
  if (!c.shown) return 'ping';
  if (c.asked.call === undefined) return c.far < 2400 ? 'warn' : 'call';
  if (/Losung/.test(c.text)) return c.asked.warn === undefined ? 'warn' : 'fire';
  if (c.asked.inform === undefined && c.far > 3200) return 'inform';
  if (c.asked.warn === undefined) return c.since > 1.5 ? 'warn' : null;
  return c.to === 'Basis' && c.since > 1.6 ? 'fire' : null;
};
const none: Policy = () => null;
const everyone: Policy = () => 'fire';
/** Alle sofort bedrohen, die herankommen */
const blunt: Policy = (c, s) => {
  if (c.shown === 'friend' || c.text.includes(`Losung ${s.word}`) || c.to !== 'Basis') return null;
  return c.asked.warn === undefined ? 'warn' : c.since > 1.6 ? 'fire' : null;
};
/** Wer keine Kennung sendet und herankommt, wird beschossen */
const trigger: Policy = (c) => (c.to !== 'Basis' ? null : !c.shown ? 'ping' : c.shown === 'none' ? 'fire' : null);

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
/** mehr Schichten mit N=400 */
const N = Number(process.env.N ?? 120);
const results = (duty: Duty, policy: Policy) => Array.from({ length: N }, (_, i) => play(duty, i * 7919 + 13, policy).review);

test('Nachfragen lohnt sich, Schiessen auf alle und Nichtstun nicht', () => {
  for (const duty of DUTIES) {
    const [good, idle, wild, quick, rough] = [careful, none, everyone, trigger, blunt].map((p) => results(duty, p)) as [Review[], Review[], Review[], Review[], Review[]];
    const grades = [good, idle, wild, quick, rough].map((r) => mean(r.map((e) => e.grade)));
    const passed = [good, idle, wild, quick, rough].map((r) => r.filter((e) => e.grade >= PASS).length / N);
    if (process.env.ZEIGEN) console.log(duty.name.padEnd(16), 'Note', grades.map((g) => g.toFixed(1)).join(' / '), 'bestanden', passed.map((p) => Math.round(p * 100) + '%').join(' / '), 'Coins', [good, idle, wild, quick, rough].map((r) => Math.round(mean(r.map((e) => e.coins)))).join(' / '), 'Unschuldige', mean(good.map((e) => e.innocents)).toFixed(2));
    assert.equal(good.reduce((n, e) => n + e.innocents, 0), 0, `${duty.name}: wer fragt, trifft keine Unschuldigen`);
    assert.ok(passed[0]! > 0.85, `${duty.name}: mit Nachfragen schaffbar (${passed[0]})`);
    assert.ok(passed[1]! < 0.08 && passed[2]! < 0.08, `${duty.name}: Nichtstun und Losballern reichen (fast) nie (${passed[1]}, ${passed[2]})`);
    assert.ok(grades[4]! < grades[0]! - 0.4, `${duty.name}: höflich fragen bringt die bessere Note`);
    assert.ok(passed[3]! < passed[0]! - 0.3, `${duty.name}: nur auf die Kennung zu achten reicht nicht (${passed[3]})`);
  }
});

test('Zwei grüne Haken im Einsatzplan genügen, die Startrakete schafft die erste Schicht', () => {
  for (const duty of DUTIES) {
    // gerade noch genug Schaden und Reichweite
    const damage = shipById(duty.toughest)!.hp / duty.hits + 0.01;
    const passed = Array.from({ length: N }, (_, i) => play(duty, i * 7919 + 13, careful, { damage, aim: 0.85, speed: 140 }).review.grade >= PASS).filter(Boolean).length / N;
    if (process.env.ZEIGEN) console.log(duty.name.padEnd(16), 'knapp genügend:', Math.round(passed * 100) + '%');
    assert.ok(passed > 0.78, `${duty.name}: knapp genügend reicht (${passed})`);
  }
  assert.ok(shipById(DUTIES[0]!.toughest)!.hp / 60 <= DUTIES[0]!.hits && reachOf(1740) >= DUTIES[0]!.range);
});

test('Jeder Kontakt verrät sich, bevor er die Basis trifft', () => {
  for (const duty of DUTIES) for (let i = 0; i < 150; i++) {
    const s = newShift(duty, i * 101);
    // allein auf dem Schirm: Ping und die drei Funksprüche brauchen zusammen so lange
    const ladder = WAIT.call + WAIT.inform + WAIT.warn + 4;
    for (const c of s.waiting) {
      const all = c.side === 'enemy';
      assert.equal(all, sideOf(c.act) === 'enemy');
      if (!all) continue;
      assert.ok(c.tell, 'Erklärung fürs Log');
      assert.notEqual(c.code, 'friend');
      assert.ok(!c.answer.includes(s.word), 'kennt die richtige Losung nie');
      const time = (REACH - ATTACK[c.ship].at) / (c.speed * 10);
      assert.ok(time > ladder + 6, `${c.ship} ${c.act}: ${time.toFixed(1)} s`);
    }
  }
});

test('Antworten: Freunde kennen die Losung, Zivile drehen ab, Gegner nicht', () => {
  const seen = new Set<string>();
  for (const duty of DUTIES) for (let i = 0; i < 60; i++) {
    const s = newShift(duty, i);
    const done = new Set<number>();
    while (!s.over) {
      stepShift(s, 1 / 20);
      const c = live(s).find((e) => !done.has(e.id) && away(e) < 5200);
      if (!c || !ask(s, c.id, 'warn')) continue;
      done.add(c.id);
      const before = c.goals;
      while (s.pending.length && !s.over) stepShift(s, 1 / 20);
      if (s.over) break;
      if (!contactById(s, c.id)) continue;
      seen.add(c.act);
      if (c.side === 'civil') assert.ok(c.turned, c.act);
      if (c.side === 'friend') assert.ok(s.lines.some((l) => l.id === c.id && l.text.includes(s.word)));
      if (c.side === 'enemy' && !c.turned) assert.notEqual(before, c.goals);
    }
  }
  assert.equal(seen.size, 11);
});

test('Log: Unschuldige versenkt heisst Note 1 und keine Coins', () => {
  const s = newShift(DUTIES[0]!, 5);
  while (!live(s).some((c) => c.side === 'civil')) stepShift(s, 0.1);
  const c = live(s).find((e) => e.side === 'civil')!;
  const stock = s.missiles;
  fireAt(s, c);
  settle(s, c, 0, c);
  assert.equal(s.missiles, stock - 1);
  assert.equal(holdFire(s, c, 9999), 'Lädt nach');
  while (!s.over) stepShift(s, 0.1);
  const r = review(s);
  assert.equal(r.grade, 1);
  assert.equal(r.coins, 0);
  assert.equal(r.innocents, 1);
  assert.equal(r.entries.filter((e) => e.tone === 'awful').length, 1);
  assert.equal(typeName('civil', 'trawler'), 'Kutter');
});

test('Log: auch nur getroffen zählt bei Zivilen und Freunden', () => {
  for (const side of ['civil', 'friend'] as const) {
    const s = newShift(DUTIES[2]!, 5);
    while (!live(s).some((c) => c.side === side)) stepShift(s, 0.1);
    const c = live(s).find((e) => e.side === side)!;
    fireAt(s, c);
    settle(s, c, c.hp - 10, c);
    while (!s.over) stepShift(s, 0.1);
    const r = review(s);
    assert.deepEqual([r.grade, r.coins, r.innocents], [1, 0, 1], side);
    // daneben geschossen ist noch einmal gut gegangen
    const t = newShift(DUTIES[2]!, 5);
    while (!live(t).some((e) => e.side === side)) stepShift(t, 0.1);
    const d = live(t).find((e) => e.side === side)!;
    fireAt(t, d);
    settle(t, d, d.hp, d);
    while (!t.over) stepShift(t, 0.1);
    assert.equal(review(t).innocents, 0);
  }
});

test('Gleicher Zufall, gleiche Schicht; Uhr läuft acht Stunden', () => {
  const a = play(DUTIES[3]!, 77, careful).review;
  assert.deepEqual(a, play(DUTIES[3]!, 77, careful).review);
  const day = { duty: DUTIES[0]! };
  const night = { duty: DUTIES[1]! };
  assert.equal(clock(day, 0), '06:00');
  assert.equal(clock(day, 999), '14:00');
  assert.equal(clock(night, night.duty.length / 2), '02:00');
});
