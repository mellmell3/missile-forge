/** Schlecht gebaute Grossraketen: jede scheitert auf ihre Art, und danach steht da, warum */
import assert from 'node:assert/strict';
import test from 'node:test';
import { altitude, arrived, autopilot, drop, dry, ignite, massOf, onPad, orbitOf, packsOf, spansOf, stepAscent, STEP, type Ascent, type Vehicle } from '../src/core/ascent.ts';
import { design } from '../src/core/blueprint.ts';
import { insertAt, parseDesign } from '../src/core/design.ts';
import { PARTS, type SectionId } from '../src/core/parts.ts';
import { RACK_LENGTH, rackLength } from '../src/core/racks.ts';
import { courseOf, figuresOf, goalOf, payloadOf, rocketReport, vehicleOf, whyOf } from '../src/core/rocket.ts';
import { newSave, parseSave } from '../src/core/save.ts';
import { siteById, spinOf } from '../src/core/sites.ts';

const CAPE = siteById('cape');
/** hands: null = mit Steuerrechner */
function fly(text: string, hands: number | null = null, most = 3000): { v: Vehicle; a: Ascent; why: string | null; top: number } {
  const d = design(text);
  const v = vehicleOf(d)!;
  const load = payloadOf(d);
  const goal = goalOf(load, CAPE);
  const a = onPad(v, spinOf(CAPE, courseOf(load, CAPE)));
  ignite(a);
  let top = 0;
  for (let i = 0; !a.end && i < most / STEP; i++) {
    stepAscent(a, v, hands ?? autopilot(a, v, goal));
    top = Math.max(top, altitude(a));
    if (hands === null && arrived(a, goal) && !a.burning) break;
    if (dry(a) && !a.held && top - altitude(a) > 60_000) break;
  }
  return { v, a, why: whyOf(v, a), top };
}

test('Zweiter Antrieb ohne Trennung: explodiert auf dem Startplatz', () => {
  const { a, why, top } = fly('sat-1 tank-1[s-3] bell-4 tank-1 bell-1');
  assert.equal(a.end, 'blast');
  assert.ok(a.t < 1 && top < 1);
  assert.match(why!, /High Bell fired straight into Tank A/);
});

test('Ohne Antrieb oder ohne Tank zündet nichts', () => {
  for (const [text, why] of [['sat-1 tank-1', /no engine/], ['sat-1 bell-1', /no fuel/], ['sat-1 tank-1[s-3] bell-4 ring-1 tank-1', /Stage 1 had no engine/]] as const) {
    const r = fly(text);
    assert.equal(r.a.end, 'dud', text);
    assert.ok(r.top < 0.01);
    assert.match(r.why!, why);
  }
});

test('Falsch Zusammengestecktes bleibt im Spielstand', () => {
  const save = newSave();
  save.owned = PARTS.map((p) => p.id);
  save.rocket = design('sat-1 tank-1[s-3] bell-4 tank-1 bell-1');
  assert.deepEqual(parseSave(JSON.stringify(save)).rocket, save.rocket);
});

test('Zu schwer: die Flamme frisst den Startplatz', () => {
  const { a, why } = fly('sat-3 tank-2 tank-2 tank-1 bell-1');
  assert.equal(a.end, 'pad');
  assert.match(why!, /Too heavy/);
});

test('Flossen vorn drehen sie um, Flossen hinten halten sie', () => {
  const bad = fly('sat-1 tank-1 bell-4 ring-1 tank-2 bell-2 | vane-1@0.9');
  assert.equal(bad.a.end, 'broke');
  assert.match(bad.why!, /Fins ahead/);
  assert.ok(rocketReport(design('sat-1 tank-1 bell-4 ring-1 tank-2 bell-2 | vane-1@0.9')).some((i) => i.text.startsWith('Fins too far forward')));
  const good = fly('sat-1 tank-1 bell-4 ring-1 tank-2 bell-2 | vane-1@2.9');
  assert.equal(good.a.end, null);
  assert.ok(orbitOf(good.a).peri > 100_000);
});

test('Booster nur auf einer Seite zieht sie schief, zwei heben sich auf', () => {
  const base = 'sat-1 tank-1[s-3] bell-4 ring-1 tank-1[s2] bell-1 | strap-1';
  const one = fly(`${base}[n1]@1.98`, 0);
  assert.equal(one.a.end, 'broke');
  assert.match(one.why!, /one side/);
  assert.ok(vehicleOf(design(`${base}[n2]@1.98`))!.stages[0]!.sides![0]!.lean === undefined);
  assert.equal(fly(`${base}[n2]@1.98`).a.end, null);
});

