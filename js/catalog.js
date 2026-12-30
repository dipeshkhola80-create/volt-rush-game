// Pure vehicle catalog, performance upgrades, visual customizations, and derived physics math for VOLT RUSH.
// Decoupled from Three.js and DOM so it can be unit-tested directly under node:test.

export const CATEGORIES = [
  { id: 'starter', label: 'Hatchbacks', short: 'HATCH' },
  { id: 'street', label: 'Compact SUVs', short: 'COMPACT' },
  { id: 'sports', label: 'MPVs & Mid-SUVs', short: 'MPV / SUV' },
  { id: 'supercar', label: 'Full-Size SUVs', short: 'FULL-SIZE' },
  { id: 'hypercar', label: 'Luxury 4x4', short: 'LUXURY' },
];

export const PAINT_COLORS = [
  { id: 'volt-cyan', label: 'Nexa Blue', hex: 0x1e4d8c, price: 0 },
  { id: 'pearl-white', label: 'Pearl Arctic White', hex: 0xf2f4f7, price: 0 },
  { id: 'obsidian', label: 'Attitude Black', hex: 0x161920, price: 0 },
  { id: 'crimson', label: 'Sizzling Red', hex: 0xb81b24, price: 400 },
  { id: 'solar-gold', label: 'Gondwana Stone', hex: 0xb59c72, price: 650 },
  { id: 'emerald', label: 'Pangea Green', hex: 0x4f6b56, price: 600 },
  { id: 'royal-blue', label: 'Tasman Blue', hex: 0x2d4e73, price: 500 },
  { id: 'sunset-orange', label: 'Arancio Orange', hex: 0xd95814, price: 750 },
  { id: 'violet', label: 'Midnight Plum', hex: 0x3f2e58, price: 900 },
  { id: 'titanium', label: 'Magma Grey', hex: 0x525861, price: 450 },
  { id: 'acid-lime', label: 'Emerald Olive', hex: 0x3a523c, price: 850 },
  { id: 'rose-quartz', label: 'Splendid Silver', hex: 0xc2c8d0, price: 550 },
];

export const FINISH_TYPES = [
  { id: 'metallic', label: 'Metallic', price: 0, metalness: 0.72, roughness: 0.22, clearcoat: 1.0, clearcoatRoughness: 0.14 },
  { id: 'pearl', label: 'Gloss Pearl', price: 600, metalness: 0.45, roughness: 0.14, clearcoat: 1.0, clearcoatRoughness: 0.06 },
  { id: 'satin', label: 'Satin Silk', price: 900, metalness: 0.58, roughness: 0.40, clearcoat: 0.35, clearcoatRoughness: 0.42 },
  { id: 'matte', label: 'Stealth Matte', price: 1200, metalness: 0.28, roughness: 0.68, clearcoat: 0.0, clearcoatRoughness: 0.8 },
  { id: 'chrome', label: 'Liquid Chrome', price: 2400, metalness: 0.85, roughness: 0.15, clearcoat: 1.0, clearcoatRoughness: 0.06 },
];

export const WHEEL_STYLES = [
  { id: 'sport-5', label: '5-Spoke Sport', price: 0 },
  { id: 'turbine', label: 'Aero Turbine', price: 800 },
  { id: 'mesh-bbs', label: 'Cross Mesh', price: 1100 },
  { id: 'forged-y', label: 'Forged Y-Spoke', price: 1500 },
  { id: 'aero-blade', label: 'Carbon Blade', price: 1900 },
  { id: 'carbon-disc', label: 'Aero Disc', price: 2200 },
];

export const SPOILER_STYLES = [
  { id: 'none', label: 'Clean Deck', price: 0 },
  { id: 'lip', label: 'Carbon Lip', price: 500 },
  { id: 'ducktail', label: 'Ducktail', price: 950 },
  { id: 'gt-wing', label: 'GT Wing', price: 1600 },
  { id: 'swan-neck', label: 'Swan-Neck GT', price: 2300 },
  { id: 'active-aero', label: 'Active Wing', price: 3000 },
];

export const BODY_KITS = [
  { id: 'stock', label: 'Factory OEM', price: 0, widthAdd: 0, skirtDrop: 0, splitterScale: 1.0 },
  { id: 'street', label: 'Street Aero', price: 1200, widthAdd: 0.04, skirtDrop: 0.02, splitterScale: 1.12 },
  { id: 'widebody', label: 'Widebody Kit', price: 2600, widthAdd: 0.14, skirtDrop: 0.035, splitterScale: 1.24 },
  { id: 'track', label: 'Track GT3', price: 4200, widthAdd: 0.18, skirtDrop: 0.045, splitterScale: 1.38 },
];

