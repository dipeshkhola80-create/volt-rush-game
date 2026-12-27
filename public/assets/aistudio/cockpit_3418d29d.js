import * as THREE from 'three';
import { getCarById, getInteriorColor } from './catalog.js';

// First-person interior builder with per-car cockpit styling:
// sculpted dash cowl, leather/carbon PBR trim, center console & screen, bucket seats,
// 4 steering wheel designs (round, flat-bottom, gt3, yoke), animated hands/forearms,
// and 5 distinct live instrument cluster themes (analog, digital, hybrid, race-hud, chrono).
export const EYE = new THREE.Vector3(-0.36, 1.13, 0.34);

const _v = new THREE.Vector3();
const _d = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Cockpit {
  constructor(env, car = null, interiorId = null) {
    this.env = env;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.cv = document.createElement('canvas');
    this.cv.width = 512;
    this.cv.height = 256;
    this.cx = this.cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.t = 0;
    this.car = getCarById(car?.id || 'volt-pulse-s');
    this.interiorId = interiorId || this.car.body.defaultInterior;
    this.eye = new THREE.Vector3(...this.car.cockpit.eye);
    this.elbow = [new THREE.Vector3(-0.62, 0.72, 0.55), new THREE.Vector3(-0.12, 0.72, 0.55)];
    this.build(this.car, this.interiorId);
  }

  getEye() {
    return this.eye;
  }

  setCar(car, interiorId = null) {
    this.car = car || this.car;
    this.interiorId = interiorId || this.car.body.defaultInterior;
    this.build(this.car, this.interiorId);
  }

  disposeInterior() {
    while (this.group.children.length) {
      const ch = this.group.children.pop();
      ch.traverse(o => {
        if (o.isMesh) {
          if (o.geometry) o.geometry.dispose();
          if (o.material && o.material.map !== this.tex) o.material.dispose();
        }
      });
    }
  }

  build(car, interiorId) {
    this.disposeInterior();
    const g = this.group;
    const ck = car.cockpit;
    const theme = getInteriorColor(interiorId);
    const ex = ck.eye[0];
    const ey = ck.eye[1];
    const ez = ck.eye[2];
    this.eye.set(ex, ey, ez);

    const dashOff = ck.dashOff || [0, -0.34, -0.84];
    const wheelOff = ck.wheelOff || [0, -0.25, -0.62];
    const dashY = ey + dashOff[1];
    const dashZ = ez + dashOff[2];
    const wheelX = ex + wheelOff[0];
    const wheelY = ey + wheelOff[1];
    const wheelZ = ez + wheelOff[2];
    const wsZ = ez + (ck.windshieldZ ?? -0.76);
    const headerY = ey + (ck.headerY ?? 0.32);

    this.elbow = [
      new THREE.Vector3(wheelX - 0.24, wheelY - 0.16, ez + 0.08),
      new THREE.Vector3(wheelX + 0.24, wheelY - 0.16, ez + 0.08),
    ];

    const dashMat = new THREE.MeshStandardMaterial({ color: theme.dash, roughness: 0.72, metalness: 0.12 });
    const seatMat = new THREE.MeshStandardMaterial({ color: theme.seat, roughness: 0.68, metalness: 0.08 });
    const trimMat = new THREE.MeshStandardMaterial({ color: theme.trim, roughness: 0.34, metalness: 0.68, envMap: this.env });
    const accentMat = new THREE.MeshStandardMaterial({ color: theme.accent, emissive: theme.accent, emissiveIntensity: 0.65, roughness: 0.25 });
    const screenMat = new THREE.MeshStandardMaterial({ color: 0x0b1220, emissive: theme.accent, emissiveIntensity: 0.14, roughness: 0.18, metalness: 0.65, envMap: this.env });
    const mirrorMat = new THREE.MeshStandardMaterial({ color: 0xaab4c4, roughness: 0.05, metalness: 1, envMap: this.env });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc89a7a, roughness: 0.7 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x1b2030, roughness: 0.88 });

    const put = (geo, m, x, y, z, rx = 0, ry = 0, parent = g) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      o.rotation.set(rx, ry, 0);
      parent.add(o);
      return o;
    };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

    const W = car.body.W;
    const halfDashW = W * 0.48;

    // Low-profile sculpted dashboard + sleek recessed ambient trim
    put(box(W * 0.96, 0.125, 0.34), dashMat, 0, dashY - 0.02, dashZ);
    put(box(W * 0.92, 0.013, 0.038), accentMat, 0, dashY + 0.02, dashZ + 0.16);
    // Lower knee bolster so nothing floats below the dashboard
    put(box(W * 0.92, 0.24, 0.18), dashMat, 0, dashY - 0.185, dashZ + 0.06);
    const isOpenWheel = (ck.wheelStyle === 'yoke' || ck.wheelStyle === 'gt3');
    const clusterY = isOpenWheel ? dashY + 0.162 : dashY + 0.198;
    const browY = isOpenWheel ? dashY + 0.242 : dashY + 0.272;
    // Slim instrument binnacle brow tucked cleanly above raised cluster
    put(box(0.44, 0.024, 0.19), dashMat, wheelX, browY, dashZ + 0.09);

    // Center console, low shifter, and compact angled infotainment display (clear of accent trim!)
    put(box(0.24, 0.24, 0.86), dashMat, 0, dashY - 0.175, dashZ + 0.50);
    put(box(0.18, 0.022, 0.64), trimMat, 0, dashY - 0.05, dashZ + 0.48);
    put(box(0.045, 0.09, 0.045), trimMat, 0, dashY + 0.0, dashZ + 0.42);
    const infX = Math.max(0.10, wheelX + 0.42);
    put(box(0.21, 0.10, 0.018), trimMat, infX, dashY + 0.108, dashZ + 0.188, -0.10, -0.22);
    put(box(0.19, 0.084, 0.010), screenMat, infX - 0.003, dashY + 0.108, dashZ + 0.198, -0.10, -0.22);

    // High, slim windshield header visor (never eats top quarter of the road view!)
    put(box(W * 0.92, 0.030, 0.32), dashMat, 0, headerY + 0.015, ez - 0.48);

    // Ultra-slim wide A-pillars mathematically connecting wide dash corners to roof header
    const pillarTopZ = ez - 0.38;
    const pillarBotZ = wsZ;
    for (const sx of [-1, 1]) {
      const pBot = new THREE.Vector3(sx * halfDashW, dashY + 0.02, pillarBotZ);
      const pTop = new THREE.Vector3(sx * (W * 0.43), headerY + 0.01, pillarTopZ);
      const pVec = new THREE.Vector3().subVectors(pTop, pBot);
      const pLen = Math.max(0.25, pVec.length());
      const pillar = new THREE.Mesh(box(0.034, pLen, 0.040), dashMat);
      pillar.position.addVectors(pBot, pTop).multiplyScalar(0.5);
      pillar.quaternion.setFromUnitVectors(UP, pVec.normalize());
      g.add(pillar);

      // Door cards & accent strip positioned below sightline
      put(box(0.06, 0.34, 1.05), dashMat, sx * (W * 0.50), dashY - 0.04, ez - 0.06);
      put(box(0.028, 0.016, 0.88), accentMat, sx * (W * 0.47), dashY + 0.06, ez - 0.08);

      // Slim side mirrors tucked wide outside the A-pillars
      put(box(0.13, 0.065, 0.058), trimMat, sx * (W * 0.57), dashY + 0.085, pillarBotZ + 0.08);
      put(box(0.11, 0.050, 0.012), mirrorMat, sx * (W * 0.57), dashY + 0.085, pillarBotZ + 0.115);

      // Bucket seat base & backrest behind driver eye
      const seatX = sx < 0 ? ex : -ex;
      put(box(0.44, 0.09, 0.46), seatMat, seatX, dashY - 0.24, ez + 0.14);
      put(box(0.42, 0.56, 0.09), seatMat, seatX, ey - 0.14, ez + 0.40, -0.18);
      put(box(0.16, 0.18, 0.08), trimMat, seatX, ey + 0.16, ez + 0.46, -0.18);
    }

    // Rear-view mirror mounted neatly underneath the upper windshield header
    const mirY = headerY - 0.068;
    const mirZ = ez - 0.55;
    put(box(0.016, 0.040, 0.016), trimMat, 0.04, headerY - 0.036, ez - 0.54, -0.20);
    put(box(0.185, 0.044, 0.026), trimMat, 0.04, mirY, mirZ);
    put(box(0.160, 0.032, 0.008), mirrorMat, 0.04, mirY, mirZ + 0.015);

    // Live instrument cluster screen — clearly readable above the wheel hub & upper rim!
    put(
      new THREE.PlaneGeometry(0.38, 0.128),
      new THREE.MeshBasicMaterial({ map: this.tex }),
      wheelX,
      clusterY,
      dashZ + 0.182,
      -0.08
    );

    // Steering column + wheel style (round | flat-bottom | gt3 | yoke) — 100% visible, clear of cluster!
    put(
      new THREE.CylinderGeometry(0.028, 0.034, Math.max(0.16, wheelZ - (dashZ + 0.08)), 10).rotateX(Math.PI / 2 - 0.22),
      dashMat,
      wheelX,
      wheelY - 0.025,
      (wheelZ + dashZ + 0.08) * 0.5
    );
    const tilt = new THREE.Group();
    tilt.position.set(wheelX, wheelY, wheelZ);
    tilt.rotation.x = -0.24;
    g.add(tilt);
    this.rim = new THREE.Group();
    tilt.add(this.rim);

    const ws = ck.wheelStyle || 'round';
    const wRad = ws === 'yoke' || ws === 'gt3' ? 0.132 : 0.138;
    if (ws === 'yoke') {
      put(box(0.27, 0.028, 0.024), dashMat, 0, -0.028, 0, 0, 0, this.rim);
      put(box(0.036, 0.132, 0.028), seatMat, -0.132, -0.02, 0.01, 0, 0, this.rim);
      put(box(0.036, 0.132, 0.028), seatMat, 0.132, -0.02, 0.01, 0, 0, this.rim);
      put(box(0.20, 0.022, 0.024), trimMat, 0, -0.082, 0, 0, 0, this.rim);
      put(box(0.085, 0.036, 0.022), accentMat, 0, -0.010, 0.018, 0, 0, this.rim);
    } else if (ws === 'gt3') {
      put(box(0.255, 0.028, 0.026), dashMat, 0, 0.062, 0, 0, 0, this.rim);
      put(box(0.255, 0.028, 0.026), dashMat, 0, -0.072, 0, 0, 0, this.rim);
      put(box(0.036, 0.155, 0.030), seatMat, -0.125, -0.005, 0, 0, 0, this.rim);
      put(box(0.036, 0.155, 0.030), seatMat, 0.125, -0.005, 0, 0, 0, this.rim);
      put(box(0.125, 0.062, 0.026), trimMat, 0, -0.015, 0.01, 0, 0, this.rim);
      put(box(0.070, 0.016, 0.018), accentMat, 0, 0.012, 0.024, 0, 0, this.rim);
    } else {
      put(new THREE.TorusGeometry(wRad, 0.018, 9, 28), dashMat, 0, 0, 0, 0, 0, this.rim);
      if (ws === 'flat-bottom') {
        put(box(0.135, 0.030, 0.030), trimMat, 0, -wRad + 0.010, 0, 0, 0, this.rim);
      }
      put(new THREE.CylinderGeometry(0.042, 0.042, 0.040, 14).rotateX(Math.PI / 2), trimMat, 0, -0.012, 0, 0, 0, this.rim);
      put(box(wRad * 0.9, 0.024, 0.022), dashMat, -wRad * 0.5, -0.012, 0, 0, 0, this.rim);
      put(box(wRad * 0.9, 0.024, 0.022), dashMat, wRad * 0.5, -0.012, 0, 0, 0, this.rim);
      put(box(0.028, wRad * 0.72, 0.022), dashMat, 0, -wRad * 0.46, 0, 0, 0, this.rim);
      put(box(0.018, 0.026, 0.026), accentMat, 0, wRad, 0, 0, 0, this.rim); // 12 o'clock marker
    }

    // Animated hands + forearms
    this.hands = [];
    this.arms = [];
    const gripPts = ws === 'yoke' || ws === 'gt3'
      ? [[-0.125, -0.008], [0.125, -0.008]]
      : [[Math.cos(Math.PI - 0.14) * wRad, Math.sin(Math.PI - 0.14) * wRad], [Math.cos(0.14) * wRad, Math.sin(0.14) * wRad]];
    for (const [hx, hy] of gripPts) {
      const h = new THREE.Group();
      h.position.set(hx, hy, 0.014);
      this.rim.add(h);
      const fist = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7), skinMat);
      fist.scale.set(0.042, 0.035, 0.046);
      h.add(fist);
      const th = new THREE.Mesh(new THREE.SphereGeometry(1, 7, 5), skinMat);
      th.scale.set(0.015, 0.024, 0.017);
      th.position.set(0, 0.034, 0.016);
      h.add(th);
      this.hands.push(h);

      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.027, 1, 4, 8), sleeveMat);
      g.add(arm);
      this.arms.push(arm);
    }
    this.accentHex = '#' + theme.accent.toString(16).padStart(6, '0');
    this.clusterMode = ck.cluster || 'digital';
  }

  update(dt, phys) {
    if (!this.group.visible) return;
    this.rim.rotation.z = -phys.steer * 1.45;
    this.hands.forEach((h, i) => {
      h.getWorldPosition(_v);
      this.group.worldToLocal(_v);
      _d.subVectors(this.elbow[i], _v);
      const L = Math.max(0.15, _d.length());
      const a = this.arms[i];
      a.position.addVectors(_v, this.elbow[i]).multiplyScalar(0.5);
      a.scale.y = L / 1.064;
      a.quaternion.setFromUnitVectors(UP, _d.divideScalar(L));
    });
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
    const kmh = Math.round(Math.abs(phys.speed) * 3.6);
    const ac = this.accentHex || '#00e5ff';

    g.fillStyle = this.clusterMode === 'race-hud' ? '#050806' : '#05080f';
    g.fillRect(0, 0, 512, 256);

    const drawDial = (cx, cy, R, value, maxVal, label, color, redFrom = null) => {
      const ang = v => Math.PI * 0.75 + Math.min(1, v / maxVal) * Math.PI * 1.5;
      g.beginPath(); g.arc(cx, cy, R, ang(0), ang(maxVal)); g.strokeStyle = '#1d2538'; g.lineWidth = 13; g.stroke();
      g.beginPath(); g.arc(cx, cy, R, ang(0), ang(value)); g.strokeStyle = color; g.lineWidth = 13; g.stroke();
      if (redFrom != null) {
        g.beginPath(); g.arc(cx, cy, R + 12, ang(redFrom), ang(maxVal)); g.strokeStyle = '#ff2a3d'; g.lineWidth = 4; g.stroke();
      }
      const a = ang(value);
      g.strokeStyle = '#fff'; g.lineWidth = 3.5; g.beginPath();
      g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * (R - 10), cy + Math.sin(a) * (R - 10)); g.stroke();
      g.fillStyle = '#9fb0d8'; g.font = '700 16px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(label, cx, cy + R * 0.56);
    };

    if (this.clusterMode === 'analog') {
      drawDial(140, 140, 92, tx.rpm, maxRpm, 'RPM ×1000', tx.rpm > s.redline - 500 ? '#ff4b3a' : ac, s.redline);
      drawDial(372, 140, 92, kmh, Math.max(280, Math.round(s.vmax * 3.8)), 'km/h', ac);
      g.fillStyle = '#fff'; g.font = '800 54px system-ui'; g.textAlign = 'center'; g.fillText(tx.label, 256, 142);
      g.fillStyle = '#9fb0d8'; g.font = '700 16px system-ui'; g.fillText(kmh + ' km/h', 256, 224);
    } else if (this.clusterMode === 'race-hud') {
      // Horizontal shift-light bar + huge gear/speed
      const bars = 18;
      const lit = Math.round((tx.rpm / maxRpm) * bars);
      for (let i = 0; i < bars; i++) {
        g.fillStyle = i < lit ? (i > 14 ? '#ff2a3d' : i > 10 ? '#ffbe0b' : ac) : '#182028';
        g.fillRect(28 + i * 25.5, 24, 20, 22);
      }
      g.fillStyle = tx.reject > 0 ? '#ff4b3a' : ac;
      g.font = '900 120px system-ui'; g.textAlign = 'left'; g.fillText(tx.label, 38, 165);
      g.fillStyle = '#fff'; g.font = 'italic 900 104px system-ui'; g.textAlign = 'right'; g.fillText(kmh, 480, 160);
      g.fillStyle = ac; g.font = '700 22px system-ui'; g.fillText('KM/H · ' + Math.round(tx.rpm) + ' RPM', 480, 218);
    } else if (this.clusterMode === 'chrono') {
      drawDial(256, 134, 98, tx.rpm, maxRpm, tx.mode === 'manual' ? 'MANUAL' : 'AUTO', tx.rpm > s.redline - 500 ? '#ff4b3a' : ac, s.redline);
      g.fillStyle = '#fff'; g.font = '800 58px system-ui'; g.textAlign = 'center'; g.fillText(kmh, 256, 118);
      g.fillStyle = ac; g.font = '700 18px system-ui'; g.fillText('km/h', 256, 152);
      g.fillStyle = '#fff'; g.font = '800 50px system-ui'; g.textAlign = 'left'; g.fillText(tx.label, 38, 136);
      g.fillStyle = '#9fb0d8'; g.font = '700 18px system-ui'; g.textAlign = 'right'; g.fillText(this.car.name.toUpperCase(), 476, 136);
    } else if (this.clusterMode === 'hybrid') {
      drawDial(142, 140, 96, tx.rpm, maxRpm, tx.mode === 'manual' ? 'MANUAL' : 'AUTO', tx.rpm > s.redline - 500 ? '#ff4b3a' : ac, s.redline);
      g.fillStyle = '#fff'; g.font = '800 66px system-ui'; g.textAlign = 'center'; g.fillText(tx.label, 142, 132);
      g.fillStyle = '#fff'; g.font = 'italic 800 94px system-ui'; g.textAlign = 'right'; g.fillText(kmh, 480, 116);
      g.fillStyle = ac; g.font = '700 22px system-ui'; g.fillText('km/h', 480, 162);
      g.fillStyle = tx.limiter ? '#ff2a3d' : '#9fb0d8'; g.font = '600 20px system-ui'; g.fillText(tx.limiter ? 'LIMITER' : Math.round(tx.rpm / 10) * 10 + ' rpm', 480, 206);
    } else {
      // digital
      const ang = r => Math.PI * 0.75 + Math.min(1, r / maxRpm) * Math.PI * 1.5;
      g.beginPath(); g.arc(140, 140, 98, ang(0), ang(maxRpm)); g.strokeStyle = '#1d2538'; g.lineWidth = 14; g.stroke();
      g.beginPath(); g.arc(140, 140, 98, ang(0), ang(tx.rpm)); g.strokeStyle = tx.rpm > s.redline - 500 ? '#ff4b3a' : ac; g.lineWidth = 14; g.stroke();
      g.beginPath(); g.arc(140, 140, 114, ang(s.redline), ang(maxRpm)); g.strokeStyle = '#ff2a3d'; g.lineWidth = 4; g.stroke();
      g.fillStyle = tx.reject > 0 ? '#ff4b3a' : '#fff'; g.font = '800 72px system-ui'; g.textAlign = 'center'; g.fillText(tx.label, 140, 142);
      g.fillStyle = tx.mode === 'manual' ? '#7a9bff' : '#6df0a8'; g.font = '700 16px system-ui'; g.fillText(tx.mode === 'manual' ? 'MANUAL' : 'AUTO', 140, 192);
      g.fillStyle = '#fff'; g.font = 'italic 800 94px system-ui'; g.textAlign = 'right'; g.fillText(kmh, 480, 112);
      g.fillStyle = ac; g.font = '700 22px system-ui'; g.fillText('km/h', 480, 162);
      g.fillStyle = tx.limiter ? '#ff2a3d' : '#9fb0d8'; g.font = '600 20px system-ui'; g.fillText(tx.limiter ? 'LIMITER' : Math.round(tx.rpm / 10) * 10 + ' rpm', 480, 206);
    }

    this.tex.needsUpdate = true;
  }
}
