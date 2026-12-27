// Pure decoupled gameplay & retention systems for VOLT RUSH.
// Zero DOM / Three.js imports so everything runs directly under node:test.

export const GRAPHICS_PRESETS = Object.freeze({
  low: {
    id: 'low',
    label: 'Low',
    maxPixelRatio: 1,
    shadows: false,
    shadowMapSize: 512,
    fogNearScale: 0.72,
    fogFarScale: 0.65,
    cameraFar: 320,
    rainCount: 80,
    useEffects: false,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    maxPixelRatio: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    fogNearScale: 0.9,
    fogFarScale: 0.88,
    cameraFar: 440,
    rainCount: 160,
    useEffects: true,
  },
  high: {
    id: 'high',
    label: 'High',
    maxPixelRatio: 2,
    shadows: true,
    shadowMapSize: 1024,
    fogNearScale: 1.0,
    fogFarScale: 1.0,
    cameraFar: 520,
    rainCount: 260,
    useEffects: true,
  },
});

export const WEATHER_OPTIONS = Object.freeze([
  { id: 'clear', label: 'Clear' },
  { id: 'rain', label: 'Rain' },
  { id: 'fog', label: 'Fog' },
]);

export function detectDefaultGraphicsQuality({ isTouch = false, isSoftwareGl = false, deviceMemory = 4, hardwareConcurrency = 4 } = {}) {
  if (isSoftwareGl) return 'low';
  if (isTouch && (deviceMemory <= 3 || hardwareConcurrency <= 4)) return 'low';
  if (isTouch || deviceMemory <= 4 || hardwareConcurrency <= 4) return 'medium';
  return 'high';
}

export function getGraphicsPreset(id) {
  return GRAPHICS_PRESETS[id] || GRAPHICS_PRESETS.medium;
}

// ---------- Free Ride Coin Trail & Dynamic Checkpoint Generator ----------
// Road grid centers are [-90, -30, 30, 90] with road width 14m (clear of all buildings & fountain).
const ROAD_COORDS = [-90, -30, 30, 90];

export const FREE_RIDE_CHECKPOINTS = Object.freeze([
  { x: -30, z: 0, label: 'West Avenue' },
  { x: -30, z: -60, label: 'Market Corner' },
  { x: 0, z: -30, label: 'North Park Road' },
  { x: 30, z: -30, label: 'East Junction' },
  { x: 30, z: 30, label: 'Central Cross' },
  { x: 0, z: 30, label: 'South Park Road' },
  { x: -30, z: 30, label: 'Hotel Corner' },
  { x: -90, z: 0, label: 'West Boulevard' },
  { x: 90, z: 0, label: 'East Boulevard' },
  { x: 30, z: 90, label: 'South Harbor' },
  { x: -30, z: -90, label: 'North Gate' },
  { x: 60, z: -30, label: 'Plaza Approach' },
]);

export function buildCoinTrail(fromX, fromZ, toX, toZ, count = 6) {
  const coins = [];
  const safeCount = Math.max(2, Math.min(12, Math.floor(count)));
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  for (let i = 1; i <= safeCount; i++) {
    const t = i / (safeCount + 1);
    coins.push({
      id: `c-${i}-${Math.round(toX)}-${Math.round(toZ)}`,
      x: Number((fromX + dx * t).toFixed(2)),
      z: Number((fromZ + dz * t).toFixed(2)),
      collected: false,
      value: 25,
    });
  }
  return coins;
}

// First-60-seconds hook: always spawns the player on West Avenue heading straight North toward
// an unmistakable coin trail leading into the glowing checkpoint ring right ahead.
export function pickInitialFreeRideGoal(spawnX = -30, spawnZ = 54) {
  const target = { x: -30, z: 2, r: 7.2, label: 'West Avenue', rewardVC: 180 };
  return {
    checkpoint: target,
    coins: buildCoinTrail(spawnX, spawnZ - 6, target.x, target.z + 5, 6),
    streak: 0,
  };
}