export const WINDOW_TINTS = [
  { id: 'clear', label: 'Factory Clear', price: 0, color: 0x203b4f, opacity: 0.52 },
  { id: 'light', label: 'Light Smoke', price: 350, color: 0x162634, opacity: 0.68 },
  { id: 'smoke', label: 'Dark Smoke', price: 650, color: 0x0c131c, opacity: 0.82 },
  { id: 'limo', label: 'Limo Black', price: 950, color: 0x05070b, opacity: 0.93 },
  { id: 'blue-irid', label: 'Iridium Blue', price: 1300, color: 0x0f3b6e, opacity: 0.80 },
];

export const INTERIOR_COLORS = [
  { id: 'obsidian', label: 'Obsidian Leather', price: 0, dash: 0x121419, seat: 0x1c2028, trim: 0x303642, accent: 0x00d9ff },
  { id: 'saddle', label: 'Saddle Tan', price: 700, dash: 0x1d1612, seat: 0x7c4824, trim: 0x3a2f28, accent: 0xe69f55 },
  { id: 'crimson', label: 'Sport Crimson', price: 900, dash: 0x131317, seat: 0x8f1a29, trim: 0x2c2f36, accent: 0xff3b52 },
  { id: 'alcantara-cyan', label: 'Volt Alcantara', price: 1100, dash: 0x101822, seat: 0x162636, trim: 0x25394f, accent: 0x00e5ff },
  { id: 'ivory', label: 'Ivory Luxury', price: 1200, dash: 0x21242b, seat: 0xc9c2b4, trim: 0x565c66, accent: 0xd4c29a },
  { id: 'carbon-gold', label: 'Carbon & Gold', price: 1800, dash: 0x0e0f12, seat: 0x181a1e, trim: 0x5a4822, accent: 0xffc842 },
];

export const UNDERGLOW_COLORS = [
  { id: 'none', label: 'Off', hex: 0x000000, price: 0 },
  { id: 'cyan', label: 'Electric Cyan', hex: 0x00e5ff, price: 0 },
  { id: 'violet', label: 'Hyper Violet', hex: 0xd946ef, price: 450 },
  { id: 'lime', label: 'Volt Lime', hex: 0x4ade80, price: 450 },
  { id: 'amber', label: 'Solar Amber', hex: 0xffb800, price: 500 },
  { id: 'crimson', label: 'Pulse Red', hex: 0xff2b45, price: 550 },
  { id: 'ice', label: 'Ice White', hex: 0xe6f6ff, price: 650 },
];

export const UPGRADE_DEFS = [
  { id: 'engine', label: 'Engine Block', short: 'ENGINE', maxLevel: 5, baseCost: 450, stepMult: 1.65, desc: '+Power & acceleration' },
  { id: 'turbo', label: 'Turbocharger', short: 'TURBO', maxLevel: 5, baseCost: 550, stepMult: 1.7, desc: '+Top speed & mid-range boost' },
  { id: 'transmission', label: 'Transmission', short: 'GEARBOX', maxLevel: 5, baseCost: 450, stepMult: 1.6, desc: 'Faster shifts & launch ratio' },
  { id: 'brakes', label: 'Carbon Brakes', short: 'BRAKES', maxLevel: 5, baseCost: 350, stepMult: 1.55, desc: 'Shorter stopping distance' },
  { id: 'tyres', label: 'Racing Tyres', short: 'TYRES', maxLevel: 5, baseCost: 400, stepMult: 1.6, desc: '+Longitudinal & corner grip' },
  { id: 'suspension', label: 'Suspension', short: 'SUSP.', maxLevel: 5, baseCost: 420, stepMult: 1.6, desc: '+Agility & lane response' },
  { id: 'aero', label: 'Aerodynamics', short: 'AERO', maxLevel: 5, baseCost: 450, stepMult: 1.65, desc: '-Drag & high-speed stability' },
  { id: 'ecu', label: 'ECU Tuning', short: 'ECU', maxLevel: 5, baseCost: 500, stepMult: 1.7, desc: '+Redline & torque curve' },
];

export function getUpgradePrice(upgradeId, currentLevel) {
  const def = UPGRADE_DEFS.find(u => u.id === upgradeId);
  if (!def || currentLevel >= def.maxLevel) return null;
  const lvl = Math.max(0, Math.floor(currentLevel));
  return Math.round((def.baseCost * Math.pow(def.stepMult, lvl)) / 50) * 50;
}

