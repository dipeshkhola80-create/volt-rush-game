import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STARTING_CREDITS_VC,
  TOLL_COST_VC,
  TOLL_MIN_SPACING_M,
  TOLL_MAX_SPACING_M,
  FUEL_FULL_COST_VC,
  FUEL_LOW_THRESHOLD,
  FUEL_MAX,
  pickNextTollDistance,
  computeTollDeduction,
  computeRefuelCost,
  computeFuelBurn,
  computeRefuelStep,
  isLowFuel,
  shouldBarricadeOpen,
  computeTollApproachSpeed,
} from './toll-fuel.js';

test('starting balance covers exactly 10 tolls of 100 VC each', () => {
  assert.equal(STARTING_CREDITS_VC, 1000);
  assert.equal(TOLL_COST_VC, 100);
  let bal = STARTING_CREDITS_VC;
  for (let i = 0; i < 10; i++) {
    const res = computeTollDeduction(bal);
    assert.equal(res.charged, 100);
    assert.equal(res.paidFull, true);
    bal = res.nextCredits;
  }
  assert.equal(bal, 0);
  const broke = computeTollDeduction(bal);
  assert.equal(broke.charged, 0);
  assert.equal(broke.nextCredits, 0);
  assert.equal(broke.paidFull, false);
});

test('toll spacing is always strictly 3 km to 4 km from previous toll', () => {
  assert.equal(pickNextTollDistance(0, () => 0), TOLL_MIN_SPACING_M);
  assert.equal(pickNextTollDistance(0, () => 1), TOLL_MAX_SPACING_M);
  assert.equal(pickNextTollDistance(3500, () => 0.5), 7000);
  for (const r of [0, 0.15, 0.5, 0.85, 1]) {
    const next = pickNextTollDistance(4200, () => r);
    const gap = next - 4200;
    assert.ok(gap >= 3000 && gap <= 4000, `gap ${gap} must be in 3000..4000 m`);
  }
});

test('fuel cost is max 100 VC from 0% to 100% and low-fuel warning fires at <= 25%', () => {
  assert.equal(computeRefuelCost(0, 100), FUEL_FULL_COST_VC);
  assert.equal(computeRefuelCost(50, 100), 50);
  assert.equal(computeRefuelCost(100, 100), 0);
  assert.equal(isLowFuel(25), true);
  assert.equal(isLowFuel(10), true);
  assert.equal(isLowFuel(0), true);
  assert.equal(isLowFuel(25.1), false);
  assert.equal(isLowFuel(80), false);
});

test('refueling loop charges at most 100 VC from empty to full', () => {
  let fuel = 0;
  let credits = 1000;
  let totalSpent = 0;
  for (let i = 0; i < 600 && fuel < FUEL_MAX; i++) {
    const step = computeRefuelStep(fuel, credits, 0.05);
    fuel = step.nextFuel;
    credits = step.nextCredits;
    totalSpent += step.costVC;
  }
  assert.equal(fuel, FUEL_MAX);
  assert.equal(totalSpent, 100);
  assert.equal(credits, 900);
});

test('fuel burns faster at high speed and boost, and stays 0 while idle parked', () => {
  assert.equal(computeFuelBurn(0.1, 0, 0, false), 0);
  const cruise = computeFuelBurn(0.1, 25, 0.4, false);
  const fast = computeFuelBurn(0.1, 60, 1.0, false);
  const boost = computeFuelBurn(0.1, 60, 1.0, true);
  assert.ok(cruise > 0);
  assert.ok(fast > cruise);
  assert.ok(boost > fast);
});

test('barricade lifts before vehicle arrives and closes after vehicle passes', () => {
  assert.equal(shouldBarricadeOpen([60]), false);
  assert.equal(shouldBarricadeOpen([30]), true);
  assert.equal(shouldBarricadeOpen([0]), true);
  assert.equal(shouldBarricadeOpen([-12]), true);
  assert.equal(shouldBarricadeOpen([-25]), false);
});

test('vehicles slow down smoothly inside toll approach zone', () => {
  assert.equal(computeTollApproachSpeed(120, 30), null);
  const mid = computeTollApproachSpeed(50, 30);
  const near = computeTollApproachSpeed(10, 30);
  assert.ok(mid !== null && mid < 30 && mid > near);
  assert.ok(near !== null && near <= 10);
  assert.equal(computeTollApproachSpeed(-40, 30), null);
});
