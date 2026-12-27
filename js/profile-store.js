// Local-first player profile store with optional Firebase Firestore sync (users/{uid}).
// Works completely offline / without Firebase using localStorage, and cleanly migrates legacy volt-rush-unlocked.
// Firebase SDK modules are loaded lazily in the background after first paint to keep initial load fast.
import { getCarById, computeEffectiveSpec, sanitizeCustomization, sanitizeUpgrades } from './catalog.js';
import {
  applyCreditDelta,
  createDefaultProfile,
  mergeProfiles,
  purchaseCar,
  purchaseUpgrade,
  purchaseOrApplyVisual,
  sanitizeProfile,
  selectCar,
  todayKey,
} from './economy.js';
import { computeDailyLoginState, evaluateNewAchievements, sanitizePlateText } from './gameplay-systems.js';
import { FUEL_MAX, sanitizeFuelValue } from './toll-fuel.js';
import { crazyGames } from './crazygames.js';

const STORAGE_KEY = 'volt-rush-profile-v1';
const LEGACY_UNLOCK_KEY = 'volt-rush-unlocked';

const isPlaygamaBuild = () => typeof __BUILD_TARGET__ !== 'undefined' && __BUILD_TARGET__ === 'playgama';

function loadLocal(bridge = null) {
  let legacyUnlocked = 1;
  if (isPlaygamaBuild()) {
    try {
      legacyUnlocked = Math.max(1, Math.min(10, Number(bridge?.dataGet?.(LEGACY_UNLOCK_KEY) || 1)));
    } catch { /* ignore */ }
    try {
      const raw = bridge?.dataGet?.(STORAGE_KEY);
      if (!raw) return createDefaultProfile(legacyUnlocked);
      const parsed = JSON.parse(raw);
      const prof = sanitizeProfile(parsed);
      prof.unlockedLevel = Math.max(prof.unlockedLevel, legacyUnlocked);
      return prof;
    } catch {
      return createDefaultProfile(legacyUnlocked);
    }
  }
  try {
    legacyUnlocked = Math.max(1, Math.min(10, Number(localStorage.getItem(LEGACY_UNLOCK_KEY) || 1)));
  } catch { /* ignore */ }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProfile(legacyUnlocked);
    const parsed = JSON.parse(raw);
    const prof = sanitizeProfile(parsed);
    prof.unlockedLevel = Math.max(prof.unlockedLevel, legacyUnlocked);
    return prof;
  } catch {
    return createDefaultProfile(legacyUnlocked);
  }
}

function saveLocal(profile, bridge = null) {
  const serialized = JSON.stringify(profile);
  if (isPlaygamaBuild()) {
    if (bridge?.dataSet) {
      bridge.dataSet(STORAGE_KEY, serialized);
      bridge.dataSet(LEGACY_UNLOCK_KEY, String(profile.unlockedLevel));
    }
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, serialized);
    localStorage.setItem(LEGACY_UNLOCK_KEY, String(profile.unlockedLevel));
  } catch { /* quota or privacy mode */ }
  if (bridge?.isDataAvailable?.()) {
    bridge.dataSet(STORAGE_KEY, serialized);
    bridge.dataSet(LEGACY_UNLOCK_KEY, String(profile.unlockedLevel));
  }
}

export class ProfileStore {
  constructor(bridge = crazyGames) {
    this.bridge = bridge;
    this.profile = loadLocal(bridge);
    this.listeners = new Set();
    this.saveListeners = new Set();
    this.uid = null;
    this.lastSignedInUid = null;
    this.isCurrentUserAnonymous = true;
    this.cloudTimer = null;
    this.cloudLoadedUid = null;
    this.cloudReady = false;
    this.cgDataSynced = false;
    this._fb = null;
    this._fbPromise = null;
    this._cloudStarted = false;
  }

