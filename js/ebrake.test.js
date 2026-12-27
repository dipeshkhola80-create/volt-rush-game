import test from 'node:test';
import assert from 'node:assert/strict';
import { VehiclePhysics } from './physics.js';
import { CARS } from './catalog.js';

const spec = CARS[0].spec;

test('emergency brake stops significantly faster than regular brake', () => {
  const normal = new VehiclePhysics(spec);
  const emergency = new VehiclePhysics(spec);
  normal.speed = 40;
  emergency.speed = 40;

  let tNormal = 0;
  while (normal.speed > 0.2 && tNormal < 10) {
    normal.update(1 / 60, { throttle: 0, brake: 1, ebrake: 0, steer: 0 });
    tNormal += 1 / 60;
  }

  let tEmergency = 0;
  while (emergency.speed > 0.2 && tEmergency < 10) {
    emergency.update(1 / 60, { throttle: 0, brake: 0, ebrake: 1, steer: 0 });
    tEmergency += 1 / 60;
  }

  assert.ok(tEmergency < tNormal * 0.55, `Expected e-brake (${tEmergency.toFixed(2)}s) to stop much faster than normal brake (${tNormal.toFixed(2)}s)`);
  assert.ok(emergency.distance < normal.distance * 0.6, 'Expected shorter stopping distance with e-brake');
});

test('holding emergency brake clamps to 0 without shifting into reverse or accelerating', () => {
  const p = new VehiclePhysics(spec);
  p.speed = 25;
  for (let i = 0; i < 120; i++) {
    p.update(1 / 60, { throttle: 1, brake: 0, ebrake: 1, steer: 0 });
  }
  assert.equal(p.speed, 0);
  assert.equal(p.throttle, 0);
  assert.ok(p.tx.gear >= 1, 'Auto gearbox must not flip into reverse while holding e-brake');
});
