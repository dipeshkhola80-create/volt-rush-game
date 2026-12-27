// Pure economy, rewards, purchasing, and upgrade transaction logic for VOLT RUSH.
// Decoupled from DOM, Three.js, and Firebase so every guard can be unit-tested via node:test.
// NOTE: Client-side economy state can be tampered with in a browser; for cheat-proof rewards,
// migrate mutations behind a trusted server/Cloud Function (see server/economy-README.md).

import {
  DEFAULT_CAR_ID,
  CARS,
  PAINT_COLORS,
  FINISH_TYPES,
  WHEEL_STYLES,
  SPOILER_STYLES,
  BODY_KITS,
  WINDOW_TINTS,
  INTERIOR_COLORS,
  UNDERGLOW_COLORS,
  UPGRADE_DEFS,
  getCarById,
  getUpgradePrice,
  defaultUpgrades,
  defaultCustomization,
  sanitizeUpgrades,
  sanitizeCustomization,
} from './catalog.js';
import { STARTING_CREDITS_VC, sanitizeFuelValue } from './toll-fuel.js';

export const REWARD_CONFIG = Object.freeze({
  levelComplete: 2000,
  levelReplay: 600,
  closeOvertake: 100,
  maxOvertakeRewardsPerRun: 25,
  distanceMilestoneMeters: 2000,
  distanceMilestone: 300,
  maxDistanceMilestonesPerRun: 10,
  highSpeedThresholdMs: 50, // 180 km/h
  highSpeedHoldSeconds: 8,
  highSpeedBonus: 200,
  maxHighSpeedBonusesPerRun: 5,
  dailyChallenge: 500,
  mpWin: 1000,
  mpParticipation: 200,
  mpDraw: 600,
  mpDrawToleranceMs: 150,
  maxCredits: 99999999,
});

export const VISUAL_SLOT_CATALOG = Object.freeze({
  paintId: { list: PAINT_COLORS, ownedKey: 'paint', label: 'Paint' },
  finishId: { list: FINISH_TYPES, ownedKey: 'finish', label: 'Finish' },
  wheelId: { list: WHEEL_STYLES, ownedKey: 'wheel', label: 'Wheels' },
  spoilerId: { list: SPOILER_STYLES, ownedKey: 'spoiler', label: 'Spoiler' },
  bodyKitId: { list: BODY_KITS, ownedKey: 'bodyKit', label: 'Body Kit' },
  tintId: { list: WINDOW_TINTS, ownedKey: 'tint', label: 'Window Tint' },
  underglowId: { list: UNDERGLOW_COLORS, ownedKey: 'underglow', label: 'Underglow' },
  interiorId: { list: INTERIOR_COLORS, ownedKey: 'interior', label: 'Interior' },
});

const DAILY_POOL = [
  { id: 'daily-dist-3km', label: 'Drive 3.0 km in one run', metric: 'distance', target: 3000 },
  { id: 'daily-overtake-6', label: 'Make 6 safe overtakes in one run', metric: 'overtakes', target: 6 },
  { id: 'daily-speed-200', label: 'Hit 200 km/h on the highway', metric: 'maxSpeedKmh', target: 200 },
  { id: 'daily-dist-5km', label: 'Drive 5.0 km in one run', metric: 'distance', target: 5000 },
];

export function todayKey(now = new Date()) {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailyChallenge(dateStr = todayKey()) {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) hash = (hash * 31 + dateStr.charCodeAt(i)) >>> 0;
  const pick = DAILY_POOL[hash % DAILY_POOL.length];
  return { ...pick, dateKey: dateStr, reward: REWARD_CONFIG.dailyChallenge };
}

export function applyCreditDelta(balance, delta) {
  const cur = Number.isFinite(balance) ? Math.max(0, Math.floor(balance)) : 0;
  const d = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  return Math.max(0, Math.min(REWARD_CONFIG.maxCredits, cur + d));
}

