import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LANES, LX, SAME_LANES, outerLane } from './lanes.js';
import {
  HORN_CONFIG,
  getVehicleReactionProfile,
  rankHornCandidates,
  computeReactionDelay,
  chooseSafeYieldLane,
} from './horn-logic.js';
import { COUNTS, ONCOMING_SHARE, getOpeningTrafficPlan } from './traffic-rules.js';
import { computeTollApproachSpeed } from './toll-fuel.js';
export { COUNTS, ONCOMING_SHARE };
// Pooled one-way AI traffic across all 4 lanes (dir +1 = same direction as player). Positions are relative to player (player = z 0, ahead = -z).
const R = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const NAMES = ['LOW', 'MEDIUM', 'HIGH'];
const COLORS = [
  0x1a94e8, // sky blue
  0xd91c2b, // rally red
  0x6edb1e, // acid lime
  0xf2be18, // sunburst yellow
  0xf2f4f7, // arctic white
  0x626a75, // gunmetal grey
  0x1a8e9c, // teal metallic
  0xf05a1a, // blaze orange
  0x2068d8, // cobalt blue
  0x262a33, // jet black
  0xd99a26, // amber gold
  0xb8bfc9  // metallic silver
];
const BUS_COLORS = [
  0xe65100, // state transport saffron orange
  0x1565c0, // highway express royal blue
  0x2e7d32, // green deluxe bus
  0xc62828, // red sleeper express
  0xf9a825, // tourist gold yellow
  0x00838f, // AC Volvo teal
];
const TRUCK_COLORS = [
  0xe65100, // classic orange cab
  0xc62828, // crimson cargo cab
  0x1565c0, // highway blue cab
  0xf59e0b, // marigold yellow cab
  0x1b5e20, // deep green cab
];
const TARP_COLORS = [0x1e5c8a, 0x2e6f40, 0x8f4a1c, 0x455a64, 0xb86f18];
const HEAVY = new Set(['truck', 'semi', 'boxtruck', 'bus']);
const T = (len, wid, a, b) => ({ len, wid, spd: [a, b] });
const TYPES = {
  sedan: T(4.85, 1.9, 24, 34), hatch: T(4.02, 1.82, 24, 33), suv: T(5.05, 2.08, 22, 32), crossover: T(4.62, 1.98, 23, 32),
  coupe: T(4.55, 1.94, 28, 38), wagon: T(5.05, 1.94, 24, 32), van: T(5.8, 2.04, 20, 27), pickup: T(5.65, 2.08, 21, 30),
  truck: T(8.4, 2.42, 14, 19), bus: T(10.2, 2.42, 15, 20), semi: T(12.8, 2.48, 13, 18), boxtruck: T(8.9, 2.42, 14, 19),
  minivan: T(5.0, 2.02, 21, 29), muscle: T(4.9, 2.0, 29, 39), sports: T(4.35, 1.94, 31, 41),
};
// 22 pooled cars heavily featuring Indian buses & trucks in the slow outer lane for overtaking;
// first 8 (LOW density) already include 2 buses, 1 truck, and 1 semi alongside passenger cars.
const ORDER = [
  'sedan', 'bus', 'suv', 'truck', 'hatch', 'semi', 'bus', 'coupe',
  'sedan', 'truck', 'crossover', 'boxtruck', 'sports', 'bus',
  'truck', 'wagon', 'muscle', 'semi', 'sedan', 'boxtruck', 'bus', 'truck',
];

let _rearTruckTex = null;
let _rearBusTex = null;
let _frontBusTex = null;
let _rearSemiTex = null;

function makeSignPlaneTex(w, h, draw) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function getTruckRearTex() {
  if (_rearTruckTex) return _rearTruckTex;
  _rearTruckTex = makeSignPlaneTex(256, 128, (g, w, h) => {
    g.fillStyle = '#c93818';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd12a';
    g.fillRect(0, 0, w, 16);
    g.fillRect(0, h - 18, w, 18);
    g.strokeStyle = '#1b5e20';
    g.lineWidth = 6;
    g.strokeRect(6, 20, w - 12, h - 42);
    g.fillStyle = '#ffd12a';
    g.font = '900 26px system-ui, Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('HORN OK PLEASE', w / 2, 54, w - 28);
    g.fillStyle = '#ffffff';
    g.font = '800 19px system-ui, Arial, sans-serif';
    g.fillText('KEEP DISTANCE', w / 2, 86, w - 28);
    // Red/white hazard stripes along bottom edge
    for (let x = 0; x < w; x += 28) {
      g.fillStyle = (x / 28) % 2 === 0 ? '#d91c2b' : '#ffffff';
      g.fillRect(x, h - 18, 28, 18);
    }
  });
  return _rearTruckTex;
}

function getBusRearTex() {
  if (_rearBusTex) return _rearBusTex;
  _rearBusTex = makeSignPlaneTex(256, 96, (g, w, h) => {
    g.fillStyle = '#fff3c4';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#d91c2b';
    g.fillRect(0, 0, w, 24);
    g.fillStyle = '#ffffff';
    g.font = '800 16px system-ui, Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('HIGHWAY EXPRESS · STOP', w / 2, 13, w - 16);
    g.fillStyle = '#182436';
    g.font = '900 24px system-ui, Arial, sans-serif';
    g.fillText('HORN PLEASE', w / 2, 50, w - 24);
    for (let x = 0; x < w; x += 24) {
      g.fillStyle = (x / 24) % 2 === 0 ? '#ffd12a' : '#d91c2b';
      g.fillRect(x, h - 18, 24, 18);
    }
  });
  return _rearBusTex;
}

function getBusFrontTex() {
  if (_frontBusTex) return _frontBusTex;
  _frontBusTex = makeSignPlaneTex(256, 48, (g, w, h) => {
    g.fillStyle = '#10161e';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffcb2b';
    g.font = '900 22px system-ui, Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('EXPRESS · NH-48', w / 2, h / 2 + 1, w - 18);
  });
  return _frontBusTex;
}

