import test from 'node:test';
import assert from 'node:assert/strict';
import { attach, balanceOf, layout, legsOf, mount, overall, parseDesign, partsIn, piecesIn, pipe, plain, remove, report, shift, sideSlots, stackAt, statsOf, trimAll, trimAt, verdict, type Design } from '../src/core/design.ts';
import { design, lacking } from '../src/core/blueprint.ts';
import { readShared, shareText } from '../src/core/share.ts';
import { clashes, phasesOf, sideDamage, type Rack } from '../src/core/racks.ts';
import { punch } from '../src/core/damage.ts';
import { JETS, tooMuch } from '../src/core/jets.ts';
import { BASICS, techOf } from '../src/core/research.ts';
import { LAND, SHIPS } from '../src/core/ships.ts';
import { PARTS } from '../src/core/parts.ts';

const ALL = PARTS.filter((p) => !p.space).map((p) => p.id);
const CORE = 'nose-2 body-2 body-2 engine-2 | fin-2@3.9';
const rack = (arm: string, list: string, z = 2.4) => design(`${CORE} ${arm}(${list})@${z}`);
const ids = (d: Design) => piecesIn(d).map((s) => s.id).join(' ');

test('Seitenstapel: stecken, tauschen, schieben, abnehmen', () => {
  let d = design(`${CORE} arm-2@1.8`);
  const at = { section: d.findIndex((s) => s.fins.some((f) => f.id === 'arm-2')), fin: 0 };
  assert.equal(sideSlots(d, [plain('body-1')]).length, 1, 'leerer Träger: eine Naht');
  d = stackAt(d, at, [plain('engine-1')])!.design;
  d = stackAt(d, at, [plain('body-1')], 0)!.design;
  d = attach(d, 'nose-14', at)!.design;
  assert.equal(ids(d), 'nose-2 body-2 arm-2 nose-14 body-1 engine-1 body-2 fin-2 engine-2');
  assert.equal(sideSlots(d, [plain('body-1')]).length, 3, 'vor die Spitze geht nichts');
  assert.equal(sideSlots(d, [plain('nose-1')]).length, 1);
  assert.equal(ids(stackAt(d, at, [plain('nose-1')])!.design).includes('nose-14'), false, 'Spitze löst Spitze ab');
  assert.equal(stackAt(d, at, [plain('split-1')]), null, 'Trennring geht nicht');
  // gewählter Antrieb wird getauscht, sonst dahinter
  assert.match(ids(attach(d, 'engine-2', { ...at, sub: 2 })!.design), /body-1 engine-2 body-2/);
  assert.match(ids(attach(d, 'body-6', { ...at, sub: 1 })!.design), /body-1 body-6 engine-1/);
  const moved = shift(attach(d, 'body-6', { ...at, sub: 1 })!.design, { ...at, sub: 2 }, -1)!;
  assert.match(ids(moved.design), /body-6 body-1 engine-1/);
  assert.equal(shift(d, { ...at, sub: 1 }, -1), null, 'nicht vor die Spitze');
  assert.equal(ids(remove(d, { ...at, sub: 1 }, true)), 'nose-2 body-2 arm-2 nose-14 engine-1 body-2 fin-2 engine-2');
  assert.equal(ids(remove(d, at, true)), 'nose-2 body-2 body-2 fin-2 engine-2');
  // anpassen
  assert.equal(trimAt(d, { ...at, sub: 1 }, { size: 2 })![at.section]!.fins[0]!.stack![1]!.size, 2);
  assert.ok(trimAll(d, { color: 3 })[at.section]!.fins[0]!.stack!.every((s) => s.color === 3));
  // Leitung zählt als Teil
  const fed = pipe(d, null)!.design;
  assert.ok(partsIn(fed).includes('line-1') && !partsIn(d).includes('line-1'));
  assert.equal(pipe(fed, null), null, 'nur eine je Träger');
  assert.deepEqual(lacking(fed, { owned: ALL.filter((x) => x !== 'line-1' && x !== 'nose-14'), metals: [] }).sort(), ['line-1', 'nose-14']);
});

test('Zwei Träger am gleichen Ort: der zweite dreht sich quer, der dritte hat keinen Platz', () => {
  let d = rack('arm-1', 'body-1+engine-1', 1.9);
  const n = (x: Design) => piecesIn(x).filter((p) => p.id === 'arm-1').length;
  d = mount(d, { id: 'arm-1', stack: [plain('body-1')] }, 2.3)!;
  assert.equal(n(d), 2);
  assert.equal(piecesIn(d).filter((p) => p.turn === 90).length, 1);
  assert.equal(mount(d, { id: 'arm-1', stack: [plain('body-1')] }, 2.7), null);
});

