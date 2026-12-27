import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEADERBOARD_ID_DISTANCE,
  REVIVE_PLACEMENT,
  REVIVE_PROTECTION_SEC,
  isRewardedReviveEligible,
  resolveRewardedReviveOutcome,
  formatLeaderboardDistance,
  shouldSubmitLeaderboard,
} from './run-end-rules.js';

test('leaderboard ID constant is longest_distance', () => {
  assert.equal(LEADERBOARD_ID_DISTANCE, 'longest_distance');
  assert.equal(REVIVE_PLACEMENT, 'revive');
  assert.equal(REVIVE_PROTECTION_SEC, 2.0);
});

test('rewarded revive is offered once per run on single-player highway runs only when supported', () => {
  assert.equal(isRewardedReviveEligible({ rewardedSupported: true }), true);
  assert.equal(isRewardedReviveEligible({ rewardedSupported: false }), false);
  assert.equal(isRewardedReviveEligible({ rewardedSupported: true, reviveUsed: true }), false);
  assert.equal(isRewardedReviveEligible({ rewardedSupported: true, inCity: true }), false);
  assert.equal(isRewardedReviveEligible({ rewardedSupported: true, isMultiplayer: true }), false);
});

test('rewarded revive grants reward strictly on rewarded state and denies on failed or early close', () => {
  assert.deepEqual(resolveRewardedReviveOutcome({ rewarded: true, closed: true }), { shouldRevive: true, message: '' });
  assert.deepEqual(resolveRewardedReviveOutcome({ rewarded: false, failed: true }), { shouldRevive: false, message: 'No ad available' });
  assert.equal(resolveRewardedReviveOutcome({ rewarded: false, closed: true }).shouldRevive, false);
  assert.equal(resolveRewardedReviveOutcome(null).shouldRevive, false);
});

test('leaderboard distance rounds to whole non-negative metres', () => {
  assert.equal(formatLeaderboardDistance(0), 0);
  assert.equal(formatLeaderboardDistance(-12.4), 0);
  assert.equal(formatLeaderboardDistance(1234.4), 1234);
  assert.equal(formatLeaderboardDistance(1234.5), 1235);
  assert.equal(formatLeaderboardDistance(NaN), 0);
  assert.equal(formatLeaderboardDistance('2500.7'), 2501);
});

test('leaderboard submission only fires once on final single-player highway run end', () => {
  assert.equal(shouldSubmitLeaderboard({ leaderboardSupported: true }), true);
  assert.equal(shouldSubmitLeaderboard({ leaderboardSupported: false }), false);
  assert.equal(shouldSubmitLeaderboard({ leaderboardSupported: true, awaitingRevive: true }), false);
  assert.equal(shouldSubmitLeaderboard({ leaderboardSupported: true, alreadySubmitted: true }), false);
  assert.equal(shouldSubmitLeaderboard({ leaderboardSupported: true, isMultiplayer: true }), false);
  assert.equal(shouldSubmitLeaderboard({ leaderboardSupported: true, inCity: true }), false);
});
