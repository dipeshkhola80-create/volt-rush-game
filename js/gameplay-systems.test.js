import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectDefaultGraphicsQuality,
  pickInitialFreeRideGoal,
  pickNextFreeRideGoal,
  computeTargetArrowDeg,
  DriftTracker,
  WantedSystem,
  computeMissionStars,
  computeDailyLoginState,
  evaluateNewAchievements,
  computeNextCarProgress,
  sanitizePlateText,
} from './gameplay-systems.js';

test('detectDefaultGraphicsQuality picks sensible defaults', () => {
  assert.equal(detectDefaultGraphicsQuality({ isSoftwareGl: true }), 'low');
  assert.equal(detectDefaultGraphicsQuality({ isTouch: true, deviceMemory: 2, hardwareConcurrency: 4 }), 'low');
  assert.equal(detectDefaultGraphicsQuality({ isTouch: true, deviceMemory: 6, hardwareConcurrency: 8 }), 'medium');
  assert.equal(detectDefaultGraphicsQuality({ isTouch: false, deviceMemory: 8, hardwareConcurrency: 8 }), 'high');
});

test('pickInitialFreeRideGoal places coin trail straight ahead of spawn', () => {
  const goal = pickInitialFreeRideGoal(-30, 54);
  assert.ok(goal.checkpoint.z < 54);
  assert.equal(goal.checkpoint.x, -30);
  assert.ok(goal.coins.length >= 5);
  assert.ok(goal.coins.every(c => c.x === -30 && c.z < 54 && c.z > goal.checkpoint.z));
});

test('pickNextFreeRideGoal chooses a distinct road target at least 42m away', () => {
  const next = pickNextFreeRideGoal(-30, 2, 0, 2);
  const dist = Math.hypot(next.checkpoint.x - (-30), next.checkpoint.z - 2);
  assert.ok(dist >= 42);
  assert.ok(next.checkpoint.rewardVC > 180);
  assert.ok(next.coins.length >= 5);
});

test('computeTargetArrowDeg points ahead, right, left, and behind accurately', () => {
  assert.equal(computeTargetArrowDeg(0, 0, 0, 0, -20), 0);
  assert.equal(computeTargetArrowDeg(0, 0, 0, 20, 0), 90);
  assert.equal(computeTargetArrowDeg(0, 0, 0, -20, 0), -90);
  assert.equal(Math.abs(computeTargetArrowDeg(0, 0, 0, 0, 20)), 180);
});

test('DriftTracker accumulates combo score, banks VC, and resets on collision', () => {
  const d = new DriftTracker();
  for (let i = 0; i < 25; i++) {
    d.update(0.1, { speedMs: 24, steer: 0.9, ebrake: true });
  }
  assert.ok(d.score > 200);
  assert.ok(d.combo >= 2);
  let res = { banked: 0, vc: 0 };
  for (let i = 0; i < 20; i++) {
    res = d.update(0.1, { speedMs: 10, steer: 0, ebrake: false });
    if (res.banked > 0) break;
  }
  assert.ok(res.banked > 200);
  assert.ok(res.vc > 0);

  d.update(0.1, { speedMs: 26, steer: 0.9, ebrake: true });
  assert.equal(d.onCollision(), true);
  assert.equal(d.score, 0);
  assert.equal(d.combo, 1);
});

test('WantedSystem raises wanted level on speeding/hits and rewards escape', () => {
  const w = new WantedSystem();
  w.onTrafficHit(1.2);
  assert.ok(w.level >= 1);
  let out = null;
  for (let i = 0; i < 120; i++) {
    out = w.update(0.1, { speedKmh: 60, policeDist: 70 });
    if (out.escaped) break;
  }
  assert.equal(out.escaped, true);
  assert.ok(out.bonusVC >= 200);
  assert.equal(w.level, 0);
});

test('computeMissionStars handles time, no-collision, and drift types', () => {
  assert.equal(computeMissionStars({ won: false }), 0);
  assert.equal(computeMissionStars({ won: true, time: 30, timeLimit: 60, wallHits: 0 }), 3);
  assert.equal(computeMissionStars({ won: true, time: 48, timeLimit: 60, wallHits: 1 }), 2);
  assert.equal(computeMissionStars({ won: true, time: 58, timeLimit: 60, wallHits: 4 }), 1);
  assert.equal(computeMissionStars({ won: true, type: 'nocollision', time: 40, timeLimit: 60, wallHits: 0 }), 3);
  assert.equal(computeMissionStars({ won: true, type: 'drift', driftScore: 2000, targetDrift: 1200, wallHits: 0 }), 3);
});

test('computeDailyLoginState tracks consecutive streaks and prevents double claims', () => {
  const s1 = computeDailyLoginState({ lastLoginKey: '2026-12-26', streak: 2 }, '2026-12-27');
  assert.equal(s1.canClaim, true);
  assert.equal(s1.streak, 3);
  assert.ok(s1.rewardVC > 200);
  const s2 = computeDailyLoginState({ lastLoginKey: '2026-12-27', streak: 3 }, '2026-12-27');
  assert.equal(s2.canClaim, false);
  const s3 = computeDailyLoginState({ lastLoginKey: '2026-12-20', streak: 5 }, '2026-12-27');
  assert.equal(s3.streak, 1);
});

test('evaluateNewAchievements unlocks badges cleanly', () => {
  const unlocked = evaluateNewAchievements({
    achievements: ['first-drive'],
    ownedCars: ['a', 'b', 'c'],
    missionStars: { m1: 3, m2: 3, m3: 3 },
    stats: { totalDistanceM: 12000, totalOvertakes: 25, bestDriftScore: 1800, cleanDrives: 10 },
  });
  const ids = unlocked.map(a => a.id);
  assert.equal(ids.includes('first-drive'), false);
  assert.equal(ids.includes('dist-10km'), true);
  assert.equal(ids.includes('overtake-25'), true);
  assert.equal(ids.includes('drift-1500'), true);
  assert.equal(ids.includes('clean-10'), true);
  assert.equal(ids.includes('collector-3'), true);
  assert.equal(ids.includes('star-hunter'), true);
  assert.equal(ids.includes('checkpoint-5'), false);
  assert.equal(ids.includes('wanted-escape'), false);
});

test('computeNextCarProgress and sanitizePlateText work safely', () => {
  const p = computeNextCarProgress([{ id: 'a', price: 0 }, { id: 'b', price: 4000 }], ['a'], 1000);
  assert.equal(p.car.id, 'b');
  assert.equal(p.pct, 25);
  assert.equal(p.remaining, 3000);
  assert.equal(sanitizePlateText('vr!@# 99999'), 'VR 99999');
  assert.equal(sanitizePlateText('   '), 'VOLT 01');
});