test('Speichern, teilen und wieder lesen: jedes Teil an seinem Platz', () => {
  const d = design(`${CORE} arm-2[p1,n3](nose-14[c2]+body-1[s2,steel]+engine-1[l2])@2.4`);
  assert.equal(piecesIn(d).length, 9);
  const back = parseDesign(JSON.parse(JSON.stringify(d)), ALL, ['steel']);
  assert.deepEqual(back, d);
  const text = shareText({ name: 'Triple', design: d });
  assert.match(text, /arm-2\[n3,p1\]\(nose-14\[c2\]\+body-1\[s2,steel\]\+engine-1\[l2\]\)@/);
  assert.deepEqual(readShared(text), { name: 'Triple', design: d, space: false });
  assert.equal(readShared(text.replace('body-1', 'body-1(')), null);
  // was uns nicht gehört, fällt weg
  const less = parseDesign(JSON.parse(JSON.stringify(d)), ALL.filter((x) => x !== 'body-1' && x !== 'line-1'), ['steel'])!;
  assert.equal(ids(less), 'nose-2 body-2 arm-2 nose-14 body-2 fin-2 engine-2');
  assert.equal(partsIn(less).includes('line-1'), false);
});

test('Treibstoff: jeder für sich, mit Leitung trinkt der Rumpf zuerst von der Seite', () => {
  const side = (extra: Partial<Rack>): Rack => ({ n: 2, fuel: 500, motors: [1], power: 130, thrift: 1, line: false, drops: true, ...extra }) as Rack;
  const core = { fuel: 2000, engines: 1, thrift: 1 };
  // ohne Leitung: Seite 500 lang, Rumpf brennt mit und hat dann noch 1500
  assert.deepEqual(phasesOf(core, [side({})]).map((p) => [p.span, p.core, p.lit.length, p.empty]), [[500, true, 1, [0]], [1500, true, 0, []]]);
  // mit Leitung: drei Antriebe trinken aus 1000, danach ist der Rumpf noch voll
  const fed = phasesOf(core, [side({ line: true })]).map((p) => p.span);
  assert.ok(Math.abs(fed[0]! - 1000 / 3) < 1e-6 && fed[1] === 2000, String(fed));
  // nur Tanks: ohne Leitung nutzlos, mit Leitung ein Zusatztank
  assert.deepEqual(phasesOf(core, [side({ motors: [], fuel: 0 })]).map((p) => p.span), [2000]);
  assert.deepEqual(phasesOf(core, [side({ motors: [], line: true })]).map((p) => p.span), [1000, 2000]);
  // Antrieb ohne Tank an der Leitung nimmt vom Rumpf
  assert.ok(Math.abs(phasesOf(core, [side({ line: true, fuel: 0 })])[0]!.span - 2000 / 3) < 1e-6);
  // leere Tanks überall: nichts brennt
  assert.deepEqual(phasesOf({ fuel: 0, engines: 1, thrift: 1 }, []), []);
});

test('Flug: Seitenantriebe machen schneller, Leitung bringt weiter, tote Tanks bremsen', () => {
  const plain0 = statsOf(design(CORE));
  const push = legsOf(rack('arm-2', 'nose-14+body-1+engine-1'));
  assert.equal(push.length, 2);
  assert.ok(push[0]!.speed > plain0.speed * 1.05, `${push[0]!.speed} ${plain0.speed}`);
  assert.deepEqual([push[0]!.racks!.gone.length, push[1]!.racks!.lit.length], [1, 0]);
  const tanks = statsOf(rack('arm-2', 'nose-14+body-1'));
  const fed = statsOf(rack('arm-2[p1]', 'nose-14+body-1'));
  assert.ok(tanks.range < plain0.range && fed.range > plain0.range * 1.2, `${tanks.range} ${plain0.range} ${fed.range}`);
  const both = [statsOf(rack('arm-2', 'nose-14+body-2+engine-2')), statsOf(rack('arm-2[p1]', 'nose-14+body-2+engine-2'))];
  assert.ok(both[1]!.range > both[0]!.range * 1.05, `${both.map((s) => s.range)}`);
  // fest verschraubt: fliegt leer weiter mit, das kostet
  const stay = legsOf(rack('arm-1', 'nose-14+body-1+engine-1'));
  assert.equal(stay.length, 2);
  assert.equal(stay[0]!.racks!.gone.length, 0);
  assert.ok(stay[1]!.speed < push[1]!.speed);
  assert.ok(stay[1]!.balance.mass < stay[0]!.balance.mass, 'leere Tanks wiegen weniger');
  // Sprengköpfe an der Seite zählen zu einem Viertel, siehe unten
  assert.equal(statsOf(rack('arm-1', 'nose-1')).damage, plain0.damage + 28);
  // nur Seitenantriebe gehen auch
  const wide = design('nose-2 body-2 body-1 | fin-2@3.3 arm-1(nose-14+body-1+engine-1)@2');
  assert.equal(verdict(wide), null);
  assert.ok(statsOf(wide).range > 300);
  // alle Zahlen endlich, Gewicht stimmt
  for (const d of [wide, rack('arm-1', 'engine-1'), rack('arm-2[n6]', 'body-6+engine-4')]) for (const l of legsOf(d)) for (const v of [l.speed, l.range, l.agility, l.wobble, l.balance.margin]) assert.ok(Number.isFinite(v));
  assert.equal(balanceOf(rack('arm-1', 'ballast-1')).mass, balanceOf(rack('arm-1', 'body-6[f3]')).mass + 2 * (60 - 10 - 4));
  assert.ok(overall(rack('arm-1', 'body-3+body-2', 1.5)) > overall(design(CORE)));
});