// 10 iconic Indian road cars & luxury SUVs across all 5 categories.
// Authentic real-world dimensions, engines, HP, weights, and Indian HSRP plate defaults.
export const CARS = [
  // ---- A. HATCHBACKS (STARTER) ----
  {
    id: 'maruti-baleno',
    name: 'Maruti Baleno Alpha',
    category: 'starter',
    price: 0,
    tagline: 'India\'s favorite premium Nexa hatchback — nimble, sleek & free starter.',
    hp: 90, weightKg: 960, drivetrain: 'FWD', engineType: '1.2L DualJet I4',
    defaultPlate: 'MH 02 VR',
    spec: {
      vmax: 66, accel: 6.7, brake: 16.5, rmax: 9, drag: 0.00024,
      ratios: [3.6, 2.3, 1.65, 1.25, 1.0, 0.82], reverse: 3.2, final: 4.16, wheelR: 0.31,
      idle: 850, redline: 6400, limiter: 6600, peak: 4400, range: 4000, engBrake: 3.0,
      shiftTime: 0.25, grip: 10.6, steerRate: 8.2, hsDamp: 0.78, latResp: 5.8, halfWidth: 0.94,
    },
    body: {
      shape: 'baleno-hatch', L: 3.99, W: 1.75, H: 1.50, wheelR: 0.31, wheelBase: 2.52, groundClear: 0.17,
      headStyle: 'twin-blade', tailStyle: 'bar', exhaust: 'single',
      defaultPaint: 'volt-cyan', defaultFinish: 'pearl', defaultWheel: 'sport-5',
      defaultSpoiler: 'lip', defaultBodyKit: 'stock', defaultTint: 'light', defaultInterior: 'alcantara-cyan',
      caliperHex: 0x3b82f6,
    },
    cockpit: {
      cluster: 'digital', wheelStyle: 'flat-bottom',
      eye: [-0.34, 1.18, 0.36], hoodEye: [0, 1.08, -0.78],
      fov: 60, lookPitch: -0.075, lookYaw: 0.0,
      dashOff: [0, -0.34, -0.84], wheelOff: [0, -0.275, -0.62], windshieldZ: -0.76, headerY: 0.34,
      dashColor: 0x101822, trimColor: 0x25394f, accentColor: 0x00e5ff, seatColor: 0x162636,
    },
  },
  // ---- B. COMPACT SUVs ----
  {
    id: 'maruti-brezza',
    name: 'Maruti Brezza ZXi+',
    category: 'street',
    price: 4500,
    tagline: 'Commanding city-bred compact SUV with rugged cladding & contrast roof.',
    hp: 103, weightKg: 1150, drivetrain: 'FWD', engineType: '1.5L K15C I4',
    defaultPlate: 'DL 01 BZ',
    spec: {
      vmax: 71, accel: 7.4, brake: 17.6, rmax: 9, drag: 0.00025,
      ratios: [3.55, 2.28, 1.62, 1.24, 0.98, 0.80], reverse: 3.1, final: 4.10, wheelR: 0.34,
      idle: 850, redline: 6300, limiter: 6500, peak: 4400, range: 4100, engBrake: 3.2,
      shiftTime: 0.22, grip: 11.4, steerRate: 8.1, hsDamp: 0.74, latResp: 5.7, halfWidth: 0.96,
    },
    body: {
      shape: 'brezza-suv', L: 4.00, W: 1.82, H: 1.68, wheelR: 0.34, wheelBase: 2.50, groundClear: 0.20,
      headStyle: 'twin-blade', tailStyle: 'twin-blade', exhaust: 'single',
      defaultPaint: 'crimson', defaultFinish: 'pearl', defaultWheel: 'forged-y',
      defaultSpoiler: 'lip', defaultBodyKit: 'stock', defaultTint: 'smoke', defaultInterior: 'obsidian',
      caliperHex: 0x94a3b8,
    },
    cockpit: {
      cluster: 'digital', wheelStyle: 'flat-bottom',
      eye: [-0.35, 1.32, 0.38], hoodEye: [0, 1.24, -0.82],
      fov: 60, lookPitch: -0.075, lookYaw: 0.0,
      dashOff: [0, -0.35, -0.86], wheelOff: [0, -0.28, -0.64], windshieldZ: -0.78, headerY: 0.35,
      dashColor: 0x14171e, trimColor: 0x3b2c25, accentColor: 0xf59e0b, seatColor: 0x262022,
    },
  },
  {
    id: 'mahindra-thar',
    name: 'Mahindra Thar 4x4',
    category: 'street',
    price: 7500,
    tagline: 'Iconic boxy Indian off-roader with 7-slat grille & tailgate spare wheel.',
    hp: 130, weightKg: 1710, drivetrain: '4WD', engineType: '2.2L mHawk Diesel',
    defaultPlate: 'HR 26 TH',
    spec: {
      vmax: 74, accel: 8.0, brake: 17.8, rmax: 9.5, drag: 0.00028,
      ratios: [3.4, 2.2, 1.56, 1.2, 0.96, 0.78], reverse: 3.2, final: 3.95, wheelR: 0.39,
      idle: 820, redline: 5200, limiter: 5400, peak: 3750, range: 3500, engBrake: 3.6,
      shiftTime: 0.22, grip: 11.8, steerRate: 7.7, hsDamp: 0.74, latResp: 5.5, halfWidth: 0.99,
    },
    body: {
      shape: 'thar-4x4', L: 3.99, W: 1.85, H: 1.85, wheelR: 0.39, wheelBase: 2.45, groundClear: 0.226,
      headStyle: 'quad-halo', tailStyle: 'tri-bar', exhaust: 'dual',
      defaultPaint: 'obsidian', defaultFinish: 'metallic', defaultWheel: 'sport-5',
      defaultSpoiler: 'none', defaultBodyKit: 'stock', defaultTint: 'smoke', defaultInterior: 'obsidian',
      caliperHex: 0xd91c2b,
    },
    cockpit: {
      cluster: 'analog', wheelStyle: 'round',
      eye: [-0.36, 1.46, 0.42], hoodEye: [0, 1.38, -0.84],
      fov: 60, lookPitch: -0.072, lookYaw: 0.0,
      dashOff: [0, -0.345, -0.86], wheelOff: [0, -0.275, -0.63], windshieldZ: -0.78, headerY: 0.34,
      dashColor: 0x15171c, trimColor: 0x2c3038, accentColor: 0xff5a36, seatColor: 0x1d2027,
    },
  },
  // ---- C. MPVs & MID-SUVs ----
  {
    id: 'toyota-innova',
    name: 'Toyota Innova Hycross',
    category: 'sports',
    price: 12000,
    tagline: 'India\'s undisputed highway tourer — spacious hybrid MPV with effortless cruise.',
    hp: 184, weightKg: 1685, drivetrain: 'FWD', engineType: '2.0L Strong Hybrid',
    defaultPlate: 'KA 01 IN',
    spec: {
      vmax: 80, accel: 8.6, brake: 19.0, rmax: 9.5, drag: 0.00022,
      ratios: [3.45, 2.24, 1.58, 1.22, 0.96, 0.77], reverse: 3.1, final: 4.00, wheelR: 0.36,
      idle: 820, redline: 6200, limiter: 6400, peak: 4600, range: 4400, engBrake: 3.3,
      shiftTime: 0.18, grip: 12.2, steerRate: 8.2, hsDamp: 0.66, latResp: 6.1, halfWidth: 1.01,
    },
    body: {
      shape: 'innova-mpv', L: 4.76, W: 1.88, H: 1.79, wheelR: 0.36, wheelBase: 2.85, groundClear: 0.185,
      headStyle: 'prism', tailStyle: 'bar', exhaust: 'single',
      defaultPaint: 'pearl-white', defaultFinish: 'pearl', defaultWheel: 'turbine',
      defaultSpoiler: 'lip', defaultBodyKit: 'stock', defaultTint: 'light', defaultInterior: 'saddle',
      caliperHex: 0x64748b,
    },
    cockpit: {
      cluster: 'hybrid', wheelStyle: 'round',
      eye: [-0.36, 1.42, 0.42], hoodEye: [0, 1.32, -0.96],
      fov: 60, lookPitch: -0.072, lookYaw: 0.0,
      dashOff: [0, -0.34, -0.86], wheelOff: [0, -0.27, -0.62], windshieldZ: -0.78, headerY: 0.34,
      dashColor: 0x1a1513, trimColor: 0x3f3028, accentColor: 0x00d9ff, seatColor: 0x6e4429,
    },
  },
  {
    id: 'mahindra-scorpio-n',
    name: 'Mahindra Scorpio-N Z8L',
    category: 'sports',
    price: 16500,
    tagline: 'The Big Daddy of SUVs — bold 6-slat chrome nose & commanding road presence.',
    hp: 172, weightKg: 1960, drivetrain: '4WD', engineType: '2.2L mHawk Turbo',
    defaultPlate: 'UP 16 SN',
    spec: {
      vmax: 84, accel: 9.1, brake: 19.4, rmax: 10, drag: 0.00024,
      ratios: [3.35, 2.18, 1.54, 1.18, 0.94, 0.75], reverse: 3.1, final: 3.90, wheelR: 0.38,
      idle: 820, redline: 5400, limiter: 5600, peak: 3800, range: 3600, engBrake: 3.5,
      shiftTime: 0.17, grip: 12.6, steerRate: 8.3, hsDamp: 0.65, latResp: 6.2, halfWidth: 1.03,
    },
    body: {
      shape: 'scorpio-suv', L: 4.66, W: 1.92, H: 1.86, wheelR: 0.38, wheelBase: 2.75, groundClear: 0.19,
      headStyle: 'twin-blade', tailStyle: 'c-shape', exhaust: 'dual',
      defaultPaint: 'royal-blue', defaultFinish: 'pearl', defaultWheel: 'forged-y',
      defaultSpoiler: 'lip', defaultBodyKit: 'stock', defaultTint: 'smoke', defaultInterior: 'saddle',
      caliperHex: 0xef4444,
    },
    cockpit: {
      cluster: 'analog', wheelStyle: 'round',
      eye: [-0.36, 1.48, 0.44], hoodEye: [0, 1.38, -0.96],
      fov: 60, lookPitch: -0.070, lookYaw: 0.0,
      dashOff: [0, -0.34, -0.86], wheelOff: [0, -0.27, -0.62], windshieldZ: -0.78, headerY: 0.34,
      dashColor: 0x1a1310, trimColor: 0x422d22, accentColor: 0xf59e0b, seatColor: 0x734224,
    },
  },
  // ---- D. FULL-SIZE SUVs ----
  {
    id: 'toyota-fortuner',
    name: 'Toyota Fortuner Legender',
    category: 'supercar',
    price: 28000,
    tagline: 'King of Indian highways — split Legender grille, dual-tone roof & diesel punch.',
    hp: 201, weightKg: 2150, drivetrain: '4WD', engineType: '2.8L Turbo Diesel',
    defaultPlate: 'HR 51 FT',
    spec: {
      vmax: 91, accel: 10.2, brake: 21.0, rmax: 10, drag: 0.00022,
      ratios: [3.3, 2.12, 1.48, 1.14, 0.90, 0.72], reverse: 3.0, final: 3.85, wheelR: 0.395,
      idle: 800, redline: 5200, limiter: 5400, peak: 3400, range: 3400, engBrake: 3.8,
      shiftTime: 0.14, grip: 13.6, steerRate: 8.8, hsDamp: 0.58, latResp: 6.9, halfWidth: 1.04,
    },
    body: {
      shape: 'fortuner-suv', L: 4.80, W: 1.90, H: 1.84, wheelR: 0.395, wheelBase: 2.75, groundClear: 0.225,
      headStyle: 'fang', tailStyle: 'bar', exhaust: 'dual',
      defaultPaint: 'pearl-white', defaultFinish: 'pearl', defaultWheel: 'forged-y',
      defaultSpoiler: 'lip', defaultBodyKit: 'stock', defaultTint: 'limo', defaultInterior: 'crimson',
      caliperHex: 0xd91c2b,
    },
    cockpit: {
      cluster: 'hybrid', wheelStyle: 'flat-bottom',
      eye: [-0.36, 1.49, 0.44], hoodEye: [0, 1.40, -1.04],
      fov: 60, lookPitch: -0.068, lookYaw: 0.0,
      dashOff: [0, -0.34, -0.86], wheelOff: [0, -0.265, -0.61], windshieldZ: -0.77, headerY: 0.34,
      dashColor: 0x131317, trimColor: 0x2e2e36, accentColor: 0xff3b52, seatColor: 0x6e1824,
    },
  },
  {
    id: 'toyota-lc300',
    name: 'Toyota Land Cruiser 300',
    category: 'supercar',
    price: 42000,
    tagline: 'Unstoppable flagship legend with twin-turbo V6 & towering chrome presence.',
    hp: 304, weightKg: 2540, drivetrain: '4WD', engineType: '3.3L Twin-Turbo V6',
    defaultPlate: 'DL 08 LC',
    spec: {
      vmax: 96, accel: 11.0, brake: 21.8, rmax: 10.5, drag: 0.00020,
      ratios: [3.25, 2.08, 1.46, 1.12, 0.88, 0.70], reverse: 3.0, final: 3.80, wheelR: 0.41,
      idle: 780, redline: 5500, limiter: 5700, peak: 4000, range: 3800, engBrake: 3.9,
      shiftTime: 0.13, grip: 14.2, steerRate: 9.0, hsDamp: 0.55, latResp: 7.2, halfWidth: 1.07,
    },
    body: {
      shape: 'lc300-suv', L: 4.99, W: 1.98, H: 1.94, wheelR: 0.41, wheelBase: 2.85, groundClear: 0.235,
      headStyle: 'matrix-bar', tailStyle: 'twin-blade', exhaust: 'dual',
      defaultPaint: 'obsidian', defaultFinish: 'pearl', defaultWheel: 'turbine',
      defaultSpoiler: 'lip', defaultBodyKit: 'stock', defaultTint: 'limo', defaultInterior: 'ivory',
      caliperHex: 0xcbd5e1,
    },
    cockpit: {
      cluster: 'digital', wheelStyle: 'round',
      eye: [-0.37, 1.56, 0.46], hoodEye: [0, 1.48, -1.10],
      fov: 61, lookPitch: -0.066, lookYaw: 0.0,
      dashOff: [0, -0.34, -0.86], wheelOff: [0, -0.265, -0.61], windshieldZ: -0.77, headerY: 0.34,
      dashColor: 0x181a20, trimColor: 0x3b3f4a, accentColor: 0x38bdf8, seatColor: 0xb9b0a0,
    },
  },
  // ---- E. LUXURY 4x4 ----
  {
    id: 'lr-defender',
    name: 'Land Rover Defender 110',
    category: 'hypercar',
    price: 58000,
    tagline: 'Unmistakable boxy British icon — side gear box, expedition rails & rear spare.',
    hp: 395, weightKg: 2360, drivetrain: 'AWD', engineType: '3.0L Twin-Scroll I6',
    defaultPlate: 'MH 01 DF',
    spec: {
      vmax: 103, accel: 12.2, brake: 23.2, rmax: 11, drag: 0.00018,
      ratios: [3.15, 2.02, 1.42, 1.09, 0.85, 0.67], reverse: 3.0, final: 3.70, wheelR: 0.42,
      idle: 820, redline: 6500, limiter: 6700, peak: 5200, range: 4800, engBrake: 4.0,
      shiftTime: 0.11, grip: 15.0, steerRate: 9.4, hsDamp: 0.50, latResp: 7.7, halfWidth: 1.09,
    },
    body: {
      shape: 'defender-110', L: 5.02, W: 2.01, H: 1.96, wheelR: 0.42, wheelBase: 3.02, groundClear: 0.255,
      headStyle: 'quad-halo', tailStyle: 'tri-bar', exhaust: 'dual',
      defaultPaint: 'emerald', defaultFinish: 'satin', defaultWheel: 'sport-5',
      defaultSpoiler: 'none', defaultBodyKit: 'stock', defaultTint: 'limo', defaultInterior: 'saddle',
      caliperHex: 0xd97706,
    },
    cockpit: {
      cluster: 'digital', wheelStyle: 'round',
      eye: [-0.37, 1.58, 0.46], hoodEye: [0, 1.50, -1.14],
      fov: 62, lookPitch: -0.064, lookYaw: 0.0,
      dashOff: [0, -0.33, -0.84], wheelOff: [0, -0.26, -0.60], windshieldZ: -0.76, headerY: 0.34,
      dashColor: 0x1a1c20, trimColor: 0x3b3e42, accentColor: 0xe69f55, seatColor: 0x704826,
    },
  },
  {
    id: 'amg-g63',
    name: 'Mercedes-AMG G 63',
    category: 'hypercar',
    price: 82000,
    tagline: 'Panamericana grille, halo round lamps & side-exit biturbo V8 thunder.',
    hp: 577, weightKg: 2560, drivetrain: 'AWD', engineType: '4.0L Biturbo V8',
    defaultPlate: 'DL 1C G63',
    spec: {
      vmax: 110, accel: 13.2, brake: 24.4, rmax: 11, drag: 0.00016,
      ratios: [3.08, 1.96, 1.38, 1.06, 0.83, 0.65], reverse: 3.0, final: 3.55, wheelR: 0.415,
      idle: 820, redline: 6800, limiter: 7000, peak: 5400, range: 5000, engBrake: 4.1,
      shiftTime: 0.095, grip: 15.6, steerRate: 9.6, hsDamp: 0.46, latResp: 8.0, halfWidth: 1.09,
    },
    body: {
      shape: 'g63-suv', L: 4.87, W: 1.99, H: 1.96, wheelR: 0.415, wheelBase: 2.89, groundClear: 0.24,
      headStyle: 'quad-halo', tailStyle: 'hex', exhaust: 'side',
      defaultPaint: 'obsidian', defaultFinish: 'matte', defaultWheel: 'mesh-bbs',
      defaultSpoiler: 'none', defaultBodyKit: 'stock', defaultTint: 'limo', defaultInterior: 'crimson',
      caliperHex: 0xd91c2b,
    },
    cockpit: {
      cluster: 'digital', wheelStyle: 'flat-bottom',
      eye: [-0.37, 1.58, 0.44], hoodEye: [0, 1.50, -1.12],
      fov: 62, lookPitch: -0.062, lookYaw: 0.0,
      dashOff: [0, -0.33, -0.84], wheelOff: [0, -0.26, -0.60], windshieldZ: -0.76, headerY: 0.34,
      dashColor: 0x101218, trimColor: 0x353944, accentColor: 0xff2b45, seatColor: 0x7c1622,
    },
  },
  {
    id: 'urus-perf',
    name: 'Lamborghini Urus Performante',
    category: 'hypercar',
    price: 115000,
    tagline: 'Razor-edged super-SUV apex predator — ultimate VOLT RUSH flagship.',
    hp: 657, weightKg: 2150, drivetrain: 'AWD', engineType: '4.0L Twin-Turbo V8',
    defaultPlate: 'MH 47 UR',
    spec: {
      vmax: 120, accel: 14.6, brake: 26.0, rmax: 12, drag: 0.00012,
      ratios: [3.00, 1.92, 1.35, 1.04, 0.81, 0.63], reverse: 3.0, final: 3.45, wheelR: 0.40,
      idle: 950, redline: 7200, limiter: 7400, peak: 5800, range: 5400, engBrake: 4.4,
      shiftTime: 0.08, grip: 16.8, steerRate: 10.2, hsDamp: 0.42, latResp: 8.6, halfWidth: 1.11,
    },
    body: {
      shape: 'urus-suv', L: 5.13, W: 2.04, H: 1.62, wheelR: 0.40, wheelBase: 3.00, groundClear: 0.18,
      headStyle: 'laser-bar', tailStyle: 'hex', exhaust: 'quad',
      defaultPaint: 'sunset-orange', defaultFinish: 'pearl', defaultWheel: 'forged-y',
      defaultSpoiler: 'lip', defaultBodyKit: 'widebody', defaultTint: 'limo', defaultInterior: 'carbon-gold',
      caliperHex: 0xf59e0b,
    },
    cockpit: {
      cluster: 'race-hud', wheelStyle: 'flat-bottom',
      eye: [-0.35, 1.30, 0.36], hoodEye: [0, 1.20, -1.20],
      fov: 62, lookPitch: -0.056, lookYaw: 0.0,
      dashOff: [0, -0.32, -0.82], wheelOff: [0, -0.25, -0.58], windshieldZ: -0.74, headerY: 0.33,
      dashColor: 0x0b0d12, trimColor: 0x4b3c1d, accentColor: 0xffb800, seatColor: 0x16181e,
    },
  },
];

