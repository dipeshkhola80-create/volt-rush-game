import * as THREE from 'three';
import { getCarById, getInteriorColor } from './catalog.js';

// Luxury sports first-person cockpit interior matching the reference:
// - sleek rounded left wing mirror mounted OUTSIDE the A-pillar (live feed)
// - sleek rounded floating interior rear-view mirror (live feed)
// - curved dark leather dashboard cowl with contrast stitching & ambient LED strip
// - wide OLED digital cockpit instrument cluster with cyan ring & live telltales
// - floating slim-bezel GPS navigation infotainment display
// - bulky matte-black flat-bottom sports steering wheel with brushed-chrome trim,
//   multifunction button pods, amber stitch accent, and sculpted leather-cuffed hands
// - sloped center console with animated chrome & black leather gear knob/shifter
// - animated 3D windshield wipers
export const EYE = new THREE.Vector3(-0.34, 1.15, 0.36);

const _v = new THREE.Vector3();
const _d = new THREE.Vector3();
const _mq = new THREE.Quaternion();
const _mDir = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function roundRectPath(g, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

function makeRoundedMirrorShape(w, h, r) {
  const hw = w / 2;
  const hh = h / 2;
  const rr = Math.min(r, hw * 0.85, hh * 0.85);
  const s = new THREE.Shape();
  s.moveTo(-hw + rr, -hh);
  s.lineTo(hw - rr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rr);
  s.lineTo(hw, hh - rr);
  s.quadraticCurveTo(hw, hh, hw - rr, hh);
  s.lineTo(-hw + rr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rr);
  s.lineTo(-hw, -hh + rr);
  s.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);
  return s;
}

function makeNormalizedMirrorPlane(w, h, r) {
  const geo = new THREE.ShapeGeometry(makeRoundedMirrorShape(w, h, r), 16);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
  }
  uv.needsUpdate = true;
  return geo;
}

function makeRoundedHousing(w, h, r, depth) {
  const geo = new THREE.ExtrudeGeometry(makeRoundedMirrorShape(w, h, r), {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function makeInfotainmentTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');

  // Deep dark blue GPS map surface
  const bg = g.createLinearGradient(0, 0, 512, 256);
  bg.addColorStop(0, '#0a1628');
  bg.addColorStop(0.6, '#0f203b');
  bg.addColorStop(1, '#091426');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 256);

  // Subtle city grid blocks
  g.fillStyle = 'rgba(38, 72, 118, 0.28)';
  const blocks = [
    [22, 24, 92, 58], [134, 18, 86, 62], [240, 26, 110, 52], [372, 20, 118, 66],
    [18, 102, 104, 66], [140, 100, 74, 70], [234, 98, 96, 68], [356, 106, 134, 64],
    [26, 188, 118, 50], [164, 186, 98, 52], [282, 184, 104, 54], [404, 188, 86, 50],
  ];
  for (const [bx, by, bw, bh] of blocks) {
    roundRectPath(g, bx, by, bw, bh, 6);
    g.fill();
  }

  // Secondary streets
  g.strokeStyle = 'rgba(98, 148, 210, 0.45)';
  g.lineWidth = 4;
  for (const x of [126, 226, 344]) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 18, 256); g.stroke();
  }
  for (const y of [90, 178]) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(512, y - 6); g.stroke();
  }

  // Curved primary coastal highway
  g.strokeStyle = '#3b6ea5';
  g.lineWidth = 14;
  g.beginPath();
  g.moveTo(220, 256);
  g.bezierCurveTo(228, 170, 286, 128, 336, 0);
  g.stroke();

  // Glowing cyan navigation route
  g.strokeStyle = '#00d4ff';
  g.lineWidth = 7;
  g.shadowColor = '#00b7ff';
  g.shadowBlur = 12;
  g.beginPath();
  g.moveTo(224, 256);
  g.bezierCurveTo(232, 170, 288, 126, 316, 48);
  g.stroke();
  g.shadowBlur = 0;

  // Navigation arrow marker
  g.fillStyle = '#2cf2ff';
  g.beginPath();
  g.moveTo(256, 148);
  g.lineTo(240, 184);
  g.lineTo(256, 175);
  g.lineTo(272, 184);
  g.closePath();
  g.fill();

  // Top translucent turn-by-turn bar
  g.fillStyle = 'rgba(6, 12, 24, 0.84)';
  roundRectPath(g, 14, 14, 210, 54, 10);
  g.fill();
  g.strokeStyle = 'rgba(0, 212, 255, 0.35)';
  g.lineWidth = 2;
  g.stroke();

  g.fillStyle = '#00e5ff';
  g.font = '800 20px system-ui, Arial, sans-serif';
  g.textAlign = 'left';
  g.fillText('↑ 250 m', 28, 44);
  g.fillStyle = '#b9d4f2';
  g.font = '600 12px system-ui, Arial, sans-serif';
  g.fillText('PACIFIC HWY · STRAIGHT', 28, 60);

  // Subtle top-right time / FM status badge
  g.fillStyle = 'rgba(6, 12, 24, 0.78)';
  roundRectPath(g, 382, 14, 116, 34, 8);
  g.fill();
  g.fillStyle = '#dceaff';
  g.font = '700 13px system-ui, Arial, sans-serif';
  g.textAlign = 'center';
  g.fillText('VOLT NAV · LIVE', 440, 36);

  // Bottom minimal glass bar
  g.fillStyle = 'rgba(5, 9, 18, 0.88)';
  g.fillRect(0, 224, 512, 32);
  g.fillStyle = '#5c7fa6';
  for (let i = 0; i < 4; i++) {
    roundRectPath(g, 186 + i * 38, 234, 20, 12, 3);
    g.fillStyle = i === 1 ? '#00d8ff' : '#4a6484';
    g.fill();
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeButtonPodTexture(side) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#15181e';
  roundRectPath(g, 2, 2, 124, 92, 12);
  g.fill();
  g.strokeStyle = '#383f4a';
  g.lineWidth = 3;
  g.stroke();

  g.fillStyle = '#dce3ee';
  g.strokeStyle = '#dce3ee';
  g.lineWidth = 2.4;
  g.font = '700 14px system-ui, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  if (side < 0) {
    // Left pod: D-pad arrows + OK + View/Back icons
    g.fillText('▲', 64, 24);
    g.fillText('▼', 64, 72);
    g.fillText('◄', 32, 48);
    g.fillText('►', 96, 48);
    g.fillStyle = '#252a33';
    g.beginPath(); g.arc(64, 48, 12, 0, Math.PI * 2); g.fill();
    g.stroke();
    g.fillStyle = '#eef4ff';
    g.font = '800 9px system-ui, Arial, sans-serif';
    g.fillText('OK', 64, 48);
  } else {
    // Right pod: Vol +/-, Voice, Media/Phone
    g.fillText('+', 96, 26);
    g.fillText('−', 96, 70);
    g.fillText('♪', 36, 26);
    g.fillText('☎', 36, 70);
    g.fillStyle = '#252a33';
    g.beginPath(); g.arc(64, 48, 12, 0, Math.PI * 2); g.fill();
    g.stroke();
    g.fillStyle = '#eef4ff';
    g.font = '800 11px system-ui, Arial, sans-serif';
    g.fillText('◉', 64, 48);
  }

  // Subtle horizontal divider grooves
  g.strokeStyle = 'rgba(255,255,255,0.12)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(14, 48); g.lineTo(44, 48);
  g.moveTo(84, 48); g.lineTo(114, 48);
  g.stroke();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeMirrorRenderTarget(w, h) {
  const rt = new THREE.WebGLRenderTarget(w, h, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
  });
  // Horizontal flip so world +X appears on right side of mirror just like a real car mirror
  rt.texture.wrapS = THREE.RepeatWrapping;
  rt.texture.repeat.x = -1;
  rt.texture.offset.x = 1;
  return rt;
}

