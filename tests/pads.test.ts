import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DUTIES, levelOf, type DutyId } from '../src/core/duties.ts';
import { bearing } from '../src/core/units.ts';
import { design } from '../src/core/blueprint.ts';
import { MISFIT, misfit } from '../src/core/boat.ts';
import { DIVE, DROP, dropFrom, JET_CALL, LINGER, needFrom, PADS, RISE, SHY, STAY, stockFor, SUB_CALL, SUB_STOCK } from '../src/core/pads.ts';
import { BASIC_GEAR, callBoat, contactById, designate, domain, fireAt, fireAuto, holdFire, jetEta, jetStep, live, newWatch, padOpen, padStep, padStock, padView, REACH, sendJet, settle, stepWatch, type Contact, type Watch } from '../src/core/watch.ts';
import { newSave, parseSave } from '../src/core/save.ts';

const STATS = { speed: 150, agility: 30, wobble: 0, damage: 400 };
const make = (id: DutyId, gear = BASIC_GEAR): Watch => newWatch(DUTIES[levelOf(id)]!, 7, gear);
/** laufen lassen, bis ein Schiff auf dem Radar steht */
function spotted(id: DutyId, pad: Watch['pad'], reach = 4000): { s: Watch; c: Contact } {
  const s = make(id);
  Object.assign(s, { pad, reach });
  for (let i = 0; i < 4000; i++) {
    stepWatch(s, 1 / 12);
    const c = live(s).find((x) => x.mark && domain(x) === 'sea');
    if (c) return { s, c };
  }
  throw new Error('nichts gefunden');
}
const run = (s: Watch, time: number, until: () => boolean = () => false): number => {
  let t = 0;
  while (t < time && !until()) { stepWatch(s, 1 / 12); t += 1 / 12; }
  return t;
};
const spoken = (s: Watch, text: string): boolean => s.lines.some((l) => l.text.includes(text));

