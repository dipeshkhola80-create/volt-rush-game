import test from 'node:test';
import assert from 'node:assert/strict';
import { VehiclePhysics } from './physics.js';
import { CARS } from './catalog.js';
import { formatGearBadge } from './hud-logic.js';

const spec = CARS[0].spec;

function step(p, inp, seconds) {
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) p.update(1 / 60, inp);
}

test('selecting R drives backward when pressing forward/gas throttle', () => {
  const p = new VehiclePhysics(spec);
  p.tx.selectPrnd('R');
  assert.equal(p.tx.gear, -1);
  assert.equal(p.tx.prnd, 'R');
  assert.equal(p.tx.label, 'R');

  step(p, { throttle: 1, brake: 0, ebrake: 0, steer: 0 }, 1.5);
  assert.equal(p.tx.gear, -1, 'R must stay engaged when pressing forward/gas');
  assert.equal(p.tx.prnd, 'R');
  assert.ok(p.speed < -3, `Expected negative (reverse) speed, got ${p.speed.toFixed(2)}`);
  assert.ok(p.distance < -1, `Expected negative distance while reversing, got ${p.distance.toFixed(2)}`);
});

test('in R gear, back/brake pedal stops reverse motion and does not drive backward from standstill', () => {
  const p = new VehiclePhysics(spec);
  p.tx.selectPrnd('R');

  // Holding brake from standstill in R must not accelerate backward.
  step(p, { throttle: 0, brake: 1, ebrake: 0, steer: 0 }, 1.0);
  assert.equal(p.speed, 0, `Expected standstill when holding brake in R, got ${p.speed.toFixed(2)}`);

  // Accelerate backward using forward/gas, then brake with back/brake pedal.
  step(p, { throttle: 1, brake: 0, ebrake: 0, steer: 0 }, 1.2);
  const revSpeed = p.speed;
  assert.ok(revSpeed < -3);

  step(p, { throttle: 0, brake: 1, ebrake: 0, steer: 0 }, 0.6);
  assert.ok(p.speed > revSpeed + 2, `Expected brake pedal to slow reverse roll from ${revSpeed.toFixed(2)}, got ${p.speed.toFixed(2)}`);
});

test('in P gear, car stays parked even when pressing forward/gas throttle', () => {
  const p = new VehiclePhysics(spec);
  p.speed = 15;
  p.tx.selectPrnd('P');
  assert.equal(p.tx.prnd, 'P');
  assert.equal(p.tx.label, 'P');
  assert.equal(formatGearBadge(p.tx), 'P');

  step(p, { throttle: 1, brake: 0, ebrake: 0, steer: 0 }, 1.0);
  assert.equal(p.speed, 0);
  assert.equal(p.tx.prnd, 'P');
  assert.equal(p.tx.gear, 0);
});

test('in N gear, engine revs on throttle without moving or auto-shifting to D', () => {
  const p = new VehiclePhysics(spec);
  p.tx.selectPrnd('N');
  assert.equal(p.tx.prnd, 'N');
  assert.equal(p.tx.label, 'N');

  step(p, { throttle: 1, brake: 0, ebrake: 0, steer: 0 }, 0.8);
  assert.equal(p.speed, 0);
  assert.equal(p.tx.gear, 0);
  assert.equal(p.tx.prnd, 'N');
  assert.ok(p.tx.rpm > spec.idle + 1000, `Expected engine RPM to rise in N, got ${p.tx.rpm}`);
});

test('shifting from R to D restores forward automatic driving on gas throttle', () => {
  const p = new VehiclePhysics(spec);
  p.tx.selectPrnd('R');
  step(p, { throttle: 1, brake: 0, ebrake: 0, steer: 0 }, 0.6);
  assert.ok(p.speed < -1);

  p.tx.selectPrnd('D');
  assert.equal(p.tx.prnd, 'D');
  step(p, { throttle: 1, brake: 0, ebrake: 0, steer: 0 }, 1.5);
  assert.ok(p.speed > 5, `Expected forward speed after switching to D, got ${p.speed.toFixed(2)}`);
  assert.ok(p.tx.gear >= 1);
});

test('default auto mode without PRND override keeps brake-to-reverse behavior and manual clears gearLock', () => {
  const p = new VehiclePhysics(spec);
  assert.equal(p.tx.gearLock, null);
  step(p, { throttle: 0, brake: 1, ebrake: 0, steer: 0 }, 1.0);
  assert.ok(p.speed < -1, `Expected legacy auto brake-to-reverse, got ${p.speed.toFixed(2)}`);

  p.tx.selectPrnd('R');
  assert.equal(p.tx.gearLock, 'R');
  p.tx.setMode('manual');
  assert.equal(p.tx.gearLock, null);
});