export class Cockpit {
  constructor(env, car = null, interiorId = null, paintHex = 0xcf1c2e) {
    this.env = env;
    this.group = new THREE.Group();
    this.group.visible = false;

    this.cv = document.createElement('canvas');
    this.cv.width = 768;
    this.cv.height = 256;
    this.cx = this.cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;

    this.infTex = makeInfotainmentTexture();
    this.podTexL = makeButtonPodTexture(-1);
    this.podTexR = makeButtonPodTexture(1);

    // Live rear-view & left exterior wing-mirror render targets
    this.rearRT = makeMirrorRenderTarget(256, 88);
    this.sideRT = makeMirrorRenderTarget(192, 128);
    this.rearCam = new THREE.PerspectiveCamera(46, 256 / 88, 0.25, 320);
    this.sideCam = new THREE.PerspectiveCamera(44, 192 / 128, 0.25, 280);
    this.rearMirrorMat = new THREE.MeshBasicMaterial({ map: this.rearRT.texture, color: 0xf4f7fb });
    this.sideMirrorMat = new THREE.MeshBasicMaterial({ map: this.sideRT.texture, color: 0xf4f7fb });

    this.t = 0;
    this.wiperPhase = 0;
    this.wipers = [];
    this.shifterPivot = null;
    this.shifterAngle = 0;
    this.lowBeam = false;
    this.highBeam = false;
    this.hazards = false;
    this.wipersOn = false;
    this.blinkClock = 0;

    this.car = getCarById(car?.id || 'maruti-baleno');
    this.interiorId = interiorId || this.car.body.defaultInterior;
    this.paintHex = paintHex ?? 0xcf1c2e;
    this.eye = new THREE.Vector3(...this.car.cockpit.eye);
    this.elbow = [new THREE.Vector3(-0.62, 0.72, 0.55), new THREE.Vector3(-0.12, 0.72, 0.55)];
    this.mirrorFallbackMat = new THREE.MeshStandardMaterial({ color: 0xaab4c4, roughness: 0.05, metalness: 1, envMap: this.env });
    this.build(this.car, this.interiorId, this.paintHex);
  }

  getEye() {
    return this.eye;
  }

  setSystemsState({ lowBeam = false, highBeam = false, hazards = false, wipersOn = false } = {}) {
    this.lowBeam = Boolean(lowBeam);
    this.highBeam = Boolean(highBeam);
    this.hazards = Boolean(hazards);
    this.wipersOn = Boolean(wipersOn);
  }

