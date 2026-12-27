// Isolated Playgama Bridge SDK v2 integration.
// Strictly active ONLY when built with BUILD_TARGET / mode === 'playgama'.
// Zero-op on website, CrazyGames, and itch.io builds.

export const PLAYGAMA_STORAGE_KEYS = [
  'volt-rush-profile-v1',
  'volt-rush-unlocked',
  'volt-rush-city-v1',
  'vr-horn-vol',
  'vr-muted',
  'vr-steer',
];

function isPlaygamaTarget() {
  return typeof __BUILD_TARGET__ !== 'undefined' && __BUILD_TARGET__ === 'playgama';
}

function getEventName(bridge, key, fallback) {
  return bridge?.EVENT_NAME?.[key] || fallback;
}

function sanitizeAnalyticsData(data) {
  const out = {};
  if (!data || typeof data !== 'object') return out;
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'number') {
      out[k] = Number.isFinite(v) ? v : 0;
    } else if (typeof v === 'string' || typeof v === 'boolean') {
      out[k] = v;
    }
  }
  return out;
}

function waitForBridge(timeoutMs = 4000) {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.bridge && typeof window.bridge.initialize === 'function') {
    return Promise.resolve(window.bridge);
  }
  const scriptEl = document.querySelector('script[src*="playgama-bridge"]');
  if (!scriptEl) return Promise.resolve(null);

  return new Promise(resolve => {
    const start = Date.now();
    const timer = setInterval(() => {
      if (window.bridge && typeof window.bridge.initialize === 'function') {
        clearInterval(timer);
        resolve(window.bridge);
        return;
      }
      if (Date.now() - start >= timeoutMs) {
        clearInterval(timer);
        resolve(null);
      }
    }, 50);
    scriptEl.addEventListener(
      'error',
      () => {
        clearInterval(timer);
        resolve(null);
      },
      { once: true }
    );
  });
}