export const DEFAULT_CAR_ID = CARS[0].id;

export function getCarById(id) {
  return CARS.find(c => c.id === id) || CARS[0];
}

export function getCarsByCategory(categoryId) {
  if (!categoryId || categoryId === 'all') return [...CARS];
  return CARS.filter(c => c.category === categoryId);
}

export function getPaint(id) {
  return PAINT_COLORS.find(p => p.id === id) || PAINT_COLORS[0];
}
export function getFinish(id) {
  return FINISH_TYPES.find(f => f.id === id) || FINISH_TYPES[0];
}
export function getWheelStyle(id) {
  return WHEEL_STYLES.find(w => w.id === id) || WHEEL_STYLES[0];
}
export function getSpoilerStyle(id) {
  return SPOILER_STYLES.find(s => s.id === id) || SPOILER_STYLES[0];
}
export function getBodyKit(id) {
  return BODY_KITS.find(b => b.id === id) || BODY_KITS[0];
}
export function getWindowTint(id) {
  return WINDOW_TINTS.find(t => t.id === id) || WINDOW_TINTS[0];
}
export function getInteriorColor(id) {
  return INTERIOR_COLORS.find(i => i.id === id) || INTERIOR_COLORS[0];
}
export function getUnderglow(id) {
  return UNDERGLOW_COLORS.find(u => u.id === id) || UNDERGLOW_COLORS[0];
}