  _ensureFirebase() {
    if (isPlaygamaBuild()) return Promise.resolve(null);
    if (this._fb) return Promise.resolve(this._fb);
    if (!this._fbPromise) {
      this._fbPromise = Promise.all([
        import('./firebase.js'),
        import('firebase/firestore'),
        import('firebase/auth'),
      ]).then(([fbMod, fsMod, authMod]) => {
        if (!fbMod?.auth || !fbMod?.db) return null;
        this._fb = {
          db: fbMod.db,
          auth: fbMod.auth,
          doc: fsMod.doc,
          getDoc: fsMod.getDoc,
          setDoc: fsMod.setDoc,
          onAuthStateChanged: authMod.onAuthStateChanged,
        };
        return this._fb;
      }).catch(() => null);
    }
    return this._fbPromise;
  }

  // Starts optional Firebase Auth listener & cloud profile sync asynchronously after the menu is usable.
  initCloudSync() {
    if (isPlaygamaBuild() || this._cloudStarted) return;
    this._cloudStarted = true;
    this._ensureFirebase().then(fb => {
      if (!fb?.auth) return;
      try {
        fb.onAuthStateChanged(fb.auth, user => {
          const nextUid = user?.uid || null;
          const nextAnon = user ? Boolean(user.isAnonymous) : true;
          const switchedAccount = Boolean(
            this.lastSignedInUid && nextUid && this.lastSignedInUid !== nextUid
          );
          const switchedFromVerified = Boolean(
            this.lastSignedInUid && !this.isCurrentUserAnonymous && nextUid !== this.lastSignedInUid
          );

          this.uid = nextUid;
          this.isCurrentUserAnonymous = nextAnon;
          if (nextUid) this.lastSignedInUid = nextUid;

          if (nextUid && this.cloudLoadedUid !== nextUid) {
            this.pullFromCloud(nextUid, !(switchedAccount || switchedFromVerified));
          }
        });
      } catch {
        // Offline / Firebase unavailable — stay in local-only mode.
      }
    });
  }

  // Safely merges any existing CrazyGames Data Module save with local progress once SDK init finishes.
  // Never overwrites local progress with empty/corrupt remote data.
  syncFromCrazyGamesData() {
    if (this.cgDataSynced || !this.bridge?.isDataAvailable?.()) return false;
    this.cgDataSynced = true;

    let remoteLegacy = 1;
    try {
      remoteLegacy = Math.max(1, Math.min(10, Number(this.bridge.dataGet(LEGACY_UNLOCK_KEY) || 1)));
    } catch { /* ignore */ }

    let next = this.profile;
    try {
      const raw = this.bridge.dataGet(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        next = mergeProfiles(this.profile, parsed);
      }
    } catch {
      // Keep local profile if remote data is malformed.
    }

    next = sanitizeProfile({
      ...next,
      unlockedLevel: Math.max(next.unlockedLevel, remoteLegacy),
    });

    this.profile = next;
    saveLocal(this.profile, this.bridge);
    this._emit();
    return true;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn(this.profile);
  }

  getProfile() {
    return this.profile;
  }

  getSelectedCar() {
    return getCarById(this.profile.selectedCarId);
  }

  getCarUpgrades(carId = this.profile.selectedCarId) {
    return sanitizeUpgrades(this.profile.upgrades[carId]);
  }

  getCarCustomization(carId = this.profile.selectedCarId) {
    return sanitizeCustomization(this.profile.customizations[carId], getCarById(carId));
  }

  getEffectiveSpec(carId = this.profile.selectedCarId) {
    return computeEffectiveSpec(getCarById(carId), this.getCarUpgrades(carId));
  }

  onSaved(fn) {
    this.saveListeners.add(fn);
    return () => this.saveListeners.delete(fn);
  }

  _emitSaved() {
    for (const fn of this.saveListeners) fn(this.profile);
  }

  _commit(nextProfile, immediateCloud = false) {
    this.profile = sanitizeProfile(nextProfile);
    // Automatically evaluate newly unlocked achievements whenever progress commits
    const newlyUnlocked = evaluateNewAchievements(this.profile);
    if (newlyUnlocked.length > 0) {
      const rewardSum = newlyUnlocked.reduce((s, a) => s + a.rewardVC, 0);
      this.profile = sanitizeProfile({
        ...this.profile,
        credits: applyCreditDelta(this.profile.credits, rewardSum),
        achievements: [...new Set([...(this.profile.achievements || []), ...newlyUnlocked.map(a => a.id)])],
        stats: {
          ...this.profile.stats,
          totalEarnedVC: (this.profile.stats.totalEarnedVC || 0) + rewardSum,
        },
      });
    }
    saveLocal(this.profile, this.bridge);
    this._emit();
    this._emitSaved();
    this._scheduleCloudSave(immediateCloud);
    return newlyUnlocked;
  }