test('jede Wache hat an allen vier Startorten Vorrat; im Sturm bleiben Flugzeuge und U-Boot weg', () => {
  for (const d of DUTIES) {
    const s = newWatch(d, 3);
    assert.equal(s.pad, 'ship');
    assert.equal(padStock(s, 'ship'), d.missiles);
    assert.equal(padStock(s, 'hangar'), d.storm ? 0 : stockFor(d.missiles));
    assert.ok(padStock(s, 'coast') >= 2);
    assert.equal(padStock(s, 'sub'), d.storm ? 0 : SUB_STOCK);
    assert.deepEqual(PADS.filter((p) => !padOpen(s, p)), d.storm ? ['hangar', 'sub'] : []);
    if (d.storm) assert.equal(holdFire(Object.assign(s, { pad: 'sub' }), { ship: 'patrol', x: 2000, z: 0 } as Contact, 4000), 'Too rough for the boat');
    if (d.storm) assert.equal(holdFire(Object.assign(s, { pad: 'hangar' }), { ship: 'patrol', x: 2000, z: 0 } as Contact, 4000), 'Flight deck closed');
  }
  const more = make('first', { ...BASIC_GEAR, shore: 2 });
  assert.equal(more.coast.left, make('first').coast.left + 2);
});
test('nur der gewählte Vorrat nimmt ab, und jede Rakete startet dort, wo sie steht', () => {
  for (const pad of PADS) {
    const { s, c } = spotted('first', pad);
    const before = PADS.map((p) => padStock(s, p));
    if (pad === 'hangar') {
      assert.equal(jetStep(s, c), 'launch');
      sendJet(s, c);
      run(s, 60, () => s.hangar.jet?.state === 'ready');
      assert.equal(jetStep(s, c), 'drop');
    }
    if (pad === 'sub') {
      Object.assign(c, { x: s.boat.at.x, z: s.boat.at.z - 1500 });
      assert.equal(padStep(s, c), 'surface');
      callBoat(s, c);
      run(s, 30, () => s.boat.state === 'up');
      assert.equal(padStep(s, c), 'fire');
    }
    const jet = { ...s.hangar.jet! };
    const from = fireAt(s, c);
    assert.deepEqual(PADS.map((p) => padStock(s, p)), before.map((n, i) => n - (PADS[i] === pad ? 1 : 0)));
    assert.deepEqual({ x: from.x, z: from.z }, pad === 'ship' ? { x: 0, z: 0 } : pad === 'coast' ? s.coast.at : pad === 'sub' ? s.boat.at : { x: jet.x, z: jet.z });
    assert.notEqual(holdFire(s, c, 1e5), '', `${pad} lädt nach`);
  }
});
test('Flugzeug: startet, meldet sich, wartet und bringt die Rakete ohne Befehl wieder heim', () => {
  const { s, c } = spotted('first', 'hangar');
  assert.equal(holdFire(s, c, 4000), '');
  sendJet(s, c);
  assert.equal(s.hangar.left, stockFor(s.duty.missiles) - 1);
  assert.match(holdFire(s, c, 4000), /^Jet \d+ s out$/);
  const eta = jetEta(s, c, s.reach);
  const took = run(s, 60, () => s.hangar.jet?.state === 'ready');
  assert.ok(Math.abs(took - eta) < 2.5, `angesagt ${eta.toFixed(1)}, gebraucht ${took.toFixed(1)}`);
  assert.ok(spoken(s, `${JET_CALL}, tally`));
  const { jet } = s.hangar;
  assert.ok(Math.abs(Math.hypot(jet!.x - c.x, jet!.z - c.z) - dropFrom(4000)) < 80);
  assert.equal(holdFire(s, c, 4000), '');
  const waited = run(s, 60, () => jet!.state === 'home');
  assert.ok(waited > LINGER - 2 && waited < LINGER + 2);
  assert.ok(spoken(s, 'bingo fuel'));
  run(s, 60, () => !s.hangar.jet);
  assert.equal(s.hangar.left, stockFor(s.duty.missiles), 'nicht abgeworfen, also wieder da');
});
test('Flugzeug umleiten und nach dem Abwurf eine Weile keines', () => {
  const { s, c } = spotted('first', 'hangar');
  run(s, 120, () => live(s).filter((x) => x.mark && domain(x) === 'sea').length > 1);
  const other = live(s).find((x) => x !== c && x.mark && domain(x) === 'sea')!;
  sendJet(s, c);
  run(s, 2);
  assert.equal(jetStep(s, other), 'redirect');
  assert.equal(holdFire(s, other, 4000), '');
  const left = s.hangar.left;
  sendJet(s, other);
  assert.equal(s.hangar.left, left, 'dasselbe Flugzeug');
  run(s, 60, () => s.hangar.jet?.state === 'ready');
  assert.equal(s.hangar.jet!.id, other.id);
  designate(s, other.id, 'hostile');
  fireAuto(s, other, STATS, 1);
  assert.equal(s.birds.length, 1);
  assert.ok(Math.hypot(s.birds[0]!.x - other.x, s.birds[0]!.z - other.z) <= DROP.far + 150);
  assert.equal(holdFire(s, c, 4000), 'Jet is landing');
  run(s, 60, () => !holdFire(s, c, 4000) || !contactById(s, c.id));
  assert.equal(s.hangar.jet, null);
});
test('selbstlenkend aus der Luft: Der Abwurf zählt auch dann für das Flugzeug, wenn inzwischen ein anderer Startort gewählt ist', () => {
  const { s, c } = spotted('first', 'hangar');
  designate(s, c.id, 'hostile');
  sendJet(s, c, true);
  assert.equal(s.hangar.jet!.auto, true);
  run(s, 60, () => s.hangar.jet?.state === 'ready');
  s.pad = 'ship';
  const { missiles, coast } = s;
  fireAuto(s, c, STATS, 1, 'skim', null, 'hangar');
  assert.equal(s.missiles, missiles);
  assert.equal(s.coast.left, coast.left);
  assert.equal(s.hangar.jet!.armed, false);
  assert.ok(spoken(s, 'cleared hot'));
});
test('das Ziel sinkt, während das Flugzeug unterwegs ist: Es kommt mit der Rakete zurück', () => {
  const { s, c } = spotted('first', 'hangar');
  sendJet(s, c);
  run(s, 1);
  settle(s, c, 0, { x: c.x, z: c.z });
  run(s, 80, () => !s.hangar.jet);
  assert.equal(s.hangar.jet, null);
  assert.equal(s.hangar.left, stockFor(s.duty.missiles));
});
test('Küste: zählt von der Batterie aus und schiesst auch dorthin, wo das Schiff nicht hinkommt', () => {
  const { s, c } = spotted('first', 'coast');
  const d = Math.hypot(c.x - s.coast.at.x, c.z - s.coast.at.z);
  assert.equal(holdFire(s, c, d + 50), '');
  assert.equal(holdFire(s, c, d - 50), 'Out of range');
  // recht voraus: das Schiff kann nicht, die Küste schon
  s.course = Math.atan2(c.x, -c.z);
  s.ordered = s.course;
  s.pad = 'ship';
  const ship = holdFire(s, c, 1e5);
  s.pad = 'coast';
  assert.equal(ship, 'Does not bear');
  assert.equal(holdFire(s, c, 1e5), '');
  designate(s, c.id, 'hostile');
  fireAuto(s, c, STATS, 2);
  assert.deepEqual(s.birds.map((b) => [b.x, b.z]), [[s.coast.at.x, s.coast.at.z], [s.coast.at.x, s.coast.at.z]]);
  assert.ok(spoken(s, bearing(c.x - s.coast.at.x, c.z - s.coast.at.z)));
});
/** Schiff nordwestlich vom Boot, alle anderen weit weg */
const off = (far = 1500): { s: Watch; c: Contact } => {
  const { s, c } = spotted('first', 'sub');
  for (const o of s.contacts) if (o !== c) Object.assign(o, { x: -5000, z: -5000, mark: null });
  s.waiting.length = 0;
  Object.assign(c, { x: s.boat.at.x, z: s.boat.at.z - far, speed: 0, side: 'hostile' });
  c.mark = { ...c.mark!, x: c.x, z: c.z };
  return { s, c };
};
test('U-Boot: taucht auf, meldet sich, wartet und geht ohne Befehl wieder auf Tiefe', () => {
  const { s, c } = off();
  assert.equal(holdFire(s, c, 1000), 'Out of range');
  assert.equal(holdFire(s, c, 2000), '');
  callBoat(s, c);
  assert.match(holdFire(s, c, 2000), /^Surfacing \d s$/);
  assert.ok(Math.abs(run(s, 60, () => s.boat.state === 'up') - RISE) < 0.3);
  assert.ok(spoken(s, `${SUB_CALL}, surfaced`));
  assert.equal(holdFire(s, c, 2000), '');
  assert.ok(Math.abs(run(s, 60, () => s.boat.state === 'diving') - STAY) < 0.3);
  assert.equal(holdFire(s, c, 2000), 'Boat is diving');
  assert.ok(Math.abs(run(s, 60, () => s.boat.state === 'deep') - DIVE) < 0.3);
  assert.equal(padStock(s, 'sub'), SUB_STOCK, 'die Rakete bleibt an Bord');
  // nach jedem Schuss taucht es weg, am Ende ist es leer
  for (let left = SUB_STOCK; left > 0; left--) {
    assert.equal(padStock(s, 'sub'), left);
    callBoat(s, c);
    run(s, 60, () => s.boat.state === 'up');
    fireAt(s, c);
    assert.equal(s.boat.state, 'diving');
    run(s, 60, () => s.boat.state === 'deep');
  }
  assert.equal(holdFire(s, c, 2000), 'Boat is empty');
});
test('U-Boot: Kommt ein Gegner zu nah, bleibt es unten oder taucht sofort weg', () => {
  const { s, c } = off(SHY - 20);
  assert.equal(holdFire(s, c, 2000), 'Contact near the boat');
  Object.assign(c, { z: s.boat.at.z - 1500 });
  c.mark!.z = c.z;
  callBoat(s, c);
  run(s, 60, () => s.boat.state === 'up');
  c.z = s.boat.at.z - SHY + 20;
  stepWatch(s, 1 / 12);
  assert.equal(s.boat.state, 'diving');
  assert.ok(spoken(s, 'crash dive'));
});
test('U-Boot: Der Schuss kommt von dort und überrascht die Abwehr', () => {
  const { s, c } = off();
  callBoat(s, c, true);
  run(s, 60, () => s.boat.state === 'up');
  designate(s, c.id, 'hostile');
  fireAuto(s, c, STATS, 1);
  assert.deepEqual(s.birds.map((b) => [b.x, b.z]), [[s.boat.at.x, s.boat.at.z]]);
  assert.equal(padStock(s, 'ship'), make('first').missiles, 'das Schiff behält seine Raketen');
  const slip = s.birds[0]!.slip;
  s.birds.length = 0;
  fireAuto(s, c, STATS, 1, 'skim', undefined, 'ship');
  assert.ok(slip > s.birds[0]!.slip, `${slip} statt ${s.birds[0]!.slip}`);
});
test('U-Boot: Was nicht in den Hangar passt', () => {
  const fits = (text: string) => misfit(design(text));
  assert.equal(fits('nose-2 body-2 body-2 engine-2 | fin-5@4.9'), null);
  assert.equal(fits('nose-2 body-2 engine-2 | fin-2@3.9'), 'wide');
  assert.equal(fits('nose-6 body-2 body-3 engine-4 | fin-5@5.7'), 'long');
  assert.equal(fits('nose-2 body-2 engine-2 | fin-5@3.9 arm-2[p1,b1,n4,t90](nose-14+body-2+engine-1)@2.2'), 'stacks');
  const { s, c } = off();
  s.boat.jam = MISFIT.long;
  assert.equal(holdFire(s, c, 2000), MISFIT.long);
});
test('Reichweite je Startort: Kreis, Bedarf und eine Rakete, die zu wenig weit kommt', () => {
  const s = make('first');
  assert.deepEqual(padView(s, 3000), { at: { x: 0, z: 0 }, reach: 3000 });
  s.pad = 'coast';
  assert.deepEqual(padView(s, 3000), { at: s.coast.at, reach: 3000 });
  s.pad = 'hangar';
  assert.equal(padView(s, 3000).reach, REACH);
  assert.equal(padView(s, DROP.near - 1).reach, 0);
  assert.equal(needFrom('ship', 3000), 3000);
  assert.ok(needFrom('coast', 3000) > 3000 && needFrom('hangar', 3000) < 3000 && needFrom('sub', 3000) < 2000);
  s.pad = 'sub';
  assert.deepEqual(padView(s, 3000), { at: s.boat.at, reach: 3000 });
  const { s: w, c } = spotted('first', 'hangar', DROP.near - 1);
  assert.equal(holdFire(w, c, DROP.near - 1), 'Out of range');
  w.hangar.heavy = true;
  assert.equal(holdFire(w, c, 4000), 'Too heavy for the jet');
});
test('der Startort bleibt gespeichert, ein kaputter Wert schadet nicht', () => {
  for (const [pad, want] of [['coast', 'coast'], ['hangar', 'hangar'], ['sub', 'sub'], ['ship', undefined], ['moon', undefined], [3, undefined]] as const) assert.equal(parseSave(JSON.stringify({ ...newSave(), pad })).pad, want);
});
