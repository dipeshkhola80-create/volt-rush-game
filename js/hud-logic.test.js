import test from 'node:test';
import assert from 'node:assert/strict';
import { formatGearBadge, getShiftPrompt, rpmPercent } from './hud-logic.js';

const spec = { redline: 7000, limiter: 7200 };

test('formatGearBadge formats P, R, N, auto S-gears, and manual M-gears', () => {
  assert.equal(formatGearBadge({ gear: 0, gearLock: 'P', mode: 'auto' }), 'P');
  assert.equal(formatGearBadge({ gear: -1, mode: 'auto' }), 'R');
  assert.equal(formatGearBadge({ gear: 0, mode: 'manual' }), 'N');
  assert.equal(formatGearBadge({ gear: 3, mode: 'auto' }), 'S3');
  assert.equal(formatGearBadge({ gear: 2, mode: 'manual' }), 'M2');
});

test('getShiftPrompt recommends up/down shifts only in manual mode', () => {
  assert.equal(getShiftPrompt({ gear: 2, mode: 'auto', rpm: 6900, limiter: false }, spec, 20), null);
  assert.equal(getShiftPrompt({ gear: 2, mode: 'manual', rpm: 6200, limiter: false }, spec, 20), 'up');
  assert.equal(getShiftPrompt({ gear: 6, mode: 'manual', rpm: 7100, limiter: true }, spec, 60), null);
  assert.equal(getShiftPrompt({ gear: 3, mode: 'manual', rpm: 1800, limiter: false }, spec, 12), 'down');
  assert.equal(getShiftPrompt({ gear: 1, mode: 'manual', rpm: 1500, limiter: false }, spec, 6), null);
});

test('rpmPercent clamps smoothly to 0..100', () => {
  assert.equal(rpmPercent({ rpm: 0 }, spec), 0);
  assert.equal(rpmPercent({ rpm: 4000 }, spec), 50);
  assert.equal(rpmPercent({ rpm: 12000 }, spec), 100);
});
