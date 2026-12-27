// Pure Stage 2 Open City map geometry, collision math, parking evaluation, and challenge definitions.
// Shared identically by the 3D renderer (city-world.js) and driving physics (city-mode.js).
// Zero DOM / Three.js imports so it runs directly under node:test.
import { playgama } from './playgama.js';

export const CITY_ROADS = [-90, -30, 30, 90];
export const CITY_ROAD_W = 14;
export const CITY_BOUND = 104;
export const CITY_STAGE_UNLOCK_LEVEL_INDEX = 9; // Level 10 (0-indexed 9) of Stage 1 Highway
export const CITY_STORAGE_KEY = 'volt-rush-city-v1';

// Every solid city structure (building or park fountain) as an axis-aligned box collider
// { id, x, z, hw, hd, h, style, sign?, kind }
export const CITY_STRUCTURES = [
  // NW Block (-60, -60)
  { id: 'nw-1', x: -69, z: -69, hw: 8.5, hd: 8.5, h: 24, style: 0, sign: 'HOTEL', kind: 'building' },
  { id: 'nw-2', x: -50, z: -69, hw: 8.0, hd: 8.0, h: 17, style: 1, sign: 'CAFE', kind: 'building' },
  { id: 'nw-3', x: -60, z: -50, hw: 17.5, hd: 7.5, h: 14, style: 2, sign: 'BAKERY', kind: 'building' },

  // North Market Block (0, -60)
  { id: 'nm-1', x: -9, z: -68, hw: 8.5, hd: 8.5, h: 18, style: 1, sign: 'MARKET', kind: 'building' },
  { id: 'nm-2', x: 10, z: -68, hw: 8.0, hd: 8.0, h: 22, style: 3, sign: 'PHARMACY', kind: 'building' },
  { id: 'nm-3', x: 0, z: -49, hw: 16.5, hd: 6.5, h: 12, style: 0, sign: 'RESTAURANT', kind: 'building' },

  // NE Block (+60, -60) = GRAND PARKING PLAZA (open lot! Perimeter guardrails on N/E edge, static parked cars inside)
  { id: 'pk-office', x: 74, z: -74, hw: 5.0, hd: 5.0, h: 11, style: 3, sign: 'PARKING', kind: 'building' },

  // Westside Block (-60, 0)
  { id: 'ws-1', x: -68, z: -9, hw: 8.5, hd: 8.5, h: 28, style: 3, sign: 'METRO', kind: 'building' },
  { id: 'ws-2', x: -50, z: -9, hw: 7.5, hd: 8.5, h: 20, style: 2, kind: 'building' },
  { id: 'ws-3', x: -60, z: 10, hw: 17.0, hd: 8.0, h: 16, style: 1, sign: 'BAR', kind: 'building' },

  // Central Park Block (0, 0) = Open park with fountain centerpiece
  { id: 'park-fountain', x: 0, z: 0, hw: 4.5, hd: 4.5, h: 3.2, style: 2, kind: 'fountain' },

  // Eastside Commercial Block (+60, 0)
  { id: 'es-1', x: 50, z: -9, hw: 7.8, hd: 8.5, h: 19, style: 0, sign: 'GARAGE', kind: 'building' },
  { id: 'es-2', x: 69, z: -9, hw: 8.5, hd: 8.5, h: 26, style: 3, kind: 'building' },
  { id: 'es-3', x: 60, z: 10, hw: 17.0, hd: 8.0, h: 15, style: 1, sign: 'RESTAURANT', kind: 'building' },

  // SW Block (-60, +60)
  { id: 'sw-1', x: -60, z: 50, hw: 17.0, hd: 7.5, h: 21, style: 0, sign: 'MARKET', kind: 'building' },
  { id: 'sw-2', x: -68, z: 69, hw: 8.5, hd: 8.0, h: 25, style: 2, kind: 'building' },
  { id: 'sw-3', x: -49, z: 69, hw: 8.0, hd: 8.0, h: 16, style: 1, sign: 'CAFE', kind: 'building' },

  // Downtown South Block (0, +60)
  { id: 'ds-1', x: -10, z: 50, hw: 7.8, hd: 7.2, h: 22, style: 3, sign: 'HOTEL', kind: 'building' },
  { id: 'ds-2', x: 10, z: 50, hw: 7.8, hd: 7.2, h: 19, style: 0, sign: 'BAR', kind: 'building' },
  { id: 'ds-3', x: 0, z: 69, hw: 17.0, hd: 8.0, h: 29, style: 2, kind: 'building' },

  // SE Block (+60, +60)
  { id: 'se-1', x: 60, z: 50, hw: 17.0, hd: 7.5, h: 18, style: 1, sign: 'GARAGE', kind: 'building' },
  { id: 'se-2', x: 50, z: 69, hw: 8.0, hd: 8.0, h: 31, style: 3, kind: 'building' },
  { id: 'se-3', x: 69, z: 69, hw: 8.5, hd: 8.0, h: 23, style: 0, sign: 'PHARMACY', kind: 'building' },
];

