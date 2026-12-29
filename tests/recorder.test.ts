import test from 'node:test';
import assert from 'node:assert/strict';
import { design } from '../src/core/blueprint.ts';
import { legsOf } from '../src/core/design.ts';
import { launch, STEP, stepFlight } from '../src/core/flight.ts';
import { closeTape, mark, newTape, summary, tapeStep } from '../src/core/recorder.ts';

/** fliegt mit fester Lenkung auf ein Ziel bei 0/0 zu, bis sie im Wasser ist oder vorbei */
function fly(text: string, distance: number, yaw = 0, pitch = -0.22) {
  const legs = legsOf(design(text));
  const f = launch(distance, yaw);
  f.pitch = pitch;
  const tape = newTape();
  for (let i = 0; i < 120 * 60 && f.pos.y > 0 && f.pos.z > -400; i++) {
    stepFlight(f, legs, { x: 0, y: 0 }, STEP);
    tapeStep(tape, f, { x: 0, y: 3, z: 0 });
  }
  return { f, tape };
}
test('Der Streifen zeigt den ganzen Flug in Zehntelsekunden', () => {
  const { f, tape } = fly('1111', 1500);
  const s = summary(tape);
  assert.ok(Math.abs(tape.samples.length - f.time * 10) < 4);
  assert.ok(tape.samples.every((x, i, all) => !i || (x.along >= all[i - 1]!.along && x.t > all[i - 1]!.t)));
  assert.ok(Math.abs(s.flown - Math.hypot(f.pos.x, f.pos.z - 1500)) < 25);
  assert.ok(s.speed > 100 && s.top > 300 && s.top < 340);
  mark(tape, 'Splash');
  assert.equal(tape.notes[0]!.along, s.flown);
});
test('Daneben: zu kurz, links, rechts oder darüber', () => {
  assert.equal(closeTape(fly('1111', 2600, 0, -0.35).tape, false, 20)!.side, 'short');
  // Rakete geht rechts am Ziel vorbei: yaw < 0 dreht nach rechts
  assert.equal(closeTape(fly('1111', 1200, -0.12).tape, false, 5)!.side, 'right');
  assert.equal(closeTape(fly('1111', 1200, 0.12).tape, false, 5)!.side, 'left');
  const over = closeTape(fly('1111', 900, 0, -0.1).tape, false, 5)!;
  assert.equal(over.side, 'high');
  assert.ok(over.distance > 60 && over.distance < 330);
  assert.equal(closeTape(fly('1111', 1200).tape, true, 5), null);
});
