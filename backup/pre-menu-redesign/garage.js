// Dedicated 3D Showroom Garage scene rendered using the existing Game WebGLRenderer (single WebGL context).
// Features turntable platform, radial studio floor, warm/cool lighting rig, overhead softbox panels,
// smooth exponential damping camera presets (Front / Side / Rear / Interior), and drag/touch/wheel orbit.
import * as THREE from 'three';
import { getCarById } from './catalog.js';
import { Vehicle } from './vehicle.js';

const PRESETS = {
  hero: { yaw: 0.58, pitch: 0.24, dist: 6.4, target: [0, 0.72, 0.0], fov: 44, interior: false },
  front: { yaw: 0.0, pitch: 0.14, dist: 5.7, target: [0, 0.65, -0.35], fov: 42, interior: false },
  side: { yaw: Math.PI / 2, pitch: 0.12, dist: 6.8, target: [0, 0.66, 0.0], fov: 40, interior: false },
  rear: { yaw: Math.PI - 0.18, pitch: 0.18, dist: 5.8, target: [0, 0.68, 0.35], fov: 42, interior: false },
  interior: { yaw: 0, pitch: 0, dist: 1, target: [0, 0.9, -1], fov: 68, interior: true },
};

function makeFloorTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(256, 256, 20, 256, 256, 256);
  grad.addColorStop(0, '#1e2736');
  grad.addColorStop(0.55, '#121824');
  grad.addColorStop(1, '#090d14');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);

  // Subtle architectural grid
  g.strokeStyle = 'rgba(0, 229, 255, 0.07)';
  g.lineWidth = 1;
  for (let i = 0; i <= 512; i += 32) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  return t;
}

const _desiredPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _eyeWorld = new THREE.Vector3();
const _lookWorld = new THREE.Vector3();

export class GarageShowroom {
  constructor(env) {
    this.env = env;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090e18);
    this.scene.fog = new THREE.Fog(0x090e18, 12, 34);
    if (env) this.scene.environment = env;

