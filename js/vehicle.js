import * as THREE from 'three';
import { Cockpit } from './cockpit.js';
import { CARS, getCarById, getPaint, computeEffectiveSpec, sanitizeCustomization } from './catalog.js';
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
    this.setCockpitView(this.cockpitHidden);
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

    // Resize contact shadow & headlight anchor to fit this car's footprint
    const carW = this.car.body.W;
    const carL = this.car.body.L;
    const carH = this.car.body.H;
    this.shadow.scale.set(carW / 2.0, carL / 4.6, 1);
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
  }

  update(dt, phys) {
    const k = 1 - Math.exp(-6 * dt);
    this.root.position.x = phys.x;
    this.root.rotation.y = -Math.atan(phys.latV / Math.max(Math.abs(phys.speed), 5));
    this.body.rotation.x = THREE.MathUtils.lerp(this.body.rotation.x, phys.accel * 0.0035, k);
    this.body.rotation.z = THREE.MathUtils.lerp(this.body.rotation.z, -phys.latV * 0.012, k);
    const spin = (phys.speed * dt) / (this.wheelR || 0.35);
    for (const w of this.wheels) w.rotation.x -= spin;
    for (const p of this.pivots) p.rotation.y = -phys.steer * 0.35;

    this.applyLights(dt, phys);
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
    this.beamGeo?.dispose();
    this.beamMat?.dispose();
    this.beamAirMat?.dispose();
  }
}
