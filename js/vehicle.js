import * as THREE from 'three';
import { Cockpit } from './cockpit.js';
import { CARS, getCarById, getPaint, getUnderglow, computeEffectiveSpec, sanitizeCustomization } from './catalog.js';
import { buildCarExterior, disposeCarGroup, getContactShadowTexture } from './vehicle-mesh.js';
import { hasExternalModel, loadExternalCarModel, normalizeExternalModel, applyExternalCustomization } from './vehicle-loader.js';
import { computeHeadlightOutput } from './headlight-logic.js';

let _beamTex = null;
function getHeadlightBeamTexture() {
  if (_beamTex) return _beamTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  // Soft forward cone starting narrow near the lamp (y=height) and flaring forward (y=0)
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const spread = 16 + t * 112;
    const yTop = c.height * (0.04 + t * 0.14);
    const grad = g.createLinearGradient(0, c.height, 0, yTop);
    grad.addColorStop(0.0, `rgba(255,255,255,${(0.32 - t * 0.04).toFixed(3)})`);
    grad.addColorStop(0.28, `rgba(255,252,240,${(0.20 - t * 0.025).toFixed(3)})`);
    grad.addColorStop(0.68, `rgba(235,244,255,${(0.075 - t * 0.01).toFixed(3)})`);
    grad.addColorStop(1.0, 'rgba(220,238,255,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(128 - 10, c.height);
    g.lineTo(128 + 10, c.height);
    g.lineTo(128 + spread, yTop);
    g.quadraticCurveTo(128, yTop - 22, 128 - spread, yTop);
    g.closePath();
    g.fill();
  }
  _beamTex = new THREE.CanvasTexture(c);
  _beamTex.colorSpace = THREE.SRGBColorSpace;
  return _beamTex;
}

let _underglowTex = null;
function getUnderglowTexture() {
  if (_underglowTex) return _underglowTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 256, 30, 128, 256, 210);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.58)');
  grad.addColorStop(0.78, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  _underglowTex = new THREE.CanvasTexture(c);
  _underglowTex.colorSpace = THREE.SRGBColorSpace;
  return _underglowTex;
}

function drawPlateCanvas(canvas, text) {
  const g = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  g.fillStyle = '#f4f6f9';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#0c4aa6';
  g.fillRect(4, 4, 30, h - 8);
  g.fillStyle = '#f5d042';
  g.fillRect(13, 12, 12, 4);
  g.fillStyle = '#ffffff';
  g.font = '800 13px system-ui, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('IND', 19, 44);
  g.strokeStyle = '#141923';
  g.lineWidth = 5;
  g.strokeRect(2.5, 2.5, w - 5, h - 5);
  g.fillStyle = '#0e131b';
  g.font = '900 32px "Oxanium", system-ui, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(text || 'HR 26 VR').slice(0, 10), w / 2 + 15, h / 2 + 2);
}

// Backward-compatible SPECS export mapped from the 10-car catalog.
export const SPECS = CARS.map(c => ({
  ...c.spec,
  id: c.id,
  name: c.name,
  color: c.body.defaultPaint,
}));

export class Vehicle {
  constructor(specOrCar = null, env = null, custom = null) {
    this.env = env;
    this.car = specOrCar?.body ? specOrCar : getCarById(specOrCar?.id || CARS[0].id);
    this.spec = specOrCar?.vmax ? specOrCar : computeEffectiveSpec(this.car);
    this.custom = sanitizeCustomization(custom, this.car);

    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);

    this.wheels = [];
    this.pivots = [];
    this.cabinMeshes = [];
    this.cockpitOnlyMeshes = [];
    this.extGroup = null;
    this.refs = null;
    this.cockpitHidden = false;
    this.modelToken = 0;
    this.damagePct = 0;

