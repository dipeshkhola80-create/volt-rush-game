// Pure, testable Smart Horn & AI Traffic Clearing logic for VOLT RUSH.
// Decoupled from Three.js, DOM, Web Audio, and Firebase so it runs directly under node:test.

export const HORN_CONFIG = Object.freeze({
  maxDurationSec: Infinity,   // blow continuously for as long as held
  cooldownSec: 0,             // allow immediate repeat/double-honks on release
  sustainPulseSec: 1.4,       // re-notify traffic ahead while holding horn continuously
  detectionRange: 105,        // forward detection range (m)
  minAheadDist: 2.0,          // ignore vehicles already beside/behind bumper
  fovHalfAngleDeg: 32,        // forward detection cone half-angle
  maxLateralCone: 7.2,        // max lateral offset (m) inside road width
  maxReactingCars: 4,         // cap simultaneous reactions per horn press
  carCooldownSec: 6.5,        // per-AI cooldown before reacting again
  indicatorLeadSec: 0.48,     // blink indicator before lateral movement begins
  yieldSlowDurationSec: 1.8,  // brief gentle slow-down when no safe lane exists
  flashPulses: Object.freeze([
    Object.freeze({ start: 0.0, end: 0.11 }),
    Object.freeze({ start: 0.21, end: 0.34 }),
  ]),
});

const HEAVY_TYPES = new Set(['truck', 'semi', 'boxtruck', 'bus']);

const PROFILES = Object.freeze({
  light: Object.freeze({ category: 'car', baseDelay: 0.22, latSpeed: 2.25, yieldFactor: 0.92, extraGap: 0 }),
  medium: Object.freeze({ category: 'suv', baseDelay: 0.40, latSpeed: 1.75, yieldFactor: 0.90, extraGap: 2 }),
  bus: Object.freeze({ category: 'bus', baseDelay: 0.62, latSpeed: 1.15, yieldFactor: 0.88, extraGap: 6 }),
  heavy: Object.freeze({ category: 'truck', baseDelay: 0.78, latSpeed: 0.98, yieldFactor: 0.86, extraGap: 8 }),
});

export function getVehicleReactionProfile(type) {
  if (type === 'bus') return PROFILES.bus;
  if (type === 'truck' || type === 'semi' || type === 'boxtruck') return PROFILES.heavy;
  if (type === 'suv' || type === 'crossover' || type === 'minivan' || type === 'van' || type === 'pickup') {
    return PROFILES.medium;
  }
  return PROFILES.light;
}

export function isHeavyVehicle(type) {
  return HEAVY_TYPES.has(type);
}

// Two quick crisp headlight flash pulses synchronized with the horn press.
export function computeHeadlightFlash(elapsedSec) {
  if (!Number.isFinite(elapsedSec) || elapsedSec < 0) return 0;
  for (const p of HORN_CONFIG.flashPulses) {
    if (elapsedSec >= p.start && elapsedSec <= p.end) {
      const span = p.end - p.start;
      const u = (elapsedSec - p.start) / span;
      // Smooth sharp ramp up/down without harsh single-frame step
      return u < 0.2 ? u / 0.2 : u > 0.75 ? (1 - u) / 0.25 : 1;
    }
  }
  return 0;
}

export function flashSequenceDuration() {
  const last = HORN_CONFIG.flashPulses[HORN_CONFIG.flashPulses.length - 1];
  return last ? last.end : 0;
}

// Checks whether an AI car sits inside the player's forward horn detection cone.
// Player convention in VOLT RUSH: player at z=0, cars ahead have negative z (so distAhead = -car.z).
export function evaluateHornCandidate(origin, car, cfg = HORN_CONFIG) {
  if (!car || !car.active || car.dir !== 1) return null;
  if (car.lane !== car.tgt) return null; // already changing lanes
  if ((car.hornCool || 0) > 0 || (car.hornDelay || -1) >= 0 || (car.hornSignalTimer || 0) > 0) return null;

  const originZ = origin.z || 0;
  const distAhead = originZ - car.z;
  if (distAhead < cfg.minAheadDist || distAhead > cfg.detectionRange) return null;

  const dx = car.x - origin.x;
  if (Math.abs(dx) > cfg.maxLateralCone) return null;

  const angleRad = Math.abs(Math.atan2(dx, distAhead));
  const maxRad = (cfg.fovHalfAngleDeg * Math.PI) / 180;
  if (angleRad > maxRad) return null;

  const relSpeed = (origin.speed || 0) - (car.speed || 0);
  // Ignore vehicles pulling far away faster than the player unless already very close
  if (distAhead > 38 && relSpeed < -8) return null;

  // Lower score = higher priority (nearest directly ahead first)
  const score = distAhead + Math.abs(dx) * 8.5 - Math.max(0, relSpeed) * 0.35;
  return { distAhead, lateralOffset: dx, angleDeg: (angleRad * 180) / Math.PI, relSpeed, score };
}

