// Showroom-grade procedural 3D automotive exterior builder for VOLT RUSH.
// Builds multi-station outward-wound lofted car shells with smooth curved bumpers,
// tucked wheel-well arches, curved glass greenhouses, raked body-colored A/C pillars,
// glossy black B-pillars, contoured wrap-around projector headlights & taillights,
// recessed honeycomb grilles, fog lights, EU-style license plates, side mirrors,
// flush door handles, wipers, exhausts, and bright silver multi-spoke alloy wheels.
// Zero external file dependencies — all textures are procedurally generated CanvasTextures.
import * as THREE from 'three';
import {
  getCarById,
  getPaint,
  getFinish,
  getWindowTint,
  sanitizeCustomization,
} from './catalog.js';

let _carbonTex = null;
let _carbonBump = null;
let _contactTex = null;
let _grilleTex = null;
let _headTex = null;
let _roundHeadTex = null;
let _tailTex = null;
let _glassTex = null;
const _plateCache = new Map();

function getCarbonTextures() {
  if (_carbonTex) return { map: _carbonTex, bump: _carbonBump };
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#15181d';
  x.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let i = 0; i < 64; i += 8) {
      const alt = ((i + y) / 8) % 2 === 0;
      x.fillStyle = alt ? '#232830' : '#0f1216';
      x.fillRect(i, y, 7, 3);
      x.fillStyle = alt ? '#1a1e25' : '#282d36';
      x.fillRect(i + 1, y + 4, 6, 3);
    }
  }
  _carbonTex = new THREE.CanvasTexture(c);
  _carbonTex.colorSpace = THREE.SRGBColorSpace;
  _carbonTex.wrapS = _carbonTex.wrapT = THREE.RepeatWrapping;
  _carbonTex.repeat.set(4, 4);

  _carbonBump = new THREE.CanvasTexture(c);
  _carbonBump.wrapS = _carbonBump.wrapT = THREE.RepeatWrapping;
  _carbonBump.repeat.set(4, 4);
  return { map: _carbonTex, bump: _carbonBump };
}

function getGrilleTexture() {
  if (_grilleTex) return _grilleTex;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#080a0e';
  x.fillRect(0, 0, 256, 128);
  const r = 10;
  const dx = r * 1.732;
  const dy = r * 1.5;
  x.lineWidth = 2.6;
  for (let row = -1; row < 12; row++) {
    for (let col = -1; col < 18; col++) {
      const cx = col * dx + (row % 2 ? dx * 0.5 : 0);
      const cy = row * dy;
      x.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k + Math.PI / 6;
        const px = cx + Math.cos(a) * (r - 1.5);
        const py = cy + Math.sin(a) * (r - 1.5);
        if (k === 0) x.moveTo(px, py); else x.lineTo(px, py);
      }
      x.closePath();
      x.fillStyle = '#030406';
      x.fill();
      x.strokeStyle = '#252b36';
      x.stroke();
    }
  }
  const grad = x.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(0,0,0,0.45)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.55)');
  x.fillStyle = grad;
  x.fillRect(0, 0, 256, 128);
  _grilleTex = new THREE.CanvasTexture(c);
  _grilleTex.colorSpace = THREE.SRGBColorSpace;
  _grilleTex.wrapS = _grilleTex.wrapT = THREE.RepeatWrapping;
  return _grilleTex;
}

function getPlateTexture(text = 'HR 26 VR') {
  if (_plateCache.has(text)) return _plateCache.get(text);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#f4f6f9';
  x.fillRect(0, 0, 256, 64);
  x.strokeStyle = '#181c22';
  x.lineWidth = 4;
  x.strokeRect(2, 2, 252, 60);
  x.fillStyle = '#0c4aa6';
  x.fillRect(4, 4, 28, 56);
  x.fillStyle = '#f5d042';
  x.fillRect(12, 12, 12, 4);
  x.fillStyle = '#ffffff';
  x.font = '800 12px system-ui, Arial, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('IND', 18, 43);
  x.fillStyle = '#101419';
  x.font = '900 30px "Arial Narrow", "Oxanium", system-ui, Arial, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(String(text || 'HR 26 VR').slice(0, 10), 144, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  _plateCache.set(text, t);
  return t;
}

