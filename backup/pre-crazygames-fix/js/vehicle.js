import * as THREE from 'three';
import { Cockpit } from './cockpit.js';
import { CARS, getCarById, computeEffectiveSpec, sanitizeCustomization } from './catalog.js';
import { buildCarExterior, disposeCarGroup, getContactShadowTexture } from './vehicle-mesh.js';
import { hasExternalModel, loadExternalCarModel, normalizeExternalModel } from './vehicle-loader.js';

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
    this.spot = new THREE.SpotLight(0xfff2d8, 150, 90, 0.5, 0.6, 1.2);
    this.spot.position.set(0, 0.7, -2);
    this.spot.target.position.set(0, 0, -30);
    this.root.add(this.spot, this.spot.target);
    this.baseHead = 1.4;
    this.baseSpot = 150;
    this.hornFlash = 0;

    this.cockpit = new Cockpit(env, this.car, this.custom.interiorId);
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
      fov: ck.fov ?? 60,
      lookPitch: ck.lookPitch ?? -0.07,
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
    this.cockpit.setCar(this.car, this.custom.interiorId);
    this.setCockpitView(this.cockpitHidden);
  }

  applyCustomization(rawCustom) {
    this.custom = sanitizeCustomization(rawCustom, this.car);
    this._rebuildExterior();
    this.cockpit.setCar(this.car, this.custom.interiorId);
    this.setCockpitView(this.cockpitHidden);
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
    this.shadow.scale.set(this.car.body.W / 2.0, this.car.body.L / 4.6, 1);
    this.spot.position.set(0, this.car.body.H * 0.5, -this.car.body.L * 0.45);

    // Optional drop-in GLB override if registered in vehicle-loader.js
    const token = ++this.modelToken;
    if (hasExternalModel(this.car.id)) {
      loadExternalCarModel(this.car.id).then(gltf => {
        if (!gltf || token !== this.modelToken) return;
        const norm = normalizeExternalModel(gltf, this.car, this.env);
        if (this.extGroup) {
          this.body.remove(this.extGroup);
          disposeCarGroup(this.extGroup);
        }
        this.extGroup = norm.root;
        this.body.add(this.extGroup);
        if (norm.refs.wheels.length) this.wheels = norm.refs.wheels;
        if (norm.refs.pivots.length) this.pivots = norm.refs.pivots;
        if (norm.refs.headMat) this.head = norm.refs.headMat;
        if (norm.refs.tailMat) this.tail = norm.refs.tailMat;
        if (norm.refs.revMat) this.rev = norm.refs.revMat;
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

    if (this.tail) this.tail.emissiveIntensity = 1.2 + phys.brake * 4.2;
    if (this.rev) {
      const reversing = phys.speed < -0.25 || (phys.tx && phys.tx.gear < 0);
      this.rev.emissiveIntensity = reversing ? 2.4 : 0.0;
    }
    const f = this.hornFlash || 0;
    if (this.head) this.head.emissiveIntensity = this.baseHead + f * 4.8;
    if (this.refs?.mats?.drl) this.refs.mats.drl.emissiveIntensity = 2.0 + f * 3.8;
    this.spot.intensity = this.baseSpot + f * 175;
    this.cockpit.update(dt, phys);
  }

  dispose() {
    disposeCarGroup(this.extGroup);
    this.cockpit.disposeInterior();
    this.shadow.geometry.dispose();
    this.shadow.material.dispose();
  }
}
