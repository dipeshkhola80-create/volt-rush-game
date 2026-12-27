// Official CrazyGames SDK v3 User & Game (Multiplayer / Invite / Instant Multiplayer) integration.
// Safely guards all SDK accesses behind sdkReady so sdkNotInitialized can never fire before init() completes
// or when running outside CrazyGames / in disabled environments.
// Never automatically opens any login popup.

import { sanitizeDisplayName, sanitizeAvatarUrl, normalizeRoomCode, isValidRoomCode } from './mp-logic.js';

function waitForSdk(timeoutMs = 2500) {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.CrazyGames?.SDK && typeof window.CrazyGames.SDK.init === 'function') {
    return Promise.resolve(window.CrazyGames.SDK);
  }
  const scriptEl = document.querySelector('script[src*="crazygames-sdk"]');
  if (!scriptEl) return Promise.resolve(null);

  return new Promise(resolve => {
    const start = Date.now();
    const timer = setInterval(() => {
      const sdk = window.CrazyGames?.SDK;
      if (sdk && typeof sdk.init === 'function') {
        clearInterval(timer);
        resolve(sdk);
        return;
      }
      if (Date.now() - start >= timeoutMs) {
        clearInterval(timer);
        resolve(null);
      }
    }, 50);
    scriptEl.addEventListener('error', () => {
      clearInterval(timer);
      resolve(null);
    }, { once: true });
  });
}

function getUrlInviteRoomCode() {
  if (typeof location === 'undefined') return '';
  try {
    const params = new URLSearchParams(location.search);
    const fromUrl = params.get('roomCode') || params.get('roomId') || params.get('room') || '';
    const code = normalizeRoomCode(fromUrl);
    return isValidRoomCode(code) ? code : '';
  } catch {
    return '';
  }
}

function getUrlMuteAudio() {
  if (typeof location === 'undefined') return false;
  try {
    const val = new URLSearchParams(location.search).get('muteAudio');
    return val === 'true' || val === '1';
  } catch {
    return false;
  }
}

function swallowPromise(maybePromise) {
  if (maybePromise && typeof maybePromise.catch === 'function') {
    maybePromise.catch(() => {});
  }
  return maybePromise;
}

export class CrazyGamesBridge {
  constructor() {
    this.initialized = false;
    this.sdkReady = false;  // strictly true ONLY after sdk.init() resolves and environment !== 'disabled'
    this.initPromise = null;
    this.onCrazyGames = false;
    this.user = null;       // { username, profilePictureUrl } from SDK display only (never trusted for auth identity)
    this.token = null;      // signed CrazyGames JWT from SDK.user.getUserToken()
    this.authListeners = new Set();
    this.joinRoomCallbacks = new Set();
    this.settingsListeners = new Set();
    this.sdkJoinListenerAttached = false;
    this.sdkJoinListener = null;
    this.sdkSettingsListenerAttached = false;
    this.cachedInviteLinks = new Map();
    this.lastRoomSyncKey = '';
    this.inPlatformRoom = false;
    this.isLoading = false;
    this.loadingSent = false;
    this.gameplayActive = false;
    this.gameplaySent = false;
    this.dataDisabled = false;
  }

  get sdk() {
    return typeof window !== 'undefined' ? window.CrazyGames?.SDK || null : null;
  }

  get gameModule() {
    return this.sdkReady ? this.sdk?.game || null : null;
  }

  get dataModule() {
    if (!this.sdkReady || this.dataDisabled) return null;
    return this.sdk?.data || null;
  }