// Selects the next reachable road checkpoint at least 42m away, with a Manhattan-friendly coin trail
// staying on roads so coins never clip inside buildings.
export function pickNextFreeRideGoal(curX, curZ, prevIndex = 0, streak = 0) {
  let bestIdx = (prevIndex + 1) % FREE_RIDE_CHECKPOINTS.length;
  let attempts = 0;
  while (attempts < FREE_RIDE_CHECKPOINTS.length) {
    const idx = (prevIndex + 1 + attempts) % FREE_RIDE_CHECKPOINTS.length;
    const cand = FREE_RIDE_CHECKPOINTS[idx];
    const dist = Math.hypot(cand.x - curX, cand.z - curZ);
    if (dist >= 42) {
      bestIdx = idx;
      break;
    }
    attempts++;
  }
  const t = FREE_RIDE_CHECKPOINTS[bestIdx];
  const rewardVC = Math.min(400, 180 + streak * 25);

  // Build coin path along nearest road elbow if moving diagonally between two roads
  let elbowX = t.x;
  let elbowZ = curZ;
  const onSameX = Math.abs(curX - t.x) < 10;
  const onSameZ = Math.abs(curZ - t.z) < 10;
  let coins = [];
  if (onSameX || onSameZ) {
    coins = buildCoinTrail(curX, curZ, t.x, t.z, 6);
  } else {
    // Snap elbow to a valid road coordinate so coins remain cleanly on asphalt
    const snapX = ROAD_COORDS.reduce((best, r) => (Math.abs(r - t.x) < Math.abs(best - t.x) ? r : best), ROAD_COORDS[0]);
    const snapZ = ROAD_COORDS.reduce((best, r) => (Math.abs(r - curZ) < Math.abs(best - curZ) ? r : best), ROAD_COORDS[0]);
    elbowX = snapX;
    elbowZ = snapZ;
    const leg1 = buildCoinTrail(curX, curZ, elbowX, elbowZ, 3);
    const leg2 = buildCoinTrail(elbowX, elbowZ, t.x, t.z, 4);
    coins = [...leg1, ...leg2].map((c, idx) => ({ ...c, id: `c-${idx}-${Math.round(t.x)}-${Math.round(t.z)}` }));
  }

  return {
    index: bestIdx,
    checkpoint: { ...t, r: 7.2, rewardVC },
    coins,
  };
}

// ---------- Relative Bearing Arrow ----------
// Forward direction for yaw is (-sin(yaw), -cos(yaw)). Returns screen-space angle in degrees
// where 0 = straight ahead, +90 = right, -90 = left, 180 = behind.
export function computeTargetArrowDeg(playerX, playerZ, playerYaw, targetX, targetZ) {
  const dx = targetX - playerX;
  const dz = targetZ - playerZ;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.01) return 0;
  const fwdX = -Math.sin(playerYaw);
  const fwdZ = -Math.cos(playerYaw);
  const rightX = Math.cos(playerYaw);
  const rightZ = -Math.sin(playerYaw);
  const dotFwd = (dx * fwdX + dz * fwdZ) / dist;
  const dotRight = (dx * rightX + dz * rightZ) / dist;
  return Math.round((Math.atan2(dotRight, dotFwd) * 180) / Math.PI);
}

// ---------- Drift Score & Combo System ----------
export class DriftTracker {
  constructor() {
    this.active = false;
    this.score = 0;
    this.combo = 1;
    this.driftTime = 0;
    this.idleTime = 0;
    this.bestScore = 0;
  }

  reset() {
    this.active = false;
    this.score = 0;
    this.combo = 1;
    this.driftTime = 0;
    this.idleTime = 0;
  }

  onCollision() {
    const lost = this.score > 0;
    this.reset();
    return lost;
  }

