import test from 'node:test';
import assert from 'node:assert/strict';
import { add, balanceOf, fromCode, idAt, insert, joints, layout, MAX_LENGTH, missing, mount, parseDesign, partsIn, remove, shift, STARTER, statsOf, type Design } from '../src/core/design.ts';
import { finPart, isFin, PARTS, partsOf, sectionPart, type PartId } from '../src/core/parts.ts';
import { SHIPS } from '../src/core/ships.ts';

const ALL = PARTS.map((p) => p.id);
const ids = (d: Design) => d.map((s) => s.id).join(' ');
const fins = (d: Design) => layout(d).fins.map((f) => f.id).join(' ');

/** Regeln, die für jeden Bauplan gelten müssen */
function check(d: Design): void {
  const l = layout(d);
  assert.ok(l.length <= MAX_LENGTH + 1e-6);
  d.forEach((s, i) => {
    const { kind } = sectionPart(s.id);
    if (kind === 'nose') assert.equal(i, 0);
    if (kind === 'engine') assert.equal(i, d.length - 1);
    if (kind === 'nose' || kind === 'engine') assert.equal(s.fins.length, 0, 'Flossen nur am Rumpf');
    for (const f of s.fins) assert.ok(f.at >= -0.011 && f.at <= sectionPart(s.id).length + 0.011);
  });
  l.fins.forEach((f, i) => {
    const [a, b] = finPart(f.id).reach;
    assert.ok(f.z - a >= l.hull[0] - 0.011 && f.z + b <= l.hull[1] + 0.011, `${f.id} ragt hinaus: ${ids(d)}`);
    const next = l.fins[i + 1];
    if (next) assert.ok(f.z + b <= next.z - finPart(next.id).reach[0] + 0.011, `überlappt: ${ids(d)}`);
  });
}