function getSemiRearTex() {
  if (_rearSemiTex) return _rearSemiTex;
  _rearSemiTex = makeSignPlaneTex(256, 96, (g, w, h) => {
    g.fillStyle = '#e6eaee';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#0c4a82';
    g.font = '900 24px system-ui, Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('ALL INDIA PERMIT', w / 2, 34, w - 20);
    g.fillStyle = '#c62828';
    g.font = '800 19px system-ui, Arial, sans-serif';
    g.fillText('KEEP DISTANCE', w / 2, 62, w - 20);
    for (let x = 0; x < w; x += 24) {
      g.fillStyle = (x / 24) % 2 === 0 ? '#ff6a00' : '#ffffff';
      g.fillRect(x, h - 14, 24, 14);
    }
  });
  return _rearSemiTex;
}

// Collapse a car's small meshes into one mesh per material (22 cars would otherwise cost 1500+ draw calls),
// while preserving UV-mapped decal sign panels (userData.keepTextured).
function bake(g, paint, env) {
  g.updateMatrixWorld(true);
  const by = new Map(), lamps = { '-1': [], '1': [] }, kept = []; let amber = null;
  g.traverse(o => {
    if (!o.isMesh) return;
    if (o.userData.keepTextured) { kept.push(o); return; }
    let geo = o.geometry.clone();
    if (geo.index) geo = geo.toNonIndexed();
    geo.deleteAttribute('uv');
    geo.applyMatrix4(o.matrixWorld);
    if (o.userData.side) { lamps[o.userData.side].push(geo); amber = o.material; }
    else { if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(geo); }
  });
  g.clear();
  for (const [m, list] of by) {
    if (env && m.isMeshStandardMaterial) { m.envMap = env; m.envMapIntensity = 0.8; }
    g.add(new THREE.Mesh(mergeGeometries(list), m));
  }
  for (const o of kept) g.add(o);
  g.userData.indicators = [];
  for (const s of [-1, 1]) {
    const m = amber.clone();
    m.depthWrite = false;
    const l = new THREE.Mesh(mergeGeometries(lamps[s]), m);
    l.userData.side = s;
    g.add(l);
    g.userData.indicators.push(l);
  }
  g.userData.paint = paint;
  return g;
}

// Crisp outward-wound lofted body shell for passenger traffic cars matching player car styling.
function buildTrafficHull(L, W, H, stations, wheelZ, wheelR) {
  const archR = wheelR * 1.15;
  const zSet = new Set();
  for (const st of stations) zSet.add(Number((st[0] * L).toFixed(3)));
  for (const wz of wheelZ) {
    for (let i = 0; i <= 6; i++) {
      const z = wz + (-1 + (i / 6) * 2) * archR;
      if (z > -L * 0.49 && z < L * 0.49) zSet.add(Number(z.toFixed(3)));
    }
  }
  const zs = [...zSet].sort((a, b) => a - b);
  const sample = zn => {
    if (zn <= stations[0][0]) return stations[0].slice(1);
    const last = stations[stations.length - 1];
    if (zn >= last[0]) return last.slice(1);
    for (let i = 0; i < stations.length - 1; i++) {
      const a = stations[i], b = stations[i + 1];
      if (zn >= a[0] && zn <= b[0]) {
        const t = (zn - a[0]) / Math.max(1e-5, b[0] - a[0]);
        return a.slice(1).map((v, k) => v + (b[k + 1] - v) * t);
      }
    }
    return last.slice(1);
  };
  const rc = 10, pos = [], idx = [];
  for (let i = 0; i < zs.length; i++) {
    const z = zs[i];
    const [hwb, hwt, yb, yt, cr] = sample(z / L);
    let sillY = yb * H;
    for (const wz of wheelZ) {
      const dz = Math.abs(z - wz);
      if (dz < archR) {
        const ay = wheelR + Math.sqrt(Math.max(0, archR * archR - dz * dz)) * 0.92;
        if (ay > sillY) sillY = ay;
      }
    }
    const xb = hwb * W, xt = hwt * W, y0 = Math.min(sillY, yt * H - 0.04), y1 = yt * H;
    const ring = [
      [0, yb * H],
      [xb, y0],
      [xb * 1.02, (y0 + y1) * 0.52],
      [xt, y1],
      [xt * 0.45, y1 + cr * H],
      [0, y1 + cr * H],
      [-xt * 0.45, y1 + cr * H],
      [-xt, y1],
      [-xb * 1.02, (y0 + y1) * 0.52],
      [-xb, y0],
    ];
    for (const p of ring) pos.push(p[0], p[1], z);
  }
  for (let i = 0; i < zs.length - 1; i++) {
    for (let j = 0; j < rc; j++) {
      const jn = (j + 1) % rc;
      const a = i * rc + j, b = (i + 1) * rc + j, c = (i + 1) * rc + jn, d = i * rc + jn;
      idx.push(a, d, c, a, c, b);
    }
  }
  const fc = pos.length / 3;
  pos.push(0, ((stations[0][3] + stations[0][4]) * 0.5) * H, zs[0] - 0.01);
  for (let j = 0; j < rc; j++) idx.push(fc, (j + 1) % rc, j);
  const rs = (zs.length - 1) * rc, rcIdx = pos.length / 3;
  const last = stations[stations.length - 1];
  pos.push(0, ((last[3] + last[4]) * 0.5) * H, zs[zs.length - 1] + 0.01);
  for (let j = 0; j < rc; j++) idx.push(rcIdx, rs + j, rs + ((j + 1) % rc));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildTrafficGlass(L, W, H, gh) {
  const rc = 6, pos = [], idx = [];
  for (let i = 0; i < gh.length; i++) {
    const [zn, hwb, hwt, yb, yt] = gh[i];
    const z = zn * L, xb = hwb * W, xt = hwt * W, y0 = yb * H, y1 = yt * H;
    const ring = [[0, y0], [xb, y0], [xt, y1], [0, y1], [-xt, y1], [-xb, y0]];
    for (const p of ring) pos.push(p[0], p[1], z);
  }
  for (let i = 0; i < gh.length - 1; i++) {
    for (let j = 0; j < rc; j++) {
      const jn = (j + 1) % rc;
      const a = i * rc + j, b = (i + 1) * rc + j, c = (i + 1) * rc + jn, d = i * rc + jn;
      idx.push(a, d, c, a, c, b);
    }
  }
  const fc = pos.length / 3;
  pos.push(0, ((gh[0][3] + gh[0][4]) * 0.5) * H, gh[0][0] * L);
  for (let j = 0; j < rc; j++) idx.push(fc, (j + 1) % rc, j);
  const rs = (gh.length - 1) * rc, rcIdx = pos.length / 3;
  const gl = gh[gh.length - 1];
  pos.push(0, ((gl[3] + gl[4]) * 0.5) * H, gl[0] * L);
  for (let j = 0; j < rc; j++) idx.push(rcIdx, rs + j, rs + ((j + 1) % rc));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function windowPanel(points, material, parent) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, material);
  parent.add(m);
  return m;
}

