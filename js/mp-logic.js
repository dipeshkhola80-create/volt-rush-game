// Pure, testable multiplayer helpers for VOLT RUSH online rooms.
// Kept decoupled from Three.js and Firebase so they can run directly under node:test.

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // unambiguous chars
export const ROOM_CODE_RE = /^[A-Z0-9]{6}$/;
export const MP_DISTANCES = [1000, 2000, 3000, 5000];
export const MP_WEATHERS = ['Clear', 'Sunset', 'Night', 'Rain', 'Fog'];
export const MP_MODES = ['race', 'free'];
export const MP_CAR_COLORS = [
  0x00b8ff, // volt cyan
  0xff3355, // crimson
  0xffb800, // solar gold
  0x22d97b, // emerald
  0xb266ff, // violet
  0xff6a2a, // hyper orange
];
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const SYNC_INTERVAL_MS = 350;      // ~2.85 updates/sec keeps Firestore quota low while dead-reckoning smooths 60fps
export const STALE_PLAYER_MS = 15000;     // hide remote cars that haven't updated in 15s

const clamp = (v, a, b) => Math.min(b, Math.max(a, Number.isFinite(v) ? v : a));

export function clampLobbySize(raw) {
  return Math.round(clamp(Number(raw), MIN_PLAYERS, MAX_PLAYERS));
}

export function normalizeRoomCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function isValidRoomCode(code) {
  return ROOM_CODE_RE.test(normalizeRoomCode(code));
}

export function generateRoomCode(rng = Math.random) {
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += ROOM_CODE_ALPHABET[Math.floor(rng() * ROOM_CODE_ALPHABET.length)];
  }
  return out;
}

export function generateGuestName(rng = Math.random) {
  const num = 1000 + Math.floor(rng() * 9000);
  return `Guest-${num}`;
}

export function sanitizeDisplayName(raw, fallback = 'Racer') {
  const cleaned = String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32);
  return cleaned.length > 0 ? cleaned : fallback;
}

// Strictly allow empty string or valid HTTPS URLs (blocks javascript:, data:, http:).
export function sanitizeAvatarUrl(raw) {
  const str = String(raw || '').trim();
  if (!str || str.length > 500) return '';
  try {
    const parsed = new URL(str);
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export function pickCarColor(index = 0) {
  const i = Math.abs(Math.floor(index)) % MP_CAR_COLORS.length;
  return MP_CAR_COLORS[i];
}

export function sanitizeToken(raw, fallback = '', maxLen = 24) {
  const s = String(raw || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, maxLen);
  return s || fallback;
}

export function clampAppearance(raw) {
  return {
    carId: sanitizeToken(raw?.carId, 'maruti-baleno', 24),
    paintId: sanitizeToken(raw?.paintId, 'volt-cyan', 24),
    finishId: sanitizeToken(raw?.finishId, 'metallic', 20),
    wheelId: sanitizeToken(raw?.wheelId, 'sport-5', 20),
    spoilerId: sanitizeToken(raw?.spoilerId, 'lip', 20),
    bodyKitId: sanitizeToken(raw?.bodyKitId, 'stock', 20),
    tintId: sanitizeToken(raw?.tintId, 'light', 20),
  };
}

// Clamps outgoing telemetry strictly inside firebase-blueprint.json bounds.
export function clampTelemetry(state) {
  return {
    x: Number(clamp(state.x, -8, 8).toFixed(3)),
    latV: Number(clamp(state.latV, -30, 30).toFixed(3)),
    distance: Number(clamp(state.distance, -100, 100000).toFixed(2)),
    speed: Number(clamp(state.speed, -20, 120).toFixed(2)),
    steer: Number(clamp(state.steer, -1, 1).toFixed(3)),
    brake: Number(clamp(state.brake, 0, 1).toFixed(3)),
    finished: Boolean(state.finished),
    finishTimeMs: Math.round(clamp(state.finishTimeMs || 0, 0, 3600000)),
    hornSeq: Math.round(clamp(state.hornSeq || 0, 0, 1000000)),
    hornMs: Math.round(clamp(state.hornMs || 0, 0, 2000)),
  };
}

// Returns predicted remote player pose relative to local player (local car sits at world z = 0; ahead = negative z).
export function predictRemotePose(remote, localDistance, ageSec = 0) {
  const safeAge = clamp(ageSec, 0, 2.5);
  const speed = clamp(remote.speed, -20, 120);
  const predDistance = clamp(remote.distance, -100, 100000) + (remote.finished ? 0 : speed * safeAge);
  const relZ = localDistance - predDistance; // negative = remote car is ahead of us
  const relDist = predDistance - localDistance; // positive = remote car is ahead of us
  return {
    x: clamp(remote.x, -8, 8),
    z: relZ,
    distance: predDistance,
    relDist,
    speed,
    latV: clamp(remote.latV, -30, 30),
    steer: clamp(remote.steer, -1, 1),
    brake: clamp(remote.brake, 0, 1),
  };
}

// Sorts racers: finishers first by fastest finishTimeMs, then active racers by furthest distance.
export function computeStandings(players) {
  const list = Array.isArray(players) ? [...players] : [];
  list.sort((a, b) => {
    const aFin = Boolean(a.finished) && a.finishTimeMs > 0;
    const bFin = Boolean(b.finished) && b.finishTimeMs > 0;
    if (aFin && bFin) return a.finishTimeMs - b.finishTimeMs;
    if (aFin) return -1;
    if (bFin) return 1;
    return (b.distance || 0) - (a.distance || 0);
  });
  return list.map((p, idx) => ({ ...p, rank: idx + 1 }));
}

export function formatOrdinal(n) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}TH`;
  const mod10 = n % 10;
  if (mod10 === 1) return `${n}ST`;
  if (mod10 === 2) return `${n}ND`;
  if (mod10 === 3) return `${n}RD`;
  return `${n}TH`;
}

export function formatRaceTime(ms) {
  const totalSec = Math.max(0, ms) / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const tenths = Math.floor((totalSec - Math.floor(totalSec)) * 10);
  return `${mins}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function shouldSendSync(prev, next, nowMs, lastSentMs, minIntervalMs = SYNC_INTERVAL_MS) {
  if (!prev) return true;
  if (prev.finished !== next.finished) return true;
  if ((prev.hornSeq ?? 0) !== (next.hornSeq ?? 0)) return true;
  if (nowMs - lastSentMs < minIntervalMs) return false;
  return (
    Math.abs((next.x ?? 0) - (prev.x ?? 0)) > 0.04 ||
    Math.abs((next.distance ?? 0) - (prev.distance ?? 0)) > 0.4 ||
    Math.abs((next.speed ?? 0) - (prev.speed ?? 0)) > 0.25 ||
    Math.abs((next.brake ?? 0) - (prev.brake ?? 0)) > 0.1
  );
}