export function defaultUpgrades() {
  const out = {};
  for (const u of UPGRADE_DEFS) out[u.id] = 0;
  return out;
}

export function defaultCustomization(car = CARS[0]) {
  const b = car.body;
  return {
    paintId: b.defaultPaint,
    finishId: b.defaultFinish,
    wheelId: b.defaultWheel,
    spoilerId: b.defaultSpoiler,
    bodyKitId: b.defaultBodyKit,
    tintId: b.defaultTint,
    interiorId: b.defaultInterior,
    underglowId: 'none',
    plateText: car.defaultPlate || 'HR 26 VR',
  };
}

function cleanPlate(raw) {
  const s = String(raw || '').toUpperCase().replace(/[^A-Z0-9 -]/g, '').trim().slice(0, 10);
  return s || 'HR 26 VR';
}

export function sanitizeCustomization(raw, car = CARS[0]) {
  const d = defaultCustomization(car);
  if (!raw || typeof raw !== 'object') return d;
  return {
    paintId: PAINT_COLORS.some(p => p.id === raw.paintId) ? raw.paintId : d.paintId,
    finishId: FINISH_TYPES.some(f => f.id === raw.finishId) ? raw.finishId : d.finishId,
    wheelId: WHEEL_STYLES.some(w => w.id === raw.wheelId) ? raw.wheelId : d.wheelId,
    spoilerId: SPOILER_STYLES.some(s => s.id === raw.spoilerId) ? raw.spoilerId : d.spoilerId,
    bodyKitId: BODY_KITS.some(b => b.id === raw.bodyKitId) ? raw.bodyKitId : d.bodyKitId,
    tintId: WINDOW_TINTS.some(t => t.id === raw.tintId) ? raw.tintId : d.tintId,
    interiorId: INTERIOR_COLORS.some(i => i.id === raw.interiorId) ? raw.interiorId : d.interiorId,
    underglowId: UNDERGLOW_COLORS.some(u => u.id === raw.underglowId) ? raw.underglowId : d.underglowId,
    plateText: cleanPlate(raw.plateText ?? d.plateText),
  };
}