function makeTrafficCar(type, color, env) {
  const g = new THREE.Group();
  const specs = {
    sedan:     { L: 4.85, W: 1.90, H: 1.48, wheel: 0.34, style: 'sedan' },
    hatch:     { L: 4.08, W: 1.84, H: 1.48, wheel: 0.32, style: 'hatch' },
    suv:       { L: 5.00, W: 2.04, H: 1.82, wheel: 0.39, style: 'suv' },
    crossover: { L: 4.62, W: 1.96, H: 1.66, wheel: 0.36, style: 'suv' },
    coupe:     { L: 4.55, W: 1.94, H: 1.32, wheel: 0.34, style: 'coupe' },
    wagon:     { L: 5.02, W: 1.92, H: 1.54, wheel: 0.34, style: 'hatch' },
    van:       { L: 5.75, W: 2.04, H: 2.25, wheel: 0.36, style: 'van' },
    pickup:    { L: 5.55, W: 2.04, H: 1.82, wheel: 0.40, style: 'pickup' },
    truck:     { L: 8.40, W: 2.42, H: 2.80, wheel: 0.49, style: 'heavy' },
    bus:       { L: 10.2, W: 2.42, H: 3.05, wheel: 0.48, style: 'heavy' },
    semi:      { L: 12.8, W: 2.48, H: 3.25, wheel: 0.50, style: 'heavy' },
    boxtruck:  { L: 8.90, W: 2.42, H: 3.15, wheel: 0.48, style: 'heavy' },
    minivan:   { L: 4.98, W: 2.00, H: 1.84, wheel: 0.36, style: 'van' },
    muscle:    { L: 4.86, W: 2.00, H: 1.38, wheel: 0.35, style: 'coupe' },
    sports:    { L: 4.44, W: 1.96, H: 1.24, wheel: 0.34, style: 'coupe' },
  };
  const d = specs[type] || specs.sedan;
  const { L, W, H, style } = d;
  const isHeavy = style === 'heavy';
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.38, roughness: 0.22, clearcoat: 1.0, clearcoatRoughness: 0.12 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x182534, metalness: 0.28, roughness: 0.10, clearcoat: 1.0, side: THREE.DoubleSide });
  const trim = new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.72, metalness: 0.12 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.92, metalness: 0.04 });
  const alloy = new THREE.MeshStandardMaterial({ color: 0xcfd7e2, metalness: 0.88, roughness: 0.22 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xf0f2f5, roughness: 0.42, metalness: 0.05 });
  const head = new THREE.MeshStandardMaterial({ color: 0xf2f9ff, emissive: 0xcce8ff, emissiveIntensity: 1.05 });
  const tail = new THREE.MeshStandardMaterial({ color: 0xff1e34, emissive: 0xd9001b, emissiveIntensity: 1.05 });
  const amber = new THREE.MeshBasicMaterial({ color: 0xffa51b, transparent: true, opacity: 0.1 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };

  const wheelR = d.wheel;
  const wheelZ = type === 'semi' ? [-5.15, -4.15, 1.25, 2.55, 3.85]
    : type === 'bus' ? [-3.65, 3.55]
      : isHeavy ? [-3.0, -0.7, 2.8]
        : [-L * 0.315, L * 0.305];

  if (isHeavy) {
    const cream = new THREE.MeshStandardMaterial({ color: 0xf7f1e1, roughness: 0.45, metalness: 0.08 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd0d7e0, roughness: 0.25, metalness: 0.85 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xf5b818, roughness: 0.42, metalness: 0.2 });
    const addDecal = (tex, w, h, x, y, z, rotY = 0) => {
      if (!tex) return;
      const mat = new THREE.MeshBasicMaterial({ map: tex });
      const dm = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      dm.position.set(x, y, z);
      dm.rotation.y = rotY;
      dm.userData.keepTextured = true;
      g.add(dm);
    };
    add(new THREE.BoxGeometry(W * 0.94, 0.42, L * 0.88), trim, 0, 0.92, 0);
    add(new THREE.BoxGeometry(W * 0.98, 0.16, 0.22), chrome, 0, 0.68, -L * 0.485);
    add(new THREE.BoxGeometry(W * 0.98, 0.16, 0.22), gold, 0, 0.68, L * 0.485);

    if (type === 'bus') {
      // Classic Indian highway/state/tourist coach with bold stripe, roof luggage rack & AC pod
      add(new THREE.BoxGeometry(W * 0.92, 2.28, L * 0.95), paint, 0, 1.82, 0.02);
      // Cream & gold livery belt stripes along both sides and ends
      add(new THREE.BoxGeometry(W * 0.94, 0.36, L * 0.96), cream, 0, 1.48, 0.02);
      add(new THREE.BoxGeometry(W * 0.945, 0.09, L * 0.965), gold, 0, 1.24, 0.02);
      // Continuous upper roof cap
      add(new THREE.BoxGeometry(W * 0.90, 0.18, L * 0.94), cream, 0, 3.00, 0.02);
      // Side window band with mullions
      for (const side of [-1, 1]) {
        for (let k = 0; k < 7; k++) {
          const wz = Math.min(4.05, -3.55 + k * 1.15);
          add(new THREE.BoxGeometry(0.038, 0.86, 1.00), glass, side * W * 0.466, 2.15, wz);
        }
        add(new THREE.BoxGeometry(0.05, 0.44, 0.22), trim, side * W * 0.51, 2.05, -L * 0.46); // wide side mirrors
      }
      // Roof luggage rack + wrapped cargo + front AC unit
      add(new THREE.BoxGeometry(W * 0.62, 0.34, 1.65), cream, 0, 3.22, -2.5);
      for (const side of [-1, 1]) {
        add(new THREE.BoxGeometry(0.06, 0.24, 5.2), chrome, side * W * 0.38, 3.20, 1.4);
      }
      add(new THREE.BoxGeometry(W * 0.72, 0.38, 2.6), new THREE.MeshStandardMaterial({ color: 0x37474f, roughness: 0.9 }), 0, 3.26, 0.8);
      add(new THREE.BoxGeometry(W * 0.66, 0.30, 1.4), new THREE.MeshStandardMaterial({ color: 0xc26d27, roughness: 0.88 }), 0, 3.22, 3.0);
      // Rear ladder bar
      for (const lx of [W * 0.28, W * 0.39]) add(new THREE.BoxGeometry(0.04, 1.8, 0.04), chrome, lx, 2.1, L * 0.495);
      windowPanel([[-W * 0.42, 1.15, -L * 0.48], [W * 0.42, 1.15, -L * 0.48], [W * 0.38, 2.75, -L * 0.43], [-W * 0.38, 2.75, -L * 0.43]], glass, g);
      windowPanel([[-W * 0.38, 2.72, L * 0.48], [W * 0.38, 2.72, L * 0.48], [W * 0.42, 1.52, L * 0.49], [-W * 0.42, 1.52, L * 0.49]], glass, g);
      addDecal(getBusFrontTex(), W * 0.72, 0.34, 0, 2.86, -L * 0.482, Math.PI);
      addDecal(getBusRearTex(), W * 0.82, 0.62, 0, 1.16, L * 0.486, 0);
    } else if (type === 'truck') {
      // Classic Indian highway cargo truck: painted cab + crown + slatted wooden cargo bed + arched tarp + HORN OK PLEASE rear
      const wood = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.86, metalness: 0.05 });
      const tarp = new THREE.MeshStandardMaterial({ color: TARP_COLORS[Math.floor(Math.random() * TARP_COLORS.length)], roughness: 0.9, metalness: 0.02 });
      add(new THREE.BoxGeometry(W * 0.88, 1.92, 2.55), paint, 0, 1.86, -L * 0.32);
      add(new THREE.BoxGeometry(W * 0.90, 0.76, 1.85), glass, 0, 2.22, -L * 0.35);
      // Iconic arched carrier forehead / crown above windshield
      add(new THREE.BoxGeometry(W * 0.92, 0.42, 2.05), gold, 0, 3.00, -L * 0.31);
      add(new THREE.BoxGeometry(W * 0.84, 0.16, 0.24), paint, 0, 3.24, -L * 0.39);
      add(new THREE.BoxGeometry(W * 0.88, 0.14, 0.14), chrome, 0, 1.38, -L * 0.475);
      // Cargo body with painted wood slats and arched canvas tarp
      add(new THREE.BoxGeometry(W * 0.94, 1.35, 5.25), wood, 0, 1.72, 1.38);
      add(new THREE.BoxGeometry(W * 0.96, 0.18, 5.28), gold, 0, 1.25, 1.38);
      add(new THREE.BoxGeometry(W * 0.96, 0.14, 5.28), paint, 0, 2.34, 1.38);
      add(new THREE.BoxGeometry(W * 0.90, 0.95, 5.10), tarp, 0, 2.86, 1.38);
      add(new THREE.BoxGeometry(W * 0.70, 0.26, 5.05), tarp, 0, 3.40, 1.38);
      // Iconic HORN OK PLEASE rear tailgate board facing approaching player!
      addDecal(getTruckRearTex(), W * 0.88, 1.05, 0, 1.72, 4.02, 0);
    } else {
      const cabLen = type === 'semi' ? 2.6 : 2.75;
      add(new THREE.BoxGeometry(W * 0.88, 1.85, cabLen), paint, 0, 1.92, -L * 0.31);
      add(new THREE.BoxGeometry(W * 0.90, 0.78, cabLen * 0.82), glass, 0, 2.22, -L * 0.33);
      add(new THREE.BoxGeometry(W * 0.86, 0.24, cabLen * 0.5), gold, 0, 2.94, -L * 0.30);
      if (type === 'semi') {
        const tr = new THREE.MeshStandardMaterial({ color: 0xe6eaee, roughness: 0.58, metalness: 0.14 });
        add(new THREE.BoxGeometry(W * 0.95, 2.62, 7.6), tr, 0, 2.12, 1.1);
        add(new THREE.BoxGeometry(W * 0.96, 0.14, 7.62), gold, 0, 0.86, 1.1);
        addDecal(getSemiRearTex(), W * 0.86, 0.92, 0, 1.68, 4.92, 0);
      } else {
        add(new THREE.BoxGeometry(W * 0.92, 2.08, 4.3), new THREE.MeshStandardMaterial({ color: 0xeef1f4, roughness: 0.62 }), 0, 2.02, 1.9);
        add(new THREE.BoxGeometry(W * 0.94, 0.14, 4.32), gold, 0, 1.02, 1.9);
        addDecal(getTruckRearTex(), W * 0.86, 0.96, 0, 1.72, 4.07, 0);
      }
    }
  } else {
    // Crisp sculpted street silhouettes matching the reference video (hatch, sedan, coupe, SUV, pickup, van)
    const hullDefs = {
      hatch:  [[-0.50,0.38,0.35,0.16,0.41,0.02],[-0.43,0.48,0.45,0.13,0.50,0.03],[-0.24,0.49,0.46,0.13,0.59,0.02],[0.25,0.49,0.46,0.13,0.62,0.02],[0.45,0.47,0.44,0.15,0.61,0.02],[0.50,0.39,0.37,0.18,0.55,0.01]],
      sedan:  [[-0.50,0.39,0.36,0.14,0.40,0.02],[-0.42,0.49,0.46,0.12,0.51,0.03],[-0.20,0.49,0.46,0.12,0.58,0.02],[0.28,0.50,0.46,0.13,0.60,0.02],[0.44,0.47,0.44,0.15,0.58,0.01],[0.50,0.40,0.38,0.17,0.52,0.01]],
      coupe:  [[-0.50,0.38,0.35,0.13,0.38,0.02],[-0.42,0.49,0.45,0.11,0.50,0.03],[-0.16,0.49,0.46,0.11,0.58,0.02],[0.28,0.51,0.47,0.12,0.60,0.02],[0.45,0.46,0.43,0.14,0.53,0.01],[0.50,0.39,0.36,0.16,0.47,0.01]],
      suv:    [[-0.50,0.41,0.39,0.18,0.45,0.02],[-0.42,0.49,0.47,0.16,0.53,0.025],[-0.20,0.49,0.47,0.16,0.57,0.02],[0.30,0.49,0.47,0.16,0.59,0.02],[0.46,0.47,0.45,0.18,0.58,0.015],[0.50,0.42,0.39,0.20,0.54,0.01]],
      van:    [[-0.50,0.42,0.39,0.16,0.44,0.02],[-0.42,0.49,0.47,0.14,0.53,0.02],[-0.24,0.49,0.47,0.14,0.56,0.01],[0.38,0.49,0.47,0.14,0.58,0.01],[0.50,0.44,0.42,0.16,0.56,0.01]],
      pickup: [[-0.50,0.42,0.39,0.20,0.47,0.02],[-0.42,0.49,0.47,0.18,0.55,0.025],[-0.18,0.49,0.47,0.18,0.59,0.02],[0.14,0.49,0.47,0.18,0.60,0.02],[0.47,0.48,0.46,0.19,0.59,0.01],[0.50,0.43,0.41,0.21,0.56,0.01]],
    };
    const ghDefs = {
      hatch:  [[-0.21,0.44,0.41,0.57,0.59],[-0.05,0.44,0.38,0.59,0.97],[0.34,0.44,0.38,0.61,0.96],[0.45,0.42,0.38,0.60,0.63]],
      sedan:  [[-0.21,0.44,0.41,0.57,0.59],[-0.05,0.44,0.38,0.58,0.98],[0.24,0.44,0.38,0.59,0.96],[0.37,0.42,0.38,0.59,0.61]],
      coupe:  [[-0.18,0.43,0.40,0.56,0.58],[-0.01,0.43,0.37,0.58,0.98],[0.18,0.43,0.37,0.59,0.97],[0.38,0.41,0.36,0.58,0.60]],
      suv:    [[-0.20,0.45,0.43,0.56,0.58],[-0.06,0.45,0.40,0.57,0.98],[0.38,0.45,0.40,0.58,0.97],[0.46,0.43,0.40,0.58,0.61]],
      van:    [[-0.30,0.45,0.43,0.54,0.56],[-0.16,0.46,0.42,0.56,0.98],[0.41,0.46,0.42,0.57,0.97],[0.48,0.44,0.41,0.57,0.60]],
      pickup: [[-0.20,0.45,0.43,0.58,0.60],[-0.07,0.45,0.40,0.59,0.98],[0.12,0.45,0.40,0.59,0.97],[0.15,0.45,0.41,0.59,0.62]],
    };
    const hull = new THREE.Mesh(buildTrafficHull(L, W, H, hullDefs[style], wheelZ, wheelR), paint);
    g.add(hull);
    const gh = new THREE.Mesh(buildTrafficGlass(L, W, H, ghDefs[style]), glass);
    g.add(gh);
    // Painted roof panel
    const gs = ghDefs[style];
    const rLen = (gs[2][0] - gs[1][0]) * L + 0.05;
    add(new THREE.BoxGeometry(W * gs[1][2] * 2.04, 0.045, rLen), paint, 0, H * 0.97, ((gs[1][0] + gs[2][0]) * 0.5) * L);

    // Pickup dark cargo bed liner + SUV roof rails
    if (style === 'pickup') {
      add(new THREE.BoxGeometry(W * 0.80, 0.06, L * 0.30), trim, 0, H * 0.605, L * 0.31);
    }
    if (style === 'suv') {
      for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.05, 0.06, L * 0.44), alloy, s * W * 0.34, H * 0.995, L * 0.14);
    }

    // Black B-pillar & door side mirrors
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.04, H * 0.34, 0.07), trim, s * W * 0.425, H * 0.77, 0.04 * L);
      add(new THREE.BoxGeometry(0.16, 0.085, 0.12), paint, s * W * 0.515, H * 0.60, -L * 0.14);
      add(new THREE.BoxGeometry(0.025, 0.03, 0.14), trim, s * W * 0.495, H * 0.50, 0.02 * L);
    }

    // Front honeycomb-look dark grille, lower intake, chrome bar, license plates
    add(new THREE.BoxGeometry(W * 0.48, H * 0.14, 0.06), trim, 0, H * 0.32, -L * 0.495);
    add(new THREE.BoxGeometry(W * 0.44, 0.022, 0.04), alloy, 0, H * 0.34, -L * 0.515);
    add(new THREE.BoxGeometry(W * 0.60, 0.10, 0.05), trim, 0, Math.max(0.24, H * 0.18), -L * 0.492);
    add(new THREE.BoxGeometry(0.46, 0.11, 0.03), plateMat, 0, Math.max(0.26, H * 0.24), -L * 0.515);
    add(new THREE.BoxGeometry(0.46, 0.11, 0.03), plateMat, 0, Math.max(0.42, H * 0.36), L * 0.505);
    // Rear dark valance
    add(new THREE.BoxGeometry(W * 0.78, 0.12, 0.08), trim, 0, Math.max(0.22, H * 0.17), L * 0.49);
  }

  // Headlights, taillights & wheel assemblies
  const lightY = isHeavy ? 0.72 : H * 0.42;
  const tailY = isHeavy ? 0.72 : H * 0.50;
  for (const x of [-W * 0.32, W * 0.32]) {
    add(new THREE.BoxGeometry(W * 0.21, 0.11, 0.06), head, x, lightY, -L * 0.49);
    add(new THREE.BoxGeometry(W * 0.21, 0.11, 0.06), tail, x, tailY, L * 0.49);
  }
  for (const x of [-W * 0.435, W * 0.435]) for (const z of wheelZ) {
    // Inner dark wheel-well drum
    const well = add(new THREE.CylinderGeometry(wheelR * 1.06, wheelR * 1.06, 0.26, 14), trim, x * 0.94, wheelR + 0.01, z);
    well.rotation.z = Math.PI / 2;
    const wheel = add(new THREE.CylinderGeometry(wheelR, wheelR, 0.24, 20), tyre, x, wheelR, z);
    wheel.rotation.z = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.66, wheelR * 0.66, 0.255, 16), alloy);
    rim.rotation.z = Math.PI / 2;
    wheel.add(rim);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.52, wheelR * 0.52, 0.26, 12), trim);
    inner.rotation.z = Math.PI / 2;
    wheel.add(inner);
    for (let k = 0; k < 5; k++) {
      const a = k * (Math.PI * 2) / 5;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.27, wheelR * 0.60, 0.045), alloy);
      spoke.rotation.x = a;
      spoke.position.set(0, Math.cos(a) * wheelR * 0.28, Math.sin(a) * wheelR * 0.28);
      wheel.add(spoke);
    }
  }

  g.userData.length = L;
  g.userData.width = W;
  g.userData.indicators = [];
  g.userData.wheels = [];
  for (const x of [-1, 1]) for (const z of [-L * 0.505, L * 0.505]) {
    const lamp = add(new THREE.BoxGeometry(0.14, 0.09, 0.05), amber.clone(), x * W * 0.42, lightY, z);
    lamp.userData.side = Math.sign(x);
    g.userData.indicators.push(lamp);
  }
  return bake(g, paint, env);
}