export function createDefaultOwnedVisuals() {
  return {
    paint: PAINT_COLORS.filter(x => x.price === 0).map(x => x.id),
    finish: FINISH_TYPES.filter(x => x.price === 0).map(x => x.id),
    wheel: WHEEL_STYLES.filter(x => x.price === 0).map(x => x.id),
    spoiler: SPOILER_STYLES.filter(x => x.price === 0).map(x => x.id),
    bodyKit: BODY_KITS.filter(x => x.price === 0).map(x => x.id),
    tint: WINDOW_TINTS.filter(x => x.price === 0).map(x => x.id),
    underglow: UNDERGLOW_COLORS.filter(x => x.price === 0).map(x => x.id),
    interior: INTERIOR_COLORS.filter(x => x.price === 0).map(x => x.id),
  };
}

export function createDefaultProfile(legacyUnlocked = 1) {
  const unlocked = Math.max(1, Math.min(10, Math.floor(Number(legacyUnlocked) || 1)));
  return {
    credits: STARTING_CREDITS_VC,
    ownedCars: [DEFAULT_CAR_ID],
    selectedCarId: DEFAULT_CAR_ID,
    upgrades: { [DEFAULT_CAR_ID]: defaultUpgrades() },
    customizations: { [DEFAULT_CAR_ID]: defaultCustomization(getCarById(DEFAULT_CAR_ID)) },
    ownedVisuals: createDefaultOwnedVisuals(),
    unlockedLevel: unlocked,
    completedLevels: [],
    daily: { dateKey: todayKey(), claimed: false, streak: 0, lastLoginKey: '' },
    achievements: [],
    missionStars: {},
    missionBestTimes: {},
    carDamage: {},
    carFuel: {},
    onboarding: { driveHintDone: false, menuTipSeen: false },
    settings: { graphicsQuality: '', weather: 'clear' },
    stats: {
      totalDistanceM: 0,
      totalOvertakes: 0,
      totalEarnedVC: 0,
      mpWins: 0,
      mpRaces: 0,
      bestDriftScore: 0,
      freeCheckpoints: 0,
      cleanDrives: 0,
      policeEscapes: 0,
    },
    updatedAt: Date.now(),
  };
}