export function sanitizeUpgrades(raw) {
  const out = defaultUpgrades();
  if (!raw || typeof raw !== 'object') return out;
  for (const def of UPGRADE_DEFS) {
    const val = Math.floor(Number(raw[def.id]) || 0);
    out[def.id] = Math.min(def.maxLevel, Math.max(0, val));
  }
  return out;
}

// Applies all 8 multi-level performance upgrades directly to VehiclePhysics/Transmission specs.
// Every upgrade produces measurable, safe gameplay improvements without breaking physics bounds.
export function computeEffectiveSpec(carOrId, rawUpgrades = {}) {
  const car = typeof carOrId === 'string' ? getCarById(carOrId) : (carOrId || CARS[0]);
  const s = car.spec;
  const u = sanitizeUpgrades(rawUpgrades);

  const eng = u.engine;
  const trb = u.turbo;
  const trn = u.transmission;
  const brk = u.brakes;
  const tyr = u.tyres;
  const sus = u.suspension;
  const aer = u.aero;
  const ecu = u.ecu;

  const vmax = Math.min(145, s.vmax * (1 + trb * 0.032 + aer * 0.012 + ecu * 0.014));
  const accel = Math.min(20, s.accel * (1 + eng * 0.055 + trb * 0.035 + ecu * 0.025));
  const brake = Math.min(34, s.brake * (1 + brk * 0.065 + tyr * 0.02));
  const grip = Math.min(23, s.grip * (1 + tyr * 0.06 + aer * 0.022));
  const steerRate = Math.min(13.5, s.steerRate * (1 + sus * 0.042 + tyr * 0.018));
  const latResp = Math.min(11.5, s.latResp * (1 + sus * 0.06 + tyr * 0.02));
  const hsDamp = Math.max(0.24, s.hsDamp * (1 - aer * 0.055 - sus * 0.035));
  const drag = Math.max(0.00006, s.drag * (1 - aer * 0.055));
  const shiftTime = Math.max(0.045, s.shiftTime * (1 - trn * 0.11));
  const redline = Math.min(10600, Math.round(s.redline + ecu * 180 + eng * 60));
  const limiter = redline + 200;
  const peak = Math.round(s.peak + ecu * 120);
  const range = Math.round(s.range + ecu * 180);
  const final = Number((s.final * (1 - trn * 0.012 + eng * 0.006)).toFixed(3));
  const hp = Math.round(car.hp * (1 + eng * 0.075 + trb * 0.065 + ecu * 0.04));

  return {
    ...s,
    id: car.id,
    name: car.name,
    color: getPaint(car.body.defaultPaint).hex,
    hp,
    vmax: Number(vmax.toFixed(2)),
    accel: Number(accel.toFixed(2)),
    brake: Number(brake.toFixed(2)),
    grip: Number(grip.toFixed(2)),
    steerRate: Number(steerRate.toFixed(2)),
    latResp: Number(latResp.toFixed(2)),
    hsDamp: Number(hsDamp.toFixed(3)),
    drag: Number(drag.toFixed(6)),
    shiftTime: Number(shiftTime.toFixed(3)),
    redline,
    limiter,
    peak,
    range,
    final,
  };
}

