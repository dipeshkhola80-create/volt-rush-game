// Procedural sculpted 3D exterior builder for all 10 VOLT RUSH vehicles.
// Note: These are stylized composite procedural models (ExtrudeGeometry silhouettes + beveled aero/lighting/wheels),
// NOT high-poly CAD meshes. See vehicle-loader.js and ASSETS.md for dropping in licensed .glb assets.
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

// Each silhouette returns normalized side-profile control points (front = -0.5, rear = +0.5, ground = 0, roof = 1)
// for BOTH lowerBody and greenhouse so every car has a genuinely different stance, nose, beltline, and roofline.
function getProfileDef(shapeId) {
  switch (shapeId) {
    case 'hatch-coupe':
      return {
        belt: 0.62, roofW: 0.78, cabFront: -0.22, cabRear: 0.44,
        lower: [
          [-0.50, 0.14], [-0.49, 0.38], [-0.44, 0.50], [-0.26, 0.58], [0.05, 0.61],
          [0.36, 0.63], [0.49, 0.58], [0.50, 0.36], [0.48, 0.15],
        ],
        greenhouse: [
          [-0.24, 0.56], [-0.10, 0.96], [0.16, 1.00], [0.38, 0.94], [0.46, 0.60],
        ],
        wheelF: -0.31, wheelR: 0.32, haunch: 0.03, roofCap: [-0.08, 0.36],
        intakeH: 0.20, noseDrop: 0.44, tailY: 0.54,
      };
    case 'tuner-sedan':
      return {
        belt: 0.58, roofW: 0.80, cabFront: -0.24, cabRear: 0.30,
        lower: [
          [-0.50, 0.13], [-0.49, 0.36], [-0.42, 0.48], [-0.22, 0.55], [0.12, 0.58],
          [0.33, 0.60], [0.48, 0.56], [0.50, 0.36], [0.48, 0.14],
        ],
        greenhouse: [
          [-0.24, 0.53], [-0.09, 0.98], [0.15, 0.98], [0.29, 0.60],
        ],
        wheelF: -0.31, wheelR: 0.30, haunch: 0.04, roofCap: [-0.07, 0.16],
        intakeH: 0.22, noseDrop: 0.41, tailY: 0.55,
      };
    case 'muscle':
      return {
        belt: 0.62, roofW: 0.77, cabFront: -0.14, cabRear: 0.34,
        lower: [
          [-0.50, 0.14], [-0.50, 0.42], [-0.46, 0.54], [-0.14, 0.60], [0.16, 0.61],
          [0.42, 0.64], [0.50, 0.54], [0.49, 0.30], [0.47, 0.15],
        ],
        greenhouse: [
          [-0.14, 0.58], [-0.01, 0.99], [0.17, 0.97], [0.36, 0.61],
        ],
        wheelF: -0.31, wheelR: 0.29, haunch: 0.06, roofCap: [0.00, 0.18],
        intakeH: 0.24, noseDrop: 0.48, tailY: 0.54, hoodScoop: true,
      };
    case 'fastback':
      return {
        belt: 0.56, roofW: 0.75, cabFront: -0.22, cabRear: 0.41,
        lower: [
          [-0.50, 0.12], [-0.49, 0.33], [-0.40, 0.48], [-0.20, 0.54], [0.08, 0.57],
          [0.36, 0.58], [0.49, 0.50], [0.50, 0.30], [0.47, 0.13],
        ],
        greenhouse: [
          [-0.22, 0.52], [-0.06, 0.98], [0.13, 0.99], [0.41, 0.56],
        ],
        wheelF: -0.29, wheelR: 0.29, haunch: 0.065, roofCap: [-0.04, 0.15],
        intakeH: 0.17, noseDrop: 0.39, tailY: 0.49,
      };
    case 'targa':
      return {
        belt: 0.56, roofW: 0.76, cabFront: -0.14, cabRear: 0.32,
        lower: [
          [-0.50, 0.12], [-0.48, 0.34], [-0.36, 0.49], [-0.12, 0.55], [0.14, 0.57],
          [0.38, 0.59], [0.49, 0.51], [0.50, 0.31], [0.47, 0.13],
        ],
        greenhouse: [
          [-0.14, 0.53], [0.00, 0.97], [0.17, 0.97], [0.33, 0.57],
        ],
        wheelF: -0.30, wheelR: 0.29, haunch: 0.06, roofCap: [0.01, 0.17],
        intakeH: 0.18, noseDrop: 0.40, tailY: 0.50, targaBar: true,
      };
    case 'mid-v10':
      return {
        belt: 0.56, roofW: 0.72, cabFront: -0.30, cabRear: 0.32,
        lower: [
          [-0.50, 0.11], [-0.47, 0.36], [-0.36, 0.53], [-0.20, 0.56], [0.10, 0.56],
          [0.36, 0.58], [0.49, 0.50], [0.50, 0.28], [0.46, 0.11],
        ],
        greenhouse: [
          [-0.29, 0.52], [-0.08, 0.99], [0.13, 0.97], [0.35, 0.55],
        ],
        wheelF: -0.29, wheelR: 0.30, haunch: 0.08, roofCap: [-0.06, 0.13],
        intakeH: 0.16, noseDrop: 0.36, tailY: 0.49, sideBlade: true, engineLouvers: true,
      };
    case 'wedge-gt':
      return {
        belt: 0.56, roofW: 0.70, cabFront: -0.33, cabRear: 0.29,
        lower: [
          [-0.50, 0.105], [-0.47, 0.35], [-0.32, 0.53], [-0.12, 0.56], [0.15, 0.56],
          [0.40, 0.57], [0.50, 0.47], [0.50, 0.27], [0.47, 0.11],
        ],
        greenhouse: [
          [-0.31, 0.50], [-0.08, 1.00], [0.11, 0.96], [0.31, 0.54],
        ],
        wheelF: -0.29, wheelR: 0.29, haunch: 0.09, roofCap: [-0.06, 0.11],
        intakeH: 0.15, noseDrop: 0.34, tailY: 0.48, sideBlade: true, engineLouvers: true, roofScoop: true,
      };
    case 'track-aero':
      return {
        belt: 0.56, roofW: 0.68, cabFront: -0.30, cabRear: 0.26,
        lower: [
          [-0.50, 0.10], [-0.47, 0.34], [-0.35, 0.53], [-0.14, 0.56], [0.12, 0.56],
          [0.37, 0.56], [0.50, 0.45], [0.49, 0.24], [0.45, 0.11],
        ],
        greenhouse: [
          [-0.29, 0.50], [-0.09, 1.00], [0.09, 0.98], [0.28, 0.54],
        ],
        wheelF: -0.29, wheelR: 0.29, haunch: 0.10, roofCap: [-0.08, 0.10],
        intakeH: 0.15, noseDrop: 0.33, tailY: 0.45, sideBlade: true, sharkFin: true, roofScoop: true, canards: true,
      };
    case 'longtail':
      return {
        belt: 0.57, roofW: 0.68, cabFront: -0.26, cabRear: 0.20,
        lower: [
          [-0.50, 0.105], [-0.47, 0.36], [-0.36, 0.54], [-0.15, 0.56], [0.12, 0.57],
          [0.38, 0.53], [0.50, 0.39], [0.49, 0.22], [0.44, 0.10],
        ],
        greenhouse: [
          [-0.25, 0.51], [-0.05, 1.00], [0.11, 0.97], [0.25, 0.54],
        ],
        wheelF: -0.30, wheelR: 0.27, haunch: 0.09, roofCap: [-0.04, 0.11],
        intakeH: 0.16, noseDrop: 0.35, tailY: 0.40, sideBlade: true, engineLouvers: true,
      };
    case 'lemans-hyper':
    default:
      return {
        belt: 0.56, roofW: 0.60, cabFront: -0.28, cabRear: 0.22,
        lower: [
          [-0.50, 0.095], [-0.47, 0.35], [-0.37, 0.54], [-0.18, 0.56], [0.16, 0.56],
          [0.41, 0.56], [0.50, 0.42], [0.49, 0.21], [0.44, 0.095],
        ],
        greenhouse: [
          [-0.26, 0.51], [-0.08, 1.00], [0.09, 0.98], [0.24, 0.53],
        ],
        wheelF: -0.30, wheelR: 0.28, haunch: 0.11, roofCap: [-0.07, 0.09],
        intakeH: 0.14, noseDrop: 0.34, tailY: 0.43, sideBlade: true, sharkFin: true, roofScoop: true, canards: true, engineLouvers: true,
      };
  }
}