    this.camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 80);

    // 3-point warm/cool studio lighting + overhead softbox emissive panels
    const hemi = new THREE.HemisphereLight(0xb8d0ff, 0x222938, 1.35);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffe9d0, 1.85);
    key.position.set(5.5, 9, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = key.shadow.camera.bottom = -5;
    key.shadow.camera.right = key.shadow.camera.top = 5;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 24;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x45d7ff, 1.5);
    rim.position.set(-6, 5, -7);
    this.scene.add(rim);

    const fill = new THREE.PointLight(0xd9e8ff, 10, 18, 1.4);
    fill.position.set(-5, 3.2, 4.5);
    this.scene.add(fill);

    // Studio floor & circular turntable (matte dark so the car paint gleams as the hero!)
    const floorTex = makeFloorTexture();
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(28, 48),
      new THREE.MeshStandardMaterial({ map: floorTex, color: 0xffffff, roughness: 0.78, metalness: 0.08 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.09;
    floor.receiveShadow = true;
    this.scene.add(floor);

    this.turntable = new THREE.Group();
    this.scene.add(this.turntable);

    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(3.45, 3.62, 0.10, 48),
      new THREE.MeshStandardMaterial({ color: 0x111722, roughness: 0.62, metalness: 0.22, envMap: env })
    );
    deck.position.y = -0.05;
    deck.receiveShadow = true;
    this.turntable.add(deck);

    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.52, 0.025, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0x00d9ff })
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.005;
    this.turntable.add(glowRing);

    // Architectural back bay wall ring + overhead LED softboxes (gives crisp reflections on car paint)
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 16, 8.5, 40, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x0d1320, roughness: 0.82, metalness: 0.18, side: THREE.BackSide })
    );
    wall.position.y = 4.1;
    this.scene.add(wall);

    const softMat = new THREE.MeshBasicMaterial({ color: 0xeef6ff });
    for (const sx of [-2.4, 0, 2.4]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 6.2), softMat);
      strip.position.set(sx, 4.6, 0);
      this.scene.add(strip);
    }
    const accentStrip = new THREE.Mesh(
      new THREE.BoxGeometry(9.0, 0.09, 0.12),
      new THREE.MeshBasicMaterial({ color: 0x00d9ff })
    );
    accentStrip.position.set(0, 1.8, -11.5);
    this.scene.add(accentStrip);

    // Live showroom car
    this.car = getCarById('volt-pulse-s');
    this.vehicle = new Vehicle(this.car, env);
    this.turntable.add(this.vehicle.root);

    // Camera orbit state
    this.preset = 'hero';
    this.yaw = PRESETS.hero.yaw;
    this.pitch = PRESETS.hero.pitch;
    this.dist = PRESETS.hero.dist;
    this.fov = PRESETS.hero.fov;
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
    this.targetDist = this.dist;
    this.targetFov = this.fov;
    this.curLook = new THREE.Vector3(...PRESETS.hero.target);
    this.targetLook = new THREE.Vector3(...PRESETS.hero.target);
    this.autoSpin = true;
    this.inInterior = false;
    this.dragging = false;
    this.lastPtr = { x: 0, y: 0 };
    this.pinchDist = 0;
  }

  setCar(carOrId, custom = null) {
    this.car = typeof carOrId === 'string' ? getCarById(carOrId) : carOrId;
    this.vehicle.setCar(this.car, custom);
    this.vehicle.root.position.set(0, 0, 0);
    this.vehicle.root.rotation.set(0, 0, 0);
    this.vehicle.body.rotation.set(0, 0, 0);
    this.vehicle.cockpit.group.visible = this.inInterior;
    this.vehicle.setCockpitView(this.inInterior);
    this.vehicle.spot.intensity = 0; // showroom lights illuminate the car naturally
  }

  applyCustomization(custom) {
    this.vehicle.applyCustomization(custom);
    this.vehicle.cockpit.group.visible = this.inInterior;
    this.vehicle.setCockpitView(this.inInterior);
    this.vehicle.spot.intensity = 0;
  }

  setPreset(name) {
    const p = PRESETS[name] || PRESETS.hero;
    this.preset = name;
    this.inInterior = Boolean(p.interior);
    this.vehicle.cockpit.group.visible = this.inInterior;
    this.vehicle.setCockpitView(this.inInterior);
    this.autoSpin = name === 'hero';
    this.targetYaw = p.yaw;
    this.targetPitch = p.pitch;
    this.targetDist = p.dist;
    this.targetFov = p.fov;
    this.targetLook.set(...p.target);
    if (this.inInterior) {
      this.fov = p.fov;
      this.update(0.016);
    }
  }

  rotateBy(dx, dy) {
    if (this.inInterior) return;
    this.autoSpin = false;
    this.targetYaw -= dx * 0.0085;
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dy * 0.0055, 0.06, 0.78);
  }

  zoomBy(delta) {
    if (this.inInterior) return;
    this.targetDist = THREE.MathUtils.clamp(this.targetDist + delta * 0.004, 3.8, 10.5);
  }

  resize(w, h) {
    this.camera.aspect = Math.max(0.4, w / Math.max(1, h));
    this.camera.updateProjectionMatrix();
  }

  update(dt) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    if (this.autoSpin && !this.dragging && !this.inInterior) {
      this.targetYaw += safeDt * 0.22;
    }

    const k = 1 - Math.exp(-7 * safeDt);
    this.yaw += (this.targetYaw - this.yaw) * k;
    this.pitch += (this.targetPitch - this.pitch) * k;
    this.dist += (this.targetDist - this.dist) * k;
    this.fov += (this.targetFov - this.fov) * k;
    this.curLook.lerp(this.targetLook, k);

    if (this.inInterior) {
      this.vehicle.cockpit.group.visible = true;
      this.vehicle.cockpit.draw({
        speed: 0,
        steer: 0,
        brake: 0,
        s: this.car.spec,
        tx: { rpm: this.car.spec.idle, label: 'P', mode: 'auto', reject: 0, limiter: false },
      });
      this.vehicle.body.updateWorldMatrix(true, false);
      const ck = this.vehicle.getCockpitCamera();
      _eyeWorld.copy(ck.eye);
      const lookDist = 2.5;
      _lookWorld.set(
        ck.eye.x - Math.sin(ck.lookYaw) * lookDist,
        ck.eye.y + Math.sin(ck.lookPitch) * lookDist,
        ck.eye.z - Math.cos(ck.lookYaw) * Math.cos(ck.lookPitch) * lookDist
      );
      this.vehicle.body.localToWorld(_eyeWorld);
      this.vehicle.body.localToWorld(_lookWorld);
      this.camera.position.copy(_eyeWorld);
      this.camera.lookAt(_lookWorld);
      this.camera.fov = this.camera.aspect > 1.95 ? ck.fov + 3 : ck.fov;
      this.camera.updateProjectionMatrix();
      return;
    }

    const cx = Math.sin(this.yaw) * Math.cos(this.pitch) * this.dist;
    const cy = Math.sin(this.pitch) * this.dist + this.curLook.y;
    const cz = -Math.cos(this.yaw) * Math.cos(this.pitch) * this.dist;
    _desiredPos.set(cx + this.curLook.x, cy, cz + this.curLook.z);
    _desiredLook.copy(this.curLook);

    this.camera.position.copy(_desiredPos);
    this.camera.lookAt(_desiredLook);
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();

    // Soft showroom idle light glow
    if (this.vehicle.head) this.vehicle.head.emissiveIntensity = 1.6;
    if (this.vehicle.tail) this.vehicle.tail.emissiveIntensity = 1.4;
    this.vehicle.spot.intensity = 0;
  }
}
