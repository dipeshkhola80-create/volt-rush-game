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
import {
  pickInitialFreeRideGoal,
  pickNextFreeRideGoal,
  computeTargetArrowDeg,
  DriftTracker,
  WantedSystem,
  computeMissionStars,
} from './gameplay-systems.js';
import { EYE } from './cockpit.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const approach = (c, t, step) => (c < t ? Math.min(c + step, t) : Math.max(c - step, t));

const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _lookQ = new THREE.Quaternion();

function createMovingTraffic() {
  // Light moving traffic looping along city avenues (including West/Central near spawn!)
  return [
    { axis: 'z', lane: -26.5, x: -26.5, z: -8, dir: 1, speed: 8.5, baseSpeed: 8.5, yaw: Math.PI, yieldT: 0 },
    { axis: 'z', lane: -33.5, x: -33.5, z: -48, dir: 1, speed: 7.5, baseSpeed: 7.5, yaw: Math.PI, yieldT: 0 },
    { axis: 'x', lane: 33.5, x: -8, z: 33.5, dir: 1, speed: 9.0, baseSpeed: 9.0, yaw: -Math.PI / 2, yieldT: 0 },
    { axis: 'x', lane: -33.5, x: 45, z: -33.5, dir: -1, speed: 9.5, baseSpeed: 9.5, yaw: Math.PI / 2, yieldT: 0 },
    { axis: 'z', lane: 26.5, x: 26.5, z: 22, dir: -1, speed: 10.0, baseSpeed: 10.0, yaw: 0, yieldT: 0 },
    { axis: 'z', lane: 33.5, x: 33.5, z: -55, dir: 1, speed: 8.0, baseSpeed: 8.0, yaw: Math.PI, yieldT: 0 },
    { axis: 'x', lane: 26.5, x: 52, z: 26.5, dir: -1, speed: 8.8, baseSpeed: 8.8, yaw: Math.PI / 2, yieldT: 0 },
  ];
}

