import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Road } from './road.js';
import { Vehicle } from './vehicle.js';
import { VehiclePhysics } from './physics.js';
import { CameraRig } from './camera.js';
import { Controls } from './controls.js';
import { Tach } from './ui.js';
import { Traffic, NAMES } from './traffic.js';
import { TimeOfDay } from './environment.js';
import { Effects } from './effects.js';
import { START_X, SIDE } from './lanes.js';
import { EngineAudio } from './audio.js';
import { LEVELS, goalProgress, isLevelComplete } from './levels.js';
import { RemoteRacers } from './remote-racers.js';
import { computeStandings, formatOrdinal, formatRaceTime, predictRemotePose } from './mp-logic.js';
import { HornController } from './horn-logic.js';
import { GarageShowroom } from './garage.js';
import { RunRewardTracker, settleMultiplayerResult } from './economy.js';
import { encodeCustomizationSummary } from './catalog.js';
import { crazyGames } from './crazygames.js';

export class Game {
  constructor(container, store = null) {
    this.store = store;
    const isSoftwareGl = (() => {
      try {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl2') || c.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();
    this.isSoftwareGl = isSoftwareGl;

    this.renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance' });
    this.touch = null;
    this.pr = isSoftwareGl ? 1 : Math.min(devicePixelRatio, document.body.classList.contains('touch') ? 1.5 : 2);
    this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = !isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      this.contextLost = true;
    }, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.render();
    }, false);
    this.contextLost = false;

    const pm = new THREE.PMREMGenerator(this.renderer);
    this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();

    const sky = 0x2a3558;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(sky);
    this.scene.fog = new THREE.Fog(sky, 60, 330);

    this.rainCount = 260;
    this.rainPositions = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const j = i * 6;
      const x = (Math.random() - 0.5) * 42;
      const z = -70 + Math.random() * 95;
      const y = 3 + Math.random() * 32;
      this.rainPositions.set([x, y, z, x - 0.12, y - 1.1, z + 0.18], j);
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMesh = new THREE.LineSegments(this.rainGeo, new THREE.LineBasicMaterial({ color: 0x9fc9e8, transparent: true, opacity: 0.42 }));
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    this.scene.add(this.rainMesh);

    this.hemi = new THREE.HemisphereLight(0x9fb4ff, 0x20281f, 0.9);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffc890, 1.6);
    this.sun.position.set(-30, 40, -20);
    this.sun.castShadow = !isSoftwareGl;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -8; sc.right = sc.top = 8; sc.near = 1; sc.far = 120;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target);

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
    try {
      this.fx = new Effects(this.renderer, this.scene, this.camera);
      this.fxOn = !isSoftwareGl;
    } catch {
      this.fx = null;
      this.fxOn = false;
    }
    this.road = new Road(this.scene);

    const startCar = this.store ? this.store.getSelectedCar() : null;
    const startCustom = this.store ? this.store.getCarCustomization() : null;
    const startSpec = this.store ? this.store.getEffectiveSpec() : null;

    this.vehicle = new Vehicle(startCar, this.env, startCustom);
    this.scene.add(this.vehicle.root);

    this.traffic = new Traffic(this.scene, this.env);
    this.tod = new TimeOfDay(this);
    this.phys = new VehiclePhysics(startSpec || this.vehicle.spec);
    this.phys.x = START_X;
    this.rig = new CameraRig(this.camera);
    this.controls = new Controls();
    this.audio = new EngineAudio();

    // Dedicated 3D Showroom Garage sharing the single WebGL context
    this.garage = new GarageShowroom(this.env);
    this.inGarage = false;

    this.level = null;
    this.levelIndex = null;
    this.levelTime = 0;
    this.crashes = 0;
    this.levelEnded = false;
    this.menu = null;
    this.inMenu = true;
    this.levelHud = document.getElementById('levelhud');
    this.vcHud = document.getElementById('vc-hud');
    this.vcToast = document.getElementById('vc-toast');
    this.toastTimer = null;

    this.remote = new RemoteRacers(this.scene, this.env);
    this.mp = null;
    this.mpUI = null;
    this.mpRoom = null;
    this.mpRoomId = null;
    this.mpFinished = false;
    this.mpFinishMs = 0;
    this.seenRemoteHorns = new Map();
    this.runRewards = new RunRewardTracker(this.store?.getProfile().daily?.claimed || false);

    this.traffic.onOvertake = id => {
      if (this.inMenu || this.inGarage || this.levelEnded || this.paused) return;
      const ev = this.runRewards.onOvertake(id);
      if (ev) this._awardLive(ev.label, ev.amount);
    };

    this.horn = new HornController();
    this.horn.onStart = seq => {
      this.audio.startHorn();
      this.traffic.onHorn({ x: this.phys.x, z: 0, speed: this.phys.speed });
      if (this.mp && this.mpRoom && !this.levelEnded) {
        this.mp.pushTelemetry({
          x: this.phys.x, latV: this.phys.latV, distance: this.phys.distance,
          speed: this.phys.speed, steer: this.phys.steer, brake: this.phys.brake,
          finished: this.mpFinished, finishTimeMs: this.mpFinishMs,
          hornSeq: seq, hornMs: 450,
        }, true);
      }
    };
    this.horn.onStop = () => this.audio.stopHorn();

    this.el = {
      kmh: document.getElementById('kmh'),
      dist: document.getElementById('dist'),
      cam: document.getElementById('cam'),
      traf: document.getElementById('traf'),
      tach: document.getElementById('tach'),
      spd: document.getElementById('spd'),
      warn: document.getElementById('warn'),
      crash: document.getElementById('crash'),
      paused: document.getElementById('paused'),
      hud: document.getElementById('hud'),
    };
    this.wrong = false;

    this.controls.onCanPause = () => this.running && !this.inMenu && !this.inGarage && !this.levelEnded;
    this.controls.onIsBlocked = () => this.isInputBlocked();
    this.controls.onCamera = () => { if (this.isInputBlocked()) return; this.rig.toggle(); this.applyCam(); };
    this.controls.onPause = () => {
      if (this.paused && this.onEscapeInPause && this.onEscapeInPause()) return;
      this.togglePause('manual');
    };
    this.controls.onTime = () => { if (this.isInputBlocked()) return; this.tod.next(); };
    this.controls.onFx = () => { if (this.isInputBlocked()) return; if (this.fx) this.fxOn = !this.fxOn; };
    this.controls.onShiftUp = () => { if (this.isInputBlocked()) return; this.phys.tx.shift(1, this.phys.speed); };
    this.controls.onShiftDown = () => { if (this.isInputBlocked()) return; this.phys.tx.shift(-1, this.phys.speed); };
    this.controls.onMode = () => { if (this.isInputBlocked()) return; this.phys.tx.toggleMode(); };
    this.controls.onDensity = () => {
      if (this.isInputBlocked()) return;
      this.el.traf.textContent = 'TRAFFIC: ' + NAMES[(this.traffic.cycle(), this.traffic.density)];
    };
    this.controls.onHornDown = () => {
      if (this.isInputBlocked()) return;
      this.audio.unlock();
      this.horn.press();
    };
    this.controls.onHornUp = () => this.horn.release();

    this.tach = new Tach(this.el.tach, this.phys.s);
    this.traffic.setDensity(1);
    this.traffic.cars.forEach((c, k) => k < 14 && this.traffic.spawn(c, 0, true));

    if (this.store) {
      this.store.subscribe(() => this._syncVcHud());
      this._syncVcHud();
    }

    this.running = false;
    this.paused = false;
    this.pauseReason = null;
    this.onPauseChange = null;
    this.onEscapeInPause = null;
    this.exiting = false;
    this.last = 0;
    this.slow = 0;
    this.shown = -1;
    addEventListener('resize', () => this.resize());
    this.garage.setCar(startCar || 'volt-pulse-s', startCustom);
    this.garage.setMode('menu');
    document.body.dataset.state = 'menu';
    this.resize();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.setPaused(true, 'auto');
    });
    addEventListener('blur', () => {
      this.setPaused(true, 'auto');
    });
    this.tod.update(0, this.phys);
    this.render();
    this.start();
  }

  _syncVcHud() {
    if (!this.vcHud || !this.store) return;
    this.vcHud.textContent = `${this.store.getProfile().credits.toLocaleString()} VC`;
  }

  _awardLive(label, amount) {
    if (!amount || amount <= 0) return;
    if (this.store) this.store.addCredits(amount);
    if (!this.vcToast) return;
    this.vcToast.textContent = `+${amount.toLocaleString()} VC · ${label}`;
    this.vcToast.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.vcToast.classList.remove('on'), 2200);
  }

  applySelectedCar() {
    if (!this.store) return;
    const car = this.store.getSelectedCar();
    const custom = this.store.getCarCustomization(car.id);
    const effSpec = this.store.getEffectiveSpec(car.id);
    this.vehicle.setCar(car, custom, effSpec);
    if (this.inMenu && !this.inGarage) this.garage.setCar(car, custom);
    this.tach = new Tach(this.el.tach, effSpec);
    this.syncAppearanceToMultiplayer();
  }

  syncAppearanceToMultiplayer() {
    if (!this.mp || !this.store) return;
    const car = this.store.getSelectedCar();
    const custom = this.store.getCarCustomization(car.id);
    this.mp.setAppearance({ carId: car.id, ...encodeCustomizationSummary(custom) });
  }

  enterGarage(carId, custom) {
    this.inGarage = true;
    this.inMenu = true;
    this.paused = false;
    this.pauseReason = null;
    delete document.body.dataset.paused;
    this.horn.reset();
    this.controls.reset();
    this.touch?.releaseAll();
    this.onPauseChange?.(false, null);
    this.audio.setState('MENU');
    crazyGames.gameplayStop();
    document.body.dataset.state = 'garage';
    if (this.el.hud) this.el.hud.style.display = 'none';
    this.garage.setMode('garage');
    this.garage.setCar(carId, custom);
    this.garage.setPreset('hero', false);
    this.garage.resize(innerWidth, innerHeight);
    this.start();
    this.last = performance.now();
  }

  exitGarage() {
    this.inGarage = false;
    document.body.dataset.state = 'menu';
    if (this.el.hud) this.el.hud.style.display = 'block';
    this.garage.setMode('menu');
    this.applySelectedCar();
    this.garage.resize(innerWidth, innerHeight);
    this.render();
  }

  applyCam() {
    this.el.cam.textContent = 'CAM: ' + this.rig.name;
    const c = this.rig.cockpit;
    this.vehicle.cockpit.group.visible = c;
    this.vehicle.setCockpitView(c);
    this.el.tach.style.display = c ? 'none' : 'block';
    this.el.spd.style.display = c ? 'none' : 'block';
  }

  resize() {
    const w = Math.max(1, innerWidth);
    const h = Math.max(1, innerHeight);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.garage.resize(w, h);
    if (this.fx) this.fx.setSize(w, h, this.pr);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(t => this.loop(t));
  }

  isInputBlocked() {
    return !this.running || this.paused || this.inMenu || this.inGarage || this.levelEnded || this.exiting;
  }

  setPaused(next, reason = 'manual') {
    if (!this.running || this.inMenu || this.inGarage || this.levelEnded || this.exiting) return false;
    if (next) {
      if (this.paused) {
        if (reason === 'manual' && this.pauseReason !== 'manual') {
          this.pauseReason = 'manual';
          this.onPauseChange?.(true, 'manual');
        }
        return false;
      }
      this.paused = true;
      this.pauseReason = reason;
      this.horn.reset();
      this.controls.reset();
      this.touch?.releaseAll();
      this.audio.setState('PAUSED');
      crazyGames.gameplayStop();
      if (this.el.paused) this.el.paused.style.display = 'flex';
      document.body.dataset.paused = 'true';
      this.onPauseChange?.(true, reason);
      return true;
    }
    if (!this.paused) return false;
    this.paused = false;
    this.pauseReason = null;
    this.controls.reset();
    this.touch?.releaseAll();
    this.audio.setState('PLAYING');
    crazyGames.gameplayStart();
    this.last = performance.now();
    if (this.el.paused) this.el.paused.style.display = 'none';
    delete document.body.dataset.paused;
    this.onPauseChange?.(false, null);
    return true;
  }

  togglePause(source = 'manual') {
    if (this.paused) {
      if (source !== 'manual') return false;
      return this.setPaused(false, 'manual');
    }
    return this.setPaused(true, source);
  }

  async exitToMenu() {
    if (this.exiting) return;
    this.exiting = true;
    this.levelEnded = true;
    this.paused = true;
    this.pauseReason = null;
    clearTimeout(this.toastTimer);
    this.toastTimer = null;
    if (this.vcToast) this.vcToast.classList.remove('on');
    this.wrong = false;
    if (this.el.warn) this.el.warn.classList.remove('on');
    if (this.el.crash) this.el.crash.classList.remove('on');
    this.horn.reset();
    this.controls.reset();
    this.touch?.releaseAll();
    if (this.el.paused) this.el.paused.style.display = 'none';
    if (this.levelHud) {
      this.levelHud.style.display = 'none';
      this.levelHud.innerHTML = '';
    }
    delete document.body.dataset.paused;
    this.onPauseChange?.(false, null);
    document.querySelectorAll('.vr-result').forEach(node => node.remove());
    this.audio.setState('MENU');
    crazyGames.gameplayStop();

    if (this.mp && this.mp.roomId) {
      try {
        await this.mp.leaveRoom();
      } catch {
        // Proceed back to menu even if network departure fails.
      }
    }

    this.mpRoom = null;
    this.mpRoomId = null;
    this.mpFinished = false;
    this.mpFinishMs = 0;
    this.level = null;
    this.levelIndex = null;
    this.levelTime = 0;
    this.crashes = 0;
    this.remote.clear();
    this.seenRemoteHorns.clear();
    this.traffic.setRemotePlayers([]);
    this.exiting = false;
    if (this.menu) this.menu.show();
    else this.enterMenu();
  }

  loop(t) {
    const dt = Math.min((t - this.last) / 1000, 0.05);
    this.last = t;
    if (!this.contextLost) {
      if (this.inGarage || this.inMenu) {
        this.garage.update(dt);
        this.renderer.render(this.garage.scene, this.garage.camera);
      } else if (!this.paused) {
        this.step(dt);
      }
    }
    this._scheduleNext();
  }

  _scheduleNext() {
    if (!this.isSoftwareGl) {
      requestAnimationFrame(t2 => this.loop(t2));
      return;
    }
    const gl = this.renderer.getContext();
    const sync = gl && gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (gl && gl.flush) gl.flush();
    const poll = () => {
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) setTimeout(poll, 6);
      else {
        if (sync) gl.deleteSync(sync);
        setTimeout(() => this.loop(performance.now()), 70);
      }
    };
    setTimeout(poll, 6);
  }

  step(dt) {
    this.adapt(dt);
    const p = this.phys;
    const input = { ...this.controls.state };
    if (this.level?.weather === 'Rain') input.steer *= 0.82;
    p.update(dt, input);
    if (p.wallHit) {
      this.rig.bump(Math.min(p.wallHit / 4, 1));
      if (this.level) this.crashes++;
    }
    const h = this.traffic.update(dt, p);
    if (h) {
      if (this.level) this.crashes++;
      if (h.head) {
        p.speed *= 0.3; p.x += h.pushX; p.latV = h.side * 3;
        this.rig.bump(1); this.flashCrash();
      } else {
        if (h.rear) p.speed = Math.min(p.speed, h.cSpeed) * 0.7;
        else p.speed *= 0.92;
        p.x += h.pushX; p.latV = h.side * 2.5;
        this.rig.bump(Math.min(h.sev / 10, 1));
      }
    }
    this.road.update(dt, p.speed);
    this.updateRain(dt, p);
    const hornState = this.horn.update(dt);
    this.vehicle.hornFlash = hornState.flash;
    this.vehicle.update(dt, p);
    this.rig.update(dt, p, this.vehicle);
    this.tod.update(dt, p);
    if (this.level && this.level.weather === 'Fog') { this.scene.fog.near = 12; this.scene.fog.far = 155; }
    if (this.mpRoom && this.mpRoom.weather === 'Fog') { this.scene.fog.near = 12; this.scene.fog.far = 155; }
    if (!this.levelEnded) this.audio.update(p);

    // Live distance milestones, sustained high-speed bonus, and daily challenge rewards
    if (!this.inMenu && !this.levelEnded) {
      const rewardEvents = this.runRewards.update(dt, p.speed, Math.max(0, p.distance));
      for (const ev of rewardEvents) this._awardLive(ev.label, ev.amount);
    }

    if (this.level && !this.levelEnded) this.updateLevel(dt);
    if (this.mpRoom && !this.levelEnded) this.updateMultiplayer(dt);
    this.hud();
    this.render(dt);
  }

  _resetRunState() {
    this.applySelectedCar();
    const effSpec = this.store ? this.store.getEffectiveSpec() : this.vehicle.spec;
    this.phys = new VehiclePhysics(effSpec);
    this.phys.x = START_X;
    this.tach = new Tach(this.el.tach, effSpec);
    this.runRewards = new RunRewardTracker(this.store?.getProfile().daily?.claimed || false);
  }

  begin(index) {
    this.inGarage = false;
    this.levelIndex = index;
    this.level = index === null ? null : LEVELS[index];
    this.levelTime = 0;
    this.crashes = 0;
    this.levelEnded = false;
    this.paused = false;
    this.pauseReason = null;
    this.exiting = false;
    this.inMenu = false;
    delete document.body.dataset.paused;
    this.controls.reset();
    this.touch?.releaseAll();
    this.onPauseChange?.(false, null);
    this._resetRunState();
    this.traffic.overtakes = 0;
    this.traffic.cars.forEach(c => { c.active = false; c.mesh.visible = false; });
    this.traffic.setDensity(this.level ? this.level.density : 1);
    this.traffic.cars.forEach((c, k) => k < [8, 14, 22][this.traffic.density] && this.traffic.spawn(c, 0, true));
    this.rainMesh.visible = this.level?.weather === 'Rain';
    if (this.level?.weather === 'Night' || this.level?.weather === 'Fog') this.tod.set('night', true);
    else if (this.level?.weather === 'Sunset' || this.level?.weather === 'Rain') this.tod.set('sunset', true);
    else this.tod.set('morning', true);
    this.mpRoom = null; this.mpRoomId = null; this.mpFinished = false; this.mpFinishMs = 0;
    this.remote.clear(); this.seenRemoteHorns.clear(); this.traffic.setRemotePlayers([]); this.horn.reset();
    this.levelHud.style.display = this.level ? 'block' : 'none';
    this.el.paused.style.display = 'none';
    this.start();
    this.last = performance.now();
    this.audio.beginSession();
    crazyGames.gameplayStart();
    this.el.traf.textContent = 'TRAFFIC: ' + NAMES[this.traffic.density];
    document.body.dataset.state = 'playing';
  }

  beginMultiplayer(roomId, room) {
    this.inGarage = false;
    this.levelIndex = null;
    this.level = null;
    this.mpRoomId = roomId;
    this.mpRoom = room;
    this.mpFinished = false;
    this.mpFinishMs = 0;
    this.levelTime = 0;
    this.crashes = 0;
    this.levelEnded = false;
    this.paused = false;
    this.pauseReason = null;
    this.exiting = false;
    this.inMenu = false;
    delete document.body.dataset.paused;
    this.controls.reset();
    this.touch?.releaseAll();
    this.onPauseChange?.(false, null);
    this._resetRunState();
    this.remote.clear();
    this.seenRemoteHorns.clear();
    this.traffic.setRemotePlayers([]);
    this.horn.reset();
    this.traffic.overtakes = 0;
    this.traffic.cars.forEach(c => { c.active = false; c.mesh.visible = false; });
    this.traffic.setDensity(room.density ?? 1);
    this.traffic.cars.forEach((c, k) => k < [8, 14, 22][this.traffic.density] && this.traffic.spawn(c, 0, true));
    this.rainMesh.visible = room.weather === 'Rain';
    if (room.weather === 'Night' || room.weather === 'Fog') this.tod.set('night', true);
    else if (room.weather === 'Sunset' || room.weather === 'Rain') this.tod.set('sunset', true);
    else this.tod.set('morning', true);
    this.levelHud.style.display = 'block';
    this.el.paused.style.display = 'none';
    this.start();
    this.last = performance.now();
    this.audio.beginSession();
    crazyGames.gameplayStart();
    this.el.traf.textContent = 'TRAFFIC: ' + NAMES[this.traffic.density];
    document.body.dataset.state = 'multiplayer';
    if (this.mp) {
      this.syncAppearanceToMultiplayer();
      this.mp.pushTelemetry({ x: this.phys.x, latV: 0, distance: 0, speed: 0, steer: 0, brake: 0, finished: false, finishTimeMs: 0, hornSeq: this.horn.seq, hornMs: 0 }, true);
    }
  }

  endMultiplayerToLobby() {
    this.mpRoom = null; this.mpRoomId = null; this.mpFinished = false; this.levelEnded = true;
    this.paused = true; this.pauseReason = null; this.inMenu = true;
    delete document.body.dataset.paused;
    this.remote.clear(); this.seenRemoteHorns.clear(); this.traffic.setRemotePlayers([]); this.horn.reset();
    this.controls.reset(); this.touch?.releaseAll();
    this.onPauseChange?.(false, null);
    this.levelHud.style.display = 'none'; this.el.paused.style.display = 'none';
    this.audio.setState('MENU');
    crazyGames.gameplayStop();
  }

  updateMultiplayer(dt) {
    this.levelTime += dt;
    const p = this.phys;
    const isFree = this.mpRoom.mode === 'free';
    const target = isFree ? 0 : (this.mpRoom.targetDistance || 2000);
    if (!isFree && !this.mpFinished && p.distance >= target) {
      this.mpFinished = true;
      this.mpFinishMs = Math.round(this.levelTime * 1000);
    }
    if (this.mp) {
      this.mp.pushTelemetry({
        x: p.x, latV: p.latV, distance: p.distance, speed: p.speed, steer: p.steer, brake: p.brake,
        finished: this.mpFinished, finishTimeMs: this.mpFinishMs,
        hornSeq: this.horn.seq, hornMs: this.horn.active ? 450 : 0,
      }, this.mpFinished);
      const snap = this.mp.getSnapshot();
      const myUid = snap.user?.uid;
      const nowMs = Date.now();
      const merged = snap.players.map(pl => pl.uid === myUid ? { ...pl, distance: p.distance, speed: p.speed, finished: this.mpFinished, finishTimeMs: this.mpFinishMs } : pl);

      const remoteObstacles = [];
      for (const pl of merged) {
        if (!pl || !pl.uid || pl.uid === myUid) continue;
        const ageSec = Math.max(0, (nowMs - (pl._recvMs || nowMs)) / 1000);
        const pose = predictRemotePose(pl, p.distance, ageSec);
        remoteObstacles.push({ x: pose.x, z: pose.z, speed: pose.speed, len: 4.5, wid: 1.9, dir: 1 });
        const seq = pl.hornSeq || 0;
        const prevSeq = this.seenRemoteHorns.get(pl.uid);
        if (prevSeq === undefined) {
          this.seenRemoteHorns.set(pl.uid, seq);
        } else if (seq !== prevSeq && seq > 0) {
          this.seenRemoteHorns.set(pl.uid, seq);
          if (Math.abs(pose.z) < 160) {
            const distGain = Math.max(0.18, 0.52 * (1 - Math.abs(pose.z) / 170));
            this.audio.playRemoteHorn(Math.min(0.8, (pl.hornMs || 450) / 1000), distGain);
            this.traffic.onHorn({ x: pose.x, z: pose.z, speed: pose.speed });
          }
        }
      }
      this.traffic.setRemotePlayers(remoteObstacles);
      this.remote.sync(merged, myUid, nowMs);
      this.remote.update(dt, p, nowMs);

      if (isFree) {
        this.levelHud.innerHTML = `<b>ROOM ${this.mpRoomId} · FREE DRIVE TOGETHER</b><span>${Math.max(1, merged.length)} RACERS · ${(Math.max(0, p.distance) / 1000).toFixed(2)} km</span>`;
        return;
      }
      const standings = computeStandings(merged);
      const mine = standings.find(pl => pl.uid === myUid);
      const rank = mine ? mine.rank : 1;
      const leader = standings[0];
      const gap = leader && myUid && leader.uid !== myUid ? ` · LEAD ${Math.round(leader.distance - p.distance)}m` : '';
      this.levelHud.innerHTML = `<b>ROOM ${this.mpRoomId} · ${formatOrdinal(rank)} / ${Math.max(1, standings.length)}</b><span>${(Math.max(0, p.distance) / 1000).toFixed(2)} / ${(target / 1000).toFixed(1)} km · ${formatRaceTime(this.levelTime * 1000)}${gap}</span>`;

      if (this.mpFinished) {
        this.levelEnded = true;
        this.paused = true;
        this.pauseReason = null;
        delete document.body.dataset.paused;
        this.controls.reset();
        this.touch?.releaseAll();
        this.onPauseChange?.(false, null);
        this.el.paused.style.display = 'none';
        this.audio.setState('LEVEL_COMPLETED');
        crazyGames.gameplayStop();

        const mpRes = settleMultiplayerResult({
          standings, myUid, finished: true, disconnected: false, mode: 'race', playerCount: standings.length,
        });
        for (const item of mpRes.items) {
          this.runRewards.addMultiplayerBonus(item.amount, item.label);
          if (this.store) this.store.addCredits(item.amount);
        }
        const summary = this.runRewards.summarize();
        if (this.store) {
          this.store.recordRunProgress({
            distanceM: p.distance,
            overtakes: this.traffic.overtakes,
            dailyCompleted: summary.dailyCompleted,
            mpOutcome: mpRes.outcome,
          });
        }
        if (snap.isHost && standings.every(pl => pl.finished)) this.mp.finishRoom().catch(() => {});
        if (this.mpUI) this.mpUI.showResult(standings, myUid, { maxSpeed: p.maxSpeed, overtakes: this.traffic.overtakes }, target, summary);
      }
    }
  }

  updateRain(dt, p) {
    if (!this.rainMesh.visible) return;
    const a = this.rainPositions;
    for (let i = 0; i < this.rainCount; i++) {
      const j = i * 6;
      let x = a[j], y = a[j + 1] - 30 * dt, z = a[j + 2] + Math.max(0, p.speed) * dt * 0.35;
      if (y < 0) { x = (Math.random() - 0.5) * 42; y = 24 + Math.random() * 14; z = -70 + Math.random() * 95; }
      a[j] = x; a[j + 1] = y; a[j + 2] = z; a[j + 3] = x - 0.12; a[j + 4] = y - 1.1; a[j + 5] = z + 0.18;
    }
    this.rainGeo.attributes.position.needsUpdate = true;
    this.rainMesh.position.x = p.x;
  }

  updateLevel(dt) {
    this.levelTime += dt;
    const stats = { distance: Math.max(0, this.phys.distance), maxSpeed: this.phys.maxSpeed, overtakes: this.traffic.overtakes, time: this.levelTime, crashes: this.crashes };
    const parts = goalProgress(this.level, stats);
    this.levelHud.innerHTML = `<b>LEVEL ${this.levelIndex + 1} · ${this.level.name.toUpperCase()}</b><span>${parts.map(x => `${x.label}: ${x.current}/${x.target}`).join('  ·  ')}</span>`;
    if (this.crashes > this.level.crashes) { this.finishLevel(false, stats, `Too many crashes. Limit: ${this.level.crashes}.`); return; }
    if (isLevelComplete(this.level, stats)) this.finishLevel(true, stats);
  }

  finishLevel(won, stats, reason = '') {
    if (this.levelEnded) return;
    this.levelEnded = true;
    this.paused = true;
    this.pauseReason = null;
    delete document.body.dataset.paused;
    this.horn.reset();
    this.controls.reset();
    this.touch?.releaseAll();
    this.onPauseChange?.(false, null);
    this.el.paused.style.display = 'none';
    this.audio.setState(won ? 'LEVEL_COMPLETED' : 'LEVEL_FAILED');
    crazyGames.gameplayStop();

    if (won && this.levelIndex !== null) {
      const alreadyDone = this.store?.getProfile().completedLevels.includes(this.levelIndex);
      const ev = this.runRewards.addLevelBonus(this.levelIndex, alreadyDone);
      if (ev && this.store) this.store.addCredits(ev.amount);
    }
    const summary = this.runRewards.summarize();
    if (this.store) {
      this.store.recordRunProgress({
        distanceM: stats.distance,
        overtakes: stats.overtakes,
        dailyCompleted: summary.dailyCompleted,
        levelCompleted: won ? this.levelIndex : null,
      });
    }
    if (this.menu) {
      if (won) this.menu.complete(this.levelIndex, stats, summary);
      else this.menu.failed(this.levelIndex, stats, reason, summary);
    }
  }

  enterMenu() {
    this.inMenu = true;
    this.inGarage = false;
    this.paused = false;
    this.pauseReason = null;
    delete document.body.dataset.paused;
    this.horn.reset();
    this.controls.reset();
    this.touch?.releaseAll();
    this.onPauseChange?.(false, null);
    this.audio.setState('MENU');
    crazyGames.gameplayStop();
    if (this.levelHud) this.levelHud.style.display = 'none';
    if (this.el.paused) this.el.paused.style.display = 'none';
    if (this.store) {
      const car = this.store.getSelectedCar();
      const custom = this.store.getCarCustomization(car.id);
      this.garage.setCar(car, custom);
    }
    this.garage.setMode('menu');
    this.garage.resize(innerWidth, innerHeight);
    document.body.dataset.state = 'menu';
    this._syncVcHud();
    this.start();
    this.last = performance.now();
  }

  flashCrash() {
    const c = this.el.crash;
    c.classList.remove('on');
    void c.offsetWidth;
    c.classList.add('on');
  }

  adapt(dt) {
    if (this.isSoftwareGl) return;
    this.slow = dt > 0.026 ? this.slow + dt : Math.max(0, this.slow - dt);
    if (this.slow > 2 && this.pr > 1) {
      this.pr = Math.max(1, this.pr - 0.25);
      this.renderer.setPixelRatio(this.pr);
      this.resize();
      this.slow = 0;
    }
  }

  hud() {
    const k = Math.round(Math.abs(this.phys.speed) * 3.6);
    if (k !== this.shown) { this.shown = k; this.el.kmh.textContent = k; }
    this.el.dist.textContent = (Math.max(this.phys.distance, 0) / 1000).toFixed(2) + ' km';
    if (!this.rig.cockpit) this.tach.draw(this.phys.tx);
    const wrong = this.phys.x * SIDE < -0.4 && Math.abs(this.phys.speed) > 2;
    if (wrong !== this.wrong) { this.wrong = wrong; this.el.warn.classList.toggle('on', wrong); }
    if (this.touch) this.touch.sync(this.phys.tx);
  }

  render(dt = 0.016) {
    if (this.contextLost) return;
    if (this.inGarage || this.inMenu) {
      this.renderer.render(this.garage.scene, this.garage.camera);
    } else if (this.fxOn && this.fx) {
      this.fx.render(dt, Math.abs(this.phys.speed) * 3.6);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
