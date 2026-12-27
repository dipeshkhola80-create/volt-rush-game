// Official CrazyGames SDK v3 User module integration.
// Safely degrades to guest play outside CrazyGames, when offline, or when a player is not signed in.
// Never automatically opens any login popup.

import { sanitizeDisplayName, sanitizeAvatarUrl } from './mp-logic.js';

export class CrazyGamesBridge {
  constructor() {
    this.initialized = false;
    this.onCrazyGames = false;
    this.user = null;       // { username, profilePictureUrl } from SDK display only (never trusted for auth identity)
    this.token = null;      // signed CrazyGames JWT from SDK.user.getUserToken()
    this.authListeners = new Set();
  }

  get sdk() {
    return typeof window !== 'undefined' ? window.CrazyGames?.SDK || null : null;
  }

  async init() {
    if (this.initialized) return this.getState();
    this.initialized = true;
    const sdk = this.sdk;
    if (!sdk || typeof sdk.init !== 'function') {
      this.onCrazyGames = false;
      return this.getState();
    }

    try {
      await sdk.init();
      const env = sdk.environment || '';
      // SDK reports 'local', 'crazygames', or 'disabled'
      this.onCrazyGames = env === 'crazygames';
      if (sdk.user?.isUserAccountAvailable) {
        await this.refreshUser();
        if (typeof sdk.user.addAuthListener === 'function') {
          sdk.user.addAuthListener(() => {
            this.refreshUser().then(() => this.emit());
          });
        }
      }
    } catch {
      this.onCrazyGames = false;
      this.user = null;
      this.token = null;
    }
    return this.getState();
  }

  async refreshUser() {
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
      onCrazyGames: this.onCrazyGames,
      signedIn: Boolean(this.user),
      user: this.user,
      hasToken: Boolean(this.token),
      authEndpointConfigured: Boolean(this.getAuthEndpoint()),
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