function getHeadlightTexture(round = false) {
  if (round && _roundHeadTex) return _roundHeadTex;
  if (!round && _headTex) return _headTex;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#10151d';
  x.fillRect(0, 0, 256, 128);
  const bg = x.createLinearGradient(0, 0, 256, 128);
  bg.addColorStop(0, '#c2cddb');
  bg.addColorStop(0.5, '#3b4654');
  bg.addColorStop(1, '#dce6f2');
  x.fillStyle = bg;
  x.fillRect(10, 10, 236, 108);
  x.strokeStyle = '#0d1117';
  x.lineWidth = 14;
  x.strokeRect(4, 4, 248, 120);

  if (round) {
    const drawLens = (cx, cy, r) => {
      const g = x.createRadialGradient(cx, cy, 4, cx, cy, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, '#e8f4ff');
      g.addColorStop(0.72, '#8b99ab');
      g.addColorStop(1, '#1a2029');
      x.fillStyle = g;
      x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#ffffff';
      x.lineWidth = 5;
      x.beginPath(); x.arc(cx, cy, r * 0.78, 0, Math.PI * 2); x.stroke();
    };
    drawLens(82, 64, 38);
    drawLens(174, 64, 38);
  } else {
    // Sleek dual-projector clear-lens housing + DRL eyebrow + subtle amber corner
    for (const [cx, r] of [[78, 28], [156, 23]]) {
      const g = x.createRadialGradient(cx, 62, 3, cx, 62, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.42, '#e8f5ff');
      g.addColorStop(0.78, '#667587');
      g.addColorStop(1, '#12171e');
      x.fillStyle = g;
      x.beginPath(); x.arc(cx, 62, r, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#e6f0fc';
      x.lineWidth = 3.5;
      x.beginPath(); x.arc(cx, 62, r + 4, 0, Math.PI * 2); x.stroke();
    }
    x.fillStyle = '#f8fcff';
    x.fillRect(14, 98, 198, 10);
    x.fillStyle = '#f09e1f';
    x.fillRect(212, 22, 30, 86);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (round) _roundHeadTex = t; else _headTex = t;
  return t;
}

function getTaillightTexture() {
  if (_tailTex) return _tailTex;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#40050b';
  x.fillRect(0, 0, 256, 128);
  const red = x.createLinearGradient(0, 0, 0, 128);
  red.addColorStop(0, '#ff263d');
  red.addColorStop(0.55, '#c9091e');
  red.addColorStop(1, '#7a0512');
  x.fillStyle = red;
  x.fillRect(8, 8, 240, 112);
  x.fillStyle = '#ff7280';
  x.fillRect(20, 22, 216, 16);
  x.fillRect(20, 50, 155, 14);
  x.fillStyle = '#edf2f7';
  x.fillRect(20, 84, 112, 22);
  x.fillStyle = '#f59f1f';
  x.fillRect(142, 84, 94, 22);
  x.strokeStyle = '#1b0407';
  x.lineWidth = 10;
  x.strokeRect(4, 4, 248, 120);
  _tailTex = new THREE.CanvasTexture(c);
  _tailTex.colorSpace = THREE.SRGBColorSpace;
  return _tailTex;
}

function getGlassTexture() {
  if (_glassTex) return _glassTex;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#3a4f66');
  g.addColorStop(0.32, '#1e2c3b');
  g.addColorStop(0.62, '#111820');
  g.addColorStop(1, '#080c11');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 128);
  const s = x.createLinearGradient(25, 0, 175, 128);
  s.addColorStop(0, 'rgba(255,255,255,0)');
  s.addColorStop(0.42, 'rgba(220,238,255,0.18)');
  s.addColorStop(0.54, 'rgba(255,255,255,0.04)');
  s.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = s;
  x.fillRect(0, 0, 256, 128);
  _glassTex = new THREE.CanvasTexture(c);
  _glassTex.colorSpace = THREE.SRGBColorSpace;
  return _glassTex;
}

export function getContactShadowTexture() {
  if (_contactTex) return _contactTex;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 128, 18, 64, 128, 118);
  g.addColorStop(0, 'rgba(0,0,0,0.72)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 256);
  _contactTex = new THREE.CanvasTexture(c);
  _contactTex.colorSpace = THREE.SRGBColorSpace;
  return _contactTex;
}

// Each silhouette defines real-world street-car proportions matching the showroom video:
// - noseCurve: horizontal bow of the front bumper in meters (center protrudes forward relative to corners)
// - tailCurve: horizontal bow of the rear bumper in meters
// - stations: [zNorm, hwBot, hwMid, hwTop, yBot, yMid, yBelt, crown]
//   Notice the front nose (-0.50 .. -0.44) maintains full crisp bumper height & width for headlights + grille!
// - gh: greenhouse stations [zNorm, hwBot, hwTop, yBot, yTop]
function getCarDesign(shapeId) {
  switch (shapeId) {
    // 1. Maruti Suzuki Baleno Alpha — sleek Nexa premium hatchback
    case 'baleno-hatch':
      return {
        plate: 'MH 02 VR',
        roundLights: false,
        wheelF: -0.315, wheelR: 0.315, archScale: 1.11,
        noseCurve: 0.068, tailCurve: 0.052,
        grilleX: 0.27, grilleY0: 0.28, grilleY1: 0.40,
        lowerX: 0.35, lowerY0: 0.14, lowerY1: 0.23,
        headX0: 0.23, headX1: 0.45, headY0: 0.36, headY1: 0.435, headSweep: 0.026,
        tailX0: 0.20, tailX1: 0.44, tailY0: 0.47, tailY1: 0.56, tailSweep: 0.015,
        fogLights: true, chromeSlat: true,
        mirrorZ: -0.155, handleZ: [0.02, 0.24], doorSeamZ: [-0.155, 0.095, 0.31],
        hasAntenna: true, hasBumperChrome: false, rearHatch: true,
        beltY: 0.585,
        stations: [
          [-0.50, 0.42, 0.45, 0.41, 0.14, 0.29, 0.435, 0.018],
          [-0.44, 0.465, 0.495, 0.45, 0.135, 0.33, 0.495, 0.028],
          [-0.33, 0.495, 0.515, 0.47, 0.135, 0.36, 0.555, 0.030],
          [-0.20, 0.485, 0.505, 0.468, 0.135, 0.37, 0.585, 0.024],
          [ 0.03, 0.485, 0.505, 0.47, 0.135, 0.38, 0.598, 0.020],
          [ 0.26, 0.49, 0.51, 0.472, 0.135, 0.39, 0.615, 0.020],
          [ 0.40, 0.485, 0.50, 0.46, 0.14, 0.39, 0.615, 0.018],
          [ 0.47, 0.455, 0.475, 0.435, 0.155, 0.36, 0.585, 0.014],
          [ 0.50, 0.425, 0.445, 0.415, 0.165, 0.34, 0.55, 0.010],
        ],
        gh: [
          [-0.20, 0.435, 0.40, 0.57, 0.58],
          [-0.02, 0.44, 0.375, 0.585, 0.96],
          [ 0.18, 0.44, 0.37, 0.598, 0.96],
          [ 0.35, 0.43, 0.362, 0.605, 0.905],
          [ 0.455, 0.41, 0.375, 0.58, 0.61],
        ],
        bPillarZ: 0.075, cPillarZ: 0.29,
      };
    // 2. Maruti Suzuki Brezza ZXi+ — upright boxy compact SUV with cladding & dual-tone roof
    case 'brezza-suv':
      return {
        plate: 'DL 01 BZ',
        roundLights: false,
        wheelF: -0.312, wheelR: 0.312, archScale: 1.13,
        noseCurve: 0.044, tailCurve: 0.032,
        grilleX: 0.29, grilleY0: 0.36, grilleY1: 0.45,
        lowerX: 0.36, lowerY0: 0.16, lowerY1: 0.27,
        headX0: 0.24, headX1: 0.46, headY0: 0.37, headY1: 0.45, headSweep: 0.014,
        tailX0: 0.19, tailX1: 0.45, tailY0: 0.48, tailY1: 0.555, tailSweep: 0.008,
        fogLights: true, horizontalSlats: 2,
        hasCladding: true, hasRoofRails: true, hasSkidPlate: true, blackRoof: true,
        mirrorZ: -0.155, handleZ: [0.02, 0.24], doorSeamZ: [-0.155, 0.095, 0.32],
        hasAntenna: true, rearHatch: true,
        beltY: 0.60,
        stations: [
          [-0.50, 0.44, 0.465, 0.44, 0.16, 0.33, 0.49, 0.014],
          [-0.44, 0.475, 0.50, 0.47, 0.155, 0.36, 0.55, 0.020],
          [-0.31, 0.50, 0.52, 0.485, 0.155, 0.39, 0.585, 0.020],
          [-0.18, 0.49, 0.51, 0.478, 0.155, 0.40, 0.60, 0.016],
          [ 0.05, 0.49, 0.51, 0.478, 0.155, 0.40, 0.605, 0.014],
          [ 0.28, 0.495, 0.515, 0.48, 0.155, 0.41, 0.612, 0.014],
          [ 0.41, 0.485, 0.50, 0.468, 0.16, 0.40, 0.61, 0.012],
          [ 0.475, 0.46, 0.478, 0.445, 0.17, 0.38, 0.585, 0.010],
          [ 0.50, 0.435, 0.455, 0.425, 0.18, 0.36, 0.56, 0.008],
        ],
        gh: [
          [-0.19, 0.445, 0.42, 0.585, 0.595],
          [-0.04, 0.448, 0.405, 0.595, 0.965],
          [ 0.22, 0.448, 0.405, 0.60, 0.97],
          [ 0.39, 0.438, 0.398, 0.602, 0.945],
          [ 0.465, 0.425, 0.40, 0.585, 0.62],
        ],
        bPillarZ: 0.075, cPillarZ: 0.30,
      };
    // 3. Mahindra Thar 4x4 — iconic flat-fender boxy Indian off-roader w/ 7-slat grille & rear spare
    case 'thar-4x4':
      return {
        plate: 'HR 26 TH',
        roundLights: true,
        wheelF: -0.315, wheelR: 0.30, archScale: 1.18,
        noseCurve: 0.018, tailCurve: 0.016,
        grilleX: 0.26, grilleY0: 0.33, grilleY1: 0.51,
        lowerX: 0.40, lowerY0: 0.17, lowerY1: 0.27,
        headX0: 0.27, headX1: 0.445, headY0: 0.36, headY1: 0.49,
        tailX0: 0.32, tailX1: 0.46, tailY0: 0.36, tailY1: 0.51,
        fogLights: true, verticalSlats: 7,
        hasCladding: true, hasSideSteps: true, hasSkidPlate: true, hasRearSpare: true, blackRoof: true,
        mirrorZ: -0.14, handleZ: [0.11], doorSeamZ: [-0.14, 0.21],
        hasAntenna: false, rearHatch: true,
        beltY: 0.58,
        stations: [
          [-0.50, 0.445, 0.465, 0.445, 0.18, 0.36, 0.54, 0.008],
          [-0.45, 0.48, 0.505, 0.47, 0.175, 0.38, 0.57, 0.014],
          [-0.31, 0.515, 0.535, 0.485, 0.175, 0.40, 0.58, 0.014],
          [-0.14, 0.475, 0.49, 0.47, 0.175, 0.40, 0.585, 0.010],
          [ 0.12, 0.475, 0.49, 0.47, 0.175, 0.40, 0.585, 0.010],
          [ 0.30, 0.515, 0.535, 0.485, 0.175, 0.40, 0.588, 0.010],
          [ 0.44, 0.48, 0.50, 0.47, 0.18, 0.39, 0.585, 0.008],
          [ 0.49, 0.455, 0.475, 0.455, 0.19, 0.38, 0.575, 0.006],
          [ 0.50, 0.445, 0.465, 0.445, 0.195, 0.38, 0.57, 0.006],
        ],
        gh: [
          [-0.16, 0.445, 0.435, 0.575, 0.585],
          [-0.06, 0.445, 0.425, 0.58, 0.975],
          [ 0.28, 0.445, 0.425, 0.582, 0.98],
          [ 0.44, 0.445, 0.425, 0.58, 0.97],
          [ 0.475, 0.438, 0.42, 0.575, 0.60],
        ],
        bPillarZ: 0.16, cPillarZ: 0.34,
      };
    // 4. Toyota Innova Hycross — sleek long 3-row premium MPV/crossover
    case 'innova-mpv':
      return {
        plate: 'KA 01 IN',
        roundLights: false,
        wheelF: -0.30, wheelR: 0.30, archScale: 1.12,
        noseCurve: 0.056, tailCurve: 0.036,
        grilleX: 0.31, grilleY0: 0.22, grilleY1: 0.43,
        lowerX: 0.36, lowerY0: 0.14, lowerY1: 0.21,
        headX0: 0.25, headX1: 0.46, headY0: 0.38, headY1: 0.455, headSweep: 0.020,
        tailX0: 0.18, tailX1: 0.45, tailY0: 0.47, tailY1: 0.545, tailSweep: 0.010,
        fogLights: true, horizontalSlats: 3, chromeSlat: true,
        hasCladding: true, hasRoofRails: false, hasSkidPlate: true,
        mirrorZ: -0.17, handleZ: [0.00, 0.22], doorSeamZ: [-0.17, 0.08, 0.29],
        hasAntenna: true, rearHatch: true,
        beltY: 0.575,
        stations: [
          [-0.50, 0.43, 0.455, 0.425, 0.145, 0.31, 0.465, 0.018],
          [-0.44, 0.47, 0.495, 0.46, 0.14, 0.35, 0.535, 0.024],
          [-0.31, 0.50, 0.52, 0.48, 0.14, 0.38, 0.575, 0.022],
          [-0.17, 0.49, 0.508, 0.475, 0.14, 0.39, 0.585, 0.018],
          [ 0.06, 0.49, 0.508, 0.475, 0.14, 0.39, 0.59, 0.015],
          [ 0.29, 0.498, 0.515, 0.48, 0.14, 0.40, 0.598, 0.014],
          [ 0.41, 0.485, 0.502, 0.465, 0.148, 0.39, 0.595, 0.012],
          [ 0.475, 0.46, 0.478, 0.442, 0.16, 0.37, 0.575, 0.010],
          [ 0.50, 0.435, 0.455, 0.425, 0.168, 0.35, 0.545, 0.008],
        ],
        gh: [
          [-0.22, 0.44, 0.418, 0.568, 0.58],
          [-0.04, 0.445, 0.402, 0.58, 0.965],
          [ 0.24, 0.445, 0.402, 0.585, 0.97],
          [ 0.41, 0.435, 0.392, 0.585, 0.935],
          [ 0.472, 0.42, 0.395, 0.57, 0.60],
        ],
        bPillarZ: 0.06, cPillarZ: 0.28,
      };
    // 5. Mahindra Scorpio-N Z8L — bold 6-slat chrome vertical grille & tall commanding SUV
    case 'scorpio-suv':
      return {
        plate: 'UP 16 SN',
        roundLights: false,
        wheelF: -0.30, wheelR: 0.295, archScale: 1.17,
        noseCurve: 0.042, tailCurve: 0.028,
        grilleX: 0.30, grilleY0: 0.34, grilleY1: 0.47,
        lowerX: 0.38, lowerY0: 0.16, lowerY1: 0.26,
        headX0: 0.26, headX1: 0.46, headY0: 0.37, headY1: 0.455, headSweep: 0.014,
        tailX0: 0.33, tailX1: 0.46, tailY0: 0.44, tailY1: 0.60,
        fogLights: true, verticalSlats: 6,
        hasCladding: true, hasRoofRails: true, hasSideSteps: true, hasSkidPlate: true,
        mirrorZ: -0.16, handleZ: [0.00, 0.22], doorSeamZ: [-0.16, 0.08, 0.30],
        hasAntenna: true, rearHatch: true,
        beltY: 0.60,
        stations: [
          [-0.50, 0.445, 0.47, 0.445, 0.16, 0.35, 0.515, 0.014],
          [-0.44, 0.48, 0.505, 0.472, 0.155, 0.38, 0.565, 0.020],
          [-0.30, 0.508, 0.528, 0.485, 0.155, 0.40, 0.59, 0.018],
          [-0.16, 0.495, 0.512, 0.48, 0.155, 0.41, 0.60, 0.014],
          [ 0.06, 0.495, 0.512, 0.48, 0.155, 0.41, 0.605, 0.012],
          [ 0.29, 0.508, 0.525, 0.485, 0.155, 0.41, 0.608, 0.012],
          [ 0.42, 0.488, 0.505, 0.472, 0.16, 0.40, 0.605, 0.010],
          [ 0.48, 0.462, 0.48, 0.45, 0.17, 0.38, 0.585, 0.008],
          [ 0.50, 0.44, 0.46, 0.435, 0.178, 0.36, 0.565, 0.006],
        ],
        gh: [
          [-0.18, 0.448, 0.425, 0.585, 0.595],
          [-0.04, 0.45, 0.412, 0.595, 0.965],
          [ 0.25, 0.45, 0.412, 0.598, 0.975],
          [ 0.42, 0.44, 0.405, 0.598, 0.95],
          [ 0.472, 0.428, 0.405, 0.585, 0.615],
        ],
        bPillarZ: 0.065, cPillarZ: 0.29,
      };
    // 6. Toyota Fortuner Legender — muscular highway king w/ split jaw grille & black contrast roof
    case 'fortuner-suv':
      return {
        plate: 'HR 51 FT',
        roundLights: false,
        wheelF: -0.30, wheelR: 0.295, archScale: 1.17,
        noseCurve: 0.052, tailCurve: 0.036,
        grilleX: 0.24, grilleY0: 0.38, grilleY1: 0.465,
        lowerX: 0.37, lowerY0: 0.165, lowerY1: 0.34,
        headX0: 0.22, headX1: 0.465, headY0: 0.39, headY1: 0.46, headSweep: 0.022,
        tailX0: 0.16, tailX1: 0.455, tailY0: 0.475, tailY1: 0.545, tailSweep: 0.012,
        fogLights: true, splitLegenderGrille: true,
        hasCladding: true, hasRoofRails: true, hasSideSteps: true, hasSkidPlate: true, blackRoof: true,
        mirrorZ: -0.165, handleZ: [0.00, 0.22], doorSeamZ: [-0.165, 0.075, 0.29],
        hasAntenna: true, rearHatch: true,
        beltY: 0.60,
        stations: [
          [-0.50, 0.44, 0.465, 0.435, 0.165, 0.34, 0.495, 0.016],
          [-0.44, 0.475, 0.502, 0.468, 0.16, 0.37, 0.555, 0.024],
          [-0.30, 0.508, 0.53, 0.485, 0.16, 0.40, 0.59, 0.022],
          [-0.16, 0.495, 0.512, 0.48, 0.16, 0.41, 0.60, 0.018],
          [ 0.06, 0.495, 0.512, 0.48, 0.16, 0.41, 0.608, 0.014],
          [ 0.29, 0.508, 0.528, 0.485, 0.16, 0.41, 0.612, 0.014],
          [ 0.41, 0.49, 0.508, 0.47, 0.165, 0.40, 0.608, 0.012],
          [ 0.475, 0.462, 0.482, 0.445, 0.175, 0.38, 0.585, 0.010],
          [ 0.50, 0.438, 0.458, 0.428, 0.185, 0.36, 0.56, 0.008],
        ],
        gh: [
          [-0.19, 0.448, 0.422, 0.585, 0.595],
          [-0.03, 0.45, 0.405, 0.595, 0.965],
          [ 0.24, 0.45, 0.405, 0.60, 0.97],
          [ 0.40, 0.438, 0.395, 0.60, 0.935],
          [ 0.47, 0.425, 0.40, 0.58, 0.615],
        ],
        bPillarZ: 0.065, cPillarZ: 0.285,
      };
    // 7. Toyota Land Cruiser 300 — massive flagship SUV with 4-bar horizontal chrome grille
    case 'lc300-suv':
      return {
        plate: 'DL 08 LC',
        roundLights: false,
        wheelF: -0.30, wheelR: 0.295, archScale: 1.18,
        noseCurve: 0.036, tailCurve: 0.028,
        grilleX: 0.33, grilleY0: 0.30, grilleY1: 0.49,
        lowerX: 0.38, lowerY0: 0.165, lowerY1: 0.26,
        headX0: 0.28, headX1: 0.465, headY0: 0.40, headY1: 0.48, headSweep: 0.008,
        tailX0: 0.18, tailX1: 0.46, tailY0: 0.48, tailY1: 0.565, tailSweep: 0.006,
        fogLights: true, horizontalSlats: 4,
        hasCladding: true, hasRoofRails: true, hasSideSteps: true, hasSkidPlate: true,
        mirrorZ: -0.17, handleZ: [0.00, 0.23], doorSeamZ: [-0.17, 0.08, 0.31],
        hasAntenna: true, rearHatch: true,
        beltY: 0.60,
        stations: [
          [-0.50, 0.455, 0.475, 0.455, 0.165, 0.36, 0.535, 0.014],
          [-0.44, 0.488, 0.51, 0.48, 0.16, 0.39, 0.575, 0.020],
          [-0.30, 0.515, 0.535, 0.492, 0.16, 0.41, 0.598, 0.018],
          [-0.16, 0.502, 0.52, 0.488, 0.16, 0.42, 0.605, 0.014],
          [ 0.06, 0.502, 0.52, 0.488, 0.16, 0.42, 0.608, 0.012],
          [ 0.29, 0.512, 0.53, 0.492, 0.16, 0.42, 0.612, 0.012],
          [ 0.42, 0.495, 0.512, 0.48, 0.165, 0.41, 0.61, 0.010],
          [ 0.48, 0.47, 0.488, 0.458, 0.175, 0.39, 0.592, 0.008],
          [ 0.50, 0.45, 0.468, 0.445, 0.185, 0.37, 0.575, 0.006],
        ],
        gh: [
          [-0.18, 0.455, 0.435, 0.59, 0.60],
          [-0.04, 0.458, 0.422, 0.60, 0.97],
          [ 0.26, 0.458, 0.422, 0.602, 0.975],
          [ 0.43, 0.448, 0.415, 0.60, 0.955],
          [ 0.48, 0.435, 0.415, 0.588, 0.62],
        ],
        bPillarZ: 0.07, cPillarZ: 0.30,
      };
    // 8. Land Rover Defender 110 — unmistakably boxy British icon w/ floating C-pillar, side box & rear spare
    case 'defender-110':
      return {
        plate: 'MH 01 DF',
        roundLights: true,
        wheelF: -0.31, wheelR: 0.305, archScale: 1.18,
        noseCurve: 0.022, tailCurve: 0.012,
        grilleX: 0.29, grilleY0: 0.37, grilleY1: 0.465,
        lowerX: 0.38, lowerY0: 0.18, lowerY1: 0.30,
        headX0: 0.29, headX1: 0.46, headY0: 0.375, headY1: 0.48,
        tailX0: 0.34, tailX1: 0.465, tailY0: 0.38, tailY1: 0.52,
        fogLights: true, horizontalSlats: 2,
        hasCladding: true, hasRoofRails: true, hasSideSteps: true, hasSkidPlate: true,
        hasRearSpare: true, sideGearBox: true, defenderBoxPillars: true, blackRoof: true,
        mirrorZ: -0.17, handleZ: [0.00, 0.22], doorSeamZ: [-0.17, 0.08, 0.30],
        hasAntenna: true, rearHatch: true,
        beltY: 0.59,
        stations: [
          [-0.50, 0.455, 0.478, 0.458, 0.175, 0.36, 0.545, 0.010],
          [-0.45, 0.488, 0.512, 0.482, 0.17, 0.39, 0.578, 0.014],
          [-0.31, 0.515, 0.535, 0.495, 0.17, 0.41, 0.59, 0.014],
          [-0.17, 0.50, 0.518, 0.488, 0.17, 0.41, 0.595, 0.010],
          [ 0.06, 0.50, 0.518, 0.488, 0.17, 0.41, 0.595, 0.010],
          [ 0.30, 0.515, 0.535, 0.495, 0.17, 0.41, 0.595, 0.010],
          [ 0.45, 0.495, 0.512, 0.485, 0.175, 0.40, 0.592, 0.008],
          [ 0.49, 0.47, 0.488, 0.468, 0.185, 0.39, 0.585, 0.006],
          [ 0.50, 0.458, 0.475, 0.458, 0.19, 0.38, 0.58, 0.006],
        ],
        gh: [
          [-0.18, 0.458, 0.442, 0.582, 0.592],
          [-0.08, 0.458, 0.432, 0.59, 0.975],
          [ 0.30, 0.458, 0.432, 0.59, 0.98],
          [ 0.46, 0.455, 0.43, 0.588, 0.97],
          [ 0.485, 0.445, 0.425, 0.582, 0.61],
        ],
        bPillarZ: 0.075, cPillarZ: 0.31,
      };
    // 9. Mercedes-AMG G 63 — razor-boxy legend w/ Panamericana vertical slats, round halos & side exhausts
    case 'g63-suv':
      return {
        plate: 'DL 1C G63',
        roundLights: true,
        wheelF: -0.305, wheelR: 0.295, archScale: 1.18,
        noseCurve: 0.016, tailCurve: 0.012,
        grilleX: 0.25, grilleY0: 0.34, grilleY1: 0.50,
        lowerX: 0.41, lowerY0: 0.18, lowerY1: 0.29,
        headX0: 0.28, headX1: 0.445, headY0: 0.35, headY1: 0.49,
        tailX0: 0.26, tailX1: 0.45, tailY0: 0.26, tailY1: 0.325,
        fogLights: true, verticalSlats: 11,
        hasCladding: true, hasSideSteps: true, hasSkidPlate: true,
        hasRearSpare: true, hardSpareCover: true, sideExhaust: true,
        mirrorZ: -0.15, handleZ: [0.02, 0.24], doorSeamZ: [-0.15, 0.09, 0.32],
        hasAntenna: false, rearHatch: true,
        beltY: 0.585,
        stations: [
          [-0.50, 0.45, 0.472, 0.45, 0.175, 0.36, 0.545, 0.008],
          [-0.45, 0.485, 0.508, 0.475, 0.17, 0.39, 0.578, 0.012],
          [-0.30, 0.525, 0.545, 0.49, 0.17, 0.40, 0.585, 0.012],
          [-0.15, 0.488, 0.505, 0.482, 0.17, 0.40, 0.588, 0.008],
          [ 0.08, 0.488, 0.505, 0.482, 0.17, 0.40, 0.588, 0.008],
          [ 0.29, 0.525, 0.545, 0.49, 0.17, 0.40, 0.588, 0.008],
          [ 0.44, 0.488, 0.505, 0.478, 0.175, 0.39, 0.585, 0.006],
          [ 0.49, 0.462, 0.48, 0.46, 0.185, 0.38, 0.578, 0.005],
          [ 0.50, 0.45, 0.468, 0.45, 0.19, 0.37, 0.572, 0.005],
        ],
        gh: [
          [-0.17, 0.45, 0.442, 0.578, 0.588],
          [-0.09, 0.45, 0.435, 0.582, 0.975],
          [ 0.31, 0.45, 0.435, 0.582, 0.98],
          [ 0.46, 0.45, 0.432, 0.58, 0.972],
          [ 0.485, 0.442, 0.428, 0.575, 0.60],
        ],
        bPillarZ: 0.08, cPillarZ: 0.31,
      };
    // 10. Lamborghini Urus Performante — aggressive low-slung super-SUV
    case 'urus-suv':
    default:
      return {
        plate: 'MH 47 UR',
        roundLights: false,
        wheelF: -0.30, wheelR: 0.295, archScale: 1.14,
        noseCurve: 0.072, tailCurve: 0.048,
        grilleX: 0.38, grilleY0: 0.15, grilleY1: 0.36,
        lowerX: 0.42, lowerY0: 0.12, lowerY1: 0.22,
        headX0: 0.25, headX1: 0.465, headY0: 0.37, headY1: 0.455, headSweep: 0.030,
        tailX0: 0.17, tailX1: 0.465, tailY0: 0.48, tailY1: 0.555, tailSweep: 0.016,
        fogLights: false, sideBlade: true, hasRoofRails: false, hasCladding: true,
        mirrorZ: -0.175, handleZ: [0.00, 0.21], doorSeamZ: [-0.18, 0.08, 0.29],
        hasAntenna: true, rearHatch: true,
        beltY: 0.58,
        stations: [
          [-0.50, 0.435, 0.46, 0.425, 0.13, 0.29, 0.44, 0.018],
          [-0.44, 0.475, 0.502, 0.462, 0.125, 0.33, 0.515, 0.028],
          [-0.30, 0.515, 0.538, 0.485, 0.125, 0.37, 0.57, 0.028],
          [-0.15, 0.495, 0.512, 0.478, 0.125, 0.38, 0.585, 0.020],
          [ 0.07, 0.495, 0.512, 0.478, 0.125, 0.39, 0.595, 0.016],
          [ 0.29, 0.522, 0.545, 0.49, 0.13, 0.40, 0.608, 0.018],
          [ 0.41, 0.498, 0.518, 0.468, 0.14, 0.39, 0.59, 0.014],
          [ 0.475, 0.46, 0.48, 0.442, 0.155, 0.36, 0.555, 0.010],
          [ 0.50, 0.432, 0.452, 0.42, 0.165, 0.34, 0.525, 0.008],
        ],
        gh: [
          [-0.22, 0.435, 0.41, 0.568, 0.58],
          [-0.04, 0.44, 0.38, 0.58, 0.96],
          [ 0.17, 0.44, 0.378, 0.59, 0.96],
          [ 0.36, 0.425, 0.368, 0.585, 0.875],
          [ 0.455, 0.41, 0.372, 0.565, 0.60],
        ],
        bPillarZ: 0.06, cPillarZ: 0.27,
      };
  }
}

function sampleStation(stations, z) {
  if (z <= stations[0][0]) return stations[0].slice(1);
  const last = stations[stations.length - 1];
  if (z >= last[0]) return last.slice(1);
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i];
    const b = stations[i + 1];
    if (z >= a[0] && z <= b[0]) {
      const t = (z - a[0]) / Math.max(1e-5, b[0] - a[0]);
      const out = [];
      for (let k = 1; k < a.length; k++) out.push(a[k] + (b[k] - a[k]) * t);
      return out;
    }
  }
  return last.slice(1);
}

