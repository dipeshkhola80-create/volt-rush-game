import * as THREE from 'three';
import { Transmission } from './transmission.js';
import {
  CITY_ROADS,
  CITY_ROAD_W,
  CITY_BOUND,
  CITY_STRUCTURES,
  PARKED_CARS,
  CITY_CHALLENGES,
  getAllCityColliders,
  isParkedInZone,
  checkCheckpointPass,
  resolveCityCollision,
} from './city-data.js';
import { EYE } from './cockpit.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const approach = (c, t, step) => (c < t ? Math.min(c + step, t) : Math.max(c - step, t));

const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _lookQ = new THREE.Quaternion();

export class CityMode {
  constructor(game) {
    this.game = game;
    this.colliders = getAllCityColliders();
    this.active = false;
    this.finished = false;
    this.challengeIndex = null;
    this.challenge = null;

    // 2D city car physics state compatible with Vehicle, Cockpit, Tach, Audio & HUD
    this.s = game.vehicle.spec;
    this.tx = new Transmission(this.s);
    this.x = -30;
    this.z = 54;
    this.yaw = 0; // 0 = North (-Z)
    this.speed = 0;
    this.accel = 0;
    this.latV = 0;
    this.throttle = 0;
    this.brake = 0;
    this.steer = 0;
    this.distance = 0;
    this.maxSpeed = 0;
    this.wallHit = 0;
    this.wallHits = 0;
    this.wallCooldown = 0;

    this.time = 0;
    this.holdTime = 0;
    this.cpIndex = 0;
    this.parkStatus = 'approach';
    this.camPos = new THREE.Vector3(-30, 4, 64);
    this.camLook = new THREE.Vector3(-30, 1, 44);
    this.shake = 0;
    this.camT = 0;
    this.mapTick = 0;

    this.mapCanvas = document.getElementById('city-map');
    this.mapCtx = this.mapCanvas ? this.mapCanvas.getContext('2d') : null;
    this.objEl = document.getElementById('city-obj-text');
    this.subEl = document.getElementById('city-obj-sub');
    this.holdWrap = document.getElementById('city-hold-track');
    this.holdFill = document.getElementById('city-hold-fill');
  }

  start(challengeIndex = null, spec = null) {
    this.s = spec || this.game.vehicle.spec;
    this.tx = new Transmission(this.s);
    this.challengeIndex =
      typeof challengeIndex === 'number' && challengeIndex >= 0 && challengeIndex < CITY_CHALLENGES.length
        ? challengeIndex
        : null;
    this.challenge = this.challengeIndex !== null ? CITY_CHALLENGES[this.challengeIndex] : null;

    const sp = this.challenge?.spawn || { x: -30, z: 54, yaw: 0 };
    this.x = sp.x;
    this.z = sp.z;
    this.yaw = sp.yaw || 0;
    this.speed = 0;
    this.accel = 0;
    this.latV = 0;
    this.throttle = 0;
    this.brake = 0;
    this.steer = 0;
    this.distance = 0;
    this.maxSpeed = 0;
    this.wallHit = 0;
    this.wallHits = 0;
    this.wallCooldown = 0;

    this.time = 0;
    this.holdTime = 0;
    this.cpIndex = 0;
    this.parkStatus = 'approach';
    this.active = true;
    this.finished = false;
    this.shake = 0;

    // Snap camera behind car immediately on launch
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    this.camPos.set(this.x + sin * 8.6, 3.6, this.z + cos * 8.6);
    this.camLook.set(this.x - sin * 9, 1.2, this.z - cos * 9);

    // Configure 3D markers in CityWorld
    if (this.game.cityWorld) {
      this.game.cityWorld.setParkingZone(this.challenge?.type === 'parking' ? this.challenge.zone : null, 'approach');
      this.game.cityWorld.setCheckpoints(
        this.challenge?.type === 'checkpoints' ? this.challenge.checkpoints : null,
        0
      );
    }

    // Place vehicle at spawn immediately so first frame renders accurately
    const v = this.game.vehicle;
    v.root.position.set(this.x, 0, this.z);
    v.root.rotation.set(0, this.yaw, 0);
    v.body.rotation.set(0, 0, 0);
    this._drawMinimap();
    this._syncObjectiveHud();
  }

  stop() {
    this.active = false;
    this.finished = false;
    if (this.game.cityWorld) {
      this.game.cityWorld.setParkingZone(null);
      this.game.cityWorld.setCheckpoints(null, 0);
    }
  }