  addCredits(amount) {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this._commit({
      ...this.profile,
      credits: applyCreditDelta(this.profile.credits, amount),
      stats: {
        ...this.profile.stats,
        totalEarnedVC: (this.profile.stats.totalEarnedVC || 0) + Math.floor(amount),
      },
      updatedAt: Date.now(),
    });
  }

  spendCredits(amount, immediateCloud = false) {
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const charged = Math.min(this.profile.credits, Math.floor(amount));
    if (charged <= 0) return 0;
    this._commit({
      ...this.profile,
      credits: applyCreditDelta(this.profile.credits, -charged),
      updatedAt: Date.now(),
    }, immediateCloud);
    return charged;
  }

  getCarFuel(carId = this.profile.selectedCarId) {
    const raw = this.profile.carFuel?.[carId];
    return raw === undefined ? FUEL_MAX : sanitizeFuelValue(raw);
  }

  setCarFuel(fuel, carId = this.profile.selectedCarId, persistNow = false) {
    const next = sanitizeFuelValue(fuel);
    const prev = this.getCarFuel(carId);
    if (Math.abs(next - prev) < 0.05 && next !== 0 && next !== FUEL_MAX) return;
    this.profile = sanitizeProfile({
      ...this.profile,
      carFuel: { ...(this.profile.carFuel || {}), [carId]: next },
      updatedAt: Date.now(),
    });
    if (persistNow || Math.abs(Math.round(next) - Math.round(prev)) >= 1 || next === 0 || next === FUEL_MAX) {
      saveLocal(this.profile, this.bridge);
      this._emit();
      if (persistNow) this._scheduleCloudSave(false);
    }
  }

  recordRunProgress({ distanceM = 0, overtakes = 0, dailyCompleted = false, levelCompleted = null, mpOutcome = null } = {}) {
    const p = this.profile;
    let unlockedLevel = p.unlockedLevel;
    const completed = new Set(p.completedLevels);
    if (levelCompleted !== null && levelCompleted !== undefined) {
      completed.add(levelCompleted);
      if (levelCompleted + 2 > unlockedLevel) unlockedLevel = Math.min(10, levelCompleted + 2);
    }
    const curDay = todayKey();
    const daily = {
      dateKey: curDay,
      claimed: (p.daily.dateKey === curDay && p.daily.claimed) || Boolean(dailyCompleted),
    };
    const stats = {
      ...p.stats,
      totalDistanceM: (p.stats.totalDistanceM || 0) + Math.max(0, Math.floor(distanceM)),
      totalOvertakes: (p.stats.totalOvertakes || 0) + Math.max(0, Math.floor(overtakes)),
      mpWins: (p.stats.mpWins || 0) + (mpOutcome === 'win' ? 1 : 0),
      mpRaces: (p.stats.mpRaces || 0) + (mpOutcome ? 1 : 0),
    };
    this._commit({
      ...p,
      unlockedLevel,
      completedLevels: [...completed].sort((a, b) => a - b),
      daily,
      stats,
      updatedAt: Date.now(),
    }, true);
  }

  devUnlockAll() {
    const p = this.profile;
    this.profile = sanitizeProfile({
      ...p,
      unlockedLevel: 10,
      completedLevels: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
      updatedAt: Date.now(),
    });
    saveLocal(this.profile, this.bridge);
    this._emit();
  }

  devResetProgress() {
    const p = this.profile;
    this.profile = sanitizeProfile({
      ...p,
      unlockedLevel: 1,
      completedLevels: [],
      updatedAt: Date.now(),
    });
    saveLocal(this.profile, this.bridge);
    this._emit();
  }

  buyCar(carId) {
    const res = purchaseCar(this.profile, carId);
    if (res.ok) this._commit(res.profile, true);
    return res;
  }

