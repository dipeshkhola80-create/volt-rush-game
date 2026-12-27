import * as THREE from 'three';
import {
  CITY_ROADS,
  CITY_ROAD_W,
  CITY_BOUND,
  CITY_STRUCTURES,
  PARKED_CARS,
} from './city-data.js';

// Procedural 3D Open City world for Stage 2.
// Geometry coordinates match CITY_STRUCTURES, PARKED_CARS, CITY_ROADS and CITY_BOUND exactly
// so rendered visuals and collision boxes never diverge.

function makeCanvasTex(w, h, draw, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  return t;
}

function makeAsphaltTex() {
  return makeCanvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#383d46';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4800; i++) {
      const v = 46 + ((i * 37) % 34);
      g.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      g.fillRect((i * 73) % w, (i * 131) % h, 2, 2);
    }
  }, 16, 16);
}

function makeSidewalkTex() {
  return makeCanvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#aeb4bc';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#8b9199';
    g.lineWidth = 3;
    for (let i = 0; i <= w; i += 64) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke();
    }
    for (let i = 0; i < 1600; i++) {
      const v = 160 + (i % 28);
      g.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
      g.fillRect((i * 53) % w, (i * 97) % h, 2, 2);
    }
  }, 4, 4);
}

function makeFacadeTex(style) {
  const palettes = [
    { wall: '#d9cbb8', trim: '#8b7b6b', win: '#2d465e', lit: '#ffe0a3', shop: '#9e3226' },
    { wall: '#b8c4cf', trim: '#637180', win: '#22364a', lit: '#c9e8ff', shop: '#1d5e58' },
    { wall: '#c79c7e', trim: '#7a5842', win: '#2e3e52', lit: '#ffd994', shop: '#2b3d59' },
    { wall: '#d5dde6', trim: '#536273', win: '#1f3b58', lit: '#e3f3ff', shop: '#2a3342' },
  ];
  const p = palettes[style % palettes.length];
  return makeCanvasTex(256, 256, (g, w, h) => {
    g.fillStyle = p.wall;
    g.fillRect(0, 0, w, h);
    // Subtle plaster bands
    g.fillStyle = p.trim;
    for (let y = 0; y < h; y += 64) g.fillRect(0, y, w, 5);
    // Ground-floor storefront band
    g.fillStyle = p.shop;
    g.fillRect(0, h - 58, w, 58);
    g.fillStyle = '#e7edf5';
    g.fillRect(10, h - 50, w - 20, 4);
    for (let x = 16; x < w - 16; x += 58) {
      g.fillStyle = '#1b2c3d';
      g.fillRect(x, h - 42, 42, 42);
      g.fillStyle = 'rgba(210,235,255,0.22)';
      g.fillRect(x + 4, h - 38, 12, 34);
    }
    // Upper floor windows
    for (let row = 0; row < 3; row++) {
      const y = 14 + row * 64;
      for (let col = 0; col < 4; col++) {
        const x = 16 + col * 60;
        g.fillStyle = p.trim;
        g.fillRect(x - 3, y - 3, 40, 46);
        const lit = ((row * 7 + col * 3 + style) % 5) === 0;
        g.fillStyle = lit ? p.lit : p.win;
        g.fillRect(x, y, 34, 40);
        g.fillStyle = 'rgba(255,255,255,0.16)';
        g.fillRect(x + 3, y + 3, 8, 34);
        g.fillStyle = p.trim;
        g.fillRect(x, y + 19, 34, 3);
      }
    }
  }, 1, 1);
}

function makeSignTex(text, bg = '#1a2333', fg = '#fff6e0') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = fg;
  g.lineWidth = 5;
  g.strokeRect(4, 4, c.width - 8, c.height - 8);
  g.fillStyle = fg;
  g.font = '900 32px system-ui, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeParkingPadTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 18;
  g.strokeRect(18, 18, 220, 220);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.font = '900 132px system-ui, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('P', 128, 134);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const SIGN_COLORS = {
  HOTEL: ['#7d1b29', '#ffe8a8'],
  BAR: ['#8c2214', '#ffe5c4'],
  CAFE: ['#284b3e', '#f5eedc'],
  BAKERY: ['#784b26', '#fff2d6'],
  MARKET: ['#1b4d3e', '#d6ffe6'],
  PHARMACY: ['#1b5a7a', '#e6f9ff'],
  RESTAURANT: ['#5a1b2d', '#ffebd4'],
  PARKING: ['#124c8a', '#ffffff'],
  GARAGE: ['#263242', '#ffd23a'],
  METRO: ['#1a3560', '#8ef0ff'],
};