  bump(a) {
    this.shake = Math.max(this.shake, a);
  }

  update(dt, inp) {
    if (!this.active || this.finished) return;
    const s = this.s;
    const tx = this.tx;
    const v0 = this.speed;

    // Smooth pedals & steering; emergency/park brake clamps instantaneously without shifting into reverse
    const parked = tx.gearLock === 'P';
    const eb = inp.ebrake || parked ? 1 : 0;
    this.ebrake = eb;
    this.throttle = inp.ebrake ? 0 : approach(this.throttle, inp.throttle, dt * (inp.throttle ? 2.8 : 6.2));
    this.brake = eb ? 1 : approach(this.brake, inp.brake, dt * (inp.brake ? 6.5 : 9.5));
    this.steer = approach(this.steer, inp.steer, dt * (inp.steer ? 4.8 : 8.0));

    // Engine + gearbox model (reuses Transmission so audio/RPM/gauges feel authentic)
    let a = tx.update(dt, v0, parked ? inp.throttle : this.throttle, eb ? 0 : this.brake);
    const cityMax = Math.min(s.vmax * 0.72, 46); // ~165 km/h max in city streets
    let v;
    if (eb) {
      const stopDecel = Math.max(s.brake * 2.4, 42);
      const dv = Math.min(Math.abs(v0), stopDecel * dt);
      v = v0 - Math.sign(v0) * dv;
      this.accel = v0 !== 0 ? -Math.sign(v0) * stopDecel : 0;
    } else {
      const explicitRevOrNeutral = tx.mode === 'manual' || tx.gearLock === 'R' || tx.gearLock === 'N';
      if (this.brake > 0) {
        if (v0 > 0.3) a -= s.brake * this.brake;
        else if (v0 < -0.3 && tx.gear <= 0 && explicitRevOrNeutral) a += s.brake * 0.85 * this.brake;
      }
      if (this.throttle > 0 && v0 < -0.3 && tx.gear > 0) a += s.brake * 0.8 * this.throttle;
      if (this.throttle > 0 && v0 > 0.3 && tx.gear < 0 && explicitRevOrNeutral) a -= s.brake * 0.8 * this.throttle;
      this.accel = a;
      v = v0 + a * dt;
      const drag = 0.55 + (tx.gear === 0 ? 0.6 : 0) + s.drag * 1.35 * v * v;
      v -= Math.sign(v) * Math.min(Math.abs(v), drag * dt);
    }
    this.speed = clamp(v, -Math.min(s.rmax, 12), cityMax);

    // Bicycle steering around Y-axis (local forward is -Z)
    const speedMag = Math.abs(this.speed);
    const turnFactor = clamp(speedMag / 5.5, 0, 1);
    const highSpeedTame = 1 / (1 + speedMag * 0.032);
    const dir = this.speed >= 0 ? 1 : -1;
    const turnRate = 1.95 * highSpeedTame * turnFactor;
    this.yaw -= this.steer * turnRate * dir * dt;
    this.latV = this.steer * clamp(speedMag * 0.28, 0, 3.8);

    const prevX = this.x;
    const prevZ = this.z;
    this.x += -Math.sin(this.yaw) * this.speed * dt;
    this.z += -Math.cos(this.yaw) * this.speed * dt;

    // Collision check against all buildings, fountain, parked sedans, and perimeter rails
    this.wallHit = 0;
    this.wallCooldown = Math.max(0, this.wallCooldown - dt);
    const col = resolveCityCollision(this.x, this.z, 1.18, this.colliders);
    this.x = col.x;
    this.z = col.z;
    if (col.hit && this.wallCooldown === 0 && speedMag > 1.8) {
      this.wallHit = Math.min(speedMag * 0.35, 6);
      this.wallHits++;
      this.wallCooldown = 0.35;
      this.speed *= -0.22; // gentle curb/wall bump bounce
      this.bump(Math.min(this.wallHit / 4, 1));
    }

    const moved = Math.hypot(this.x - prevX, this.z - prevZ);
    this.distance += moved;
    this.maxSpeed = Math.max(this.maxSpeed, Math.abs(this.speed));
    this.time += dt;

    // Update 3D vehicle transform & animations
    const veh = this.game.vehicle;
    const k = 1 - Math.exp(-6 * dt);
    veh.root.position.set(this.x, 0, this.z);
    veh.root.rotation.y = this.yaw;
    veh.body.rotation.x = THREE.MathUtils.lerp(veh.body.rotation.x, this.accel * 0.0032, k);
    veh.body.rotation.z = THREE.MathUtils.lerp(veh.body.rotation.z, -this.latV * 0.015, k);
    const spin = (this.speed * dt) / (veh.wheelR || 0.35);
    for (const w of veh.wheels) w.rotation.x -= spin;
    for (const p of veh.pivots) p.rotation.y = -this.steer * 0.42;

    if (veh.applyLights) {
      veh.applyLights(dt, this);
    } else {
      if (veh.tail) veh.tail.emissiveIntensity = 1.2 + Math.max(this.brake, this.ebrake ? 1 : 0) * (this.ebrake ? 5.6 : 4.2);
      if (veh.rev) {
        const rev = this.speed < -0.25 || tx.gear < 0;
        veh.rev.emissiveIntensity = rev ? 2.4 : 0.0;
      }
      const f = veh.hornFlash || 0;
      if (veh.head) veh.head.emissiveIntensity = veh.baseHead + f * 4.8;
      if (veh.refs?.mats?.drl) veh.refs.mats.drl.emissiveIntensity = 2.0 + f * 3.8;
      veh.spot.intensity = veh.baseSpot + f * 175;
    }
    veh.cockpit.update(dt, this);

    // Update 360° camera rig for City Mode
    this._updateCamera(dt, veh);

    // Evaluate active challenge objective
    this._updateObjective(dt);

    // Redraw minimap ~20Hz so performance stays silky smooth
    this.mapTick += dt;
    if (this.mapTick >= 0.05) {
      this.mapTick = 0;
      this._drawMinimap();
    }
  }