// Smooth plan-view horizontal bow offset at normalized xRatio in [0..1] (0 = center, 1 = corner)
// Positive curve pushes center OUTWARD relative to corners (front -> -Z, rear -> +Z).
function bumperBowZ(isFront, xRatio, L, curve) {
  const half = L * 0.50;
  const bow = curve * (1 - xRatio * xRatio);
  return isFront ? (-half - bow) : (half + bow);
}

// Builds a curved, outward-facing quad ribbon conformed directly onto the front/rear bumper curve!
// Supports subtle outer-corner vertical sweep (sweep > 0 raises outer corner for aggressive modern headlights).
function buildCurvedFasciaRibbon(xStart, xEnd, y0, y1, segs, isFront, W, L, curve, outOffset, flipU = false, sweep = 0) {
  const pos = [];
  const uvs = [];
  const idx = [];
  const innerAbs = Math.min(Math.abs(xStart), Math.abs(xEnd));
  const outerAbs = Math.max(Math.abs(xStart), Math.abs(xEnd));
  const span = Math.max(1e-4, outerAbs - innerAbs);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = xStart + (xEnd - xStart) * t;
    const xNorm = Math.min(1, Math.abs(x) / (W * 0.45));
    const outerT = Math.max(0, Math.min(1, (Math.abs(x) - innerAbs) / span));
    const dy = sweep * outerT;
    const pinch = sweep !== 0 ? outerT * 0.012 : 0;
    const zBase = bumperBowZ(isFront, xNorm, L, curve);
    const z = isFront ? zBase - outOffset : zBase + outOffset;
    const u = flipU ? (1 - t) : t;
    pos.push(x, y0 + dy + pinch, z, x, y1 + dy * 0.65, z);
    uvs.push(u, 0, u, 1);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    if (isFront) {
      idx.push(a, b, d, a, d, c);
    } else {
      idx.push(a, c, d, a, d, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Builds a curved lower chin splitter / rear diffuser valance hugging the bumper curve seamlessly.
function buildCurvedLip(halfW, y, thickness, depth, isFront, L, curve) {
  const segs = 12;
  const shape = new THREE.Shape();
  for (let i = 0; i <= segs; i++) {
    const u = -1 + (i / segs) * 2;
    const x = u * halfW;
    const zOut = bumperBowZ(isFront, Math.abs(u), L, curve) + (isFront ? -0.025 : 0.028);
    if (i === 0) shape.moveTo(x, -zOut);
    else shape.lineTo(x, -zOut);
  }
  for (let i = segs; i >= 0; i--) {
    const u = -1 + (i / segs) * 2;
    const x = u * halfW * 0.96;
    const zIn = bumperBowZ(isFront, Math.abs(u), L, curve) + (isFront ? depth : -depth);
    shape.lineTo(x, -zIn);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y, 0);
  geo.computeVertexNormals();
  return geo;
}

// Builds a dense, smooth, outward-wound lofted BufferGeometry with crisp wheel-arch cutouts
// AND matching bowed front/rear bumper end-caps so every fascia ribbon sits flush!
function buildLoftedBody(design, L, W, H, wheelFZ, wheelRZ, wheelR) {
  const archR = wheelR * (design.archScale || 1.13);
  const zSet = new Set();
  for (const st of design.stations) zSet.add(Number((st[0] * L).toFixed(4)));
  for (const wz of [wheelFZ, wheelRZ]) {
    const segs = 14;
    for (let i = 0; i <= segs; i++) {
      const a = -1 + (i / segs) * 2;
      const z = wz + a * archR;
      if (z > -L * 0.495 && z < L * 0.495) zSet.add(Number(z.toFixed(4)));
    }
  }
  const zs = [...zSet].sort((a, b) => a - b);

  const ringCount = 14;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i < zs.length; i++) {
    const z = zs[i];
    const zn = z / L;
    const [hwB, hwM, hwT, yB, yM, yBelt, cr] = sampleStation(design.stations, zn);
    let sillY = yB * H;
    let archPush = 0;
    for (const wz of [wheelFZ, wheelRZ]) {
      const dz = Math.abs(z - wz);
      if (dz < archR) {
        const ay = wheelR + Math.sqrt(Math.max(0, archR * archR - dz * dz)) * 0.96;
        if (ay > sillY) sillY = ay;
        archPush = Math.max(archPush, (1 - dz / archR) * 0.022 * W);
      }
    }
    const xb = hwB * W + archPush * 0.4;
    const xm = hwM * W + archPush;
    const xt = hwT * W + archPush * 0.3;
    const yb = Math.min(sillY, yBelt * H - 0.04);
    const ym = Math.max(yb + 0.03, yM * H);
    const yt = yBelt * H;
    const yc = yt + cr * H;
    const u = i / Math.max(1, zs.length - 1);

    // Apply matching front/rear horizontal bumper bow near the ends so fascia curves match 100%!
    const frontFactor = Math.max(0, Math.min(1, (-0.36 - zn) / 0.14));
    const rearFactor = Math.max(0, Math.min(1, (zn - 0.36) / 0.14));
    const zAdj = (xAbs) => {
      const xr = Math.min(1, xAbs / (W * 0.45));
      if (frontFactor > 0) return z - design.noseCurve * frontFactor * (1 - xr * xr);
      if (rearFactor > 0) return z + design.tailCurve * rearFactor * (1 - xr * xr);
      return z;
    };

    const ring = [
      [0, yB * H],
      [xb * 0.96, yb],
      [xm, Math.max(yb + 0.02, ym * 0.98)],
      [xm * 0.995, (ym + yt) * 0.50],
      [xt * 0.99, yt - 0.022],
      [xt * 0.85, yt + cr * H * 0.42],
      [xt * 0.38, yc * 0.995],
      [0, yc],
      [-xt * 0.38, yc * 0.995],
      [-xt * 0.85, yt + cr * H * 0.42],
      [-xt * 0.99, yt - 0.022],
      [-xm * 0.995, (ym + yt) * 0.50],
      [-xm, Math.max(yb + 0.02, ym * 0.98)],
      [-xb * 0.96, yb],
    ];

    for (let j = 0; j < ringCount; j++) {
      positions.push(ring[j][0], ring[j][1], zAdj(Math.abs(ring[j][0])));
      uvs.push(u, j / ringCount);
    }
  }

  for (let i = 0; i < zs.length - 1; i++) {
    for (let j = 0; j < ringCount; j++) {
      const jn = (j + 1) % ringCount;
      const a = i * ringCount + j;
      const b = (i + 1) * ringCount + j;
      const c = (i + 1) * ringCount + jn;
      const d = i * ringCount + jn;
      indices.push(a, d, c, a, c, b);
    }
  }

  // Front cap (normal -Z) bowed at the exact bumper curve
  const fc = positions.length / 3;
  const f0 = design.stations[0];
  positions.push(0, ((f0[4] + f0[6]) * 0.5) * H, zs[0] - design.noseCurve);
  uvs.push(0.5, 0.5);
  for (let j = 0; j < ringCount; j++) indices.push(fc, (j + 1) % ringCount, j);

  // Rear cap (normal +Z) bowed at the exact bumper curve
  const rearStart = (zs.length - 1) * ringCount;
  const rc = positions.length / 3;
  const r0 = design.stations[design.stations.length - 1];
  positions.push(0, ((r0[4] + r0[6]) * 0.5) * H, zs[zs.length - 1] + design.tailCurve);
  uvs.push(0.5, 0.5);
  for (let j = 0; j < ringCount; j++) indices.push(rc, rearStart + j, rearStart + ((j + 1) % ringCount));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Smooth curved tinted glass greenhouse with horizontal windshield/rear bow curvature.
function buildGreenhouseLoft(gh, L, W, H) {
  const ringCount = 10;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i < gh.length; i++) {
    const [zn, hwb, hwt, yb, yt] = gh[i];
    const z = zn * L;
    const xb = hwb * W;
    const xt = hwt * W;
    const y0 = yb * H;
    // Tuck glass top slightly beneath the painted roof cap so dark glass never pokes through!
    const y1 = yt * H - 0.022;
    const bow = i === 0 ? -0.045 : i === gh.length - 1 ? 0.038 : i === 1 ? -0.028 : 0.016;
    const u = i / Math.max(1, gh.length - 1);
    const ring = [
      [0, y0, z + bow * 0.8],
      [xb, y0, z],
      [xb * 0.99, y0 + (y1 - y0) * 0.24, z],
      [xt * 1.02, y1 - 0.03, z + bow * 0.3],
      [xt * 0.55, y1 - 0.005, z + bow * 0.9],
      [0, y1 + 0.004, z + bow],
      [-xt * 0.55, y1 - 0.005, z + bow * 0.9],
      [-xt * 1.02, y1 - 0.03, z + bow * 0.3],
      [-xb * 0.99, y0 + (y1 - y0) * 0.24, z],
      [-xb, y0, z],
    ];
    for (let j = 0; j < ringCount; j++) {
      positions.push(ring[j][0], ring[j][1], ring[j][2]);
      uvs.push(u, j / ringCount);
    }
  }
  for (let i = 0; i < gh.length - 1; i++) {
    for (let j = 0; j < ringCount; j++) {
      const jn = (j + 1) % ringCount;
      const a = i * ringCount + j;
      const b = (i + 1) * ringCount + j;
      const c = (i + 1) * ringCount + jn;
      const d = i * ringCount + jn;
      indices.push(a, d, c, a, c, b);
    }
  }
  const fc = positions.length / 3;
  positions.push(0, ((gh[0][3] + gh[0][4]) * 0.5) * H, gh[0][0] * L - 0.04);
  uvs.push(0.5, 0.5);
  for (let j = 0; j < ringCount; j++) indices.push(fc, (j + 1) % ringCount, j);

  const rs = (gh.length - 1) * ringCount;
  const rc = positions.length / 3;
  const gl = gh[gh.length - 1];
  positions.push(0, ((gl[3] + gl[4]) * 0.5) * H, gl[0] * L + 0.032);
  uvs.push(0.5, 0.5);
  for (let j = 0; j < ringCount; j++) indices.push(rc, rs + j, rs + ((j + 1) % ringCount));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Builds a solid crowned painted roof shell sitting cleanly ABOVE the greenhouse glass.
function buildCrownedRoof(gh, L, W, H) {
  const s1 = gh[1];
  const s2 = gh[gh.length - 2];
  const zSegs = 6;
  const xSegs = 8;
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let iz = 0; iz <= zSegs; iz++) {
    const tz = iz / zSegs;
    const zBase = (s1[0] + (s2[0] - s1[0]) * tz) * L + (-0.015 * (1 - tz) + 0.015 * tz);
    const halfW = (s1[2] + (s2[2] - s1[2]) * tz) * W * 1.06;
    const yEdge = (s1[4] + (s2[4] - s1[4]) * tz) * H - 0.012;
    const zBow = (-0.028 * (1 - tz) + 0.018 * tz);
    for (let ix = 0; ix <= xSegs; ix++) {
      const tx = -1 + (ix / xSegs) * 2;
      const x = tx * halfW;
      const crown = (1 - tx * tx) * 0.052;
      const z = zBase + zBow * (1 - tx * tx);
      pos.push(x, yEdge + crown, z);
      uvs.push(ix / xSegs, tz);
    }
  }
  const stride = xSegs + 1;
  for (let iz = 0; iz < zSegs; iz++) {
    for (let ix = 0; ix < xSegs; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      // Verified outward +Y normal (also visible reliably from chase cam above!)
      idx.push(a, c, d, a, d, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function makePillar(a, b, thickness, depth, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.05, dir.length());
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, len, depth), mat);
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

function buildWheelMesh(wheelR, wheelW, styleId, mats, caliperHex, isLeft) {
  const group = new THREE.Group();
  const sign = isLeft ? -1 : 1;

  const tyreGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 24);
  tyreGeo.rotateZ(Math.PI / 2);
  group.add(new THREE.Mesh(tyreGeo, mats.tyre));

  const sidewallGeo = new THREE.TorusGeometry(wheelR * 0.80, wheelR * 0.145, 8, 24);
  sidewallGeo.rotateY(Math.PI / 2);
  const sw = new THREE.Mesh(sidewallGeo, mats.tyre);
  sw.position.x = sign * (wheelW * 0.44);
  group.add(sw);

  const rimR = wheelR * 0.70;
  const barrelGeo = new THREE.CylinderGeometry(rimR, rimR, wheelW * 0.92, 22, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  group.add(new THREE.Mesh(barrelGeo, mats.darkMetal));

  const lipGeo = new THREE.TorusGeometry(rimR, 0.020, 8, 24);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, mats.alloy);
  lip.position.x = sign * (wheelW * 0.49);
  group.add(lip);

  const discR = wheelR * 0.57;
  const discGeo = new THREE.CylinderGeometry(discR, discR, 0.028, 20);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, mats.brakeDisc);
  disc.position.x = sign * (wheelW * 0.14);
  group.add(disc);

  const hubGeo = new THREE.CylinderGeometry(wheelR * 0.19, wheelR * 0.22, 0.06, 14);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, styleId === 'aero-blade' || styleId === 'carbon-disc' ? mats.carbon : mats.alloy);
  hub.position.x = sign * (wheelW * 0.45);
  group.add(hub);

  const nutGeo = new THREE.CylinderGeometry(wheelR * 0.072, wheelR * 0.072, 0.075, 10);
  nutGeo.rotateZ(Math.PI / 2);
  const nut = new THREE.Mesh(nutGeo, new THREE.MeshStandardMaterial({ color: caliperHex, metalness: 0.72, roughness: 0.26 }));
  nut.position.x = sign * (wheelW * 0.465);
  group.add(nut);

  const spokeX = sign * (wheelW * 0.46);
  if (styleId === 'carbon-disc') {
    const discFace = new THREE.Mesh(new THREE.CircleGeometry(rimR * 0.96, 22), mats.carbon);
    discFace.rotation.y = isLeft ? -Math.PI / 2 : Math.PI / 2;
    discFace.position.x = spokeX;
    group.add(discFace);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.022, rimR * 0.56, 0.028), mats.alloy);
      fin.position.set(spokeX + sign * 0.008, Math.cos(a) * rimR * 0.55, Math.sin(a) * rimR * 0.55);
      fin.rotation.x = a + 0.35;
      group.add(fin);
    }
  } else if (styleId === 'turbine') {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.026, rimR * 0.92, 0.036), mats.alloy);
      s.position.set(spokeX, Math.cos(a) * rimR * 0.47, Math.sin(a) * rimR * 0.47);
      s.rotation.x = a + 0.42;
      group.add(s);
    }
  } else if (styleId === 'mesh-bbs') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      for (const off of [-0.22, 0.22]) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.02, rimR * 0.93, 0.023), mats.alloy);
        s.position.set(spokeX, Math.cos(a) * rimR * 0.48, Math.sin(a) * rimR * 0.48);
        s.rotation.x = a + off;
        group.add(s);
      }
    }
  } else if (styleId === 'forged-y') {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.028, rimR * 0.36, 0.038), mats.alloy);
      base.position.set(spokeX, Math.cos(a) * rimR * 0.26, Math.sin(a) * rimR * 0.26);
      base.rotation.x = a;
      group.add(base);
      for (const ang of [-0.26, 0.26]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.026, rimR * 0.56, 0.026), mats.alloy);
        arm.position.set(spokeX, Math.cos(a + ang * 0.5) * rimR * 0.62, Math.sin(a + ang * 0.5) * rimR * 0.62);
        arm.rotation.x = a + ang;
        group.add(arm);
      }
    }
  } else if (styleId === 'aero-blade') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.026, rimR * 0.86, 0.068), mats.carbon);
      blade.position.set(spokeX, Math.cos(a) * rimR * 0.46, Math.sin(a) * rimR * 0.46);
      blade.rotation.x = a;
      group.add(blade);
      const accent = new THREE.Mesh(new THREE.BoxGeometry(0.03, rimR * 0.78, 0.016), mats.alloy);
      accent.position.set(spokeX + sign * 0.004, Math.cos(a) * rimR * 0.48, Math.sin(a) * rimR * 0.48);
      accent.rotation.x = a + 0.08;
      group.add(accent);
    }
  } else {
    // Crisp 5-twin-spoke showroom silver alloy (exact video look)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      for (const off of [-0.078, 0.078]) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.028, rimR * 0.92, 0.032), mats.alloy);
        s.position.set(spokeX, Math.cos(a + off) * rimR * 0.47, Math.sin(a + off) * rimR * 0.47);
        s.rotation.x = a + off;
        group.add(s);
      }
    }
  }
  return group;
}

