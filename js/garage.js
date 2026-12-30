// Dedicated 3D Showroom Garage & Cinematic Main Menu scene rendered using the existing Game WebGLRenderer (single WebGL context).
// Features turntable platform, radial studio floor, cyan/magenta/warm-ivory lighting rig inspired by VOLT RUSH's identity,
// smooth exponential damping camera presets (Menu / Front / Side / Rear / Interior), and drag/touch/wheel orbit.
import * as THREE from 'three';
import { getCarById } from './catalog.js';
import { Vehicle } from './vehicle.js';

const PRESETS = {
  menu: { yaw: -0.60, pitch: 0.12, dist: 6.4, target: [1.05, 0.72, -0.7], fov: 40, interior: false },
  menuPortrait: { yaw: -0.44, pitch: 0.15, dist: 10.9, target: [0.0, 0.0, 0.0], fov: 46, interior: false },
  hero: { yaw: 0.58, pitch: 0.22, dist: 7.3, target: [0, 0.80, 0.0], fov: 44, interior: false },
  front: { yaw: 0.0, pitch: 0.13, dist: 6.2, target: [0, 0.78, -0.35], fov: 43, interior: false },
  side: { yaw: Math.PI / 2, pitch: 0.11, dist: 7.3, target: [0, 0.78, 0.0], fov: 41, interior: false },
  rear: { yaw: Math.PI - 0.18, pitch: 0.16, dist: 6.4, target: [0, 0.82, 0.35], fov: 43, interior: false },
  interior: { yaw: 0, pitch: 0, dist: 1, target: [0, 1.0, -1], fov: 68, interior: true },
};

function makeFloorTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(256, 256, 18, 256, 256, 256);
  grad.addColorStop(0, '#1f2840');
  grad.addColorStop(0.45, '#12152a');
  grad.addColorStop(0.85, '#090a17');
  grad.addColorStop(1, '#05060f');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);

  // Crisp subtle asphalt sheen streaks & architectural grid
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

function makeContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 22, 128, 128, 122);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.42)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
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
    this.scene.background = new THREE.Color(0x060714);
    this.scene.fog = new THREE.FogExp2(0x080719, 0.042);
    if (env) this.scene.environment = env;

    this.camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 80);

    // Bright, crisp showroom lighting rig so glossy single-color paint, glass, grilles & alloys read clearly
    const hemi = new THREE.HemisphereLight(0xdcebff, 0x3b3f52, 1.85);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfffaf2, 2.55);
    key.position.set(5.5, 9.0, 7.0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = key.shadow.camera.bottom = -5;
    key.shadow.camera.right = key.shadow.camera.top = 5;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 24;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    // Clean cool-white front-left rim (highlights fenders & wheels)
    const cyanRim = new THREE.DirectionalLight(0xc2ecff, 1.65);
    cyanRim.position.set(-7, 4.6, -5.5);
    this.scene.add(cyanRim);

    // Subtle soft accent rear-right rim (keeps VOLT RUSH showroom depth without tinting car paint)
    const magRim = new THREE.DirectionalLight(0xe8d5ff, 1.15);
    magRim.position.set(7.5, 4.0, -4.5);
    this.scene.add(magRim);

    const fill = new THREE.PointLight(0xffffff, 18, 22, 1.3);
    fill.position.set(-4.5, 3.2, 5.6);
    this.scene.add(fill);

    const poolCyan = new THREE.PointLight(0xdff7ff, 10, 14, 1.5);
    poolCyan.position.set(-2.2, 1.2, 2.8);
    this.scene.add(poolCyan);

    const poolMag = new THREE.PointLight(0xf0e4ff, 8, 14, 1.6);
    poolMag.position.set(3.2, 1.6, -3.2);
    this.scene.add(poolMag);

    // Studio floor & circular turntable
    const floorTex = makeFloorTexture();
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(30, 48),
      new THREE.MeshStandardMaterial({ map: floorTex, color: 0xffffff, roughness: 0.42, metalness: 0.24 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.09;
    floor.receiveShadow = true;
    this.scene.add(floor);

    this.turntable = new THREE.Group();
    this.scene.add(this.turntable);

    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(3.45, 3.66, 0.10, 56),
      new THREE.MeshStandardMaterial({ color: 0x0e1222, roughness: 0.34, metalness: 0.36, envMap: env })
    );
    deck.position.y = -0.05;
    deck.receiveShadow = true;
    this.turntable.add(deck);

    // Soft radial contact shadow beneath the car for grounded presence
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 3.1),
      new THREE.MeshBasicMaterial({ map: makeContactShadowTexture(), transparent: true, depthWrite: false, opacity: 0.72 })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.008;
    this.turntable.add(contactShadow);

    // Dual electric turntable rings (cyan primary + subtle violet outer lip)
    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.52, 0.024, 8, 72),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff })
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.006;
    this.turntable.add(glowRing);

    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.72, 0.014, 8, 72),
      new THREE.MeshBasicMaterial({ color: 0x9333ea, transparent: true, opacity: 0.65 })
    );
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = -0.03;
    this.turntable.add(outerRing);

    // Architectural bay backdrop + overhead LED softbox strips (crisp reflections across clearcoat paint)
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(18, 18, 9.5, 44, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x0a0b1a, roughness: 0.85, metalness: 0.14, side: THREE.BackSide })
    );
    wall.position.y = 4.5;
    this.scene.add(wall);

    const softMat = new THREE.MeshBasicMaterial({ color: 0xf2f8ff });
    for (const sx of [-2.6, 0, 2.6]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 6.8), softMat);
      strip.position.set(sx, 4.7, 0);
      this.scene.add(strip);
    }
    const accentCyan = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 0.075, 0.12),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff })
    );
    accentCyan.position.set(-2.2, 1.9, -12.2);
    this.scene.add(accentCyan);

    const accentMag = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.065, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xd946ef })
    );
    accentMag.position.set(4.8, 2.55, -10.8);
    accentMag.rotation.y = -0.35;
    this.scene.add(accentMag);

    // Menu backdrop sightline (+z behind car from front-left 3/4 camera)
    const menuStripCyan = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 0.08, 0.12),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.85 })
    );
    menuStripCyan.position.set(6.5, 2.0, 10.6);
    menuStripCyan.rotation.y = 0.45;
    this.scene.add(menuStripCyan);

    const menuStripMag = new THREE.Mesh(
      new THREE.BoxGeometry(9.0, 0.09, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xd946ef, transparent: true, opacity: 0.88 })
    );
    menuStripMag.position.set(-3.2, 2.55, 11.4);
    menuStripMag.rotation.y = -0.25;
    this.scene.add(menuStripMag);

    const menuStripLow = new THREE.Mesh(
      new THREE.BoxGeometry(11.0, 0.05, 0.1),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.55 })
    );
    menuStripLow.position.set(1.5, 0.65, 12.6);
    this.scene.add(menuStripLow);

    // Distant stylized light pillars on both +z and -z sides (adds depth in menu & 360° garage orbit)
    const pillarGeo = new THREE.BoxGeometry(0.14, 5.2, 0.14);
    const pillarCyanMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.52 });
    const pillarMagMat = new THREE.MeshBasicMaterial({ color: 0xc026d3, transparent: true, opacity: 0.48 });
    [
      [-7.8, -7.2, pillarCyanMat],
      [-5.2, -9.8, pillarCyanMat],
      [6.4, -8.5, pillarMagMat],
      [8.6, -5.2, pillarMagMat],
      [8.2, 7.6, pillarCyanMat],
      [5.4, 10.2, pillarCyanMat],
      [-1.8, 11.2, pillarMagMat],
      [-5.6, 8.8, pillarMagMat],
    ].forEach(([px, pz, mat]) => {
      const p = new THREE.Mesh(pillarGeo, mat);
      p.position.set(px, 2.5, pz);
      this.scene.add(p);
    });

    // Live showroom car
    this.car = getCarById('maruti-baleno');
    this.vehicle = new Vehicle(this.car, env);
    this.turntable.add(this.vehicle.root);

    // Camera orbit state
    this.preset = 'hero';
    this.mode = 'garage'; // 'garage' | 'menu'
    this.menuTime = 0;
    this.parallaxX = 0;
    this.parallaxY = 0;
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

  setMode(mode) {
    this.mode = mode === 'menu' ? 'menu' : 'garage';
    if (this.mode === 'menu') {
      const portrait = this.camera.aspect < 1.02;
      this.setPreset(portrait ? 'menuPortrait' : 'menu', true);
    }
  }

  setParallax(nx, ny) {
    this.parallaxX = THREE.MathUtils.clamp(nx, -1, 1);
    this.parallaxY = THREE.MathUtils.clamp(ny, -1, 1);
  }

  setCar(carOrId, custom = null) {
    this.car = typeof carOrId === 'string' ? getCarById(carOrId) : carOrId;
    this.vehicle.setCar(this.car, custom);
    this.vehicle.root.position.set(0, 0, 0);
    this.vehicle.root.rotation.set(0, 0, 0);
    this.vehicle.body.rotation.set(0, 0, 0);
    this.vehicle.cockpit.group.visible = this.inInterior;
    this.vehicle.setCockpitView(this.inInterior);
    this.vehicle.spot.intensity = 0;
    if (this.mode === 'garage' && !this.inInterior) {
      const p = PRESETS[this.preset] || PRESETS.hero;
      this.yaw = p.yaw;
      this.targetYaw = p.yaw;
    }
  }

  applyCustomization(custom) {
    this.vehicle.applyCustomization(custom);
    this.vehicle.cockpit.group.visible = this.inInterior;
    this.vehicle.setCockpitView(this.inInterior);
    this.vehicle.spot.intensity = 0;
  }

  setPreset(name, instant = false) {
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
    if (instant || this.inInterior) {
      this.yaw = p.yaw;
      this.pitch = p.pitch;
      this.dist = p.dist;
      this.fov = p.fov;
      this.curLook.set(...p.target);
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
    if (this.mode === 'menu') {
      const want = this.camera.aspect < 1.02 ? 'menuPortrait' : 'menu';
      if (this.preset !== want) this.setPreset(want);
    }
  }

  update(dt) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    if (this.mode === 'menu') {
      this.menuTime += safeDt;
      const base = PRESETS[this.camera.aspect < 1.02 ? 'menuPortrait' : 'menu'];
      // Subtle breathing camera sweep + gentle mouse parallax (never fights the UI)
      const sway = Math.sin(this.menuTime * 0.34) * 0.11;
      const lift = Math.sin(this.menuTime * 0.25 + 0.8) * 0.016;
      this.targetYaw = base.yaw + sway + this.parallaxX * 0.14;
      this.targetPitch = THREE.MathUtils.clamp(base.pitch + lift - this.parallaxY * 0.04, 0.07, 0.28);
      this.targetDist = base.dist + Math.cos(this.menuTime * 0.28) * 0.14;
      this.targetLook.set(base.target[0] - this.parallaxX * 0.07, base.target[1], base.target[2] + this.parallaxX * 0.05);
    } else if (this.autoSpin && !this.dragging && !this.inInterior) {
      this.targetYaw += safeDt * 0.22;
    }

    const k = 1 - Math.exp((this.mode === 'menu' ? -3.4 : -7) * safeDt);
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

    // Soft showroom idle light glow (brighter crisp headlights on menu hero pose)
    if (this.vehicle.head) this.vehicle.head.emissiveIntensity = this.mode === 'menu' ? 2.4 : 1.6;
    if (this.vehicle.tail) this.vehicle.tail.emissiveIntensity = this.mode === 'menu' ? 1.8 : 1.4;
    this.vehicle.spot.intensity = 0;
  }
}
