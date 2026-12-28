import test from 'node:test';
import assert from 'node:assert/strict';
import { add, fromCode, STARTER } from '../src/core/design.ts';
import { jetFor } from '../src/core/jets.ts';

test('je schwerer und länger die Rakete, desto besser der Jet', () => {
  assert.equal(jetFor(STARTER).tier, 1);
  assert.equal(jetFor(fromCode('1113')).tier, 1);
  assert.equal(jetFor(fromCode('2211')).tier, 2);
  assert.equal(jetFor(fromCode('3222')).tier, 3);
  assert.equal(jetFor(fromCode('4111')).tier, 4);
  assert.equal(jetFor(fromCode('4333')).tier, 4);
  let d = STARTER;
  for (let i = 0; i < 3; i++) d = add(d, 'charge-2') ?? d;
  assert.ok(jetFor(d).tier >= 3, 'auch viele kleine Teile wiegen');
});