  async init() {
    if (this.initialized) return this.getState();
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const sdk = await waitForSdk();
      if (!sdk || typeof sdk.init !== 'function') {
        this.sdkReady = false;
        this.onCrazyGames = false;
        this.initialized = true;
        return this.getState();
      }

      try {
        await sdk.init();
        const env = sdk.environment || '';
        // SDK reports 'local', 'crazygames', or 'disabled'
        if (env === 'disabled') {
          this.sdkReady = false;
          this.onCrazyGames = false;
          this.initialized = true;
          return this.getState();
        }
        this.sdkReady = true;
        this.onCrazyGames = env === 'crazygames';
        this.initialized = true;

        if (this.isLoading && !this.loadingSent) {
          this._sendLoadingStart();
        } else if (this.gameplayActive && !this.gameplaySent) {
          this._sendGameplayStart();
        }

        this._attachSdkJoinRoomListener();
        this._attachSdkSettingsChangeListener();
        this.emitSettings();

        if (sdk.user?.isUserAccountAvailable) {
          await this.refreshUser();
          if (typeof sdk.user.addAuthListener === 'function') {
            sdk.user.addAuthListener(() => {
              this.refreshUser().then(() => this.emit());
            });
          }
        }
      } catch {
        this.sdkReady = false;
        this.onCrazyGames = false;
        this.user = null;
        this.token = null;
        this.initialized = true;
      }
      return this.getState();
    })().finally(() => {
      this.initPromise = null;
    });

    return this.initPromise;
  }

  _attachSdkJoinRoomListener() {
    if (this.sdkJoinListenerAttached || !this.sdkReady) return;
    if (this.joinRoomCallbacks.size === 0) return;
    const game = this.gameModule;
    if (!game || typeof game.addJoinRoomListener !== 'function') return;
    this.sdkJoinListenerAttached = true;
    this.sdkJoinListener = inviteParams => {
      const rawCode = inviteParams?.roomCode || inviteParams?.roomId || inviteParams?.room || '';
      const code = normalizeRoomCode(rawCode);
      if (!isValidRoomCode(code)) {
        if (String(rawCode || '').trim()) {
          for (const fn of this.joinRoomCallbacks) fn('', { ...(inviteParams || {}), invalidCode: String(rawCode).trim() });
        }
        return;
      }
      for (const fn of this.joinRoomCallbacks) fn(code, inviteParams);
    };
    try {
      game.addJoinRoomListener(this.sdkJoinListener);
    } catch {
      this.sdkJoinListenerAttached = false;
      this.sdkJoinListener = null;
    }
  }

  _detachSdkJoinRoomListener() {
    if (!this.sdkJoinListenerAttached) return;
    const listener = this.sdkJoinListener;
    this.sdkJoinListenerAttached = false;
    this.sdkJoinListener = null;
    const game = this.gameModule;
    if (!game || !listener || typeof game.removeJoinRoomListener !== 'function') return;
    try {
      game.removeJoinRoomListener(listener);
    } catch {
      /* ignore outside CrazyGames */
    }
  }

  addJoinRoomListener(fn) {
    if (typeof fn !== 'function') return () => {};
    this.joinRoomCallbacks.add(fn);
    if (this.sdkReady) this._attachSdkJoinRoomListener();
    return () => this.removeJoinRoomListener(fn);
  }

  removeJoinRoomListener(fn = null) {
    if (fn) this.joinRoomCallbacks.delete(fn);
    else this.joinRoomCallbacks.clear();
    if (this.joinRoomCallbacks.size === 0) this._detachSdkJoinRoomListener();
  }

  _attachSdkSettingsChangeListener() {
    if (this.sdkSettingsListenerAttached || !this.sdkReady) return;
    const game = this.gameModule;
    if (!game || typeof game.addSettingsChangeListener !== 'function') return;
    this.sdkSettingsListenerAttached = true;
    try {
      game.addSettingsChangeListener(settings => {
        this.emitSettings(settings);
      });
    } catch {
      this.sdkSettingsListenerAttached = false;
    }
  }

  getGameSettings(rawSettings = null) {
    let sdkSettings = rawSettings;
    if (!sdkSettings && this.sdkReady) {
      const game = this.gameModule;
      if (game) {
        try {
          sdkSettings = game.settings || null;
        } catch {
          sdkSettings = null;
        }
      }
    }
    return {
      muteAudio: Boolean(sdkSettings?.muteAudio) || getUrlMuteAudio(),
      disableChat: Boolean(sdkSettings?.disableChat),
    };
  }

  isAudioMutedByPlatform() {
    return this.getGameSettings().muteAudio;
  }

  onSettingsChange(fn) {
    if (typeof fn !== 'function') return () => {};
    this.settingsListeners.add(fn);
    if (this.sdkReady) this._attachSdkSettingsChangeListener();
    return () => this.settingsListeners.delete(fn);
  }

  emitSettings(rawSettings = null) {
    const settings = this.getGameSettings(rawSettings);
    for (const fn of this.settingsListeners) fn(settings);
  }

  _sendLoadingStart() {
    if (this.loadingSent || !this.sdkReady) return;
    const game = this.gameModule;
    if (!game || typeof game.loadingStart !== 'function') return;
    this.loadingSent = true;
    try {
      game.loadingStart();
    } catch {
      this.loadingSent = false;
    }
  }

  loadingStart() {
    this.isLoading = true;
    if (this.sdkReady) this._sendLoadingStart();
  }

  loadingStop() {
    this.isLoading = false;
    if (this.loadingSent && this.sdkReady) {
      this.loadingSent = false;
      const game = this.gameModule;
      if (game && typeof game.loadingStop === 'function') {
        try {
          game.loadingStop();
        } catch {
          /* ignore outside CrazyGames */
        }
      }
    } else {
      this.loadingSent = false;
    }
    if (this.gameplayActive && !this.gameplaySent && this.sdkReady) {
      this._sendGameplayStart();
    }
  }

  _sendGameplayStart() {
    if (this.gameplaySent || !this.sdkReady) return;
    const game = this.gameModule;
    if (!game || typeof game.gameplayStart !== 'function') return;
    this.gameplaySent = true;
    try {
      game.gameplayStart();
    } catch {
      this.gameplaySent = false;
    }
  }

  gameplayStart() {
    this.gameplayActive = true;
    if (this.sdkReady && !this.isLoading) this._sendGameplayStart();
  }

  gameplayStop() {
    this.gameplayActive = false;
    if (!this.gameplaySent || !this.sdkReady) {
      this.gameplaySent = false;
      return;
    }
    this.gameplaySent = false;
    const game = this.gameModule;
    if (!game || typeof game.gameplayStop !== 'function') return;
    try {
      game.gameplayStop();
    } catch {
      /* ignore outside CrazyGames */
    }
  }

  _isDataDisabledError(err) {
    const code = err?.code || '';
    const msg = String(err?.message || err || '');
    return code === 'dataModuleDisabled' || /dataModuleDisabled|progress save/i.test(msg);
  }

  isDataAvailable() {
    const data = this.dataModule;
    return Boolean(data && typeof data.getItem === 'function' && typeof data.setItem === 'function');
  }

  dataGet(key) {
    if (!this.isDataAvailable()) return null;
    try {
      const value = this.dataModule.getItem(key);
      return typeof value === 'string' ? value : null;
    } catch (err) {
      if (this._isDataDisabledError(err)) this.dataDisabled = true;
      return null;
    }
  }

  dataSet(key, value) {
    if (!this.isDataAvailable()) return false;
    try {
      this.dataModule.setItem(key, String(value));
      return true;
    } catch (err) {
      if (this._isDataDisabledError(err)) this.dataDisabled = true;
      return false;
    }
  }

  dataRemove(key) {
    const data = this.dataModule;
    if (!data || typeof data.removeItem !== 'function') return false;
    try {
      data.removeItem(key);
      return true;
    } catch (err) {
      if (this._isDataDisabledError(err)) this.dataDisabled = true;
      return false;
    }
  }

  // True when launched from CrazyGames Multiplayer / Instant Multiplayer party flow.
  isInstantMultiplayer() {
    const game = this.gameModule;
    if (!game) return false;
    try {
      return game.isInstantMultiplayer === true;
    } catch {
      return false;
    }
  }

  // Reads invite room code from CrazyGames SDK v3 inviteParams/getInviteParam (only when initialized) or URL query string.
  getInviteRoomCode() {
    const game = this.gameModule;
    if (game) {
      try {
        const fromParams = game.inviteParams?.roomCode || game.inviteParams?.roomId || game.inviteParams?.room || '';
        const codeFromParams = normalizeRoomCode(fromParams);
        if (isValidRoomCode(codeFromParams)) return codeFromParams;
      } catch {
        /* ignore outside CrazyGames */
      }
      if (typeof game.getInviteParam === 'function') {
        try {
          const fromSdk = game.getInviteParam('roomCode') || game.getInviteParam('roomId') || game.getInviteParam('room') || '';
          const code = normalizeRoomCode(fromSdk);
          if (isValidRoomCode(code)) return code;
        } catch {
          /* ignore outside CrazyGames */
        }
      }
    }
    return getUrlInviteRoomCode();
  }

  buildFallbackInviteLink(roomId) {
    const code = normalizeRoomCode(roomId);
    if (typeof location === 'undefined') return `?roomCode=${code}&roomId=${code}`;
    const url = new URL(location.href);
    url.searchParams.set('roomCode', code);
    url.searchParams.set('roomId', code);
    return url.toString();
  }

  // Generates a CrazyGames SDK v3 invite link (returns source metadata so UI knows if SDK link succeeded).
  // Only caches official SDK links so a premature fallback never blocks a real SDK link after init().
  async getInviteLinkInfo(roomId) {
    const code = normalizeRoomCode(roomId);
    if (!isValidRoomCode(code)) return { url: '', source: 'invalid' };
    if (this.cachedInviteLinks.has(code)) {
      return { url: this.cachedInviteLinks.get(code), source: 'crazygames' };
    }

    const game = this.gameModule;
    if (game && typeof game.inviteLink === 'function') {
      try {
        const link = await Promise.resolve(game.inviteLink({ roomCode: code, roomId: code }));
        if (typeof link === 'string' && link.trim()) {
          const clean = link.trim();
          this.cachedInviteLinks.set(code, clean);
          return { url: clean, source: 'crazygames' };
        }
      } catch {
        /* fallback to direct URL below */
      }
    }

    return { url: this.buildFallbackInviteLink(code), source: 'fallback' };
  }

  async getInviteLink(roomId) {
    const info = await this.getInviteLinkInfo(roomId);
    return info.url;
  }

  // Keeps CrazyGames platform room state in sync so friends can join via the platform sidebar.
  // Deprecated InviteButton API is intentionally not used.
  updateRoom({ roomId, isJoinable = false, inviteParams = null } = {}) {
    const code = normalizeRoomCode(roomId);
    if (!isValidRoomCode(code) || !this.sdkReady) return false;
    const key = `${code}:${isJoinable ? '1' : '0'}`;
    if (this.lastRoomSyncKey === key) return true;

    const game = this.gameModule;
    if (!game || typeof game.updateRoom !== 'function') return false;
    this.lastRoomSyncKey = key;
    this.inPlatformRoom = true;
    try {
      swallowPromise(
        game.updateRoom({
          roomId: code,
          isJoinable: Boolean(isJoinable),
          inviteParams: inviteParams || { roomCode: code, roomId: code },
        })
      );
      return true;
    } catch {
      this.lastRoomSyncKey = '';
      this.inPlatformRoom = false;
      return false;
    }
  }

  // Notifies CrazyGames platform when leaving, finishing, or closing an active room.
  leftRoom() {
    this.lastRoomSyncKey = '';
    if (!this.inPlatformRoom) return false;
    this.inPlatformRoom = false;
    const game = this.gameModule;
    if (!this.sdkReady || !game || typeof game.leftRoom !== 'function') return false;
    try {
      swallowPromise(game.leftRoom());
      return true;
    } catch {
      return false;
    }
  }

  async refreshUser() {
    if (!this.sdkReady) return null;
    const sdk = this.sdk;
    if (!sdk?.user) return null;
    try {
      const profile = await sdk.user.getUser();
      if (!profile) {
        this.user = null;
        this.token = null;
        return null;
      }
      this.user = {
        username: sanitizeDisplayName(profile.username, 'Racer'),
        profilePictureUrl: sanitizeAvatarUrl(profile.profilePictureUrl || ''),
      };
      // Retrieve short-lived signed JWT ONLY for backend verification (never trust client profile IDs/names for auth).
      if (typeof sdk.user.getUserToken === 'function') {
        try {
          this.token = await sdk.user.getUserToken();
        } catch {
          this.token = null;
        }
      }
      return this.user;
    } catch {
      this.user = null;
      this.token = null;
      return null;
    }
  }

  getAuthEndpoint() {
    const raw = String(import.meta.env?.VITE_CRAZYGAMES_AUTH_URL || '').trim();
    if (!raw) return '';
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'https:') return parsed.toString();
      if (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
        return parsed.toString();
      }
      return '';
    } catch {
      return '';
    }
  }

  // Calls an external trusted auth backend (if configured via VITE_CRAZYGAMES_AUTH_URL)
  // sending ONLY the signed CrazyGames JWT so the server can verify signature/exp/gameId
  // and return a signed Firebase custom token.
  async exchangeTokenForFirebaseCustomToken() {
    const endpoint = this.getAuthEndpoint();
    if (!endpoint || !this.token) return null;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ crazyGamesToken: this.token }),
    });
    if (!res.ok) {
      throw new Error(`CrazyGames token verification failed (${res.status}).`);
    }
    const data = await res.json();
    if (!data || typeof data.customToken !== 'string' || !data.customToken) {
      throw new Error('Auth backend did not return a custom token.');
    }
    return {
      customToken: data.customToken,
      verifiedUser: data.user || null,
    };
  }

  getState() {
    return {
      initialized: this.initialized,
      sdkReady: this.sdkReady,
      onCrazyGames: this.onCrazyGames,
      signedIn: Boolean(this.user),
      user: this.user,
      hasToken: Boolean(this.token),
      authEndpointConfigured: Boolean(this.getAuthEndpoint()),
      isInstantMultiplayer: this.sdkReady ? this.isInstantMultiplayer() : false,
      inviteRoomCode: this.sdkReady ? this.getInviteRoomCode() : getUrlInviteRoomCode(),
      muteAudio: this.isAudioMutedByPlatform(),
      dataAvailable: this.isDataAvailable(),
    };
  }

  onChange(fn) {
    this.authListeners.add(fn);
    return () => this.authListeners.delete(fn);
  }

  emit() {
    const state = this.getState();
    for (const fn of this.authListeners) fn(state);
  }
}

export const crazyGames = new CrazyGamesBridge();