export function sanitizeProfile(raw) {
  const base = createDefaultProfile(raw?.unlockedLevel || 1);
  if (!raw || typeof raw !== 'object') return base;

  const validCarIds = new Set(CARS.map(c => c.id));
  const ownedCars = Array.isArray(raw.ownedCars)
    ? [...new Set(raw.ownedCars.filter(id => validCarIds.has(id)))]
    : [DEFAULT_CAR_ID];
  if (!ownedCars.includes(DEFAULT_CAR_ID)) ownedCars.unshift(DEFAULT_CAR_ID);

  const selectedCarId = ownedCars.includes(raw.selectedCarId) ? raw.selectedCarId : ownedCars[0];

  const upgrades = {};
  for (const id of ownedCars) {
    upgrades[id] = sanitizeUpgrades(raw.upgrades?.[id]);
  }

  const customizations = {};
  for (const id of ownedCars) {
    customizations[id] = sanitizeCustomization(raw.customizations?.[id], getCarById(id));
  }

  const ownedVisuals = createDefaultOwnedVisuals();
  if (raw.ownedVisuals && typeof raw.ownedVisuals === 'object') {
    for (const cfg of Object.values(VISUAL_SLOT_CATALOG)) {
      const validIds = new Set(cfg.list.map(i => i.id));
      const merged = new Set(ownedVisuals[cfg.ownedKey]);
      if (Array.isArray(raw.ownedVisuals[cfg.ownedKey])) {
        for (const id of raw.ownedVisuals[cfg.ownedKey]) {
          if (validIds.has(id)) merged.add(id);
        }
      }
      ownedVisuals[cfg.ownedKey] = [...merged];
    }
  }

  const completedLevels = Array.isArray(raw.completedLevels)
    ? [...new Set(raw.completedLevels.filter(n => Number.isInteger(n) && n >= 0 && n <= 9))].sort((a, b) => a - b)
    : [];

  const curDay = todayKey();
  const prevStreak = Math.max(0, Math.floor(Number(raw.daily?.streak) || 0));
  const lastLoginKey = typeof raw.daily?.lastLoginKey === 'string' ? raw.daily.lastLoginKey : '';
  const daily = raw.daily && raw.daily.dateKey === curDay
    ? { dateKey: curDay, claimed: Boolean(raw.daily.claimed), streak: prevStreak, lastLoginKey }
    : { dateKey: curDay, claimed: false, streak: prevStreak, lastLoginKey };

  const achievements = Array.isArray(raw.achievements)
    ? [...new Set(raw.achievements.filter(x => typeof x === 'string'))]
    : [];

  const missionStars = {};
  if (raw.missionStars && typeof raw.missionStars === 'object') {
    for (const [k, v] of Object.entries(raw.missionStars)) {
      const n = Math.floor(Number(v) || 0);
      if (n >= 0 && n <= 3) missionStars[k] = n;
    }
  }

  const missionBestTimes = {};
  if (raw.missionBestTimes && typeof raw.missionBestTimes === 'object') {
    for (const [k, v] of Object.entries(raw.missionBestTimes)) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) missionBestTimes[k] = Number(n.toFixed(2));
    }
  }

  const carDamage = {};
  if (raw.carDamage && typeof raw.carDamage === 'object') {
    for (const [k, v] of Object.entries(raw.carDamage)) {
      const n = Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
      if (n > 0) carDamage[k] = n;
    }
  }

  const carFuel = {};
  if (raw.carFuel && typeof raw.carFuel === 'object') {
    for (const [k, v] of Object.entries(raw.carFuel)) {
      carFuel[k] = sanitizeFuelValue(v);
    }
  }

  const gq = raw.settings?.graphicsQuality;
  const wx = raw.settings?.weather;
  const settings = {
    graphicsQuality: ['low', 'medium', 'high'].includes(gq) ? gq : '',
    weather: ['clear', 'rain', 'fog'].includes(wx) ? wx : 'clear',
  };

  const onboarding = {
    driveHintDone: Boolean(raw.onboarding?.driveHintDone),
    menuTipSeen: Boolean(raw.onboarding?.menuTipSeen),
  };

  return {
    credits: applyCreditDelta(raw.credits, 0),
    ownedCars,
    selectedCarId,
    upgrades,
    customizations,
    ownedVisuals,
    unlockedLevel: Math.max(1, Math.min(10, Math.floor(Number(raw.unlockedLevel) || 1))),
    completedLevels,
    daily,
    achievements,
    missionStars,
    missionBestTimes,
    carDamage,
    carFuel,
    onboarding,
    settings,
    stats: {
      totalDistanceM: Math.max(0, Math.floor(Number(raw.stats?.totalDistanceM) || 0)),
      totalOvertakes: Math.max(0, Math.floor(Number(raw.stats?.totalOvertakes) || 0)),
      totalEarnedVC: Math.max(0, Math.floor(Number(raw.stats?.totalEarnedVC) || 0)),
      mpWins: Math.max(0, Math.floor(Number(raw.stats?.mpWins) || 0)),
      mpRaces: Math.max(0, Math.floor(Number(raw.stats?.mpRaces) || 0)),
      bestDriftScore: Math.max(0, Math.floor(Number(raw.stats?.bestDriftScore) || 0)),
      freeCheckpoints: Math.max(0, Math.floor(Number(raw.stats?.freeCheckpoints) || 0)),
      cleanDrives: Math.max(0, Math.floor(Number(raw.stats?.cleanDrives) || 0)),
      policeEscapes: Math.max(0, Math.floor(Number(raw.stats?.policeEscapes) || 0)),
    },
    updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now(),
  };
}

