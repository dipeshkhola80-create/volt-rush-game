import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LANE_W, LANES, LX } from './lanes.js';
import { shouldBarricadeOpen } from './toll-fuel.js';
export { LANE_W, LANES };
export const ROAD_W = LANE_W * LANES, SEG_L = 40, SEG_N = 14;
export const LOOP_SPAN = SEG_N * SEG_L;
export const PETROL_RING_OFFSET_X = ROAD_W / 2 + 5.8;
export const PETROL_RING_RADIUS = 3.2;

const SIGN_SPECS = [
  { text: 'BAR', bg: '#7f1620', fg: '#ffd659', border: '#f5b027' },
  { text: 'HOTEL', bg: '#183a6e', fg: '#ffffff', border: '#7eb7ff' },
  { text: 'RESTAURANT', bg: '#6e1919', fg: '#fff1d0', border: '#e8a84b' },
  { text: 'CAFE', bg: '#204a32', fg: '#f8f0d8', border: '#d9b25f' },
  { text: 'GARAGE', bg: '#1c2633', fg: '#ffcf3d', border: '#00d4ff' },
  { text: 'MARKET', bg: '#a63e18', fg: '#fff8ec', border: '#ffd080' },
  { text: 'BAKERY', bg: '#5a321e', fg: '#ffe7c4', border: '#d99a52' },
  { text: 'PHARMACY', bg: '#116354', fg: '#ffffff', border: '#6ef0d2' },
];

const FACADE_PALETTES = [
  { base: '#c9b49c', mortar: '#9e8872', trim: '#e5dac8', glassA: '#2e4e68', glassB: '#5c85a6', shop: '#3e2d25' },
  { base: '#a65c49', mortar: '#7f4131', trim: '#d8c9b8', glassA: '#2c4154', glassB: '#4f718f', shop: '#2b2220' },
  { base: '#d6d4cd', mortar: '#b2afa7', trim: '#f0eee8', glassA: '#2f5878', glassB: '#6a9ec4', shop: '#27313b' },
  { base: '#7d8fa0', mortar: '#5d6e7e', trim: '#b7c7d6', glassA: '#3d6d91', glassB: '#89c0e6', shop: '#202c38' },
];