export class CityWorld {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    this.t = 0;
    this.mats = {
      lamp: new THREE.MeshBasicMaterial({ color: 0xffe4ad }),
      windowGlow: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffd58a,
        emissiveIntensity: 0.08,
        roughness: 0.65,
      }),
    };

    this._buildGroundAndRoads();
    this._buildBlocksAndSidewalks();
    this._buildCentralPark();
    this._buildParkingPlaza();
    this._buildStructures();
    this._buildParkedCars();
    this._buildStreetlights();
    this._buildPerimeterGuardrails();
    this._buildOuterSkyline();
    this._buildParkingMarker();
    this._buildCheckpointsGroup();
  }

  _buildGroundAndRoads() {
    const asphaltMat = new THREE.MeshStandardMaterial({
      map: makeAsphaltTex(),
      roughness: 0.88,
      metalness: 0.04,
    });
    const baseGround = new THREE.Mesh(
      new THREE.PlaneGeometry(340, 340),
      new THREE.MeshStandardMaterial({ color: 0x565c64, roughness: 0.96 })
    );
    baseGround.rotation.x = -Math.PI / 2;
    baseGround.position.y = -0.02;
    baseGround.receiveShadow = true;
    this.group.add(baseGround);

    const yellowMat = new THREE.MeshBasicMaterial({ color: 0xe6b83a });
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xeef2f7 });

    const roadLen = 220;
    for (const r of CITY_ROADS) {
      // North-South avenue at x = r
      const ns = new THREE.Mesh(new THREE.PlaneGeometry(CITY_ROAD_W, roadLen), asphaltMat);
      ns.rotation.x = -Math.PI / 2;
      ns.position.set(r, 0.01, 0);
      ns.receiveShadow = true;
      this.group.add(ns);

      // East-West avenue at z = r
      const ew = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, CITY_ROAD_W), asphaltMat);
      ew.rotation.x = -Math.PI / 2;
      ew.position.set(0, 0.015, r);
      ew.receiveShadow = true;
      this.group.add(ew);
    }

    // Centerlines between intersections so intersections stay uncluttered
    const segs = [[-60, 44], [0, 44], [60, 44]];
    for (const r of CITY_ROADS) {
      for (const [mid, len] of segs) {
        // Double yellow NS
        for (const off of [-0.18, 0.18]) {
          const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, len), yellowMat);
          line.rotation.x = -Math.PI / 2;
          line.position.set(r + off, 0.04, mid);
          this.group.add(line);
        }
        // Double yellow EW
        for (const off of [-0.18, 0.18]) {
          const line = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.14), yellowMat);
          line.rotation.x = -Math.PI / 2;
          line.position.set(mid, 0.04, r + off);
          this.group.add(line);
        }
      }
    }

    // Zebra crosswalk stripes around each intersection
    for (const rx of CITY_ROADS) {
      for (const rz of CITY_ROADS) {
        for (let s = -5.2; s <= 5.2; s += 1.75) {
          for (const d of [-8.1, 8.1]) {
            const z1 = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 2.2), whiteMat);
            z1.rotation.x = -Math.PI / 2;
            z1.position.set(rx + s, 0.045, rz + d);
            this.group.add(z1);

            const z2 = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.75), whiteMat);
            z2.rotation.x = -Math.PI / 2;
            z2.position.set(rx + d, 0.045, rz + s);
            this.group.add(z2);
          }
        }
      }
    }
  }

  _buildBlocksAndSidewalks() {
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: makeSidewalkTex(),
      roughness: 0.85,
      metalness: 0.02,
    });
    const blockCenters = [-60, 0, 60];
    const blockSize = 46; // 60m road spacing - 14m road width

    for (const bx of blockCenters) {
      for (const bz of blockCenters) {
        // Skip NE Grand Parking Plaza (60, -60) so cars drive smoothly inside at road level
        if (bx === 60 && bz === -60) continue;
        // Central Park (0, 0) gets raised perimeter apron + grass lawn inside
        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(blockSize, 0.16, blockSize),
          sidewalkMat
        );
        slab.position.set(bx, 0.08, bz);
        slab.receiveShadow = true;
        this.group.add(slab);
      }
    }
  }

  _buildCentralPark() {
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(38, 38),
      new THREE.MeshStandardMaterial({ color: 0x3b7a47, roughness: 0.96 })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.position.set(0, 0.18, 0);
    grass.receiveShadow = true;
    this.group.add(grass);

    // Cross stone walkways meeting the fountain
    const pathMat = new THREE.MeshStandardMaterial({ color: 0xc2c6cc, roughness: 0.88 });
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 42), pathMat);
    p1.rotation.x = -Math.PI / 2;
    p1.position.set(0, 0.20, 0);
    const p2 = new THREE.Mesh(new THREE.PlaneGeometry(42, 5.5), pathMat);
    p2.rotation.x = -Math.PI / 2;
    p2.position.set(0, 0.205, 0);
    this.group.add(p1, p2);

    // Stone fountain centerpiece matching park-fountain collider (hw: 4.5, hd: 4.5)
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xbec3cb, roughness: 0.78 });
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.5, 0.9, 20), stoneMat);
    basin.position.set(0, 0.55, 0);
    basin.castShadow = true;
    basin.receiveShadow = true;
    this.group.add(basin);

    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 3.8, 0.1, 20),
      new THREE.MeshStandardMaterial({ color: 0x2299dd, roughness: 0.12, metalness: 0.35 })
    );
    water.position.set(0, 0.98, 0);
    this.group.add(water);

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.95, 2.2, 12), stoneMat);
    spire.position.set(0, 1.9, 0);
    spire.castShadow = true;
    this.group.add(spire);

    // Leafy park trees placed comfortably inside the four quadrants
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4030, roughness: 0.92 });
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x2e6f3d, roughness: 0.85 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x3f8c4d, roughness: 0.85 });
    const treePts = [
      [-12, -12], [-12, 12], [12, -12], [12, 12],
      [-15, -6], [15, 6], [-6, 15], [6, -15],
    ];
    for (let i = 0; i < treePts.length; i++) {
      const [tx, tz] = treePts[i];
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 3.2, 8), trunkMat);
      trunk.position.set(tx, 1.7, tz);
      trunk.castShadow = true;
      this.group.add(trunk);

      const crown = new THREE.Mesh(
        new THREE.DodecahedronGeometry(2.1 + (i % 2) * 0.45, 0),
        i % 2 ? leafMat1 : leafMat2
      );
      crown.position.set(tx, 4.3, tz);
      crown.castShadow = true;
      this.group.add(crown);
    }
  }

  _buildParkingPlaza() {
    // Ground-level asphalt lot at NE block (60, -60)
    const lot = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 46),
      new THREE.MeshStandardMaterial({ color: 0x2f343d, roughness: 0.9 })
    );
    lot.rotation.x = -Math.PI / 2;
    lot.position.set(60, 0.03, -60);
    lot.receiveShadow = true;
    this.group.add(lot);

    // Painted white bay lines for North & South rows (centered at x=46,52,58,64,70)
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf0f4f8 });
    const stopMat = new THREE.MeshStandardMaterial({ color: 0xd9a72e, roughness: 0.7 });
    for (const rowZ of [-72, -48]) {
      for (let i = 0; i <= 5; i++) {
        const lx = 43 + i * 6;
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 6.2), lineMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(lx, 0.055, rowZ);
        this.group.add(stripe);
      }
      // Yellow wheel stops inside each bay
      for (let i = 0; i < 5; i++) {
        const sx = 46 + i * 6;
        const stop = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.25), stopMat);
        stop.position.set(sx, 0.08, rowZ + (rowZ < -60 ? -2.7 : 2.7));
        this.group.add(stop);
      }
    }

    // Entry orange cones framing driveway off East Avenue (x=37)
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf25b1d, roughness: 0.6 });
    for (const cz of [-64, -56]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.85, 10), coneMat);
      cone.position.set(39, 0.42, cz);
      cone.castShadow = true;
      this.group.add(cone);
    }
  }

  _buildStructures() {
    const facadeMats = [0, 1, 2, 3].map(s =>
      new THREE.MeshStandardMaterial({
        map: makeFacadeTex(s),
        roughness: 0.62,
        metalness: 0.12,
      })
    );
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x454b54, roughness: 0.92 });
    const awningColors = [0xa82e2e, 0x1e5c52, 0x2a4570, 0x996523];

    for (const s of CITY_STRUCTURES) {
      if (s.kind === 'fountain') continue;
      const w = s.hw * 2;
      const d = s.hd * 2;
      const fm = facadeMats[s.style % facadeMats.length];
      const mats = [fm, fm, roofMat, roofMat, fm, fm];

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, s.h, d), mats);
      mesh.position.set(s.x, s.h / 2 + 0.14, s.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      // Rooftop parapet trim
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.55, d + 0.5), roofMat);
      cap.position.set(s.x, s.h + 0.3, s.z);
      this.group.add(cap);

      // Subtle glowing rooftop sign accent for night/sunset atmosphere
      if (s.sign) {
        const [bg, fg] = SIGN_COLORS[s.sign] || ['#1a2333', '#ffffff'];
        const signMat = new THREE.MeshBasicMaterial({ map: makeSignTex(s.sign, bg, fg) });
        const sw = Math.min(w * 0.78, 8.8);
        const sh = sw * 0.25;
        const signFront = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), signMat);
        signFront.position.set(s.x, 4.9, s.z + s.hd + 0.12);
        this.group.add(signFront);

        const signBack = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), signMat);
        signBack.rotation.y = Math.PI;
        signBack.position.set(s.x, 4.9, s.z - s.hd - 0.12);
        this.group.add(signBack);

        // Storefront awning facing street
        const awMat = new THREE.MeshStandardMaterial({
          color: awningColors[s.style % awningColors.length],
          roughness: 0.72,
        });
        const aw = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.18, 1.5), awMat);
        aw.position.set(s.x, 3.2, s.z + s.hd + 0.65);
        aw.rotation.x = 0.25;
        this.group.add(aw);
      }
    }
  }

  _buildParkedCars() {
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.9 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1d2b3b, roughness: 0.16, metalness: 0.6 });
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3cf });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xd92626 });

    for (const p of PARKED_CARS) {
      const car = new THREE.Group();
      car.position.set(p.x, 0, p.z);
      car.rotation.y = p.yaw;

      const bodyMat = new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.3, metalness: 0.45 });
      const lower = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.56, 4.2), bodyMat);
      lower.position.y = 0.56;
      lower.castShadow = true;
      lower.receiveShadow = true;
      car.add(lower);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.52, 2.2), bodyMat);
      cabin.position.set(0, 1.06, 0.12);
      cabin.castShadow = true;
      car.add(cabin);

      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.40, 2.02), glassMat);
      glass.position.set(0, 1.06, 0.12);
      car.add(glass);

      for (const [wx, wz] of [[-0.92, -1.25], [0.92, -1.25], [-0.92, 1.25], [0.92, 1.25]]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.32, wz);
        car.add(w);
      }
      for (const sx of [-0.62, 0.62]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.06), headMat);
        hl.position.set(sx, 0.62, -2.11);
        car.add(hl);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.06), tailMat);
        tl.position.set(sx, 0.64, 2.11);
        car.add(tl);
      }
      this.group.add(car);
    }
  }

  _buildStreetlights() {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b414c, roughness: 0.55, metalness: 0.6 });
    const corners = [-60, 0, 60];
    for (const x of corners) {
      for (const z of [-98, -38, 22, 82]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, 7.2, 6), poleMat);
        pole.position.set(x - 21, 3.6, z);
        this.group.add(pole);

        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.12), poleMat);
        arm.position.set(x - 22, 7.1, z);
        this.group.add(arm);

        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, 0.35), this.mats.lamp);
        bulb.position.set(x - 22.8, 7.0, z);
        this.group.add(bulb);
      }
    }
  }

  _buildPerimeterGuardrails() {
    const railMat = new THREE.MeshStandardMaterial({ color: 0x8d95a0, roughness: 0.55, metalness: 0.45 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x4b515c, roughness: 0.7 });
    const edge = CITY_BOUND + 1.8;
    const len = edge * 2;
    for (const side of [-1, 1]) {
      const rNS = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.85, len), railMat);
      rNS.position.set(side * edge, 0.65, 0);
      this.group.add(rNS);
      const rEW = new THREE.Mesh(new THREE.BoxGeometry(len, 0.85, 0.35), railMat);
      rEW.position.set(0, 0.65, side * edge);
      this.group.add(rEW);
    }
    for (let i = -edge; i <= edge; i += 16) {
      for (const side of [-1, 1]) {
        const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.1, 0.45), postMat);
        p1.position.set(side * edge, 0.55, i);
        this.group.add(p1);
        const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.1, 0.45), postMat);
        p2.position.set(i, 0.55, side * edge);
        this.group.add(p2);
      }
    }
  }

  _buildOuterSkyline() {
    const towerMatA = new THREE.MeshStandardMaterial({ color: 0x5c6878, roughness: 0.72, metalness: 0.15 });
    const towerMatB = new THREE.MeshStandardMaterial({ color: 0x738194, roughness: 0.68, metalness: 0.18 });
    const ring = 136;
    const offsets = [-115, -72, -30, 12, 54, 96];
    for (let i = 0; i < offsets.length; i++) {
      const o = offsets[i];
      const h1 = 28 + ((i * 19) % 36);
      const h2 = 24 + ((i * 29) % 42);
      const specs = [
        [o, -ring, 26, h1, 18],
        [o + 10, ring, 24, h2, 18],
        [-ring, o, 18, h2, 26],
        [ring, o - 8, 18, h1, 24],
      ];
      for (let j = 0; j < specs.length; j++) {
        const [x, z, w, h, d] = specs[j];
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, d),
          (i + j) % 2 === 0 ? towerMatA : towerMatB
        );
        m.position.set(x, h / 2 - 0.1, z);
        this.group.add(m);
      }
    }
  }

  _buildParkingMarker() {
    this.parkGroup = new THREE.Group();
    this.parkGroup.visible = false;
    this.group.add(this.parkGroup);

    this.parkPadMat = new THREE.MeshBasicMaterial({
      map: makeParkingPadTex(),
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });
    this.parkPad = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 6.2), this.parkPadMat);
    this.parkPad.rotation.x = -Math.PI / 2;
    this.parkPad.position.y = 0.085;
    this.parkGroup.add(this.parkPad);

    this.parkBeaconMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.85,
    });
    this.parkBeacons = [];
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 4.4, 8), this.parkBeaconMat);
      this.parkGroup.add(b);
      this.parkBeacons.push(b);
    }

    // Floating bobbing diamond above active parking bay so it's unmistakable across the block
    this.parkDiamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.85, 0),
      this.parkBeaconMat
    );
    this.parkDiamond.position.set(0, 5.4, 0);
    this.parkGroup.add(this.parkDiamond);

    this.parkRing = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.25, 28),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false })
    );
    this.parkRing.rotation.x = -Math.PI / 2;
    this.parkRing.position.y = 0.075;
    this.parkGroup.add(this.parkRing);
  }

  _buildCheckpointsGroup() {
    this.cpGroup = new THREE.Group();
    this.cpGroup.visible = false;
    this.group.add(this.cpGroup);

    this.cpActiveMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.85 });
    this.cpRingMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.cpArch = new THREE.Group();
    const pillarGeo = new THREE.CylinderGeometry(0.28, 0.34, 8.5, 10);
    const leftP = new THREE.Mesh(pillarGeo, this.cpActiveMat);
    leftP.position.set(-5.2, 4.25, 0);
    const rightP = new THREE.Mesh(pillarGeo, this.cpActiveMat);
    rightP.position.set(5.2, 4.25, 0);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.75, 0.75), this.cpActiveMat);
    bar.position.set(0, 8.5, 0);
    this.cpArch.add(leftP, rightP, bar);

    this.cpRing = new THREE.Mesh(new THREE.RingGeometry(4.6, 5.4, 32), this.cpRingMat);
    this.cpRing.rotation.x = -Math.PI / 2;
    this.cpRing.position.y = 0.09;
    this.cpArch.add(this.cpRing);
    this.cpGroup.add(this.cpArch);

    this.cpNextRing = new THREE.Mesh(
      new THREE.RingGeometry(2.5, 3.3, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd23a, side: THREE.DoubleSide, transparent: true, opacity: 0.42, depthWrite: false })
    );
    this.cpNextRing.rotation.x = -Math.PI / 2;
    this.cpNextRing.position.y = 0.08;
    this.cpGroup.add(this.cpNextRing);
  }

  setParkingZone(zone, status = 'approach') {
    if (!zone) {
      this.parkGroup.visible = false;
      return;
    }
    this.parkGroup.visible = true;
    this.parkGroup.position.set(zone.x, 0, zone.z);
    this.parkGroup.rotation.y = zone.yaw || 0;

    // Normalize base pad dimensions inside the rotated group so corners always match local bay
    const turned = Math.abs(Math.sin(zone.yaw || 0)) > 0.5;
    const localW = turned ? zone.d : zone.w;
    const localD = turned ? zone.w : zone.d;
    this.parkPad.scale.set(localW / 3.8, localD / 6.2, 1);

    const hw = localW / 2;
    const hd = localD / 2;
    const corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
    corners.forEach(([cx, cz], i) => {
      this.parkBeacons[i].position.set(cx, 1.8, cz);
    });

    const colorHex = status === 'hold' ? 0x22ef7c : status === 'align' ? 0xffc83b : 0x00e5ff;
    this.parkPadMat.color.setHex(colorHex);
    this.parkBeaconMat.color.setHex(colorHex);
    this.parkRing.material.color.setHex(colorHex);
  }

  setCheckpoints(list, activeIdx) {
    if (!Array.isArray(list) || !list.length || activeIdx >= list.length) {
      this.cpGroup.visible = false;
      return;
    }
    this.cpGroup.visible = true;
    const cur = list[activeIdx];
    this.cpArch.position.set(cur.x, 0, cur.z);
    // Orient gate bar perpendicular to travel direction toward next checkpoint (or default EW)
    const next = list[activeIdx + 1];
    if (next) {
      const ang = Math.atan2(next.x - cur.x, next.z - cur.z);
      this.cpArch.rotation.y = ang;
      this.cpNextRing.visible = true;
      this.cpNextRing.position.set(next.x, 0.08, next.z);
    } else {
      this.cpArch.rotation.y = 0;
      this.cpNextRing.visible = false;
    }
  }

  update(dt) {
    if (!this.group.visible) return;
    this.t += dt;
    if (this.parkGroup.visible) {
      const s = 1 + Math.sin(this.t * 4.5) * 0.08;
      this.parkRing.scale.set(s, s, 1);
      this.parkBeaconMat.opacity = 0.72 + Math.sin(this.t * 5) * 0.2;
      if (this.parkDiamond) {
        this.parkDiamond.position.y = 5.4 + Math.sin(this.t * 3.8) * 0.55;
        this.parkDiamond.rotation.y += dt * 1.8;
      }
    }
    if (this.cpGroup.visible) {
      const s = 1 + Math.sin(this.t * 5) * 0.09;
      this.cpRing.scale.set(s, s, 1);
      this.cpActiveMat.opacity = 0.72 + Math.sin(this.t * 4) * 0.16;
    }
  }
}