// Normalized 0..100 display ratings for Garage & Shop UI bars (derived from real effective physics!).
export function computeRatings(spec) {
  const clamp100 = v => Math.max(5, Math.min(100, Math.round(v)));
  return {
    speed: clamp100((spec.vmax / 135) * 100),
    accel: clamp100((spec.accel / 18) * 100),
    handling: clamp100(((spec.steerRate / 12.5) * 0.5 + (spec.latResp / 10.5) * 0.5) * 100),
    braking: clamp100((spec.brake / 31) * 100),
    grip: clamp100((spec.grip / 21) * 100),
  };
}

export function getUpgradeStatDelta(upgradeId, car, currentUpgrades) {
  const curLevel = currentUpgrades?.[upgradeId] || 0;
  const def = UPGRADE_DEFS.find(u => u.id === upgradeId);
  if (!def || curLevel >= def.maxLevel) return 'MAXED';
  const before = computeEffectiveSpec(car, currentUpgrades);
  const after = computeEffectiveSpec(car, { ...currentUpgrades, [upgradeId]: curLevel + 1 });
  switch (upgradeId) {
    case 'engine': return `+${after.hp - before.hp} HP, +${(after.accel - before.accel).toFixed(1)} m/s²`;
    case 'turbo': return `+${Math.round((after.vmax - before.vmax) * 3.6)} km/h, +${after.hp - before.hp} HP`;
    case 'transmission': return `-${Math.round((before.shiftTime - after.shiftTime) * 1000)}ms shift`;
    case 'brakes': return `+${(after.brake - before.brake).toFixed(1)} m/s² stop`;
    case 'tyres': return `+${(after.grip - before.grip).toFixed(1)} grip`;
    case 'suspension': return `+${(after.latResp - before.latResp).toFixed(1)} response`;
    case 'aero': return `-${Math.round((1 - after.drag / before.drag) * 100)}% drag`;
    case 'ecu': return `+${after.redline - before.redline} RPM, +${after.hp - before.hp} HP`;
    default: return '';
  }
}

export function encodeCustomizationSummary(custom) {
  return {
    paintId: custom.paintId,
    finishId: custom.finishId,
    wheelId: custom.wheelId,
    spoilerId: custom.spoilerId,
    bodyKitId: custom.bodyKitId,
    tintId: custom.tintId,
    underglowId: custom.underglowId || 'none',
    plateText: custom.plateText || 'VOLT 01',
  };
}
