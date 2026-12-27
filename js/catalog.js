// Pure vehicle catalog, performance upgrades, visual customizations, and derived physics math for VOLT RUSH.
// Decoupled from Three.js and DOM so it can be unit-tested directly under node:test.

export const CATEGORIES = [
  { id: 'starter', label: 'Starter Cars', short: 'STARTER' },
  { id: 'street', label: 'Street Performance', short: 'STREET' },
  { id: 'sports', label: 'Sports Cars', short: 'SPORTS' },
  { id: 'supercar', label: 'Supercars', short: 'SUPERCAR' },
  { id: 'hypercar', label: 'Hypercars', short: 'HYPERCAR' },
];

export const PAINT_COLORS = [
  { id: 'volt-cyan', label: 'Sky Blue', hex: 0x1a94e8, price: 0 },
  { id: 'pearl-white', label: 'Arctic White', hex: 0xf2f4f7, price: 0 },
  { id: 'obsidian', label: 'Jet Black', hex: 0x1e222a, price: 0 },
  { id: 'crimson', label: 'Rally Red', hex: 0xd91c2b, price: 400 },
  { id: 'solar-gold', label: 'Sunburst Yellow', hex: 0xf2be18, price: 650 },
  { id: 'emerald', label: 'Teal Metallic', hex: 0x1a8e9c, price: 600 },
  { id: 'royal-blue', label: 'Cobalt Blue', hex: 0x2068d8, price: 500 },
  { id: 'sunset-orange', label: 'Blaze Orange', hex: 0xf05a1a, price: 750 },
  { id: 'violet', label: 'Royal Violet', hex: 0x5c3bd9, price: 900 },
  { id: 'titanium', label: 'Gunmetal Grey', hex: 0x626a75, price: 450 },
  { id: 'acid-lime', label: 'Acid Lime', hex: 0x6edb1e, price: 850 },
  { id: 'rose-quartz', label: 'Amber Gold', hex: 0xd99a26, price: 950 },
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

// 10 distinct original fictional vehicles across all 5 categories.
// Side profile coords are (zFromFrontNegative, yFromGround) -> converted into curved extruded side silhouettes.
export const CARS = [
  // ---- A. STARTER ----
  {
    id: 'volt-pulse-s',
    name: 'Volt Pulse S',
    category: 'starter',
    price: 0,
    tagline: 'Balanced daily sport hatch-coupe — your free entry ticket.',
    hp: 295, weightKg: 1420, drivetrain: 'FWD', engineType: '2.0L Turbo I4',
    spec: {
      vmax: 68, accel: 6.8, brake: 16.5, rmax: 9, drag: 0.00024,
      ratios: [3.6, 2.3, 1.65, 1.25, 1.0, 0.82], reverse: 3.2, final: 4.16, wheelR: 0.33,
      idle: 900, redline: 7000, limiter: 7200, peak: 4600, range: 4300, engBrake: 3.0,
      shiftTime: 0.25, grip: 10.6, steerRate: 7.8, hsDamp: 0.78, latResp: 5.4, halfWidth: 0.98,
    },
    body: {
      shape: 'hatch-coupe', L: 4.38, W: 1.88, H: 1.46, wheelR: 0.34, wheelBase: 2.66, groundClear: 0.16,
      headStyle: 'twin-blade', tailStyle: 'bar', exhaust: 'dual',
      defaultPaint: 'volt-cyan', defaultFinish: 'pearl', defaultWheel: 'sport-5',
      defaultSpoiler: 'lip', defaultBodyKit: 'stock', defaultTint: 'light', defaultInterior: 'alcantara-cyan',
      caliperHex: 0x1a94e8,
    },
    cockpit: {
      cluster: 'digital', wheelStyle: 'flat-bottom',
      eye: [-0.34, 1.16, 0.38], hoodEye: [0, 1.06, -0.78],
      fov: 59, lookPitch: -0.075, lookYaw: 0.0,
      dashOff: [0, -0.34, -0.84], wheelOff: [0, -0.275, -0.62], windshieldZ: -0.76, headerY: 0.34,
      dashColor: 0x101822, trimColor: 0x25394f, accentColor: 0x00e5ff, seatColor: 0x162636,
    },
  },
  // ---- B. STREET PERFORMANCE ----
  {
    id: 'kestrel-gtr',
    name: 'Kestrel GT-R',
    category: 'street',
    price: 4500,
    tagline: 'Sharp AWD turbo sedan built to slice through city rush.',
    hp: 390, weightKg: 1510, drivetrain: 'AWD', engineType: '2.5L Twin-Scroll I5',
    spec: {
      vmax: 74, accel: 7.7, brake: 18.0, rmax: 9, drag: 0.00022,
      ratios: [3.55, 2.28, 1.62, 1.24, 0.98, 0.80], reverse: 3.1, final: 4.10, wheelR: 0.34,
      idle: 900, redline: 7300, limiter: 7500, peak: 5000, range: 4600, engBrake: 3.2,
      shiftTime: 0.21, grip: 11.8, steerRate: 8.2, hsDamp: 0.72, latResp: 5.9, halfWidth: 1.00,
    },
    body: {
      shape: 'tuner-sedan', L: 4.66, W: 1.94, H: 1.45, wheelR: 0.35, wheelBase: 2.82, groundClear: 0.16,
      headStyle: 'quad-halo', tailStyle: 'twin-blade', exhaust: 'quad',
      defaultPaint: 'royal-blue', defaultFinish: 'pearl', defaultWheel: 'mesh-bbs',
      defaultSpoiler: 'gt-wing', defaultBodyKit: 'street', defaultTint: 'smoke', defaultInterior: 'obsidian',
      caliperHex: 0xf2be18,
    },
    cockpit: {
      cluster: 'analog', wheelStyle: 'round',
      eye: [-0.36, 1.18, 0.42], hoodEye: [0, 1.08, -0.92],
      fov: 58, lookPitch: -0.075, lookYaw: 0.0,
      dashOff: [0, -0.35, -0.86], wheelOff: [0, -0.28, -0.64], windshieldZ: -0.78, headerY: 0.35,
      dashColor: 0x13161d, trimColor: 0x2e3543, accentColor: 0xffb800, seatColor: 0x1f2430,
    },
  },
  {
    id: 'apex-strada',
    name: 'Apex Strada',
    category: 'street',
    price: 7200,
    tagline: 'Muscular fastback with brutal mid-range pull and road presence.',
    hp: 465, weightKg: 1580, drivetrain: 'RWD', engineType: '5.0L NA V8',
    spec: {
      vmax: 78, accel: 8.2, brake: 18.2, rmax: 9.5, drag: 0.00023,
      ratios: [3.4, 2.2, 1.56, 1.2, 0.96, 0.78], reverse: 3.2, final: 3.95, wheelR: 0.35,
      idle: 820, redline: 7100, limiter: 7300, peak: 4900, range: 4700, engBrake: 3.5,
      shiftTime: 0.22, grip: 11.4, steerRate: 7.9, hsDamp: 0.74, latResp: 5.7, halfWidth: 1.03,
    },
    body: {
      shape: 'muscle', L: 4.82, W: 2.00, H: 1.40, wheelR: 0.36, wheelBase: 2.86, groundClear: 0.16,
      headStyle: 'slash', tailStyle: 'tri-bar', exhaust: 'quad',
      defaultPaint: 'rose-quartz', defaultFinish: 'pearl', defaultWheel: 'sport-5',
      defaultSpoiler: 'ducktail', defaultBodyKit: 'stock', defaultTint: 'smoke', defaultInterior: 'saddle',
      caliperHex: 0xd91c2b,
    },
    cockpit: {
      cluster: 'analog', wheelStyle: 'round',
      eye: [-0.37, 1.15, 0.50], hoodEye: [0, 1.09, -1.04],
      fov: 58, lookPitch: -0.068, lookYaw: 0.0,
      dashOff: [0, -0.345, -0.88], wheelOff: [0, -0.275, -0.64], windshieldZ: -0.80, headerY: 0.34,
      dashColor: 0x1b1512, trimColor: 0x3b2f28, accentColor: 0xff7b36, seatColor: 0x6e3e20,
    },
  },
  // ---- C. SPORTS CARS ----
  {
    id: 'vipera-rs',
    name: 'Vipera RS',
    category: 'sports',
    price: 12500,
    tagline: 'Razor-edged coupe engineered for relentless corner transitions.',
    hp: 540, weightKg: 1390, drivetrain: 'RWD', engineType: '4.0L Flat-6',
    spec: {
      vmax: 83, accel: 9.0, brake: 19.6, rmax: 9.5, drag: 0.00019,
      ratios: [3.45, 2.24, 1.58, 1.22, 0.96, 0.77], reverse: 3.1, final: 4.00, wheelR: 0.34,
      idle: 950, redline: 8200, limiter: 8400, peak: 5900, range: 5200, engBrake: 3.4,
      shiftTime: 0.17, grip: 12.6, steerRate: 8.8, hsDamp: 0.64, latResp: 6.6, halfWidth: 1.00,
    },
    body: {
      shape: 'fastback', L: 4.54, W: 1.98, H: 1.28, wheelR: 0.35, wheelBase: 2.58, groundClear: 0.13,
      headStyle: 'prism', tailStyle: 'bar', exhaust: 'center-dual',
      defaultPaint: 'emerald', defaultFinish: 'pearl', defaultWheel: 'forged-y',
      defaultSpoiler: 'gt-wing', defaultBodyKit: 'street', defaultTint: 'light', defaultInterior: 'ivory',
      caliperHex: 0xf0ad1a,
    },
    cockpit: {
      cluster: 'hybrid', wheelStyle: 'gt3',
      eye: [-0.34, 1.08, 0.40], hoodEye: [0, 0.99, -0.92],
      fov: 60, lookPitch: -0.072, lookYaw: 0.0,
      dashOff: [0, -0.33, -0.84], wheelOff: [0, -0.26, -0.61], windshieldZ: -0.75, headerY: 0.33,
      dashColor: 0x1c1e24, trimColor: 0x454b57, accentColor: 0xf0ad1a, seatColor: 0x9c9282,
    },
  },
  {
    id: 'solis-coupe',
    name: 'Solis GT',
    category: 'sports',
    price: 16800,
    tagline: 'Long-hood grand tourer blending effortless speed with poise.',
    hp: 610, weightKg: 1470, drivetrain: 'RWD', engineType: '4.4L Twin-Turbo V8',
    spec: {
      vmax: 86, accel: 9.4, brake: 19.8, rmax: 10, drag: 0.00018,
      ratios: [3.35, 2.18, 1.54, 1.18, 0.94, 0.75], reverse: 3.1, final: 3.90, wheelR: 0.35,
      idle: 880, redline: 7800, limiter: 8000, peak: 5400, range: 5000, engBrake: 3.3,
      shiftTime: 0.16, grip: 12.8, steerRate: 8.6, hsDamp: 0.63, latResp: 6.5, halfWidth: 1.02,
    },
    body: {
      shape: 'targa', L: 4.62, W: 2.02, H: 1.26, wheelR: 0.35, wheelBase: 2.72, groundClear: 0.13,
      headStyle: 'twin-blade', tailStyle: 'c-shape', exhaust: 'quad',
      defaultPaint: 'crimson', defaultFinish: 'pearl', defaultWheel: 'turbine',
      defaultSpoiler: 'lip', defaultBodyKit: 'stock', defaultTint: 'smoke', defaultInterior: 'crimson',
      caliperHex: 0xedf1f6,
    },
    cockpit: {
      cluster: 'chrono', wheelStyle: 'flat-bottom',
      eye: [-0.35, 1.06, 0.46], hoodEye: [0, 0.97, -1.02],
      fov: 59, lookPitch: -0.070, lookYaw: 0.0,
      dashOff: [0, -0.335, -0.85], wheelOff: [0, -0.265, -0.62], windshieldZ: -0.76, headerY: 0.33,
      dashColor: 0x131317, trimColor: 0x2e3139, accentColor: 0xff3b52, seatColor: 0x7d1724,
    },
  },
  // ---- D. SUPERCARS ----
  {
    id: 'tempest-v10',
    name: 'Tempest V10',
    category: 'supercar',
    price: 28000,
    tagline: 'Mid-engine wedge supercar screaming past 8,500 RPM.',
    hp: 710, weightKg: 1350, drivetrain: 'AWD', engineType: '5.2L NA V10',
    spec: {
      vmax: 93, accel: 10.6, brake: 21.4, rmax: 10, drag: 0.00016,
      ratios: [3.3, 2.12, 1.48, 1.14, 0.90, 0.72], reverse: 3.0, final: 3.85, wheelR: 0.35,
      idle: 1050, redline: 8600, limiter: 8800, peak: 6500, range: 5600, engBrake: 3.8,
      shiftTime: 0.13, grip: 13.8, steerRate: 9.2, hsDamp: 0.56, latResp: 7.2, halfWidth: 1.05,
    },
    body: {
      shape: 'mid-v10', L: 4.56, W: 2.08, H: 1.16, wheelR: 0.35, wheelBase: 2.66, groundClear: 0.11,
      headStyle: 'fang', tailStyle: 'hex', exhaust: 'center-tri',
      defaultPaint: 'solar-gold', defaultFinish: 'metallic', defaultWheel: 'forged-y',
      defaultSpoiler: 'swan-neck', defaultBodyKit: 'widebody', defaultTint: 'limo', defaultInterior: 'carbon-gold',
      caliperHex: 0xffc842,
    },
    cockpit: {
      cluster: 'race-hud', wheelStyle: 'gt3',
      eye: [-0.34, 1.00, 0.26], hoodEye: [0, 0.89, -1.04],
      fov: 61, lookPitch: -0.062, lookYaw: 0.0,
      dashOff: [0, -0.32, -0.82], wheelOff: [0, -0.25, -0.59], windshieldZ: -0.74, headerY: 0.33,
      dashColor: 0x0e0f12, trimColor: 0x524220, accentColor: 0xffc842, seatColor: 0x181a1e,
    },
  },
  {
    id: 'obsidian-gt',
    name: 'Obsidian GT',
    category: 'supercar',
    price: 36500,
    tagline: 'Carbon-sculpted stealth weapon engineered for highway dominance.',
    hp: 785, weightKg: 1310, drivetrain: 'RWD', engineType: '4.0L Twin-Turbo V8',
    spec: {
      vmax: 97, accel: 11.2, brake: 22.0, rmax: 10, drag: 0.00015,
      ratios: [3.25, 2.08, 1.46, 1.12, 0.88, 0.70], reverse: 3.0, final: 3.80, wheelR: 0.35,
      idle: 1000, redline: 8400, limiter: 8600, peak: 6200, range: 5400, engBrake: 3.7,
      shiftTime: 0.12, grip: 14.2, steerRate: 9.4, hsDamp: 0.54, latResp: 7.4, halfWidth: 1.07,
    },
    body: {
      shape: 'wedge-gt', L: 4.64, W: 2.10, H: 1.24, wheelR: 0.35, wheelBase: 2.70, groundClear: 0.12,
      headStyle: 'laser-bar', tailStyle: 'twin-blade', exhaust: 'top-exit',
      defaultPaint: 'titanium', defaultFinish: 'pearl', defaultWheel: 'forged-y',
      defaultSpoiler: 'lip', defaultBodyKit: 'street', defaultTint: 'smoke', defaultInterior: 'crimson',
      caliperHex: 0xd91c2b,
    },
    cockpit: {
      cluster: 'digital', wheelStyle: 'yoke',
      eye: [-0.33, 0.98, 0.22], hoodEye: [0, 0.86, -1.08],
      fov: 62, lookPitch: -0.060, lookYaw: 0.0,
      dashOff: [0, -0.315, -0.81], wheelOff: [0, -0.245, -0.58], windshieldZ: -0.73, headerY: 0.325,
      dashColor: 0x0d0f13, trimColor: 0x262930, accentColor: 0xff2b45, seatColor: 0x6b1420,
    },
  },
  // ---- E. HYPERCARS ----
  {
    id: 'zenith-x9',
    name: 'Zenith X-9',
    category: 'hypercar',
    price: 58000,
    tagline: 'Active-aero track hypercar built to shatter every speed record.',
    hp: 1020, weightKg: 1260, drivetrain: 'AWD', engineType: '6.5L Hybrid V12',
    spec: {
      vmax: 106, accel: 12.6, brake: 23.8, rmax: 11, drag: 0.00013,
      ratios: [3.15, 2.02, 1.42, 1.09, 0.85, 0.67], reverse: 3.0, final: 3.70, wheelR: 0.36,
      idle: 1100, redline: 9000, limiter: 9200, peak: 6900, range: 6000, engBrake: 4.0,
      shiftTime: 0.10, grip: 15.2, steerRate: 9.8, hsDamp: 0.48, latResp: 7.9, halfWidth: 1.08,
    },
    body: {
      shape: 'track-aero', L: 4.72, W: 2.16, H: 1.11, wheelR: 0.36, wheelBase: 2.74, groundClear: 0.095,
      headStyle: 'matrix-bar', tailStyle: 'bar', exhaust: 'center-tri',
      defaultPaint: 'acid-lime', defaultFinish: 'pearl', defaultWheel: 'aero-blade',
      defaultSpoiler: 'swan-neck', defaultBodyKit: 'track', defaultTint: 'limo', defaultInterior: 'obsidian',
      caliperHex: 0x8de01f,
    },
    cockpit: {
      cluster: 'race-hud', wheelStyle: 'yoke',
      eye: [-0.32, 0.96, 0.20], hoodEye: [0, 0.84, -1.14],
      fov: 62, lookPitch: -0.056, lookYaw: 0.0,
      dashOff: [0, -0.31, -0.80], wheelOff: [0, -0.24, -0.57], windshieldZ: -0.72, headerY: 0.325,
      dashColor: 0x0b0e12, trimColor: 0x203025, accentColor: 0x8de01f, seatColor: 0x13161b,
    },
  },
  {
    id: 'eclipse-hyper',
    name: 'Eclipse Longtail',
    category: 'hypercar',
    price: 78000,
    tagline: 'Extended-tail land missile engineered for effortless 400+ km/h runs.',
    hp: 1280, weightKg: 1380, drivetrain: 'AWD', engineType: '8.0L Quad-Turbo W16',
    spec: {
      vmax: 114, accel: 13.4, brake: 24.5, rmax: 11, drag: 0.00011,
      ratios: [3.08, 1.96, 1.38, 1.06, 0.83, 0.65], reverse: 3.0, final: 3.55, wheelR: 0.37,
      idle: 950, redline: 8200, limiter: 8400, peak: 5800, range: 5600, engBrake: 4.1,
      shiftTime: 0.09, grip: 15.8, steerRate: 9.7, hsDamp: 0.45, latResp: 8.1, halfWidth: 1.10,
    },
    body: {
      shape: 'longtail', L: 4.98, W: 2.18, H: 1.12, wheelR: 0.37, wheelBase: 2.86, groundClear: 0.095,
      headStyle: 'prism', tailStyle: 'c-shape', exhaust: 'quad',
      defaultPaint: 'pearl-white', defaultFinish: 'pearl', defaultWheel: 'carbon-disc',
      defaultSpoiler: 'active-aero', defaultBodyKit: 'widebody', defaultTint: 'blue-irid', defaultInterior: 'alcantara-cyan',
      caliperHex: 0x00b8ff,
    },
    cockpit: {
      cluster: 'chrono', wheelStyle: 'flat-bottom',
      eye: [-0.33, 0.97, 0.28], hoodEye: [0, 0.86, -1.24],
      fov: 60, lookPitch: -0.060, lookYaw: 0.0,
      dashOff: [0, -0.32, -0.83], wheelOff: [0, -0.25, -0.60], windshieldZ: -0.75, headerY: 0.33,
      dashColor: 0x101822, trimColor: 0x2f435a, accentColor: 0x00e5ff, seatColor: 0x15273a,
    },
  },
  {
    id: 'quantum-r',
    name: 'Quantum R',
    category: 'hypercar',
    price: 110000,
    tagline: 'Experimental Le Mans-fin apex predator. The ultimate VOLT RUSH machine.',
    hp: 1550, weightKg: 1190, drivetrain: 'AWD', engineType: 'Tri-Motor Hybrid V12',
    spec: {
      vmax: 122, accel: 14.8, brake: 26.0, rmax: 12, drag: 0.00010,
      ratios: [3.00, 1.92, 1.35, 1.04, 0.81, 0.63], reverse: 3.0, final: 3.45, wheelR: 0.37,
      idle: 1150, redline: 9400, limiter: 9600, peak: 7200, range: 6400, engBrake: 4.4,
      shiftTime: 0.075, grip: 16.8, steerRate: 10.2, hsDamp: 0.42, latResp: 8.6, halfWidth: 1.12,
    },
    body: {
      shape: 'lemans-hyper', L: 4.86, W: 2.16, H: 1.18, wheelR: 0.36, wheelBase: 2.82, groundClear: 0.11,
      headStyle: 'laser-bar', tailStyle: 'hex', exhaust: 'top-exit',
      defaultPaint: 'sunset-orange', defaultFinish: 'pearl', defaultWheel: 'forged-y',
      defaultSpoiler: 'swan-neck', defaultBodyKit: 'street', defaultTint: 'smoke', defaultInterior: 'carbon-gold',
      caliperHex: 0xf2be18,
    },
    cockpit: {
      cluster: 'race-hud', wheelStyle: 'yoke',
      eye: [-0.30, 0.93, 0.18], hoodEye: [0, 0.81, -1.22],
      fov: 63, lookPitch: -0.052, lookYaw: 0.0,
      dashOff: [0, -0.305, -0.79], wheelOff: [0, -0.235, -0.56], windshieldZ: -0.71, headerY: 0.32,
      dashColor: 0x0a0b10, trimColor: 0x3b2c5c, accentColor: 0xb975ff, seatColor: 0x161224,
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
    plateText: 'VOLT 01',
  };
}

function cleanPlate(raw) {
  const s = String(raw || '').toUpperCase().replace(/[^A-Z0-9 -]/g, '').trim().slice(0, 8);
  return s || 'VOLT 01';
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