function withTimeout(promise, ms, label) {
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export class PlaygamaBridge {
  constructor() {
    this.enabled = isPlaygamaTarget();
    this.initialized = false;
    this.ready = false;
    this.initPromise = null;
    this.bridge = null;
    this.gameReadySent = false;
    this.pendingGameReady = false;
    this.audioEnabled = true;
    this.platformPaused = false;
    this.adOpen = false;
    this.storageLoaded = false;
    this.storageCache = new Map();
    this.audioListeners = new Set();
    this.pauseListeners = new Set();
    this.interstitialListeners = new Set();
    this.rewardedListeners = new Set();
    this.listenersAttached = false;
    this.adInFlight = false;
  }

  async init() {
    if (!this.enabled) {
      this.initialized = true;
      return this.getState();
    }
    if (this.initialized) return this.getState();
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const bridge = await waitForBridge();
      if (!bridge || typeof bridge.initialize !== 'function') {
        console.warn('[Playgama Bridge] SDK script unavailable; continuing with in-memory fallback.');
        this.ready = false;
        this.initialized = true;
        return this.getState();
      }

      try {
        await withTimeout(bridge.initialize(), 6000, 'bridge.initialize');
        this.bridge = bridge;
        this.ready = true;
        this.initialized = true;

        this._syncInitialPlatformState();
        this._attachLifecycleListeners();
        await this._preloadStorage();

        if (this.pendingGameReady && !this.gameReadySent) {
          this.sendGameReady();
        }
        console.info('[Playgama Bridge] Initialized successfully.', {
          platformId: bridge.platform?.id || 'unknown',
          audioEnabled: this.audioEnabled,
          storageLoaded: this.storageLoaded,
          interstitialSupported: this.isInterstitialSupported(),
          rewardedSupported: this.isRewardedSupported(),
        });
      } catch (err) {
        console.warn('[Playgama Bridge] Initialization failed; continuing in-memory:', err?.message || err);
        this.bridge = null;
        this.ready = false;
        this.initialized = true;
      }

      return this.getState();
    })().finally(() => {
      this.initPromise = null;
    });

    return this.initPromise;
  }

  _syncInitialPlatformState() {
    const platform = this.bridge?.platform;
    if (!platform) return;
    if (typeof platform.isAudioEnabled === 'boolean') {
      this.audioEnabled = platform.isAudioEnabled;
    }
  }

  _attachLifecycleListeners() {
    if (this.listenersAttached || !this.bridge) return;
    this.listenersAttached = true;
    const bridge = this.bridge;

    const platform = bridge.platform;
    if (platform && typeof platform.on === 'function') {
      const audioEvent = getEventName(bridge, 'AUDIO_STATE_CHANGED', 'audio_state_changed');
      const pauseEvent = getEventName(bridge, 'PAUSE_STATE_CHANGED', 'pause_state_changed');

      try {
        platform.on(audioEvent, isEnabled => {
          this.audioEnabled = Boolean(isEnabled);
          this._emitAudio();
        });
      } catch { /* ignore unsupported event */ }

      try {
        platform.on(pauseEvent, isPaused => {
          this.platformPaused = Boolean(isPaused);
          this._emitPause();
        });
      } catch { /* ignore unsupported event */ }
    }

    const ad = bridge.advertisement;
    if (ad && typeof ad.on === 'function') {
      const interEvent = getEventName(bridge, 'INTERSTITIAL_STATE_CHANGED', 'interstitial_state_changed');
      const rewEvent = getEventName(bridge, 'REWARDED_STATE_CHANGED', 'rewarded_state_changed');

      try {
        ad.on(interEvent, state => {
          const s = String(state || '').toLowerCase();
          if (s === 'opened') this._setAdOpen(true);
          else if (s === 'closed' || s === 'failed') this._setAdOpen(false);
          for (const fn of [...this.interstitialListeners]) fn(s);
        });
      } catch { /* ignore unsupported event */ }

      try {
        ad.on(rewEvent, state => {
          const s = String(state || '').toLowerCase();
          if (s === 'opened') this._setAdOpen(true);
          else if (s === 'closed' || s === 'failed') this._setAdOpen(false);
          for (const fn of [...this.rewardedListeners]) fn(s);
        });
      } catch { /* ignore unsupported event */ }
    }
  }

  _setAdOpen(open) {
    const next = Boolean(open);
    if (this.adOpen === next) return;
    this.adOpen = next;
    this._emitAudio();
    this._emitPause();
  }

  async _preloadStorage() {
    const storage = this.bridge?.storage;
    if (!storage || typeof storage.get !== 'function') {
      this.storageLoaded = false;
      return false;
    }
    try {
      const result = await withTimeout(storage.get(PLAYGAMA_STORAGE_KEYS), 4000, 'bridge.storage.get');
      if (Array.isArray(result)) {
        PLAYGAMA_STORAGE_KEYS.forEach((key, idx) => {
          const val = result[idx];
          if (val !== null && val !== undefined) {
            this.storageCache.set(key, typeof val === 'string' ? val : JSON.stringify(val));
          }
        });
      } else if (result && typeof result === 'object') {
        for (const key of PLAYGAMA_STORAGE_KEYS) {
          const val = result[key];
          if (val !== null && val !== undefined) {
            this.storageCache.set(key, typeof val === 'string' ? val : JSON.stringify(val));
          }
        }
      }
      this.storageLoaded = true;
      return true;
    } catch {
      this.storageLoaded = false;
      return false;
    }
  }

  sendGameReady() {
    if (!this.enabled || this.gameReadySent) return false;
    if (!this.ready || !this.bridge?.platform?.sendMessage) {
      this.pendingGameReady = true;
      return false;
    }
    this.pendingGameReady = false;
    try {
      this.bridge.platform.sendMessage('game_ready');
      this.gameReadySent = true;
      console.info('[Playgama Bridge] Sent game_ready message.');
      return true;
    } catch {
      return false;
    }
  }

  // ---- Analytics (Playgama Bridge v2: bridge.analytics.send(name, data)) ---
  sendAnalytics(name, data = {}) {
    if (!this.enabled || !this.ready) return false;
    const analytics = this.bridge?.analytics;
    if (!analytics || typeof analytics.send !== 'function') return false;
    const cleanName = String(name || '').trim().toLowerCase();
    if (!cleanName) return false;
    const payload = sanitizeAnalyticsData(data);
    try {
      if (Object.keys(payload).length > 0) {
        analytics.send(cleanName, payload);
      } else {
        analytics.send(cleanName);
      }
      return true;
    } catch {
      return false;
    }
  }

  // ---- Audio & Pause state -------------------------------------------------
  isAudioMutedByPlatform() {
    if (!this.enabled) return false;
    return !this.audioEnabled || this.adOpen;
  }

  isPausedByPlatform() {
    if (!this.enabled) return false;
    return this.platformPaused || this.adOpen;
  }

  onAudioStateChange(fn) {
    if (typeof fn !== 'function') return () => {};
    this.audioListeners.add(fn);
    return () => this.audioListeners.delete(fn);
  }

  onPauseStateChange(fn) {
    if (typeof fn !== 'function') return () => {};
    this.pauseListeners.add(fn);
    return () => this.pauseListeners.delete(fn);
  }

  _emitAudio() {
    const muted = this.isAudioMutedByPlatform();
    for (const fn of this.audioListeners) fn(muted, this.audioEnabled);
  }

  _emitPause() {
    const paused = this.isPausedByPlatform();
    for (const fn of this.pauseListeners) fn(paused, this.platformPaused);
  }

  // ---- Advertisement (Bridge v2: interstitial at run end, rewarded revive) -
  isInterstitialSupported() {
    if (!this.enabled || !this.ready || !this.bridge?.advertisement) return false;
    const ad = this.bridge.advertisement;
    if (ad.isInterstitialSupported === false) return false;
    return typeof ad.showInterstitial === 'function';
  }

  isRewardedSupported() {
    if (!this.enabled || !this.ready || !this.bridge?.advertisement) return false;
    const ad = this.bridge.advertisement;
    return ad.isRewardedSupported === true && typeof ad.showRewarded === 'function';
  }

  showInterstitial(placement = 'run_end') {
    if (!this.isInterstitialSupported() || this.adInFlight) {
      return Promise.resolve({ shown: false, state: 'unavailable' });
    }
    this.adInFlight = true;
    return new Promise(resolve => {
      let settled = false;
      let timer = null;
      const finish = res => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        this.interstitialListeners.delete(onState);
        this._setAdOpen(false);
        this.adInFlight = false;
        resolve(res);
      };
      const onState = state => {
        if (state === 'closed') finish({ shown: true, state: 'closed' });
        else if (state === 'failed') finish({ shown: false, state: 'failed' });
      };
      this.interstitialListeners.add(onState);
      timer = setTimeout(() => finish({ shown: false, state: 'timeout' }), 15000);
      try {
        this._setAdOpen(true);
        this.bridge.advertisement.showInterstitial(String(placement || 'run_end'));
      } catch {
        finish({ shown: false, state: 'failed' });
      }
    });
  }

  showRewarded(placement = 'revive') {
    if (!this.isRewardedSupported() || this.adInFlight) {
      return Promise.resolve({ rewarded: false, closed: false, failed: true, state: 'unavailable' });
    }
    this.adInFlight = true;
    return new Promise(resolve => {
      let settled = false;
      let gotReward = false;
      let timer = null;
      const finish = res => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        this.rewardedListeners.delete(onState);
        this._setAdOpen(false);
        this.adInFlight = false;
        resolve(res);
      };
      const onState = state => {
        if (state === 'rewarded') {
          gotReward = true;
        } else if (state === 'closed') {
          finish({ rewarded: gotReward, closed: true, failed: false, state: gotReward ? 'rewarded' : 'closed' });
        } else if (state === 'failed') {
          finish({ rewarded: false, closed: false, failed: true, state: 'failed' });
        }
      };
      this.rewardedListeners.add(onState);
      timer = setTimeout(() => finish({ rewarded: gotReward, closed: false, failed: !gotReward, state: 'timeout' }), 60000);
      try {
        this._setAdOpen(true);
        this.bridge.advertisement.showRewarded(String(placement || 'revive'));
      } catch {
        finish({ rewarded: false, closed: false, failed: true, state: 'failed' });
      }
    });
  }

  // ---- Storage adapter (Playgama Bridge storage ONLY on Playgama builds) ---
  isDataAvailable() {
    return Boolean(this.enabled && this.ready && this.bridge?.storage && typeof this.bridge.storage.set === 'function');
  }

  dataGet(key) {
    if (!this.enabled) return null;
    return this.storageCache.has(key) ? this.storageCache.get(key) : null;
  }

  dataSet(key, value) {
    if (!this.enabled) return false;
    const str = String(value);
    this.storageCache.set(key, str);
    const storage = this.bridge?.storage;
    if (!this.ready || !storage || typeof storage.set !== 'function') return false;
    try {
      const res = storage.set(key, str);
      if (res && typeof res.catch === 'function') res.catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  dataRemove(key) {
    if (!this.enabled) return false;
    this.storageCache.delete(key);
    const storage = this.bridge?.storage;
    if (!this.ready || !storage || typeof storage.delete !== 'function') return false;
    try {
      const res = storage.delete(key);
      if (res && typeof res.catch === 'function') res.catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  // ---- Leaderboards (Playgama Bridge v2.5.3: positional setScore(id, score)) --
  getLeaderboardType() {
    if (!this.enabled || !this.ready || !this.bridge?.leaderboards) return 'not_available';
    const type = this.bridge.leaderboards.type;
    return typeof type === 'string' && type ? type : 'not_available';
  }

  isLeaderboardSupported() {
    if (!this.enabled || !this.ready || !this.bridge?.leaderboards) return false;
    const type = this.getLeaderboardType();
    return type !== 'not_available' && typeof this.bridge.leaderboards.setScore === 'function';
  }

  isNativeLeaderboardPopupSupported() {
    return this.isLeaderboardSupported()
      && this.getLeaderboardType() === 'native_popup'
      && typeof this.bridge.leaderboards.showNativePopup === 'function';
  }

  async submitLeaderboardScore(id, score) {
    if (!this.isLeaderboardSupported()) return false;
    const cleanId = String(id || '').trim();
    if (!cleanId) return false;
    const cleanScore = Math.max(0, Math.round(Number(score) || 0));
    try {
      await this.bridge.leaderboards.setScore(cleanId, cleanScore);
      return true;
    } catch {
      return false;
    }
  }

  async showNativeLeaderboard(id = 'longest_distance') {
    if (!this.isNativeLeaderboardPopupSupported()) return false;
    try {
      await this.bridge.leaderboards.showNativePopup(String(id));
      return true;
    } catch {
      return false;
    }
  }

  getState() {
    return {
      enabled: this.enabled,
      initialized: this.initialized,
      ready: this.ready,
      gameReadySent: this.gameReadySent,
      audioEnabled: this.audioEnabled,
      platformPaused: this.platformPaused,
      adOpen: this.adOpen,
      storageLoaded: this.storageLoaded,
      interstitialSupported: this.isInterstitialSupported(),
      rewardedSupported: this.isRewardedSupported(),
      leaderboardType: this.getLeaderboardType(),
      platformId: this.bridge?.platform?.id || null,
    };
  }
}

export const playgama = new PlaygamaBridge();