function buildSpoiler(styleId, W, L, H, design, mats) {
  const g = new THREE.Group();
  if (styleId === 'none') return g;
  const roofRear = design.gh[design.gh.length - 2];
  const tailZ = design.rearHatch ? (roofRear[0] * L + 0.055) : L * 0.455;
  const deckY = design.rearHatch ? (roofRear[4] * H + 0.008) : design.tailY0 * H + 0.14;

  if (styleId === 'lip') {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.70, 0.03, 0.14), design.rearHatch ? mats.paint : mats.carbon);
    lip.position.set(0, deckY + 0.012, tailZ);
    lip.rotation.x = design.rearHatch ? 0.10 : 0.22;
    g.add(lip);
  } else if (styleId === 'ducktail') {
    const duck = new THREE.Mesh(new THREE.BoxGeometry(W * 0.76, 0.075, 0.20), mats.paint);
    duck.position.set(0, deckY + 0.038, tailZ);
    duck.rotation.x = 0.40;
    g.add(duck);
  } else if (styleId === 'gt-wing') {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.032, 0.23), design.rearHatch ? mats.paint : mats.carbon);
    blade.position.set(0, deckY + (design.rearHatch ? 0.055 : 0.21), tailZ + 0.03);
    blade.rotation.x = 0.10;
    g.add(blade);
    for (const sx of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.034, design.rearHatch ? 0.095 : 0.22, 0.13), mats.darkMetal);
      pylon.position.set(sx * W * 0.24, deckY + (design.rearHatch ? 0.008 : 0.095), tailZ);
      g.add(pylon);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.15, 0.26), mats.paint);
      plate.position.set(sx * W * 0.44, deckY + (design.rearHatch ? 0.055 : 0.22), tailZ + 0.04);
      g.add(plate);
    }
  } else if (styleId === 'swan-neck') {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(W * 0.94, 0.036, 0.26), mats.carbon);
    blade.position.set(0, deckY + 0.24, tailZ + 0.06);
    blade.rotation.x = 0.12;
    g.add(blade);
    for (const sx of [-1, 1]) {
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.26, 0.09), mats.darkMetal);
      stalk.position.set(sx * W * 0.22, deckY + 0.13, tailZ + 0.01);
      stalk.rotation.x = 0.22;
      g.add(stalk);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.19, 0.32), mats.carbon);
      plate.position.set(sx * W * 0.47, deckY + 0.25, tailZ + 0.07);
      g.add(plate);
    }
  } else if (styleId === 'active-aero') {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.032, 0.23), mats.paint);
    blade.position.set(0, deckY + 0.17, tailZ + 0.04);
    blade.rotation.x = 0.18;
    g.add(blade);
    for (const sx of [-1, 1]) {
      const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.19, 8), mats.alloy);
      ram.position.set(sx * W * 0.21, deckY + 0.075, tailZ);
      ram.rotation.x = -0.22;
      g.add(ram);
    }
  }
  return g;
}

