import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertTransition,
  driverCanCancel,
  riderCanCancel,
} from '../src/services/ride/rideState.js';

test('ride transitions follow the booking workflow', () => {
  assert.doesNotThrow(() => assertTransition('searching', 'accepted'));
  assert.doesNotThrow(() => assertTransition('accepted', 'arrived'));
  assert.doesNotThrow(() => assertTransition('arrived', 'in_progress'));
  assert.doesNotThrow(() => assertTransition('in_progress', 'completed'));
  assert.throws(() => assertTransition('searching', 'completed'));
  assert.throws(() => assertTransition('completed', 'cancelled'));
  assert.throws(() => assertTransition('in_progress', 'cancelled'));
});

test('cancellation rights depend on role and status', () => {
  assert.equal(riderCanCancel('searching'), true);
  assert.equal(riderCanCancel('in_progress'), false);
  assert.equal(driverCanCancel('accepted'), true);
  assert.equal(driverCanCancel('searching'), false);
});