function makeRoundedShape(pts, L, H) {
  const s = new THREE.Shape();
  const v = pts.map(([z, y]) => [z * L, y * H]);
  s.moveTo(v[0][0], v[0][1]);
  for (let i = 1; i < v.length; i++) {
    const prev = v[i - 1];
    const curr = v[i];
    const next = v[(i + 1) % v.length];
    const dx1 = prev[0] - curr[0];
    const dy1 = prev[1] - curr[1];
    const dx2 = next[0] - curr[0];
    const dy2 = next[1] - curr[1];
    const r = Math.min(0.18, Math.hypot(dx1, dy1) * 0.24, Math.hypot(dx2, dy2) * 0.24);
    const l1 = Math.hypot(dx1, dy1) || 1;
    const l2 = Math.hypot(dx2, dy2) || 1;
    const p1x = curr[0] + (dx1 / l1) * r;
    const p1y = curr[1] + (dy1 / l1) * r;
    const p2x = curr[0] + (dx2 / l2) * r;
    const p2y = curr[1] + (dy2 / l2) * r;
    s.lineTo(p1x, p1y);
    s.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
  }
  s.closePath();
  return s;
}

// Extrude side profile along X (width) while mapping shape X -> world Z and shape Y -> world Y.
function extrudeSideProfile(pts, L, H, width, bevel = 0.06, segs = 2) {
  const shape = makeRoundedShape(pts, L, H);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.08, width - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: segs,
    curveSegments: 8,
  });
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildWheelMesh(wheelR, wheelW, styleId, mats, caliperHex, isLeft) {
  const group = new THREE.Group();
  const sign = isLeft ? -1 : 1;

  // Rubber tyre with slight shoulder torus
  const tyreGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 22);
  tyreGeo.rotateZ(Math.PI / 2);
  const tyre = new THREE.Mesh(tyreGeo, mats.tyre);
  group.add(tyre);

  const sidewallGeo = new THREE.TorusGeometry(wheelR * 0.80, wheelR * 0.145, 7, 22);
  sidewallGeo.rotateY(Math.PI / 2);
  const sw = new THREE.Mesh(sidewallGeo, mats.tyre);
  sw.position.x = sign * (wheelW * 0.44);
  group.add(sw);

  // Inner barrel + metallic lip
  const rimR = wheelR * 0.69;
  const barrelGeo = new THREE.CylinderGeometry(rimR, rimR, wheelW * 0.92, 20, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  group.add(new THREE.Mesh(barrelGeo, mats.darkMetal));

  const lipGeo = new THREE.TorusGeometry(rimR, 0.017, 7, 22);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, mats.alloy);
  lip.position.x = sign * (wheelW * 0.49);
  group.add(lip);

  // Slotted brake disc + hub (inside wheel, mounted on spinning assembly)
  const discR = wheelR * 0.56;
  const discGeo = new THREE.CylinderGeometry(discR, discR, 0.028, 18);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, mats.brakeDisc);
  disc.position.x = sign * (wheelW * 0.14);
  group.add(disc);

  // Center lock / lug hub
  const hubGeo = new THREE.CylinderGeometry(wheelR * 0.18, wheelR * 0.21, 0.06, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, styleId === 'aero-blade' || styleId === 'carbon-disc' ? mats.carbon : mats.alloy);
  hub.position.x = sign * (wheelW * 0.44);
  group.add(hub);

  const nutGeo = new THREE.CylinderGeometry(wheelR * 0.08, wheelR * 0.08, 0.08, 8);
  nutGeo.rotateZ(Math.PI / 2);
  const nut = new THREE.Mesh(nutGeo, new THREE.MeshStandardMaterial({ color: caliperHex, metalness: 0.7, roughness: 0.28 }));
  nut.position.x = sign * (wheelW * 0.45);
  group.add(nut);

  const spokeX = sign * (wheelW * 0.45);
  if (styleId === 'carbon-disc') {
    const discFace = new THREE.Mesh(new THREE.CircleGeometry(rimR * 0.96, 20), mats.carbon);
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
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.026, rimR * 0.88, 0.036), mats.alloy);
      s.position.set(spokeX, Math.cos(a) * rimR * 0.46, Math.sin(a) * rimR * 0.46);
      s.rotation.x = a + 0.42;
      group.add(s);
    }
  } else if (styleId === 'mesh-bbs') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      for (const off of [-0.22, 0.22]) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.02, rimR * 0.92, 0.024), mats.alloy);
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
    // sport-5
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.03, rimR * 0.88, 0.056), mats.alloy);
      s.position.set(spokeX, Math.cos(a) * rimR * 0.46, Math.sin(a) * rimR * 0.46);
      s.rotation.x = a;
      group.add(s);
    }
  }
  return group;
}