function buildExhausts(exhaustStyle, W, L, H, tailCurve, mats, parent) {
  const zAt = (px) => bumperBowZ(false, Math.min(1, Math.abs(px) / (W * 0.45)), L, tailCurve) - 0.018;
  const y = Math.max(0.20, H * 0.165);
  const pipe = (px, py, r = 0.042, rx = Math.PI / 2) => {
    const pz = zAt(px);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.04, 0.075, 16), mats.alloy);
    m.rotation.x = rx;
    m.position.set(px, py, pz);
    parent.add(m);
    const bore = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.78, r * 0.78, 0.082, 14), mats.intake);
    bore.rotation.x = rx;
    bore.position.set(px, py, pz + 0.004);
    parent.add(bore);
  };
  if (exhaustStyle === 'quad') {
    for (const sx of [-1, 1]) {
      pipe(sx * W * 0.30, y, 0.042);
      pipe(sx * W * 0.23, y, 0.042);
    }
  } else if (exhaustStyle === 'center-dual') {
    pipe(-0.072, y, 0.050);
    pipe(0.072, y, 0.050);
  } else if (exhaustStyle === 'center-tri') {
    pipe(-0.105, y, 0.043);
    pipe(0, y, 0.050);
    pipe(0.105, y, 0.043);
  } else if (exhaustStyle === 'top-exit') {
    const mL = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.12, 14), mats.alloy);
    mL.rotation.x = 0.45; mL.position.set(-0.12, H * 0.54, L * 0.32); parent.add(mL);
    const mR = mL.clone(); mR.position.x = 0.12; parent.add(mR);
  } else if (exhaustStyle === 'single') {
    pipe(W * 0.27, y, 0.044);
  } else if (exhaustStyle === 'side') {
    // Mercedes-AMG G 63 signature twin side-exit chrome exhaust pipes
    for (const sx of [-1, 1]) {
      for (const dz of [-0.075, 0.075]) {
        const ep = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.14, 14), mats.alloy);
        ep.rotation.z = Math.PI / 2;
        ep.position.set(sx * (W * 0.49), y + 0.015, L * 0.16 + dz);
        parent.add(ep);
        const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.15, 12), mats.intake);
        bore.rotation.z = Math.PI / 2;
        bore.position.set(sx * (W * 0.495), y + 0.015, L * 0.16 + dz);
        parent.add(bore);
      }
    }
  } else {
    pipe(-W * 0.27, y, 0.050);
    pipe(W * 0.27, y, 0.050);
  }
}