  _updateCamera(dt, veh) {
    const rig = this.game.rig;
    const cam = rig.cam;
    const modeName = rig.name;
    const wide = f => {
      const a = cam.aspect;
      return a >= 1 ? f : Math.min(100, Math.max(f, 2 * Math.atan(0.52 / a) * 57.2958));
    };
    const sn = Math.min(Math.abs(this.speed) / 45, 1);
    this.camT += dt;
    const k = 1 - Math.exp(-7 * dt);
    this.shake = Math.max(0, this.shake - dt * 2.6);

    if (modeName === 'COCKPIT') {
      const b = veh.body;
      b.updateWorldMatrix(true, false);
      const ck = veh.getCockpitCamera ? veh.getCockpitCamera() : { eye: EYE, fov: 60, lookPitch: -0.07, lookYaw: 0 };
      _p.copy(ck.eye);
      b.localToWorld(_p);
      b.getWorldQuaternion(_q);
      _euler.set(ck.lookPitch, ck.lookYaw, 0, 'YXZ');
      _lookQ.setFromEuler(_euler);
      _q.multiply(_lookQ);
      const sh = this.shake * 0.015 + sn * sn * 0.0012;
      cam.position.set(_p.x + Math.sin(this.camT * 37) * sh, _p.y + Math.sin(this.camT * 41) * sh, _p.z);
      cam.quaternion.copy(_q);
      const ckFov = cam.aspect > 1.95 ? ck.fov + 3 : wide(ck.fov);
      cam.fov += (ckFov - cam.fov) * k;
      cam.updateProjectionMatrix();
      return;
    }

    if (modeName === 'HOOD') {
      const b = veh.body;
      b.updateWorldMatrix(true, false);
      const he = veh.getHoodEyePosition ? veh.getHoodEyePosition() : [0, 1.02, -0.95];
      _p.set(he[0], he[1], he[2]);
      b.localToWorld(_p);
      b.getWorldQuaternion(_q);
      const sh = this.shake * 0.02 + sn * sn * 0.003;
      cam.position.set(_p.x + Math.sin(this.camT * 37) * sh, _p.y + Math.sin(this.camT * 41) * sh, _p.z);
      cam.quaternion.copy(_q);
      cam.fov += (wide(68 + sn * 10) - cam.fov) * k;
      cam.updateProjectionMatrix();
      return;
    }

    const back = modeName === 'CLOSE' ? 5.6 : 8.8;
    const high = modeName === 'CLOSE' ? 2.3 : 3.8;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    _camPos.set(this.x + sin * back, high, this.z + cos * back);
    _camLook.set(this.x - sin * 9, 1.25, this.z - cos * 9);
    this.camPos.lerp(_camPos, k);
    this.camLook.lerp(_camLook, k);
    const sh = sn * sn * 0.01 + this.shake * 0.14;
    cam.position.set(this.camPos.x + Math.sin(this.camT * 37) * sh, this.camPos.y + Math.sin(this.camT * 41) * sh, this.camPos.z);
    cam.lookAt(this.camLook);
    cam.fov += (wide(62 + sn * 12) - cam.fov) * k;
    cam.updateProjectionMatrix();
  }