    // Ground contact shadow decal (prevents floating look)
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 5.6),
      new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.02;
    this.root.add(this.shadow);

    // Neon underglow plane underneath car (visible on both procedural & GLB cars)
    this.underglowMat = new THREE.MeshBasicMaterial({
      map: getUnderglowTexture(),
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.underglow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 5.8), this.underglowMat);
    this.underglow.rotation.x = -Math.PI / 2;
    this.underglow.position.y = 0.035;
    this.underglow.visible = false;
    this.root.add(this.underglow);

    // Custom rear number plate (visible on both procedural & GLB cars)
    this.plateCanvas = document.createElement('canvas');
    this.plateCanvas.width = 256;
    this.plateCanvas.height = 64;
    drawPlateCanvas(this.plateCanvas, this.custom.plateText);
    this.plateTex = new THREE.CanvasTexture(this.plateCanvas);
    this.plateTex.colorSpace = THREE.SRGBColorSpace;
    this.plateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.14),
      new THREE.MeshBasicMaterial({ map: this.plateTex })
    );
    this.plateMesh.position.set(0, 0.56, 2.32);
    this.body.add(this.plateMesh);

    // Lightweight hood smoke puffs when damaged > 35%
    this.smokeGroup = new THREE.Group();
    this.smokeGroup.visible = false;
    this.smokePuffs = [];
    const puffGeo = new THREE.SphereGeometry(0.18, 6, 5);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xd8dde6,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      const puff = new THREE.Mesh(puffGeo, mat);
      puff.userData.phase = i * 0.25;
      this.smokeGroup.add(puff);
      this.smokePuffs.push(puff);
    }
    this.root.add(this.smokeGroup);

    // Forward headlight cone synced with TimeOfDay & Smart Horn Assist
    this.spot = new THREE.SpotLight(0xfff4dd, 0, 90, 0.5, 0.6, 1.2);
    this.spot.position.set(0, 0.7, -2);
    this.spot.target.position.set(0, 0, -30);
    this.root.add(this.spot, this.spot.target);

    // Visible twin ground & subtle volumetric headlight beam cones (work in Day, Sunset, Night & every camera view)
    this.beamGroup = new THREE.Group();
    this.beamGroup.visible = false;
    this.beamMat = new THREE.MeshBasicMaterial({
      map: getHeadlightBeamTexture(),
      color: 0xfff4dd,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.beamAirMat = new THREE.MeshBasicMaterial({
      map: getHeadlightBeamTexture(),
      color: 0xfff4dd,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.beamGeo = new THREE.PlaneGeometry(1, 1);
    // Anchor at lamp end (z = 0) extending forward along -Z
    this.beamGeo.rotateX(-Math.PI / 2);
    this.beamGeo.translate(0, 0, -0.5);
    this.beamL = new THREE.Mesh(this.beamGeo, this.beamMat);
    this.beamR = new THREE.Mesh(this.beamGeo, this.beamMat);
    this.beamAirL = new THREE.Mesh(this.beamGeo, this.beamAirMat);
    this.beamAirR = new THREE.Mesh(this.beamGeo, this.beamAirMat);
    this.beamAirL.rotation.x = 0.018;
    this.beamAirR.rotation.x = 0.018;
    this.beamGroup.add(this.beamL, this.beamR, this.beamAirL, this.beamAirR);
    this.root.add(this.beamGroup);

    this.baseHead = 1.4;
    this.baseSpot = 0;
    this.hornFlash = 0;
    this.lowBeam = false;
    this.highBeam = false;
    this.hazards = false;
    this.wipersOn = false;
    this.hazardClock = 0;
    this._lastHazPulse = 0;

    const initPaint = getPaint(this.custom.paintId)?.hex ?? 0xcf1c2e;
    this.cockpit = new Cockpit(env, this.car, this.custom.interiorId, initPaint);
    this.body.add(this.cockpit.group);

    this.setCar(this.car, this.custom, this.spec);
  }

  getEyePosition() {
    return this.cockpit.getEye();
  }

  getCockpitCamera() {
    const ck = this.car?.cockpit || {};
    return {
      eye: this.cockpit.getEye(),
      fov: Math.min(72, Math.max(66, (ck.fov ?? 60) + 8)),
      lookPitch: -0.095,
      lookYaw: ck.lookYaw ?? 0.0,
    };
  }

  getHoodEyePosition() {
    const h = this.car?.cockpit?.hoodEye || [0, 1.02, -0.95];
    return h;
  }

  setCar(carOrId, rawCustom = null, effectiveSpec = null) {
    const car = typeof carOrId === 'string' ? getCarById(carOrId) : (carOrId || this.car);
    this.car = car;
    this.custom = sanitizeCustomization(rawCustom, car);
    this.spec = effectiveSpec || computeEffectiveSpec(car);
    this._rebuildExterior();
    const paintHex = getPaint(this.custom.paintId)?.hex ?? 0xcf1c2e;
    this.cockpit.setCar(this.car, this.custom.interiorId, paintHex);
    this.cockpit.setSystemsState({
      lowBeam: this.lowBeam,
      highBeam: this.highBeam,
      hazards: this.hazards,
      wipersOn: this.wipersOn,
    });
    this.setCockpitView(this.cockpitHidden);
    this.applyUnderglow(this.custom.underglowId);
    this.applyPlate(this.custom.plateText);
  }

  applyCustomization(rawCustom) {
    this.custom = sanitizeCustomization(rawCustom, this.car);
    if (this.extGroup?.userData?.isExternal && this.refs) {
      applyExternalCustomization(this.refs, this.custom);
    } else {
      this._rebuildExterior();
    }
    const paintHex = getPaint(this.custom.paintId)?.hex ?? 0xcf1c2e;
    this.cockpit.setCar(this.car, this.custom.interiorId, paintHex);
    this.cockpit.setSystemsState({
      lowBeam: this.lowBeam,
      highBeam: this.highBeam,
      hazards: this.hazards,
      wipersOn: this.wipersOn,
    });
    this.applyUnderglow(this.custom.underglowId);
    this.applyPlate(this.custom.plateText);
    this.setCockpitView(this.cockpitHidden);
  }

  applyUnderglow(underglowId) {
    if (!this.underglow || !this.underglowMat) return;
    const ug = getUnderglow(underglowId);
    if (!ug || ug.id === 'none') {
      this.underglow.visible = false;
      this.underglowMat.opacity = 0;
      return;
    }
    this.underglow.visible = true;
    this.underglowMat.color.setHex(ug.hex);
    this.underglowMat.opacity = 0.78;
  }

  applyPlate(text) {
    if (!this.plateCanvas || !this.plateTex) return;
    drawPlateCanvas(this.plateCanvas, text || 'HR 26 VR');
    this.plateTex.needsUpdate = true;
  }

  setDamage(pct) {
    this.damagePct = Math.max(0, Math.min(100, Number(pct) || 0));
    if (this.smokeGroup) this.smokeGroup.visible = this.damagePct >= 35 && !this.cockpitHidden;
    if (this.refs?.paintMats) {
      const dark = 1 - (this.damagePct / 100) * 0.28;
      const base = getPaint(this.custom?.paintId)?.hex ?? 0x1a94e8;
      const c = new THREE.Color(base).multiplyScalar(dark);
      for (const m of this.refs.paintMats) m.color.copy(c);
    }
  }

  updateVisualDamage(dt) {
    if (!this.smokeGroup) return;
    const show = this.damagePct >= 35 && !this.cockpitHidden;
    this.smokeGroup.visible = show;
    if (!show) return;
    const carL = this.car?.body?.L || 4.6;
    const carH = this.car?.body?.H || 1.4;
    const intensity = Math.min(1, (this.damagePct - 35) / 55);
    for (const puff of this.smokePuffs) {
      puff.userData.phase = (puff.userData.phase + dt * (0.65 + intensity * 0.6)) % 1;
      const p = puff.userData.phase;
      puff.position.set(
        Math.sin(p * 6 + puff.userData.phase) * 0.14,
        carH * 0.56 + p * (0.85 + intensity * 0.9),
        -carL * 0.34 + p * 0.65
      );
      const sc = 0.65 + p * (1.2 + intensity * 0.9);
      puff.scale.setScalar(sc);
      puff.material.opacity = (1 - p) * (0.16 + intensity * 0.22);
      puff.material.color.setHex(this.damagePct > 72 ? 0x525760 : 0xcfd6e0);
    }
  }

  setCockpitSystems({ lowBeam = false, highBeam = false, hazards = false, wipersOn = false } = {}) {
    this.lowBeam = Boolean(lowBeam);
    this.highBeam = Boolean(highBeam);
    this.hazards = Boolean(hazards);
    this.wipersOn = Boolean(wipersOn);
    this.cockpit.setSystemsState({
      lowBeam: this.lowBeam,
      highBeam: this.highBeam,
      hazards: this.hazards,
      wipersOn: this.wipersOn,
    });
  }

  _rebuildExterior() {
    if (this.extGroup) {
      this.body.remove(this.extGroup);
      disposeCarGroup(this.extGroup);
      this.extGroup = null;
    }

    const built = buildCarExterior(this.car, this.custom, this.env);
    this.extGroup = built.group;
    this.refs = built.refs;
    this.wheels = built.refs.wheels;
    this.pivots = built.refs.pivots;
    this.cabinMeshes = built.refs.cabinMeshes;
    this.cockpitOnlyMeshes = built.refs.cockpitOnlyMeshes || [];
    this.head = built.refs.mats.head;
    this.tail = built.refs.mats.tail;
    this.rev = built.refs.mats.rev;
    this.wheelR = built.refs.wheelR || 0.35;
    this.body.add(this.extGroup);

    // Resize contact shadow, underglow, rear plate & headlight anchor to fit this car's footprint
    const carW = this.car.body.W;
    const carL = this.car.body.L;
    const carH = this.car.body.H;
    this.shadow.scale.set(carW / 2.0, carL / 4.6, 1);
    if (this.underglow) {
      this.underglow.scale.set(carW / 2.0, carL / 4.6, 1);
    }
    if (this.plateMesh) {
      const hasSpare = Boolean(this.refs?.hasRearSpare);
      const bow = Number(this.refs?.tailCurve) || 0.036;
      if (hasSpare) {
        this.plateMesh.position.set(-carW * 0.28, carH * 0.34, carL * 0.505 + 0.025);
        this.plateMesh.scale.setScalar(0.76);
      } else {
        this.plateMesh.position.set(0, carH * 0.35, carL * 0.505 + bow + 0.014);
        this.plateMesh.scale.setScalar(1.0);
      }
    }
    this.spot.position.set(0, carH * 0.5, -carL * 0.45);
    if (this.beamL && this.beamR) {
      const bx = carW * 0.34;
      const bz = -carL * 0.47;
      this.beamL.position.set(-bx, 0.055, bz);
      this.beamR.position.set(bx, 0.055, bz);
      this.beamAirL.position.set(-bx, carH * 0.46, bz);
      this.beamAirR.position.set(bx, carH * 0.46, bz);
    }

    // Drop-in realistic GLB model override registered in vehicle-loader.js
    const token = ++this.modelToken;
    if (hasExternalModel(this.car.id)) {
      loadExternalCarModel(this.car.id).then(gltf => {
        if (!gltf || token !== this.modelToken) return;
        const norm = normalizeExternalModel(gltf, this.car, this.env, this.custom);
        if (this.extGroup) {
          this.body.remove(this.extGroup);
          disposeCarGroup(this.extGroup);
        }
        this.extGroup = norm.root;
        this.refs = norm.refs;
        this.body.add(this.extGroup);
        if (norm.refs.wheels.length) this.wheels = norm.refs.wheels;
        if (norm.refs.pivots.length) this.pivots = norm.refs.pivots;
        if (norm.refs.cabinMeshes) this.cabinMeshes = norm.refs.cabinMeshes;
        if (norm.refs.wheelR) this.wheelR = norm.refs.wheelR;
        if (norm.refs.headMat) this.head = norm.refs.headMat;
        if (norm.refs.tailMat) this.tail = norm.refs.tailMat;
        if (norm.refs.revMat) this.rev = norm.refs.revMat;
        this.setCockpitView(this.cockpitHidden);
        this.syncLights();
      });
    }
  }

  setCockpitView(enabled) {
    this.cockpitHidden = !!enabled;
    for (const m of this.cabinMeshes) m.visible = !enabled;
    for (const m of this.cockpitOnlyMeshes) m.visible = !!enabled;
    if (this.plateMesh) this.plateMesh.visible = !enabled;
    if (this.smokeGroup) this.smokeGroup.visible = !enabled && this.damagePct >= 35;
  }

  update(dt, phys) {
    const k = 1 - Math.exp(-6 * dt);
    this.root.position.x = phys.x;
    this.root.rotation.y = -Math.atan(phys.latV / Math.max(Math.abs(phys.speed), 5));
    const dmgTilt = (this.damagePct / 100) * 0.025;
    this.body.rotation.x = THREE.MathUtils.lerp(this.body.rotation.x, phys.accel * 0.0035, k);
    this.body.rotation.z = THREE.MathUtils.lerp(this.body.rotation.z, -phys.latV * 0.012 + dmgTilt, k);
    const spin = (phys.speed * dt) / (this.wheelR || 0.35);
    for (const w of this.wheels) w.rotation.x -= spin;
    for (const p of this.pivots) p.rotation.y = -phys.steer * 0.35;

    this.applyLights(dt, phys);
    this.updateVisualDamage(dt);
    this.cockpit.update(dt, phys);
  }

  applyLights(dt, phys) {
    this.hazardClock += dt;
    const hazPulse = this.hazards && Math.sin(this.hazardClock * 9) > 0 ? 1 : 0;
    this._lastHazPulse = hazPulse;
    if (this.tail) {
      this.tail.emissiveIntensity = 1.2 + Math.max(phys.brake, phys.ebrake ? 1 : 0) * (phys.ebrake ? 5.6 : 4.2) + hazPulse * 2.4;
    }
    if (this.rev) {
      const reversing = phys.speed < -0.25 || (phys.tx && phys.tx.gear < 0);
      this.rev.emissiveIntensity = reversing ? 2.4 : 0.0;
    }
    this.syncLights();
  }

  syncLights() {
    const out = computeHeadlightOutput({
      baseHead: this.baseHead,
      baseSpot: this.baseSpot,
      lowBeam: this.lowBeam,
      highBeam: this.highBeam,
      hornFlash: this.hornFlash || 0,
      hazardPulse: this._lastHazPulse || 0,
    });
    if (this.head) this.head.emissiveIntensity = out.headEmissive;
    if (this.refs?.mats?.drl) this.refs.mats.drl.emissiveIntensity = out.drlEmissive;
    this.spot.distance = out.spotDistance;
    this.spot.angle = out.spotAngle;
    this.spot.color.setHex(out.spotColor);
    this.spot.intensity = out.spotIntensity;
    if (this.beamGroup && this.beamMat) {
      this.beamGroup.visible = out.coneVisible;
      if (out.coneVisible) {
        this.beamMat.color.setHex(out.spotColor);
        this.beamMat.opacity = out.coneOpacity;
        if (this.beamAirMat) {
          this.beamAirMat.color.setHex(out.spotColor);
          this.beamAirMat.opacity = out.coneOpacity * 0.38;
        }
        const w = (this.car?.body?.W || 1.9) * out.coneSpread;
        const len = out.coneLength;
        this.beamL.scale.set(w * 2.1, 1, len);
        this.beamR.scale.set(w * 2.1, 1, len);
        this.beamAirL.scale.set(w * 1.45, 1, len * 0.62);
        this.beamAirR.scale.set(w * 1.45, 1, len * 0.62);
      }
    }
  }

  dispose() {
    disposeCarGroup(this.extGroup);
    this.cockpit.disposeInterior();
    this.shadow.geometry.dispose();
    this.shadow.material.dispose();
    this.underglow?.geometry.dispose();
    this.underglowMat?.dispose();
    this.plateMesh?.geometry.dispose();
    this.plateMesh?.material.dispose();
    this.plateTex?.dispose();
    if (this.smokePuffs?.length) {
      this.smokePuffs[0].geometry.dispose();
      for (const p of this.smokePuffs) p.material.dispose();
    }
    this.beamGeo?.dispose();
    this.beamMat?.dispose();
    this.beamAirMat?.dispose();
  }
}
