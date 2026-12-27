import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LANE_W, LANES } from './lanes.js';
export { LANE_W, LANES };
export const ROAD_W = LANE_W * LANES, SEG_L = 40, SEG_N = 14;

function roadTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 1024;
  const g = c.getContext('2d'); g.fillStyle = '#2b2d33'; g.fillRect(0, 0, 512, 1024);
  for (let i = 0; i < 9000; i++) { const v = 35 + (Math.random() * 30 | 0); g.fillStyle = `rgba(${v},${v},${v + 4},0.5)`; g.fillRect(Math.random() * 512, Math.random() * 1024, 2, 2); }
  g.fillStyle = '#e8e8e8'; g.fillRect(6, 0, 8, 1024); g.fillRect(498, 0, 8, 1024);          // edge lines
  for (let l = 1; l < LANES; l++) {
    const x = 512 * l / LANES;
    if (l === LANES / 2) { g.fillStyle = '#f0c030'; g.fillRect(x - 8, 0, 4, 1024); g.fillRect(x + 4, 0, 4, 1024); }
    else { g.fillStyle = '#e8e8e8'; for (let k = 0; k < 4; k++) g.fillRect(x - 3, k * 256 + 20, 6, 102); } // 4 m dashes, 10 m period
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class Road {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group); this.segs = [];
    const m = {
      road: new THREE.MeshStandardMaterial({ map: roadTexture(), roughness: 0.85 }),
      ground: new THREE.MeshStandardMaterial({ color: 0x1b2a1f, roughness: 1 }),
      barrier: new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.5, metalness: 0.4 }),
      pole: new THREE.MeshStandardMaterial({ color: 0x555a63 }),
      lamp: new THREE.MeshBasicMaterial({ color: 0xffe0a0 }),
      trunk: new THREE.MeshStandardMaterial({ color: 0x4a3322 }),
      leaf: new THREE.MeshStandardMaterial({ color: 0x1f5a34, roughness: 1 })
    };
    this.mats = m;
    const g = {
      road: new THREE.PlaneGeometry(ROAD_W, SEG_L), ground: new THREE.PlaneGeometry(300, SEG_L),
      barrier: new THREE.BoxGeometry(0.4, 0.9, SEG_L), pole: new THREE.CylinderGeometry(0.1, 0.14, 8, 8),
      lamp: new THREE.SphereGeometry(0.35, 8, 6), trunk: new THREE.CylinderGeometry(0.2, 0.3, 2, 6), leaf: new THREE.ConeGeometry(1.6, 5, 7)
    };
    for (let i = 0; i < SEG_N; i++) {
      const s = new THREE.Group();
      const r = new THREE.Mesh(g.road, m.road); r.rotation.x = -Math.PI / 2; r.receiveShadow = true; s.add(r);
      const gr = new THREE.Mesh(g.ground, m.ground); gr.rotation.x = -Math.PI / 2; gr.position.y = -0.05; s.add(gr);
      const P = { barrier: [], pole: [], lamp: [], trunk: [], leaf: [] };
      const put = (k, x, y, z, sc = 1) => P[k].push(g[k].clone().scale(sc, sc, sc).translate(x, y, z));
      for (const side of [-1, 1]) {
        put('barrier', side * (ROAD_W / 2 + 0.4), 0.45, 0);
        const px = side * (ROAD_W / 2 + 1.4), pz = side > 0 ? -10 : 10;                      // staggered streetlights
        put('pole', px, 4, pz); put('lamp', px - side * 0.3, 8.1, pz);
        for (let t = 0; t < 6; t++) {
          const sc = 0.8 + Math.random() * 0.9, tx = side * (ROAD_W / 2 + 7 + Math.random() * 45), tz = (Math.random() - 0.5) * SEG_L;
          put('trunk', tx, sc, tz, sc); put('leaf', tx, 2 * sc + 2.5 * sc, tz, sc);
        }
      }
      for (const k in P) s.add(new THREE.Mesh(mergeGeometries(P[k]), m[k]));  // 5 merged meshes instead of ~30
      s.position.z = 2 * SEG_L - i * SEG_L; this.group.add(s); this.segs.push(s);
    }
  }
  // Scroll road past the stationary car, recycling segments in both directions.
  update(dt, speed) {
    const hi = 2 * SEG_L, span = SEG_N * SEG_L;
    for (const s of this.segs) {
      s.position.z += speed * dt;
      if (s.position.z > hi) s.position.z -= span; else if (s.position.z <= hi - span) s.position.z += span;
    }
  }
}