export function isVisualOwned(profile, slot, itemId) {
  const cfg = VISUAL_SLOT_CATALOG[slot];
  if (!cfg) return false;
  const item = cfg.list.find(x => x.id === itemId);
  if (!item) return false;
  if (item.price === 0) return true;
  const arr = profile.ownedVisuals?.[cfg.ownedKey] || [];
  return arr.includes(itemId);
}

export function purchaseCar(profile, carId) {
  const p = sanitizeProfile(profile);
  const car = CARS.find(c => c.id === carId);
  if (!car) return { ok: false, reason: 'Vehicle not found.', profile: p, delta: 0 };
  if (p.ownedCars.includes(carId)) return { ok: false, reason: 'Already owned.', profile: p, delta: 0 };
  if (p.credits < car.price) {
    return { ok: false, reason: `Need ${(car.price - p.credits).toLocaleString()} more VC.`, profile: p, delta: 0 };
  }
  const next = {
    ...p,
    credits: applyCreditDelta(p.credits, -car.price),
    ownedCars: [...p.ownedCars, carId],
    selectedCarId: carId,
    upgrades: { ...p.upgrades, [carId]: defaultUpgrades() },
    customizations: { ...p.customizations, [carId]: defaultCustomization(car) },
    updatedAt: Date.now(),
  };
  return { ok: true, reason: '', profile: next, delta: -car.price };
}

export function selectCar(profile, carId) {
  const p = sanitizeProfile(profile);
  if (!p.ownedCars.includes(carId)) return { ok: false, reason: 'Purchase this vehicle first.', profile: p };
  return {
    ok: true,
    reason: '',
    profile: { ...p, selectedCarId: carId, updatedAt: Date.now() },
  };
}

export function purchaseUpgrade(profile, carId, upgradeId) {
  const p = sanitizeProfile(profile);
  if (!p.ownedCars.includes(carId)) return { ok: false, reason: 'Purchase this vehicle first.', profile: p, delta: 0 };
  const def = UPGRADE_DEFS.find(u => u.id === upgradeId);
  if (!def) return { ok: false, reason: 'Invalid upgrade.', profile: p, delta: 0 };
  const carUpgrades = sanitizeUpgrades(p.upgrades[carId]);
  const curLevel = carUpgrades[upgradeId];
  const price = getUpgradePrice(upgradeId, curLevel);
  if (price === null) return { ok: false, reason: 'Already at max level.', profile: p, delta: 0 };
  if (p.credits < price) {
    return { ok: false, reason: `Need ${(price - p.credits).toLocaleString()} more VC.`, profile: p, delta: 0 };
  }
  const newLevel = curLevel + 1;
  const next = {
    ...p,
    credits: applyCreditDelta(p.credits, -price),
    upgrades: {
      ...p.upgrades,
      [carId]: { ...carUpgrades, [upgradeId]: newLevel },
    },
    updatedAt: Date.now(),
  };
  return { ok: true, reason: '', profile: next, delta: -price, newLevel };
}

export function purchaseOrApplyVisual(profile, carId, slot, itemId) {
  const p = sanitizeProfile(profile);
  if (!p.ownedCars.includes(carId)) return { ok: false, reason: 'Purchase this vehicle first.', profile: p, delta: 0 };
  const cfg = VISUAL_SLOT_CATALOG[slot];
  if (!cfg) return { ok: false, reason: 'Invalid visual option.', profile: p, delta: 0 };
  const item = cfg.list.find(x => x.id === itemId);
  if (!item) return { ok: false, reason: 'Item not found.', profile: p, delta: 0 };

  const alreadyOwned = isVisualOwned(p, slot, itemId);
  let credits = p.credits;
  let delta = 0;
  const ownedVisuals = { ...p.ownedVisuals };

  if (!alreadyOwned) {
    if (credits < item.price) {
      return { ok: false, reason: `Need ${(item.price - credits).toLocaleString()} more VC.`, profile: p, delta: 0 };
    }
    credits = applyCreditDelta(credits, -item.price);
    delta = -item.price;
    ownedVisuals[cfg.ownedKey] = [...new Set([...(ownedVisuals[cfg.ownedKey] || []), itemId])];
  }

  const carCustom = sanitizeCustomization(p.customizations[carId], getCarById(carId));
  const next = {
    ...p,
    credits,
    ownedVisuals,
    customizations: {
      ...p.customizations,
      [carId]: { ...carCustom, [slot]: itemId },
    },
    updatedAt: Date.now(),
  };
  return { ok: true, reason: '', profile: next, delta, unlocked: !alreadyOwned };
}

