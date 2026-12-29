import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DUTIES, levelOf, type Duty, type DutyId } from '../src/core/duties.ts';
import { BATTERIES, nextCost, parseRefits, REFITS, withRefit } from '../src/core/refit.ts';
import { buyRefit, newSave, parseSave } from '../src/core/save.ts';
import { away, BASIC_GEAR, callStrike, convoyOf, designate, fireAuto, fireShore, holdShore, menace, newWatch, review, stepWatch, turnShip, type Contact, type Watch } from '../src/core/watch.ts';

const duty = (id: DutyId): Duty => DUTIES[levelOf(id)]!;
const until = (s: Watch, done: () => boolean, limit = 400): void => {
  for (let t = 0; t < limit && !s.over && !done(); t += 0.1) stepWatch(s, 0.1);
};
/** Kontakt allein auf dem Schirm an einem festen Ort, der stillsteht */
const lonely = (s: Watch, ship: Contact['ship'], far: number): Contact => {
  const c = s.waiting.find((e) => e.act !== 'charge')!;
  s.waiting = [];
  s.contacts = [c];
  Object.assign(c, { act: 'raid', side: 'hostile', ship, hp: ship === 'frigate' ? 1200 : 700, x: 0, z: -far, speed: 0.01, prey: false, shots: 0, squawk: false, alt: 0, emits: 'none', slip: 0, goals: [{ x: 0, z: -far - 400 }] });
  until(s, () => !!c.mark, 6);
  designate(s, c.id, 'hostile');
  return c;
};

test('Werft: Stufen kosten Coins, mehr geht nicht, Kaputtes fliegt raus', () => {
  const save = newSave();
  assert.equal(buyRefit(save, 'armor'), false);
  save.coins = 100000;
  for (const r of REFITS) {
    assert.equal(r.costs.length, r.gives.length);
    assert.equal(r.costs.length, r.gear.length);
    for (const cost of r.costs) {
      const before = save.coins;
      assert.equal(nextCost(save.refits, r.id), cost);
      assert.ok(buyRefit(save, r.id));
      assert.equal(save.coins, before - cost);
    }
    assert.equal(buyRefit(save, r.id), false, `${r.id} ist fertig`);
  }
  assert.deepEqual(parseSave(JSON.stringify(save)).refits, save.refits);
  assert.deepEqual(parseRefits({ armor: 9, guns: -1, mast: 1.5, shore: 2, nix: 3 }), { armor: 2, shore: 2 });
  assert.deepEqual(parseSave(JSON.stringify({ ...save, refits: undefined })).refits, {}, 'alter Stand');
});

test('Umbauten wirken in der Wache', () => {
  const gear = withRefit(BASIC_GEAR, { armor: 1, tubes: 2, magazine: 1, rudder: 2, shore: 3 });
  const [bare, full] = [newWatch(duty('bogey'), 5), newWatch(duty('bogey'), 5, gear)];
  assert.deepEqual([full.life, full.chaff - bare.chaff, full.missiles - bare.missiles, full.sams - bare.sams], [4, 4, 2, 2]);
  assert.equal(full.shore!.left, BATTERIES[2]!.shots);
  assert.equal(bare.shore, null);
  assert.equal(review(full).hits, 0, 'mehr Panzer ist kein Treffer');
  for (const s of [bare, full]) { turnShip(s, 3); for (let i = 0; i < 20; i++) stepWatch(s, 0.1); }
  const turned = (s: Watch) => Math.abs(s.course - s.ordered);
  assert.ok(turned(full) < turned(bare));
});

test('Küstenbatterie: nur auf erklärte Feinde, unabhängig vom Kurs', () => {
  const s = newWatch(duty('word'), 9, withRefit(BASIC_GEAR, { shore: 2 }));
  const c = lonely(s, 'corvette', 4000);
  c.tag = 'unknown';
  assert.equal(holdShore(s, c), 'Not hostile');
  assert.equal(fireShore(s, c), false);
  designate(s, c.id, 'hostile');
  s.course = s.ordered = 0;
  assert.equal(holdShore(s, c), '');
  assert.ok(fireShore(s, c));
  assert.equal(holdShore(s, c), 'Reloading');
  assert.equal(s.missiles, duty('word').missiles, 'das Magazin des Schiffs bleibt voll');
  until(s, () => !s.birds.length, 30);
  assert.ok(away(c) > 3000);
  c.z = -5000;
  s.shore!.reload = 0;
  assert.equal(holdShore(s, c), 'Out of range');
});

test('Flugarten: flach kommt eher durch, steil trifft härter; der Luftangriff schaltet die Geschütze aus', () => {
  const rocket = { speed: 150, agility: 40, wobble: 0, damage: 100 };
  const run = (profile: 'skim' | 'dive', muted: boolean) => {
    let through = 0;
    let damage = 0;
    for (let seed = 1; seed <= 160; seed++) {
      const s = newWatch(duty('word'), seed);
      const c = lonely(s, 'corvette', 2000);
      c.muted = muted;
      fireAuto(s, c, rocket, 1, profile);
      until(s, () => !s.birds.length, 40);
      if (!s.lines.some((l) => l.code === 'intercept')) through++;
      damage = Math.max(damage, 700 - c.hp);
    }
    return { through: through / 160, damage };
  };
  const [skim, dive, open] = [run('skim', false), run('dive', false), run('dive', true)];
  assert.ok(skim.through > dive.through + 0.2, `${skim.through} ${dive.through}`);
  assert.ok(dive.damage > skim.damage * 1.3);
  assert.equal(open.through, 1);
  let quiet = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const s = newWatch(duty('strobe'), seed);
    const c = lonely(s, 'frigate', 3000);
    assert.ok(callStrike(s, c));
    until(s, () => !s.birds.length, 40);
    if (c.muted) quiet++;
    assert.ok(!c.fate && (c.muted || c.hp === 1200));
  }
  assert.ok(quiet >= 14);
});

test('Konvoi: ohne Schutz gehen Schiffe verloren, zählen aber nie als von uns beschossen', () => {
  let lost = 0;
  let docked = 0;
  let seen = 0;
  for (const id of ['convoy', 'tankers'] as const) for (let seed = 1; seed <= 25; seed++) {
    const s = newWatch(duty(id), seed * 31);
    stepWatch(s, 0.1);
    until(s, () => convoyOf(s).length === 3, 3);
    assert.deepEqual(convoyOf(s).map((c) => c.id), [1, 2, 3], 'Konvoi heisst A, B, C');
    assert.ok(convoyOf(s).every((c) => c.tag === 'friend' && away(c) < 5200));
    until(s, () => {
      if (s.contacts.some((c) => c.prey && !c.turned && !c.fate && menace(s, c))) seen++;
      return false;
    });
    assert.ok(s.over);
    const r = review(s);
    assert.equal(r.innocents, 0);
    const mine = s.contacts.filter((c) => c.act === 'charge');
    assert.ok(mine.every((c) => c.struck === 0));
    lost += mine.filter((c) => c.fate === 'lost').length;
    docked += mine.filter((c) => c.fate === 'docked').length;
    assert.ok(r.grade < 4, `${id} ${seed}: Nichtstun reicht nicht`);
  }
  assert.ok(lost > 15 && docked > 30, `${lost} verloren, ${docked} im Hafen`);
  assert.ok(seen > 1000, 'die Absicht ist auf dem Radar zu erkennen');
});
