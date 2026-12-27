import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LANE_W, LANES } from './lanes.js';
export { LANE_W, LANES };
export const ROAD_W = LANE_W * LANES, SEG_L = 40, SEG_N = 14;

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

  // Fine asphalt grain
  const rnd = mulberry32(withCrosswalk ? 19 : 7);
  for (let i = 0; i < 8500; i++) {
    const v = 46 + ((rnd() * 34) | 0);
    g.fillStyle = `rgba(${v},${v},${v + 3},0.48)`;
    g.fillRect(rnd() * 512, rnd() * 1024, 2, 2);
  }

  // White shoulder edge lines + double yellow center divider + dashed lane lines
  g.fillStyle = '#f2f2ef';
  g.fillRect(8, 0, 9, 1024);
  g.fillRect(495, 0, 9, 1024);
  for (let l = 1; l < LANES; l++) {
    const x = (512 * l) / LANES;
    if (l === LANES / 2) {
      g.fillStyle = '#f5c231';
      g.fillRect(x - 9, 0, 5, 1024);
      g.fillRect(x + 4, 0, 5, 1024);
    } else {
      g.fillStyle = '#f2f2ef';
      for (let k = 0; k < 4; k++) g.fillRect(x - 3.5, k * 256 + 24, 7, 104);
    }
  }

  if (withCrosswalk) {
    // Crisp white zebra crosswalk near top of segment + stop bar
    g.fillStyle = 'rgba(245,245,240,0.92)';
    for (let x = 28; x < 484; x += 42) {
      g.fillRect(x, 120, 24, 96);
    }
    g.fillRect(262, 232, 224, 10);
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
  for (let i = 0; i < 2400; i++) {
    const v = 172 + ((rnd() * 34) | 0);
    g.fillStyle = `rgba(${v},${v - 2},${v - 5},0.35)`;
    g.fillRect(rnd() * 256, rnd() * 512, 3, 3);
  }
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

export class Road {
  constructor(scene, opts = {}) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.segs = [];
    this.sceneryBuilt = false;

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
      const hasCross = i % 3 === 0;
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
        baseGeos.sidewalk.push(g.sidewalk.clone().translate(side * (ROAD_W / 2 + 2.9), 0.08, 0));
        baseGeos.curb.push(g.curb.clone().translate(side * (ROAD_W / 2 + 0.16), 0.11, 0));
      }
      for (const k in baseGeos) {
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
      gantryPost: new THREE.CylinderGeometry(0.18, 0.24, 6.5, 8),
      gantryBar: new THREE.BoxGeometry(ROAD_W + 2.4, 0.36, 0.34),
      gantrySign: new THREE.BoxGeometry(4.8, 1.25, 0.16),
      sigBox: new THREE.BoxGeometry(0.46, 1.15, 0.34),
      sigLens: new THREE.CircleGeometry(0.13, 10),
    };

    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const rnd = mulberry32(2026);

    for (let i = 0; i < this.segs.length; i++) {
      const s = this.segs[i];
      const hasCross = i % 3 === 0;
      const P = {
        trim: [], skyline: [], pole: [], lamp: [],
        trunk: [], leaf: [], leafHi: [], planter: [],
        awningRed: [], awningGreen: [], awningBlue: [],
        cone: [], coneBase: [], sigBox: [], sigGreen: [], sigRed: [], windowGlow: [],
      };
      const addG = (k, geo) => P[k].push(geo);

      for (const side of [-1, 1]) {
        const pzList = side > 0 ? [-10, 10] : [0, -18];
        for (const pz of pzList) {
          const px = side * (ROAD_W / 2 + 0.55);
          addG('pole', g.pole.clone().translate(px, 3.4 + 0.16, pz));
          addG('pole', g.arm.clone().translate(px - side * 0.9, 6.72 + 0.16, pz));
          addG('lamp', g.lamp.clone().translate(px - side * 1.65, 6.62 + 0.16, pz));
        }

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
            // Anchor awning inner edge inside the building front wall (setback) so it never floats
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

        if (i % 2 === 0 || rnd() > 0.35) {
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

      if (i % 4 === 1) {
        const gz = 6;
        const postX = ROAD_W / 2 + 0.95;
        addG('pole', g.gantryPost.clone().translate(-postX, 3.25, gz));
        addG('pole', g.gantryPost.clone().translate(postX, 3.25, gz));
        addG('pole', g.gantryBar.clone().translate(0, 6.25, gz));
        const sign = new THREE.Mesh(g.gantrySign, gantrySignMat);
        sign.position.set(1.6, 6.95, gz + 0.26);
        s.add(sign);
        for (const lx of [-3.4, 3.4]) {
          addG('sigBox', g.sigBox.clone().translate(lx, 5.55, gz + 0.2));
          addG('sigRed', g.sigLens.clone().translate(lx, 5.88, gz + 0.38));
          addG('sigGreen', g.sigLens.clone().translate(lx, 5.22, gz + 0.38));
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
