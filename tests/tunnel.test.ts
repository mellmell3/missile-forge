import { test } from 'node:test';
import assert from 'node:assert/strict';
import { design, STOCK } from '../src/core/blueprint.ts';
import { wildCraft } from '../src/core/contracts.ts';
import { dragOf, legsOf, type Design } from '../src/core/design.ts';
import { PARTS } from '../src/core/parts.ts';
import { dragForce, loadOf, modelOf, newSwing, restOf, stepSwing, STOP, tornOff, WIND, type Model } from '../src/core/tunnel.ts';

const own = PARTS.filter((p) => !p.space).map((p) => p.id);
let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const crafts: Design[] = Array.from({ length: 400 }, () => wildCraft(own, random)).filter((d): d is Design => !!d);
const blow = (m: Model, seconds: number, start = 0.05, wind = m.cruise) => {
  const s = Object.assign(newSwing(), { angle: start, wind });
  let far = 0;
  let late = 0;
  for (let t = 0; t < seconds; t += 1 / 60) {
    stepSwing(s, { ...m, snap: null }, wind, 1 / 60);
    far = Math.max(far, Math.abs(s.angle));
    if (t > seconds * 0.7) late = Math.max(late, Math.abs(s.angle));
  }
  return { s, far, late };
};

test('Der Kanal wirft genau die Raketen herum, die auch im Flug umkippen', () => {
  let flips = 0;
  for (const d of crafts) {
    const m = modelOf(d)!;
    if (Math.abs(m.hold) < 0.06 || m.lean) continue;
    const { late } = blow({ ...m, cruise: FAST }, 14, 0.05, FAST);
    const falls = m.hold < 0;
    flips += Number(falls);
    assert.equal(late > STOP * 0.9, falls, `hold ${m.hold.toFixed(2)} Ausschlag ${late.toFixed(2)}`);
    const { fault } = legsOf(d)[0]!;
    if (fault?.cause === 'tumble') assert.ok(m.hold < 0);
    if (!fault) assert.ok(m.hold >= 0, 'was im Kanal kippt, fliegt auch nicht');
  }
  assert.ok(crafts.length > 300);
  // auch wirklich schlechte: dieselben Raketen von hinten nach vorn
  for (const d of crafts.slice(0, 120)) {
    const m = modelOf(d.slice().reverse())!;
    if (Math.abs(m.hold) < 0.06 || m.lean) continue;
    flips += Number(m.hold < 0);
    assert.equal(blow(m, 14, 0.05, FAST).late > STOP * 0.9, m.hold < 0);
  }
  assert.ok(flips > 10, `${flips} gekippt`);
});
const FAST = 300;

test('Losgelassen schwingt sie aus; steife schneller als weiche', () => {
  const base = modelOf(crafts[0]!)!;
  const beats = (hold: number) => {
    const s = Object.assign(newSwing(), { angle: 0.4, wind: 300 });
    let t = 0;
    while (s.angle > 0 && t < 9) { stepSwing(s, { ...base, hold, lean: 0, size: 1, snap: null }, 300, 1 / 120); t += 1 / 120; }
    return t;
  };
  assert.ok(beats(4) < beats(1.5) && beats(1.5) < beats(0.4));
  assert.ok(blow({ ...base, hold: 2, lean: 0, snap: null }, 12, 0.7, 300).late < 0.06, 'kommt zur Ruhe');
  assert.ok(blow({ ...base, hold: 2, lean: 0 }, 12, 0.7, 60).late > blow({ ...base, hold: 2, lean: 0 }, 12, 0.7, 300).late, 'wenig Wind richtet langsamer aus');
});

test('Ein Teil auf nur einer Seite hält sie schief', () => {
  const base = { ...modelOf(crafts[0]!)!, hold: 1.4, size: 1, snap: null };
  const up = blow({ ...base, lean: 9 }, 12, 0, 300).s.angle;
  const down = blow({ ...base, lean: -9 }, 12, 0, 300).s.angle;
  assert.ok(up > 0.05 && down < -0.05, `${up} ${down}`);
  assert.ok(Math.abs(up - restOf({ ...base, lean: 9 })!) < 0.08);
  assert.equal(restOf({ ...base, hold: 0.2, lean: 30 }), null, 'zu viel Zug: kein Halt');
});

test('Was in der härtesten Kurve bricht, bricht quer im Wind; geradeaus nicht', () => {
  let weak = 0;
  const CORE = 'nose-2 body-2 body-2 engine-2 | fin-2@3.9';
  const heavy = design(`${CORE} arm-1(nose-14+body-3+engine-2)@2.2`);
  const braced = design(`${CORE} arm-1[b1](nose-14+body-3+engine-2)@2.2`);
  assert.equal(modelOf(braced)!.snap, null, 'mit Strebe hält sie');
  for (const d of [heavy, ...crafts]) {
    const m = modelOf(d)!;
    if (!m.snap) continue;
    weak++;
    const s = Object.assign(newSwing(), { held: true, wind: m.cruise });
    assert.equal(stepSwing(s, m, m.cruise, 0.1), null, 'geradeaus hält alles');
    s.angle = STOP;
    const goes = loadOf(s, m) > m.snap.limit;
    assert.equal(stepSwing(s, m, m.cruise, 0.05), goes ? 'snap' : null);
    assert.equal(stepSwing(s, m, m.cruise, 0.05), null, 'nur einmal');
    const gone = tornOff(d, m.snap);
    const parts = d.flatMap((q, section) => [{ section }, ...q.fins.map((_, fin) => ({ section, fin }))]);
    const lost = parts.filter(gone).length;
    assert.ok(lost > 0 && lost < parts.length, 'ein Stück bleibt hängen');
  }
  assert.ok(weak > 0);
  const m = modelOf(heavy)!;
  assert.ok(loadOf({ angle: STOP, wind: m.cruise }, m) > m.snap!.limit, 'der schwere Stapel reisst am Anschlag ab');
});

test('Widerstand: Summe wie im Flug, Anteile ergeben eins, quer ist mehr', () => {
  for (const d of [...crafts.slice(0, 80), ...STOCK.map((q) => design(q.text))]) {
    const m = modelOf(d)!;
    assert.ok(Math.abs(m.shares.reduce((n, q) => n + q.share, 0) - 1) < 1e-9);
    assert.ok(Math.abs(m.drag - dragOf(d).reduce((n, q) => n + q.drag, 0)) < 1e-9);
    assert.ok(m.shares.every((q, i) => !i || q.share <= m.shares[i - 1]!.share));
    assert.ok(dragForce(m, 300, 0.6) > dragForce(m, 300, 0) && dragForce(m, 400, 0) > dragForce(m, 300, 0));
    assert.ok(m.cruise >= WIND.min && m.cruise <= WIND.max && m.cruise % WIND.step === 0);
  }
  assert.equal(modelOf([]), null);
});
