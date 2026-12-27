import * as THREE from 'three';
import { EYE } from './cockpit.js';

const MODES = [
  { name: 'CHASE', off: [0, 3.2, 8.5], look: [1.1, -14] },
  { name: 'CLOSE', off: [0, 1.9, 5.2], look: [1.0, -14] },
  { name: 'HOOD', hood: true },
  { name: 'COCKPIT', cockpit: true },
];

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _t = new THREE.Vector3();
const _l = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _lookQ = new THREE.Quaternion();

export class CameraRig {
  constructor(cam) {
    this.cam = cam;
    this.mode = 3;
    this.pos = new THREE.Vector3(0, 4, 10);
    this.look = new THREE.Vector3();
    this.shake = 0;
    this.t = 0;
  }

  get name() { return MODES[this.mode].name; }
  get cockpit() { return !!MODES[this.mode].cockpit; }
  toggle() { this.mode = (this.mode + 1) % MODES.length; }
  setModeByName(name) {
    const idx = MODES.findIndex(m => m.name === name);
    if (idx >= 0) this.mode = idx;
  }
  bump(a) { this.shake = Math.max(this.shake, a); }

  update(dt, phys, vehicle) {
    const m = MODES[this.mode];
    const wide = f => {
      const a = this.cam.aspect;
      return a >= 1 ? f : Math.min(100, Math.max(f, 2 * Math.atan(0.52 / a) * 57.2958));
    };
    const sn = Math.min(Math.abs(phys.speed) / Math.max(1, phys.s.vmax), 1);
    this.t += dt;
    const k = 1 - Math.exp(-6 * dt);
    this.shake = Math.max(0, this.shake - dt * 2.5);

    if (m.cockpit) {
      const b = vehicle.body;
      b.updateWorldMatrix(true, false);
      const ck = vehicle.getCockpitCamera ? vehicle.getCockpitCamera() : { eye: vehicle.getEyePosition ? vehicle.getEyePosition() : EYE, fov: 60, lookPitch: -0.07, lookYaw: 0 };
      _p.copy(ck.eye);
      b.localToWorld(_p);
      b.getWorldQuaternion(_q);
      _euler.set(ck.lookPitch, ck.lookYaw, 0, 'YXZ');
      _lookQ.setFromEuler(_euler);
      _q.multiply(_lookQ);
      const sh = this.shake * 0.016 + sn * sn * 0.0015;
      this.cam.position.set(_p.x + Math.sin(this.t * 37) * sh, _p.y + Math.sin(this.t * 41) * sh, _p.z);
      this.cam.quaternion.copy(_q);
      this.pos.copy(this.cam.position);
      // Keep portrait cockpit view natural (avoid extreme 100deg fisheye stretching)
      const ckFov = this.cam.aspect > 1.95 ? ck.fov + 3 : this.cam.aspect < 1 ? Math.min(78, Math.max(ck.fov, 2 * Math.atan(0.42 / this.cam.aspect) * 57.2958)) : ck.fov;
      this.cam.fov += (ckFov - this.cam.fov) * k;
      this.cam.updateProjectionMatrix();
      return;
    }

    if (m.hood) {
      const b = vehicle.body;
      b.updateWorldMatrix(true, false);
      const he = vehicle.getHoodEyePosition ? vehicle.getHoodEyePosition() : [0, 1.02, -0.95];
      _p.set(he[0], he[1], he[2]);
      b.localToWorld(_p);
      b.getWorldQuaternion(_q);
      const sh = this.shake * 0.025 + sn * sn * 0.004;
      this.cam.position.set(_p.x + Math.sin(this.t * 37) * sh, _p.y + Math.sin(this.t * 41) * sh, _p.z);
      this.cam.quaternion.copy(_q);
      this.pos.copy(this.cam.position);
      this.cam.fov += (wide(68 + sn * 12) - this.cam.fov) * k;
      this.cam.updateProjectionMatrix();
      return;
    }

    _t.set(phys.x * 0.65 + m.off[0], m.off[1], m.off[2] + sn * 0.8);
    _l.set(phys.x * 0.85, m.look[0], m.look[1]);
    this.pos.lerp(_t, k);
    this.look.lerp(_l, k);
    const sh = sn * sn * 0.012 + this.shake * 0.15;
    this.cam.position.set(this.pos.x + Math.sin(this.t * 37) * sh, this.pos.y + Math.sin(this.t * 41) * sh, this.pos.z);
    this.cam.lookAt(this.look);
    this.cam.fov += (wide(60 + sn * 16) - this.cam.fov) * k;
    this.cam.updateProjectionMatrix();
  }
}