export class Traffic {
  constructor(scene, env) {
    this.group = new THREE.Group(); scene.add(this.group); this.cars = []; this.density = 1; this.overtakes = 0; this.clock = 0; this.remotePlayers = []; this.onOvertake = null; this._ovSeq = 0; this.P = { x: 0, z: 0, len: 4.4, wid: 1.9, speed: 0, dir: 1 };
    for (const type of ORDER) {
      const g = makeTrafficCar(type, COLORS[0], env); g.visible = false; this.group.add(g);
      this.cars.push({ type, len: TYPES[type].len, wid: TYPES[type].wid, mesh: g, paint: g.userData.paint, active: false, dir: 1, lane: 0, tgt: 0, home: 0, x: 0, z: 0, pz: 0, speed: 0, desired: 0, cool: 0, passed: false, spawnId: 0,
        hornCool: 0, hornDelay: -1, hornSignalTimer: 0, hornSignalDir: 0, hornPendingLane: -1, hornYieldSlow: 0, hornLatSpeed: 0, hornOrigin: null });
    }
  }
  cycle() { this.setDensity((this.density + 1) % 3); return NAMES[this.density]; }
  setDensity(i) { this.density = i; this.cars.forEach((c, k) => { if (k >= COUNTS[i]) { c.active = false; c.mesh.visible = false; } }); }
  pickDir() {                  // strictly one-way traffic: all 4 lanes flow in the player's direction
    return 1;
  }
  spawn(c, ps, initial, plan = null) {
    const minAhead = initial ? (plan ? plan.minInitialAheadDist : 60) : (plan ? plan.minRespawnAheadDist : 380);
    const outer = outerLane(SAME_LANES);
    for (let tr = 0; tr < 10; tr++) {
      const T = TYPES[c.type], dir = 1;
      // Heavy buses & trucks strictly stay in the rightmost slow lane; passenger cars use all 4 one-way lanes
      const isHeavy = HEAVY.has(c.type);
      const lane = isHeavy ? outer : SAME_LANES[Math.floor(Math.random() * SAME_LANES.length)];
      const laneBias = 1.12 - lane * 0.06; // leftmost lane fastest, rightmost lane slowest
      const desired = R(T.spd[0], T.spd[1]) * (isHeavy ? 0.94 : laneBias);
      const ahead = initial || desired <= ps + 2;
      const z = initial ? -R(minAhead, 400) : ahead ? -R(minAhead, 470) : R(110, 200);
      if (this.cars.some(o => o.active && o !== c && Math.abs(o.x - LX(lane)) < 3 && Math.abs(o.z - z) < 45 + (o.len + c.len) / 2)) continue;
      Object.assign(c, { active: true, dir, lane, tgt: lane, home: lane, x: LX(lane), z, pz: z, speed: desired, desired, cool: R(0, 4), passed: z > 0, spawnId: ++this._ovSeq,
        hornCool: 0, hornDelay: -1, hornSignalTimer: 0, hornSignalDir: 0, hornPendingLane: -1, hornYieldSlow: 0, hornLatSpeed: 0, hornOrigin: null });
      const pal = c.type === 'bus' ? BUS_COLORS : (c.type === 'truck' || c.type === 'semi' || c.type === 'boxtruck') ? TRUCK_COLORS : COLORS;
      c.paint.color.setHex(pal[Math.random() * pal.length | 0]);
      c.mesh.visible = true; return;
    }
  }
  spawnInitial(ps, elapsedSec = 0) {
    const plan = getOpeningTrafficPlan(elapsedSec, this.density);
    this.cars.forEach((c, k) => {
      if (k < plan.maxActive) this.spawn(c, ps, true, plan);
    });
  }
  clearNearby(minZ = -180, maxZ = 55) {
    let cleared = 0;
    for (const c of this.cars) {
      if (!c.active) continue;
      if (c.z >= minZ && c.z <= maxZ) {
        c.active = false;
        c.mesh.visible = false;
        c.hornDelay = -1;
        c.hornSignalTimer = 0;
        c.hornPendingLane = -1;
        cleared++;
      }
    }
    return cleared;
  }
  setRemotePlayers(list) {
    this.remotePlayers = Array.isArray(list) ? list : [];
  }
  // Triggers staggered smart horn reactions for qualifying same-direction AI vehicles ahead of origin.
  onHorn(origin) {
    if (!origin) return 0;
    const ranked = rankHornCandidates(origin, this.cars, HORN_CONFIG);
    ranked.forEach(({ car, info }, idx) => {
      car.hornDelay = computeReactionDelay(car.type, info.distAhead, idx);
      car.hornCool = HORN_CONFIG.carCooldownSec;
      car.hornOrigin = { x: origin.x, z: origin.z || 0, speed: origin.speed || 0, len: 4.4, wid: 1.9, dir: 1 };
    });
    return ranked.length;
  }
  blocked(c, nl, o, extraGap = 0) {           // would moving c into lane nl collide with o (now or soon)? same-direction cars only
    const lx = LX(nl), lim = (c.wid + o.wid) / 2 + 0.6, ot = o.tgt === undefined ? o.x : LX(o.tgt);
    if (Math.abs(o.x - lx) > lim && Math.abs(ot - lx) > lim) return false;
    const hl = (c.len + o.len) / 2, dz = (o.z - c.z) * c.dir;            // dz < 0: o is ahead of c in c's own direction of travel
    return dz < hl + 10 + extraGap + Math.max(0, o.speed - c.speed) * 1.5 && dz > -(hl + 12 + extraGap + Math.max(0, c.speed - o.speed) * 1.5);
  }
  update(dt, p, elapsedSec = 999, tollZ = null) {
    this.clock += dt; const P = this.P; P.x = p.x; P.speed = p.speed; const ps = p.speed; let hit = null;
    const plan = getOpeningTrafficPlan(elapsedSec, this.density);
    this.cars.forEach((c, k) => { if (!c.active && k < plan.maxActive) this.spawn(c, ps, false, plan); });
    for (const c of this.cars) {
      if (!c.active) continue;
      const d = c.dir; let gap = 1e9, lead = null;
      const look = o => { if (o === c || o.dir !== d || (c.z - o.z) * d <= 0 || Math.abs(o.x - c.x) > (o.wid + c.wid) / 2 + 0.5) return; const g = (c.z - o.z) * d - (o.len + c.len) / 2; if (g < gap) { gap = g; lead = o; } };
      for (const o of this.cars) if (o.active) look(o); look(P);           // the player only counts as a leader for same-direction cars
      const safe = 6 + c.speed * 0.8; let target = c.desired;
      // Every traffic vehicle slows down smoothly near an active toll plaza and passes through the lifting barricade
      if (tollZ !== null && Number.isFinite(tollZ)) {
        const distBeforeGate = c.z - tollZ; // positive = approaching toll plaza along -Z
        const tollTarget = computeTollApproachSpeed(distBeforeGate, c.desired);
        if (tollTarget !== null) target = Math.min(target, tollTarget);
      }
      if (c.hornYieldSlow > 0) {
        c.hornYieldSlow = Math.max(0, c.hornYieldSlow - dt);
        target *= getVehicleReactionProfile(c.type).yieldFactor;
      }
      if (lead && gap < safe * 1.6) target = Math.min(target, lead.speed + (gap - safe * 0.6) * 0.4);
      if (lead && gap < safe * 0.5) target = Math.min(target, lead.speed * 0.8);
      const decel = tollZ !== null && Number.isFinite(tollZ) && (c.z - tollZ) > -10 && (c.z - tollZ) < 90 ? -14 * dt : -9 * dt;
      c.speed = Math.max(0, c.speed + clamp(target - c.speed, decel, 3.2 * dt));
      if (c.hornCool > 0) c.hornCool = Math.max(0, c.hornCool - dt);
      // Smart horn reaction state machine: delay -> safe-lane check -> pre-turn indicator -> safety re-check -> smooth yield
      if (c.hornDelay >= 0) {
        c.hornDelay -= dt;
        if (c.hornDelay < 0) {
          c.hornDelay = -1;
          if (c.dir === 1 && c.lane === c.tgt) {
            const origin = c.hornOrigin || P;
            // Heavy buses & trucks stay strictly in the slow outer lane; they gently ease speed instead of pulling into the fast lane
            const safeLane = HEAVY.has(c.type) ? null : chooseSafeYieldLane(
              c,
              origin,
              this.cars,
              SAME_LANES,
              (car, nl, other, extra) => this.blocked(car, nl, other, extra),
              this.remotePlayers
            );
            if (safeLane !== null) {
              c.hornPendingLane = safeLane;
              c.hornSignalDir = Math.sign(safeLane - c.lane);
              c.hornSignalTimer = HORN_CONFIG.indicatorLeadSec;
              c.cool = Math.max(c.cool, HORN_CONFIG.carCooldownSec);
            } else {
              // No safe adjacent lane: stay in lane and ease speed slightly (no forced merges or hard braking)
              c.hornYieldSlow = HORN_CONFIG.yieldSlowDurationSec;
              c.hornSignalDir = 0;
              c.hornPendingLane = -1;
            }
          }
          c.hornOrigin = null;
        }
      }
      if (c.hornSignalTimer > 0) {
        c.hornSignalTimer = Math.max(0, c.hornSignalTimer - dt);
        if (c.hornSignalTimer <= 0 && c.hornPendingLane >= 0) {
          const nl = c.hornPendingLane;
          const profile = getVehicleReactionProfile(c.type);
          const stillClear = c.lane === c.tgt && SAME_LANES.includes(nl)
            && !this.cars.some(o => o.active && o !== c && o.dir === c.dir && this.blocked(c, nl, o, profile.extraGap))
            && !this.blocked(c, nl, P, profile.extraGap)
            && !this.remotePlayers.some(obs => this.blocked(c, nl, obs, profile.extraGap));
          if (stillClear) {
            c.tgt = nl;
            c.hornLatSpeed = profile.latSpeed;
            c.cool = Math.max(c.cool, HORN_CONFIG.carCooldownSec);
          } else {
            c.hornYieldSlow = HORN_CONFIG.yieldSlowDurationSec;
          }
          c.hornPendingLane = -1;
          c.hornSignalDir = 0;
        }
      }
      c.cool -= dt;
      if (c.cool <= 0 && c.lane === c.tgt && c.hornSignalTimer <= 0 && !HEAVY.has(c.type)) {
        const stuck = lead && gap < safe * 1.3 && lead.speed < c.desired - 2;
        const opts = stuck ? [-1, 1] : (c.lane !== c.home ? [Math.sign(c.home - c.lane)] : []);   // overtake when stuck; drift back to home lane when clear
        for (const dl of opts) { const nl = c.lane + dl; if (!SAME_LANES.includes(nl)) continue;
          if (!this.cars.some(o => o.active && o !== c && o.dir === d && this.blocked(c, nl, o)) && !this.blocked(c, nl, P)) { c.tgt = nl; c.cool = 5; break; } }
      }
      const latMax = c.lane !== c.tgt && c.hornLatSpeed > 0 ? c.hornLatSpeed : 2.4;
      const dx = LX(c.tgt) - c.x; c.x += clamp(dx, -latMax * dt, latMax * dt);
      if (Math.abs(LX(c.tgt) - c.x) < 0.05) { c.lane = c.tgt; c.hornLatSpeed = 0; }
      c.pz = c.z; c.z += (ps - d * c.speed) * dt;                                // oncoming cars close at (player speed + their speed)
      if (d > 0 && !c.passed && c.z > 0 && c.pz <= 0) {
        c.passed = true;
        if (ps > c.speed) {
          this.overtakes++;
          const latGap = Math.abs(c.x - p.x);
          if (this.onOvertake && latGap < 6.0) this.onOvertake(c.spawnId, latGap);
        }
      }
      if (c.z > 210 || c.z < -520) { c.active = false; c.mesh.visible = false; this.spawn(c, ps, false, plan); continue; }
      c.mesh.position.set(c.x, 0, c.z); c.mesh.rotation.y = (d < 0 ? Math.PI : 0) + clamp(-dx * 0.1, -0.12, 0.12) * d;
      const dir = c.hornSignalTimer > 0 && c.hornSignalDir !== 0 ? c.hornSignalDir : Math.sign(c.tgt - c.lane);
      const blink = dir !== 0 && Math.sin(this.clock * 11) > 0;     // turn indicators match pre-turn yield and lane-change direction
      for (const l of c.mesh.userData.indicators) l.material.opacity = blink && l.userData.side * d === dir ? 0.98 : 0.08;
      // collision with the player (AABB), resolved so cars never overlap
      const penX = (P.wid + c.wid) / 2 - Math.abs(c.x - p.x), penZ = (P.len + c.len) / 2 - Math.abs(c.z);
      if (penX > 0 && penZ > 0) {
        const side = Math.sign(p.x - c.x) || 1, hl = (P.len + c.len) / 2;
        if (d < 0) {                                                               // oncoming car
          const rel = ps + c.speed;
          if (penZ < penX) { hit = { rear: false, head: true, cSpeed: c.speed, side, pushX: side * penX * 0.5, sev: rel }; c.active = false; c.mesh.visible = false; this.spawn(c, ps, false, plan); continue; }   // head-on: wreck removed, big hit for the player
          c.x -= side * penX * 0.4; hit = { rear: false, cSpeed: c.speed, side, pushX: side * penX * 0.6, sev: Math.abs(p.latV || 0) + rel * 0.3 };   // side-swipe
        } else {
          const rel = ps - c.speed;
          if (penZ < penX) { const ahead = c.z < 0; c.z = ahead ? -hl - 0.02 : hl + 0.02; if (ahead) c.speed += Math.min(Math.max(rel, 0), 12) * 0.25; else c.speed = Math.min(c.speed, ps) * 0.8; hit = { rear: ahead, cSpeed: c.speed, side, pushX: 0, sev: Math.abs(rel) }; }
          else { c.x -= side * penX * 0.4; hit = { rear: false, cSpeed: c.speed, side, pushX: side * penX * 0.6, sev: Math.abs(p.latV || 0) + Math.abs(rel) * 0.3 }; }
        }
      }
    }
    // Safety pass: two same-direction AI cars may never stay overlapped (e.g. after one is shoved by a player collision); the trailing one is moved back and slowed.
    const A = this.cars;
    for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
      const a = A[i], b = A[j]; if (!a.active || !b.active || a.dir !== b.dir) continue;
      if (Math.abs(a.x - b.x) < (a.wid + b.wid) / 2 - 0.05 && Math.abs(a.z - b.z) < (a.len + b.len) / 2 - 0.05) {
        const lead = (a.z - b.z) * a.dir < 0 ? a : b, trail = lead === a ? b : a;
        trail.z = lead.z + lead.dir * ((lead.len + trail.len) / 2 + 0.1); trail.speed = Math.min(trail.speed, lead.speed); trail.mesh.position.z = trail.z;
      }
    }
    return hit;
  }
}