test('Pannen an der Seite: einseitig, in den Tank geschossen, Flossen verbrannt', () => {
  const cause = (d: Design) => verdict(d)?.cause;
  assert.equal(cause(rack('arm-2', 'nose-14+body-1+engine-1')), undefined);
  assert.equal(cause(rack('arm-2[n1]', 'nose-14+body-2+engine-2')), 'spin');
  assert.match(verdict(rack('arm-2[n1]', 'nose-14+body-2+engine-2'))!.text, /side stack/);
  assert.equal(cause(rack('arm-2', 'body-1+engine-1+body-1')), 'burn');
  assert.equal(cause(design(`nose-2 body-2 body-2 engine-2 | fin-2[t45]@3.9 arm-1(nose-14+body-1+engine-1)@1.9`)), 'scorch');
  // der strenge Bericht merkt jede davon und sagt, was nichts nützt
  for (const d of [rack('arm-2[n1]', 'nose-14+body-2+engine-2'), rack('arm-2', 'body-1+engine-1+body-1')]) assert.ok(report(d).some((i) => i.level === 'stop'));
  assert.ok(report(rack('arm-2', 'nose-14+body-1')).some((i) => /fuel line/.test(i.text)));
  assert.ok(report(design(`${CORE} arm-1@2`)).some((i) => /carries nothing/.test(i.text)));
});

test('Was man bauen kann, geht beim Laden nie verloren: 1500 wilde Handgriffe mit Seitenstapeln', () => {
  let seed = 20261229;
  const roll = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
  const hull = PARTS.filter((p) => !p.space && 'length' in p).map((p) => p.id);
  const fins = PARTS.filter((p) => !p.space && 'reach' in p).map((p) => p.id);
  let [racks, tight] = [0, 0];
  for (let round = 0; round < 60; round++) {
    let d: Design = design(`${CORE} arm-${1 + roll(2)}[p${roll(2)},t${roll(4) * 15}](nose-14+body-6+engine-1)@${1.2 + roll(20) / 10}`);
    for (let k = 0; k < 25; k++) {
      const spots = d.flatMap((s, section) => [{ section }, ...s.fins.flatMap((f, fin) => [{ section, fin }, ...(f.stack ?? []).map((_, sub) => ({ section, fin, sub }))])]);
      const spot = spots[roll(spots.length)] ?? null;
      const part = [...hull, ...fins, 'arm-1', 'arm-2', 'arm-2'][roll(hull.length + fins.length + 3)]!;
      const next = [
        () => attach(d, part as 'body-1', spot)?.design, () => attach(d, (['body-6', 'engine-1', 'nose-14'] as const)[roll(3)]!, spot)?.design,
        () => spot && d.length > 2 && remove(d, spot, true), () => spot && shift(d, spot, roll(2) ? 1 : -1, true)?.design,
        () => spot && trimAt(d, spot, { size: roll(3) - 1 }), () => spot && trimAt(d, spot, { count: 1 + roll(6), turn: roll(8) * 15 })
      ][roll(6)]!();
      if (!next) continue;
      d = next;
      const again = parseDesign(JSON.parse(JSON.stringify(d)), ALL, ['steel', 'titan', 'carbon', 'alloy'] as never);
      assert.ok(again, `nicht mehr lesbar: ${JSON.stringify(d)}`);
      assert.deepEqual(again, d);
      racks += Number(d.some((s) => s.fins.some((f) => f.stack)));
      tight += Number(clashes(d, layout(d).starts) > 0);
      statsOf(d); verdict(d); report(d);
    }
  }
  assert.ok(racks > 300, `nur ${racks} Baupläne mit Seitenstapeln`);
  assert.ok(tight < racks * 0.1, `${tight} von ${racks} stecken ineinander`);
});

