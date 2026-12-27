// Pure, decoupled Toll Plaza & Petrol Pump Fueling logic for VOLT RUSH.
// Runs directly under node:test with zero DOM, Three.js, or Firebase dependencies.

export const STARTING_CREDITS_VC = 1000; // Sufficient for 10 tolls (10 × 100 VC)
export const TOLL_COST_VC = 100;
export const TOLL_MIN_SPACING_M = 3000; // 3 km
export const TOLL_MAX_SPACING_M = 4000; // 4 km
export const TOLL_APPROACH_SLOW_M = 85; // Vehicles begin braking within 85 m of toll barrier
export const TOLL_EXIT_CLEAR_M = 28;    // Barrier stays open until vehicle clears 28 m past it
export const TOLL_TARGET_SPEED_MS = 9.5; // ~34 km/h cruising speed through toll gate

export const FUEL_MAX = 100;
export const FUEL_LOW_THRESHOLD = 25;   // Show low-fuel warning at <= 25%
export const FUEL_FULL_COST_VC = 100;   // Max 100 VC to fill 0% → 100% (1 VC per 1% fuel)
export const FUEL_REFUEL_RATE_PER_SEC = 28; // ~3.5 seconds from 0% to 100%
export const FUEL_EMPTY_MAX_SPEED_MS = 8.5; // Crawl cap (~30 km/h) at 0% fuel so player isn't soft-locked

// Distance to next toll plaza: always strictly between 3 km and 4 km from the previous one.
export function pickNextTollDistance(currentDistM = 0, rng = Math.random) {
  const base = Math.max(0, Number(currentDistM) || 0);
  const r = Math.max(0, Math.min(1, Number(rng())));
  return Math.round(base + TOLL_MIN_SPACING_M + r * (TOLL_MAX_SPACING_M - TOLL_MIN_SPACING_M));
}

// Deducts toll charge from player balance cleanly (never drops below 0).
export function computeTollDeduction(credits, cost = TOLL_COST_VC) {
  const bal = Number.isFinite(credits) ? Math.max(0, Math.floor(credits)) : 0;
  const fee = Math.max(0, Math.floor(cost));
  const charged = Math.min(bal, fee);
  return {
    charged,
    nextCredits: bal - charged,
    paidFull: charged === fee,
    shortfall: fee - charged,
  };
}

// Cost in VC to refuel from `fromFuel` to `toFuel` (max 100 VC for 0 → 100%).
export function computeRefuelCost(fromFuel, toFuel = FUEL_MAX) {
  const a = Math.max(0, Math.min(FUEL_MAX, Number(fromFuel) || 0));
  const b = Math.max(a, Math.min(FUEL_MAX, Number(toFuel) || FUEL_MAX));
  const added = b - a;
  const raw = (added / FUEL_MAX) * FUEL_FULL_COST_VC;
  return Math.min(FUEL_FULL_COST_VC, Math.round(raw));
}

// Smooth fuel burn while driving. Reaching empty takes roughly ~3–4 minutes of brisk highway driving.
export function computeFuelBurn(dt, speedMs, throttle = 0, boosting = false) {
  const safeDt = Math.max(0, Math.min(0.25, Number(dt) || 0));
  const spd = Math.abs(Number(speedMs) || 0);
  const thr = Math.max(0, Math.min(1, Number(throttle) || 0));
  if (spd < 0.4 && thr < 0.05) return 0;
  const idleRate = 0.02;
  const speedRate = (spd / 55) * 0.46;
  const throttleRate = thr * 0.24;
  const boostMult = boosting ? 1.55 : 1.0;
  return (idleRate + speedRate + throttleRate) * boostMult * safeDt;
}