/** immer gleiche Zufallszahlen */
function dice(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

test('Katalog: Kennungen eindeutig, Startrakete gratis', () => {
  assert.equal(new Set(ALL).size, ALL.length);
  for (const id of partsIn(STARTER)) assert.equal(PARTS.find((p) => p.id === id)!.price, 0, id);
  for (const shelf of ['nose', 'body', 'wings', 'engine'] as const) assert.equal(partsOf(shelf).filter((p) => p.price === 0).length, 1);
  assert.equal(missing(STARTER), null);
});

test('alte Raketen fliegen wie bisher', () => {
  const old: Record<string, [number, number, number, number]> = {
    1111: [130, 1700, 60, 30], 2211: [140, 2500, 110, 28], 2222: [190, 2600, 110, 38], 3322: [170, 3600, 260, 33],
    4322: [160, 3600, 430, 30], 3323: [220, 3500, 260, 31], 4333: [205, 3400, 430, 40]
  };
  for (const [code, [speed, range, damage, agility]] of Object.entries(old)) {
    const s = statsOf(fromCode(code));
    const near = (a: number, b: number, part: number, what: string) => assert.ok(Math.abs(a / b - 1) < part, `${code} ${what}: ${b} → ${a}`);
    near(s.speed, speed, 0.05, 'Tempo'); near(s.range, range, 0.08, 'Reichweite'); near(s.damage, damage, 0.12, 'Schaden'); near(s.agility, agility, 0.13, 'Wendigkeit');
    assert.equal(s.wobble, 0);
  }
  for (const n of '1234') for (const b of '123') for (const w of '123') for (const e of '123') {
    const d = fromCode(n + b + w + e);
    check(d); assert.equal(missing(d), null);
  }
});

test('Einsetzen, Abnehmen, Reihenfolge', () => {
  let d = insert(STARTER, 'charge-1', 1)!;
  assert.equal(ids(d), 'nose-1 charge-1 body-1 body-1 body-1 engine-1');
  assert.ok(statsOf(d).damage > statsOf(STARTER).damage && statsOf(d).speed <= statsOf(STARTER).speed);
  d = insert(d, 'nose-2')!;
  assert.equal(d.filter((s) => s.id.startsWith('nose')).length, 1);
  assert.equal(ids(insert(d, 'body-1', 0)!).startsWith('nose-2 body-1 charge-1'), true, 'nichts vor der Spitze');
  assert.equal(ids(insert(d, 'charge-1', 99)!).endsWith('charge-1 engine-1'), true, 'nichts hinter dem Antrieb');
  assert.equal(joints(d).length, d.length - 1);
  assert.equal(missing(remove(d, { section: 0 })), 'Spitze fehlt');
  assert.equal(missing(remove(d, { section: d.length - 1 })), 'Antrieb fehlt');
  assert.equal(missing(insert(insert([], 'nose-1')!, 'engine-1')!), 'Tank fehlt');
  assert.equal(missing(remove(STARTER, layout(STARTER).fins[0]!.spot)), 'Ruder fehlen');
  assert.equal(insert(fromCode('4333'), 'body-2'), null, 'zu lang');
  let empty = STARTER;
  while (empty.length) { empty = remove(empty, { section: 0 }); check(empty); statsOf(empty); balanceOf(empty); }
  assert.equal(ids(insert(empty, 'body-1')!), 'body-1');
});

test('Antippen: tauscht oder steckt sinnvoll an', () => {
  assert.equal(ids(add(STARTER, 'engine-2')!), 'nose-1 body-1 body-1 body-1 engine-2');
  assert.equal(ids(add(STARTER, 'charge-1')!), 'nose-1 charge-1 body-1 body-1 body-1 engine-1');
  assert.equal(fins(add(STARTER, 'fin-3')!), 'fin-3');
  const both = add(STARTER, 'wing-3')!;
  assert.equal(fins(both), 'wing-3 fin-1');
  assert.equal(fins(add(both, 'wing-2')!), 'wing-2 fin-1');
  assert.equal(add(insert([], 'nose-1')!, 'fin-1'), null, 'ohne Rumpf kein Halt');
});

test('Verschieben: ein Platz, Flossen springen über andere hinweg', () => {
  const d = insert(STARTER, 'charge-1', 1)!;
  const back = shift(d, { section: 1 }, 1)!;
  assert.equal(ids(back.design), 'nose-1 body-1 charge-1 body-1 body-1 engine-1');
  assert.equal(idAt(back.design, back.spot), 'charge-1');
  assert.equal(shift(d, { section: 1 }, -1), null); assert.equal(shift(d, { section: 0 }, 1), null);
  let now = { design: add(STARTER, 'wing-3')!, spot: layout(add(STARTER, 'wing-3')!).fins[1]!.spot };
  for (let i = 0; i < 40; i++) {
    const next = shift(now.design, now.spot, -1);
    if (!next) break;
    assert.equal(idAt(next.design, next.spot), 'fin-1');
    check(next.design); now = next;
  }
  assert.equal(fins(now.design), 'fin-1 wing-3', 'ganz vorn angekommen');
});

test('Flügel vorne: wendiger, dann wacklig; Elektronik beruhigt', () => {
  const base = add(STARTER, 'wing-2')!;
  const wing = layout(base).fins.find((f) => f.id === 'wing-2')!;
  const rest = remove(base, wing.spot);
  const at = (z: number) => mount(rest, 'wing-2', z)!;
  const [front, mid] = [at(1.3), at(2)];
  assert.ok(balanceOf(front).margin < balanceOf(mid).margin);
  assert.ok(statsOf(front).wobble > 0 && balanceOf(front).mood === 'wild');
  const smart = add(front, 'brain-1')!;
  assert.ok(statsOf(smart).wobble < statsOf(front).wobble);
  const stiff = fromCode('4311');
  assert.ok(balanceOf(stiff).margin > 3);
});

test('zehntausend Zufallsraketen: immer gültig, nie übermächtig', () => {
  const r = dice(11);
  const pick = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
  let flying = 0;
  for (let i = 0; i < 10000; i++) {
    let d: Design = [];
    for (let k = 2 + Math.floor(r() * 12); k--;) {
      const id = pick(ALL);
      const what = r();
      if (what < 0.15 && d.length) d = remove(d, { section: Math.floor(r() * d.length) });
      else if (what < 0.25 && d.length) d = shift(d, { section: Math.floor(r() * d.length) }, r() < 0.5 ? -1 : 1)?.design ?? d;
      else if (isFin(id)) d = mount(d, id, r() * 6) ?? d;
      else d = (what < 0.6 ? add(d, id) : insert(d, id, Math.floor(r() * 7))) ?? d;
    }
    check(d);
    const s = statsOf(d);
    for (const v of Object.values(s)) assert.ok(Number.isFinite(v) && v >= 0);
    const again = parseDesign(JSON.parse(JSON.stringify(d)), ALL);
    if (d.length) assert.deepEqual(again, d);
    if (missing(d)) continue;
    flying++;
    assert.ok(s.speed <= 255 && s.agility <= 60, ids(d));
    // grosse Schiffe brauchen weiterhin mehrere Treffer
    for (const ship of SHIPS.slice(4)) if (s.range > ship.distance * 1.05) assert.ok(s.damage * 2 <= ship.hp + 300, `${ship.name}: ${ids(d)} ${s.damage}`);
  }
  assert.ok(flying > 400, `nur ${flying} flugfähig`);
});

test('Bauplan lesen: Fremdes und Kaputtes fällt weg', () => {
  const owned: PartId[] = partsIn(STARTER);
  assert.deepEqual(parseDesign(JSON.parse(JSON.stringify(STARTER)), owned), STARTER);
  // alles abgenommen ist erlaubt
  assert.deepEqual(parseDesign([], owned), []);
  for (const bad of [null, 'x', [{ id: 'nose-4', fins: [] }], [{ id: 'fin-1' }], [{ id: 'body-1' }, { id: 'nose-1' }], [{ id: 'engine-1' }, { id: 'body-1' }], Array(9).fill({ id: 'body-1' }), [null]])
    assert.equal(parseDesign(bad, owned), null);
  const odd = parseDesign([{ id: 'nose-1' }, { id: 'body-1', fins: [{ id: 'fin-3', at: 0.4 }, { id: 'fin-1', at: 'x' }, { id: 'fin-1', at: 0.5 }, { id: 'fin-1', at: 99 }, { id: 'fin-1', at: 0.6 }, 7] }], owned)!;
  assert.equal(fins(odd), 'fin-1'); check(odd);
});

test('Tank antippen lässt die Ruder hinten', () => {
  let d = STARTER;
  assert.equal(balanceOf(d).mood, 'calm');
  d = add(d, 'body-2')!;
  assert.deepEqual(d.map((s) => s.id), ['nose-1', 'body-1', 'body-1', 'body-2', 'body-1', 'engine-1']);
  assert.deepEqual(d.map((s) => s.fins.length), [0, 0, 0, 0, 1, 0]);
  assert.equal(balanceOf(d).mood, 'calm');
});
