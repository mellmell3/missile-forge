import test from 'node:test';
import assert from 'node:assert/strict';
import { jetFor } from '../src/core/jets.ts';

test('grössere Teile bringen den besseren Jet, nie einen schlechteren', () => {
  assert.equal(jetFor(['nose-1', 'body-1', 'wings-1', 'engine-1']).tier, 1);
  assert.equal(jetFor(['nose-1', 'wings-3', 'engine-3']).tier, 1);
  assert.equal(jetFor(['nose-1', 'body-2']).tier, 2);
  assert.equal(jetFor(['nose-3', 'body-2']).tier, 3);
  assert.equal(jetFor(['nose-4', 'nose-1']).tier, 4);
});
