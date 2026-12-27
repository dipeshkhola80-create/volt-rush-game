// Local-first player profile store with optional Firebase Firestore sync (users/{uid}).
// Works completely offline / without Firebase using localStorage, and cleanly migrates legacy volt-rush-unlocked.
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { db, auth } from './firebase.js';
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
    this.uid = null;
    this.lastSignedInUid = null;
    this.isCurrentUserAnonymous = true;
    this.cloudTimer = null;
    this.cloudLoadedUid = null;
    this.cloudReady = false;
    this.cgDataSynced = false;

    if (!isPlaygamaBuild() && auth) {
      try {
        onAuthStateChanged(auth, user => {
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
    }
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

  _commit(nextProfile, immediateCloud = false) {
    this.profile = sanitizeProfile(nextProfile);
    saveLocal(this.profile, this.bridge);
    this._emit();
    this._scheduleCloudSave(immediateCloud);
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

  async pullFromCloud(uid, allowLocalMerge = true) {
    if (!uid) return;
    this.cloudLoadedUid = uid;
    try {
      const ref = doc(db, 'users', uid);
      const snap = await getDoc(ref);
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
    try {
      await setDoc(doc(db, 'users', uid), {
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
        stats: p.stats,
        updatedAt: p.updatedAt,
      });
    } catch (err) {
      console.warn('Could not save profile to cloud (saved locally):', err?.message || err);
    }
  }
}