function buildSpoiler(styleId, W, L, H, profile, mats) {
  const g = new THREE.Group();
  if (styleId === 'none') return g;
  const tailZ = L * 0.47;
  const deckY = profile.tailY * H;

  if (styleId === 'lip') {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.74, 0.035, 0.14), mats.carbon);
    lip.position.set(0, deckY + 0.025, tailZ - 0.02);
    lip.rotation.x = 0.22;
    g.add(lip);
  } else if (styleId === 'ducktail') {
    const duck = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.09, 0.24), mats.paint);
    duck.position.set(0, deckY + 0.06, tailZ - 0.02);
    duck.rotation.x = 0.46;
    g.add(duck);
  } else if (styleId === 'gt-wing') {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, 0.036, 0.28), mats.carbon);
    blade.position.set(0, deckY + 0.24, tailZ + 0.04);
    blade.rotation.x = 0.10;
    g.add(blade);
    for (const sx of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.25, 0.18), mats.carbon);
      pylon.position.set(sx * W * 0.26, deckY + 0.11, tailZ - 0.02);
      g.add(pylon);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.18, 0.34), mats.paint);
      plate.position.set(sx * W * 0.48, deckY + 0.25, tailZ + 0.05);
      g.add(plate);
    }
  } else if (styleId === 'swan-neck') {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(W * 1.02, 0.042, 0.32), mats.carbon);
    blade.position.set(0, deckY + 0.28, tailZ + 0.08);
    blade.rotation.x = 0.12;
    g.add(blade);
    for (const sx of [-1, 1]) {
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.31, 0.10), mats.darkMetal);
      stalk.position.set(sx * W * 0.24, deckY + 0.16, tailZ + 0.02);
      stalk.rotation.x = 0.22;
      g.add(stalk);
      const topHook = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.16), mats.darkMetal);
      topHook.position.set(sx * W * 0.24, deckY + 0.32, tailZ + 0.06);
      g.add(topHook);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.22, 0.40), mats.carbon);
      plate.position.set(sx * W * 0.51, deckY + 0.29, tailZ + 0.09);
      g.add(plate);
    }
  } else if (styleId === 'active-aero') {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.034, 0.26), mats.paint);
    blade.position.set(0, deckY + 0.19, tailZ + 0.04);
    blade.rotation.x = 0.20;
    g.add(blade);
    for (const sx of [-1, 1]) {
      const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.21, 8), mats.alloy);
      ram.position.set(sx * W * 0.24, deckY + 0.09, tailZ);
      ram.rotation.x = -0.25;
      g.add(ram);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.11, 0.28), mats.carbon);
      fin.position.set(sx * W * 0.44, deckY + 0.19, tailZ + 0.04);
      g.add(fin);
    }
  }
  return g;
}

