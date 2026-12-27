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
    const fromUrl = params.get('roomId') || params.get('room') || '';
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
    this.sdkSettingsListenerAttached = false;
    this.activeInviteRoomId = '';
    this.cachedInviteLinks = new Map();
    this.lastRoomSyncKey = '';
  }

  get sdk() {
    return typeof window !== 'undefined' ? window.CrazyGames?.SDK || null : null;
  }

  get gameModule() {
    return this.sdkReady ? this.sdk?.game || null : null;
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
    const game = this.gameModule;
    if (!game || typeof game.addJoinRoomListener !== 'function') return;
    this.sdkJoinListenerAttached = true;
    try {
      game.addJoinRoomListener(inviteParams => {
        const rawCode = inviteParams?.roomId || inviteParams?.room || '';
        const code = normalizeRoomCode(rawCode);
        if (!isValidRoomCode(code)) return;
        for (const fn of this.joinRoomCallbacks) fn(code, inviteParams);
      });
    } catch {
      this.sdkJoinListenerAttached = false;
    }
  }

  addJoinRoomListener(fn) {
    if (typeof fn !== 'function') return () => {};
    this.joinRoomCallbacks.add(fn);
    if (this.sdkReady) this._attachSdkJoinRoomListener();
    return () => this.joinRoomCallbacks.delete(fn);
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

  // Reads invite room code from CrazyGames SDK invite params (only when initialized) or URL query string.
  getInviteRoomCode() {
    const game = this.gameModule;
    if (game && typeof game.getInviteParam === 'function') {
      try {
        const fromSdk = game.getInviteParam('roomId') || game.getInviteParam('room') || '';
        const code = normalizeRoomCode(fromSdk);
        if (isValidRoomCode(code)) return code;
      } catch {
        /* ignore outside CrazyGames */
      }
    }
    return getUrlInviteRoomCode();
  }

  buildFallbackInviteLink(roomId) {
    const code = normalizeRoomCode(roomId);
    if (typeof location === 'undefined') return `?roomId=${code}`;
    const url = new URL(location.href);
    url.searchParams.set('roomId', code);
    url.searchParams.set('room', code);
    return url.toString();
  }

  // Generates a CrazyGames SDK v3 invite link (falls back cleanly to URL link outside CrazyGames).
  async getInviteLink(roomId) {
    const code = normalizeRoomCode(roomId);
    if (!isValidRoomCode(code)) return '';
    if (this.cachedInviteLinks.has(code)) {
      return this.cachedInviteLinks.get(code);
    }

    const game = this.gameModule;
    if (game && typeof game.inviteLink === 'function') {
      try {
        const link = await Promise.resolve(game.inviteLink({ roomId: code }));
        if (typeof link === 'string' && link.trim()) {
          this.cachedInviteLinks.set(code, link.trim());
          return link.trim();
        }
      } catch {
        /* fallback to URL link below */
      }
    }

    const fallback = this.buildFallbackInviteLink(code);
    this.cachedInviteLinks.set(code, fallback);
    return fallback;
  }

  // Shows the official CrazyGames invite button inside the platform UI while in a joinable lobby.
  showInviteButton(roomId) {
    const code = normalizeRoomCode(roomId);
    if (!isValidRoomCode(code) || !this.sdkReady) return;
    if (this.activeInviteRoomId === code) return;
    const game = this.gameModule;
    if (!game || typeof game.showInviteButton !== 'function') return;
    this.activeInviteRoomId = code;
    try {
      const result = game.showInviteButton({ roomId: code });
      if (result && typeof result.then === 'function') {
        result
          .then(link => {
            if (typeof link === 'string' && link.trim()) {
              this.cachedInviteLinks.set(code, link.trim());
            }
          })
          .catch(() => {});
      }
    } catch {
      this.activeInviteRoomId = '';
    }
  }

  // Hides the CrazyGames invite button when room is full, race starts, or player leaves.
  hideInviteButton() {
    if (!this.activeInviteRoomId) return;
    this.activeInviteRoomId = '';
    const game = this.gameModule;
    if (!game || typeof game.hideInviteButton !== 'function') return;
    try {
      swallowPromise(game.hideInviteButton());
    } catch {
      /* ignore when SDK unavailable */
    }
  }

  // Keeps CrazyGames platform room state in sync so friends can join via the platform sidebar.
  updateRoom({ roomId, isJoinable = false, inviteParams = null } = {}) {
    const code = normalizeRoomCode(roomId);
    if (!isValidRoomCode(code) || !this.sdkReady) return;
    const key = `${code}:${isJoinable ? '1' : '0'}`;
    if (this.lastRoomSyncKey === key) return;
    this.lastRoomSyncKey = key;

    const game = this.gameModule;
    if (!game || typeof game.updateRoom !== 'function') return;
    try {
      swallowPromise(
        game.updateRoom({
          roomId: code,
          isJoinable: Boolean(isJoinable),
          inviteParams: inviteParams || { roomId: code },
        })
      );
    } catch {
      /* ignore when SDK unavailable */
    }
  }

  // Notifies CrazyGames platform when leaving/closing a room and hides the invite button.
  leftRoom() {
    this.hideInviteButton();
    this.lastRoomSyncKey = '';
    const game = this.gameModule;
    if (!game || typeof game.leftRoom !== 'function') return;
    try {
      swallowPromise(game.leftRoom());
    } catch {
      /* ignore when SDK unavailable */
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