  chooseCar(carId) {
    const res = selectCar(this.profile, carId);
    if (res.ok) this._commit(res.profile, true);
    return res;
  }

  buyUpgrade(carId, upgradeId) {
    const res = purchaseUpgrade(this.profile, carId, upgradeId);
    if (res.ok) this._commit(res.profile, true);
    return res;
  }

  setVisual(carId, slot, itemId) {
    const res = purchaseOrApplyVisual(this.profile, carId, slot, itemId);
    if (res.ok) this._commit(res.profile, true);
    return res;
  }

  setPlateText(carId, text) {
    const p = this.profile;
    if (!p.ownedCars.includes(carId)) return { ok: false, reason: 'Purchase this vehicle first.' };
    const plateText = sanitizePlateText(text);
    const cur = this.getCarCustomization(carId);
    this._commit({
      ...p,
      customizations: {
        ...p.customizations,
        [carId]: { ...cur, plateText },
      },
      updatedAt: Date.now(),
    }, true);
    return { ok: true, plateText };
  }

  claimDailyLogin() {
    const curDay = todayKey();
    const state = computeDailyLoginState(this.profile.daily, curDay);
    if (!state.canClaim) return { ok: false, reason: 'Already claimed today.', rewardVC: 0, streak: state.streak };
    this._commit({
      ...this.profile,
      credits: applyCreditDelta(this.profile.credits, state.rewardVC),
      daily: {
        ...this.profile.daily,
        dateKey: curDay,
        lastLoginKey: curDay,
        streak: state.streak,
      },
      stats: {
        ...this.profile.stats,
        totalEarnedVC: (this.profile.stats.totalEarnedVC || 0) + state.rewardVC,
      },
      updatedAt: Date.now(),
    }, true);
    return { ok: true, rewardVC: state.rewardVC, streak: state.streak };
  }

  setSetting(key, value) {
    if (key !== 'graphicsQuality' && key !== 'weather') return;
    this._commit({
      ...this.profile,
      settings: {
        ...this.profile.settings,
        [key]: value,
      },
      updatedAt: Date.now(),
    }, false);
  }

  markOnboarding(key) {
    if (key !== 'driveHintDone' && key !== 'menuTipSeen') return;
    if (this.profile.onboarding?.[key]) return;
    this._commit({
      ...this.profile,
      onboarding: {
        ...this.profile.onboarding,
        [key]: true,
      },
      updatedAt: Date.now(),
    }, false);
  }

  getCarDamage(carId = this.profile.selectedCarId) {
    return Math.max(0, Math.min(100, Math.round(Number(this.profile.carDamage?.[carId]) || 0)));
  }

  addCarDamage(amount, carId = this.profile.selectedCarId) {
    if (!amount || amount <= 0) return;
    const prev = this.getCarDamage(carId);
    const next = Math.min(100, Math.round(prev + amount));
    if (next === prev) return;
    this.profile = sanitizeProfile({
      ...this.profile,
      carDamage: { ...this.profile.carDamage, [carId]: next },
      updatedAt: Date.now(),
    });
    saveLocal(this.profile, this.bridge);
    this._emit();
  }

  repairCar(carId = this.profile.selectedCarId) {
    const dmg = this.getCarDamage(carId);
    if (dmg <= 0) return { ok: false, reason: 'Car is already spotless.' };
    const cost = Math.min(250, dmg * 2);
    const actualCost = this.profile.credits >= cost ? cost : 0; // free courtesy repair if player is broke
    this._commit({
      ...this.profile,
      credits: applyCreditDelta(this.profile.credits, -actualCost),
      carDamage: { ...this.profile.carDamage, [carId]: 0 },
      updatedAt: Date.now(),
    }, true);
    return { ok: true, cost: actualCost };
  }

  recordFreeCheckpoint(distanceM = 0) {
    const s = this.profile.stats;
    this._commit({
      ...this.profile,
      stats: {
        ...s,
        freeCheckpoints: (s.freeCheckpoints || 0) + 1,
        totalDistanceM: (s.totalDistanceM || 0) + Math.max(0, Math.floor(distanceM)),
      },
      updatedAt: Date.now(),
    }, false);
  }