function buildLights(headStyle, tailStyle, W, L, H, profile, mats, parent) {
  const noseZ = -L * 0.50 - 0.044;
  const tailZ = L * 0.50 + 0.048;
  const hY = Math.max(0.28, profile.noseDrop * H * 0.96);
  const tY = profile.tailY * H * 0.90;

  // Front headlights & DRL signatures
  for (const sx of [-1, 1]) {
    const hx = sx * W * 0.35;
    if (headStyle === 'quad-halo') {
      for (const ox of [-0.09, 0.09]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 6, 16), mats.drl);
        ring.position.set(hx + ox, hY, noseZ - 0.01);
        parent.add(ring);
        const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.048, 12), mats.head);
        bulb.position.set(hx + ox, hY, noseZ - 0.004);
        bulb.rotation.y = Math.PI;
        parent.add(bulb);
      }
    } else if (headStyle === 'slash') {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.042, 0.06), mats.drl);
      blade.position.set(hx, hY + 0.02, noseZ - 0.01);
      blade.rotation.z = -sx * 0.22;
      parent.add(blade);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.05), mats.head);
      lens.position.set(hx, hY - 0.02, noseZ + 0.01);
      parent.add(lens);
    } else if (headStyle === 'fang') {
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.08), mats.drl);
      top.position.set(hx, hY + 0.04, noseZ + 0.03);
      top.rotation.set(0, -sx * 0.32, sx * 0.14);
      parent.add(top);
      const fang = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.16, 0.06), mats.drl);
      fang.position.set(sx * W * 0.43, hY - 0.04, noseZ + 0.02);
      fang.rotation.z = sx * 0.22;
      parent.add(fang);
      const main = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.05), mats.head);
      main.position.set(hx, hY, noseZ + 0.02);
      parent.add(main);
    } else if (headStyle === 'prism') {
      for (let i = 0; i < 3; i++) {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.046, 0.055), mats.head);
        pod.position.set(hx + sx * (i - 1) * 0.08, hY + i * 0.01, noseZ + 0.04 + i * 0.025);
        parent.add(pod);
      }
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.018, 0.048), mats.drl);
      strip.position.set(hx, hY - 0.032, noseZ + 0.038);
      parent.add(strip);
    } else if (headStyle === 'laser-bar' || headStyle === 'matrix-bar') {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.038, 0.06), mats.head);
      pod.position.set(hx * 0.96, hY, noseZ + 0.04);
      pod.rotation.y = -sx * 0.14;
      parent.add(pod);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.016, 0.046), mats.drl);
      bar.position.set(hx * 0.88, hY + 0.028, noseZ + 0.028);
      bar.rotation.y = -sx * 0.12;
      parent.add(bar);
    } else {
      // twin-blade
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.07), mats.head);
      b1.position.set(hx, hY, noseZ + 0.02);
      b1.rotation.y = -sx * 0.15;
      parent.add(b1);
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.022, 0.06), mats.drl);
      drl.position.set(hx, hY + 0.045, noseZ + 0.01);
      drl.rotation.y = -sx * 0.15;
      parent.add(drl);
    }

    // Front amber indicator corners
    const indF = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.05), sx < 0 ? mats.indLeft : mats.indRight);
    indF.position.set(sx * W * 0.45, hY - 0.06, noseZ + 0.06);
    parent.add(indF);
  }
  if (headStyle === 'laser-bar') {
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(W * 0.42, 0.018, 0.038), mats.drl);
    bridge.position.set(0, hY + 0.028, noseZ + 0.016);
    parent.add(bridge);
  }

  // Rear taillight signatures
  if (tailStyle === 'bar') {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.055, 0.06), mats.tail);
    bar.position.set(0, tY, tailZ);
    parent.add(bar);
  } else if (tailStyle === 'tri-bar') {
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.14, 0.06), mats.tail);
        s.position.set(sx * (W * 0.25 + i * 0.10), tY, tailZ);
        s.rotation.z = sx * 0.12;
        parent.add(s);
      }
    }
  } else if (tailStyle === 'hex') {
    for (const sx of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 6, 6), mats.tail);
      h.position.set(sx * W * 0.34, tY, tailZ + 0.015);
      parent.add(h);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.026, 0.05), mats.tail);
      inner.position.set(sx * W * 0.16, tY, tailZ + 0.01);
      parent.add(inner);
    }
  } else if (tailStyle === 'c-shape') {
    for (const sx of [-1, 1]) {
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.028, 0.06), mats.tail);
      top.position.set(sx * W * 0.33, tY + 0.05, tailZ);
      const bot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.028, 0.06), mats.tail);
      bot.position.set(sx * W * 0.33, tY - 0.05, tailZ);
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.06), mats.tail);
      side.position.set(sx * (W * 0.33 + 0.15), tY, tailZ);
      parent.add(top, bot, side);
    }
  } else {
    // twin-blade
    for (const sx of [-1, 1]) {
      const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.06), mats.tail);
      t1.position.set(sx * W * 0.33, tY + 0.025, tailZ);
      const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.06), mats.tail);
      t2.position.set(sx * W * 0.35, tY - 0.04, tailZ);
      parent.add(t1, t2);
    }
  }

  // Functional white reverse lights + amber rear turn indicators
  for (const sx of [-1, 1]) {
    const rev = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.032, 0.055), mats.rev);
    rev.position.set(sx * W * 0.18, tY - 0.095, tailZ + 0.005);
    parent.add(rev);
    const indR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.028, 0.058), sx < 0 ? mats.indLeft : mats.indRight);
    indR.position.set(sx * W * 0.41, tY - 0.095, tailZ + 0.006);
    parent.add(indR);
  }
}