  update(dt, { speedMs = 0, steer = 0, ebrake = false } = {}) {
    const safeDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    const speedKmh = Math.abs(speedMs) * 3.6;
    const isDrifting = speedKmh >= 42 && (Math.abs(steer) >= 0.45 && (ebrake || speedKmh >= 65));

    if (isDrifting) {
      this.active = true;
      this.idleTime = 0;
      this.driftTime += safeDt;
      this.combo = Math.min(5, 1 + Math.floor(this.driftTime / 1.8));
      const rate = (speedKmh * 2.2 + Math.abs(steer) * 80) * (ebrake ? 1.4 : 1.0);
      this.score += rate * safeDt * this.combo;
      return { drifting: true, banked: 0, vc: 0, score: Math.round(this.score), combo: this.combo };
    }

    if (this.active) {
      this.idleTime += safeDt;
      if (this.idleTime >= 1.35) {
        const finalScore = Math.round(this.score);
        if (finalScore > this.bestScore) this.bestScore = finalScore;
        const vc = finalScore >= 120 ? Math.min(600, Math.round(finalScore / 8)) : 0;
        this.reset();
        return { drifting: false, banked: finalScore, vc, score: 0, combo: 1 };
      }
      return { drifting: false, banked: 0, vc: 0, score: Math.round(this.score), combo: this.combo };
    }

    return { drifting: false, banked: 0, vc: 0, score: 0, combo: 1 };
  }
}

// ---------- Police Chase / Wanted Level ----------
export class WantedSystem {
  constructor() {
    this.level = 0; // 0..3 stars
    this.heat = 0;  // 0..100
    this.evadeTimer = 0;
    this.cooldown = 0;
  }

  reset() {
    this.level = 0;
    this.heat = 0;
    this.evadeTimer = 0;
    this.cooldown = 0;
  }

  onTrafficHit(severity = 1) {
    if (this.cooldown > 0) return;
    this.heat = Math.min(100, this.heat + 24 * Math.max(0.5, severity));
    this.evadeTimer = 0;
    this._syncLevel();
  }

  update(dt, { speedKmh = 0, policeDist = 999 } = {}) {
    const safeDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - safeDt);

    if (speedKmh > 125 && this.cooldown <= 0) {
      this.heat = Math.min(100, this.heat + safeDt * 12);
      this.evadeTimer = 0;
      this._syncLevel();
    } else if (this.level > 0) {
      const escapedRange = policeDist > 42 || speedKmh < 20;
      if (escapedRange) {
        this.evadeTimer += safeDt;
        const need = 6 + this.level * 1.5;
        if (this.evadeTimer >= need) {
          const prevLevel = this.level;
          this.reset();
          this.cooldown = 6;
          return { escaped: true, bonusVC: prevLevel * 200, level: 0, heat: 0, evadePct: 1 };
        }
      } else {
        this.evadeTimer = Math.max(0, this.evadeTimer - safeDt * 0.45);
      }
      return {
        escaped: false,
        bonusVC: 0,
        level: this.level,
        heat: Math.round(this.heat),
        evadePct: Math.min(1, this.evadeTimer / (6 + this.level * 1.5)),
      };
    } else {
      this.heat = Math.max(0, this.heat - safeDt * 5);
    }

    return { escaped: false, bonusVC: 0, level: this.level, heat: Math.round(this.heat), evadePct: 0 };
  }

  _syncLevel() {
    if (this.heat >= 78) this.level = 3;
    else if (this.heat >= 48) this.level = 2;
    else if (this.heat >= 22) this.level = 1;
    else this.level = 0;
  }
}

// ---------- Mission 1-3 Star Ratings ----------
export function computeMissionStars({
  won = false,
  time = 999,
  timeLimit = 60,
  wallHits = 0,
  type = 'checkpoints',
  driftScore = 0,
  targetDrift = 1200,
} = {}) {
  if (!won) return 0;
  if (type === 'nocollision') {
    if (wallHits === 0 && time <= timeLimit * 0.78) return 3;
    if (wallHits === 0) return 2;
    return 1;
  }
  if (type === 'drift') {
    if (driftScore >= targetDrift * 1.5 && wallHits <= 1) return 3;
    if (driftScore >= targetDrift * 1.15) return 2;
    return 1;
  }
  const timeRatio = timeLimit > 0 ? time / timeLimit : 1;
  if (wallHits === 0 && timeRatio <= 0.68) return 3;
  if (wallHits <= 2 && timeRatio <= 0.85) return 2;
  return 1;
}