test('Oberstufe ohne Antrieb: oben ist Schluss', () => {
  const { a, why, top } = fly('sat-1 tank-1[s-3] ring-1 tank-1 bell-1');
  assert.ok(top > 50_000 && orbitOf(a).peri < 0);
  assert.match(why!, /Stage 2 had no engine/);
});

test('Zu schwach oder zu wenig Treibstoff: Sie fällt zurück, und das steht auch da', () => {
  const weak = fly('sat-1 tank-1[s-3] bell-7 ring-1 can-1');
  assert.ok(weak.a.end && weak.top > 50_000);
  assert.match(weak.why!, /Too little push/);
  const short = fly('sat-1 tank-1 bell-1');
  assert.ok(orbitOf(short.a).peri < 0);
  assert.match(short.why!, /Ran out of fuel/);
  // wer oben angekommen ist, braucht keinen Grund, auch mit ausgebranntem Feststoff
  assert.equal(fly('sat-1 can-2 ring-1 can-2 ring-1 can-1').why, null);
});

test('Ohne Nutzlast kommt sie hoch, bringt aber nichts mit', () => {
  const text = 'tank-1[s-3] bell-4 ring-1 tank-1 bell-1';
  assert.equal(payloadOf(design(text)), null);
  assert.ok(rocketReport(design(text)).some((i) => i.text === 'No payload' && i.level === 'warn'));
  const { a } = fly(text);
  assert.equal(a.end, null);
  assert.ok(orbitOf(a).peri > 100_000);
});

test('Irgendwas zusammengesteckt: jeder Flug endet mit echten Zahlen', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const space = PARTS.filter((p) => p.space && 'length' in p).map((p) => p.id as SectionId);
  let flown = 0;
  const ends = new Set<string>();
  for (let n = 0; n < 160; n++) {
    let d = design('');
    for (let i = 0, m = 1 + Math.floor(random() * 7); i < m; i++) d = insertAt(d, [{ id: space[Math.floor(random() * space.length)]!, fins: [] }], d.length, true)?.design ?? d;
    if (!d.length) continue;
    flown++;
    const text = d.map((s) => s.id).join(' ');
    assert.deepEqual(parseDesign(JSON.parse(JSON.stringify(d)), PARTS.map((p) => p.id), [], true), d, `${text}: übersteht das Speichern`);
    const v = vehicleOf(d)!;
    const a = onPad(v, spinOf(CAPE, courseOf(payloadOf(d), CAPE)));
    ignite(a);
    for (let i = 0; !a.end && i < 1500 / STEP; i++) {
      stepAscent(a, v, autopilot(a, v, goalOf(payloadOf(d), CAPE)));
      if (i % 200 === 0 && !a.held && dry(a)) drop(v, a);
    }
    assert.ok([a.x, a.y, a.vx, a.vy, a.g, a.pitch].every(Number.isFinite), text);
    assert.ok(!a.held || a.end, `${text}: steht ewig da`);
    if (a.end && a.end !== 'orbit') ends.add(a.end);
    const why = whyOf(v, a);
    assert.ok(why === null || (why.length > 10 && !/undefined|null/.test(why)), `${text}: ${why}`);
    for (const i of rocketReport(d)) assert.ok(!/undefined|NaN/.test(i.text), `${text}: ${i.text}`);
  }
  assert.ok(flown > 120 && ends.size >= 3, [...ends].join());
});

const CORE = 'sat-1 tank-1[s-3] bell-4 ring-1 tank-2 bell-2';
const beside = (arm: string, stack: string) => `${CORE} | ${arm}(${stack})@2.3`;

test('Seitenstapel: ohne Strebe reisst er ab, mit Strebe hält er', () => {
  const loose = fly(beside('arm-4', 'cone-1+tank-2+bell-2'));
  assert.equal(loose.a.end, 'snap');
  assert.match(loose.why!, /Drop Mount tore off.*no strut/);
  assert.ok(rocketReport(design(beside('arm-4', 'cone-1+tank-2+bell-2'))).some((i) => /needs a strut/.test(i.text)));
  const tied = fly(beside('arm-4[b1]', 'cone-1+tank-2+bell-2'));
  assert.equal(tied.a.end, null);
  assert.ok(orbitOf(tied.a).peri > 100_000);
  assert.deepEqual(rocketReport(design(beside('arm-4[b1]', 'cone-1+tank-2+bell-2'))), []);
});

