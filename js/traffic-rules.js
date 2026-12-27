// Pure traffic pacing rules so new players get a gentle first 20–30 seconds
// before full highway density and oncoming traffic kick in.

export const COUNTS = [8, 14, 22];
export const ONCOMING_SHARE = 0.45;
export const OPENING_GRACE_SEC = 25;

/**
 * Returns the active traffic cap, oncoming allowance, and minimum spawn gap
 * based on elapsed driving time in seconds.
 */
export function getOpeningTrafficPlan(elapsedSec, densityIndex = 1) {
  const idx = Math.max(0, Math.min(COUNTS.length - 1, Number(densityIndex) || 0));
  const fullCount = COUNTS[idx];
  const t = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : OPENING_GRACE_SEC;

  if (t < 8) {
    return {
      maxActive: Math.min(fullCount, 2),
      allowOncoming: false,
      oncomingShare: 0,
      minInitialAheadDist: 135,
      minRespawnAheadDist: 380,
      isOpeningGrace: true,
    };
  }
  if (t < 18) {
    return {
      maxActive: Math.min(fullCount, 4),
      allowOncoming: false,
      oncomingShare: 0,
      minInitialAheadDist: 120,
      minRespawnAheadDist: 380,
      isOpeningGrace: true,
    };
  }
  if (t < OPENING_GRACE_SEC) {
    return {
      maxActive: Math.min(fullCount, 6),
      allowOncoming: false,
      oncomingShare: 0,
      minInitialAheadDist: 100,
      minRespawnAheadDist: 380,
      isOpeningGrace: true,
    };
  }

  return {
    maxActive: fullCount,
    allowOncoming: true,
    oncomingShare: ONCOMING_SHARE,
    minInitialAheadDist: 60,
    minRespawnAheadDist: 380,
    isOpeningGrace: false,
  };
}