export function settleMultiplayerResult({ standings = [], myUid, finished = false, disconnected = false, mode = 'race', playerCount = 0 } = {}) {
  if (mode === 'free' || disconnected || !finished || !myUid) {
    return { total: 0, items: [], outcome: 'incomplete', rank: 0 };
  }
  const activeCount = Math.max(playerCount, standings.length);
  const mine = standings.find(p => p.uid === myUid);
  if (!mine || !mine.finished) {
    return { total: 0, items: [], outcome: 'incomplete', rank: 0 };
  }
  const rank = mine.rank || 1;
  const finishers = standings.filter(p => p.finished && p.finishTimeMs > 0);
  const myTime = mine.finishTimeMs || 0;

  if (activeCount >= 2 && rank === 1) {
    const rivalTie = finishers.some(p => p.uid !== myUid && Math.abs(p.finishTimeMs - myTime) <= REWARD_CONFIG.mpDrawToleranceMs);
    if (rivalTie) {
      return {
        total: REWARD_CONFIG.mpDraw,
        items: [{ label: 'Multiplayer Draw', amount: REWARD_CONFIG.mpDraw }],
        outcome: 'draw',
        rank: 1,
      };
    }
    return {
      total: REWARD_CONFIG.mpWin,
      items: [{ label: 'Multiplayer Victory', amount: REWARD_CONFIG.mpWin }],
      outcome: 'win',
      rank: 1,
    };
  }
  if (activeCount >= 2) {
    return {
      total: REWARD_CONFIG.mpParticipation,
      items: [{ label: 'Race Participation', amount: REWARD_CONFIG.mpParticipation }],
      outcome: 'participation',
      rank,
    };
  }
  return {
    total: REWARD_CONFIG.mpParticipation,
    items: [{ label: 'Solo Session Run', amount: REWARD_CONFIG.mpParticipation }],
    outcome: 'participation',
    rank: 1,
  };
}

// Per-run anti-duplicate reward tracker for single-player & multiplayer driving sessions.
export class RunRewardTracker {
  constructor(dailyClaimed = false, dateKey = todayKey()) {
    this.daily = getDailyChallenge(dateKey);
    this.dailyClaimed = Boolean(dailyClaimed);
    this.dailyAwardedNow = false;
    this.seenOvertakes = new Set();
    this.overtakeRewards = 0;
    this.distanceMilestones = 0;
    this.highSpeedTimer = 0;
    this.highSpeedRewards = 0;
    this.maxSpeedKmh = 0;
    this.overtakeCount = 0;
    this.distanceM = 0;
    this.items = [];
    this.total = 0;
  }

  _add(label, amount) {
    if (amount <= 0) return null;
    this.total += amount;
    const entry = { label, amount };
    this.items.push(entry);
    return entry;
  }

  onOvertake(vehicleId) {
    if (vehicleId == null) return null;
    const key = String(vehicleId);
    if (this.seenOvertakes.has(key)) return null;
    this.seenOvertakes.add(key);
    this.overtakeCount++;
    if (this.overtakeRewards >= REWARD_CONFIG.maxOvertakeRewardsPerRun) return null;
    this.overtakeRewards++;
    return this._add('Close Safe Overtake', REWARD_CONFIG.closeOvertake);
  }

