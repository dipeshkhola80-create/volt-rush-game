import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isStage2Unlocked,
  isParkedInZone,
  resolveCityCollision,
  checkCheckpointPass,
  CITY_CHALLENGES,
  CITY_BOUND,
  getAllCityColliders,
} from './city-data.js';

test('isStage2Unlocked unlocks only when Highway Level 10 (index 9) is completed', () => {
  assert.equal(isStage2Unlocked([]), false);
  assert.equal(isStage2Unlocked([0, 1, 2, 8]), false);
  assert.equal(isStage2Unlocked([9]), true);
  assert.equal(isStage2Unlocked([0, 3, 9]), true);
});

test('isParkedInZone checks position, heading (fwd or rev), and near-zero speed', () => {
  const zone = { x: 10, z: 20, yaw: 0, posTol: 1.5, angleTol: 0.4 };
  assert.equal(isParkedInZone({ x: 10.2, z: 19.6, yaw: 0.1, speed: 0.2 }, zone).ready, true);
  assert.equal(isParkedInZone({ x: 10, z: 20, yaw: Math.PI - 0.1, speed: 0.1 }, zone).ready, true);
  assert.equal(isParkedInZone({ x: 10, z: 20, yaw: 0, speed: 4.0 }, zone).ready, false);
  assert.equal(isParkedInZone({ x: 10, z: 20, yaw: Math.PI / 2, speed: 0.1 }, zone).ready, false);
  assert.equal(isParkedInZone({ x: 14, z: 20, yaw: 0, speed: 0 }, zone).ready, false);
});

test('resolveCityCollision pushes car out of buildings and clamps inside CITY_BOUND', () => {
  const cols = [{ x: 0, z: 0, hw: 5, hd: 5 }];
  const r = resolveCityCollision(5.2, 0, 1.0, cols);
  assert.equal(r.hit, true);
  assert.ok(r.x >= 5.99);
  const b = resolveCityCollision(CITY_BOUND + 12, 0, 1.0, []);
  assert.equal(b.hit, true);
  assert.equal(b.x, CITY_BOUND);
});

test('checkCheckpointPass detects entry within radius', () => {
  const cp = { x: 30, z: -10, r: 6.8 };
  assert.equal(checkCheckpointPass(32, -10, cp), true);
  assert.equal(checkCheckpointPass(40, -10, cp), false);
});

test('every city challenge spawn starts outside solid colliders', () => {
  const cols = getAllCityColliders();
  for (const ch of CITY_CHALLENGES) {
    const res = resolveCityCollision(ch.spawn.x, ch.spawn.z, 1.1, cols);
    assert.equal(res.hit, false, `Spawn for ${ch.id} collided!`);
  }
});