  _updateObjective(dt) {
    const ch = this.challenge;
    if (!ch) {
      this._syncObjectiveHud();
      return;
    }

    if (ch.timeLimit && this.time >= ch.timeLimit) {
      this._complete(false, `Time expired! Limit was ${ch.timeLimit}s.`);
      return;
    }

    if (ch.type === 'parking') {
      const res = isParkedInZone(this, ch.zone);
      if (res.ready) {
        this.parkStatus = 'hold';
        this.holdTime += dt;
        if (this.holdTime >= (ch.zone.holdSec ?? 1.2)) {
          this._complete(true);
          return;
        }
      } else if (res.inside) {
        this.parkStatus = 'align';
        this.holdTime = Math.max(0, this.holdTime - dt * 1.4);
      } else {
        this.parkStatus = 'approach';
        this.holdTime = 0;
      }
      if (this.game.cityWorld) this.game.cityWorld.setParkingZone(ch.zone, this.parkStatus);
    } else if (ch.type === 'checkpoints') {
      const cp = ch.checkpoints[this.cpIndex];
      if (checkCheckpointPass(this.x, this.z, cp)) {
        this.cpIndex++;
        if (this.cpIndex >= ch.checkpoints.length) {
          this._complete(true);
          return;
        }
        if (this.game.cityWorld) this.game.cityWorld.setCheckpoints(ch.checkpoints, this.cpIndex);
      }
    }
    this._syncObjectiveHud();
  }

  _syncObjectiveHud() {
    if (!this.objEl || !this.subEl) return;
    const ch = this.challenge;
    if (!ch) {
      this.objEl.textContent = 'CITY FREE ROAM';
      this.subEl.textContent = 'EXPLORE STREETS, CENTRAL PARK & PARKING PLAZA';
      if (this.holdWrap) this.holdWrap.hidden = true;
      return;
    }
    const left = Math.max(0, (ch.timeLimit || 0) - this.time).toFixed(1);
    if (ch.type === 'parking') {
      const res = isParkedInZone(this, ch.zone);
      if (this.parkStatus === 'hold') {
        const pct = Math.min(100, Math.round((this.holdTime / (ch.zone.holdSec ?? 1.2)) * 100));
        this.objEl.textContent = `HOLD TO PARK · ${pct}%`;
        this.subEl.textContent = `${ch.name.toUpperCase()} · ${left}s LEFT`;
        if (this.holdWrap) this.holdWrap.hidden = false;
        if (this.holdFill) this.holdFill.style.width = `${pct}%`;
      } else if (res.inside) {
        const tip = !res.aligned ? 'STRAIGHTEN INSIDE LINES' : 'BRAKE TO A FULL STOP';
        this.objEl.textContent = tip;
        this.subEl.textContent = `${ch.name.toUpperCase()} · ${left}s LEFT`;
        if (this.holdWrap) this.holdWrap.hidden = true;
      } else {
        this.objEl.textContent = `PARK IN BAY · ${Math.round(res.dist)}m`;
        this.subEl.textContent = `${ch.name.toUpperCase()} · ${left}s LEFT`;
        if (this.holdWrap) this.holdWrap.hidden = true;
      }
    } else if (ch.type === 'checkpoints') {
      const total = ch.checkpoints.length;
      const cur = ch.checkpoints[this.cpIndex];
      const dist = cur ? Math.round(Math.hypot(this.x - cur.x, this.z - cur.z)) : 0;
      this.objEl.textContent = `GATE ${this.cpIndex + 1} / ${total} · ${dist}m`;
      this.subEl.textContent = `${ch.name.toUpperCase()} · ${left}s LEFT`;
      if (this.holdWrap) this.holdWrap.hidden = true;
    }
  }

  _complete(won, reason = '') {
    if (this.finished) return;
    this.finished = true;
    if (this.game.finishCityChallenge) {
      this.game.finishCityChallenge(won, this.challengeIndex, {
        time: this.time,
        maxSpeed: this.maxSpeed,
        wallHits: this.wallHits,
        distance: this.distance,
      }, reason);
    }
  }