export function rankHornCandidates(origin, cars, cfg = HORN_CONFIG) {
  const found = [];
  for (const car of cars) {
    const info = evaluateHornCandidate(origin, car, cfg);
    if (info) found.push({ car, info });
  }
  found.sort((a, b) => a.info.score - b.info.score);
  return found.slice(0, cfg.maxReactingCars);
}

// Natural staggered delay: light cars react quickly; farther cars & heavy vehicles react later.
export function computeReactionDelay(type, distAhead, rankIndex = 0) {
  const profile = getVehicleReactionProfile(type);
  const distDelay = Math.max(0, distAhead) * 0.0085;
  const stagger = Math.max(0, rankIndex) * 0.12;
  return Number((profile.baseDelay + distDelay + stagger).toFixed(3));
}

// Picks a safe adjacent same-direction lane for yielding, or null if blocked.
// Never puts a car into oncoming lanes or outside road bounds.
export function chooseSafeYieldLane(car, origin, allCars, sameLanes, isBlockedFn, extraObstacles = []) {
  if (!car || !Array.isArray(sameLanes) || sameLanes.length < 2) return null;
  const candidates = sameLanes.filter(l => l !== car.lane && Math.abs(l - car.lane) === 1);
  if (candidates.length === 0) return null;

  // Prefer moving away from the honking player's lateral position (clear the player's path first).
  const awaySign = car.x >= origin.x ? 1 : -1;
  candidates.sort((a, b) => {
    const da = (a - car.lane) * awaySign;
    const db = (b - car.lane) * awaySign;
    return db - da;
  });

  const profile = getVehicleReactionProfile(car.type);
  for (const nl of candidates) {
    const blockedByTraffic = allCars.some(
      o => o && o.active && o !== car && o.dir === car.dir && isBlockedFn(car, nl, o, profile.extraGap)
    );
    if (blockedByTraffic) continue;
    if (isBlockedFn(car, nl, origin, profile.extraGap)) continue;
    const blockedByRemote = extraObstacles.some(obs => obs && isBlockedFn(car, nl, obs, profile.extraGap));
    if (blockedByRemote) continue;
    return nl;
  }
  return null;
}

// Press-and-hold horn controller: blows strictly for as long as held (unless a finite maxDurationSec override is set),
// with optional sustain pulse callback so newly approached traffic also yields during long horn blasts.
export class HornController {
  constructor(cfg = HORN_CONFIG) {
    this.cfg = cfg;
    this.pressed = false;
    this.active = false;
    this.holdTime = 0;
    this.pulseTimer = 0;
    this.cooldown = 0;
    this.flashTime = -1;
    this.seq = 0;
    this.onStart = null;
    this.onPulse = null;
    this.onStop = null;
  }

  press() {
    this.pressed = true;
    if (this.active || this.cooldown > 0) return false;
    this.active = true;
    this.holdTime = 0;
    this.pulseTimer = 0;
    this.flashTime = 0;
    this.seq = (this.seq + 1) % 1000000;
    if (this.onStart) this.onStart(this.seq);
    return true;
  }

  release() {
    this.pressed = false;
    if (!this.active) return false;
    this.active = false;
    this.pulseTimer = 0;
    this.cooldown = this.cfg.cooldownSec || 0;
    if (this.onStop) this.onStop();
    return true;
  }

  reset() {
    const wasActive = this.active;
    this.pressed = false;
    this.active = false;
    this.holdTime = 0;
    this.pulseTimer = 0;
    this.cooldown = 0;
    this.flashTime = -1;
    if (wasActive && this.onStop) this.onStop();
  }

  update(dt) {
    if (this.cooldown > 0) {
      this.cooldown = Math.max(0, this.cooldown - dt);
    }
    if (this.active) {
      this.holdTime += dt;
      if (Number.isFinite(this.cfg.maxDurationSec) && this.holdTime >= this.cfg.maxDurationSec) {
        this.active = false;
        this.pulseTimer = 0;
        this.cooldown = this.cfg.cooldownSec || 0;
        if (this.onStop) this.onStop();
      } else if (this.cfg.sustainPulseSec > 0 && this.onPulse) {
        this.pulseTimer += dt;
        if (this.pulseTimer >= this.cfg.sustainPulseSec) {
          this.pulseTimer -= this.cfg.sustainPulseSec;
          this.onPulse(this.seq);
        }
      }
    }
    let flash = 0;
    if (this.flashTime >= 0) {
      this.flashTime += dt;
      flash = computeHeadlightFlash(this.flashTime);
      if (this.flashTime > flashSequenceDuration() + 0.02) {
        this.flashTime = -1;
      }
    }
    return { active: this.active, flash, cooldown: this.cooldown };
  }
}