// Advances one refueling step while parked in the blue petrol station ring.
// Charges strictly 1 VC per 1% fuel added (max 100 VC for 0 → 100%).
export function computeRefuelStep(fuel, credits, dt, ratePerSec = FUEL_REFUEL_RATE_PER_SEC) {
  const curFuel = Math.max(0, Math.min(FUEL_MAX, Number(fuel) || 0));
  const curVC = Number.isFinite(credits) ? Math.max(0, Math.floor(credits)) : 0;
  const safeDt = Math.max(0, Math.min(0.25, Number(dt) || 0));

  if (curFuel >= FUEL_MAX - 0.001) {
    return { nextFuel: FUEL_MAX, addedFuel: 0, costVC: 0, nextCredits: curVC, full: true, broke: false };
  }
  if (curVC <= 0) {
    return { nextFuel: curFuel, addedFuel: 0, costVC: 0, nextCredits: 0, full: false, broke: true };
  }

  const desiredAdd = Math.min(FUEL_MAX - curFuel, ratePerSec * safeDt);
  // Charge whole VC units based on integer fuel percent crossed, ensuring total 0→100% cost <= 100 VC
  const prevWhole = Math.floor(curFuel);
  const candidateFuel = Math.min(FUEL_MAX, curFuel + desiredAdd);
  const nextWhole = candidateFuel >= FUEL_MAX - 0.001 ? FUEL_MAX : Math.floor(candidateFuel);
  const rawCost = Math.max(0, nextWhole - prevWhole);

  if (rawCost > curVC) {
    // Buy whatever integer % the player can afford
    const maxBuy = curVC;
    const cappedFuel = Math.min(FUEL_MAX, prevWhole + maxBuy);
    return {
      nextFuel: cappedFuel,
      addedFuel: Math.max(0, cappedFuel - curFuel),
      costVC: maxBuy,
      nextCredits: 0,
      full: cappedFuel >= FUEL_MAX - 0.001,
      broke: true,
    };
  }

  return {
    nextFuel: candidateFuel >= FUEL_MAX - 0.001 ? FUEL_MAX : candidateFuel,
    addedFuel: Math.max(0, candidateFuel - curFuel),
    costVC: rawCost,
    nextCredits: curVC - rawCost,
    full: candidateFuel >= FUEL_MAX - 0.001,
    broke: false,
  };
}

export function isLowFuel(fuel, threshold = FUEL_LOW_THRESHOLD) {
  return Math.max(0, Number(fuel) || 0) <= threshold;
}

// Target angle (radians) for a toll boom barricade arm.
// 0 = closed (horizontal across lane), ~1.35 rad = raised open so vehicle clears cleanly.
// Vehicle approaches along -Z (so distToGate = vehicleZ - tollZ; positive = approaching, negative = passed).
export function shouldBarricadeOpen(vehicleZs = [], openAheadM = 34, openBehindM = 16) {
  for (const vz of vehicleZs) {
    if (!Number.isFinite(vz)) continue;
    // vz is relative to the toll gate (vehicleZ - gateZ): approaches from +openAheadM down to -openBehindM
    if (vz <= openAheadM && vz >= -openBehindM) return true;
  }
  return false;
}

// Computes desired target speed for a vehicle approaching a toll gate.
// Returns null if outside the toll braking zone.
export function computeTollApproachSpeed(distBeforeGateM, normalSpeedMs) {
  if (!Number.isFinite(distBeforeGateM)) return null;
  // distBeforeGateM > 0 means vehicle is BEFORE the toll gate (approaching)
  if (distBeforeGateM > TOLL_APPROACH_SLOW_M || distBeforeGateM < -TOLL_EXIT_CLEAR_M) return null;
  if (distBeforeGateM <= 14) return Math.min(normalSpeedMs, TOLL_TARGET_SPEED_MS);
  const t = (distBeforeGateM - 14) / (TOLL_APPROACH_SLOW_M - 14);
  const eased = t * t;
  return Math.min(normalSpeedMs, TOLL_TARGET_SPEED_MS + (normalSpeedMs - TOLL_TARGET_SPEED_MS) * eased);
}

export function sanitizeFuelValue(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return FUEL_MAX;
  return Math.max(0, Math.min(FUEL_MAX, Number(n.toFixed(2))));
}
