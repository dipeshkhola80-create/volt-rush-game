import test from 'node:test';
import assert from 'node:assert/strict';
import { COUNTS, ONCOMING_SHARE, OPENING_GRACE_SEC, getOpeningTrafficPlan } from './traffic-rules.js';

test('opening traffic stays light with no oncoming cars during first 25 seconds', () => {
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

  const late = getOpeningTrafficPlan(22, 2);
  assert.equal(late.isOpeningGrace, true);
  assert.equal(late.maxActive, 6);
  assert.equal(late.allowOncoming, false);
});

test('full traffic density and oncoming share resume after opening grace window', () => {
  const low = getOpeningTrafficPlan(OPENING_GRACE_SEC, 0);
  const med = getOpeningTrafficPlan(OPENING_GRACE_SEC + 5, 1);
  const high = getOpeningTrafficPlan(60, 2);

  assert.equal(low.isOpeningGrace, false);
  assert.equal(low.maxActive, COUNTS[0]);
  assert.equal(low.allowOncoming, true);
  assert.equal(low.oncomingShare, ONCOMING_SHARE);
  assert.equal(med.maxActive, COUNTS[1]);
  assert.equal(high.maxActive, COUNTS[2]);
});