// Static parked cars inside the Grand Parking Plaza (+60, -60) and along a few curb bays
export const PARKED_CARS = [
  { x: 46, z: -72, yaw: 0, color: 0xc93b3b },
  { x: 52, z: -72, yaw: 0, color: 0xe8edf2 },
  // x: 58, z: -72 is reserved for Challenge 5 parking bay!
  { x: 64, z: -72, yaw: 0, color: 0x2f63a8 },
  { x: 46, z: -48, yaw: Math.PI, color: 0x2a2f38 },
  { x: 52, z: -48, yaw: Math.PI, color: 0xd99b26 },
  { x: 64, z: -48, yaw: Math.PI, color: 0x22784f },
  { x: 70, z: -48, yaw: Math.PI, color: 0x6f7a8a },
  // Street-side parked cars near Downtown South
  { x: -16, z: 33.5, yaw: Math.PI / 2, color: 0xe8edf2 },
  { x: 16, z: 33.5, yaw: Math.PI / 2, color: 0x992a36 },
  // Near Market
  { x: -26.5, z: -56, yaw: 0, color: 0x3b608c },
];

// Solid colliders combining structures + parked cars
export function getAllCityColliders() {
  const out = CITY_STRUCTURES.map(s => ({ x: s.x, z: s.z, hw: s.hw, hd: s.hd }));
  for (const p of PARKED_CARS) {
    const turned = Math.abs(Math.sin(p.yaw)) > 0.5;
    out.push({ x: p.x, z: p.z, hw: turned ? 2.2 : 1.05, hd: turned ? 1.05 : 2.2 });
  }
  return out;
}