export function buildCarExterior(carOrId, rawCustom = null, env = null) {
  const car = typeof carOrId === 'string' ? getCarById(carOrId) : carOrId;
  const custom = sanitizeCustomization(rawCustom, car);
  const b = car.body;
  const d = getCarDesign(b.shape);
  const paintInfo = getPaint(custom.paintId);
  const finish = getFinish(custom.finishId);
  const tint = getWindowTint(custom.tintId);
  const kitAdd = custom.bodyKitId === 'track' ? 0.10 : custom.bodyKitId === 'widebody' ? 0.07 : custom.bodyKitId === 'street' ? 0.025 : 0;

  const L = b.L;
  const W = b.W + kitAdd;
  const H = b.H;
  const wheelR = Math.min(b.wheelR, H * 0.272);
  const wheelW = Math.min(0.32, 0.255 + kitAdd * 0.4);
  const wheelFZ = d.wheelF * L;
  const wheelRZ = d.wheelR * L;
  const trackX = W * 0.435;

  const carbonMaps = getCarbonTextures();
  const grilleTex = getGrilleTexture();
  const plateTex = getPlateTexture(d.plate);
  const headTex = getHeadlightTexture(d.roundLights);
  const tailTex = getTaillightTexture();
  const glassTex = getGlassTexture();

  const mats = {
    paint: new THREE.MeshPhysicalMaterial({
      color: paintInfo.hex,
      metalness: Math.min(0.55, finish.metalness * 0.65),
      roughness: Math.max(0.16, finish.roughness * 0.90),
      clearcoat: finish.clearcoat,
      clearcoatRoughness: Math.max(0.05, finish.clearcoatRoughness * 0.80),
      envMap: env,
      envMapIntensity: env ? 0.98 : 0.42,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: tint.color,
      map: glassTex,
      metalness: 0.28,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: Math.max(0.86, tint.opacity),
      envMap: env,
      envMapIntensity: env ? 1.15 : 0.55,
    }),
    carbon: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: carbonMaps.map,
      bumpMap: carbonMaps.bump,
      bumpScale: 0.006,
      roughness: 0.46,
      metalness: 0.25,
      envMap: env,
      envMapIntensity: env ? 0.65 : 0.3,
    }),
    grille: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: grilleTex,
      roughness: 0.72,
      metalness: 0.16,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    plate: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: plateTex,
      roughness: 0.38,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    intake: new THREE.MeshStandardMaterial({ color: 0x0b0e12, roughness: 0.85, metalness: 0.08, side: THREE.DoubleSide }),
    trimBlack: new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: 0.62, metalness: 0.14 }),
    glossBlack: new THREE.MeshPhysicalMaterial({
      color: 0x0e1117,
      roughness: 0.16,
      metalness: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMap: env,
      envMapIntensity: env ? 1.15 : 0.45,
    }),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x1e232c, roughness: 0.42, metalness: 0.72, envMap: env }),
    alloy: new THREE.MeshStandardMaterial({ color: 0xd8e0ea, roughness: 0.20, metalness: 0.88, envMap: env, envMapIntensity: env ? 1.2 : 0.48 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.92, metalness: 0.04 }),
    brakeDisc: new THREE.MeshStandardMaterial({ color: 0x808892, roughness: 0.32, metalness: 0.85, envMap: env }),
    caliper: new THREE.MeshStandardMaterial({ color: b.caliperHex, roughness: 0.30, metalness: 0.52 }),
    head: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: headTex,
      emissive: 0xdbeeff,
      emissiveMap: headTex,
      emissiveIntensity: 0.72,
      roughness: 0.10,
      metalness: 0.22,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    drl: new THREE.MeshStandardMaterial({ color: 0xf4fbff, emissive: 0xdcf4ff, emissiveIntensity: 1.4 }),
    tail: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tailTex,
      emissive: 0xff1c32,
      emissiveMap: tailTex,
      emissiveIntensity: 0.85,
      roughness: 0.16,
      metalness: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    rev: new THREE.MeshStandardMaterial({ color: 0xe8edf2, emissive: 0xffffff, emissiveIntensity: 0.0 }),
    indLeft: new THREE.MeshStandardMaterial({ color: 0x7a480a, emissive: 0xff9d00, emissiveIntensity: 0.0 }),
    indRight: new THREE.MeshStandardMaterial({ color: 0x7a480a, emissive: 0xff9d00, emissiveIntensity: 0.0 }),
  };

  const group = new THREE.Group();
  const cabinMeshes = [];
  const cockpitOnlyMeshes = [];

  // 1. Multi-station lofted primary automotive shell with clean wheel-arch cutouts & bowed bumpers
  const lowerHull = new THREE.Mesh(buildLoftedBody(d, L, W, H, wheelFZ, wheelRZ, wheelR), mats.paint);
  group.add(lowerHull);
  cabinMeshes.push(lowerHull);

  // Clean sloped bonnet visible only in Cockpit view
  const hoodLen = Math.max(0.95, (d.gh[0][0] + 0.50) * L + 0.06);
  const cockpitHood = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.045, hoodLen), mats.paint);
  cockpitHood.position.set(0, Math.max(0.42, d.beltY * H - 0.16), (-0.50 * L) + hoodLen * 0.5 - 0.04);
  cockpitHood.rotation.x = 0.095;
  cockpitHood.visible = false;
  group.add(cockpitHood);
  cockpitOnlyMeshes.push(cockpitHood);

  // Matte underbody chassis floor pan
  const floorTray = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.04, L * 0.84), mats.intake);
  floorTray.position.set(0, Math.max(0.11, b.groundClear), 0);
  group.add(floorTray);

  // 2. Curved tinted glass greenhouse + crowned painted roof panel
  const greenhouse = new THREE.Mesh(buildGreenhouseLoft(d.gh, L, W, H), mats.glass);
  group.add(greenhouse);
  cabinMeshes.push(greenhouse);

  if (!d.targaBar) {
    const roofMesh = new THREE.Mesh(buildCrownedRoof(d.gh, L, W, H), d.blackRoof ? mats.glossBlack : mats.paint);
    group.add(roofMesh);
    cabinMeshes.push(roofMesh);
    // Clean front & rear roof header caps tying the left & right pillars seamlessly
    const rF = d.gh[1];
    const rB = d.gh[d.gh.length - 2];
    const fHdr = new THREE.Mesh(new THREE.BoxGeometry(rF[2] * W * 2.02, 0.05, 0.09), d.blackRoof ? mats.glossBlack : mats.paint);
    fHdr.position.set(0, rF[4] * H - 0.015, rF[0] * L - 0.01);
    group.add(fHdr);
    const bHdr = new THREE.Mesh(new THREE.BoxGeometry(rB[2] * W * 2.02, 0.05, 0.09), d.blackRoof ? mats.glossBlack : mats.paint);
    bHdr.position.set(0, rB[4] * H - 0.015, rB[0] * L + 0.01);
    group.add(bHdr);
    cabinMeshes.push(fHdr, bHdr);
  }

  // Raised anodized SUV roof rails (Brezza, Scorpio-N, Fortuner, LC 300, Defender 110)
  if (d.hasRoofRails) {
    const rF = d.gh[1];
    const rB = d.gh[d.gh.length - 2];
    const z0 = rF[0] * L + 0.12;
    const z1 = rB[0] * L - 0.12;
    const rLen = Math.max(0.8, z1 - z0);
    const ry = ((rF[4] + rB[4]) * 0.5) * H + 0.062;
    const rx = rF[2] * W * 0.86;
    for (const sx of [-1, 1]) {
      const railBar = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.028, rLen), mats.alloy);
      railBar.position.set(sx * rx, ry, (z0 + z1) * 0.5);
      group.add(railBar);
      cabinMeshes.push(railBar);
      for (const fz of [z0 + 0.12, (z0 + z1) * 0.5, z1 - 0.12]) {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.052, 0.095), mats.trimBlack);
        foot.position.set(sx * rx, ry - 0.026, fz);
        group.add(foot);
        cabinMeshes.push(foot);
      }
    }
  }

  // Subtle roof shark-fin antenna
  if (d.hasAntenna) {
    const rEnd = d.gh[d.gh.length - 2];
    const ant = new THREE.Mesh(new THREE.ConeGeometry(0.030, 0.095, 4), mats.trimBlack);
    ant.scale.set(0.65, 1.0, 2.0);
    ant.position.set(0, rEnd[4] * H + 0.048, rEnd[0] * L - 0.11);
    ant.rotation.x = -0.32;
    group.add(ant);
    cabinMeshes.push(ant);
  }

  // Windshield base black cowl & twin wipers
  const wsZ = d.gh[0][0] * L - 0.025;
  const wsY = d.gh[0][3] * H + 0.015;
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.028, 0.085), mats.trimBlack);
  cowl.position.set(0, wsY, wsZ);
  group.add(cowl);
  cabinMeshes.push(cowl);
  for (const wx of [-W * 0.18, W * 0.11]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.25, 0.016, 0.022), mats.trimBlack);
    wiper.position.set(wx, wsY + 0.018, wsZ + 0.02);
    wiper.rotation.y = 0.09;
    group.add(wiper);
    cabinMeshes.push(wiper);
  }

  // 3. Properly raked painted A-pillars, sculpted C-pillars, black B-pillars, window rails, wheel wells, mirrors & handles
  const gh0 = d.gh[0], gh1 = d.gh[1], ghP = d.gh[d.gh.length - 2], ghL = d.gh[d.gh.length - 1];
  for (const sx of [-1, 1]) {
    // Raked A-pillar connecting gh0[0] -> gh1[0] cleanly into the roof corner (zero protruding ears!)
    const aBot = new THREE.Vector3(sx * gh0[1] * W * 0.99, gh0[3] * H + 0.005, gh0[0] * L);
    const aTop = new THREE.Vector3(sx * gh1[2] * W * 0.99, gh1[4] * H - 0.024, gh1[0] * L);
    const aPil = makePillar(aBot, aTop, 0.048, 0.056, d.blackRoof ? mats.glossBlack : mats.paint);
    group.add(aPil);
    cabinMeshes.push(aPil);

    // Swept C/D-pillar sail panel tucked flush onto rear glass edge
    const cBot = new THREE.Vector3(sx * ghL[1] * W * 0.985, ghL[3] * H + 0.005, ghL[0] * L - 0.01);
    const cTop = new THREE.Vector3(sx * ghP[2] * W * 0.985, ghP[4] * H - 0.026, ghP[0] * L - 0.005);
    const cPil = makePillar(cBot, cTop, 0.048, 0.085, d.blackRoof ? mats.glossBlack : mats.paint);
    group.add(cPil);
    cabinMeshes.push(cPil);

    // Roofline rail connecting A-top to C-top seamlessly
    const rail = makePillar(aTop, cTop, 0.050, 0.052, (d.targaBar || d.blackRoof) ? mats.glossBlack : mats.paint);
    group.add(rail);
    cabinMeshes.push(rail);

    // Matte black B-pillar divider flush on side glass
    const bBot = new THREE.Vector3(sx * gh1[1] * W * 0.995, gh1[3] * H + 0.01, d.bPillarZ * L);
    const bTop = new THREE.Vector3(sx * gh1[2] * W * 1.02, gh1[4] * H - 0.028, d.bPillarZ * L);
    const bPil = makePillar(bBot, bTop, 0.036, 0.072, mats.trimBlack);
    group.add(bPil);
    cabinMeshes.push(bPil);

    // Optional C-quarter divider on 4-door / hatch bodies
    if (d.handleZ.length > 1) {
      const qBot = new THREE.Vector3(sx * ghP[1] * W * 0.99, ghP[3] * H + 0.01, d.cPillarZ * L);
      const qTop = new THREE.Vector3(sx * ghP[2] * W * 1.015, ghP[4] * H - 0.032, d.cPillarZ * L);
      const qPil = makePillar(qBot, qTop, 0.030, 0.048, mats.trimBlack);
      group.add(qPil);
      cabinMeshes.push(qPil);
    }

    // Crisp black window-sill beltline seal strip
    const beltStart = new THREE.Vector3(sx * gh0[1] * W * 1.01, gh0[3] * H + 0.01, gh0[0] * L + 0.04);
    const beltEnd = new THREE.Vector3(sx * ghL[1] * W * 1.01, ghL[3] * H + 0.01, ghL[0] * L - 0.04);
    const beltSeal = makePillar(beltStart, beltEnd, 0.028, 0.024, mats.trimBlack);
    group.add(beltSeal);
    cabinMeshes.push(beltSeal);

    // Subtle panel shutlines on side doors (thin realistic crease, not thick black stripes)
    for (const sz of d.doorSeamZ) {
      const st = sampleStation(d.stations, sz);
      const seam = new THREE.Mesh(
        new THREE.BoxGeometry(0.005, (st[5] - st[3]) * H * 0.84, 0.006),
        mats.trimBlack
      );
      seam.position.set(sx * (st[1] * W + 0.002), ((st[3] + st[5]) * 0.5) * H, sz * L);
      group.add(seam);
      cabinMeshes.push(seam);
    }

    // Properly oriented tucked inner wheel-well liners (upper arch ONLY, zero protruding wings!)
    for (const wz of [wheelFZ, wheelRZ]) {
      const wellGeo = new THREE.CylinderGeometry(wheelR * 1.05, wheelR * 1.05, wheelW * 1.06, 18, 1, true, 0, Math.PI);
      wellGeo.rotateZ(Math.PI / 2); // Y -> -X (axle), X>=0 -> Y>=0 (STRICTLY upper arch!)
      const well = new THREE.Mesh(wellGeo, mats.intake);
      well.position.set(sx * (trackX - 0.04), wheelR, wz);
      group.add(well);
      cabinMeshes.push(well);

      // Subtle painted (or matte-black rugged SUV cladding) fender arch lip
      const lipGeo = new THREE.TorusGeometry(wheelR * (d.archScale * 0.99), (d.hasCladding ? 0.036 : 0.022) + kitAdd * 0.10, 8, 22, Math.PI);
      lipGeo.rotateY(Math.PI / 2); // keeps Y>=0 (upper arch!), maps X -> -Z
      const archLip = new THREE.Mesh(lipGeo, d.hasCladding ? mats.trimBlack : mats.paint);
      archLip.position.set(sx * (W * 0.494), wheelR, wz);
      group.add(archLip);
      cabinMeshes.push(archLip);
    }

    // Rugged SUV lower side cladding & optional aluminum running boards / side steps
    const skirtLen = Math.max(1.25, Math.abs(wheelRZ - wheelFZ) - wheelR * 2.02);
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry((d.hasCladding ? 0.072 : 0.062) + kitAdd * 0.25, d.hasCladding ? 0.115 : 0.068, skirtLen),
      custom.bodyKitId === 'stock' ? mats.trimBlack : mats.carbon
    );
    skirt.position.set(sx * (W * 0.478), b.groundClear + (d.hasCladding ? 0.078 : 0.055), (wheelFZ + wheelRZ) * 0.5);
    group.add(skirt);

    if (d.hasSideSteps) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.032, skirtLen * 0.98), mats.trimBlack);
      step.position.set(sx * (W * 0.505), b.groundClear + 0.038, (wheelFZ + wheelRZ) * 0.5);
      group.add(step);
      const stepTrim = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.022, skirtLen * 0.94), mats.alloy);
      stepTrim.position.set(sx * (W * 0.556), b.groundClear + 0.044, (wheelFZ + wheelRZ) * 0.5);
      group.add(stepTrim);
    }

    // Defender 110 iconic floating body-color C-pillar panel & side utility gear box
    if (d.defenderBoxPillars) {
      const panelH = Math.max(0.2, (ghP[4] - ghP[3]) * H - 0.055);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.026, panelH, L * 0.088), mats.paint);
      panel.position.set(sx * (ghP[1] * W * 0.968), ((ghP[3] + ghP[4]) * 0.5) * H - 0.015, L * 0.305);
      group.add(panel);
      cabinMeshes.push(panel);
    }
    if (d.sideGearBox && sx > 0) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.095, H * 0.21, L * 0.11), mats.trimBlack);
      box.position.set(sx * (ghP[1] * W * 1.02), ((ghP[3] + ghP[4]) * 0.52) * H, L * 0.375);
      group.add(box);
      const boxTrim = new THREE.Mesh(new THREE.BoxGeometry(0.014, H * 0.18, L * 0.088), mats.alloy);
      boxTrim.position.set(sx * (ghP[1] * W * 1.068), ((ghP[3] + ghP[4]) * 0.52) * H, L * 0.375);
      group.add(boxTrim);
      cabinMeshes.push(box, boxTrim);
    }

    // Side wing mirrors mounted neatly on front door corners
    const mSt = sampleStation(d.stations, d.mirrorZ);
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.040), mats.trimBlack);
    stalk.position.set(sx * (mSt[2] * W + 0.015), mSt[5] * H - 0.01, d.mirrorZ * L);
    group.add(stalk);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.084, 0.12), mats.paint);
    housing.position.set(sx * (mSt[2] * W + 0.082), mSt[5] * H + 0.015, d.mirrorZ * L + 0.018);
    housing.rotation.y = sx * 0.18;
    group.add(housing);
    const mirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.058), mats.alloy);
    mirrorGlass.position.set(sx * (mSt[2] * W + 0.082), mSt[5] * H + 0.015, d.mirrorZ * L + 0.080);
    mirrorGlass.rotation.y = sx * 0.18;
    group.add(mirrorGlass);
    cabinMeshes.push(stalk, housing, mirrorGlass);

    // Flush body-colored door handles
    for (const hz of d.handleZ) {
      const hSt = sampleStation(d.stations, hz);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.145), mats.paint);
      handle.position.set(sx * (hSt[1] * W + 0.011), hSt[5] * H - 0.08, hz * L);
      group.add(handle);
      const recess = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.036, 0.16), mats.trimBlack);
      recess.position.set(sx * (hSt[1] * W + 0.003), hSt[5] * H - 0.08, hz * L);
      group.add(recess);
      cabinMeshes.push(handle, recess);
    }

    if (d.sideBlade) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.032, H * 0.21, L * 0.13), mats.grille);
      vent.position.set(sx * (W * 0.488), H * 0.35, wheelRZ - wheelR * 1.65);
      group.add(vent);
    }
    if (d.canards || custom.bodyKitId === 'track') {
      const cx = sx * W * 0.43;
      const cz = bumperBowZ(true, 0.94, L, d.noseCurve) + 0.06;
      const can = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.016, 0.16), mats.carbon);
      can.position.set(cx, b.groundClear + 0.14, cz);
      can.rotation.set(0.18, sx * 0.24, sx * -0.14);
      group.add(can);
    }
  }

  // 4. Front fascia: curved wrap-around ribbons mathematically conformed to the bowed bumper!
  // Upper honeycomb grille
  const uGrille = new THREE.Mesh(
    buildCurvedFasciaRibbon(-W * d.grilleX, W * d.grilleX, d.grilleY0 * H, d.grilleY1 * H, 8, true, W, L, d.noseCurve, 0.016),
    mats.grille
  );
  group.add(uGrille);

  // Subtle horizontal chrome slat bar(s) (Baleno, Brezza, Innova Hycross, LC 300, Defender)
  if (d.horizontalSlats) {
    const n = d.horizontalSlats;
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      const y0 = (d.grilleY0 + (d.grilleY1 - d.grilleY0) * f - 0.012) * H;
      const slat = new THREE.Mesh(
        buildCurvedFasciaRibbon(-W * (d.grilleX - 0.012), W * (d.grilleX - 0.012), y0, y0 + 0.016 * H, 8, true, W, L, d.noseCurve, 0.024),
        mats.alloy
      );
      group.add(slat);
    }
  } else if (d.chromeSlat) {
    const slat = new THREE.Mesh(
      buildCurvedFasciaRibbon(-W * (d.grilleX - 0.015), W * (d.grilleX - 0.015), (d.grilleY0 + 0.065) * H, (d.grilleY0 + 0.082) * H, 8, true, W, L, d.noseCurve, 0.022),
      mats.alloy
    );
    group.add(slat);
  }

  // Iconic vertical chrome slats (Thar 7-slat, Scorpio-N 6-slat, AMG G 63 Panamericana 11-slat)
  if (d.verticalSlats) {
    const n = d.verticalSlats;
    const gx = W * (d.grilleX - 0.018);
    const yMid = ((d.grilleY0 + d.grilleY1) * 0.5) * H;
    const sH = (d.grilleY1 - d.grilleY0) * H * 0.92;
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : -1 + (i / (n - 1)) * 2;
      const sx = t * gx;
      const sz = bumperBowZ(true, Math.abs(sx) / (W * 0.45), L, d.noseCurve) - 0.024;
      const slat = new THREE.Mesh(new THREE.BoxGeometry(n > 8 ? 0.016 : 0.026, sH, 0.022), n === 7 ? mats.trimBlack : mats.alloy);
      slat.position.set(sx, yMid, sz);
      group.add(slat);
    }
  }

  // Fortuner Legender split dual-tier gloss-black jaw surround
  if (d.splitLegenderGrille) {
    const jaw = new THREE.Mesh(
      buildCurvedFasciaRibbon(-W * 0.40, W * 0.40, 0.16 * H, 0.35 * H, 8, true, W, L, d.noseCurve, 0.020),
      mats.trimBlack
    );
    group.add(jaw);
    const brow = new THREE.Mesh(
      buildCurvedFasciaRibbon(-W * 0.25, W * 0.25, 0.455 * H, 0.472 * H, 6, true, W, L, d.noseCurve, 0.024),
      mats.alloy
    );
    group.add(brow);
  }

  // Brushed silver front & rear SUV skid plates
  if (d.hasSkidPlate) {
    const fSkid = new THREE.Mesh(
      buildCurvedFasciaRibbon(-W * 0.24, W * 0.24, b.groundClear + 0.01, b.groundClear + 0.105, 6, true, W, L, d.noseCurve, 0.028),
      mats.alloy
    );
    group.add(fSkid);
    const rSkid = new THREE.Mesh(
      buildCurvedFasciaRibbon(-W * 0.24, W * 0.24, b.groundClear + 0.015, b.groundClear + 0.105, 6, false, W, L, d.tailCurve, 0.026),
      mats.alloy
    );
    group.add(rSkid);
  }

  // Lower black bumper air dam
  const lGrille = new THREE.Mesh(
    buildCurvedFasciaRibbon(-W * d.lowerX, W * d.lowerX, d.lowerY0 * H, d.lowerY1 * H, 10, true, W, L, d.noseCurve, 0.016),
    mats.grille
  );
  group.add(lGrille);

  // Front crisp Indian HSRP license plate centered flush on bumper
  const pY0 = Math.max(0.24, d.grilleY0 * H - 0.10);
  const fPlate = new THREE.Mesh(
    buildCurvedFasciaRibbon(-0.24, 0.24, pY0, pY0 + 0.105, 4, true, W, L, d.noseCurve, 0.028, true),
    mats.plate
  );
  group.add(fPlate);

  // Curved front chin splitter tucked cleanly inside the tapered corners
  const splitter = new THREE.Mesh(
    buildCurvedLip(W * 0.435, b.groundClear + 0.008, 0.024, 0.16, true, L, d.noseCurve),
    custom.bodyKitId === 'stock' ? mats.trimBlack : mats.carbon
  );
  group.add(splitter);

  // Wrap-around projector headlights OR iconic 3D circular halo LED pods (Thar, Defender 110, G 63)
  for (const sx of [-1, 1]) {
    if (d.roundLights) {
      const hx = sx * W * ((d.headX0 + d.headX1) * 0.5);
      const hy = ((d.headY0 + d.headY1) * 0.5) * H;
      const hr = Math.min(0.115, ((d.headY1 - d.headY0) * H) * 0.50);
      const hz = bumperBowZ(true, Math.abs(hx) / (W * 0.45), L, d.noseCurve) - 0.018;
      // Matte-black recessed bezel surround
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(hr * 1.18, hr * 1.24, 0.036, 22), mats.glossBlack);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(hx, hy, hz + 0.004);
      group.add(bezel);
      // Bright outer LED angel-eye ring
      const halo = new THREE.Mesh(new THREE.TorusGeometry(hr * 0.90, 0.013, 8, 26), mats.drl);
      halo.position.set(hx, hy, hz - 0.014);
      group.add(halo);
      // Inner glass projector lens
      const lens = new THREE.Mesh(new THREE.CircleGeometry(hr * 0.72, 20), mats.drl);
      lens.rotation.y = Math.PI;
      lens.position.set(hx, hy, hz - 0.015);
      group.add(lens);
      // Tiny round amber side turn blinker dot
      const indF = new THREE.Mesh(new THREE.CircleGeometry(0.022, 12), sx < 0 ? mats.indLeft : mats.indRight);
      indF.rotation.y = Math.PI;
      indF.position.set(hx + sx * (hr * 1.28), hy - hr * 0.35, hz - 0.010);
      group.add(indF);
    } else {
      const hx0 = sx < 0 ? -W * d.headX1 : W * d.headX0;
      const hx1 = sx < 0 ? -W * d.headX0 : W * d.headX1;
      const hRibbon = new THREE.Mesh(
        buildCurvedFasciaRibbon(hx0, hx1, d.headY0 * H, d.headY1 * H, 6, true, W, L, d.noseCurve, 0.012, sx < 0, d.headSweep || 0),
        mats.head
      );
      group.add(hRibbon);

      // Subtle amber corner turn indicator on outer edge of headlight
      const ix0 = sx < 0 ? -W * d.headX1 : W * (d.headX1 - 0.036);
      const ix1 = sx < 0 ? -W * (d.headX1 - 0.036) : W * d.headX1;
      const sw = d.headSweep || 0;
      const indF = new THREE.Mesh(
        buildCurvedFasciaRibbon(ix0, ix1, d.headY0 * H + sw, (d.headY0 + 0.022) * H + sw, 2, true, W, L, d.noseCurve, 0.015),
        sx < 0 ? mats.indLeft : mats.indRight
      );
      group.add(indF);
    }

    if (d.fogLights) {
      const fx = sx * W * 0.37;
      const fz = bumperBowZ(true, 0.82, L, d.noseCurve) - 0.016;
      const fogPod = new THREE.Mesh(
        buildCurvedFasciaRibbon(
          sx < 0 ? -W * 0.42 : W * 0.32,
          sx < 0 ? -W * 0.32 : W * 0.42,
          d.lowerY0 * H, (d.lowerY1 - 0.01) * H, 3, true, W, L, d.noseCurve, 0.016
        ),
        mats.trimBlack
      );
      group.add(fogPod);
      const fogLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.022, 14), mats.drl);
      fogLamp.rotation.x = Math.PI / 2;
      fogLamp.position.set(fx, ((d.lowerY0 + d.lowerY1 - 0.01) * 0.5) * H, fz - 0.004);
      group.add(fogLamp);
    }
  }

  // Optional classic muscle chrome bumpers (conformed curved bar)
  if (d.hasBumperChrome) {
    const fBmp = new THREE.Mesh(
      buildCurvedFasciaRibbon(-W * 0.44, W * 0.44, b.groundClear + 0.13, b.groundClear + 0.195, 10, true, W, L, d.noseCurve, 0.036),
      mats.alloy
    );
    group.add(fBmp);
    const rBmp = new THREE.Mesh(
      buildCurvedFasciaRibbon(-W * 0.44, W * 0.44, b.groundClear + 0.13, b.groundClear + 0.195, 10, false, W, L, d.tailCurve, 0.036),
      mats.alloy
    );
    group.add(rBmp);
  }

  // 5. Rear fascia: curved clear-lens taillights, rear plate, dark diffuser valance, chrome exhausts
  for (const sx of [-1, 1]) {
    const tx0 = sx < 0 ? -W * d.tailX1 : W * d.tailX0;
    const tx1 = sx < 0 ? -W * d.tailX0 : W * d.tailX1;
    const tRibbon = new THREE.Mesh(
      buildCurvedFasciaRibbon(tx0, tx1, d.tailY0 * H, d.tailY1 * H, 6, false, W, L, d.tailCurve, 0.013, sx < 0, d.tailSweep || 0),
      mats.tail
    );
    group.add(tRibbon);

    const rx0 = sx < 0 ? -W * (d.tailX0 + 0.08) : W * d.tailX0;
    const rx1 = sx < 0 ? -W * d.tailX0 : W * (d.tailX0 + 0.08);
    const rev = new THREE.Mesh(
      buildCurvedFasciaRibbon(rx0, rx1, (d.tailY0 + 0.005) * H, (d.tailY0 + 0.028) * H, 2, false, W, L, d.tailCurve, 0.017),
      mats.rev
    );
    group.add(rev);

    const ir0 = sx < 0 ? -W * d.tailX1 : W * (d.tailX1 - 0.07);
    const ir1 = sx < 0 ? -W * (d.tailX1 - 0.07) : W * d.tailX1;
    const tsw = d.tailSweep || 0;
    const indR = new THREE.Mesh(
      buildCurvedFasciaRibbon(ir0, ir1, (d.tailY0 + 0.005) * H + tsw, (d.tailY0 + 0.028) * H + tsw, 2, false, W, L, d.tailCurve, 0.017),
      sx < 0 ? mats.indLeft : mats.indRight
    );
    group.add(indR);
  }

  // Rear spare tyre (Thar, Defender 110, G 63) — note: dynamic IND plate is rendered by vehicle.js (no duplicate!)
  if (d.hasRearSpare) {
    const spareR = Math.min(wheelR * 0.96, 0.40);
    const spareZ = bumperBowZ(false, 0, L, d.tailCurve) + 0.14;
    const spareY = H * 0.56;
    const spareGroup = new THREE.Group();
    spareGroup.position.set(0, spareY, spareZ);
    if (d.hardSpareCover) {
      // Mercedes-AMG G 63 glossy black hard spare cover with chrome bezel ring
      const cov = new THREE.Mesh(new THREE.CylinderGeometry(spareR, spareR, 0.24, 24), mats.glossBlack);
      cov.rotation.x = Math.PI / 2;
      spareGroup.add(cov);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(spareR * 0.99, 0.024, 10, 28), mats.alloy);
      ring.position.z = 0.09;
      spareGroup.add(ring);
    } else {
      // Exposed rugged alloy spare wheel (Thar 4x4 & Defender 110)
      const sw = buildWheelMesh(spareR, 0.24, custom.wheelId, mats, b.caliperHex, false);
      sw.rotation.y = -Math.PI / 2;
      spareGroup.add(sw);
    }
    group.add(spareGroup);
    cabinMeshes.push(spareGroup);
  }

  // Dark lower rear diffuser valance conformed to the curved tail
  const diff = new THREE.Mesh(
    buildCurvedFasciaRibbon(-W * 0.39, W * 0.39, b.groundClear + 0.02, b.groundClear + 0.16, 10, false, W, L, d.tailCurve, 0.018),
    custom.bodyKitId === 'stock' ? mats.trimBlack : mats.carbon
  );
  group.add(diff);
  const diffLip = new THREE.Mesh(
    buildCurvedLip(W * 0.41, b.groundClear + 0.015, 0.026, 0.14, false, L, d.tailCurve),
    custom.bodyKitId === 'stock' ? mats.trimBlack : mats.carbon
  );
  group.add(diffLip);
  for (const fx of [-0.26, -0.13, 0, 0.13, 0.26]) {
    const fz = bumperBowZ(false, Math.abs(fx) / 0.45, L, d.tailCurve) + 0.022;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.11, 0.08), mats.trimBlack);
    fin.position.set(fx * W, b.groundClear + 0.075, fz);
    group.add(fin);
  }

  // Optional hood scoop, targa roll hoops, roof scoop, shark fin & louvers
  if (d.hoodScoop) {
    const sc = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.064, 0.54), mats.paint);
    sc.position.set(0, d.beltY * H * 0.94, -L * 0.27);
    group.add(sc);
    const scIn = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.042, 0.055), mats.grille);
    scIn.position.set(0, d.beltY * H * 0.94, -L * 0.27 - 0.27);
    group.add(scIn);
  }
  if (d.targaBar) {
    for (const sx of [-1, 1]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.024, 8, 16, Math.PI), mats.alloy);
      hoop.position.set(sx * W * 0.20, d.beltY * H + 0.05, L * 0.16);
      group.add(hoop);
      cabinMeshes.push(hoop);
    }
  }
  if (d.roofScoop) {
    const rs = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.075, 0.42), mats.carbon);
    rs.position.set(0, H * 0.99, -0.02);
    group.add(rs);
    cabinMeshes.push(rs);
  }
  if (d.sharkFin) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.19, L * 0.21), mats.carbon);
    fin.position.set(0, H * 0.77, L * 0.21);
    fin.rotation.x = 0.22;
    group.add(fin);
    cabinMeshes.push(fin);
  }
  if (d.engineLouvers) {
    for (let i = 0; i < 4; i++) {
      const lv = new THREE.Mesh(new THREE.BoxGeometry(W * 0.42, 0.022, 0.095), mats.intake);
      lv.position.set(0, H * 0.56 - i * 0.014, L * 0.21 + i * 0.15);
      lv.rotation.x = 0.16;
      group.add(lv);
    }
  }

  buildExhausts(b.exhaust, W, L, H, d.tailCurve, mats, group);
  const spoilerGroup = buildSpoiler(custom.spoilerId, W, L, H, d, mats);
  group.add(spoilerGroup);

  // 6. 4 detailed bright silver alloy wheels + fixed brake calipers
  const wheels = [];
  const pivots = [];
  const wheelCoords = [
    [-trackX, wheelFZ, true],
    [trackX, wheelFZ, true],
    [-trackX, wheelRZ, false],
    [trackX, wheelRZ, false],
  ];
  for (const [wx, wz, isFront] of wheelCoords) {
    const isLeft = wx < 0;
    const piv = new THREE.Group();
    piv.position.set(wx, wheelR, wz);
    group.add(piv);
    if (isFront) pivots.push(piv);

    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.075, wheelR * 0.34, wheelR * 0.24), mats.caliper);
    cal.position.set((isLeft ? -1 : 1) * (wheelW * 0.18), wheelR * 0.12, isFront ? wheelR * 0.34 : -wheelR * 0.34);
    piv.add(cal);

    const wMesh = buildWheelMesh(wheelR, wheelW, custom.wheelId, mats, b.caliperHex, isLeft);
    piv.add(wMesh);
    wheels.push(wMesh);
  }

  group.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = false;
    }
  });

  return {
    group,
    refs: {
      mats,
      wheels,
      pivots,
      cabinMeshes,
      cockpitOnlyMeshes,
      spoilerGroup,
      wheelR,
      bodyLength: L,
      bodyWidth: W,
      bodyHeight: H,
      hasRearSpare: Boolean(d.hasRearSpare),
      tailCurve: Number(d.tailCurve) || 0,
    },
  };
}

export function disposeCarGroup(group) {
  if (!group) return;
  const isExternal = Boolean(group.userData?.isExternal);
  const geos = new Set();
  const mats = new Set();
  group.traverse(o => {
    if (o.isMesh) {
      if (!isExternal && o.geometry) geos.add(o.geometry);
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(m => mats.add(m));
        else mats.add(o.material);
      }
    }
  });
  geos.forEach(g => g.dispose());
  mats.forEach(m => m.dispose());
}
