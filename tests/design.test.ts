import test from 'node:test';
import assert from 'node:assert/strict';
import { add, addAt, balanceOf, chunkAt, heir, insertAt, legsOf, report, slots, stagesOf, itemAt, lengthOf, trimAll, trimAt, fromCode, idAt, insert, joints, layout, MAX_LENGTH, missing, mount, parseDesign, partsIn, remove, shift, STARTER, statsOf, type Design } from '../src/core/design.ts';
import { LORE, cleanTrim, COLORS, DROPS, finPart, isFin, PARTS, partsOf, sectionOf, sectionPart, WRAPS, type PartId, type Trim } from '../src/core/parts.ts';
import { launch, stepFlight, STEP } from '../src/core/flight.ts';
import { hitsFor } from '../src/core/mission.ts';
import { SHIPS } from '../src/core/ships.ts';
import { design } from '../src/core/blueprint.ts';
import { clusterOf } from '../src/core/racks.ts';

const ALL = PARTS.filter((p) => !p.space).map((p) => p.id);
const ids = (d: Design) => d.map((s) => s.id).join(' ');
const fins = (d: Design) => layout(d).fins.map((f) => f.id).join(' ');

/** Regeln, die für jeden Bauplan gelten müssen */
function check(d: Design): void {
  const l = layout(d);
  assert.ok(l.length <= MAX_LENGTH + 1e-6);
  d.forEach((s, i) => {
    const { kind } = sectionPart(s.id);
    if (kind === 'nose') assert.equal(i, 0);
    const next = d[i + 1] && sectionPart(d[i + 1]!.id).kind;
    if (kind === 'engine') assert.ok(!next || next === 'split', `nach dem Antrieb kommt ${next}`);
    if (kind === 'split') assert.ok(i > 0 && next !== 'split', ids(d));
    if (['nose', 'engine', 'split', 'mount', 'tail'].includes(kind) && !sectionPart(s.id).solid) assert.equal(s.fins.length, 0, 'Flossen nur am Rumpf');
    for (const f of s.fins) assert.ok(f.at >= -0.011 && f.at <= sectionOf(s).length + 0.011);
  });
  l.fins.forEach((f, i) => {
    const [a, b] = finPart(f.id).reach;
    assert.ok(l.zones.some(([lo, hi]) => f.z - a >= lo - 0.011 && f.z + b <= hi + 0.011), `${f.id} ragt hinaus: ${ids(d)}`);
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
  for (const shelf of ['nose', 'body', 'wings', 'engine'] as const) assert.ok(partsOf(shelf).some((p) => p.price === 0));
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
  assert.equal(missing(remove(d, { section: 0 })), 'No warhead');
  assert.equal(missing(remove(d, { section: d.length - 1 })), 'No motor');
  assert.equal(missing(insert(insert([], 'nose-1')!, 'engine-1')!), 'No fuel tank');
  assert.equal(missing(remove(STARTER, layout(STARTER).fins[0]!.spot)), 'No control fins');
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

/** irgendein Teil der Rakete zufällig anpassen */
function tinker(d: Design, r: () => number): Design {
  const section = Math.floor(r() * d.length);
  const count = d[section]!.fins.length;
  const spot = count && r() < 0.6 ? { section, fin: Math.floor(r() * count) } : { section };
  const change: Trim = r() < 0.4 ? { size: Math.floor(r() * 12) - 4 }
    : r() < 0.5 ? { metal: r() < 0.5 ? 'steel' : 'carbon' } : { color: Math.floor(r() * COLORS.length), wrap: Math.floor(r() * WRAPS.length) };
  return trimAt(d, spot, change) ?? d;
}

test('Zufallsraketen mit Anpassungen: nichts geht beim Umstecken oder Speichern verloren', () => {
  const r = dice(5);
  const pick = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
  const looks = (d: Design) => d.flatMap((s) => [s, ...s.fins]).map((x) => JSON.stringify({ id: x.id, ...cleanTrim(x.id, x) })).sort();
  let moved = 0;
  for (let i = 0; i < 4000; i++) {
    let d: Design = STARTER;
    for (let k = 8; k--;) d = r() < 0.5 ? tinker(d, r) : add(d, pick(ALL)) ?? d;
    check(d);
    assert.deepEqual(parseDesign(JSON.parse(JSON.stringify(d)), ALL, ['steel', 'carbon']), d);
    // schieben und umstecken lassen jedes Teil, wie es ist
    const section = Math.floor(r() * d.length);
    const next = shift(d, { section }, r() < 0.5 ? -1 : 1);
    if (next && layout(next.design).fins.length === layout(d).fins.length) {
      assert.deepEqual(looks(next.design), looks(d));
      moved++;
    }
    const out = remove(d, { section });
    const back = insertAt(out, chunkAt(d, section), section)?.design;
    if (back?.length === d.length && layout(back).fins.length === layout(d).fins.length) assert.deepEqual(looks(back), looks(d));
    for (const f of layout(d).fins) {
      const slid = shift(d, f.spot, 1);
      if (!slid) continue;
      const { at: _, ...was } = f.item;
      const { at: __, ...now } = itemAt(slid.design, slid.spot) as typeof f.item;
      assert.deepEqual(now, was);
    }
    // Lack ändert nie die Werte
    assert.deepEqual(statsOf(trimAll(d, { color: 3, wrap: 1 })), statsOf(d));
  }
  assert.ok(moved > 800, `nur ${moved} verschoben`);
});

test('Anpassen: Länge, Spannweite, Material, Lack', () => {
  const base = fromCode('4333');
  // ohne Anpassung alles wie in Stand 1.3
  assert.deepEqual(statsOf(base), { speed: 203, range: 3390, damage: 400, agility: 41, wobble: 0, soft: 1 });
  assert.equal(trimAt(base, { section: 1 }, { size: 0, color: 0 })![1]!.size, undefined);
  assert.equal(JSON.stringify(trimAt(trimAt(STARTER, { section: 1 }, { size: 3, color: 2 })!, { section: 1 }, { size: 0, color: 0 })), JSON.stringify(STARTER));
  // langer Tank: weiter, schwerer; Ruder am Ende bleiben am Ende
  const long = trimAt(STARTER, { section: 3 }, { size: 5 })!;
  assert.ok(Math.abs(lengthOf(long) - lengthOf(STARTER) - 0.5) < 1e-6);
  assert.ok(statsOf(long).range > statsOf(STARTER).range);
  const tail = (d: Design) => layout(d).hull[1] - layout(d).fins.at(-1)!.z;
  assert.ok(Math.abs(tail(long) - tail(STARTER)) < 0.011);
  assert.equal(trimAt(base, { section: 1 }, { size: 7 }), null, 'zu lang');
  // Material: leicht und heikel gegen schwer und zäh
  const all = (metal: 'steel' | 'carbon') => base.reduce<Design>((d, _, section) => trimAt(d, { section }, { metal })!, base);
  const [steel, carbon] = [all('steel'), all('carbon')];
  assert.ok(balanceOf(steel).mass > balanceOf(base).mass && balanceOf(carbon).mass < balanceOf(base).mass);
  assert.ok(statsOf(steel).soft < 0.8 && statsOf(carbon).soft > 1.2);
  assert.ok(statsOf(carbon).agility > statsOf(base).agility && statsOf(steel).agility < statsOf(base).agility);
  // austauschen behält Lack und Material, nicht die Grösse
  const red = trimAt(trimAt(base, { section: 0 }, { color: 5, metal: 'steel' })!, layout(base).fins.at(-1)!.spot, { size: 2, wrap: 1 })!;
  assert.deepEqual(add(red, 'nose-2')![0], { id: 'nose-2', metal: 'steel', color: 5, fins: [] });
  assert.deepEqual(heir(red, 'fin-1'), { wrap: 1 });
  // Ungültiges fällt weg
  assert.deepEqual(cleanTrim('nose-1', { size: 4, color: 99, wrap: -1, metal: 'gold' as 'steel' }), {});
  assert.deepEqual(cleanTrim('ballast-1', { metal: 'steel' }), {});
});

test('Neue Teile: Schwenkdüse lenkt allein, Klappflügel und Turbine tragen weit, Ballast zieht nach vorn', () => {
  const bare = remove(fromCode('2221'), layout(fromCode('2221')).fins.at(-1)!.spot);
  assert.equal(missing(bare), 'No control fins');
  const swivel = add(bare, 'engine-5')!;
  assert.equal(missing(swivel), null);
  assert.ok(statsOf(swivel).agility > 10);
  const base = fromCode('4333');
  assert.ok(statsOf(add(base, 'engine-4')!).range > statsOf(base).range * 1.3);
  assert.ok(statsOf(add(base, 'engine-4')!).speed < statsOf(base).speed * 0.7);
  assert.ok(statsOf(add(base, 'wing-5')!).range > statsOf(base).range * 1.1);
  const plain = fromCode('1111');
  assert.ok(balanceOf(add(plain, 'ballast-1')!).margin > balanceOf(plain).margin + 0.3);
});

test('vierzehntausend Zufallsraketen: immer gültig, nie übermächtig', () => {
  const r = dice(11);
  const pick = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
  /** Teile nach 1985 dürfen mehr, aber auch nicht alles */
  const modern = (d: Design) => partsIn(d).some((id) => LORE[id][0] > 1985);
  let flying = 0;
  for (let i = 0; i < 14000; i++) {
    let d: Design = [];
    for (let k = 2 + Math.floor(r() * 12); k--;) {
      const id = pick(ALL);
      const what = r();
      if (what < 0.15 && d.length) d = remove(d, { section: Math.floor(r() * d.length) });
      else if (what < 0.25 && d.length) d = shift(d, { section: Math.floor(r() * d.length) }, r() < 0.5 ? -1 : 1)?.design ?? d;
      else if (isFin(id)) d = mount(d, id, r() * 6) ?? d;
      else d = (what < 0.6 ? add(d, id) : insert(d, id, Math.floor(r() * 7))) ?? d;
    }
    if (d.length && i % 2) d = tinker(tinker(d, r), r);
    check(d);
    const s = statsOf(d);
    for (const v of Object.values(s)) assert.ok(typeof v === 'string' || typeof v === 'object' || v === true || (Number.isFinite(v) && v >= 0));
    const again = parseDesign(JSON.parse(JSON.stringify(d)), ALL, ['steel', 'carbon']);
    if (d.length) assert.deepEqual(again, d);
    if (missing(d)) continue;
    flying++;
    // mehrere Antriebe an einem Halter sind schneller, trinken aber auch schneller
    const cluster = d.some((x, k) => clusterOf(d, k) > 1);
    assert.ok(s.speed <= (modern(d) ? 370 : 270) + (cluster ? 100 : 0) && s.agility <= 60, `${ids(d)} ${s.speed}`);
    // grosse Schiffe brauchen weiterhin mehrere Treffer
    for (const ship of SHIPS.slice(4)) if (s.range > ship.distance * 1.05) assert.ok(hitsFor(ship.hp, s.damage) > 1 && s.damage <= (modern(d) ? 960 : 700), `${ship.name}: ${ids(d)} ${s.damage}`);
  }
  // Teile mit einem Haken scheitern blind zusammengesteckt öfter
  assert.ok(flying > 300, `nur ${flying} flugfähig`);
});

test('Bauplan lesen: Fremdes und Kaputtes fällt weg', () => {
  const owned: PartId[] = partsIn(STARTER);
  assert.deepEqual(parseDesign(JSON.parse(JSON.stringify(STARTER)), owned), STARTER);
  // alles abgenommen ist erlaubt
  assert.deepEqual(parseDesign([], owned), []);
  for (const bad of [null, 'x', [{ id: 'nose-4', fins: [] }], [{ id: 'fin-1' }], [{ id: 'body-1' }, { id: 'nose-1' }], Array(9).fill({ id: 'body-1' }), [null]])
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

/** Zwei Stufen: Turbine für den Weg, vorne eine schnelle kleine Rakete */
const twoStage = (): Design => {
  let d: Design = insert(insert(insert([], 'nose-2')!, 'body-1')!, 'engine-3')!;
  d = mount(d, 'fin-2', 1.85)!;
  for (const id of ['split-1', 'body-2', 'engine-4', 'fin-1'] as const) d = add(d, id)!;
  return d;
};
test('Stufen: antippen baut von oben nach unten, jede hat ihren Antrieb', () => {
  const d = twoStage();
  check(d);
  assert.equal(ids(d), 'nose-2 body-1 engine-3 split-1 body-2 engine-4');
  assert.deepEqual(stagesOf(d), [{ from: 0, to: 2 }, { from: 3, to: 5 }]);
  assert.equal(missing(d), null, JSON.stringify(report(d)));
  assert.deepEqual(parseDesign(JSON.parse(JSON.stringify(d)), ALL), d);
  // unfertig: genau gesagt, was wo fehlt
  assert.equal(missing(remove(d, { section: 5 })), 'Stage 1: no motor');
  assert.equal(missing(remove(d, { section: 2 })), 'Stage 2: no motor');
  assert.equal(missing(remove(d, { section: 4 })), 'Stage 1: no fuel tank');
  assert.equal(missing(remove(d, layout(d).fins[0]!.spot)), 'Stage 2: no control fins');
  // Antrieb tauschen nur in der gewählten Stufe
  assert.equal(ids(add(d, 'engine-2')!), 'nose-2 body-1 engine-3 split-1 body-2 engine-2');
  const front = addAt(d, 'engine-2', 0)!;
  assert.equal(ids(front.design), 'nose-2 body-1 engine-2 split-1 body-2 engine-4');
  assert.deepEqual(front.spot, { section: 2 });
  // Trennring hinter einem Antrieb nimmt die ganze Stufe mit und lässt sie wieder anstecken
  const stage = chunkAt(d, 3);
  assert.equal(ids(stage), 'split-1 body-2 engine-4');
  const rest = remove(d, { section: 3 });
  assert.equal(ids(rest), 'nose-2 body-1 engine-3');
  assert.deepEqual(insertAt(rest, stage)!.design, d);
  // ohne Antrieb davor trennt er nur
  assert.equal(ids(remove(insert(STARTER, 'split-1', 2)!, { section: 2 })), ids(STARTER));
  // nach dem Antrieb hält nichts ausser einem Trennring
  assert.deepEqual(slots(rest, [{ id: 'body-1', fins: [] }]).map((s) => s.index), [1, 2]);
  assert.deepEqual(slots(rest, [{ id: 'split-1', fins: [] }]).map((s) => s.index), [1, 2, 3]);
  // falsch herum gebaut darf man speichern, aber der strenge Bericht merkt es
  assert.equal(missing(parseDesign([{ id: 'nose-1' }, { id: 'engine-1' }, { id: 'body-1', fins: [{ id: 'fin-1', at: 0.6 }] }], ALL)!), 'Parts in the wrong order');
});
test('Stufen im Flug: hinten zuerst, danach leichter und wendiger', () => {
  const d = mount(twoStage(), 'boost-1', 3.2)!;
  const legs = legsOf(d);
  assert.deepEqual(legs.map((l) => [l.stage, l.side]), [[1, 'boost'], [1, undefined], [0, undefined]]);
  assert.ok(legs[0]!.speed > legs[1]!.speed, 'Zusatzraketen schieben');
  legs.reduce((a, b) => { assert.ok(b.balance.mass < a.balance.mass); return b; });
  assert.ok(legs[2]!.speed > legs[1]!.speed * 1.5, 'vorne die schnelle Stufe');
  const s = statsOf(d);
  assert.equal(s.range, legs.reduce((n, l) => n + l.range, 0));
  assert.equal(s.agility, legs[2]!.agility);
  const f = launch(9000);
  f.pos.y = 5000;
  const seen: number[] = [];
  while (f.phase !== 'empty' && f.time < 200) {
    stepFlight(f, legs, { x: 0, y: 0.2 }, STEP);
    if (seen.at(-1) !== (f.leg ?? 0)) seen.push(f.leg ?? 0);
  }
  assert.deepEqual(seen, [0, 1, 2]);
  assert.ok(Math.abs(f.flown - s.range) < 6, `${f.flown} ${s.range}`);
});
test('Trennring mit Abstand: fällt vor dem Ziel ab, leer spätestens wie immer', () => {
  const early = trimAt(twoStage(), { section: twoStage().findIndex((s) => s.id === 'split-1') }, { drop: 4 })!;
  assert.deepEqual(statsOf(early), statsOf(twoStage()), 'Werte bleiben');
  assert.deepEqual(legsOf(early).map((l) => l.drop), [DROPS[4], undefined]);
  const drops = (d: Design, from: number) => {
    const f = launch(from);
    f.pos.y = 5000;
    while (!f.leg && f.time < 200) stepFlight(f, legsOf(d), { x: 0, y: 0 }, STEP, Math.abs(f.pos.z));
    return [f.flown, f.pos.z] as const;
  };
  const [empty] = drops(twoStage(), 2600);
  const [flown, left] = drops(early, 2600);
  assert.ok(flown < empty && Math.abs(left - DROPS[4]!) < 5, `${flown} ${left}`);
  // weit weg: leer ist leer
  assert.ok(Math.abs(drops(early, 9000)[0] - empty) < 3);
});
test('Zünder, Zielpunkt und Aufschrift: nur wo es passt, ohne Einfluss auf die Werte ausser dem Zünder', () => {
  assert.deepEqual(cleanTrim('body-1', { fuze: 1, aim: 2, drop: 1, tint: 3, decal: 1, serial: 7 }), { decal: 1, serial: 7 });
  assert.deepEqual(cleanTrim('nose-1', { fuze: 2, decal: 1 }), { fuze: 2 });
  assert.deepEqual(cleanTrim('nose-1', { fuze: 3 }), {});
  assert.deepEqual(cleanTrim('seek-1', { aim: 1 }), {}, 'Wärme sieht keine Wasserlinie');
  assert.deepEqual(cleanTrim('seek-3', { aim: 1 }), { aim: 1 });
  assert.deepEqual(cleanTrim('body-2', { wrap: 2, tint: 4, decal: 2, serial: 7 }), { wrap: 2, tint: 4, decal: 2 });
  const plain = design('nose-2 seek-3 body-2 engine-2 | fin-2@3.0');
  const set = design('nose-2[z1] seek-3[a2] body-2[m1,o23,w2,i4] engine-2 | fin-2@3.0');
  assert.deepEqual(statsOf(set), { ...statsOf(plain), fuze: 1, aim: 2 });
  assert.deepEqual(parseDesign(JSON.parse(JSON.stringify(set)), PARTS.map((p) => p.id)), set);
});
test('Ladung in einer abgeworfenen Stufe zählt am Ziel nicht', () => {
  const d = insert(twoStage(), 'charge-1', 4)!;
  assert.equal(statsOf(d).damage, statsOf(twoStage()).damage);
  assert.ok(legsOf(d)[0]!.damage > statsOf(d).damage);
  assert.ok(report(d).some((i) => i.text === 'Charge S drops off before impact' && i.spot?.section === 4));
});
test('Symmetrie, Tankfüllung und Schubgrenze', () => {
  const spot = layout(STARTER).fins[0]!.spot;
  const six = trimAt(STARTER, spot, { count: 6 })!;
  assert.ok(statsOf(six).agility > statsOf(STARTER).agility && balanceOf(six).mass > balanceOf(STARTER).mass);
  assert.deepEqual(trimAt(six, spot, { count: 4 }), STARTER);
  assert.equal(cleanTrim('fin-1', { turn: 90 }).turn, undefined, 'eine Vierteldrehung sieht gleich aus');
  assert.equal(cleanTrim('fin-1', { turn: -15 }).turn, 75);
  const half = trimAt(STARTER, { section: 1 }, { fill: 2 })!;
  assert.ok(statsOf(half).range < statsOf(STARTER).range && balanceOf(half).mass < balanceOf(STARTER).mass);
  const slow = trimAt(STARTER, { section: STARTER.length - 1 }, { limit: 3 })!;
  assert.ok(statsOf(slow).speed < statsOf(STARTER).speed && statsOf(slow).range > statsOf(STARTER).range);
  assert.deepEqual(cleanTrim('nose-1', { fill: 2, limit: 1, count: 3 }), {});
});