export const CITY_CHALLENGES = [
  {
    id: 'downtown-park',
    name: 'Downtown Parallel Park',
    type: 'parking',
    goal: 'Pull into the glowing bay by the Hotel and stop inside the lines.',
    rewardVC: 650,
    timeLimit: 75,
    spawn: { x: -30, z: 54, yaw: 0 }, // heading north (-Z) toward intersection z=+30
    zone: { x: 0, z: 33.5, w: 6.2, d: 3.6, yaw: Math.PI / 2, posTol: 1.5, angleTol: 0.45, holdSec: 1.2 },
    weather: 'Clear',
  },
  {
    id: 'checkpoint-rush',
    name: 'City Checkpoint Rush',
    type: 'checkpoints',
    goal: 'Pass all 6 glowing gates across the avenues before time runs out.',
    rewardVC: 800,
    timeLimit: 68,
    spawn: { x: -30, z: 30, yaw: 0 },
    checkpoints: [
      { x: -30, z: -12, r: 6.8 },
      { x: -10, z: -30, r: 6.8 },
      { x: 30, z: -10, r: 6.8 },
      { x: 30, z: 30, r: 6.8 },
      { x: 0, z: 30, r: 6.8 },
      { x: -30, z: 30, r: 6.8 },
    ],
    weather: 'Clear',
  },
  {
    id: 'plaza-reverse-park',
    name: 'Grand Garage Bay',
    type: 'parking',
    goal: 'Enter the NE Parking Plaza and park neatly between the sedans.',
    rewardVC: 950,
    timeLimit: 80,
    spawn: { x: 30, z: -26, yaw: 0 },
    zone: { x: 58, z: -72, w: 3.8, d: 6.2, yaw: 0, posTol: 1.35, angleTol: 0.4, holdSec: 1.2 },
    weather: 'Clear',
  },
  {
    id: 'park-slalom',
    name: 'Central Park Slalom',
    type: 'checkpoints',
    goal: 'Loop around Central Park hitting all 5 gates in under 52 seconds.',
    rewardVC: 900,
    timeLimit: 52,
    spawn: { x: 0, z: 30, yaw: -Math.PI / 2 },
    checkpoints: [
      { x: 30, z: 20, r: 6.8 },
      { x: 30, z: -24, r: 6.8 },
      { x: -24, z: -30, r: 6.8 },
      { x: -30, z: 24, r: 6.8 },
      { x: 0, z: 30, r: 6.8 },
    ],
    weather: 'Sunset',
  },
  {
    id: 'market-drop-park',
    name: 'Market Curb Drop-Off',
    type: 'parking',
    goal: 'Park straight along the Market plaza bay before the timer hits zero.',
    rewardVC: 1100,
    timeLimit: 65,
    spawn: { x: -30, z: -82, yaw: Math.PI },
    zone: { x: -26.5, z: -44, w: 3.8, d: 6.4, yaw: 0, posTol: 1.4, angleTol: 0.42, holdSec: 1.2 },
    weather: 'Clear',
  },
  {
    id: 'full-city-tour',
    name: 'Full City Grand Tour',
    type: 'checkpoints',
    goal: 'Hit 8 checkpoints spanning every corner of the open city.',
    rewardVC: 1500,
    timeLimit: 105,
    spawn: { x: -90, z: 80, yaw: 0 },
    checkpoints: [
      { x: -90, z: -30, r: 7.5 },
      { x: -30, z: -90, r: 7.5 },
      { x: 60, z: -90, r: 7.5 },
      { x: 90, z: -30, r: 7.5 },
      { x: 90, z: 60, r: 7.5 },
      { x: 30, z: 90, r: 7.5 },
      { x: -30, z: 30, r: 7.5 },
      { x: -90, z: 30, r: 7.5 },
    ],
    weather: 'Night',
  },
  {
    id: 'express-delivery',
    name: 'Express Cafe Delivery',
    type: 'delivery',
    goal: 'Pick up at the Cafe and deliver to Eastside Garage before time runs out.',
    rewardVC: 950,
    timeLimit: 55,
    spawn: { x: -30, z: -20, yaw: Math.PI },
    checkpoints: [
      { x: -30, z: -60, r: 7.2, label: 'PICKUP' },
      { x: 30, z: -30, r: 7.2, label: 'TRANSIT' },
      { x: 30, z: 12, r: 7.2, label: 'DROP-OFF' },
    ],
    weather: 'Clear',
  },
  {
    id: 'avenue-drift-cup',
    name: 'City Drift Challenge',
    type: 'drift',
    goal: 'Score 1,200 drift points across the city avenues without crashing.',
    rewardVC: 1050,
    timeLimit: 70,
    targetDrift: 1200,
    spawn: { x: -30, z: 60, yaw: 0 },
    weather: 'Sunset',
  },
  {
    id: 'clean-city-tour',
    name: 'No-Collision City Tour',
    type: 'nocollision',
    goal: 'Complete 5 checkpoints with zero wall or traffic hits.',
    rewardVC: 1300,
    timeLimit: 78,
    spawn: { x: -30, z: 54, yaw: 0 },
    checkpoints: [
      { x: -30, z: 0, r: 7.5 },
      { x: 0, z: -30, r: 7.5 },
      { x: 30, z: -30, r: 7.5 },
      { x: 30, z: 30, r: 7.5 },
      { x: 0, z: 30, r: 7.5 },
    ],
    weather: 'Clear',
  },
];

