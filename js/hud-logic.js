// Pure cockpit HUD formatting and shift-guidance helpers.
// Decoupled from DOM/Three.js so it can be unit-tested with node:test.

export function formatGearBadge(tx) {
  if (!tx) return 'S1';
  if (tx.gearLock === 'P') return 'P';
  if (tx.gear < 0) return 'R';
  if (tx.gear === 0) return 'N';
  const prefix = tx.mode === 'manual' ? 'M' : 'S';
  return `${prefix}${tx.gear}`;
}

export function getShiftPrompt(tx, spec, speedMs = 0) {
  if (!tx || !spec || tx.mode !== 'manual') return null;
  if (tx.gear <= 0) return null;
  const redline = spec.redline || 7000;
  const upThreshold = redline * 0.86;
  const downThreshold = 2100;
  if (tx.gear < 6 && (tx.rpm >= upThreshold || tx.limiter)) {
    return 'up';
  }
  if (tx.gear > 1 && Math.abs(speedMs) > 4 && tx.rpm <= downThreshold) {
    return 'down';
  }
  return null;
}

export function rpmPercent(tx, spec) {
  if (!tx || !spec) return 0;
  const maxRpm = Math.max(8000, Math.ceil(((spec.redline || 7000) + 600) / 1000) * 1000);
  return Math.max(0, Math.min(100, Math.round((tx.rpm / maxRpm) * 100)));
}
