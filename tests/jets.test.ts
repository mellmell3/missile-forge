import test from 'node:test';
import assert from 'node:assert/strict';
import { add, fromCode, STARTER } from '../src/core/design.ts';
import { ALL_JETS, jetByTier, jetFor, jetNeeded, tooMuch } from '../src/core/jets.ts';

test('je schwerer und länger die Rakete, desto neuer das Flugzeug', () => {
  assert.equal(jetNeeded(STARTER).tier, 0);
  assert.equal(jetNeeded(fromCode('2211')).tier, 1);
  assert.equal(jetNeeded(fromCode('3222')).tier, 3);
  assert.equal(jetNeeded(fromCode('4111')).tier, 4);
  let d = STARTER;
  for (let i = 0; i < 3; i++) d = add(d, 'charge-2') ?? d;
  assert.ok(jetNeeded(d).tier >= 2, 'auch viele kleine Teile wiegen');
});
test('das neueste erforschte Flugzeug fliegt', () => {
  assert.equal(jetFor([0]).tier, 0);
  assert.equal(jetFor([0, 1, 2]).tier, 2);
  assert.equal(jetFor(ALL_JETS).tier, 5);
  assert.equal(tooMuch(jetByTier(0), STARTER), null);
  assert.equal(tooMuch(jetByTier(0), fromCode('2211')), 'wide');
  assert.equal(tooMuch(jetByTier(4), fromCode('4333')), null);
});