export function isStage2Unlocked(completedLevels = []) {
  return Array.isArray(completedLevels) && completedLevels.includes(CITY_STAGE_UNLOCK_LEVEL_INDEX);
}

export function normalizeAngleDiff(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function isParkedInZone(pose, zone) {
  if (!pose || !zone) return { inside: false, aligned: false, stopped: false, ready: false, dist: 999 };
  const dx = pose.x - zone.x;
  const dz = pose.z - zone.z;
  const dist = Math.hypot(dx, dz);
  const inside = dist <= (zone.posTol ?? 1.5);
  // Allow either forward or reverse orientation cleanly inside the bay
  const dFwd = Math.abs(normalizeAngleDiff(pose.yaw, zone.yaw));
  const dRev = Math.abs(normalizeAngleDiff(pose.yaw, zone.yaw + Math.PI));
  const angTol = zone.angleTol ?? 0.45;
  const aligned = Math.min(dFwd, dRev) <= angTol;
  const stopped = Math.abs(pose.speed) <= 1.35;
  return { inside, aligned, stopped, ready: inside && aligned && stopped, dist };
}

export function checkCheckpointPass(x, z, cp) {
  if (!cp) return false;
  return Math.hypot(x - cp.x, z - cp.z) <= (cp.r ?? 6.8);
}

export function resolveCityCollision(x, z, radius = 1.15, colliders = []) {
  let nx = x;
  let nz = z;
  let hit = false;
  let hitNx = 0;
  let hitNz = 0;

  // Keep inside outer city perimeter
  if (nx > CITY_BOUND) { nx = CITY_BOUND; hit = true; hitNx = -1; }
  if (nx < -CITY_BOUND) { nx = -CITY_BOUND; hit = true; hitNx = 1; }
  if (nz > CITY_BOUND) { nz = CITY_BOUND; hit = true; hitNz = -1; }
  if (nz < -CITY_BOUND) { nz = -CITY_BOUND; hit = true; hitNz = 1; }

  for (const c of colliders) {
    const cx = Math.max(c.x - c.hw, Math.min(nx, c.x + c.hw));
    const cz = Math.max(c.z - c.hd, Math.min(nz, c.z + c.hd));
    const dx = nx - cx;
    const dz = nz - cz;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      hit = true;
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        const ux = dx / dist;
        const uz = dz / dist;
        nx += ux * push;
        nz += uz * push;
        hitNx = ux;
        hitNz = uz;
      } else {
        // Fallback push out along shallowest axis if center ended up inside box
        const ox = c.hw + radius - Math.abs(nx - c.x);
        const oz = c.hd + radius - Math.abs(nz - c.z);
        if (ox < oz) {
          const sx = nx >= c.x ? 1 : -1;
          nx += sx * ox;
          hitNx = sx;
        } else {
          const sz = nz >= c.z ? 1 : -1;
          nz += sz * oz;
          hitNz = sz;
        }
      }
    }
  }
  return { x: nx, z: nz, hit, nx: hitNx, nz: hitNz };
}

export function loadCityProgress() {
  try {
    const raw = playgama.enabled
      ? playgama.dataGet(CITY_STORAGE_KEY)
      : localStorage.getItem(CITY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(id => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function saveCityProgress(completedIds) {
  const serialized = JSON.stringify([...new Set(completedIds)]);
  if (playgama.enabled) {
    playgama.dataSet(CITY_STORAGE_KEY, serialized);
    return;
  }
  try {
    localStorage.setItem(CITY_STORAGE_KEY, serialized);
  } catch { /* ignore storage errors */ }
}
