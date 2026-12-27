// Lightweight gameplay event tracking for VOLT RUSH.
// Sends race_start, crash (with rounded distance), and restart via Playgama Bridge analytics.send.
import { playgama } from './playgama.js';

const MAX_BUFFER = 100;
const _events = [];

function sanitizeParams(params) {
  const out = {};
  if (!params || typeof params !== 'object') return out;
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    if (typeof value === 'number') {
      out[key] = Number.isFinite(value) ? value : 0;
    } else if (typeof value === 'string' || typeof value === 'boolean' || value === null) {
      out[key] = value;
    }
  }
  return out;
}

export function trackEvent(event, params = {}, sink = null) {
  const name = String(event || '').trim().toLowerCase();
  if (!name) return null;

  const clean = sanitizeParams(params);
  const entry = {
    event: name,
    ...clean,
    ts: Date.now(),
  };

  _events.push(entry);
  if (_events.length > MAX_BUFFER) {
    _events.shift();
  }

  // Forward to Playgama Bridge analytics.send(name, data) when available.
  if (sink && typeof sink.bridge?.analytics?.send === 'function') {
    const bridgeData = {};
    for (const [k, v] of Object.entries(clean)) {
      if (v !== null && v !== undefined) bridgeData[k] = v;
    }
    try {
      sink.bridge.analytics.send(name, bridgeData);
    } catch { /* ignore external analytics errors */ }
  } else {
    playgama.sendAnalytics(name, clean);
  }

  const targetWindow = sink || (typeof window !== 'undefined' ? window : null);
  if (targetWindow) {
    try {
      if (typeof targetWindow.gtag === 'function') {
        targetWindow.gtag('event', name, clean);
      }
    } catch { /* ignore external analytics errors */ }

    try {
      if (Array.isArray(targetWindow.dataLayer)) {
        targetWindow.dataLayer.push({ event: name, ...clean });
      }
    } catch { /* ignore external analytics errors */ }

    try {
      if (typeof targetWindow.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        targetWindow.dispatchEvent(new CustomEvent('volt-rush:track', { detail: entry }));
      }
    } catch { /* ignore non-DOM environments */ }
  }

  if (typeof console !== 'undefined' && typeof console.info === 'function') {
    console.info('[Track]', name, clean);
  }

  return entry;
}

export function trackRaceStart({ mode = 'highway', levelIndex = null, carId = null, transmission = 'auto' } = {}, sink = null) {
  return trackEvent('race_start', {
    mode,
    levelIndex,
    carId,
    transmission,
  }, sink);
}

export function trackCrash({ distance = 0, mode = 'highway', levelIndex = null, cause = 'traffic' } = {}, sink = null) {
  return trackEvent('crash', {
    distance: Math.max(0, Math.round(Number(distance) || 0)),
    mode,
    levelIndex,
    cause,
  }, sink);
}

export function trackRestart({ mode = 'highway', levelIndex = null, from = 'result' } = {}, sink = null) {
  return trackEvent('restart', {
    mode,
    levelIndex,
    from,
  }, sink);
}

export function getTrackedEvents() {
  return _events.slice();
}

export function clearTrackedEvents() {
  _events.length = 0;
}