test('Leitung: Der Rumpf trinkt zuerst von der Seite, das trägt weiter', () => {
  const dv = (arm: string, stack = 'cone-1+tank-2+bell-1') => figuresOf(design(beside(arm, stack)))!.dv;
  assert.ok(dv('arm-4[b1,p1]') > dv('arm-4[b1]') + 400, `${dv('arm-4[b1,p1]')} ${dv('arm-4[b1]')}`);
  // fest verschraubt schleppt sie die leeren Tanks mit
  assert.ok(dv('arm-4[b1]', 'cone-1+can-1') > dv('arm-3[b1]', 'cone-1+can-1') + 100);
  // Tanks ohne Antrieb nützen nur mit Leitung
  assert.ok(dv('arm-4[b1,p1]', 'cone-1+tank-1') > dv('arm-4[b1]', 'cone-1+tank-1') + 300);
  assert.ok(rocketReport(design(beside('arm-4', 'cone-1+tank-1'))).some((i) => i.text === 'Side tanks need a fuel line'));
  // Kerosin und Wasserstoff mischen sich nicht, Feststoff fliesst nicht
  for (const stack of ['cone-1+tank-1+bell-5', 'cone-1+can-1']) {
    const d = design(beside('arm-4[p1]', stack));
    assert.equal(vehicleOf(d)!.stages[0]!.sides![0]!.line, undefined, stack);
    assert.ok(rocketReport(d).some((i) => /carries nothing/.test(i.text)), stack);
  }
});

test('Drei Antriebe am Boden: Die leeren Seitenstapel fallen vor der Stufe', () => {
  const v = vehicleOf(design(beside('arm-4[b1,p1]', 'cone-1+tank-2+bell-1')))!;
  const a = onPad(v, 0);
  ignite(a);
  const goal = goalOf(payloadOf(design(CORE)));
  const seen: string[] = [];
  for (let i = 0; !a.end && a.stage === 0 && i < 400 / STEP; i++) {
    const on = a.packs[0]!.on;
    stepAscent(a, v, autopilot(a, v, goal));
    if (on && !a.packs[0]?.on) seen.push(`side ${a.fuel[0]! / v.stages[0]!.fuel > 0.9 ? 'full core' : 'empty core'}`);
  }
  assert.deepEqual(seen, ['side full core']);
  assert.equal(a.stage, 1);
  // fest verschraubt blockiert er die Trennung nicht
  const fixed = fly(beside('arm-3[b1]', 'cone-1+tank-2+bell-1'));
  assert.equal(fixed.a.end, null);
  assert.equal(fixed.a.stage, 1);
});

test('Seitenstapel falsch gebaut: schief, tot oder in Flammen', () => {
  const one = fly(beside('arm-4[b1,n1]', 'cone-1+tank-2+bell-1'));
  assert.ok(orbitOf(one.a).peri < 0);
  assert.match(one.why!, /side stack pushed on one side/);
  const back = fly(beside('arm-4[b1]', 'cone-1+bell-1+tank-2'));
  assert.equal(back.a.end, 'blast');
  assert.match(back.why!, /on the side fired straight into/);
  const empty = design(beside('arm-4', 'cone-1+bell-1'));
  assert.equal(vehicleOf(empty)!.stages[0]!.sides![0]!.motor, false);
  assert.ok(rocketReport(empty).some((i) => i.text === 'Side engine has no fuel'));
});

test('Gerechnetes und Geflogenes passen zusammen, auch mit Seitenstapeln', () => {
  for (const arm of ['arm-4[b1]', 'arm-4[b1,p1]', 'arm-3[b1]', 'arm-3[b1,p1]']) for (const stack of ['cone-1+tank-2+bell-1', 'cone-1+tank-1+bell-2', 'cone-1+tank-1', 'cone-1+can-1']) {
    const v = vehicleOf(design(beside(arm, stack)))!;
    const s = v.stages[0]!;
    const spans = spansOf(s, s.fuel, packsOf(s), 60_000);
    const total = spans.reduce((n, p) => n + p.rate * p.time, 0);
    const line = s.sides![0]!;
    // alles Erreichbare wird verbrannt, nicht mehr und nicht weniger
    const can = s.fuel + (line.motor || line.line ? line.fuel : 0);
    assert.ok(Math.abs(total - can) < 5, `${arm} ${stack}: ${total} ${can}`);
    assert.ok(spans.every((p) => p.time > 0 && p.dv > 0 && p.to < p.from));
  }
});