function buildExhausts(exhaustStyle, W, L, H, mats, parent) {
  const z = L * 0.50 + 0.075;
  const y = Math.max(0.24, H * 0.24);
  const pipe = (px, py, pz, r = 0.052, rx = Math.PI / 2) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.06, 0.14, 14), mats.alloy);
    m.rotation.x = rx;
    m.position.set(px, py, pz);
    parent.add(m);
    const bore = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.78, r * 0.78, 0.15, 12), mats.intake);
    bore.rotation.x = rx;
    bore.position.set(px, py, pz + 0.005);
    parent.add(bore);
  };
  if (exhaustStyle === 'quad') {
    for (const sx of [-1, 1]) {
      pipe(sx * W * 0.30, y, z, 0.048);
      pipe(sx * W * 0.23, y, z, 0.048);
    }
  } else if (exhaustStyle === 'center-dual') {
    pipe(-0.075, y, z, 0.055);
    pipe(0.075, y, z, 0.055);
  } else if (exhaustStyle === 'center-tri') {
    pipe(-0.11, y, z, 0.048);
    pipe(0, y, z, 0.054);
    pipe(0.11, y, z, 0.048);
  } else if (exhaustStyle === 'top-exit') {
    pipe(-0.12, H * 0.56, L * 0.32, 0.055, 0.45);
    pipe(0.12, H * 0.56, L * 0.32, 0.055, 0.45);
  } else {
    pipe(-W * 0.28, y, z, 0.056);
    pipe(W * 0.28, y, z, 0.056);
  }
}

