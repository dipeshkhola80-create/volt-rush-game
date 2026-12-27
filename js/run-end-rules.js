// Pure rules for rewarded revive eligibility, outcome resolution, and single-player leaderboard submissions.
// Zero DOM / Three.js imports so they are unit-testable with node:test.

export const LEADERBOARD_ID_DISTANCE = 'longest_distance';
export const REVIVE_PLACEMENT = 'revive';
export const REVIVE_PROTECTION_SEC = 2.0;

export function isHighwaySinglePlayer({ inCity = false, isMultiplayer = false } = {}) {
  return !inCity && !isMultiplayer;
}

export function isRewardedReviveEligible({
  inCity = false,
  isMultiplayer = false,
  reviveUsed = false,
  rewardedSupported = false,
} = {}) {
  return isHighwaySinglePlayer({ inCity, isMultiplayer })
    && !reviveUsed
    && rewardedSupported === true;
}

// Resolves a rewarded ad outcome strictly: reward ONLY if state reached 'rewarded'.
// Failed ads report a user-friendly message; early close grants no reward.
export function resolveRewardedReviveOutcome(result) {
  const rewarded = Boolean(result?.rewarded);
  const failed = Boolean(result?.failed);
  if (rewarded) {
    return { shouldRevive: true, message: '' };
  }
  if (failed) {
    return { shouldRevive: false, message: 'No ad available' };
  }
  return { shouldRevive: false, message: 'Watch the full ad to continue' };
}

export function formatLeaderboardDistance(distanceM) {
  const n = Number(distanceM);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n);
}

export function shouldSubmitLeaderboard({
  inCity = false,
  isMultiplayer = false,
  alreadySubmitted = false,
  awaitingRevive = false,
  leaderboardSupported = false,
} = {}) {
  return isHighwaySinglePlayer({ inCity, isMultiplayer })
    && !alreadySubmitted
    && !awaitingRevive
    && leaderboardSupported === true;
}