test('Zufällig Angestecktes: jeder Flug endet, nichts wird unendlich', () => {
  let seed = 11;
  const roll = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const parts = PARTS.filter((p) => p.space && 'length' in p && !('orbit' in p && p.orbit) && !('range' in p && p.range) && !['split', 'cargo'].includes(p.kind)).map((p) => p.id);
  let torn = 0;
  for (let k = 0; k < 160; k++) {
    const stack = Array.from({ length: 1 + roll(4) }, () => parts[roll(parts.length)]!).filter((id, i, all) => (id !== 'cone-1' || !i) && rackLength(all.slice(0, i + 1).map((x) => ({ id: x as SectionId, fins: [] }))) <= RACK_LENGTH);
    const text = beside(`arm-${3 + roll(2)}[${['n1', 'n2', 'n3', 'n4'][roll(4)]}${roll(2) ? ',p1' : ''}${roll(2) ? ',b1' : ''}]`, (stack.length ? stack : ['tank-1']).join('+'));
    const d = design(text);
    const v = vehicleOf(d)!;
    const f = figuresOf(d)!;
    assert.ok([f.mass, f.dv, f.push].every(Number.isFinite), text);
    rocketReport(d);
    const { a } = fly(text);
    if (a.cause?.includes('tore off')) torn++;
    assert.ok([a.x, a.y, a.vx, a.vy, a.pitch, a.g, ...a.fuel, ...a.packs.map((p) => p.left)].every(Number.isFinite) && a.fuel.every((x) => x >= 0), text);
    assert.ok(a.t < 2990, `${text} hört nicht auf`);
    assert.deepEqual(parseDesign(JSON.parse(JSON.stringify(d)), PARTS.map((p) => p.id), [], true), d, text);
    assert.ok(massOf(v, a) > 0, text);
  }
  assert.ok(torn > 3, String(torn));
});

test('Einzelne Seitenstapel gegenüber heben sich auf wie ein Paar', () => {
  const one = (turn: number) => `arm-4[b1,n1,t${turn}](cone-1+tank-2+bell-1)@2.3`;
  const pair = design(`${CORE} | arm-4[b1](cone-1+tank-2+bell-1)@2.3`);
  for (const [a, b] of [[0, 180], [90, 270], [45, 225]]) {
    const text = `${CORE} | ${one(a!)} ${one(b!)}`;
    const d = design(text);
    assert.equal(d.flatMap((s) => s.fins).length, 2, text);
    assert.deepEqual(rocketReport(d), [], text);
    assert.ok(Math.abs(figuresOf(d)!.dv - figuresOf(pair)!.dv) < 40);
    const flown = fly(text);
    assert.equal(flown.a.end, null, text);
    assert.ok(orbitOf(flown.a).peri > 100_000);
    // fehlt einer, zieht der andere sie weg
    const alone = design(`${CORE} | ${one(a!)}`);
    assert.equal(rocketReport(alone).filter((i) => /one side only/.test(i.text)).length, 1);
    assert.ok(orbitOf(fly(`${CORE} | ${one(a!)}`).a).peri < 0);
  }
  // brennt eine Seite früher aus, steht das im Rat
  const uneven = design(`${CORE} | ${one(0)} arm-4[b1,n1,t180](cone-1+tank-1+bell-1)@2.3`);
  assert.ok(rocketReport(uneven).some((i) => /one side only/.test(i.text)));
});

test('Seitenstapel an der Oberstufe: Schon die untere Stufe reisst sie ab, wenn die Strebe fehlt', () => {
  const upper = (arm: string) => `sat-1 tank-2 bell-1 ring-1 tank-2 bell-3 | ${arm}(cone-1+tank-2+bell-1)@1.4`;
  const loose = fly(upper('arm-4'));
  assert.equal(loose.a.stage, 0);
  assert.equal(loose.a.end, 'snap');
  assert.match(loose.why!, /tore off/);
  assert.ok(rocketReport(design(upper('arm-4'))).some((i) => /needs a strut/.test(i.text)));
  const tied = fly(upper('arm-4[b1]'));
  assert.notEqual(tied.a.end, 'snap');
  assert.ok(tied.a.stage > 0);
  assert.ok(!rocketReport(design(upper('arm-4[b1]'))).some((i) => /tears off/.test(i.text)));
});

test('Schubregler wirkt auch bei Trägerraketen, im Rumpf und an der Seite', () => {
  const limit = (d: ReturnType<typeof design>) => d.map((s) => ({ ...s, ...(s.id === 'bell-2' && { limit: 3 }), fins: s.fins.map((f) => ({ ...f, ...(f.stack && { stack: f.stack.map((x) => ({ ...x, ...(x.id === 'bell-1' && { limit: 3 }) })) }) })) }));
  const full = design(beside('arm-4[b1]', 'cone-1+tank-2+bell-1'));
  const [a, b] = [vehicleOf(full)!.stages[0]!, vehicleOf(limit(full))!.stages[0]!];
  assert.ok(Math.abs(b.sea / a.sea - 0.7) < 1e-9 && Math.abs(b.vac / a.vac - 0.7) < 1e-9);
  assert.ok(Math.abs(b.sides![0]!.sea / a.sides![0]!.sea - 0.7) < 1e-9);
  assert.equal(b.fuel, a.fuel);
});