// Simple deterministic PRNG so city skyline looks rich and repeatable
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRoadTexture(withCrosswalk = false) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const g = c.getContext('2d');

  // Rich daytime charcoal asphalt base
  g.fillStyle = '#383b42';
  g.fillRect(0, 0, 512, 1024);

  // Subtle darker tire-track bands along each lane
  for (let l = 0; l < LANES; l++) {
    const cx = (l + 0.5) * (512 / LANES);
    const grad = g.createLinearGradient(cx - 48, 0, cx + 48, 0);
    grad.addColorStop(0, 'rgba(20,22,26,0)');
    grad.addColorStop(0.28, 'rgba(20,22,26,0.22)');
    grad.addColorStop(0.5, 'rgba(20,22,26,0.06)');
    grad.addColorStop(0.72, 'rgba(20,22,26,0.22)');
    grad.addColorStop(1, 'rgba(20,22,26,0)');
    g.fillStyle = grad;
    g.fillRect(cx - 48, 0, 96, 1024);
  }

  // Fine asphalt grain via direct ImageData write (far faster than thousands of fillRect calls)
  const rnd = mulberry32(withCrosswalk ? 19 : 7);
  const img = g.getImageData(0, 0, 512, 1024);
  const d = img.data;
  for (let i = 0; i < 6500; i++) {
    const x = (rnd() * 511) | 0;
    const y = (rnd() * 1023) | 0;
    const v = 46 + ((rnd() * 34) | 0);
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const idx = (((y + dy) * 512) + (x + dx)) * 4;
        d[idx] = ((d[idx] * 133) + (v * 122)) >> 8;
        d[idx + 1] = ((d[idx + 1] * 133) + (v * 122)) >> 8;
        d[idx + 2] = ((d[idx + 2] * 133) + ((v + 3) * 122)) >> 8;
      }
    }
  }
  g.putImageData(img, 0, 0);

  // White shoulder edge lines + dashed white dividers across all 4 one-way lanes (no yellow center line)
  g.fillStyle = '#f2f2ef';
  g.fillRect(8, 0, 9, 1024);
  g.fillRect(495, 0, 9, 1024);
  for (let l = 1; l < LANES; l++) {
    const x = (512 * l) / LANES;
    g.fillStyle = '#f2f2ef';
    for (let k = 0; k < 4; k++) g.fillRect(x - 3.5, k * 256 + 24, 7, 104);
  }

  if (withCrosswalk) {
    // Crisp white zebra crosswalk near top of segment + full-width one-way stop bar
    g.fillStyle = 'rgba(245,245,240,0.92)';
    for (let x = 28; x < 484; x += 42) {
      g.fillRect(x, 120, 24, 96);
    }
    g.fillRect(28, 232, 456, 10);
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function makeSidewalkTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#c4c2bc';
  g.fillRect(0, 0, 256, 512);
  const rnd = mulberry32(42);
  const img = g.getImageData(0, 0, 256, 512);
  const d = img.data;
  for (let i = 0; i < 2000; i++) {
    const x = (rnd() * 253) | 0;
    const y = (rnd() * 509) | 0;
    const v = 172 + ((rnd() * 34) | 0);
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        const idx = (((y + dy) * 256) + (x + dx)) * 4;
        d[idx] = ((d[idx] * 166) + (v * 90)) >> 8;
        d[idx + 1] = ((d[idx + 1] * 166) + ((v - 2) * 90)) >> 8;
        d[idx + 2] = ((d[idx + 2] * 166) + ((v - 5) * 90)) >> 8;
      }
    }
  }
  g.putImageData(img, 0, 0);
  // Concrete paving slabs
  g.strokeStyle = 'rgba(95,94,90,0.45)';
  g.lineWidth = 2;
  for (let y = 0; y <= 512; y += 64) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke();
  }
  for (let x = 0; x <= 256; x += 64) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke();
  }
  // Red/white curb accent stripe right along the inner road edge
  g.fillStyle = '#d4d0c7';
  g.fillRect(0, 0, 12, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function makeFacadeTexture(paletteIdx) {
  const pal = FACADE_PALETTES[paletteIdx % FACADE_PALETTES.length];
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d');
  const rnd = mulberry32(101 + paletteIdx * 37);

  g.fillStyle = pal.base;
  g.fillRect(0, 0, 256, 512);

  // Subtle horizontal masonry/panel lines
  g.fillStyle = pal.mortar;
  for (let y = 0; y < 448; y += 16) {
    g.globalAlpha = 0.22;
    g.fillRect(0, y, 256, 1.5);
  }
  g.globalAlpha = 1;

  // Ground-floor storefront band
  const shopTop = 428;
  g.fillStyle = pal.shop;
  g.fillRect(0, shopTop, 256, 84);
  g.fillStyle = pal.trim;
  g.fillRect(0, shopTop - 8, 256, 10);
  // Display windows
  for (let i = 0; i < 3; i++) {
    const wx = 12 + i * 82;
    const wg = g.createLinearGradient(wx, shopTop + 14, wx, 504);
    wg.addColorStop(0, '#7ab0d8');
    wg.addColorStop(0.55, '#2b4760');
    wg.addColorStop(1, '#1a2736');
    g.fillStyle = wg;
    g.fillRect(wx, shopTop + 14, 68, 58);
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.fillRect(wx + 6, shopTop + 18, 12, 50);
    g.strokeStyle = pal.trim;
    g.lineWidth = 3;
    g.strokeRect(wx, shopTop + 14, 68, 58);
  }

  // Multi-story window grid
  const cols = 4;
  const rows = 8;
  const cellW = 256 / cols;
  const cellH = (shopTop - 22) / rows;
  for (let r = 0; r < rows; r++) {
    const y = 14 + r * cellH;
    // Subtle floor cornice band every 2 floors or under top floor
    if (r === 0 || r % 2 === 0) {
      g.fillStyle = pal.trim;
      g.globalAlpha = 0.65;
      g.fillRect(0, y - 4, 256, 4);
      g.globalAlpha = 1;
    }
    for (let col = 0; col < cols; col++) {
      const x = col * cellW + 11;
      const w = cellW - 22;
      const h = cellH - 14;
      // Window frame recess
      g.fillStyle = 'rgba(0,0,0,0.24)';
      g.fillRect(x - 2, y - 2, w + 4, h + 4);
      // Sky-reflective glass gradient
      const wg = g.createLinearGradient(x, y, x + w, y + h);
      const bright = rnd() > 0.35;
      wg.addColorStop(0, bright ? pal.glassB : pal.glassA);
      wg.addColorStop(0.55, pal.glassA);
      wg.addColorStop(1, '#1d2d3d');
      g.fillStyle = wg;
      g.fillRect(x, y, w, h);
      // Diagonal sky reflection glint
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.beginPath();
      g.moveTo(x + 3, y + h);
      g.lineTo(x + w * 0.45, y);
      g.lineTo(x + w * 0.65, y);
      g.lineTo(x + w * 0.22, y + h);
      g.closePath();
      g.fill();
      // Window mullions
      g.fillStyle = pal.trim;
      g.fillRect(x + w * 0.5 - 1, y, 2, h);
      g.fillRect(x, y + h * 0.58, w, 2);
      // Sill
      g.fillStyle = pal.trim;
      g.fillRect(x - 3, y + h, w + 6, 4);
    }
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function makeSignTexture(spec) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = spec.bg;
  g.fillRect(0, 0, 256, 96);
  g.strokeStyle = spec.border;
  g.lineWidth = 8;
  g.strokeRect(5, 5, 246, 86);
  g.fillStyle = spec.fg;
  g.font = '900 40px "Barlow Condensed", system-ui, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(spec.text, 128, 50);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeGantrySignTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#0c6b42';
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 6;
  g.strokeRect(6, 6, 500, 116);
  g.fillStyle = '#ffffff';
  g.font = '800 38px "Barlow Condensed", system-ui, Arial, sans-serif';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText('DOWNTOWN  ↑', 34, 46);
  g.fillStyle = '#ffd659';
  g.font = '700 26px system-ui, Arial, sans-serif';
  g.fillText('CITY CENTER · 2 KM', 34, 88);
  g.textAlign = 'right';
  g.fillStyle = '#ffffff';
  g.font = '800 32px system-ui, Arial, sans-serif';
  g.fillText('EXIT →', 476, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function makeStripedConeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ff5a1f';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#f8f9fa';
  g.fillRect(0, 20, 64, 12);
  g.fillRect(0, 42, 64, 9);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeBoardTexture(title, subtitle = '', opts = {}) {
  const w = opts.width || 768;
  const h = opts.height || 168;
  const bg = opts.bg || '#0c6b42';
  const fg = opts.fg || '#ffffff';
  const subFg = opts.subFg || '#ffd659';
  const border = opts.border || '#ffffff';
  const padX = 36;
  const maxTextW = w - padX * 2;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = border;
  g.lineWidth = 8;
  g.strokeRect(8, 8, w - 16, h - 16);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (subtitle) {
    g.fillStyle = fg;
    g.font = `900 ${opts.titlePx || 52}px "Barlow Condensed", system-ui, Arial, sans-serif`;
    g.fillText(title, w / 2, h * 0.37, maxTextW);
    g.fillStyle = subFg;
    g.font = `800 ${opts.subPx || 28}px system-ui, Arial, sans-serif`;
    g.fillText(subtitle, w / 2, h * 0.72, maxTextW);
  } else {
    g.fillStyle = fg;
    g.font = `900 ${opts.titlePx || 56}px "Barlow Condensed", system-ui, Arial, sans-serif`;
    g.fillText(title, w / 2, h / 2, maxTextW);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function makeChevronTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f5c218';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#181a1f';
  for (let i = -128; i < 256; i += 32) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 16, 0);
    g.lineTo(i + 16 + 128, 128);
    g.lineTo(i + 128, 128);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function makeRedWhiteBarTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 32;
  const g = c.getContext('2d');
  for (let x = 0; x < 256; x += 32) {
    g.fillStyle = ((x / 32) % 2 === 0) ? '#e11d2e' : '#f8fafc';
    g.fillRect(x, 0, 32, 32);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeTollRoadPaintTex() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 192);
  g.fillStyle = '#ffd12a';
  g.fillRect(16, 18, 480, 12);
  g.fillRect(16, 162, 480, 12);
  g.fillStyle = '#ffffff';
  g.font = '900 66px "Barlow Condensed", system-ui, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('SLOW · TOLL 100 VC', 256, 98);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeFuelPadTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(0, 195, 255, 0.95)';
  g.lineWidth = 14;
  g.beginPath();
  g.arc(128, 128, 112, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = 'rgba(0, 145, 255, 0.24)';
  g.beginPath();
  g.arc(128, 128, 102, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#e0f7ff';
  g.font = '900 44px "Barlow Condensed", system-ui, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('FUEL', 128, 108);
  g.fillStyle = '#7dd3fc';
  g.font = '800 22px system-ui, Arial, sans-serif';
  g.fillText('PARK · MAX 100 VC', 128, 148);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeRoadsideSign(tex, w, h, x, y, z, rotY = 0, poleH = 2.2) {
  const grp = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.55, metalness: 0.5 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, poleH, 8), poleMat);
  pole.position.set(0, poleH * 0.5, 0);
  grp.add(pole);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, 0.12),
    new THREE.MeshBasicMaterial({ map: tex })
  );
  board.position.set(0, poleH + h * 0.42, 0);
  grp.add(board);
  grp.position.set(x, y, z);
  grp.rotation.y = rotY;
  return grp;
}

// Segment assignments across the 14-segment (560 m) endless Indian highway loop.
// Player spawns on i = 2 (z = 0) and travels toward -z (arriving at i = 3, 4, 5, ...).
const SEG_TOLL_NOTICE = 3;   // "TOLL PLAZA 100M AHEAD" gantry notice board (40 m ahead of spawn)
const SEG_PETROL_PUMP = 4;   // Roadside Indian petrol pump on right side
const SEG_TOLL_PLAZA = 6;    // Full-width NH-48 Toll Plaza (120 m past notice board)
const SEG_DHABA = 8;         // Roadside Indian Highway Dhaba on right side
const SEG_TUNNEL_NOTICE = 9; // "TUNNEL 80M AHEAD" gantry notice board
const SEG_FLYOVER = 10;      // Elevated concrete flyover crossing over highway
const SEG_TUNNEL_A = 11;     // Enclosed concrete highway tunnel entry segment
const SEG_TUNNEL_B = 12;     // Enclosed concrete highway tunnel exit segment
const SEG_SPEED_SIGN = 13;   // "SPEED LIMIT 100 · DRIVE SAFE" gantry board
const NO_CROSSWALK_SEGS = new Set([SEG_TOLL_PLAZA, SEG_FLYOVER, SEG_TUNNEL_A, SEG_TUNNEL_B]);

export class Road {
  constructor(scene, opts = {}) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.segs = [];
    this.sceneryBuilt = false;
    this.tollActive = false;
    this.tollPlazaGroup = null;
    this.tollNoticeGroup = null;
    this.tollThankYouGroup = null;
    this.tollBarricades = [];
    this.petrolRing = null;
    this.petrolRingTimer = 0;

    const roadTex = makeRoadTexture(false);
    const roadCrossTex = makeRoadTexture(true);
    const sidewalkTex = makeSidewalkTexture();

    const m = {
      road: new THREE.MeshStandardMaterial({ map: roadTex, color: 0xffffff, roughness: 0.86, metalness: 0.04 }),
      roadCross: new THREE.MeshStandardMaterial({ map: roadCrossTex, color: 0xffffff, roughness: 0.86, metalness: 0.04 }),
      ground: new THREE.MeshStandardMaterial({ color: 0x6e7276, roughness: 0.96 }),
      sidewalk: new THREE.MeshStandardMaterial({ map: sidewalkTex, color: 0xffffff, roughness: 0.88 }),
      curb: new THREE.MeshStandardMaterial({ color: 0xb6b4ae, roughness: 0.82 }),
      trim: new THREE.MeshStandardMaterial({ color: 0xd8d3c9, roughness: 0.65 }),
      skyline: new THREE.MeshStandardMaterial({ color: 0x8ea3ba, roughness: 0.45, metalness: 0.22 }),
      pole: new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.48, metalness: 0.6 }),
      lamp: new THREE.MeshBasicMaterial({ color: 0xfff0c8 }),
      trunk: new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.92 }),
      leaf: new THREE.MeshStandardMaterial({ color: 0x2f6d34, roughness: 0.88 }),
      leafHi: new THREE.MeshStandardMaterial({ color: 0x458b3c, roughness: 0.86 }),
      planter: new THREE.MeshStandardMaterial({ color: 0x9b9992, roughness: 0.85 }),
      awningRed: new THREE.MeshStandardMaterial({ color: 0x9e242b, roughness: 0.82 }),
      awningGreen: new THREE.MeshStandardMaterial({ color: 0x1e6040, roughness: 0.82 }),
      awningBlue: new THREE.MeshStandardMaterial({ color: 0x1c4a82, roughness: 0.82 }),
      coneBase: new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.9 }),
      sigBox: new THREE.MeshStandardMaterial({ color: 0x1f2228, roughness: 0.55, metalness: 0.3 }),
      sigGreen: new THREE.MeshBasicMaterial({ color: 0x22ff66 }),
      sigRed: new THREE.MeshBasicMaterial({ color: 0x3d1414 }),
      windowGlow: new THREE.MeshStandardMaterial({ color: 0x2d435a, emissive: 0xffd591, emissiveIntensity: 0.05, roughness: 0.25, metalness: 0.5 }),
    };
    this.mats = m;

    const g = {
      road: new THREE.PlaneGeometry(ROAD_W, SEG_L),
      ground: new THREE.PlaneGeometry(240, SEG_L),
      sidewalk: new THREE.BoxGeometry(5.8, 0.16, SEG_L),
      curb: new THREE.BoxGeometry(0.32, 0.22, SEG_L),
    };

    for (let i = 0; i < SEG_N; i++) {
      const s = new THREE.Group();
      const hasCross = i % 3 === 0 && !NO_CROSSWALK_SEGS.has(i);
      const r = new THREE.Mesh(g.road, hasCross ? m.roadCross : m.road);
      r.rotation.x = -Math.PI / 2;
      r.receiveShadow = true;
      s.add(r);

      const gr = new THREE.Mesh(g.ground, m.ground);
      gr.rotation.x = -Math.PI / 2;
      gr.position.y = -0.04;
      s.add(gr);

      const baseGeos = { sidewalk: [], curb: [] };
      for (const side of [-1, 1]) {
        if (side === 1 && i === SEG_PETROL_PUMP) continue;
        baseGeos.sidewalk.push(g.sidewalk.clone().translate(side * (ROAD_W / 2 + 2.9), 0.08, 0));
        baseGeos.curb.push(g.curb.clone().translate(side * (ROAD_W / 2 + 0.16), 0.11, 0));
      }
      for (const k in baseGeos) {
        if (!baseGeos[k].length) continue;
        const merged = mergeGeometries(baseGeos[k]);
        if (merged) s.add(new THREE.Mesh(merged, m[k]));
      }

      s.position.z = 2 * SEG_L - i * SEG_L;
      this.group.add(s);
      this.segs.push(s);
    }

    if (!opts.deferScenery) this.ensureScenery();
  }

  // Builds buildings, trees, storefronts, awnings, streetlights, cones & gantries on demand or in background idle time.
  ensureScenery() {
    if (this.sceneryBuilt) return false;
    this.sceneryBuilt = true;

    const m = this.mats;
    m.cone = new THREE.MeshStandardMaterial({ map: makeStripedConeTexture(), color: 0xffffff, roughness: 0.55 });

    const facadeMats = FACADE_PALETTES.map((_, idx) =>
      new THREE.MeshStandardMaterial({
        map: makeFacadeTexture(idx),
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.08,
      })
    );
    const signMats = SIGN_SPECS.map(spec =>
      new THREE.MeshStandardMaterial({
        map: makeSignTexture(spec),
        emissive: new THREE.Color(spec.bg),
        emissiveIntensity: 0.14,
        roughness: 0.35,
        metalness: 0.1,
      })
    );
    const gantrySignMat = new THREE.MeshStandardMaterial({
      map: makeGantrySignTexture(),
      roughness: 0.38,
      metalness: 0.15,
    });

    const tollNoticeMat = new THREE.MeshBasicMaterial({ map: makeBoardTexture('TOLL PLAZA AHEAD', '100 VC · SLOW DOWN & PASS', { bg: '#0c6b42', subFg: '#ffd659', titlePx: 44 }) });
    const tollFasciaMat = new THREE.MeshBasicMaterial({ map: makeBoardTexture('NH-48  TOLL PLAZA', '100 VC  ·  SLOW DOWN  ·  4 LANES', { bg: '#0d47a1', fg: '#ffffff', subFg: '#ffcb2b', border: '#ffcb2b', width: 768, height: 144, titlePx: 54, subPx: 26 }) });
    const tunnelNoticeMat = new THREE.MeshBasicMaterial({ map: makeBoardTexture('TUNNEL 80M AHEAD', 'SWITCH ON HEADLIGHTS', { bg: '#d97706', fg: '#111827', subFg: '#ffffff', border: '#111827', titlePx: 44 }) });
    const tunnelPortalMat = new THREE.MeshBasicMaterial({ map: makeBoardTexture('HIGHWAY TUNNEL · 80M', 'HEADLIGHTS ON · NO OVERTAKE', { bg: '#1e293b', fg: '#ffcb2b', subFg: '#e2e8f0', border: '#f59e0b', width: 640, height: 128, titlePx: 40, subPx: 22 }) });
    const flyoverSignMat = new THREE.MeshBasicMaterial({ map: makeBoardTexture('FLYOVER · NH-48', 'EXPRESSWAY OVERPASS', { bg: '#0c6b42', fg: '#ffffff', subFg: '#ffd659', border: '#ffffff', width: 512, height: 120, titlePx: 40, subPx: 22 }) });
    const speedLimitMat = new THREE.MeshBasicMaterial({ map: makeBoardTexture('SPEED LIMIT 100 KM/H', 'HEAVY VEHICLES KEEP RIGHT', { bg: '#0c6b42', fg: '#ffffff', subFg: '#ffd659', border: '#ffffff', titlePx: 40, subPx: 22 }) });
    const dhabaSignMat = new THREE.MeshBasicMaterial({ map: makeBoardTexture('HIGHWAY DHABA', 'CHAI · PARATHA · 24 HRS', { bg: '#991b1b', fg: '#ffd659', subFg: '#ffffff', border: '#fbbf24', width: 512, height: 160, titlePx: 52, subPx: 26 }) });
    const pumpTotemTex = makeBoardTexture('PETROL PUMP', 'PARK IN BLUE RING · MAX 100 VC', { bg: '#0369a1', fg: '#ffffff', subFg: '#fde047', border: '#38bdf8', width: 256, height: 192, titlePx: 32, subPx: 17 });
    const pumpFasciaMat = new THREE.MeshBasicMaterial({ map: makeBoardTexture('FUEL STATION · PARK IN BLUE RING', 'PETROL · MAX 100 VC FULL TANK', { bg: '#0369a1', fg: '#ffffff', subFg: '#fde047', border: '#38bdf8', width: 640, height: 112, titlePx: 36, subPx: 22 }) });
    const chevronMat = new THREE.MeshStandardMaterial({ map: makeChevronTexture(), roughness: 0.6 });
    const barMat = new THREE.MeshStandardMaterial({ map: makeRedWhiteBarTex(), roughness: 0.4, metalness: 0.1 });
    const tollPaintMat = new THREE.MeshBasicMaterial({ map: makeTollRoadPaintTex(), transparent: true, depthWrite: false });
    const fuelPadMat = new THREE.MeshBasicMaterial({ map: makeFuelPadTex(), transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const tollThankYouTex = makeBoardTexture('THANK YOU', '100 VC PAID · DRIVE SAFE', { bg: '#0c6b42', fg: '#ffffff', subFg: '#ffd659', width: 256, height: 128, titlePx: 34, subPx: 20 });

    const matConcrete = new THREE.MeshStandardMaterial({ color: 0x9fa5ad, roughness: 0.9, metalness: 0.05 });
    const matConcreteDark = new THREE.MeshStandardMaterial({ color: 0x5c6470, roughness: 0.92, metalness: 0.05 });
    const matTunnelWall = new THREE.MeshStandardMaterial({ color: 0xcbd2da, roughness: 0.85, metalness: 0.02 });
    const matTunnelLower = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.9 });
    const matLedStrip = new THREE.MeshBasicMaterial({ color: 0xf8fbff });
    const matWarmBulb = new THREE.MeshBasicMaterial({ color: 0xffe082 });
    const matApron = new THREE.MeshStandardMaterial({ color: 0x7a7670, roughness: 0.96 });
    const matDirtApron = new THREE.MeshStandardMaterial({ color: 0x9c8262, roughness: 0.98 });
    const matTinRoof = new THREE.MeshStandardMaterial({ color: 0xa63a24, roughness: 0.72, metalness: 0.25 });
    const matSaffron = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 });
    const matFuelBlue = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.15 });
    const matFuelRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.15 });
    const matBoothWhite = new THREE.MeshStandardMaterial({ color: 0xeff2f6, roughness: 0.55 });
    const matBoothGlass = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.18, metalness: 0.5 });
    const matWood = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.88 });
    const matPlazaRoof = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.48, metalness: 0.2 });

    const g = {
      pole: new THREE.CylinderGeometry(0.09, 0.13, 6.8, 7),
      arm: new THREE.BoxGeometry(1.9, 0.11, 0.11),
      lamp: new THREE.BoxGeometry(0.65, 0.16, 0.28),
      planter: new THREE.BoxGeometry(1.4, 0.38, 1.4),
      trunk: new THREE.CylinderGeometry(0.14, 0.22, 2.4, 6),
      leaf: new THREE.DodecahedronGeometry(1.55, 0),
      leafHi: new THREE.DodecahedronGeometry(1.1, 0),
      cone: new THREE.ConeGeometry(0.22, 0.68, 8),
      coneBase: new THREE.BoxGeometry(0.46, 0.08, 0.46),
      gantryPost: new THREE.CylinderGeometry(0.18, 0.24, 7.6, 8),
      gantryBar: new THREE.BoxGeometry(ROAD_W + 2.4, 0.36, 0.34),
      gantrySign: new THREE.BoxGeometry(5.8, 1.55, 0.16),
      sigBox: new THREE.BoxGeometry(0.46, 1.15, 0.34),
      sigLens: new THREE.CircleGeometry(0.13, 10),
    };

    const addGantryWithSign = (s, P, addG, signMat, gz = 6, signW = 7.4, signH = 1.85) => {
      const postX = ROAD_W / 2 + 1.0;
      addG('pole', g.gantryPost.clone().translate(-postX, 3.8, gz));
      addG('pole', g.gantryPost.clone().translate(postX, 3.8, gz));
      addG('pole', g.gantryBar.clone().translate(0, 7.4, gz));
      const sign = new THREE.Mesh(new THREE.BoxGeometry(signW, signH, 0.18), signMat);
      sign.position.set(0, 7.75, gz + 0.26);
      s.add(sign);
    };

    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const rnd = mulberry32(2026);

    for (let i = 0; i < this.segs.length; i++) {
      const s = this.segs[i];
      const hasCross = i % 3 === 0 && !NO_CROSSWALK_SEGS.has(i);
      const isTunnel = i === SEG_TUNNEL_A || i === SEG_TUNNEL_B;
      const isTollPlaza = i === SEG_TOLL_PLAZA;
      const isFlyover = i === SEG_FLYOVER;
      const isPetrolPump = i === SEG_PETROL_PUMP;
      const isDhaba = i === SEG_DHABA;

      const P = {
        trim: [], skyline: [], pole: [], lamp: [],
        trunk: [], leaf: [], leafHi: [], planter: [],
        awningRed: [], awningGreen: [], awningBlue: [],
        cone: [], coneBase: [], sigBox: [], sigGreen: [], sigRed: [], windowGlow: [],
      };
      const addG = (k, geo) => P[k].push(geo);

      if (!isTunnel) {
        for (const side of [-1, 1]) {
          // Clear right-side streetlamps & trees where Petrol Pump or Dhaba forecourts open up
          const clearForLandmark = side === 1 && (isPetrolPump || isDhaba);

          if (!isTollPlaza && !isFlyover && !clearForLandmark) {
            const pzList = side > 0 ? [-10, 10] : [0, -18];
            for (const pz of pzList) {
              const px = side * (ROAD_W / 2 + 0.55);
              addG('pole', g.pole.clone().translate(px, 3.4 + 0.16, pz));
              addG('pole', g.arm.clone().translate(px - side * 0.9, 6.72 + 0.16, pz));
              addG('lamp', g.lamp.clone().translate(px - side * 1.65, 6.62 + 0.16, pz));
            }
          }

          if (!clearForLandmark && !isTollPlaza) {
            for (let t = 0; t < 2; t++) {
              const tz = t === 0 ? -10 + (rnd() - 0.5) * 4 : 10 + (rnd() - 0.5) * 4;
              const tx = side * (ROAD_W / 2 + 1.85);
              const sc = 0.86 + rnd() * 0.34;
              addG('planter', g.planter.clone().translate(tx, 0.35, tz));
              addG('trunk', g.trunk.clone().scale(sc, sc, sc).translate(tx, 0.54 + 1.15 * sc, tz));
              addG('leaf', g.leaf.clone().scale(sc * 0.95, sc * 0.82, sc * 0.95).translate(tx, 0.54 + 2.6 * sc, tz));
              addG('leafHi', g.leafHi.clone().scale(sc * 0.85, sc * 0.85, sc * 0.85).translate(tx - side * 0.55 * sc, 0.54 + 3.05 * sc, tz + 0.45 * sc));
              addG('leafHi', g.leafHi.clone().scale(sc * 0.78, sc * 0.78, sc * 0.78).translate(tx + side * 0.45 * sc, 0.54 + 2.85 * sc, tz - 0.55 * sc));
            }
          }

          if (!clearForLandmark && !isTollPlaza) {
            let zCursor = -SEG_L / 2;
            while (zCursor < SEG_L / 2 - 2) {
              const bw = 10 + rnd() * 6.5;
              const bz = zCursor + bw * 0.5;
              if (bz > SEG_L / 2) break;
              const bh = 11 + rnd() * 20;
              const bd = 10 + rnd() * 4;
              const setback = ROAD_W / 2 + 5.8 + rnd() * 1.4;
              const bx = side * (setback + bd * 0.5);
              const fMat = facadeMats[(i + Math.floor(rnd() * facadeMats.length)) % facadeMats.length];

              const bMesh = new THREE.Mesh(unitBox, fMat);
              bMesh.scale.set(bd, bh, bw - 0.6);
              bMesh.position.set(bx, bh * 0.5, bz);
              s.add(bMesh);

              addG('trim', unitBox.clone().scale(bd + 0.55, 0.65, bw - 0.1).translate(bx, bh + 0.25, bz));
              if (rnd() > 0.45) {
                addG('trim', unitBox.clone().scale(bd * 0.55, 2.2, (bw - 2) * 0.5).translate(bx + side * 1.2, bh + 1.5, bz));
              }

              const awRoll = rnd();
              if (awRoll > 0.35) {
                const awKey = awRoll > 0.74 ? 'awningRed' : awRoll > 0.54 ? 'awningGreen' : 'awningBlue';
                const awDepth = 1.05;
                const faceX = side * (setback - awDepth * 0.38);
                const aw = new THREE.BoxGeometry(awDepth, 0.16, Math.max(4, bw - 3.2));
                aw.rotateZ(side * 0.22);
                aw.translate(faceX, 3.35, bz);
                addG(awKey, aw);
              }

              if (rnd() > 0.3) {
                const sMat = signMats[Math.floor(rnd() * signMats.length)];
                const vertical = rnd() > 0.48;
                const signGeo = vertical ? new THREE.BoxGeometry(1.6, 2.6, 0.22) : new THREE.BoxGeometry(0.24, 1.3, 4.2);
                const signMesh = new THREE.Mesh(signGeo, sMat);
                const sx = side * (setback - (vertical ? 1.0 : 0.18));
                const sy = vertical ? 5.6 + rnd() * 2.4 : 4.25;
                signMesh.position.set(sx, sy, bz + (vertical ? (bw * 0.34) * (rnd() > 0.5 ? 1 : -1) : 0));
                s.add(signMesh);
              }

              if (rnd() > 0.65) {
                addG('windowGlow', unitBox.clone().scale(0.18, bh * 0.65, 0.45).translate(side * (setback - 0.08), bh * 0.52, bz));
              }

              zCursor += bw + 0.5;
            }
          }

          if (!isTollPlaza && (i % 2 === 0 || rnd() > 0.35)) {
            const th = 32 + rnd() * 30;
            const tw = 12 + rnd() * 8;
            const td = 12 + rnd() * 6;
            addG('skyline', unitBox.clone().scale(td, th, tw).translate(side * (ROAD_W / 2 + 28 + rnd() * 10), th * 0.5, (rnd() - 0.5) * 20));
          }

          if (hasCross && side === 1) {
            for (let cIdx = 0; cIdx < 3; cIdx++) {
              const cz = -12 + cIdx * 5.2;
              const cx = side * (ROAD_W / 2 + 0.28);
              addG('coneBase', g.coneBase.clone().translate(cx, 0.22, cz));
              addG('cone', g.cone.clone().translate(cx, 0.58, cz));
            }
          }
        }
      }

      // --- INDIAN HIGHWAY NOTICE BOARDS & LANDMARKS ---
      if (i === SEG_TOLL_NOTICE) {
        const ng = new THREE.Group();
        const postX = ROAD_W / 2 + 1.0;
        const pL = new THREE.Mesh(g.gantryPost, m.pole); pL.position.set(-postX, 3.8, 6); ng.add(pL);
        const pR = new THREE.Mesh(g.gantryPost, m.pole); pR.position.set(postX, 3.8, 6); ng.add(pR);
        const bar = new THREE.Mesh(g.gantryBar, m.pole); bar.position.set(0, 7.4, 6); ng.add(bar);
        const sign = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.0, 0.18), tollNoticeMat);
        sign.position.set(0, 7.75, 6.26); ng.add(sign);
        ng.visible = this.tollActive;
        this.tollNoticeGroup = ng;
        s.add(ng);
      } else if (i === SEG_TUNNEL_NOTICE) {
        addGantryWithSign(s, P, addG, tunnelNoticeMat, 4, 8.0, 2.0);
      } else if (i === SEG_SPEED_SIGN) {
        addGantryWithSign(s, P, addG, speedLimitMat, 0, 7.6, 1.85);
      } else if (i === 1) {
        addGantryWithSign(s, P, addG, gantrySignMat, 6, 5.2, 1.35);
        for (const lx of [-3.4, 3.4]) {
          addG('sigBox', g.sigBox.clone().translate(lx, 6.65, 6.2));
          addG('sigRed', g.sigLens.clone().translate(lx, 6.98, 6.38));
          addG('sigGreen', g.sigLens.clone().translate(lx, 6.32, 6.38));
        }
      }

      if (i === 7) {
        const ty = makeRoadsideSign(tollThankYouTex, 3.2, 1.5, ROAD_W / 2 + 2.4, 0.16, 4, 0, 2.4);
        ty.visible = this.tollActive;
        this.tollThankYouGroup = ty;
        s.add(ty);
      }

      // 1) PETROL PUMP (right side forecourt with seamless flush entry & glowing blue fueling ring)
      if (isPetrolPump) {
        const apron = new THREE.Mesh(new THREE.BoxGeometry(20, 0.08, 38), matApron);
        apron.position.set(ROAD_W / 2 + 9.9, 0.01, 0);
        apron.receiveShadow = true;
        s.add(apron);
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.72, 17.5), matBoothWhite);
        canopy.position.set(ROAD_W / 2 + 8.9, 5.35, -1);
        s.add(canopy);
        const fasciaFront = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.96, 0.25), pumpFasciaMat);
        fasciaFront.position.set(ROAD_W / 2 + 8.9, 5.45, 7.85);
        s.add(fasciaFront);
        const fasciaRoad = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.85, 17.7), matFuelBlue);
        fasciaRoad.position.set(ROAD_W / 2 + 3.4, 5.42, -1);
        s.add(fasciaRoad);
        const fasciaStripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 17.75), matSaffron);
        fasciaStripe.position.set(ROAD_W / 2 + 3.38, 5.05, -1);
        s.add(fasciaStripe);
        for (const px of [ROAD_W / 2 + 12.6]) {
          for (const pz of [-7.4, 5.4]) {
            const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.1, 0.55), matBoothWhite);
            col.position.set(px, 2.55, pz);
            s.add(col);
          }
        }
        for (const pz of [-4.4, 2.4]) {
          const isl = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.28, 4.2), matConcrete);
          isl.position.set(ROAD_W / 2 + 9.4, 0.20, pz);
          s.add(isl);
          for (const dz of [-1.2, 1.2]) {
            const pump = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.75, 0.85), dz < 0 ? matFuelRed : matFuelBlue);
            pump.position.set(ROAD_W / 2 + 9.4, 1.12, pz + dz);
            s.add(pump);
            const screen = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.42, 0.55), matWarmBulb);
            screen.position.set(ROAD_W / 2 + 9.4, 1.52, pz + dz);
            s.add(screen);
          }
        }
        const padMesh = new THREE.Mesh(new THREE.PlaneGeometry(PETROL_RING_RADIUS * 2.1, PETROL_RING_RADIUS * 2.1), fuelPadMat);
        padMesh.rotation.x = -Math.PI / 2;
        padMesh.position.set(PETROL_RING_OFFSET_X, 0.08, -1);
        s.add(padMesh);
        const outerRingMat = new THREE.MeshBasicMaterial({ color: 0x00c8ff, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
        const outerRing = new THREE.Mesh(new THREE.RingGeometry(PETROL_RING_RADIUS - 0.24, PETROL_RING_RADIUS + 0.08, 40), outerRingMat);
        outerRing.rotation.x = -Math.PI / 2;
        outerRing.position.set(PETROL_RING_OFFSET_X, 0.11, -1);
        s.add(outerRing);
        const beaconMat = new THREE.MeshBasicMaterial({ color: 0x00b4ff, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
        const beacon = new THREE.Mesh(new THREE.CylinderGeometry(PETROL_RING_RADIUS, PETROL_RING_RADIUS, 1.45, 36, 1, true), beaconMat);
        beacon.position.set(PETROL_RING_OFFSET_X, 0.78, -1);
        s.add(beacon);
        this.petrolRing = { outerRing, outerRingMat, beacon, beaconMat };

        for (const lx of [ROAD_W / 2 + 6.4, ROAD_W / 2 + 11.2]) {
          const led = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 13.5), matLedStrip);
          led.position.set(lx, 4.96, -1);
          s.add(led);
        }
        const office = new THREE.Mesh(new THREE.BoxGeometry(4.8, 3.8, 12), matBoothWhite);
        office.position.set(ROAD_W / 2 + 16.9, 1.9, -1);
        s.add(office);
        const officeTrim = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.55, 12.2), matFuelBlue);
        officeTrim.position.set(ROAD_W / 2 + 16.9, 3.65, -1);
        s.add(officeTrim);
        const totem = makeRoadsideSign(pumpTotemTex, 3.0, 2.25, ROAD_W / 2 + 2.6, 0.06, 14.5, 0, 3.8);
        s.add(totem);
      }

      // 2) TOLL PLAZA (gated by 3–4 km spacing; animated red/white lane barricades + speed bumps + brake paint)
      if (isTollPlaza) {
        const tg = new THREE.Group();
        const canopyW = ROAD_W + 7.6;
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(canopyW, 1.35, 10.5), matPlazaRoof);
        canopy.position.set(0, 8.2, 0);
        tg.add(canopy);
        const trimBand = new THREE.Mesh(new THREE.BoxGeometry(canopyW + 0.2, 0.28, 10.7), matSaffron);
        trimBand.position.set(0, 7.62, 0);
        tg.add(trimBand);
        const frontBoard = new THREE.Mesh(new THREE.BoxGeometry(13.6, 1.8, 0.24), tollFasciaMat);
        frontBoard.position.set(0, 9.28, 5.38);
        tg.add(frontBoard);

        for (const side of [-1, 1]) {
          const bx = side * (ROAD_W / 2 + 2.15);
          const pillarF = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 7.6, 10), matConcrete);
          pillarF.position.set(bx, 3.8, 3.6);
          tg.add(pillarF);
          const pillarB = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 7.6, 10), matConcrete);
          pillarB.position.set(bx, 3.8, -3.6);
          tg.add(pillarB);
          const booth = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.75, 4.4), matBoothWhite);
          booth.position.set(bx, 1.45, 0);
          tg.add(booth);
          const boothStripe = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.45, 4.48), matSaffron);
          boothStripe.position.set(bx, 0.75, 0);
          tg.add(boothStripe);
          const boothWin = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.95, 2.6), matBoothGlass);
          boothWin.position.set(bx, 1.95, 0);
          tg.add(boothWin);
          const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.24, 4.8), matPlazaRoof);
          boothRoof.position.set(bx, 2.92, 0);
          tg.add(boothRoof);
        }

        this.tollBarricades = [];
        for (let l = 0; l < LANES; l++) {
          const laneCx = LX(l);
          const led = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 8.4), matLedStrip);
          led.position.set(laneCx, 7.46, 0);
          tg.add(led);

          const sigMat = new THREE.MeshBasicMaterial({ color: 0xff9f1a });
          const laneSig = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.74, 0.2), sigMat);
          laneSig.position.set(laneCx, 8.15, 5.38);
          tg.add(laneSig);

          const pivotX = laneCx - LANE_W * 0.5 + 0.08;
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.24, 0.46), chevronMat);
          post.position.set(pivotX, 0.62, 0.4);
          tg.add(post);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.5), matFuelRed);
          cap.position.set(pivotX, 1.28, 0.4);
          tg.add(cap);

          const pivot = new THREE.Group();
          pivot.position.set(pivotX, 1.05, 0.4);
          const armLen = LANE_W - 0.26;
          const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.14, 0.1), barMat);
          arm.position.set(armLen * 0.5, 0, 0);
          pivot.add(arm);
          const tipMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
          const tip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.14), tipMat);
          tip.position.set(armLen, 0.02, 0);
          pivot.add(tip);
          tg.add(pivot);

          this.tollBarricades.push({ lane: l, laneCx, pivot, angle: 0, sigMat, tipMat });
        }

        for (const bz of [17.5, 13.0, 8.5, -10.5]) {
          const bump = new THREE.Mesh(new THREE.BoxGeometry(ROAD_W - 0.2, 0.11, 0.72), chevronMat);
          bump.position.set(0, 0.045, bz);
          tg.add(bump);
        }
        const paintMesh = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W - 0.6, 5.2), tollPaintMat);
        paintMesh.rotation.x = -Math.PI / 2;
        paintMesh.position.set(0, 0.025, 22.5);
        tg.add(paintMesh);

        tg.visible = this.tollActive;
        this.tollPlazaGroup = tg;
        s.add(tg);
      }

      // 3) INDIAN HIGHWAY DHABA (right side eatery with shed, warm lights, tables & big signboard)
      if (isDhaba) {
        const dirt = new THREE.Mesh(new THREE.BoxGeometry(20, 0.14, 38), matDirtApron);
        dirt.position.set(ROAD_W / 2 + 10.6, 0.07, 0);
        s.add(dirt);
        // Main dhaba hall building set back cleanly
        const hall = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.2, 16), new THREE.MeshStandardMaterial({ color: 0xf5e6c8, roughness: 0.9 }));
        hall.position.set(ROAD_W / 2 + 15.8, 2.1, -1);
        s.add(hall);
        const trimBand = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.7, 16.2), matTinRoof);
        trimBand.position.set(ROAD_W / 2 + 15.8, 3.9, -1);
        s.add(trimBand);
        // Sloped corrugated tin shed awning over open dining area
        const shed = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.22, 17.5), matTinRoof);
        shed.position.set(ROAD_W / 2 + 9.2, 3.85, -1);
        shed.rotation.z = 0.14;
        s.add(shed);
        // Support posts for dhaba shed
        for (const pz of [-8.8, -3.5, 1.8, 6.8]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.3, 6), matSaffron);
          post.position.set(ROAD_W / 2 + 5.6, 1.65, pz);
          s.add(post);
        }
        // Festive warm hanging bulbs along the dhaba shed front eave
        for (let b = 0; b < 9; b++) {
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), matWarmBulb);
          bulb.position.set(ROAD_W / 2 + 5.4, 3.22, -8.2 + b * 1.9);
          s.add(bulb);
        }
        // Bold HIGHWAY DHABA signboard above the shed roof
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.3, 8.8), dhabaSignMat);
        board.position.set(ROAD_W / 2 + 6.4, 5.25, -1);
        s.add(board);
        // Front-facing roadside DHABA sign visible from far ahead
        const roadSign = makeRoadsideSign(dhabaSignMat.map, 3.6, 1.65, ROAD_W / 2 + 2.4, 0.16, 13.5, 0, 3.2);
        s.add(roadSign);
        // Outdoor wooden dhaba tables & benches
        for (const tz of [-5.8, -1.0, 3.8]) {
          const table = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.78, 1.25), matWood);
          table.position.set(ROAD_W / 2 + 8.6, 0.52, tz);
          s.add(table);
          const benchL = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.44, 0.42), matWood);
          benchL.position.set(ROAD_W / 2 + 8.6, 0.34, tz - 0.95);
          s.add(benchL);
          const benchR = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.44, 0.42), matWood);
          benchR.position.set(ROAD_W / 2 + 8.6, 0.34, tz + 0.95);
          s.add(benchR);
        }
      }

      // 4) FLYOVER (elevated concrete overpass bridge spanning cleanly across the highway)
      if (isFlyover) {
        const deckW = 96;
        const deck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 1.55, 11.2), matConcrete);
        deck.position.set(0, 8.45, 0); // underside y = 7.675 m — huge clearance above chase cam
        s.add(deck);
        for (const pz of [-5.5, 5.5]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(deckW, 1.15, 0.45), matConcreteDark);
          rail.position.set(0, 9.75, pz);
          s.add(rail);
        }
        const flySign = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.45, 0.2), flyoverSignMat);
        flySign.position.set(0, 8.65, 5.72);
        s.add(flySign);
        // Support piers well outside highway lanes (ROAD_W/2 = 7.2)
        for (const px of [-26, -9.8, 9.8, 26]) {
          const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 7.6, 12), matConcreteDark);
          pier.position.set(px, 3.8, 0);
          s.add(pier);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.75, 9.8), matConcrete);
          cap.position.set(px, 7.35, 0);
          s.add(cap);
        }
        // Subtle overpass streetlights on top of the bridge
        for (const lx of [-18, -6, 6, 18]) {
          const bp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.2, 6), m.pole);
          bp.position.set(lx, 12.2, 5.3);
          s.add(bp);
          const bl = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.14, 0.35), matWarmBulb);
          bl.position.set(lx, 14.3, 5.3);
          s.add(bl);
        }
      }

      // 5) ENCLOSED HIGHWAY TUNNEL (2 contiguous segments = 80 m long, high 8.0 m ceiling)
      if (isTunnel) {
        const wallX = ROAD_W / 2 + 1.0; // ±8.2 m — outside asphalt & curbs
        for (const side of [-1, 1]) {
          const lower = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.4, SEG_L + 0.2), matTunnelLower);
          lower.position.set(side * wallX, 1.2, 0);
          s.add(lower);
          const upper = new THREE.Mesh(new THREE.BoxGeometry(1.1, 5.8, SEG_L + 0.2), matTunnelWall);
          upper.position.set(side * wallX, 5.2, 0);
          s.add(upper);
          // Angled corner haunch connecting wall to ceiling
          const haunch = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, SEG_L + 0.2), matConcrete);
          haunch.position.set(side * (wallX - 0.8), 7.75, 0);
          haunch.rotation.z = side * 0.55;
          s.add(haunch);
          // Reflective yellow guide markers along lower tunnel wall
          for (let mz = -16; mz <= 16; mz += 8) {
            const mark = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 1.1), matSaffron);
            mark.position.set(side * (wallX - 0.58), 1.35, mz);
            s.add(mark);
          }
          // Bright LED tunnel tube strips overhead on both sides
          for (let lz = -15; lz <= 15; lz += 10) {
            const strip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 3.6), matLedStrip);
            strip.position.set(side * 4.2, 7.88, lz);
            s.add(strip);
          }
        }
        // Continuous concrete ceiling slab at y = 8.0 m (huge clearance over chase cam at y=3.2 m)
        const roof = new THREE.Mesh(new THREE.BoxGeometry(ROAD_W + 4.4, 1.2, SEG_L + 0.2), matConcrete);
        roof.position.set(0, 8.6, 0);
        s.add(roof);
        // Dark earth/hill mound cap above tunnel roof so skyline silhouette looks grounded
        const cap = new THREE.Mesh(new THREE.BoxGeometry(ROAD_W + 18, 5.5, SEG_L + 0.2), matConcreteDark);
        cap.position.set(0, 11.8, 0);
        s.add(cap);

        // Entry portal face on SEG_TUNNEL_A (+z edge faces approaching player)
        if (i === SEG_TUNNEL_A) {
          const pz = SEG_L / 2 - 0.25;
          for (const side of [-1, 1]) {
            const pil = new THREE.Mesh(new THREE.BoxGeometry(1.5, 8.4, 0.9), chevronMat);
            pil.position.set(side * (ROAD_W / 2 + 1.05), 4.2, pz);
            s.add(pil);
          }
          const lintel = new THREE.Mesh(new THREE.BoxGeometry(ROAD_W + 4.6, 2.2, 1.1), matConcreteDark);
          lintel.position.set(0, 8.95, pz);
          s.add(lintel);
          const pSign = new THREE.Mesh(new THREE.BoxGeometry(10.6, 1.75, 0.24), tunnelPortalMat);
          pSign.position.set(0, 9.0, pz + 0.65);
          s.add(pSign);
        } else {
          // Exit portal collar on SEG_TUNNEL_B (-z edge)
          const pz = -SEG_L / 2 + 0.25;
          for (const side of [-1, 1]) {
            const pil = new THREE.Mesh(new THREE.BoxGeometry(1.4, 8.2, 0.8), chevronMat);
            pil.position.set(side * (ROAD_W / 2 + 1.05), 4.1, pz);
            s.add(pil);
          }
        }
      }

      for (const k in P) {
        if (P[k].length) {
          const merged = mergeGeometries(P[k]);
          if (merged) s.add(new THREE.Mesh(merged, m[k]));
        }
      }
    }
    return true;
  }

  setTollActive(active) {
    this.tollActive = Boolean(active);
    if (this.tollPlazaGroup) this.tollPlazaGroup.visible = this.tollActive;
    if (this.tollNoticeGroup) this.tollNoticeGroup.visible = this.tollActive;
    if (this.tollThankYouGroup) this.tollThankYouGroup.visible = this.tollActive;
    if (!this.tollActive) {
      for (const b of this.tollBarricades) {
        b.angle = 0;
        b.pivot.rotation.z = 0;
      }
    }
  }

  getTollWorldZ() {
    if (!this.tollActive || !this.segs[SEG_TOLL_PLAZA]) return null;
    return this.segs[SEG_TOLL_PLAZA].position.z;
  }

  getPetrolPumpZone() {
    const seg = this.segs[SEG_PETROL_PUMP];
    if (!seg) return null;
    return {
      segZ: seg.position.z,
      x: PETROL_RING_OFFSET_X,
      z: seg.position.z - 1,
      radius: PETROL_RING_RADIUS,
    };
  }

  updateTollBarricades(dt, vehicles = []) {
    if (!this.tollActive || !this.tollBarricades.length) return;
    const gateZ = this.getTollWorldZ();
    if (gateZ === null) return;
    for (const b of this.tollBarricades) {
      const laneZs = [];
      for (const v of vehicles) {
        if (Math.abs(v.x - b.laneCx) <= LANE_W * 0.72) {
          laneZs.push(v.z - gateZ);
        }
      }
      const open = shouldBarricadeOpen(laneZs, 38, 18);
      const target = open ? 1.38 : 0.0;
      const rate = open ? 7.5 : 3.2;
      b.angle += (target - b.angle) * (1 - Math.exp(-rate * dt));
      b.pivot.rotation.z = b.angle;
      const isUp = b.angle > 0.6;
      b.sigMat.color.setHex(isUp ? 0x22ff66 : 0xff9f1a);
      b.tipMat.color.setHex(isUp ? 0x22ff66 : 0xff3b30);
    }
  }

  updatePetrolRing(dt, playerInside = false) {
    if (!this.petrolRing) return;
    this.petrolRingTimer += dt;
    const pulse = 0.5 + 0.5 * Math.sin(this.petrolRingTimer * (playerInside ? 7.0 : 3.2));
    const col = playerInside ? 0x22ff99 : 0x00c8ff;
    this.petrolRing.outerRingMat.color.setHex(col);
    this.petrolRing.outerRingMat.opacity = 0.65 + pulse * 0.35;
    const scale = playerInside ? 1.0 + pulse * 0.04 : 0.96 + pulse * 0.08;
    this.petrolRing.outerRing.scale.set(scale, scale, 1);
    this.petrolRing.beaconMat.color.setHex(col);
    this.petrolRing.beaconMat.opacity = (playerInside ? 0.34 : 0.16) + pulse * 0.16;
  }

  // Scroll city street past the stationary car, recycling segments in both directions.
  update(dt, speed) {
    const hi = 2 * SEG_L;
    const span = SEG_N * SEG_L;
    for (const s of this.segs) {
      s.position.z += speed * dt;
      if (s.position.z > hi) s.position.z -= span;
      else if (s.position.z <= hi - span) s.position.z += span;
    }
  }
}