  update(dt, speedMs, distanceM) {
    const events = [];
    const safeDt = Math.max(0, Math.min(0.25, Number(dt) || 0));
    const speedKmh = Math.abs(Number(speedMs) || 0) * 3.6;
    if (speedKmh > this.maxSpeedKmh) this.maxSpeedKmh = speedKmh;
    this.distanceM = Math.max(this.distanceM, Math.max(0, Number(distanceM) || 0));

    // Distance milestones (capped per run)
    const targetMilestone = Math.floor(this.distanceM / REWARD_CONFIG.distanceMilestoneMeters);
    while (
      this.distanceMilestones < targetMilestone &&
      this.distanceMilestones < REWARD_CONFIG.maxDistanceMilestonesPerRun
    ) {
      this.distanceMilestones++;
      events.push(this._add(`Distance (${(this.distanceMilestones * REWARD_CONFIG.distanceMilestoneMeters / 1000).toFixed(0)} km)`, REWARD_CONFIG.distanceMilestone));
    }

    // Sustained high speed (>= 180 km/h for 8s)
    if (
      Math.abs(Number(speedMs) || 0) >= REWARD_CONFIG.highSpeedThresholdMs &&
      this.highSpeedRewards < REWARD_CONFIG.maxHighSpeedBonusesPerRun
    ) {
      this.highSpeedTimer += safeDt;
      if (this.highSpeedTimer >= REWARD_CONFIG.highSpeedHoldSeconds) {
        this.highSpeedTimer = 0;
        this.highSpeedRewards++;
        events.push(this._add('Sustained High Speed', REWARD_CONFIG.highSpeedBonus));
      }
    } else {
      this.highSpeedTimer = Math.max(0, this.highSpeedTimer - safeDt * 0.5);
    }

    // Daily challenge check
    if (!this.dailyClaimed && !this.dailyAwardedNow) {
      const m = this.daily.metric;
      const hit =
        (m === 'distance' && this.distanceM >= this.daily.target) ||
        (m === 'overtakes' && this.overtakeCount >= this.daily.target) ||
        (m === 'maxSpeedKmh' && this.maxSpeedKmh >= this.daily.target);
      if (hit) {
        this.dailyAwardedNow = true;
        events.push(this._add('Daily Challenge', this.daily.reward));
      }
    }

    return events.filter(Boolean);
  }

  addLevelBonus(levelIndex, alreadyCompleted = false) {
    if (levelIndex === null || levelIndex === undefined) return null;
    const bonus = alreadyCompleted ? REWARD_CONFIG.levelReplay : REWARD_CONFIG.levelComplete;
    return this._add(alreadyCompleted ? 'Level Replay Bonus' : 'Level Complete', bonus);
  }

  addMultiplayerBonus(amount, label) {
    return this._add(label, amount);
  }

  summarize() {
    // Group identical reward lines cleanly for the results screen
    const grouped = new Map();
    for (const item of this.items) {
      const prev = grouped.get(item.label) || { label: item.label, count: 0, amount: 0 };
      prev.count++;
      prev.amount += item.amount;
      grouped.set(item.label, prev);
    }
    return {
      total: this.total,
      dailyCompleted: this.dailyAwardedNow,
      items: [...grouped.values()],
    };
  }
}