  recordDriftScore(score) {
    const n = Math.max(0, Math.round(Number(score) || 0));
    if (n <= (this.profile.stats.bestDriftScore || 0)) return false;
    this._commit({
      ...this.profile,
      stats: { ...this.profile.stats, bestDriftScore: n },
      updatedAt: Date.now(),
    }, false);
    return true;
  }

  recordPoliceEscape() {
    const s = this.profile.stats;
    this._commit({
      ...this.profile,
      stats: { ...s, policeEscapes: (s.policeEscapes || 0) + 1 },
      updatedAt: Date.now(),
    }, false);
  }

  recordCityMission({ id, stars = 0, time = 0, wallHits = 0, distanceM = 0, driftScore = 0 } = {}) {
    if (!id) return;
    const prevStars = this.profile.missionStars?.[id] || 0;
    const prevTime = this.profile.missionBestTimes?.[id] || 0;
    const nextStars = Math.max(prevStars, Math.min(3, Math.floor(stars)));
    const nextTime = time > 0 ? (prevTime > 0 ? Math.min(prevTime, time) : time) : prevTime;
    const s = this.profile.stats;
    this._commit({
      ...this.profile,
      missionStars: { ...this.profile.missionStars, [id]: nextStars },
      missionBestTimes: nextTime > 0 ? { ...this.profile.missionBestTimes, [id]: Number(nextTime.toFixed(2)) } : this.profile.missionBestTimes,
      stats: {
        ...s,
        totalDistanceM: (s.totalDistanceM || 0) + Math.max(0, Math.floor(distanceM)),
        bestDriftScore: Math.max(s.bestDriftScore || 0, Math.round(driftScore || 0)),
        cleanDrives: (s.cleanDrives || 0) + (wallHits === 0 ? 1 : 0),
      },
      updatedAt: Date.now(),
    }, true);
  }

  async pullFromCloud(uid, allowLocalMerge = true) {
    if (!uid) return;
    this.cloudLoadedUid = uid;
    const fb = await this._ensureFirebase();
    if (!fb) return;
    try {
      const ref = fb.doc(fb.db, 'users', uid);
      const snap = await fb.getDoc(ref);
      if (snap.exists()) {
        const next = allowLocalMerge
          ? mergeProfiles(this.profile, snap.data())
          : sanitizeProfile(snap.data());
        this.profile = next;
        saveLocal(next, this.bridge);
        this._emit();
      } else if (allowLocalMerge) {
        await this._pushNow(uid);
      } else {
        this.profile = createDefaultProfile(1);
        saveLocal(this.profile, this.bridge);
        this._emit();
        await this._pushNow(uid);
      }
      this.cloudReady = true;
    } catch (err) {
      // Permission or offline errors must never break local play.
      console.warn('Profile cloud sync unavailable, continuing locally:', err?.message || err);
    }
  }

  _scheduleCloudSave(immediate = false) {
    if (!this.uid) return;
    if (this.cloudTimer) {
      clearTimeout(this.cloudTimer);
      this.cloudTimer = null;
    }
    if (immediate) {
      this._pushNow(this.uid);
      return;
    }
    this.cloudTimer = setTimeout(() => {
      this.cloudTimer = null;
      this._pushNow(this.uid);
    }, 1500);
  }

  async _pushNow(uid) {
    if (!uid) return;
    const p = this.profile;
    const fb = await this._ensureFirebase();
    if (!fb) return;
    try {
      await fb.setDoc(fb.doc(fb.db, 'users', uid), {
        uid,
        credits: p.credits,
        ownedCars: p.ownedCars,
        selectedCarId: p.selectedCarId,
        upgrades: p.upgrades,
        customizations: p.customizations,
        ownedVisuals: p.ownedVisuals,
        unlockedLevel: p.unlockedLevel,
        completedLevels: p.completedLevels,
        daily: p.daily,
        achievements: p.achievements,
        missionStars: p.missionStars,
        missionBestTimes: p.missionBestTimes,
        carFuel: p.carFuel || {},
        settings: p.settings,
        stats: p.stats,
        updatedAt: p.updatedAt,
      });
    } catch (err) {
      console.warn('Could not save profile to cloud (saved locally):', err?.message || err);
    }
  }
}