// ---------- Daily Login Reward & Streak ----------
export function getPreviousDayKey(dateKey) {
  const parts = String(dateKey || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] - 1));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeDailyLoginState(daily = {}, currentDayKey) {
  const lastLogin = daily.lastLoginKey || '';
  const prevStreak = Math.max(0, Math.floor(Number(daily.streak) || 0));
  const alreadyClaimed = lastLogin === currentDayKey;
  if (alreadyClaimed) {
    return { canClaim: false, streak: Math.max(1, prevStreak), rewardVC: 0 };
  }
  const isConsecutive = lastLogin === getPreviousDayKey(currentDayKey);
  const nextStreak = isConsecutive ? prevStreak + 1 : 1;
  const rewardVC = Math.min(1000, 200 + (nextStreak - 1) * 75);
  return { canClaim: true, streak: nextStreak, rewardVC };
}

// ---------- Achievements / Badges ----------
export const ACHIEVEMENTS = Object.freeze([
  { id: 'first-drive', title: 'First Gear', desc: 'Drive 1 km total', metric: 'totalDistanceM', target: 1000, rewardVC: 250 },
  { id: 'dist-100km', title: 'Road Legend', desc: 'Drive 100 km total', metric: 'totalDistanceM', target: 100000, rewardVC: 2500 },
  { id: 'checkpoint-5', title: 'Trailblazer', desc: 'Clear 5 Free Ride checkpoints', metric: 'freeCheckpoints', target: 5, rewardVC: 400 },
  { id: 'drift-1500', title: 'Drift King', desc: 'Bank a 1,500+ drift score', metric: 'bestDriftScore', target: 1500, rewardVC: 500 },
  { id: 'clean-10', title: 'Clean Driver', desc: 'Complete 10 clean drives', metric: 'cleanDrives', target: 10, rewardVC: 900 },
  { id: 'wanted-escape', title: 'Untouchable', desc: 'Escape a police chase', metric: 'policeEscapes', target: 1, rewardVC: 450 },
  { id: 'collector-3', title: 'Collector', desc: 'Own 3 vehicles', metric: 'ownedCarsCount', target: 3, rewardVC: 750 },
  { id: 'star-hunter', title: 'Perfectionist', desc: 'Earn 9+ mission stars', metric: 'totalStars', target: 9, rewardVC: 800 },
]);

export function evaluateNewAchievements(profile = {}) {
  const existing = new Set(Array.isArray(profile.achievements) ? profile.achievements : []);
  const stats = profile.stats || {};
  const starsMap = profile.missionStars || {};
  const totalStars = Object.values(starsMap).reduce((sum, n) => sum + (Number(n) || 0), 0);
  const metrics = {
    totalDistanceM: Number(stats.totalDistanceM) || 0,
    freeCheckpoints: Number(stats.freeCheckpoints) || 0,
    bestDriftScore: Number(stats.bestDriftScore) || 0,
    cleanDrives: Number(stats.cleanDrives) || 0,
    policeEscapes: Number(stats.policeEscapes) || 0,
    ownedCarsCount: Array.isArray(profile.ownedCars) ? profile.ownedCars.length : 1,
    totalStars,
  };
  const unlocked = [];
  for (const a of ACHIEVEMENTS) {
    if (!existing.has(a.id) && (metrics[a.metric] || 0) >= a.target) {
      unlocked.push(a);
    }
  }
  return unlocked;
}

// ---------- Next Car Progress ----------
export function computeNextCarProgress(cars = [], ownedCarIds = [], credits = 0) {
  const owned = new Set(ownedCarIds);
  const nextCar = cars
    .filter(c => !owned.has(c.id))
    .sort((a, b) => a.price - b.price)[0] || null;
  if (!nextCar) {
    return { car: null, pct: 100, remaining: 0, ownedCount: owned.size, totalCount: cars.length };
  }
  const pct = nextCar.price > 0 ? Math.min(100, Math.round((Math.max(0, credits) / nextCar.price) * 100)) : 100;
  return {
    car: nextCar,
    pct,
    remaining: Math.max(0, nextCar.price - Math.max(0, credits)),
    ownedCount: owned.size,
    totalCount: cars.length,
  };
}

// ---------- License Plate Sanitizer ----------
export function sanitizePlateText(raw) {
  const cleaned = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9 -]/g, '')
    .trim()
    .slice(0, 8);
  return cleaned || 'VOLT 01';
}
