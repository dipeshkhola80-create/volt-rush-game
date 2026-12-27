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
import { START_X } from './lanes.js';
import { EngineAudio } from './audio.js';
import { LEVELS, goalProgress, isLevelComplete } from './levels.js';
import { RemoteRacers } from './remote-racers.js';
import { computeStandings, formatOrdinal, formatRaceTime, predictRemotePose } from './mp-logic.js';
import { HornController } from './horn-logic.js';
import { RunRewardTracker, settleMultiplayerResult } from './economy.js';
import { encodeCustomizationSummary } from './catalog.js';
import { crazyGames } from './crazygames.js';
import { playgama } from './playgama.js';
import { formatGearBadge, getShiftPrompt, rpmPercent } from './hud-logic.js';
import { CITY_CHALLENGES, loadCityProgress, saveCityProgress } from './city-data.js';
import { detectDefaultGraphicsQuality, getGraphicsPreset } from './gameplay-systems.js';
import { trackRaceStart, trackCrash } from './analytics.js';
import {
  TOLL_COST_VC,
  FUEL_MAX,
  FUEL_EMPTY_MAX_SPEED_MS,
  pickNextTollDistance,
  computeFuelBurn,
  computeRefuelStep,
  isLowFuel,
} from './toll-fuel.js';
import {
  LEADERBOARD_ID_DISTANCE,
  REVIVE_PLACEMENT,
  REVIVE_PROTECTION_SEC,
  formatLeaderboardDistance,
  isRewardedReviveEligible,
  resolveRewardedReviveOutcome,
  shouldSubmitLeaderboard,
} from './run-end-rules.js';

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
    const savedSettings = this.store?.getProfile?.().settings || {};
    this.graphicsQuality = savedSettings.graphicsQuality || detectDefaultGraphicsQuality({
      isTouch: document.body.classList.contains('touch'),
      isSoftwareGl,
      deviceMemory: navigator.deviceMemory || 4,
      hardwareConcurrency: navigator.hardwareConcurrency || 4,
    });
    this.weatherMode = savedSettings.weather || 'clear';
    this.photoMode = false;
    this.photoYaw = 0.55;
    this.photoPitch = 0.22;
    this.photoDist = 7.4;
    this.lastGearLabel = '';
    this.gearFlashTimer = null;
    this.saveToastTimer = null;

    this.renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.touch = null;
    const initPreset = getGraphicsPreset(this.graphicsQuality);
    this.pr = isSoftwareGl ? 1 : Math.min(devicePixelRatio, initPreset.maxPixelRatio);
    this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = !isSoftwareGl && initPreset.shadows;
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
    // Defer heavy post-processing, scenery, showroom garage, city world & remote racers
    // until after the menu is usable so the first frame shows ONLY the starter car + road.
    this.fx = null;
    this.fxOn = false;
    this.road = new Road(this.scene, { deferScenery: true });

    const startCar = this.store ? this.store.getSelectedCar() : null;
    const startCustom = this.store ? this.store.getCarCustomization() : null;

    this.vehicle = new Vehicle(startCar, this.env, startCustom);
    this.vehicle.root.position.set(START_X, 0, 0);
    this.vehicle.root.rotation.set(0, 0, 0);
    this.scene.add(this.vehicle.root);

    this.traffic = null;
    this.tod = new TimeOfDay(this);
    this.phys = null;
    this.rig = new CameraRig(this.camera);
    this.controls = null;
    this.createTouchControls = null;
    this.gameplayInitialized = false;
    this.sessionActive = false;
    this.hasStartedGameplay = false;
    this.hintStarted = false;
    this.hintTimer = null;
    this.audio = new EngineAudio();
    this.runElapsed = 0;
    this.lastCrashTrackAt = -10;
    this.reviveUsed = false;
    this.invulnTimer = 0;
    this.awaitingRevive = false;
    this.runDistanceSubmitted = false;
    this.lastRunDistance = 0;
    this.cockpitSystems = { lowBeam: false, highBeam: false, hazards: false, wipersOn: false };
    this.parkHold = false;
    this.menuCamT = 0;
    this.menuParallaxX = 0;
    this.menuParallaxY = 0;
    this.bgWarmStarted = false;

    this.garage = null;
    this.inGarage = false;

    this.cityWorld = null;
    this.city = null;
    this.inCity = false;

    this.level = null;
    this.levelIndex = null;
    this.levelTime = 0;
    this.crashes = 0;
    this.levelEnded = true;
    this.menu = null;
    this.inMenu = true;
    this.levelHud = document.getElementById('levelhud');
    this.vcHud = document.getElementById('vc-hud');
    this.vcToast = document.getElementById('vc-toast');
    this.toastTimer = null;
    this.nextTollAtM = pickNextTollDistance(0);
    this.tollPaidThisPass = false;
    this.prevTollZ = null;
    this.fuel = this.store ? this.store.getCarFuel() : FUEL_MAX;
    this.refuelSessionCost = 0;
    this.wasInPetrolRing = false;
    this.lowFuelWarned = false;
    this.lastTollBumpKey = '';

    this.remote = null;
    this.mp = null;
    this.mpUI = null;
    this.mpRoom = null;
    this.mpRoomId = null;
    this.mpFinished = false;
    this.mpFinishMs = 0;
    this.seenRemoteHorns = new Map();
    this.runRewards = new RunRewardTracker(this.store?.getProfile().daily?.claimed || false);

    this.horn = new HornController();
    this.horn.onStart = seq => {
      if (!this.sessionActive || this.isInputBlocked()) return;
      this.audio.startHorn();
      if (this.inCity && this.city) {
        this.city.onHorn?.();
      } else if (this.traffic && this.phys) {
        this.traffic.onHorn({ x: this.phys.x, z: 0, speed: this.phys.speed });
      }
      if (this.mp && this.mpRoom && !this.levelEnded && this.phys) {
        this.mp.pushTelemetry({
          x: this.phys.x, latV: this.phys.latV, distance: this.phys.distance,
          speed: this.phys.speed, steer: this.phys.steer, brake: this.phys.brake,
          finished: this.mpFinished, finishTimeMs: this.mpFinishMs,
          hornSeq: seq, hornMs: 450,
        }, true);
      }
    };
    this.horn.onPulse = () => {
      if (!this.sessionActive || this.isInputBlocked()) return;
      if (this.inCity && this.city) {
        this.city.onHorn?.();
      } else if (this.traffic && this.phys) {
        this.traffic.onHorn({ x: this.phys.x, z: 0, speed: this.phys.speed });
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
      gearBadge: document.getElementById('gear-badge'),
      gearKmh: document.getElementById('gear-kmh'),
      rpmFill: document.getElementById('rpm-fill'),
      shiftPrompt: document.getElementById('shift-prompt'),
      ebrakeBtn: document.getElementById('hud-ebrake'),
      reviveShield: document.getElementById('revive-shield'),
      ckHorn: document.getElementById('ck-horn'),
      ckLow: document.getElementById('ck-lowbeam'),
      ckHigh: document.getElementById('ck-highbeam'),
      ckWipers: document.getElementById('ck-wipers'),
      ckHazards: document.getElementById('ck-hazards'),
      ckMusic: document.getElementById('ck-music'),
      prndKnob: document.getElementById('prnd-knob'),
      prndBtns: Array.from(document.querySelectorAll('#cockpit-prnd .prnd-btn')),
      gearFlash: document.getElementById('gear-flash'),
      saveToast: document.getElementById('save-toast'),
      nitroFill: document.getElementById('nitro-fill'),
      fuelFill: document.getElementById('fuel-fill'),
      fuelPct: document.getElementById('fuel-pct'),
      lowFuelWarn: document.getElementById('low-fuel-warn'),
      photoUi: document.getElementById('photo-ui'),
    };
    this.mirrorFrame = 0;
    this.wrong = false;
    this.tach = null;

    if (this.store) {
      this.store.subscribe(() => this._syncVcHud());
      this._syncVcHud();
    }

    this.running = false;
    this.paused = false;
    this.pauseReason = null;
    this.onPauseChange = null;
    this.exiting = false;
    this.last = 0;
    this.slow = 0;
    this.shown = -1;
    addEventListener('resize', () => this.resize());
    this.tod.set('morning', true);
    this.vehicle.cockpit.group.visible = false;
    this.vehicle.setCockpitView(false);
    this._updateMenuCamera(0);
    document.body.dataset.state = 'menu';
    this.resize();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.setPaused(true, 'auto');
    });
    addEventListener('blur', () => {
      this.setPaused(true, 'auto');
    });
    this.tod.update(0, { x: START_X });
    this.render();
    this.start();
  }

  async _importWithRetry(loader, retries = 1) {
    try {
      return await loader();
    } catch (err) {
      if (retries <= 0) throw err;
      await new Promise(resolve => setTimeout(resolve, 250));
      return loader();
    }
  }

  async ensureEffects() {
    if (this.fx || this.isSoftwareGl) return this.fx;
    if (this._fxPromise) return this._fxPromise;
    this._fxPromise = this._importWithRetry(() => import('./effects.js')).then(({ Effects }) => {
      try {
        this.fx = new Effects(this.renderer, this.scene, this.camera);
        this.fx.setSize(Math.max(1, innerWidth), Math.max(1, innerHeight), this.pr);
        this.fxOn = true;
      } catch {
        this.fx = null;
        this.fxOn = false;
      }
      return this.fx;
    }).catch(() => {
      this.fx = null;
      this.fxOn = false;
      return null;
    }).finally(() => {
      this._fxPromise = null;
    });
    return this._fxPromise;
  }

  async ensureGarage() {
    if (this.garage) return this.garage;
    if (this._garagePromise) return this._garagePromise;
    this._garagePromise = this._importWithRetry(() => import('./garage.js')).then(({ GarageShowroom }) => {
      this.garage = new GarageShowroom(this.env);
      this.garage.resize(Math.max(1, innerWidth), Math.max(1, innerHeight));
      return this.garage;
    }).catch(() => null).finally(() => {
      this._garagePromise = null;
    });
    return this._garagePromise;
  }

  async ensureCityWorld() {
    if (this.cityWorld) return this.cityWorld;
    if (this._cityWorldPromise) return this._cityWorldPromise;
    this._cityWorldPromise = this._importWithRetry(() => import('./city-world.js')).then(({ CityWorld }) => {
      this.cityWorld = new CityWorld(this.scene);
      this.cityWorld.group.visible = false;
      return this.cityWorld;
    }).catch(() => null).finally(() => {
      this._cityWorldPromise = null;
    });
    return this._cityWorldPromise;
  }

  ensureRemote() {
    if (this.remote) return this.remote;
    this.remote = new RemoteRacers(this.scene, this.env);
    return this.remote;
  }

  // Loads road scenery, post-processing & optional cloud sync progressively after the menu is usable.
  // Garage showroom and City World load lazily on demand (with their loading overlay) to keep initial load fast.
  warmBackgroundAssets() {
    if (this.bgWarmStarted) return;
    this.bgWarmStarted = true;
    const schedule = (fn, delay = 220) => {
      setTimeout(() => {
        if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, { timeout: 1200 });
        else fn();
      }, delay);
    };
    const steps = [
      () => this.road?.ensureScenery(),
      () => this.ensureEffects(),
      () => this.store?.initCloudSync?.(),
    ];
    const runNext = idx => {
      if (idx >= steps.length) return;
      schedule(() => {
        try {
          Promise.resolve(steps[idx]()).catch(() => {});
        } catch { /* background warmup never breaks gameplay */ }
        runNext(idx + 1);
      }, idx === 0 ? 180 : 350);
    };
    runNext(0);
  }

  setMenuParallax(nx, ny) {
    this.menuParallaxX = nx;
    this.menuParallaxY = ny;
  }

  _updateMenuCamera(dt = 0) {
    this.menuCamT += dt;
    const aspect = this.camera.aspect || 16 / 9;
    const portrait = aspect < 0.9;
    // Camera sits at -Z looking toward +Z, so screen-left is +X and screen-right is -X.
    // Shifting lookX to +X pushes the starter car cleanly into the open right half of the viewport.
    const drift = Math.sin(this.menuCamT * 0.28) * 0.05;
    const yaw = (portrait ? -0.42 : -0.58) + drift + this.menuParallaxX * 0.07;
    const pitch = (portrait ? 0.16 : 0.13) - this.menuParallaxY * 0.03;
    const dist = portrait ? 10.2 : 7.8;
    const lookX = START_X + (portrait ? 0 : 1.65);
    const lookY = portrait ? 0.6 : 0.72;
    const lookZ = portrait ? 0 : -0.25;
    const cx = START_X + (portrait ? 0 : 0.4) + Math.sin(yaw) * Math.cos(pitch) * dist;
    const cy = Math.max(0.95, Math.sin(pitch) * dist + 0.62);
    const cz = -Math.cos(yaw) * Math.cos(pitch) * dist;
    this.camera.fov = portrait ? 48 : 42;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(lookX, lookY, lookZ);
    this.camera.updateProjectionMatrix();
  }

  // Initializes traffic, driving controls, touch controls and callbacks strictly on first player start.
  _ensureGameplaySystems() {
    if (this.gameplayInitialized) return;
    this.gameplayInitialized = true;

    this.traffic = new Traffic(this.scene, this.env);
    this.traffic.onOvertake = id => {
      if (!this.sessionActive || this.inMenu || this.inGarage || this.levelEnded || this.paused) return;
      const ev = this.runRewards.onOvertake(id);
      if (ev) this._awardLive(ev.label, ev.amount);
    };

    this.controls = new Controls();
    this.controls.onCanPause = () => this.sessionActive && this.running && !this.inMenu && !this.inGarage && !this.levelEnded;
    this.controls.onIsBlocked = () => this.isInputBlocked();
    this.controls.onCamera = () => { if (this.isInputBlocked()) return; this.rig.toggle(); this.applyCam(); };
    this.controls.onPause = () => {
      this.togglePause('manual');
    };
    this.controls.onTime = () => { if (this.isInputBlocked()) return; this.tod.next(); };
    this.controls.onFx = () => { if (this.isInputBlocked()) return; if (this.fx) this.fxOn = !this.fxOn; };
    this.controls.onShiftUp = () => {
      if (this.isInputBlocked()) return;
      const p = this.inCity ? this.city : this.phys;
      if (p) p.tx.shift(1, p.speed);
    };
    this.controls.onShiftDown = () => {
      if (this.isInputBlocked()) return;
      const p = this.inCity ? this.city : this.phys;
      if (p) p.tx.shift(-1, p.speed);
    };
    this.controls.onMode = () => {
      if (this.isInputBlocked()) return;
      const p = this.inCity ? this.city : this.phys;
      if (p) p.tx.toggleMode();
    };
    this.controls.onDensity = () => {
      if (this.isInputBlocked() || this.inCity || !this.traffic) return;
      this.el.traf.textContent = 'TRAFFIC: ' + NAMES[(this.traffic.cycle(), this.traffic.density)];
    };
    this.controls.onHornDown = () => {
      if (this.isInputBlocked()) return;
      this.audio.unlock();
      this.horn.press();
    };
    this.controls.onHornUp = () => this.horn.release();
    this.controls.onLowBeam = () => this.toggleLowBeam();
    this.controls.onHighBeam = () => this.toggleHighBeam();
    this.controls.onHazards = () => this.toggleHazards();
    this.controls.onWipers = () => this.toggleWipers();
    this.controls.onPhoto = () => this.togglePhotoMode();
    this.controls.onFullscreen = () => this.toggleFullscreen();

    if (!this.touch && typeof this.createTouchControls === 'function') {
      this.touch = this.createTouchControls(this.controls);
    }
  }

  _startHintTimer() {
    clearTimeout(this.hintTimer);
    this.hintTimer = null;
    const hint = document.getElementById('hint');
    if (!hint) return;
    if (this.store?.getProfile?.().onboarding?.driveHintDone) {
      hint.classList.add('hide');
      return;
    }
    hint.classList.remove('hide');
    this.hintStarted = true;
  }

  applyGraphicsQuality(id, save = true) {
    const preset = getGraphicsPreset(id);
    this.graphicsQuality = preset.id;
    this.pr = this.isSoftwareGl ? 1 : Math.min(devicePixelRatio, preset.maxPixelRatio);
    this.renderer.setPixelRatio(this.pr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && preset.shadows;
    if (this.sun) this.sun.castShadow = !this.isSoftwareGl && preset.shadows;
    this.camera.far = preset.cameraFar;
    this.camera.updateProjectionMatrix();
    this.fxOn = Boolean(this.fx && preset.useEffects && !this.isSoftwareGl);
    this.resize();
    if (save && this.store?.setSetting) this.store.setSetting('graphicsQuality', preset.id);
    return preset;
  }

  setWeather(mode, save = true) {
    const valid = mode === 'rain' || mode === 'fog' ? mode : 'clear';
    this.weatherMode = valid;
    const isRain = valid === 'rain';
    if (this.rainMesh) this.rainMesh.visible = isRain && !this.inMenu && !this.inGarage;
    if (save && this.store?.setSetting) this.store.setSetting('weather', valid);
    return valid;
  }

  cycleWeather() {
    const order = ['clear', 'rain', 'fog'];
    const next = order[(order.indexOf(this.weatherMode) + 1) % order.length];
    return this.setWeather(next, true);
  }

  toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    } catch { /* ignore unsupported fullscreen */ }
  }

  showSaveToast() {
    const el = this.el?.saveToast;
    if (!el) return;
    el.classList.add('on');
    clearTimeout(this.saveToastTimer);
    this.saveToastTimer = setTimeout(() => el.classList.remove('on'), 1800);
  }

  togglePhotoMode() {
    if (this.photoMode) this.exitPhotoMode();
    else this.enterPhotoMode();
  }

  enterPhotoMode() {
    if (!this.sessionActive || this.inMenu || this.inGarage || this.levelEnded) return;
    this.photoMode = true;
    this.paused = true;
    this.pauseReason = 'photo';
    this.controls?.reset();
    this.touch?.releaseAll();
    document.body.dataset.photo = 'true';
    if (this.el.photoUi) this.el.photoUi.hidden = false;
    if (this.el.paused) this.el.paused.style.display = 'none';
    this.vehicle.setCockpitView(false);
    this.vehicle.cockpit.group.visible = false;
    this._updatePhotoCamera();
    this.render(0);
  }

  exitPhotoMode() {
    if (!this.photoMode) return;
    this.photoMode = false;
    this.paused = false;
    this.pauseReason = null;
    delete document.body.dataset.photo;
    if (this.el.photoUi) this.el.photoUi.hidden = true;
    this.applyCam();
    this.last = performance.now();
  }

  _updatePhotoCamera() {
    const target = this.vehicle.root.position;
    const x = target.x + Math.sin(this.photoYaw) * Math.cos(this.photoPitch) * this.photoDist;
    const y = Math.max(0.7, target.y + 1.0 + Math.sin(this.photoPitch) * this.photoDist);
    const z = target.z + Math.cos(this.photoYaw) * Math.cos(this.photoPitch) * this.photoDist;
    this.camera.position.set(x, y, z);
    this.camera.lookAt(target.x, target.y + 0.9, target.z);
    this.camera.fov = 52;
    this.camera.updateProjectionMatrix();
  }

  captureScreenshot() {
    try {
      this.render(0);
      const url = this.renderer.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `volt-rush-${Date.now()}.png`;
      a.click();
      return true;
    } catch {
      return false;
    }
  }

  _stopSessionSystems() {
    this.sessionActive = false;
    this.levelEnded = true;
    this.levelTime = 0;
    this.crashes = 0;
    this.phys = null;
    this.inCity = false;
    if (this.city) this.city.stop();
    if (this.cityWorld) this.cityWorld.group.visible = false;
    if (this.road) this.road.group.visible = true;
    if (this.vehicle?.root) {
      this.vehicle.root.position.set(0, 0, 0);
      this.vehicle.root.rotation.set(0, 0, 0);
    }
    if (this.traffic) {
      this.traffic.overtakes = 0;
      this.traffic.cars.forEach(c => { c.active = false; c.mesh.visible = false; });
      this.traffic.setRemotePlayers([]);
    }
    this.horn.reset();
    this.controls?.reset();
    this.touch?.releaseAll();
    this.invulnTimer = 0;
    this.awaitingRevive = false;
    if (this.vehicle?.root) this.vehicle.root.visible = true;
    if (this.el?.reviveShield) this.el.reviveShield.hidden = true;
    crazyGames.gameplayStop();
  }

  _syncVcHud() {
    if (!this.vcHud || !this.store) return;
    this.vcHud.textContent = `${this.store.getProfile().credits.toLocaleString()} VC`;
  }

  _showToast(text, kind = 'earn', ms = 2200) {
    if (!this.vcToast) return;
    this.vcToast.textContent = text;
    this.vcToast.classList.remove('spend', 'fuel');
    if (kind === 'spend') this.vcToast.classList.add('spend');
    else if (kind === 'fuel') this.vcToast.classList.add('fuel');
    this.vcToast.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.vcToast.classList.remove('on'), ms);
  }

  _awardLive(label, amount) {
    if (!amount || amount <= 0) return;
    if (this.store) this.store.addCredits(amount);
    this._showToast(`+${amount.toLocaleString()} VC · ${label}`, 'earn', 2200);
  }

  applySelectedCar() {
    if (!this.store) return;
    const car = this.store.getSelectedCar();
    const custom = this.store.getCarCustomization(car.id);
    const effSpec = this.store.getEffectiveSpec(car.id);
    this.vehicle.setCar(car, custom, effSpec);
    this.fuel = this.store.getCarFuel(car.id);
    if (this.inGarage && this.garage) this.garage.setCar(car, custom);
    if (this.tach) this.tach = new Tach(this.el.tach, effSpec);
    this.syncAppearanceToMultiplayer();
  }

  syncAppearanceToMultiplayer() {
    if (!this.mp || !this.store) return;
    const car = this.store.getSelectedCar();
    const custom = this.store.getCarCustomization(car.id);
    this.mp.setAppearance({ carId: car.id, ...encodeCustomizationSummary(custom) });
  }

  async enterGarage(carId, custom) {
    const garage = await this.ensureGarage();
    if (!garage) return false;
    this.inGarage = true;
    this.inMenu = true;
    this.paused = false;
    this.pauseReason = null;
    delete document.body.dataset.paused;
    this._stopSessionSystems();
    this.onPauseChange?.(false, null);
    this.audio.setState('MENU');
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
    if (this.garage) this.garage.setMode('menu');
    this.applySelectedCar();
    this.vehicle.root.position.set(START_X, 0, 0);
    this.vehicle.root.rotation.set(0, 0, 0);
    this.vehicle.cockpit.group.visible = false;
    this.vehicle.setCockpitView(false);
    this._updateMenuCamera(0);
    this.render();
  }

  syncCockpitSystems() {
    this.vehicle?.setCockpitSystems(this.cockpitSystems);
    this.vehicle?.syncLights?.();
    const s = this.cockpitSystems;
    if (this.el.ckLow) {
      this.el.ckLow.classList.toggle('active', s.lowBeam);
      this.el.ckLow.setAttribute('aria-pressed', s.lowBeam ? 'true' : 'false');
    }
    if (this.el.ckHigh) {
      this.el.ckHigh.classList.toggle('active', s.highBeam);
      this.el.ckHigh.setAttribute('aria-pressed', s.highBeam ? 'true' : 'false');
    }
    if (this.el.ckWipers) {
      this.el.ckWipers.classList.toggle('active', s.wipersOn);
      this.el.ckWipers.setAttribute('aria-pressed', s.wipersOn ? 'true' : 'false');
    }
    if (this.el.ckHazards) {
      this.el.ckHazards.classList.toggle('active', s.hazards);
      this.el.ckHazards.setAttribute('aria-pressed', s.hazards ? 'true' : 'false');
    }
    if (this.el.ckMusic) {
      const muted = Boolean(this.audio.muted || this.audio.platformMuted);
      this.el.ckMusic.classList.toggle('muted', muted);
      this.el.ckMusic.setAttribute('aria-pressed', muted ? 'false' : 'true');
    }
  }

  toggleLowBeam() {
    if (this.isInputBlocked()) return;
    this.cockpitSystems.lowBeam = !this.cockpitSystems.lowBeam;
    if (!this.cockpitSystems.lowBeam) this.cockpitSystems.highBeam = false;
    this.syncCockpitSystems();
  }

  toggleHighBeam() {
    if (this.isInputBlocked()) return;
    this.cockpitSystems.highBeam = !this.cockpitSystems.highBeam;
    if (this.cockpitSystems.highBeam) this.cockpitSystems.lowBeam = true;
    this.syncCockpitSystems();
  }

  toggleHazards() {
    if (this.isInputBlocked()) return;
    this.cockpitSystems.hazards = !this.cockpitSystems.hazards;
    this.syncCockpitSystems();
  }

  toggleWipers() {
    if (this.isInputBlocked()) return;
    this.cockpitSystems.wipersOn = !this.cockpitSystems.wipersOn;
    this.syncCockpitSystems();
  }

  setPrnd(mode) {
    if (this.isInputBlocked()) return;
    const p = this.inCity ? this.city : this.phys;
    if (!p || !p.tx) return;
    p.tx.selectPrnd(mode);
    this.parkHold = p.tx.gearLock === 'P';
    this.hud();
  }

  applyCam() {
    this.el.cam.textContent = 'CAM: ' + this.rig.name;
    const c = this.rig.cockpit;
    document.body.dataset.cam = c ? 'cockpit' : this.rig.name.toLowerCase();
    this.vehicle.cockpit.group.visible = c;
    this.vehicle.setCockpitView(c);
    this.el.tach.style.display = c ? 'none' : 'block';
    this.el.spd.style.display = c ? 'none' : 'flex';
    const gs = document.getElementById('gear-strip');
    if (gs) gs.style.display = c ? 'grid' : 'none';
    const src = this.inCity && this.city ? this.city : this.phys;
    if (src && this.vehicle) this.rig.update(0.016, src, this.vehicle);
    this.syncCockpitSystems();
  }

  resize() {
    const w = Math.max(1, innerWidth);
    const h = Math.max(1, innerHeight);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.garage) this.garage.resize(w, h);
    if (this.fx) this.fx.setSize(w, h, this.pr);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(t => this.loop(t));
  }

  isInputBlocked() {
    return !this.running || !this.sessionActive || this.paused || this.inMenu || this.inGarage || this.levelEnded || this.exiting;
  }

  setPaused(next, reason = 'manual') {
    if (!this.running || !this.sessionActive || this.inMenu || this.inGarage || this.levelEnded || this.exiting) return false;
    if (next) {
      if (this.paused) {
        if (reason === 'manual' && this.pauseReason !== 'manual') {
          this.pauseReason = 'manual';
          this.onPauseChange?.(true, 'manual');
        } else if (reason === 'platform' && this.pauseReason === 'auto') {
          this.pauseReason = 'platform';
          this.onPauseChange?.(true, 'platform');
        }
        return false;
      }
      this.paused = true;
      this.pauseReason = reason;
      this.horn.reset();
      this.controls?.reset();
      this.touch?.releaseAll();
      this.audio.setState('PAUSED');
      crazyGames.gameplayStop();
      if (this.el.paused) this.el.paused.style.display = 'flex';
      document.body.dataset.paused = 'true';
      this.syncPauseStats();
      this.onPauseChange?.(true, reason);
      return true;
    }
    if (!this.paused) return false;
    if (reason === 'platform' && this.pauseReason !== 'platform') return false;
    this.paused = false;
    this.pauseReason = null;
    this.controls?.reset();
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
    this.submitFinalDistance('exit_to_menu');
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
    this.controls?.reset();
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
    this._stopSessionSystems();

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
    if (this.remote) this.remote.clear();
    this.seenRemoteHorns.clear();
    this.traffic?.setRemotePlayers([]);
    this.exiting = false;
    if (this.menu) this.menu.show();
    else this.enterMenu();
  }

  loop(t) {
    const dt = Math.min((t - this.last) / 1000, 0.05);
    this.last = t;
    if (!this.contextLost) {
      if (this.inGarage && this.garage) {
        this.garage.update(dt);
        this.renderer.render(this.garage.scene, this.garage.camera);
      } else if (this.inMenu) {
        this._updateMenuCamera(dt);
        this.renderer.render(this.scene, this.camera);
      } else if (this.photoMode) {
        this._updatePhotoCamera();
        this.renderer.render(this.scene, this.camera);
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
    if (!this.sessionActive || !this.controls) return;
    if (this.inCity && this.city) {
      this.adapt(dt);
      this.runElapsed += dt;
      const input = { ...this.controls.state };
      const hornState = this.horn.update(dt);
      this.vehicle.hornFlash = hornState.flash;
      if (this.el.ckHorn) this.el.ckHorn.classList.toggle('active', this.horn.active);
      this.city.update(dt, input);
      if (this.city.wallHit > 0 && this.runElapsed - this.lastCrashTrackAt >= 0.4) {
        this.lastCrashTrackAt = this.runElapsed;
        trackCrash({
          distance: this.city.distance,
          mode: this.city.challengeIndex === null ? 'city_free' : 'city_challenge',
          levelIndex: this.city.challengeIndex,
          cause: 'wall',
        });
      }
      this.cityWorld?.update(dt);
      const isRain = this.weatherMode === 'rain';
      if (this.rainMesh) this.rainMesh.visible = isRain;
      if (isRain) this.updateRain(dt, this.city);
      this.tod.update(dt, { x: this.city.x, z: this.city.z });
      if (this.weatherMode === 'fog') { this.scene.fog.near = 14; this.scene.fog.far = 115; }
      if (!this.levelEnded) this.audio.update(this.city);
      this.hud();
      this.render(dt);
      return;
    }
    if (!this.phys || !this.traffic) return;
    this.adapt(dt);
    this.runElapsed += dt;
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.el.reviveShield) {
        if (this.invulnTimer > 0) {
          this.el.reviveShield.hidden = false;
          this.el.reviveShield.textContent = `PROTECTED · ${this.invulnTimer.toFixed(1)}s`;
        } else {
          this.el.reviveShield.hidden = true;
        }
      }
      if (this.vehicle?.root) {
        this.vehicle.root.visible = this.invulnTimer <= 0 || Math.floor(this.invulnTimer * 10) % 2 === 0;
      }
    }
    const protectedNow = this.invulnTimer > 0;
    const p = this.phys;
    this.lastRunDistance = Math.max(this.lastRunDistance, p.distance);
    const input = { ...this.controls.state };
    if (this.level?.weather === 'Rain') input.steer *= 0.82;

    // 3–4 km toll plaza scheduling: activate when approaching nextTollAtM and the plaza segment is far ahead (no pop-in)
    const distM = Math.max(0, p.distance);
    const plazaSegZ = this.road.segs?.[6]?.position?.z ?? 0;
    if (!this.road.tollActive && distM >= this.nextTollAtM - 560 && plazaSegZ < -260) {
      this.road.setTollActive(true);
      this.tollPaidThisPass = false;
      this.prevTollZ = this.road.getTollWorldZ();
    }
    const tollZ = this.road.getTollWorldZ();

    // Check petrol pump forecourt zone so player can steer off-road into the glowing blue ring
    const pumpZone = this.road.getPetrolPumpZone();
    const besidePump = pumpZone && Math.abs(pumpZone.segZ) < 19.5;
    const distToPump = pumpZone ? Math.hypot(p.x - pumpZone.x, pumpZone.z) : 1e9;
    const insidePumpRing = Boolean(pumpZone && distToPump <= pumpZone.radius + 0.7);
    this.road.updatePetrolRing(dt, insidePumpRing);

    // Fuel consumption & empty-tank crawl protection (no hard soft-lock)
    const burn = computeFuelBurn(dt, p.speed, input.throttle, Boolean(input.nitro));
    if (!insidePumpRing && burn > 0) {
      this.fuel = Math.max(0, this.fuel - burn);
      if (this.store) this.store.setCarFuel(this.fuel);
    }
    if (isLowFuel(this.fuel) && !this.lowFuelWarned && !insidePumpRing) {
      this.lowFuelWarned = true;
      this._showToast('LOW FUEL · Visit a Petrol Pump (Blue Ring)', 'fuel', 2800);
    } else if (!isLowFuel(this.fuel)) {
      this.lowFuelWarned = false;
    }

    // Refuel while parked inside the glowing blue petrol pump ring (max 100 VC from 0% to 100%)
    if (insidePumpRing && Math.abs(p.speed) < 4.5 && this.fuel < FUEL_MAX - 0.01) {
      const bal = this.store ? this.store.getProfile().credits : 1000;
      const step = computeRefuelStep(this.fuel, bal, dt);
      if (step.addedFuel > 0) {
        this.fuel = step.nextFuel;
        this.refuelSessionCost += step.costVC;
        if (this.store) {
          if (step.costVC > 0) this.store.spendCredits(step.costVC);
          this.store.setCarFuel(this.fuel, undefined, step.full);
        }
        if (step.full) {
          this._showToast(`TANK FULL · -${this.refuelSessionCost} VC`, 'fuel', 2600);
          this.refuelSessionCost = 0;
        } else {
          this._showToast(`REFUELING ${Math.round(this.fuel)}% · -${this.refuelSessionCost} VC`, 'fuel', 700);
        }
      } else if (step.broke && !this.wasInPetrolRing) {
        this._showToast('Need VC to refuel', 'spend', 2200);
      }
    } else if (!insidePumpRing && this.wasInPetrolRing && this.refuelSessionCost > 0) {
      if (this.store) this.store.setCarFuel(this.fuel, undefined, true);
      this._showToast(`REFUELED ${Math.round(this.fuel)}% · -${this.refuelSessionCost} VC`, 'fuel', 2200);
      this.refuelSessionCost = 0;
    }
    this.wasInPetrolRing = insidePumpRing;

    const physOpts = {
      extraRightLimit: besidePump ? 8.8 : 0,
      maxSpeedCap: this.fuel <= 0.01 ? FUEL_EMPTY_MAX_SPEED_MS : undefined,
    };
    p.update(dt, input, physOpts);

    // Subtle rumble + gentle speed damping when rolling over toll plaza speed bumps
    if (tollZ !== null) {
      for (const bz of [17.5, 13.0, 8.5, -10.5]) {
        const dz = Math.abs(tollZ + bz);
        if (dz < 0.7 && Math.abs(p.speed) > 4) {
          const key = `${Math.round(this.nextTollAtM)}:${bz}`;
          if (this.lastTollBumpKey !== key) {
            this.lastTollBumpKey = key;
            this.rig.bump(Math.min(0.45, Math.abs(p.speed) / 48));
            p.speed *= 0.94;
          }
        }
      }
    }

    const activeMode = this.mpRoom ? 'multiplayer' : (this.level ? 'career' : 'free');
    if (p.wallHit && !protectedNow) {
      this.rig.bump(Math.min(p.wallHit / 4, 1));
      if (this.level) this.crashes++;
      if (this.runElapsed - this.lastCrashTrackAt >= 0.4) {
        this.lastCrashTrackAt = this.runElapsed;
        trackCrash({ distance: p.distance, mode: activeMode, levelIndex: this.levelIndex, cause: 'wall' });
      }
    }
    const h = this.traffic.update(dt, p, this.runElapsed, tollZ);
    if (h && !protectedNow) {
      if (this.level) this.crashes++;
      if (this.runElapsed - this.lastCrashTrackAt >= 0.4) {
        this.lastCrashTrackAt = this.runElapsed;
        trackCrash({ distance: p.distance, mode: activeMode, levelIndex: this.levelIndex, cause: h.head ? 'head_on' : 'traffic' });
      }
      if (h.head) {
        p.speed *= 0.3; p.x += h.pushX; p.latV = h.side * 3;
        this.rig.bump(1); this.flashCrash();
        if (!this.level && !this.mpRoom && !this.inCity && !this.levelEnded) {
          this.handleHighwayCrash(
            { distance: Math.max(0, p.distance), maxSpeed: p.maxSpeed, overtakes: this.traffic.overtakes, time: this.runElapsed, crashes: 1 },
            'Collision on the highway.',
            true
          );
          return;
        }
      } else {
        if (h.rear) p.speed = Math.min(p.speed, h.cSpeed) * 0.7;
        else p.speed *= 0.92;
        p.x += h.pushX; p.latV = h.side * 2.5;
        this.rig.bump(Math.min(h.sev / 10, 1));
      }
    }
    this.road.update(dt, p.speed);
    const nextTollZ = this.road.getTollWorldZ();
    if (nextTollZ !== null) {
      const gateVehicles = [{ x: p.x, z: 0 }];
      for (const c of this.traffic.cars) {
        if (c.active) gateVehicles.push({ x: c.x, z: c.z });
      }
      this.road.updateTollBarricades(dt, gateVehicles);

      // Deduct 100 VC once player passes through the toll barrier line
      if (!this.tollPaidThisPass && this.prevTollZ !== null && this.prevTollZ <= 0.4 && nextTollZ > 0.4) {
        this.tollPaidThisPass = true;
        const charged = this.store ? this.store.spendCredits(TOLL_COST_VC, true) : TOLL_COST_VC;
        if (charged >= TOLL_COST_VC) {
          this._showToast(`-${TOLL_COST_VC} VC · TOLL PLAZA`, 'spend', 2600);
        } else if (charged > 0) {
          this._showToast(`-${charged} VC · TOLL (LOW BALANCE)`, 'spend', 2800);
        } else {
          this._showToast('TOLL PASSED · 0 VC BALANCE', 'spend', 2400);
        }
      }
      // Once toll plaza scrolls safely behind the player, hide it and schedule next toll 3–4 km ahead
      if (this.tollPaidThisPass && nextTollZ > 48) {
        this.road.setTollActive(false);
        this.nextTollAtM = pickNextTollDistance(Math.max(0, p.distance));
        this.prevTollZ = null;
      } else {
        this.prevTollZ = nextTollZ;
      }
    }

    const rainOn = this.level?.weather === 'Rain' || this.weatherMode === 'rain';
    if (this.rainMesh) this.rainMesh.visible = rainOn;
    this.updateRain(dt, p);
    const hornState = this.horn.update(dt);
    this.vehicle.hornFlash = hornState.flash;
    if (this.el.ckHorn) this.el.ckHorn.classList.toggle('active', this.horn.active);
    this.vehicle.update(dt, p);
    this.rig.update(dt, p, this.vehicle);
    this.tod.update(dt, p);
    if (this.weatherMode === 'fog' || this.level?.weather === 'Fog' || this.mpRoom?.weather === 'Fog') {
      this.scene.fog.near = 12;
      this.scene.fog.far = 150;
    }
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
    this.phys.tx.setMode('auto');
    this.phys.x = START_X;
    this.runElapsed = 0;
    this.lastCrashTrackAt = -10;
    this.reviveUsed = false;
    this.invulnTimer = 0;
    this.awaitingRevive = false;
    this.runDistanceSubmitted = false;
    this.lastRunDistance = 0;
    this.parkHold = false;
    this.nextTollAtM = pickNextTollDistance(0);
    this.tollPaidThisPass = false;
    this.prevTollZ = null;
    this.lastTollBumpKey = '';
    this.wasInPetrolRing = false;
    this.refuelSessionCost = 0;
    this.lowFuelWarned = false;
    this.fuel = this.store ? this.store.getCarFuel() : FUEL_MAX;
    this.road?.setTollActive?.(false);
    if (this.vehicle?.root) this.vehicle.root.visible = true;
    if (this.el.reviveShield) this.el.reviveShield.hidden = true;
    this.syncCockpitSystems();
    this.tach = new Tach(this.el.tach, effSpec);
    this.runRewards = new RunRewardTracker(this.store?.getProfile().daily?.claimed || false);
  }

  submitFinalDistance(reason = 'run_end') {
    const allowed = shouldSubmitLeaderboard({
      inCity: this.inCity,
      isMultiplayer: Boolean(this.mpRoom),
      alreadySubmitted: this.runDistanceSubmitted,
      awaitingRevive: this.awaitingRevive,
      leaderboardSupported: playgama.isLeaderboardSupported(),
    });
    if (!allowed) return false;
    const distance = formatLeaderboardDistance(Math.max(this.lastRunDistance, this.phys?.distance || 0));
    this.runDistanceSubmitted = true;
    playgama.submitLeaderboardScore(LEADERBOARD_ID_DISTANCE, distance);
    return reason !== '';
  }

  canOfferRevive() {
    return isRewardedReviveEligible({
      inCity: this.inCity,
      isMultiplayer: Boolean(this.mpRoom),
      reviveUsed: this.reviveUsed,
      rewardedSupported: playgama.isRewardedSupported(),
    });
  }

  async reviveRun() {
    if (!this.canOfferRevive()) {
      return { revived: false, message: 'No ad available' };
    }
    const result = await playgama.showRewarded(REVIVE_PLACEMENT);
    const outcome = resolveRewardedReviveOutcome(result);
    if (!outcome.shouldRevive) {
      return { revived: false, message: outcome.message };
    }

    this.reviveUsed = true;
    this.awaitingRevive = false;
    this.levelEnded = false;
    this.sessionActive = true;
    this.paused = false;
    this.pauseReason = null;
    delete document.body.dataset.paused;
    this.invulnTimer = REVIVE_PROTECTION_SEC;
    if (this.phys) {
      this.phys.latV = 0;
      this.phys.accel = 0;
      this.phys.steer = 0;
      this.phys.speed = Math.max(12, Math.min(this.phys.speed || 18, 22));
      this.phys.x = START_X;
    }
    // Clear nearby traffic around the car so revival is safe and fair.
    if (this.traffic?.cars) {
      for (const c of this.traffic.cars) {
        if (c.active && Math.abs(c.z) < 75) {
          c.active = false;
          c.mesh.visible = false;
        }
      }
    }
    if (this.crashes > 0 && this.level && this.crashes > this.level.crashes) {
      this.crashes = this.level.crashes;
    }
    if (this.el.reviveShield) {
      this.el.reviveShield.hidden = false;
      this.el.reviveShield.textContent = `PROTECTED · ${this.invulnTimer.toFixed(1)}s`;
    }
    this.controls?.reset();
    this.touch?.releaseAll();
    this.audio.beginSession();
    crazyGames.gameplayStart();
    this.last = performance.now();
    this.start();
    return { revived: true, message: '' };
  }

  handleHighwayCrash(stats, reason = '', isFreeDrive = false) {
    if (this.levelEnded) return;
    this.lastRunDistance = Math.max(this.lastRunDistance, stats?.distance || 0);
    this.sessionActive = false;
    this.levelEnded = true;
    this.paused = true;
    this.pauseReason = null;
    delete document.body.dataset.paused;
    this.horn.reset();
    this.controls?.reset();
    this.touch?.releaseAll();
    this.onPauseChange?.(false, null);
    if (this.el.paused) this.el.paused.style.display = 'none';
    if (this.el.reviveShield) this.el.reviveShield.hidden = true;
    this.audio.playCrash?.();
    this.audio.setState('LEVEL_FAILED');
    crazyGames.gameplayStop();

    const canRevive = this.canOfferRevive();
    this.awaitingRevive = canRevive;

    const summary = this.runRewards.summarize();
    const finalizeRun = async () => {
      this.awaitingRevive = false;
      if (this.store && !isFreeDrive) {
        this.store.recordRunProgress({
          distanceM: this.lastRunDistance,
          overtakes: stats.overtakes,
          dailyCompleted: summary.dailyCompleted,
          levelCompleted: null,
        });
      }
      this.submitFinalDistance('crash_final');
      await playgama.showInterstitial('run_end');
    };

    if (!canRevive) {
      finalizeRun();
    }

    if (this.menu) {
      this.menu.failed(this.levelIndex, stats, reason, isFreeDrive ? null : summary, {
        isFreeDrive,
        canRevive,
        onRevive: canRevive ? () => this.reviveRun() : null,
        onFinalize: () => finalizeRun(),
      });
    }
  }

  async beginCity(challengeIndex = null) {
    this._ensureGameplaySystems();
    const [cityWorld] = await Promise.all([
      this.ensureCityWorld(),
      this.ensureEffects(),
    ]);
    if (!cityWorld) return false;
    let CityMode;
    try {
      ({ CityMode } = await this._importWithRetry(() => import('./city-mode.js')));
    } catch {
      return false;
    }
    this.inGarage = false;
    this.inMenu = false;
    this.inCity = true;
    this.level = null;
    this.levelIndex = null;
    this.mpRoom = null;
    this.mpRoomId = null;
    this.levelTime = 0;
    this.runElapsed = 0;
    this.lastCrashTrackAt = -10;
    this.crashes = 0;
    this.levelEnded = false;
    this.sessionActive = true;
    this.hasStartedGameplay = true;
    this.paused = false;
    this.pauseReason = null;
    this.exiting = false;
    delete document.body.dataset.paused;
    this.controls.reset();
    this.touch?.releaseAll();
    this.onPauseChange?.(false, null);

    this.applySelectedCar();
    const effSpec = this.store ? this.store.getEffectiveSpec() : this.vehicle.spec;
    this.tach = new Tach(this.el.tach, effSpec);
    this.phys = null;

    // Hide highway road, traffic, rain & remote players; reveal Open City
    this.road.group.visible = false;
    this.cityWorld.group.visible = true;
    this.traffic.overtakes = 0;
    this.traffic.cars.forEach(c => { c.active = false; c.mesh.visible = false; });
    this.traffic.setRemotePlayers([]);
    if (this.remote) this.remote.clear();
    this.seenRemoteHorns.clear();
    this.rainMesh.visible = false;
    this.horn.reset();

    if (!this.city) this.city = new CityMode(this);
    const ch = typeof challengeIndex === 'number' ? CITY_CHALLENGES[challengeIndex] : null;
    if (ch?.weather === 'Night') this.tod.set('night', true);
    else if (ch?.weather === 'Sunset') this.tod.set('sunset', true);
    else this.tod.set('morning', true);

    this.city.start(challengeIndex, effSpec);
    this.city.tx?.setMode?.('auto');
    this.applyCam();
    if (this.levelHud) this.levelHud.style.display = 'none';
    if (this.el.paused) this.el.paused.style.display = 'none';
    if (this.el.warn) this.el.warn.classList.remove('on');
    this.wrong = false;
    this._startHintTimer();
    this.start();
    this.last = performance.now();
    this.audio.beginSession();
    crazyGames.gameplayStart();
    trackRaceStart({
      mode: challengeIndex === null ? 'city_free' : 'city_challenge',
      levelIndex: challengeIndex,
      carId: this.vehicle?.car?.id || null,
      transmission: this.city?.tx?.mode || 'auto',
    });
    document.body.dataset.state = 'city';
  }

  finishCityChallenge(won, challengeIndex, stats, reason = '') {
    if (this.levelEnded) return;
    this.sessionActive = false;
    this.levelEnded = true;
    this.paused = true;
    this.pauseReason = null;
    delete document.body.dataset.paused;
    this.horn.reset();
    this.controls?.reset();
    this.touch?.releaseAll();
    this.onPauseChange?.(false, null);
    if (this.el.paused) this.el.paused.style.display = 'none';
    this.audio.setState(won ? 'LEVEL_COMPLETED' : 'LEVEL_FAILED');
    crazyGames.gameplayStop();

    const ch = challengeIndex !== null ? CITY_CHALLENGES[challengeIndex] : null;
    let earned = 0;
    if (won && ch) {
      const doneIds = loadCityProgress();
      const firstClear = !doneIds.includes(ch.id);
      if (firstClear) {
        doneIds.push(ch.id);
        saveCityProgress(doneIds);
      }
      earned = firstClear ? ch.rewardVC : Math.round(ch.rewardVC * 0.4);
      if (this.store && earned > 0) this.store.addCredits(earned);
      this.store?.recordCityMission?.(ch.id, {
        stars: stats?.stars || 1,
        time: stats?.time || 0,
        driftScore: stats?.driftScore || 0,
        wallHits: stats?.wallHits || 0,
      });
    }
    if (this.menu?.showCityResult) {
      this.menu.showCityResult(won, challengeIndex, stats, reason, earned);
    }
    playgama.showInterstitial(won ? 'level_complete' : 'run_end');
  }

  begin(index) {
    this._ensureGameplaySystems();
    this.road.ensureScenery();
    this.ensureEffects();
    this.inGarage = false;
    this.inCity = false;
    if (this.city) this.city.stop();
    if (this.cityWorld) this.cityWorld.group.visible = false;
    if (this.road) this.road.group.visible = true;
    this.vehicle.root.position.set(START_X, 0, 0);
    this.vehicle.root.rotation.set(0, 0, 0);
    this.levelIndex = index;
    this.level = index === null ? null : LEVELS[index];
    this.levelTime = 0;
    this.crashes = 0;
    this.levelEnded = false;
    this.sessionActive = true;
    this.hasStartedGameplay = true;
    this.paused = false;
    this.pauseReason = null;
    this.exiting = false;
    this.inMenu = false;
    delete document.body.dataset.paused;
    this.controls.reset();
    this.touch?.releaseAll();
    this.onPauseChange?.(false, null);
    this._resetRunState();
    this.applyCam();
    this.traffic.overtakes = 0;
    this.traffic.cars.forEach(c => { c.active = false; c.mesh.visible = false; });
    this.traffic.setDensity(this.level ? this.level.density : 1);
    this.traffic.spawnInitial(0, 0);
    this.rainMesh.visible = this.level?.weather === 'Rain';
    if (this.level?.weather === 'Night' || this.level?.weather === 'Fog') this.tod.set('night', true);
    else if (this.level?.weather === 'Sunset' || this.level?.weather === 'Rain') this.tod.set('sunset', true);
    else this.tod.set('morning', true);
    this.mpRoom = null; this.mpRoomId = null; this.mpFinished = false; this.mpFinishMs = 0;
    if (this.remote) this.remote.clear();
    this.seenRemoteHorns.clear(); this.traffic.setRemotePlayers([]); this.horn.reset();
    this.levelHud.style.display = this.level ? 'block' : 'none';
    this.el.paused.style.display = 'none';
    this._startHintTimer();
    this.start();
    this.last = performance.now();
    this.audio.beginSession();
    crazyGames.gameplayStart();
    trackRaceStart({
      mode: this.level ? 'career' : 'free',
      levelIndex: this.levelIndex,
      carId: this.vehicle?.car?.id || null,
      transmission: this.phys?.tx?.mode || 'auto',
    });
    this.el.traf.textContent = 'TRAFFIC: ' + NAMES[this.traffic.density];
    document.body.dataset.state = 'playing';
  }

  beginMultiplayer(roomId, room) {
    this._ensureGameplaySystems();
    this.road.ensureScenery();
    this.ensureEffects();
    this.ensureRemote();
    this.inGarage = false;
    this.inCity = false;
    if (this.city) this.city.stop();
    if (this.cityWorld) this.cityWorld.group.visible = false;
    if (this.road) this.road.group.visible = true;
    this.vehicle.root.position.set(START_X, 0, 0);
    this.vehicle.root.rotation.set(0, 0, 0);
    this.levelIndex = null;
    this.level = null;
    this.mpRoomId = roomId;
    this.mpRoom = room;
    this.mpFinished = false;
    this.mpFinishMs = 0;
    this.levelTime = 0;
    this.crashes = 0;
    this.levelEnded = false;
    this.sessionActive = true;
    this.hasStartedGameplay = true;
    this.paused = false;
    this.pauseReason = null;
    this.exiting = false;
    this.inMenu = false;
    delete document.body.dataset.paused;
    this.controls.reset();
    this.touch?.releaseAll();
    this.onPauseChange?.(false, null);
    this._resetRunState();
    this.applyCam();
    this.remote.clear();
    this.seenRemoteHorns.clear();
    this.traffic.setRemotePlayers([]);
    this.horn.reset();
    this.traffic.overtakes = 0;
    this.traffic.cars.forEach(c => { c.active = false; c.mesh.visible = false; });
    this.traffic.setDensity(room.density ?? 1);
    this.traffic.spawnInitial(0, 0);
    this.rainMesh.visible = room.weather === 'Rain';
    if (room.weather === 'Night' || room.weather === 'Fog') this.tod.set('night', true);
    else if (room.weather === 'Sunset' || room.weather === 'Rain') this.tod.set('sunset', true);
    else this.tod.set('morning', true);
    this.levelHud.style.display = 'block';
    this.el.paused.style.display = 'none';
    this._startHintTimer();
    this.start();
    this.last = performance.now();
    this.audio.beginSession();
    crazyGames.gameplayStart();
    trackRaceStart({
      mode: 'multiplayer',
      levelIndex: null,
      carId: this.vehicle?.car?.id || null,
      transmission: this.phys?.tx?.mode || 'auto',
    });
    this.el.traf.textContent = 'TRAFFIC: ' + NAMES[this.traffic.density];
    document.body.dataset.state = 'multiplayer';
    if (this.mp) {
      this.syncAppearanceToMultiplayer();
      this.mp.pushTelemetry({ x: this.phys.x, latV: 0, distance: 0, speed: 0, steer: 0, brake: 0, finished: false, finishTimeMs: 0, hornSeq: this.horn.seq, hornMs: 0 }, true);
    }
  }

  endMultiplayerToLobby() {
    this.mpRoom = null; this.mpRoomId = null; this.mpFinished = false;
    this.paused = true; this.pauseReason = null; this.inMenu = true;
    delete document.body.dataset.paused;
    if (this.remote) this.remote.clear();
    this.seenRemoteHorns.clear();
    this._stopSessionSystems();
    this.onPauseChange?.(false, null);
    this.levelHud.style.display = 'none'; this.el.paused.style.display = 'none';
    this.audio.setState('MENU');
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
        this.sessionActive = false;
        this.levelEnded = true;
        this.paused = true;
        this.pauseReason = null;
        delete document.body.dataset.paused;
        this.controls?.reset();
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
    this.rainMesh.position.z = this.inCity ? (p.z || 0) : 0;
  }

  syncPauseStats() {
    const src = this.inCity && this.city ? this.city : this.phys;
    const set = (id, txt) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };
    const prof = this.store?.getProfile?.();
    if (prof) set('ps-vc', `${prof.credits.toLocaleString()} VC`);
    if (src) {
      set('ps-dist', `${(Math.max(0, src.distance) / 1000).toFixed(2)} km`);
      set('ps-gear', formatGearBadge(src.tx));
      set('ps-rpm', `${Math.round(src.tx?.rpm || 0).toLocaleString()}`);
    }
    const carId = this.vehicle?.car?.id;
    const dmg = this.store?.getCarDamage?.(carId) || 0;
    set('ps-dmg', `${Math.round(dmg)}%`);
    set('ps-drift', `${Math.round(this.city?.driftTotal || prof?.stats?.bestDriftScore || 0).toLocaleString()}`);
    set('ps-time-btn', `TIME: ${(this.tod?.mode || 'day').toUpperCase()}`);
    set('ps-weather-btn', `WEATHER: ${this.weatherMode.toUpperCase()}`);
    set('ps-lights-btn', `LIGHTS: ${this.cockpitSystems.lowBeam ? (this.cockpitSystems.highBeam ? 'HIGH' : 'LOW') : 'OFF'}`);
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
    if (!won) {
      this.handleHighwayCrash(stats, reason, false);
      return;
    }
    this.lastRunDistance = Math.max(this.lastRunDistance, stats?.distance || 0);
    this.awaitingRevive = false;
    this.sessionActive = false;
    this.levelEnded = true;
    this.paused = true;
    this.pauseReason = null;
    delete document.body.dataset.paused;
    this.horn.reset();
    this.controls?.reset();
    this.touch?.releaseAll();
    this.onPauseChange?.(false, null);
    this.el.paused.style.display = 'none';
    if (this.el.reviveShield) this.el.reviveShield.hidden = true;
    this.audio.setState('LEVEL_COMPLETED');
    crazyGames.gameplayStop();

    if (this.levelIndex !== null) {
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
        levelCompleted: this.levelIndex,
      });
    }
    this.submitFinalDistance('level_complete');
    if (this.menu) this.menu.complete(this.levelIndex, stats, summary);
    playgama.showInterstitial('level_complete');
  }

  enterMenu() {
    this.inMenu = true;
    this.inGarage = false;
    this.paused = false;
    this.pauseReason = null;
    delete document.body.dataset.paused;
    this._stopSessionSystems();
    this.onPauseChange?.(false, null);
    this.audio.setState('MENU');
    if (this.levelHud) this.levelHud.style.display = 'none';
    if (this.el.paused) this.el.paused.style.display = 'none';
    this.applySelectedCar();
    this.vehicle.root.position.set(START_X, 0, 0);
    this.vehicle.root.rotation.set(0, 0, 0);
    this.vehicle.cockpit.group.visible = false;
    this.vehicle.setCockpitView(false);
    this.tod.set('morning', true);
    this.tod.update(0, { x: START_X });
    this._updateMenuCamera(0);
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
    const src = this.inCity && this.city ? this.city : this.phys;
    if (!src) return;
    const k = Math.round(Math.abs(src.speed) * 3.6);
    if (k !== this.shown) {
      this.shown = k;
      this.el.kmh.textContent = k;
      if (this.el.gearKmh) this.el.gearKmh.textContent = k;
    }
    this.el.dist.textContent = (Math.max(src.distance, 0) / 1000).toFixed(2) + ' km';
    if (src.distance > 30) {
      const hint = document.getElementById('hint');
      if (hint && !hint.classList.contains('hide')) {
        hint.classList.add('hide');
        this.store?.markOnboarding?.('driveHintDone');
      }
    }
    if (this.el.gearBadge) {
      const gb = formatGearBadge(src.tx);
      if (this.el.gearBadge.textContent !== gb) {
        this.el.gearBadge.textContent = gb;
        if (this.lastGearLabel && this.lastGearLabel !== gb && this.el.gearFlash && !this.inMenu && !this.paused) {
          this.el.gearFlash.textContent = gb;
          this.el.gearFlash.classList.add('on');
          clearTimeout(this.gearFlashTimer);
          this.gearFlashTimer = setTimeout(() => this.el.gearFlash.classList.remove('on'), 900);
        }
        this.lastGearLabel = gb;
      }
      this.el.gearBadge.classList.toggle('manual', src.tx.mode === 'manual');
    }
    if (this.el.rpmFill) {
      const pct = rpmPercent(src.tx, src.s);
      this.el.rpmFill.style.width = pct + '%';
      this.el.rpmFill.classList.toggle('hot', src.tx.rpm > src.s.redline * 0.86);
    }
    if (!this.inCity && this.el.nitroFill) {
      this.el.nitroFill.style.width = '100%';
    }
    if (this.el.shiftPrompt) {
      const sp = getShiftPrompt(src.tx, src.s, src.speed);
      if (sp) {
        this.el.shiftPrompt.hidden = false;
        this.el.shiftPrompt.textContent = sp === 'up' ? 'SHIFT UP ▲ [E]' : 'SHIFT DOWN ▼ [Q]';
        this.el.shiftPrompt.dataset.dir = sp;
      } else {
        this.el.shiftPrompt.hidden = true;
      }
    }
    if (this.el.ebrakeBtn) {
      const active = Boolean(src.ebrake);
      this.el.ebrakeBtn.classList.toggle('active', active);
      this.el.ebrakeBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    if (!this.rig.cockpit && this.tach) this.tach.draw(src.tx);
    // All 4 highway lanes are strictly one-way now, so never flash WRONG WAY.
    if (this.wrong) { this.wrong = false; this.el.warn.classList.remove('on'); }
    // Update compact fuel bar & low-fuel warning
    const fuelPct = Math.round(Math.max(0, Math.min(FUEL_MAX, this.fuel)));
    const low = isLowFuel(this.fuel);
    if (this.el.fuelFill) {
      this.el.fuelFill.style.width = fuelPct + '%';
      this.el.fuelFill.classList.toggle('low', low);
    }
    if (this.el.fuelPct) this.el.fuelPct.textContent = fuelPct + '%';
    if (this.el.lowFuelWarn) this.el.lowFuelWarn.hidden = !low || this.inCity;
    if (this.el.prndBtns?.length && src.tx) {
      const prnd = src.tx.prnd || (src.tx.gear < 0 ? 'R' : src.tx.gear === 0 ? 'N' : 'D');
      this.parkHold = prnd === 'P';
      const idx = { P: 0, R: 1, N: 2, D: 3 }[prnd];
      if (this.el.prndKnob) this.el.prndKnob.style.setProperty('--prnd-idx', String(idx));
      for (const b of this.el.prndBtns) b.classList.toggle('active', b.dataset.prnd === prnd);
    }
    if (this.el.ckMusic) {
      const muted = Boolean(this.audio.muted || this.audio.platformMuted);
      this.el.ckMusic.classList.toggle('muted', muted);
      this.el.ckMusic.setAttribute('aria-pressed', muted ? 'false' : 'true');
    }
    if (this.touch) this.touch.sync(src.tx);
  }

  render(dt = 0.016) {
    if (this.contextLost) return;
    if (this.inGarage && this.garage) {
      this.renderer.render(this.garage.scene, this.garage.camera);
      return;
    }
    if (this.inMenu) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    // Render live rear-view & left side-view mirrors while in cockpit camera
    if (this.rig.cockpit && this.vehicle?.cockpit?.updateMirrors) {
      this.mirrorFrame = (this.mirrorFrame + 1) & 1;
      const isTouch = document.body.classList.contains('touch');
      if (this.isSoftwareGl || !isTouch || this.mirrorFrame === 0) {
        this.vehicle.cockpit.updateMirrors(this.renderer, this.scene, this.vehicle.root);
      }
    }
    const spdSrc = this.inCity && this.city ? this.city : this.phys;
    if (this.fxOn && this.fx) {
      this.fx.render(dt, spdSrc ? Math.abs(spdSrc.speed) * 3.6 : 0);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