export function mergeProfiles(localRaw, cloudRaw) {
  const a = sanitizeProfile(localRaw);
  const b = sanitizeProfile(cloudRaw);
  const newer = (b.updatedAt || 0) > (a.updatedAt || 0) ? b : a;
  const ownedCars = [...new Set([...a.ownedCars, ...b.ownedCars])];
  const upgrades = {};
  const customizations = {};
  for (const carId of ownedCars) {
    const ua = sanitizeUpgrades(a.upgrades[carId]);
    const ub = sanitizeUpgrades(b.upgrades[carId]);
    upgrades[carId] = {};
    for (const def of UPGRADE_DEFS) {
      upgrades[carId][def.id] = Math.max(ua[def.id], ub[def.id]);
    }
    customizations[carId] = sanitizeCustomization(
      newer.customizations[carId] || a.customizations[carId] || b.customizations[carId],
      getCarById(carId)
    );
  }
  const ownedVisuals = createDefaultOwnedVisuals();
  for (const cfg of Object.values(VISUAL_SLOT_CATALOG)) {
    ownedVisuals[cfg.ownedKey] = [...new Set([
      ...(ownedVisuals[cfg.ownedKey] || []),
      ...(a.ownedVisuals?.[cfg.ownedKey] || []),
      ...(b.ownedVisuals?.[cfg.ownedKey] || []),
    ])];
  }
  const completedLevels = [...new Set([...a.completedLevels, ...b.completedLevels])].sort((x, y) => x - y);
  const achievements = [...new Set([...(a.achievements || []), ...(b.achievements || [])])];
  const missionStars = { ...(a.missionStars || {}) };
  for (const [k, v] of Object.entries(b.missionStars || {})) {
    missionStars[k] = Math.max(missionStars[k] || 0, v);
  }
  const missionBestTimes = { ...(a.missionBestTimes || {}) };
  for (const [k, v] of Object.entries(b.missionBestTimes || {})) {
    missionBestTimes[k] = missionBestTimes[k] ? Math.min(missionBestTimes[k], v) : v;
  }
  return sanitizeProfile({
    credits: newer.credits,
    ownedCars,
    selectedCarId: ownedCars.includes(newer.selectedCarId) ? newer.selectedCarId : ownedCars[0],
    upgrades,
    customizations,
    ownedVisuals,
    unlockedLevel: Math.max(a.unlockedLevel, b.unlockedLevel),
    completedLevels,
    achievements,
    missionStars,
    missionBestTimes,
    carDamage: newer.carDamage || a.carDamage || {},
    carFuel: newer.carFuel || a.carFuel || {},
    onboarding: {
      driveHintDone: Boolean(a.onboarding?.driveHintDone || b.onboarding?.driveHintDone),
      menuTipSeen: Boolean(a.onboarding?.menuTipSeen || b.onboarding?.menuTipSeen),
    },
    settings: newer.settings || a.settings,
    daily: a.daily.dateKey === b.daily.dateKey
      ? {
          dateKey: a.daily.dateKey,
          claimed: a.daily.claimed || b.daily.claimed,
          streak: Math.max(a.daily.streak || 0, b.daily.streak || 0),
          lastLoginKey: (a.daily.lastLoginKey || '') >= (b.daily.lastLoginKey || '') ? a.daily.lastLoginKey : b.daily.lastLoginKey,
        }
      : newer.daily,
    stats: {
      totalDistanceM: Math.max(a.stats.totalDistanceM, b.stats.totalDistanceM),
      totalOvertakes: Math.max(a.stats.totalOvertakes, b.stats.totalOvertakes),
      totalEarnedVC: Math.max(a.stats.totalEarnedVC, b.stats.totalEarnedVC),
      mpWins: Math.max(a.stats.mpWins, b.stats.mpWins),
      mpRaces: Math.max(a.stats.mpRaces, b.stats.mpRaces),
      bestDriftScore: Math.max(a.stats.bestDriftScore || 0, b.stats.bestDriftScore || 0),
      freeCheckpoints: Math.max(a.stats.freeCheckpoints || 0, b.stats.freeCheckpoints || 0),
      cleanDrives: Math.max(a.stats.cleanDrives || 0, b.stats.cleanDrives || 0),
      policeEscapes: Math.max(a.stats.policeEscapes || 0, b.stats.policeEscapes || 0),
    },
    updatedAt: Math.max(a.updatedAt || 0, b.updatedAt || 0),
  });
}