function createPedestrians() {
  return [
    { x: -38.5, z: 42, ax: 'z', min: 39, max: 66, dir: 1, speed: 1.5 },
    { x: -21.5, z: 44, ax: 'z', min: 39, max: 68, dir: -1, speed: 1.4 },
    { x: -38.5, z: 12, ax: 'z', min: -16, max: 18, dir: 1, speed: 1.6 },
    { x: -21.5, z: -10, ax: 'z', min: -18, max: 18, dir: 1, speed: 1.3 },
    { x: -12, z: -21.5, ax: 'x', min: -18, max: 18, dir: 1, speed: 1.5 },
    { x: 14, z: 21.5, ax: 'x', min: -18, max: 18, dir: -1, speed: 1.4 },
    { x: 38.5, z: 14, ax: 'z', min: -16, max: 18, dir: -1, speed: 1.5 },
    { x: 21.5, z: 48, ax: 'z', min: 40, max: 70, dir: 1, speed: 1.3 },
    { x: -8, z: 38.5, ax: 'x', min: -18, max: 18, dir: 1, speed: 1.6 },
    { x: 10, z: -38.5, ax: 'x', min: -18, max: 18, dir: -1, speed: 1.4 },
  ];
}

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
    this.nitro = 100;
    this.boosting = false;

    // Free Ride goal & coin trail
    this.freeGoal = null;
    this.freeGoalIdx = 0;
    this.freeStreak = 0;

    // Gameplay systems
    this.drift = new DriftTracker();
    this.driftTotal = 0;
    this.wanted = new WantedSystem();
    this.traffic = createMovingTraffic();
    this.peds = createPedestrians();
    this.lightClock = 0;
    this.nsGreen = true;
    this.police = { x: -30, z: 88, yaw: 0, speed: 0 };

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
    this.distEl = document.getElementById('city-obj-dist');
    this.arrowEl = document.getElementById('city-arrow');
    this.holdWrap = document.getElementById('city-hold-track');
    this.holdFill = document.getElementById('city-hold-fill');
    this.driftHud = document.getElementById('drift-hud');
    this.driftScoreEl = document.getElementById('drift-score');
    this.driftComboEl = document.getElementById('drift-combo');
    this.wantedHud = document.getElementById('wanted-hud');
    this.nitroFillEl = document.getElementById('nitro-fill');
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
    this.nitro = 100;
    this.boosting = false;

    this.drift.reset();
    this.driftTotal = 0;
    this.wanted.reset();
    this.traffic = createMovingTraffic();
    this.peds = createPedestrians();
    this.lightClock = 0;
    this.nsGreen = true;
    this.police = { x: this.x, z: this.z + 36, yaw: 0, speed: 0 };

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

    // First-60-seconds hook for Free Ride: coin trail leading straight to a glowing checkpoint ring!
    if (!this.challenge) {
      this.freeGoal = pickInitialFreeRideGoal(this.x, this.z);
      this.freeGoalIdx = 0;
      this.freeStreak = 0;
      if (this.game.cityWorld) {
        this.game.cityWorld.setParkingZone(null);
        this.game.cityWorld.setCheckpoints([this.freeGoal.checkpoint], 0);
        this.game.cityWorld.setCoins(this.freeGoal.coins);
      }
    } else {
      this.freeGoal = null;
      if (this.game.cityWorld) {
        this.game.cityWorld.setCoins(null);
        this.game.cityWorld.setParkingZone(this.challenge.type === 'parking' ? this.challenge.zone : null, 'approach');
        this.game.cityWorld.setCheckpoints(
          Array.isArray(this.challenge.checkpoints) ? this.challenge.checkpoints : null,
          0
        );
      }
    }

    if (this.game.cityWorld) {
      this.game.cityWorld.setTrafficLightPhase(true);
      this.game.cityWorld.syncMovingTraffic(this.traffic);
      this.game.cityWorld.syncPedestrians(this.peds);
      this.game.cityWorld.syncPoliceCar(this.police, false);
    }

    // Place vehicle at spawn immediately so first frame renders accurately
    const v = this.game.vehicle;
    v.root.position.set(this.x, 0, this.z);
    v.root.rotation.set(0, this.yaw, 0);
    v.body.rotation.set(0, 0, 0);
    if (this.game.store && v.setDamage) {
      v.setDamage(this.game.store.getCarDamage(v.car?.id));
    }
    this._syncDriftAndWantedHud(false, 0, 1);
    this._drawMinimap();
    this._syncObjectiveHud();
  }

  stop() {
    this.active = false;
    this.finished = false;
    if (this.game.cityWorld) {
      this.game.cityWorld.setParkingZone(null);
      this.game.cityWorld.setCheckpoints(null, 0);
      this.game.cityWorld.setCoins(null);
      this.game.cityWorld.syncPoliceCar(null, false);
    }
    if (this.driftHud) this.driftHud.hidden = true;
    if (this.wantedHud) this.wantedHud.hidden = true;
  }

  bump(a) {
    this.shake = Math.max(this.shake, a);
  }

  onHorn() {
    if (!this.active) return;
    // Nearby moving traffic reacts by slowing/yielding when honked at
    for (const c of this.traffic) {
      const d = Math.hypot(c.x - this.x, c.z - this.z);
      if (d < 22) c.yieldT = 2.2;
    }
  }

  update(dt, inp) {
    if (!this.active || this.finished) return;
    const s = this.s;
    const tx = this.tx;
    const v0 = this.speed;

    // Smooth pedals & steering
    const parked = tx.gearLock === 'P';
    const eb = inp.ebrake || parked ? 1 : 0;
    this.ebrake = eb;
    this.throttle = inp.ebrake ? 0 : approach(this.throttle, inp.throttle, dt * (inp.throttle ? 2.8 : 6.2));
    this.brake = eb ? 1 : approach(this.brake, inp.brake, dt * (inp.brake ? 6.5 : 9.5));
    this.steer = approach(this.steer, inp.steer, dt * (inp.steer ? 4.8 : 8.0));

    // Nitro boost fuel
    const wantBoost = Boolean(inp.nitro) && inp.throttle > 0.1 && !eb && this.speed > 4 && this.nitro > 4;
    this.boosting = wantBoost;
    if (wantBoost) {
      this.nitro = Math.max(0, this.nitro - dt * 28);
    } else {
      this.nitro = Math.min(100, this.nitro + dt * (this.drift.active ? 18 : 9));
    }
    if (this.nitroFillEl) {
      this.nitroFillEl.style.width = `${Math.round(this.nitro)}%`;
    }

    // Engine + gearbox model
    let a = tx.update(dt, v0, parked ? inp.throttle : this.throttle, eb ? 0 : this.brake);
    if (this.boosting) a += 9.5;
    const cityMax = Math.min(s.vmax * 0.72, 46) + (this.boosting ? 11 : 0);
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

    // Steering around Y-axis (local forward is -Z)
    const speedMag = Math.abs(this.speed);
    const turnFactor = clamp(speedMag / 5.5, 0, 1);
    const highSpeedTame = 1 / (1 + speedMag * 0.032);
    const dir = this.speed >= 0 ? 1 : -1;
    const turnRate = (eb ? 2.55 : 1.95) * highSpeedTame * turnFactor;
    this.yaw -= this.steer * turnRate * dir * dt;
    this.latV = this.steer * clamp(speedMag * (eb ? 0.42 : 0.28), 0, eb ? 5.8 : 3.8);

    const prevX = this.x;
    const prevZ = this.z;
    this.x += -Math.sin(this.yaw) * this.speed * dt;
    this.z += -Math.cos(this.yaw) * this.speed * dt;

    // Collision check against structures, parked cars & rails
    this.wallHit = 0;
    this.wallCooldown = Math.max(0, this.wallCooldown - dt);
    const col = resolveCityCollision(this.x, this.z, 1.18, this.colliders);
    this.x = col.x;
    this.z = col.z;
    if (col.hit && this.wallCooldown === 0 && speedMag > 1.8) {
      this._registerImpact(Math.min(speedMag * 0.35, 6), false);
    }

    // Traffic lights cycle (every 12s) + moving traffic + pedestrians + police
    this._updateTrafficAndPeds(dt, speedMag);

    const moved = Math.hypot(this.x - prevX, this.z - prevZ);
    this.distance += moved;
    this.maxSpeed = Math.max(this.maxSpeed, Math.abs(this.speed));
    this.time += dt;

    // Drift scoring
    const dr = this.drift.update(dt, { speedMs: this.speed, steer: this.steer, ebrake: Boolean(eb) });
    if (dr.banked > 0) {
      this.driftTotal += dr.banked;
      if (this.game.store?.recordDriftScore) this.game.store.recordDriftScore(dr.banked);
      if (dr.vc > 0 && this.game._awardLive) {
        this.game._awardLive('DRIFT', dr.vc);
      }
    }
    this._syncDriftAndWantedHud(dr.drifting || dr.score > 0, dr.score, dr.combo);

    // Police wanted level (speeding >125 km/h or hitting traffic)
    this._updatePolice(dt);

    // Update 3D vehicle transform & animations
    const veh = this.game.vehicle;
    const k = 1 - Math.exp(-6 * dt);
    veh.root.position.set(this.x, 0, this.z);
    veh.root.rotation.y = this.yaw;
    const dmgTilt = ((veh.damagePct || 0) / 100) * 0.025;
    veh.body.rotation.x = THREE.MathUtils.lerp(veh.body.rotation.x, this.accel * 0.0032, k);
    veh.body.rotation.z = THREE.MathUtils.lerp(veh.body.rotation.z, -this.latV * 0.015 + dmgTilt, k);
    const spin = (this.speed * dt) / (veh.wheelR || 0.35);
    for (const w of veh.wheels) w.rotation.x -= spin;
    for (const p of veh.pivots) p.rotation.y = -this.steer * 0.42;

    if (veh.applyLights) veh.applyLights(dt, this);
    if (veh.updateVisualDamage) veh.updateVisualDamage(dt);
    veh.cockpit.update(dt, this);

    // Update 360° camera rig for City Mode
    this._updateCamera(dt, veh);

    // Evaluate active challenge or Free Ride coin trail objective
    this._updateObjective(dt);

    // Redraw minimap ~20Hz
    this.mapTick += dt;
    if (this.mapTick >= 0.05) {
      this.mapTick = 0;
      this._drawMinimap();
    }
  }

  _registerImpact(force, hitTraffic) {
    this.wallHit = force;
    this.wallHits++;
    this.wallCooldown = 0.38;
    this.speed *= -0.22;
    this.bump(Math.min(force / 4, 1));
    this.drift.onCollision();
    if (hitTraffic) {
      this.wanted.onTrafficHit(force > 3 ? 1.2 : 0.8);
    }
    const carId = this.game.vehicle?.car?.id;
    if (this.game.store?.addCarDamage && carId) {
      const dmg = this.game.store.addCarDamage(carId, Math.round(force * 2.8));
      this.game.vehicle.setDamage?.(dmg);
    }
  }

  _updateTrafficAndPeds(dt, playerSpeedMag) {
    this.lightClock += dt;
    const nsGreen = Math.floor(this.lightClock / 12) % 2 === 0;
    if (nsGreen !== this.nsGreen) {
      this.nsGreen = nsGreen;
      this.game.cityWorld?.setTrafficLightPhase(nsGreen);
    }

    for (const c of this.traffic) {
      if (c.yieldT > 0) c.yieldT = Math.max(0, c.yieldT - dt);
      let stop = c.yieldT > 0;
      // Stop at central intersection red lights ([-30, 30])
      const pos = c.axis === 'z' ? c.z : c.x;
      const isRed = c.axis === 'z' ? !this.nsGreen : this.nsGreen;
      if (isRed) {
        for (const j of [-30, 30]) {
          const distAhead = (j - pos) * c.dir;
          if (distAhead > 8.5 && distAhead < 14.5) {
            stop = true;
            break;
          }
        }
      }
      const targetSpd = stop ? 0 : c.baseSpeed;
      c.speed = approach(c.speed, targetSpd, dt * (stop ? 16 : 6));
      if (c.axis === 'z') {
        c.z += c.dir * c.speed * dt;
        if (c.z > 98) c.z = -98;
        if (c.z < -98) c.z = 98;
      } else {
        c.x += c.dir * c.speed * dt;
        if (c.x > 98) c.x = -98;
        if (c.x < -98) c.x = 98;
      }

      // Check player collision with moving traffic car
      const dx = this.x - c.x;
      const dz = this.z - c.z;
      const d = Math.hypot(dx, dz);
      if (d < 2.55 && d > 0.01) {
        const push = (2.55 - d) * 0.65;
        this.x += (dx / d) * push;
        this.z += (dz / d) * push;
        if (this.wallCooldown === 0 && playerSpeedMag > 1.5) {
          this._registerImpact(Math.min(playerSpeedMag * 0.42, 6), true);
        }
      }
    }

    for (const p of this.peds) {
      if (p.ax === 'z') {
        p.z += p.dir * p.speed * dt;
        if (p.z > p.max) p.dir = -1;
        if (p.z < p.min) p.dir = 1;
      } else {
        p.x += p.dir * p.speed * dt;
        if (p.x > p.max) p.dir = -1;
        if (p.x < p.min) p.dir = 1;
      }
    }

    this.game.cityWorld?.syncMovingTraffic(this.traffic);
    this.game.cityWorld?.syncPedestrians(this.peds);
  }

  _updatePolice(dt) {
    const speedKmh = Math.abs(this.speed) * 3.6;
    const prevLevel = this.wanted.level;
    const pDist = Math.hypot(this.x - this.police.x, this.z - this.police.z);
    const res = this.wanted.update(dt, { speedKmh, policeDist: pDist });

    if (prevLevel === 0 && this.wanted.level > 0) {
      // Spawn police unit ~48m behind player
      this.police.x = clamp(this.x + Math.sin(this.yaw) * 48, -96, 96);
      this.police.z = clamp(this.z + Math.cos(this.yaw) * 48, -96, 96);
      this.police.yaw = this.yaw;
    }

    if (res.escaped) {
      this.game.store?.recordPoliceEscape?.();
      if (this.game._awardLive && res.bonusVC > 0) {
        this.game._awardLive('ESCAPED', res.bonusVC);
      }
    }

    if (this.wanted.level > 0) {
      const dx = this.x - this.police.x;
      const dz = this.z - this.police.z;
      const d = Math.hypot(dx, dz) || 1;
      const chaseSpd = Math.min(28 + this.wanted.level * 5, 42);
      const nx = this.police.x + (dx / d) * chaseSpd * dt;
      const nz = this.police.z + (dz / d) * chaseSpd * dt;
      const pc = resolveCityCollision(nx, nz, 1.15, this.colliders);
      this.police.x = pc.x;
      this.police.z = pc.z;
      this.police.yaw = Math.atan2(-dx, -dz);
      if (d < 2.65 && this.wallCooldown === 0) {
        this._registerImpact(3.4, true);
      }
      this.game.cityWorld?.syncPoliceCar(this.police, true);
    } else {
      this.game.cityWorld?.syncPoliceCar(null, false);
    }

    if (this.wantedHud) {
      if (this.wanted.level > 0) {
        this.wantedHud.hidden = false;
        this.wantedHud.textContent = '★'.repeat(this.wanted.level) + '☆'.repeat(3 - this.wanted.level);
        this.wantedHud.classList.toggle('evading', res.evadePct > 0.05);
      } else {
        this.wantedHud.hidden = true;
      }
    }
  }

  _syncDriftAndWantedHud(showDrift, score, combo) {
    if (!this.driftHud || !this.driftScoreEl || !this.driftComboEl) return;
    if (showDrift && score > 0) {
      this.driftHud.hidden = false;
      this.driftScoreEl.textContent = `+${score.toLocaleString()}`;
      this.driftComboEl.textContent = `${combo}×`;
    } else {
      this.driftHud.hidden = true;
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
    const boostFov = this.boosting ? 8 : 0;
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
      cam.fov += (ckFov + boostFov * 0.5 - cam.fov) * k;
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
      cam.fov += (wide(68 + sn * 10 + boostFov) - cam.fov) * k;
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
    cam.fov += (wide(62 + sn * 12 + boostFov) - cam.fov) * k;
    cam.updateProjectionMatrix();
  }

  _updateObjective(dt) {
    const ch = this.challenge;

    // Free Ride: dynamic coin trail leading straight to glowing checkpoint rings
    if (!ch) {
      if (this.freeGoal) {
        let collectedAny = false;
        for (const coin of this.freeGoal.coins) {
          if (coin.collected) continue;
          if (Math.hypot(this.x - coin.x, this.z - coin.z) <= 3.6) {
            coin.collected = true;
            collectedAny = true;
            if (this.game._awardLive) this.game._awardLive('COIN', coin.value);
          }
        }
        if (collectedAny) this.game.cityWorld?.setCoins(this.freeGoal.coins);

        if (checkCheckpointPass(this.x, this.z, this.freeGoal.checkpoint)) {
          const reward = this.freeGoal.checkpoint.rewardVC || 180;
          this.freeStreak++;
          this.game.store?.recordFreeCheckpoint?.();
          if (this.game._awardLive) this.game._awardLive('CHECKPOINT', reward);
          const next = pickNextFreeRideGoal(this.x, this.z, this.freeGoalIdx, this.freeStreak);
          this.freeGoalIdx = next.index;
          this.freeGoal = { checkpoint: next.checkpoint, coins: next.coins, streak: this.freeStreak };
          this.game.cityWorld?.setCheckpoints([this.freeGoal.checkpoint], 0);
          this.game.cityWorld?.setCoins(this.freeGoal.coins);
        }
      }
      this._syncObjectiveHud();
      return;
    }

    if (ch.type === 'nocollision' && this.wallHits > 0) {
      this._complete(false, 'You hit an obstacle! Try again for a clean run.');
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
      this.game.cityWorld?.setParkingZone(ch.zone, this.parkStatus);
    } else if (ch.type === 'drift') {
      const currentTotal = this.driftTotal + Math.round(this.drift.score);
      if (currentTotal >= (ch.targetDrift || 1200)) {
        this.driftTotal = currentTotal;
        this._complete(true);
        return;
      }
    } else if (Array.isArray(ch.checkpoints)) {
      const cp = ch.checkpoints[this.cpIndex];
      if (checkCheckpointPass(this.x, this.z, cp)) {
        this.cpIndex++;
        if (this.cpIndex >= ch.checkpoints.length) {
          this._complete(true);
          return;
        }
        this.game.cityWorld?.setCheckpoints(ch.checkpoints, this.cpIndex);
      }
    }
    this._syncObjectiveHud();
  }

  _getTargetPoint() {
    const ch = this.challenge;
    if (!ch && this.freeGoal?.checkpoint) {
      return { x: this.freeGoal.checkpoint.x, z: this.freeGoal.checkpoint.z };
    }
    if (ch?.type === 'parking' && ch.zone) {
      return { x: ch.zone.x, z: ch.zone.z };
    }
    if (Array.isArray(ch?.checkpoints) && ch.checkpoints[this.cpIndex]) {
      return { x: ch.checkpoints[this.cpIndex].x, z: ch.checkpoints[this.cpIndex].z };
    }
    return null;
  }

  _syncObjectiveHud() {
    if (!this.objEl) return;
    const ch = this.challenge;
    const target = this._getTargetPoint();
    let dist = 0;
    if (target) {
      dist = Math.round(Math.hypot(this.x - target.x, this.z - target.z));
      if (this.arrowEl) {
        this.arrowEl.hidden = false;
        const deg = computeTargetArrowDeg(this.x, this.z, this.yaw, target.x, target.z);
        this.arrowEl.style.transform = `rotate(${deg}deg)`;
      }
      if (this.distEl) {
        this.distEl.hidden = false;
        this.distEl.textContent = `${dist}m`;
      }
    } else {
      if (this.arrowEl) this.arrowEl.hidden = true;
      if (this.distEl) this.distEl.hidden = true;
    }

    if (!ch) {
      this.objEl.textContent = 'Follow the coins to the checkpoint';
      if (this.subEl) this.subEl.textContent = '';
      if (this.holdWrap) this.holdWrap.hidden = true;
      return;
    }

    const left = Math.max(0, (ch.timeLimit || 0) - this.time).toFixed(0);
    if (ch.type === 'parking') {
      const res = isParkedInZone(this, ch.zone);
      if (this.parkStatus === 'hold') {
        const pct = Math.min(100, Math.round((this.holdTime / (ch.zone.holdSec ?? 1.2)) * 100));
        this.objEl.textContent = `Hold to park ${pct}%`;
        if (this.holdWrap) this.holdWrap.hidden = false;
        if (this.holdFill) this.holdFill.style.width = `${pct}%`;
      } else if (res.inside) {
        this.objEl.textContent = !res.aligned ? 'Align inside lines' : 'Brake to stop';
        if (this.holdWrap) this.holdWrap.hidden = true;
      } else {
        this.objEl.textContent = `Park in bay · ${left}s`;
        if (this.holdWrap) this.holdWrap.hidden = true;
      }
    } else if (ch.type === 'drift') {
      const cur = this.driftTotal + Math.round(this.drift.score);
      this.objEl.textContent = `Drift ${cur}/${ch.targetDrift || 1200} · ${left}s`;
      if (this.holdWrap) this.holdWrap.hidden = true;
    } else {
      const total = ch.checkpoints.length;
      const prefix = ch.type === 'delivery' ? 'Deliver' : ch.type === 'nocollision' ? 'Clean' : 'Gate';
      this.objEl.textContent = `${prefix} ${this.cpIndex + 1}/${total} · ${left}s`;
      if (this.holdWrap) this.holdWrap.hidden = true;
    }
    if (this.subEl) this.subEl.textContent = '';
  }

  _complete(won, reason = '') {
    if (this.finished) return;
    this.finished = true;
    const ch = this.challenge;
    const stars = computeMissionStars({
      won,
      time: this.time,
      timeLimit: ch?.timeLimit || 60,
      wallHits: this.wallHits,
      type: ch?.type || 'checkpoints',
      driftScore: this.driftTotal + Math.round(this.drift.score),
      targetDrift: ch?.targetDrift || 1200,
    });
    if (this.game.finishCityChallenge) {
      this.game.finishCityChallenge(won, this.challengeIndex, {
        time: this.time,
        maxSpeed: this.maxSpeed,
        wallHits: this.wallHits,
        distance: this.distance,
        driftScore: this.driftTotal,
        stars,
      }, reason);
    }
  }

  _drawMinimap() {
    const g = this.mapCtx;
    const c = this.mapCanvas;
    if (!g || !c) return;
    const S = c.width;
    const range = CITY_BOUND + 12;
    const toPx = v => ((v + range) / (range * 2)) * S;
    const toSz = d => (d / (range * 2)) * S;

    g.fillStyle = 'rgba(11, 16, 26, 0.88)';
    g.fillRect(0, 0, S, S);

    for (const bx of [-60, 0, 60]) {
      for (const bz of [-60, 0, 60]) {
        if (bx === 0 && bz === 0) g.fillStyle = 'rgba(31, 86, 52, 0.9)';
        else if (bx === 60 && bz === -60) g.fillStyle = 'rgba(43, 52, 70, 0.9)';
        else g.fillStyle = 'rgba(25, 34, 50, 0.85)';
        g.fillRect(toPx(bx - 22.5), toPx(bz - 22.5), toSz(45), toSz(45));
      }
    }

    // Roads
    g.fillStyle = '#47556d';
    for (const r of CITY_ROADS) {
      g.fillRect(toPx(r - CITY_ROAD_W / 2), toPx(-108), toSz(CITY_ROAD_W), toSz(216));
      g.fillRect(toPx(-108), toPx(r - CITY_ROAD_W / 2), toSz(216), toSz(CITY_ROAD_W));
    }

    // Buildings & fountain
    g.fillStyle = '#0f1622';
    for (const s of CITY_STRUCTURES) {
      if (s.kind === 'fountain') {
        g.fillStyle = '#2fa3e3';
        g.beginPath();
        g.arc(toPx(s.x), toPx(s.z), toSz(4.2), 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#0f1622';
        continue;
      }
      g.fillRect(toPx(s.x - s.hw), toPx(s.z - s.hd), toSz(s.hw * 2), toSz(s.hd * 2));
    }

    // Moving traffic cars
    g.fillStyle = '#cbd5e1';
    for (const tc of this.traffic) {
      g.fillRect(toPx(tc.x) - 1.8, toPx(tc.z) - 1.8, 3.6, 3.6);
    }

    // Free Ride coins
    if (this.freeGoal?.coins) {
      g.fillStyle = '#ffd23a';
      for (const coin of this.freeGoal.coins) {
        if (coin.collected) continue;
        g.beginPath();
        g.arc(toPx(coin.x), toPx(coin.z), 2.3, 0, Math.PI * 2);
        g.fill();
      }
    }

    // Police car dot when active
    if (this.wanted.level > 0) {
      g.fillStyle = Math.sin(this.time * 14) > 0 ? '#ff2b45' : '#2563eb';
      g.beginPath();
      g.arc(toPx(this.police.x), toPx(this.police.z), 3.6, 0, Math.PI * 2);
      g.fill();
    }

    // Active checkpoint / target line
    const target = this._getTargetPoint();
    const px = toPx(this.x);
    const pz = toPx(this.z);
    if (target) {
      const gx = toPx(target.x);
      const gz = toPx(target.z);
      g.strokeStyle = 'rgba(255, 210, 58, 0.72)';
      g.lineWidth = 1.4;
      g.setLineDash([3, 3]);
      g.beginPath();
      g.moveTo(px, pz);
      g.lineTo(gx, gz);
      g.stroke();
      g.setLineDash([]);

      g.fillStyle = '#00f0ff';
      g.beginPath();
      g.arc(gx, gz, 4.6, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#ffffff';
      g.lineWidth = 1.3;
      g.stroke();
    }

    // Player heading chevron
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const ang = Math.atan2(fwdZ, fwdX);
    g.save();
    g.translate(px, pz);
    g.rotate(ang);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(6.2, 0);
    g.lineTo(-4.2, -3.8);
    g.lineTo(-2.2, 0);
    g.lineTo(-4.2, 3.8);
    g.closePath();
    g.fill();
    g.strokeStyle = '#00e5ff';
    g.lineWidth = 1.1;
    g.stroke();
    g.restore();
  }
}
