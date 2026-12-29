/** Schlecht gebaute Grossraketen: jede scheitert auf ihre Art, und danach steht da, warum */
import assert from 'node:assert/strict';
import test from 'node:test';
import { altitude, arrived, autopilot, drop, dry, ignite, onPad, orbitOf, stepAscent, STEP, type Ascent, type Vehicle } from '../src/core/ascent.ts';
import { design } from '../src/core/blueprint.ts';
import { insertAt, parseDesign } from '../src/core/design.ts';
import { PARTS, type SectionId } from '../src/core/parts.ts';
import { courseOf, goalOf, payloadOf, rocketReport, vehicleOf, whyOf } from '../src/core/rocket.ts';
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
  assert.ok(vehicleOf(design(`${base}[n2]@1.98`))!.stages[0]!.lean === undefined);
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