export function buildCarExterior(carOrId, rawCustom = null, env = null) {
  const car = typeof carOrId === 'string' ? getCarById(carOrId) : carOrId;
  const custom = sanitizeCustomization(rawCustom, car);
  const b = car.body;
  const profile = getProfileDef(b.shape);
  const paintInfo = getPaint(custom.paintId);
  const finish = getFinish(custom.finishId);
  const tint = getWindowTint(custom.tintId);
  const kitAdd = custom.bodyKitId === 'track' ? 0.16 : custom.bodyKitId === 'widebody' ? 0.12 : custom.bodyKitId === 'street' ? 0.04 : 0;
  const splitterScale = custom.bodyKitId === 'track' ? 1.32 : custom.bodyKitId === 'widebody' ? 1.2 : custom.bodyKitId === 'street' ? 1.1 : 1.0;

  const L = b.L;
  const W = b.W + kitAdd;
  const H = b.H;
  const wheelR = Math.min(b.wheelR, H * 0.265);
  const wheelW = Math.min(0.36, 0.26 + kitAdd * 0.45);
  const wheelFZ = profile.wheelF * L;
  const wheelRZ = profile.wheelR * L;
  const trackX = W * 0.475;

  const carbonMaps = getCarbonTextures();
  const mats = {
    paint: new THREE.MeshPhysicalMaterial({
      color: paintInfo.hex,
      metalness: finish.metalness,
      roughness: finish.roughness,
      clearcoat: finish.clearcoat,
      clearcoatRoughness: finish.clearcoatRoughness,
      envMap: env,
      envMapIntensity: env ? 1.05 : 0.4,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: tint.color,
      metalness: 0.35,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: tint.opacity,
      envMap: env,
      envMapIntensity: env ? 1.2 : 0.5,
    }),
    carbon: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: carbonMaps.map,
      bumpMap: carbonMaps.bump,
      bumpScale: 0.008,
      roughness: 0.42,
      metalness: 0.35,
      envMap: env,
      envMapIntensity: env ? 0.7 : 0.3,
    }),
    intake: new THREE.MeshStandardMaterial({ color: 0x05070b, roughness: 0.72, metalness: 0.22 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x161a22, roughness: 0.42, metalness: 0.72, envMap: env }),
    alloy: new THREE.MeshStandardMaterial({ color: 0xc2cbd6, roughness: 0.20, metalness: 0.92, envMap: env, envMapIntensity: env ? 1.1 : 0.4 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.92, metalness: 0.05 }),
    brakeDisc: new THREE.MeshStandardMaterial({ color: 0x6f7782, roughness: 0.35, metalness: 0.85, envMap: env }),
    caliper: new THREE.MeshStandardMaterial({ color: b.caliperHex, roughness: 0.32, metalness: 0.52 }),
    head: new THREE.MeshStandardMaterial({ color: 0xf0f9ff, emissive: 0xbce6ff, emissiveIntensity: 1.5 }),
    drl: new THREE.MeshStandardMaterial({ color: 0xe6f8ff, emissive: 0x8be2ff, emissiveIntensity: 2.2 }),
    tail: new THREE.MeshStandardMaterial({ color: 0xff2238, emissive: 0xff081f, emissiveIntensity: 1.3 }),
    rev: new THREE.MeshStandardMaterial({ color: 0xdce4ee, emissive: 0xffffff, emissiveIntensity: 0.0 }),
    indLeft: new THREE.MeshStandardMaterial({ color: 0x4b2f06, emissive: 0xff9b00, emissiveIntensity: 0.0 }),
    indRight: new THREE.MeshStandardMaterial({ color: 0x4b2f06, emissive: 0xff9b00, emissiveIntensity: 0.0 }),
  };

  const group = new THREE.Group();
  const cabinMeshes = [];
  const cockpitOnlyMeshes = [];

  // 1. Primary sculpted lower body hull (hidden inside cockpit camera to prevent steering wheel/cluster clipping)
  const lowerGeo = extrudeSideProfile(profile.lower, L, H, W * 0.94, 0.075, 2);
  const lowerHull = new THREE.Mesh(lowerGeo, mats.paint);
  group.add(lowerHull);
  cabinMeshes.push(lowerHull);

  // Sloped front hood panel shown only in Cockpit / Interior views (minimal realistic bonnet edge)
  const hoodLen = Math.max(0.95, (profile.cabFront + 0.50) * L + 0.06);
  const hoodY = Math.max(0.42, profile.belt * H - 0.19);
  const cockpitHood = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.05, hoodLen), mats.paint);
  cockpitHood.position.set(0, hoodY, (-0.50 * L) + hoodLen * 0.5 - 0.04);
  cockpitHood.rotation.x = 0.10;
  cockpitHood.visible = false;
  group.add(cockpitHood);
  cockpitOnlyMeshes.push(cockpitHood);

  // Subtle underbody floor tray
  const floorTray = new THREE.Mesh(new THREE.BoxGeometry(W * 0.90, 0.05, L * 0.92), mats.intake);
  floorTray.position.set(0, b.groundClear + 0.02, 0);
  group.add(floorTray);

  // 2. Sculpted greenhouse canopy (tinted glass + painted roof shell)
  const ghGeo = extrudeSideProfile(profile.greenhouse, L, H, W * profile.roofW, 0.055, 2);
  const greenhouse = new THREE.Mesh(ghGeo, mats.glass);
  group.add(greenhouse);
  cabinMeshes.push(greenhouse);

  // Painted roof cap matching car shape
  const [rcF, rcR] = profile.roofCap;
  const roofLen = (rcR - rcF) * L;
  const roofMesh = new THREE.Mesh(
    new THREE.BoxGeometry(W * (profile.roofW - 0.09), 0.048, Math.max(0.55, roofLen)),
    profile.targaBar ? mats.carbon : mats.paint
  );
  roofMesh.position.set(0, H * 0.975, ((rcF + rcR) * 0.5) * L);
  group.add(roofMesh);
  cabinMeshes.push(roofMesh);

  // Sculpted haunches / wheel arch flares (flush lips hugged tight inside body contour)
  const ghPts = profile.greenhouse;
  const apStart = new THREE.Vector3(0, ghPts[0][1] * H + 0.01, ghPts[0][0] * L + 0.02);
  const apEnd = new THREE.Vector3(0, ghPts[1][1] * H - 0.02, ghPts[1][0] * L + 0.01);
  const apVec = new THREE.Vector3().subVectors(apEnd, apStart);
  const apLen = Math.max(0.25, apVec.length());
  const apDir = apVec.clone().normalize();
  const apMid = new THREE.Vector3().addVectors(apStart, apEnd).multiplyScalar(0.5);
  const upVec = new THREE.Vector3(0, 1, 0);

  for (const sx of [-1, 1]) {
    const flareX = sx * (W * 0.455);
    for (const wz of [wheelFZ, wheelRZ]) {
      const flare = new THREE.Mesh(
        new THREE.TorusGeometry(wheelR + 0.016, 0.026 + kitAdd * 0.09, 8, 18, Math.PI),
        mats.paint
      );
      flare.rotation.y = Math.PI / 2;
      flare.scale.set(0.86, 0.88, 1.0);
      flare.position.set(flareX, wheelR - 0.01, wz);
      group.add(flare);

      // Dark wheel well liner tucked strictly inside fender width & height
      const well = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelR - 0.002, wheelR - 0.002, wheelW * 0.96, 16),
        mats.intake
      );
      well.rotation.z = Math.PI / 2;
      well.position.set(sx * (trackX - 0.08), wheelR - 0.005, wz);
      group.add(well);
      cabinMeshes.push(well);
    }

    // Geometrically anchored A-pillar connecting exact greenhouse windshield corners
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.042, apLen, 0.048), mats.paint);
    aPillar.position.set(sx * (W * profile.roofW * 0.485), apMid.y, apMid.z);
    aPillar.quaternion.setFromUnitVectors(upVec, apDir);
    group.add(aPillar);
    cabinMeshes.push(aPillar);

    // Side skirts (carbon aero blades)
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.10 + kitAdd * 0.28, 0.056, Math.abs(wheelRZ - wheelFZ) - wheelR * 1.62), mats.carbon);
    skirt.position.set(sx * (W * 0.482), b.groundClear + 0.042, (wheelFZ + wheelRZ) * 0.5);
    group.add(skirt);

    // Side mirrors on stalks
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.028, 0.045), mats.carbon);
    stalk.position.set(sx * (W * 0.455), H * 0.60, profile.cabFront * L + 0.34);
    group.add(stalk);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.075, 0.145), mats.paint);
    housing.position.set(sx * (W * 0.515), H * 0.625, profile.cabFront * L + 0.37);
    housing.rotation.y = sx * 0.20;
    group.add(housing);
    cabinMeshes.push(stalk, housing);

    // Flush door handles
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.15), mats.darkMetal);
    handle.position.set(sx * (W * 0.482), H * 0.49, 0.10);
    group.add(handle);

    // Sleek recessed side intake blades (avoids blocky slab look)
    if (profile.sideBlade) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.036, H * 0.19, L * 0.20), mats.carbon);
      blade.position.set(sx * (W * 0.48), H * 0.38, wheelRZ - wheelR * 1.72);
      blade.rotation.y = sx * 0.06;
      group.add(blade);
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.028, H * 0.15, L * 0.14), mats.intake);
      vent.position.set(sx * (W * 0.468), H * 0.38, wheelRZ - wheelR * 1.62);
      group.add(vent);
    }

    // Track / hypercar front dive canards
    if (profile.canards || custom.bodyKitId === 'track') {
      const can = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.018, 0.22), mats.carbon);
      can.position.set(sx * (W * 0.485), b.groundClear + 0.125, -L * 0.465);
      can.rotation.set(0.22, sx * 0.2, sx * -0.18);
      group.add(can);
    }
  }

  // Front grille, lower splitter & twin intakes (placed proud of body bevel thickness!)
  const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.54, Math.max(0.11, profile.intakeH * H * 0.82), 0.08), mats.intake);
  grille.position.set(0, b.groundClear + profile.intakeH * H * 0.54, -L * 0.50 - 0.042);
  group.add(grille);

  for (const sx of [-1, 1]) {
    const sideIn = new THREE.Mesh(new THREE.BoxGeometry(W * 0.18, Math.max(0.09, profile.intakeH * H * 0.68), 0.08), mats.intake);
    sideIn.position.set(sx * W * 0.35, b.groundClear + profile.intakeH * H * 0.50, -L * 0.50 - 0.022);
    sideIn.rotation.y = -sx * 0.14;
    group.add(sideIn);
  }

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(W * 0.94 * Math.min(1.06, 0.95 + splitterScale * 0.07), 0.036, 0.24 * splitterScale), mats.carbon);
  splitter.position.set(0, b.groundClear + 0.02, -L * 0.50 - 0.058 * splitterScale);
  group.add(splitter);

  // Rear diffuser with vertical aero strakes
  const diff = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.16, 0.26), mats.carbon);
  diff.position.set(0, b.groundClear + 0.09, L * 0.50 + 0.025);
  group.add(diff);
  for (const fx of [-0.36, -0.18, 0, 0.18, 0.36]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.16, 0.30), mats.carbon);
    fin.position.set(fx * W, b.groundClear + 0.085, L * 0.50 + 0.055);
    group.add(fin);
  }

  // Distinct car-specific sculptural features
  if (profile.hoodScoop) {
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.72), mats.carbon);
    scoop.position.set(0, profile.belt * H + 0.01, -L * 0.24);
    group.add(scoop);
  }
  if (profile.roofScoop) {
    const rs = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.48), mats.carbon);
    rs.position.set(0, H * 1.02, -0.02);
    group.add(rs);
    cabinMeshes.push(rs);
  }
  if (profile.sharkFin) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.26, L * 0.28), mats.carbon);
    fin.position.set(0, H * 0.82, L * 0.24);
    fin.rotation.x = 0.22;
    group.add(fin);
    cabinMeshes.push(fin);
  }
  if (profile.engineLouvers) {
    for (let i = 0; i < 4; i++) {
      const lv = new THREE.Mesh(new THREE.BoxGeometry(W * 0.44, 0.025, 0.11), mats.intake);
      lv.position.set(0, H * 0.56 - i * 0.015, L * 0.20 + i * 0.16);
      lv.rotation.x = 0.18;
      group.add(lv);
    }
  }
  if (profile.targaBar) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(W * profile.roofW * 1.02, 0.09, 0.18), mats.alloy);
    bar.position.set(0, H * 0.88, L * 0.14);
    group.add(bar);
    cabinMeshes.push(bar);
  }

  // Front & rear lighting signatures + exhausts + spoiler
  buildLights(b.headStyle, b.tailStyle, W, L, H, profile, mats, group);
  buildExhausts(b.exhaust, W, L, H, mats, group);
  const spoilerGroup = buildSpoiler(custom.spoilerId, W, L, H, profile, mats);
  group.add(spoilerGroup);

  // 4 detailed alloy wheels + fixed brake calipers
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

    // Fixed brake caliper sits on the non-spinning knuckle
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.085, wheelR * 0.34, wheelR * 0.24), mats.caliper);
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
    },
  };
}

export function disposeCarGroup(group) {
  if (!group) return;
  const geos = new Set();
  const mats = new Set();
  group.traverse(o => {
    if (o.isMesh) {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(m => mats.add(m));
        else mats.add(o.material);
      }
    }
  });
  geos.forEach(g => g.dispose());
  mats.forEach(m => m.dispose());
}