test('Nichts verschwindet still: Teile mit Flossen gehen nicht an die Seite, eine Leitung ändert keine Symmetrie', () => {
  const d = rack('arm-2', 'nose-14+body-6+engine-1');
  const at = { section: d.findIndex((s) => s.fins.some((f) => f.stack)), fin: 0 };
  const finned = d.find((s) => s.fins.some((f) => f.id === 'fin-2'))!;
  assert.equal(stackAt(d, at, [finned], 1), null);
  assert.ok(stackAt(d, at, [{ ...finned, fins: [] }], 1));
  assert.equal(pipe(d, at)!.design[at.section]!.fins[0]!.count, d[at.section]!.fins[0]!.count);
});

test('Nur Seitenantriebe reichen, und hintereinander heizen sie sich ein', () => {
  const side = design('nose-2 body-2 body-2 | fin-2@3.5 arm-1(nose-14+body-2+engine-1)@1.9');
  assert.equal(verdict(side), null);
  assert.deepEqual(report(side).filter((i) => i.level === 'stop'), []);
  const row = design('nose-2 body-2 body-2 body-2 engine-2 | fin-2@5.4 arm-1(body-6+engine-1)@1.4 arm-1(nose-14+body-6)@3.4');
  assert.equal(verdict(row)?.cause, 'burn');
  assert.match(verdict(row)!.text, /^Spark on the side fired straight into the Nose Cone behind it\.$/);
  // quer dazu passiert nichts
  assert.equal(verdict(design('nose-2 body-2 body-2 body-2 engine-2 | fin-2@5.4 arm-1(body-6+engine-1)@1.4 arm-1[t90](nose-14+body-6)@3.4')), null);
});

test('Ladungen an der Seite ersetzen keine Forschung', () => {
  assert.equal(sideDamage(60, []), 0);
  assert.equal(sideDamage(400, [60]), 15, 'eine kleine zählt zu einem Viertel');
  assert.equal(sideDamage(60, [60, 60, 60, 60, 60, 60]), 15, 'viele bringen nicht mehr als eine');
  assert.equal(sideDamage(0, [60, 60]), 15, 'nur an der Seite: schwach, aber kein Blindgänger');
  assert.equal(sideDamage(60, [400]), 100, 'eine erforschte schwere hilft auch dort');
  // nur Teile, die 1944 ohne Forschung da sind, in jeder Länge und mit jedem Kranz
  const cores = [1, 2, 3, 4, 5, 6].map((n) => Array(n).fill('body-1').join(' '));
  const seen = cores.flatMap((core, k) => [0, 1, 2, 3, 4].flatMap((rings) => [2, 3, 4, 6, 8].flatMap((n) => {
    const end = 0.56 + (k + 1) * 0.9;
    if (rings && 0.7 + (rings - 1) * 0.75 > end - 0.3) return [];
    const arms = Array.from({ length: rings }, (_, i) => `arm-1[n${n}](nose-1)@${(0.7 + i * 0.75).toFixed(2)}`).join(' ');
    const d = design(`nose-1 ${core} engine-1 | fin-1@${(end - 0.15).toFixed(2)} ${arms}`);
    return report(d).some((i) => i.level === 'stop') ? [] : [d];
  })));
  assert.ok(seen.length > 60);
  assert.ok(seen.every((d) => partsIn(d).every((id) => BASICS.includes(techOf(id).id))));
  assert.ok(Math.max(...seen.filter((d) => !tooMuch(JETS[0]!, d)).map((d) => statsOf(d).damage)) <= 90);
  const sinks = (id: string) => seen.some((d) => { const t = [...SHIPS, ...LAND].find((x) => x.id === id)!; return punch(statsOf(d), t) * t.missiles >= t.hp; });
  for (const id of ['dinghy', 'speedboat', 'trawler']) assert.ok(sinks(id), id);
  for (const id of ['patrol', 'corvette', 'frigate', 'cruiser', 'carrier', 'battleship', 'station', 'bunker', 'base']) assert.ok(!sinks(id), `${id} braucht ein erforschtes Teil`);
  assert.ok(report(rack('arm-1', 'nose-1')).some((i) => i.text === 'Side warheads add only a quarter'));
});