  setCar(car, interiorId = null, paintHex = null) {
    this.car = car || this.car;
    this.interiorId = interiorId || this.car.body.defaultInterior;
    if (paintHex !== null && paintHex !== undefined) this.paintHex = paintHex;
    this.build(this.car, this.interiorId, this.paintHex);
  }

  disposeInterior() {
    this.wipers = [];
    this.shifterPivot = null;
    while (this.group.children.length) {
      const ch = this.group.children.pop();
      ch.traverse(o => {
        if (o.isMesh) {
          if (o.geometry) o.geometry.dispose();
          if (
            o.material &&
            o.material.map !== this.tex &&
            o.material.map !== this.infTex &&
            o.material.map !== this.podTexL &&
            o.material.map !== this.podTexR &&
            o.material !== this.rearMirrorMat &&
            o.material !== this.sideMirrorMat &&
            o.material !== this.mirrorFallbackMat
          ) {
            o.material.dispose();
          }
        }
      });
    }
  }

  dispose() {
    this.disposeInterior();
    this.tex.dispose();
    this.infTex.dispose();
    this.podTexL.dispose();
    this.podTexR.dispose();
    this.rearRT.dispose();
    this.sideRT.dispose();
    this.rearMirrorMat.dispose();
    this.sideMirrorMat.dispose();
    this.mirrorFallbackMat.dispose();
  }

