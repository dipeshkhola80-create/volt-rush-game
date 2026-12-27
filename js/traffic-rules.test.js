import test from 'node:test';
import assert from 'node:assert/strict';
import { COUNTS, ONCOMING_SHARE, OPENING_GRACE_SEC, getOpeningTrafficPlan } from './traffic-rules.js';

test('opening traffic stays light and strictly one-way during first 25 seconds', () => {
  const start = getOpeningTrafficPlan(0, 1);
  assert.equal(start.isOpeningGrace, true);
  assert.equal(start.maxActive, 2);
  assert.equal(start.allowOncoming, false);
  assert.equal(start.oncomingShare, 0);
  assert.ok(start.minInitialAheadDist >= 120);

  const mid = getOpeningTrafficPlan(12, 2);
  assert.equal(mid.isOpeningGrace, true);
  assert.equal(mid.maxActive, 4);
  assert.equal(mid.allowOncoming, false);
  assert.equal(mid.oncomingShare, 0);

  const late = getOpeningTrafficPlan(22, 2);
  assert.equal(late.isOpeningGrace, true);
  assert.equal(late.maxActive, 6);
  assert.equal(late.allowOncoming, false);
  assert.equal(late.oncomingShare, 0);
});

test('full 4-lane highway density resumes after opening grace with zero oncoming traffic', () => {
  const low = getOpeningTrafficPlan(OPENING_GRACE_SEC, 0);
  const med = getOpeningTrafficPlan(OPENING_GRACE_SEC + 5, 1);
  const high = getOpeningTrafficPlan(60, 2);

  assert.equal(ONCOMING_SHARE, 0);
  assert.equal(low.isOpeningGrace, false);
  assert.equal(low.maxActive, COUNTS[0]);
  assert.equal(low.allowOncoming, false);
  assert.equal(low.oncomingShare, 0);
  assert.equal(med.maxActive, COUNTS[1]);
  assert.equal(high.maxActive, COUNTS[2]);
});