  _drawMinimap() {
    const g = this.mapCtx;
    const c = this.mapCanvas;
    if (!g || !c) return;
    const S = c.width;
    const range = CITY_BOUND + 12; // -116..+116
    const toPx = v => ((v + range) / (range * 2)) * S;
    const toSz = d => (d / (range * 2)) * S;

    g.fillStyle = '#0f1623';
    g.fillRect(0, 0, S, S);

    // City blocks subtle fill
    g.fillStyle = '#1b2435';
    for (const bx of [-60, 0, 60]) {
      for (const bz of [-60, 0, 60]) {
        if (bx === 0 && bz === 0) g.fillStyle = '#1f5634'; // Central Park
        else if (bx === 60 && bz === -60) g.fillStyle = '#2b3446'; // Grand Parking Plaza
        else g.fillStyle = '#1b2435';
        g.fillRect(toPx(bx - 22.5), toPx(bz - 22.5), toSz(45), toSz(45));
      }
    }

    // Roads
    g.fillStyle = '#47556d';
    for (const r of CITY_ROADS) {
      g.fillRect(toPx(r - CITY_ROAD_W / 2), toPx(-108), toSz(CITY_ROAD_W), toSz(216));
      g.fillRect(toPx(-108), toPx(r - CITY_ROAD_W / 2), toSz(216), toSz(CITY_ROAD_W));
    }

    // Buildings
    g.fillStyle = '#111824';
    for (const s of CITY_STRUCTURES) {
      if (s.kind === 'fountain') {
        g.fillStyle = '#2fa3e3';
        g.beginPath();
        g.arc(toPx(s.x), toPx(s.z), toSz(4.2), 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#111824';
        continue;
      }
      g.fillRect(toPx(s.x - s.hw), toPx(s.z - s.hd), toSz(s.hw * 2), toSz(s.hd * 2));
    }

    // Parking Plaza label
    g.fillStyle = '#6ec6ff';
    g.font = '800 10px system-ui, Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('P', toPx(60), toPx(-60));

    // Static parked cars
    g.fillStyle = '#7b879c';
    for (const pc of PARKED_CARS) {
      g.fillRect(toPx(pc.x) - 1.5, toPx(pc.z) - 1.5, 3, 3);
    }

    // Route guide line & active target
    const ch = this.challenge;
    let tx = null;
    let tz = null;
    let tColor = '#00e5ff';
    if (ch?.type === 'parking' && ch.zone) {
      tx = ch.zone.x;
      tz = ch.zone.z;
      tColor = this.parkStatus === 'hold' ? '#22ef7c' : this.parkStatus === 'align' ? '#ffc83b' : '#00e5ff';
    } else if (ch?.type === 'checkpoints' && ch.checkpoints[this.cpIndex]) {
      tx = ch.checkpoints[this.cpIndex].x;
      tz = ch.checkpoints[this.cpIndex].z;
      tColor = '#00f0ff';
    }

    const px = toPx(this.x);
    const pz = toPx(this.z);
    if (tx !== null && tz !== null) {
      const gx = toPx(tx);
      const gz = toPx(tz);
      g.strokeStyle = 'rgba(255, 210, 58, 0.72)';
      g.lineWidth = 1.6;
      g.setLineDash([4, 3]);
      g.beginPath();
      g.moveTo(px, pz);
      g.lineTo(gx, gz);
      g.stroke();
      g.setLineDash([]);

      g.fillStyle = tColor;
      g.beginPath();
      g.arc(gx, gz, 5, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#ffffff';
      g.lineWidth = 1.4;
      g.stroke();
    }

    // Player heading chevron (-sin(yaw), -cos(yaw))
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const ang = Math.atan2(fwdZ, fwdX);
    g.save();
    g.translate(px, pz);
    g.rotate(ang);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(6.5, 0);
    g.lineTo(-4.5, -4.2);
    g.lineTo(-2.5, 0);
    g.lineTo(-4.5, 4.2);
    g.closePath();
    g.fill();
    g.strokeStyle = '#00e5ff';
    g.lineWidth = 1.2;
    g.stroke();
    g.restore();

    // Subtle border
    g.strokeStyle = 'rgba(0, 229, 255, 0.45)';
    g.lineWidth = 2;
    g.strokeRect(1, 1, S - 2, S - 2);
  }
}