  build(car, interiorId, paintHex) {
    this.disposeInterior();
    const g = this.group;
    const ck = car.cockpit;
    const theme = getInteriorColor(interiorId);
    const ex = ck.eye[0];
    const ey = ck.eye[1];
    const ez = ck.eye[2];
    this.eye.set(ex, ey, ez);

    const dashY = ey - 0.375;
    const dashZ = ez - 0.86;
    const wheelX = ex;
    const wheelY = ey - 0.255;
    const wheelZ = ez - 0.48;
    const wsZ = ez - 0.72;
    const headerY = ey + 0.34;

    // Rich dark luxury materials
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.62, metalness: 0.1 });
    const leatherUpperMat = new THREE.MeshStandardMaterial({ color: 0x181b22, roughness: 0.56, metalness: 0.12 });
    const wheelLeatherMat = new THREE.MeshStandardMaterial({ color: 0x0f1115, roughness: 0.50, metalness: 0.16 });
    const airbagMat = new THREE.MeshStandardMaterial({ color: 0x13161c, roughness: 0.58, metalness: 0.14 });
    const carbonMat = new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.34, metalness: 0.45, envMap: this.env });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc8d0dc, roughness: 0.20, metalness: 0.88, envMap: this.env });
    const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x1f232b, roughness: 0.38, metalness: 0.52, envMap: this.env });
    const stitchMat = new THREE.MeshStandardMaterial({ color: 0xc97b1c, roughness: 0.65, metalness: 0.08 });
    const ambientLedMat = new THREE.MeshBasicMaterial({ color: 0x8b5cf6 });
    const seatMat = new THREE.MeshStandardMaterial({ color: theme.seat, roughness: 0.68, metalness: 0.08 });
    const paintMat = new THREE.MeshStandardMaterial({
      color: paintHex ?? 0xcf1c2e,
      roughness: 0.22,
      metalness: 0.35,
      envMap: this.env,
    });
    const screenMat = new THREE.MeshBasicMaterial({ map: this.infTex });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd09f7a, roughness: 0.58, metalness: 0.04 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 0.46, metalness: 0.24 });
    const wiperMat = new THREE.MeshStandardMaterial({ color: 0x121418, roughness: 0.55, metalness: 0.3 });

    const put = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, parent = g) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      o.rotation.set(rx, ry, rz);
      parent.add(o);
      return o;
    };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

    const W = car.body.W;
    const halfDashW = W * 0.48;

    // Subtle hood line visible through lower windshield
    put(box(W * 0.84, 0.036, 0.90), paintMat, 0, dashY - 0.015, dashZ - 0.68, 0.06);

    // Sweeping dark-leather dashboard main deck + curved cowl + knee bolster
    put(box(W * 1.0, 0.16, 0.44), leatherMat, 0, dashY - 0.025, dashZ);
    put(box(W * 0.98, 0.052, 0.34), leatherUpperMat, 0, dashY + 0.052, dashZ - 0.03, 0.05);
    // Warm amber contrast stitching seam across upper dash cowl
    put(box(W * 0.90, 0.004, 0.008), stitchMat, 0, dashY + 0.072, dashZ + 0.125);
    // Brushed carbon/dark metallic fascia trim strip + subtle violet ambient LED strip
    put(box(W * 0.92, 0.038, 0.032), carbonMat, 0, dashY + 0.012, dashZ + 0.21);
    put(box(W * 0.86, 0.006, 0.014), ambientLedMat, 0, dashY - 0.008, dashZ + 0.222);
    // Lower dark bulkhead / footwell backing
    put(box(W * 0.96, 0.34, 0.22), leatherMat, 0, dashY - 0.24, dashZ + 0.11);

    // Smooth curved instrument cluster brow (tucked cleanly BEHIND the wheel with unobstructed view ahead)
    const clusterY = ey - 0.240;
    const clusterZ = dashZ + 0.12;
    put(box(0.41, 0.015, 0.14), leatherUpperMat, wheelX, clusterY + 0.064, clusterZ - 0.008, 0.04);
    put(new THREE.CylinderGeometry(0.015, 0.015, 0.41, 10).rotateZ(Math.PI / 2), leatherUpperMat, wheelX, clusterY + 0.064, clusterZ + 0.060);
    put(box(0.016, 0.124, 0.12), leatherUpperMat, wheelX - 0.202, clusterY + 0.004, clusterZ - 0.008);
    put(box(0.016, 0.124, 0.12), leatherUpperMat, wheelX + 0.202, clusterY + 0.004, clusterZ - 0.008);
    // Subtle dark bezel inner frame for OLED digital cluster
    put(box(0.392, 0.118, 0.012), darkTrimMat, wheelX, clusterY, clusterZ + 0.040, -0.04);
    put(
      new THREE.PlaneGeometry(0.376, 0.110),
      new THREE.MeshBasicMaterial({ map: this.tex }),
      wheelX,
      clusterY,
      clusterZ + 0.048,
      -0.04
    );

    // Sculpted chrome-rimmed air vents & central climate control deck
    const infX = wheelX + 0.38;
    for (const vx of [wheelX - 0.28, infX - 0.07, infX + 0.07, infX + 0.30]) {
      const vy = vx < wheelX - 0.1 ? dashY + 0.062 : dashY + 0.040;
      put(box(0.095, 0.036, 0.026), darkTrimMat, vx, vy, dashZ + 0.215);
      put(box(0.088, 0.006, 0.030), chromeMat, vx, vy + 0.013, dashZ + 0.216);
      put(box(0.088, 0.005, 0.030), chromeMat, vx, vy - 0.001, dashZ + 0.216);
      put(box(0.088, 0.006, 0.030), chromeMat, vx, vy - 0.014, dashZ + 0.216);
    }

    // Floating slim-bezel wide infotainment GPS tablet (tucked low to clear the right lane ahead)
    put(makeRoundedHousing(0.275, 0.135, 0.014, 0.014), darkTrimMat, infX, ey - 0.232, dashZ + 0.18, -0.06, -0.14);
    put(makeNormalizedMirrorPlane(0.260, 0.120, 0.010), screenMat, infX - 0.003, ey - 0.232, dashZ + 0.200, -0.06, -0.14);

    // Sloped luxury center console & clearly visible Chrome/Leather Gear Shifter (lower center-right)
    const shifterX = ex + 0.31;
    const shifterZ = ez - 0.50;
    put(box(0.28, 0.26, 0.88), leatherMat, shifterX, ey - 0.50, shifterZ + 0.04);
    put(box(0.22, 0.020, 0.66), carbonMat, shifterX, ey - 0.375, shifterZ + 0.02);
    for (const csx of [shifterX - 0.115, shifterX + 0.115]) {
      put(box(0.010, 0.024, 0.66), chromeMat, csx, ey - 0.371, shifterZ + 0.02);
    }
    // Glossy shifter gate bezel & animated black leather + chrome gear knob
    put(box(0.092, 0.014, 0.16), darkTrimMat, shifterX, ey - 0.362, shifterZ);
    put(box(0.016, 0.008, 0.12), chromeMat, shifterX, ey - 0.356, shifterZ);
    const shifterPivot = new THREE.Group();
    shifterPivot.position.set(shifterX, ey - 0.362, shifterZ);
    g.add(shifterPivot);
    // Leather boot + chrome shaft + sculpted chunky black/chrome shift knob
    put(new THREE.CylinderGeometry(0.020, 0.036, 0.042, 12), leatherMat, 0, 0.020, 0, 0, 0, 0, shifterPivot);
    put(new THREE.CylinderGeometry(0.009, 0.011, 0.058, 10), chromeMat, 0, 0.062, 0, 0, 0, 0, shifterPivot);
    put(makeRoundedHousing(0.046, 0.052, 0.014, 0.038), wheelLeatherMat, 0, 0.104, 0, -0.15, 0, 0, shifterPivot);
    put(box(0.044, 0.018, 0.052), chromeMat, 0, 0.124, 0.004, -0.15, 0, 0, shifterPivot);
    this.shifterPivot = shifterPivot;

    // Animated 3D windshield wipers clearly resting along lower windshield glass
    this.wipers = [];
    for (const [wx, wlen] of [[wheelX - 0.26, 0.46], [wheelX + 0.24, 0.44]]) {
      const wp = new THREE.Group();
      wp.position.set(wx, ey - 0.265, wsZ + 0.02);
      g.add(wp);
      put(box(wlen, 0.012, 0.014), wiperMat, wlen * 0.46, 0.014, 0, 0, 0, 0.06, wp);
      put(box(wlen * 0.54, 0.013, 0.018), wiperMat, wlen * 0.22, 0.004, 0.004, 0, 0, 0.03, wp);
      wp.rotation.z = 0.04;
      this.wipers.push(wp);
    }

    // Roof header & dark interior sun-strip framing upper windshield
    put(box(W * 0.98, 0.056, 0.36), leatherMat, 0, headerY + 0.028, ez - 0.46);
    put(box(W * 0.92, 0.018, 0.042), darkTrimMat, 0, headerY - 0.004, ez - 0.58);

    // Slim angled A-pillars, low door panels & LEFT EXTERIOR WING MIRROR cleanly OUTSIDE the cabin!
    const pillarTopZ = ez - 0.36;
    const pillarBotZ = wsZ;
    for (const sx of [-1, 1]) {
      const pBotX = sx < 0 ? ex - 0.505 : sx * (W * 0.48);
      const pTopX = sx < 0 ? ex - 0.415 : sx * (W * 0.41);
      const pBot = new THREE.Vector3(pBotX, dashY + 0.02, pillarBotZ);
      const pTop = new THREE.Vector3(pTopX, headerY + 0.02, pillarTopZ);
      const pVec = new THREE.Vector3().subVectors(pTop, pBot);
      const pLen = Math.max(0.28, pVec.length());

      const pillar = new THREE.Mesh(box(0.040, pLen, 0.048), leatherUpperMat);
      pillar.position.addVectors(pBot, pTop).multiplyScalar(0.5);
      pillar.quaternion.setFromUnitVectors(UP, pVec.clone().normalize());
      g.add(pillar);

      // Subtle glossy body-color edge accent outside the A-pillar
      const extTrim = new THREE.Mesh(box(0.012, pLen, 0.016), paintMat);
      extTrim.position.copy(pillar.position);
      extTrim.position.x += sx * 0.025;
      extTrim.quaternion.copy(pillar.quaternion);
      g.add(extTrim);

      // Low sculpted dark door card positioned BELOW the exterior mirror so nothing blocks the glass
      const doorX = sx < 0 ? ex - 0.54 : W * 0.49;
      put(box(0.064, 0.34, 1.08), leatherMat, doorX, dashY - 0.14, ez - 0.06);
      put(box(0.030, 0.022, 0.96), carbonMat, doorX - sx * 0.024, dashY - 0.03, ez - 0.08);
      put(box(0.044, 0.034, 1.06), leatherUpperMat, doorX, dashY + 0.012, ez - 0.08, -0.04);
      // Silver interior door release handle
      put(box(0.016, 0.020, 0.115), chromeMat, doorX - sx * 0.032, dashY - 0.06, ez - 0.12);

      // Exterior wing mirror — mounted completely OUTSIDE the slim left A-pillar & fully inside viewport!
      const mX = sx < 0 ? ex - 0.605 : W * 0.56;
      const mY = ey - 0.165;
      const mZ = ez - 0.64;
      const mYaw = sx < 0 ? 0.28 : -0.28;
      // Sleek black mounting arm bridging OUTSIDE from A-pillar base to mirror shell
      put(box(0.095, 0.024, 0.030), darkTrimMat, mX - sx * 0.075, mY - 0.038, mZ - 0.018, 0, 0, sx * 0.22);
      // Rounded aerodynamic painted mirror cap & dark inner bezel
      put(makeRoundedHousing(0.165, 0.110, 0.030, 0.036), darkTrimMat, mX, mY, mZ, 0, mYaw);
      put(makeRoundedHousing(0.174, 0.116, 0.034, 0.018), paintMat, mX, mY, mZ - 0.020, 0, mYaw);
      // Rounded live mirror glass facing driver
      put(
        makeNormalizedMirrorPlane(0.148, 0.092, 0.024),
        sx < 0 ? this.sideMirrorMat : this.mirrorFallbackMat,
        mX + (sx < 0 ? 0.006 : -0.006),
        mY,
        mZ + 0.028,
        0,
        mYaw
      );

      // Bucket seats behind driver eye
      const seatX = sx < 0 ? ex : -ex;
      put(box(0.44, 0.09, 0.46), seatMat, seatX, dashY - 0.24, ez + 0.14);
      put(box(0.42, 0.56, 0.09), seatMat, seatX, ey - 0.14, ez + 0.40, -0.18);
      put(box(0.16, 0.18, 0.08), darkTrimMat, seatX, ey + 0.16, ez + 0.46, -0.18);
    }

    // Sleek rounded floating interior rear-view mirror (tucked high & centered, clear of windshield & top-right HUD)
    const rMirX = ex + 0.14;
    const rMirY = ey + 0.215;
    const rMirZ = ez - 0.56;
    put(box(0.014, 0.095, 0.016), darkTrimMat, rMirX, ey + 0.285, ez - 0.55, -0.16);
    put(makeRoundedHousing(0.215, 0.056, 0.016, 0.018), darkTrimMat, rMirX, rMirY, rMirZ, 0, -0.06);
    put(makeNormalizedMirrorPlane(0.200, 0.044, 0.011), this.rearMirrorMat, rMirX - 0.002, rMirY, rMirZ + 0.018, 0, -0.06);

    // Steering column stalk tucked cleanly BEHIND the bulky center airbag boss
    put(
      new THREE.CylinderGeometry(0.026, 0.032, Math.max(0.18, wheelZ - (dashZ + 0.12)), 12).rotateX(Math.PI / 2 - 0.14),
      darkTrimMat,
      wheelX,
      wheelY - 0.064,
      (wheelZ + dashZ + 0.12) * 0.5
    );
    // Turn signal & wiper column stalks
    put(box(0.095, 0.010, 0.012), darkTrimMat, wheelX - 0.078, wheelY - 0.010, wheelZ - 0.040, 0, 0, 0.14);
    put(box(0.095, 0.010, 0.012), darkTrimMat, wheelX + 0.078, wheelY - 0.010, wheelZ - 0.040, 0, 0, -0.14);

    // ---- BULKY BLACK LEATHER SPORTS STEERING WHEEL ----
    const tilt = new THREE.Group();
    tilt.position.set(wheelX, wheelY, wheelZ);
    tilt.rotation.x = -0.18;
    g.add(tilt);
    this.rim = new THREE.Group();
    tilt.add(this.rim);

    const wRad = 0.122;
    // Thick, bulky sculpted matte-black leather rim
    put(new THREE.TorusGeometry(wRad, 0.0205, 16, 42), wheelLeatherMat, 0, 0, 0, 0, 0, 0, this.rim);
    // Subtle warm amber/orange inner contrast stitching ring along rim
    put(new THREE.TorusGeometry(wRad - 0.011, 0.0018, 8, 42), stitchMat, 0, 0, 0.015, 0, 0, 0, this.rim);
    // Thumb bolsters at 10-and-2 so wheel looks genuinely thick & sporty
    for (const bs of [-1, 1]) {
      const bolster = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.032, 6, 10), wheelLeatherMat);
      bolster.position.set(bs * wRad * 0.88, 0.043, 0.005);
      bolster.rotation.z = bs * 0.42;
      this.rim.add(bolster);
    }
    // Chunky sculpted flat-bottom lower grip
    put(box(0.112, 0.028, 0.036), wheelLeatherMat, 0, -wRad + 0.010, 0, 0, 0, 0, this.rim);

    // Bulky rounded matte-black center airbag boss (matching reference!)
    const bossGeo = makeRoundedHousing(0.102, 0.082, 0.034, 0.028);
    put(bossGeo, airbagMat, 0, -0.010, 0.010, 0, 0, 0, this.rim);
    // Subtle dark satin seam cushion ring on center horn pad
    const hornRing = put(makeRoundedHousing(0.088, 0.068, 0.029, 0.006), leatherMat, 0, -0.010, 0.027, 0, 0, 0, this.rim);
    hornRing.scale.set(0.96, 0.96, 1);

    // Wide sculpted matte-black horizontal spokes + crisp multifunction button pods
    const podMatL = new THREE.MeshBasicMaterial({ map: this.podTexL });
    const podMatR = new THREE.MeshBasicMaterial({ map: this.podTexR });
    for (const sx of [-1, 1]) {
      put(box(0.072, 0.045, 0.024), wheelLeatherMat, sx * 0.074, -0.011, 0.002, 0, 0, 0, this.rim);
      put(box(0.056, 0.037, 0.010), darkTrimMat, sx * 0.073, -0.011, 0.013, 0, 0, 0, this.rim);
      put(new THREE.PlaneGeometry(0.052, 0.034), sx < 0 ? podMatL : podMatR, sx * 0.073, -0.011, 0.019, 0, 0, 0, this.rim);
    }

    // Thick brushed-silver / satin-chrome lower U-shaped twin spoke trim (matching reference!)
    const spokeL = new THREE.Mesh(box(0.017, 0.080, 0.022), chromeMat);
    spokeL.position.set(-0.035, -wRad * 0.56, 0.006);
    spokeL.rotation.z = -0.32;
    this.rim.add(spokeL);
    const spokeR = new THREE.Mesh(box(0.017, 0.080, 0.022), chromeMat);
    spokeR.position.set(0.035, -wRad * 0.56, 0.006);
    spokeR.rotation.z = 0.32;
    this.rim.add(spokeR);
    // Dark inner recess between twin lower spokes + brushed-chrome bottom clasp
    put(box(0.044, 0.040, 0.018), wheelLeatherMat, 0, -wRad * 0.68, 0.002, 0, 0, 0, this.rim);
    put(box(0.056, 0.018, 0.026), chromeMat, 0, -wRad + 0.016, 0.006, 0, 0, 0, this.rim);

    // ---- SCULPTED HANDS + DARK LEATHER JACKET CUFFS ----
    this.hands = [];
    this.arms = [];
    const gripPts = [
      [-wRad * 0.96, 0.016, -1],
      [wRad * 0.96, 0.016, 1],
    ];
    for (const [hx, hy, side] of gripPts) {
      const h = new THREE.Group();
      h.position.set(hx, hy, 0.014);
      this.rim.add(h);
      // Natural palm hugging the thick rim
      const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.044, 6, 12), skinMat);
      palm.rotation.z = side * 0.22;
      palm.scale.set(0.92, 1.0, 0.88);
      h.add(palm);
      // Wrapped fingers
      for (let fi = -1.5; fi <= 1.5; fi += 1) {
        const fg = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.030, 4, 8), skinMat);
        fg.position.set(-side * 0.020, fi * 0.0145, -0.022);
        fg.rotation.x = 1.25;
        h.add(fg);
      }
      // Thumb gripping forward over upper rim
      const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.010, 0.034, 4, 8), skinMat);
      th.position.set(-side * 0.020, 0.032, 0.026);
      th.rotation.set(0.28, 0, side * 0.56);
      h.add(th);

      this.hands.push(h);

      // Tapered black leather jacket sleeve/forearm entering naturally from lower corners
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 1, 6, 12), jacketMat);
      g.add(arm);
      this.arms.push(arm);
    }

    // Wider natural shoulder-to-elbow anchors
    this.elbow = [
      new THREE.Vector3(wheelX - 0.28, wheelY - 0.22, ez + 0.14),
      new THREE.Vector3(wheelX + 0.28, wheelY - 0.22, ez + 0.14),
    ];

    // Live mirror camera anchors pointing rearward along car local +Z
    this.rearCamAnchor = new THREE.Vector3(0, ey + 0.16, ez - 0.55);
    this.sideCamAnchor = new THREE.Vector3(ex - 0.78, ey - 0.10, ez - 0.56);

    this.sleeveMat = jacketMat;
    this.accentHex = '#' + theme.accent.toString(16).padStart(6, '0');
    this.clusterMode = ck.cluster || 'digital';
  }

  updateMirrors(renderer, scene, vehicleRoot) {
    if (!this.group.visible) return;
    vehicleRoot.updateWorldMatrix(true, false);
    vehicleRoot.getWorldQuaternion(_mq);

    this.rearCam.position.copy(this.rearCamAnchor);
    vehicleRoot.localToWorld(this.rearCam.position);
    _mDir.set(0, -0.08, 28).applyQuaternion(_mq);
    this.rearCam.lookAt(
      this.rearCam.position.x + _mDir.x,
      this.rearCam.position.y + _mDir.y,
      this.rearCam.position.z + _mDir.z
    );

    this.sideCam.position.copy(this.sideCamAnchor);
    vehicleRoot.localToWorld(this.sideCam.position);
    _mDir.set(-1.35, -0.10, 24).applyQuaternion(_mq);
    this.sideCam.lookAt(
      this.sideCam.position.x + _mDir.x,
      this.sideCam.position.y + _mDir.y,
      this.sideCam.position.z + _mDir.z
    );

    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    const prevVis = vehicleRoot.visible;
    vehicleRoot.visible = false;
    renderer.autoClear = true;

    renderer.setRenderTarget(this.rearRT);
    renderer.clear();
    renderer.render(scene, this.rearCam);

    renderer.setRenderTarget(this.sideRT);
    renderer.clear();
    renderer.render(scene, this.sideCam);

    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
    vehicleRoot.visible = prevVis;
  }

  update(dt, phys) {
    if (!this.group.visible) return;
    this.blinkClock += dt;
    this.rim.rotation.z = -phys.steer * 1.45;
    this.hands.forEach((h, i) => {
      h.getWorldPosition(_v);
      this.group.worldToLocal(_v);
      _d.subVectors(this.elbow[i], _v);
      const L = Math.max(0.16, _d.length());
      const a = this.arms[i];
      a.position.addVectors(_v, this.elbow[i]).multiplyScalar(0.5);
      a.scale.y = L / 1.064;
      a.quaternion.setFromUnitVectors(UP, _d.divideScalar(L));
    });

    // Animate console gear knob angle smoothly based on gear
    if (this.shifterPivot && phys.tx) {
      const targetAngle = phys.tx.gear < 0 ? -0.22 : phys.tx.gear === 0 ? -0.04 : 0.16;
      this.shifterAngle += (targetAngle - this.shifterAngle) * Math.min(1, dt * 10);
      this.shifterPivot.rotation.x = this.shifterAngle;
    }

    // Animate 3D windshield wipers smoothly when enabled
    if (this.wipers.length) {
      if (this.wipersOn) {
        this.wiperPhase = (this.wiperPhase + dt * 2.5) % (Math.PI * 2);
        const sweep = (1 - Math.cos(this.wiperPhase)) * 0.5;
        for (const wp of this.wipers) wp.rotation.z = 0.04 + sweep * 1.28;
      } else {
        for (const wp of this.wipers) {
          wp.rotation.z += (0.04 - wp.rotation.z) * Math.min(1, dt * 8);
        }
      }
    }

    this.t += dt;
    if (this.t > 1 / 30) {
      this.t = 0;
      this.draw(phys);
    }
  }

  draw(phys) {
    const g = this.cx;
    const tx = phys.tx;
    const s = phys.s;
    const maxRpm = Math.max(8000, Math.ceil((s.redline + 600) / 1000) * 1000);
    const maxKmh = Math.max(240, Math.round((s.vmax * 3.8) / 20) * 20);
    const kmh = Math.round(Math.abs(phys.speed) * 3.6);
    const distKm = Math.max(0, (phys.distance || 0) / 1000);

    // Deep OLED dark digital cockpit background
    const bg = g.createLinearGradient(0, 0, 768, 256);
    bg.addColorStop(0, '#040914');
    bg.addColorStop(0.5, '#071226');
    bg.addColorStop(1, '#040914');
    g.fillStyle = bg;
    g.fillRect(0, 0, 768, 256);

    // Subtle horizontal top/bottom tech accent hairlines
    g.strokeStyle = 'rgba(0, 195, 255, 0.35)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(28, 24); g.lineTo(740, 24);
    g.moveTo(28, 232); g.lineTo(740, 232);
    g.stroke();

    // Central glowing cyan speedometer ring (framed cleanly above steering boss)
    const cx = 384;
    const cy = 104;
    const R = 74;
    const a0 = Math.PI * 0.78;
    const aSpan = Math.PI * 1.44;
    const spdNorm = Math.min(1, kmh / maxKmh);
    const rpmNorm = Math.min(1, Math.max(0, tx.rpm / maxRpm));

    // Outer ambient ring glow
    g.strokeStyle = 'rgba(0, 165, 255, 0.20)';
    g.lineWidth = 14;
    g.beginPath(); g.arc(cx, cy, R, a0, a0 + aSpan); g.stroke();

    // Active speed arc (cyan -> electric blue -> red near top speed)
    const arcGrad = g.createLinearGradient(cx - R, cy, cx + R, cy);
    arcGrad.addColorStop(0, '#00b7ff');
    arcGrad.addColorStop(0.75, '#00e5ff');
    arcGrad.addColorStop(1, '#ff5252');
    g.strokeStyle = arcGrad;
    g.lineWidth = 8;
    g.beginPath(); g.arc(cx, cy, R, a0, a0 + aSpan * Math.max(0.02, spdNorm)); g.stroke();

    // Subtle tick marks around ring
    for (let i = 0; i <= 12; i++) {
      const a = a0 + (i / 12) * aSpan;
      g.strokeStyle = i >= 10 ? '#ff6b6b' : 'rgba(180,220,255,0.6)';
      g.lineWidth = i % 2 === 0 ? 3 : 1.5;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (R - 15), cy + Math.sin(a) * (R - 15));
      g.lineTo(cx + Math.cos(a) * (R - 8), cy + Math.sin(a) * (R - 8));
      g.stroke();
    }

    // Center digital KM/H readout
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '800 54px Oxanium, system-ui, Arial, sans-serif';
    g.fillText(String(kmh), cx, cy - 6);
    g.fillStyle = '#7ec8ff';
    g.font = '700 13px system-ui, Arial, sans-serif';
    g.fillText('KM/H', cx, cy + 24);

    // Gear badge inside lower center ring
    const gearText = tx.gearLock === 'P' ? 'P' : tx.gear < 0 ? 'R' : tx.gear === 0 ? 'N' : (tx.mode === 'manual' ? 'M' : 'D') + tx.gear;
    g.fillStyle = tx.reject > 0 ? '#ff3b3b' : tx.mode === 'manual' ? '#22c55e' : '#00d2ff';
    roundRectPath(g, cx - 26, cy + 40, 52, 22, 6);
    g.fill();
    g.fillStyle = '#041018';
    g.font = '900 15px system-ui, Arial, sans-serif';
    g.fillText(gearText, cx, cy + 51);

    // Left panel: RPM bar + live light/hazard telltales (tucked inside left rim)
    g.textAlign = 'left';
    g.fillStyle = '#79a8d8';
    g.font = '700 12px system-ui, Arial, sans-serif';
    g.fillText('RPM', 112, 56);
    g.fillStyle = '#eaf4ff';
    g.font = '800 24px system-ui, Arial, sans-serif';
    g.fillText(String(Math.round(tx.rpm)), 112, 82);

    g.fillStyle = 'rgba(255,255,255,0.12)';
    roundRectPath(g, 112, 102, 152, 10, 5);
    g.fill();
    g.fillStyle = rpmNorm > 0.85 ? '#ff3b52' : '#00e5ff';
    roundRectPath(g, 112, 102, Math.max(8, 152 * rpmNorm), 10, 5);
    g.fill();

    // Live dashboard telltales (Low beam / High beam / Hazard blink)
    const hazOn = this.hazards && Math.sin(this.blinkClock * 9) > 0;
    const drawLamp = (lx, ly, active, color, label) => {
      g.fillStyle = active ? color : 'rgba(130, 155, 190, 0.28)';
      roundRectPath(g, lx, ly, 46, 22, 6);
      g.fill();
      g.fillStyle = active ? '#040a12' : '#6c809c';
      g.font = '800 10px system-ui, Arial, sans-serif';
      g.textAlign = 'center';
      g.fillText(label, lx + 23, ly + 11);
    };
    drawLamp(112, 128, this.lowBeam || this.highBeam, '#22ef7c', 'LOW');
    drawLamp(164, 128, this.highBeam, '#38bdf8', 'HIGH');
    drawLamp(216, 128, hazOn, '#fbbf24', 'HAZ');

    // Right panel: Trip distance, Transmission mode & wipers (tucked inside right rim)
    g.textAlign = 'right';
    g.fillStyle = '#79a8d8';
    g.font = '700 12px system-ui, Arial, sans-serif';
    g.fillText('TRIP', 656, 56);
    g.fillStyle = '#eaf4ff';
    g.font = '800 22px system-ui, Arial, sans-serif';
    g.fillText(distKm.toFixed(2) + ' km', 656, 82);

    g.fillStyle = '#79a8d8';
    g.font = '700 12px system-ui, Arial, sans-serif';
    g.fillText('MODE', 656, 114);
    g.fillStyle = tx.mode === 'manual' ? '#22ef7c' : '#00e5ff';
    g.font = '800 20px system-ui, Arial, sans-serif';
    g.fillText(tx.mode === 'manual' ? 'MANUAL' : 'AUTO', 656, 138);

    g.fillStyle = this.wipersOn ? '#22d3ee' : '#79a8d8';
    g.font = '700 11px system-ui, Arial, sans-serif';
    g.fillText(this.wipersOn ? 'WIPERS: ON' : 'WIPERS: OFF', 656, 162);

    this.tex.needsUpdate = true;
  }
}
