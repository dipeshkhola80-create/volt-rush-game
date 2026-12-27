// VOLT RUSH audio: restores the original procedural cross-plane V8 engine synthesizer
// (body, roar, sub, lope, and soft exhaust air/burble) with road/wind ambience omitted
// so driving stays clean. Menu music plays strictly on the main menu (never during driving).
// Horn and crash impacts use locally bundled .ogg/.mp3 assets. Playgama storage compliant.
import { playgama } from './playgama.js';

export const AudioState = Object.freeze({
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  LEVEL_COMPLETED: 'LEVEL_COMPLETED',
  LEVEL_FAILED: 'LEVEL_FAILED',
});

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const STOP_TC = 0.012; // seconds: time constant of the stop fade (-60 dB in ~85 ms, click-free)
const MASTER = 0.78;

function pickAudioExt() {
  if (typeof document === 'undefined') return 'ogg';
  const a = document.createElement('audio');
  if (a.canPlayType && a.canPlayType('audio/ogg; codecs="vorbis"')) return 'ogg';
  return 'mp3';
}

const ASSET_NAMES = ['horn-loop', 'crash-hit'];
const MENU_MUSIC_URL = './assets/audio/menu-music.mp3';
const MENU_MUSIC_VOL = 0.42;

function readPref(key) {
  if (playgama.enabled) return playgama.dataGet(key);
  try { return localStorage.getItem(key); } catch { return null; }
}

function writePref(key, value) {
  if (playgama.enabled) {
    playgama.dataSet(key, String(value));
    return;
  }
  try { localStorage.setItem(key, String(value)); } catch { /* ignore */ }
}

// Original V8 periodic wave: fundamental = crank frequency (rpm / 120).
// Harmonic 8 is the firing order, half-orders add cross-plane lope/burble, upper harmonics roll off smoothly.
function engineWave(c) {
  const N = 64;
  const re = new Float32Array(N + 1);
  const im = new Float32Array(N + 1);
  for (let n = 4; n <= N; n++) {
    let a;
    if (n === 8) a = 0.6;
    else if (n % 8 === 0) a = 1 / Math.pow(n / 8, 0.8);
    else if (n % 4 === 0) a = 0.32 / Math.pow(n / 4, 0.9);
    else if (n % 2 === 0) a = 0.11;
    else a = 0.06;
    a /= 1 + n / 42;
    const ph = (n * n * 0.7391) % (Math.PI * 2);
    re[n] = a * Math.cos(ph);
    im[n] = a * Math.sin(ph);
  }
  return c.createPeriodicWave(re, im);
}

function softCurve(k = 1.5) {
  const n = 1024;
  const cv = new Float32Array(n);
  const d = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    cv[i] = Math.tanh(k * x) / d;
  }
  return cv;
}

function pinkBuffer(c, seconds) {
  const len = Math.floor(c.sampleRate * seconds);
  const b = c.createBuffer(1, len, c.sampleRate);
  const d = b.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return b;
}

export class EngineAudio {
  constructor(opts = {}) {
    this.ctx = null;
    this.nodes = null;
    this.noiseBuf = null;
    this.ready = false;
    this.assetsLoaded = false;
    this.assetsPromise = null;
    this.buffers = new Map();
    this.menuAudio = null;
    this.ext = pickAudioExt();

    this.state = AudioState.MENU;
    this.session = 0;
    this.createContext = opts.createContext || (() => {
      const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
      return AC ? new AC() : null;
    });
    this.suspendWhenIdle = opts.suspendWhenIdle !== false;
    this.idle = opts.idleRpm || 900;
    this.redline = opts.redlineRpm || 7200;
    this.hushDelay = opts.hushDelayMs ?? 300;
    this.oneShots = new Set();
    this.idleTimer = null;
    this.lastResume = 0;
    this.hornVolume = 0.75;
    this.muted = false;
    this.platformMuted = false;
    this.muteListeners = new Set();
    this.hornVoice = null;
    this.remoteHorns = new Set();

    const savedVol = readPref('vr-horn-vol');
    if (savedVol !== null) this.hornVolume = clamp(Number(savedVol), 0, 1);
    this.muted = readPref('vr-muted') === '1';

    this.resetEngineState();
  }

  get effectivelyMuted() { return this.muted || this.platformMuted; }
  get offline() { return !!(this.ctx && typeof this.ctx.startRendering === 'function'); }

  onMuteChange(fn) {
    if (typeof fn !== 'function') return () => {};
    this.muteListeners.add(fn);
    return () => this.muteListeners.delete(fn);
  }

  emitMute() {
    for (const fn of this.muteListeners) fn(this.effectivelyMuted, this.platformMuted, this.muted);
  }

  resetEngineState() {
    this.lastThrottle = 0;
    this.lastGear = null;
    this.burbleBudget = 0;
    this.nextBurble = 0;
    this.liftTime = -9;
    this.thr = 0;
    this.rpmSm = this.idle;
  }

  unlock() {
    if (this.ready) {
      this.wake();
      if (!this.assetsLoaded && !this.assetsPromise) this._loadAssets();
      return;
    }
    try {
      const c = this.ctx = this.createContext();
      if (!c) return;
      this.build(c);
      this.ready = true;
      this.wake();
      this._loadAssets();
      if (this.state === AudioState.PLAYING) this.startEngineAudio();
      else if (this.state === AudioState.MENU) this._startMenuMusic();
    } catch {
      this.ready = false;
    }
  }

  wake() {
    if (this.ctx && !this.offline && this.ctx.state !== 'running' && this.ctx.state !== 'closed') {
      this.ctx.resume().catch(() => {});
    }
  }

  build(c) {
    const out = c.createGain();
    out.gain.value = this.effectivelyMuted ? 0 : MASTER;
    out.connect(c.destination);

    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 10;
    comp.ratio.value = 8;
    comp.attack.value = 0.004;
    comp.release.value = 0.16;
    comp.connect(out);

    const gate = c.createGain();
    gate.gain.value = 0;
    gate.connect(comp);

    const hornBus = c.createGain();
    hornBus.gain.value = this.hornVolume;
    hornBus.connect(gate);

    const sfxBus = c.createGain();
    sfxBus.gain.value = 0.9;
    sfxBus.connect(comp);

    // Original tone shaping for phones and headphones
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 48; hp.Q.value = 0.6;
    const warm = c.createBiquadFilter(); warm.type = 'lowshelf'; warm.frequency.value = 170; warm.gain.value = 3.5;
    const dip = c.createBiquadFilter(); dip.type = 'peaking'; dip.frequency.value = 2600; dip.Q.value = 0.8; dip.gain.value = -4;
    const top = c.createBiquadFilter(); top.type = 'lowpass'; top.frequency.value = 5200; top.Q.value = 0.5;
    const duck = c.createGain(); duck.gain.value = 1;
    hp.connect(warm); warm.connect(dip); dip.connect(top); top.connect(duck); duck.connect(gate);

    const shaper = c.createWaveShaper(); shaper.curve = softCurve(1.5); shaper.oversample = '2x'; shaper.connect(hp);
    const engineMix = c.createGain(); engineMix.gain.value = 0.2; engineMix.connect(shaper);

    const burbleBus = c.createGain(); burbleBus.gain.value = 1;
    const burbleLp = c.createBiquadFilter(); burbleLp.type = 'lowpass'; burbleLp.frequency.value = 850;
    burbleBus.connect(burbleLp); burbleLp.connect(hp);

    const wave = engineWave(c);
    const noiseBuf = this.noiseBuf = pinkBuffer(c, 3);
    const osc = (freq, detune) => {
      const o = c.createOscillator();
      o.setPeriodicWave(wave);
      o.frequency.value = freq;
      o.detune.value = detune;
      o.start();
      return o;
    };
    const noise = () => {
      const s = c.createBufferSource();
      s.buffer = noiseBuf;
      s.loop = true;
      s.start(0, Math.random() * 2.5);
      return s;
    };
    const filt = (type, f, q) => {
      const b = c.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      return b;
    };
    const gain = (v = 0) => {
      const g = c.createGain();
      g.gain.value = v;
      return g;
    };

    // body: deep, round, always present
    const body = osc(7.5, 0), bodyLp = filt('lowpass', 320, 0.7), bodyG = gain();
    body.connect(bodyLp); bodyLp.connect(bodyG); bodyG.connect(engineMix);
    // roar: slightly detuned second voice through a moving band-pass
    const roar = osc(7.5, 9), roarBp = filt('bandpass', 700, 0.7), roarG = gain();
    roar.connect(roarBp); roarBp.connect(roarG); roarG.connect(engineMix);
    // sub: second-order sine for chest weight
    const sub = c.createOscillator(); sub.type = 'sine'; sub.frequency.value = 30;
    const subG = gain(); sub.connect(subG); subG.connect(engineMix); sub.start();
    // lope: slow amplitude wobble at idle that melts away as rpm climbs
    const lope = c.createOscillator(); lope.type = 'sine'; lope.frequency.value = 7.5;
    const lopeD = gain(); lope.connect(lopeD); lopeD.connect(bodyG.gain); lope.start();
    // subtle intake/exhaust texture (no road/wind background noise)
    const air = noise(), airBp = filt('bandpass', 400, 0.6), airG = gain();
    air.connect(airBp); airBp.connect(airG); airG.connect(engineMix);
    const rasp = noise(), raspBp = filt('bandpass', 1500, 0.6), raspG = gain();
    rasp.connect(raspBp); raspBp.connect(raspG); raspG.connect(engineMix);

    this.nodes = {
      out, comp, gate, hornBus, sfxBus, duck, engineMix, burbleBus,
      body, roar, sub, lope, bodyLp, roarBp, bodyG, roarG, subG, lopeD,
      airBp, airG, raspBp, raspG,
    };
  }

  _loadAssets() {
    if (!this.ctx || this.assetsLoaded || this.assetsPromise) return this.assetsPromise;
    const base = './assets/audio';
    this.assetsPromise = Promise.all(
      ASSET_NAMES.map(async name => {
        try {
          const url = `${base}/${name}.${this.ext}`;
          let resp = await fetch(url);
          if (!resp.ok && this.ext !== 'mp3') {
            resp = await fetch(`${base}/${name}.mp3`);
          }
          if (!resp.ok) return;
          const arr = await resp.arrayBuffer();
          const buf = await this.ctx.decodeAudioData(arr);
          this.buffers.set(name, buf);
        } catch {
          // Missing audio file must never break gameplay.
        }
      })
    ).then(() => {
      this.assetsLoaded = true;
      this.assetsPromise = null;
    });
    return this.assetsPromise;
  }

  _ensureMenuAudio() {
    if (this.menuAudio || typeof Audio === 'undefined') return this.menuAudio;
    try {
      const a = new Audio(MENU_MUSIC_URL);
      a.loop = true;
      a.preload = 'none';
      a.volume = MENU_MUSIC_VOL;
      a.muted = this.effectivelyMuted;
      a.addEventListener('play', () => {
        if (this.state !== AudioState.MENU || this.effectivelyMuted) {
          this._stopMenuMusic();
        }
      });
      this.menuAudio = a;
    } catch {
      this.menuAudio = null;
    }
    return this.menuAudio;
  }

  _startMenuMusic() {
    if (this.state !== AudioState.MENU || this.effectivelyMuted) return;
    const a = this._ensureMenuAudio();
    if (!a) return;
    a.muted = this.effectivelyMuted;
    if (!a.paused) return;
    const p = a.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        if (this.state !== AudioState.MENU || this.effectivelyMuted) {
          this._stopMenuMusic();
        }
      }).catch(() => {});
    }
  }

  _stopMenuMusic() {
    if (!this.menuAudio) return;
    try {
      this.menuAudio.pause();
      this.menuAudio.currentTime = 0;
    } catch { /* ignore */ }
  }

  setState(next) {
    if (!AudioState[next]) return false;
    const ended = this.state === AudioState.LEVEL_COMPLETED || this.state === AudioState.LEVEL_FAILED;
    if (ended && next !== AudioState.MENU && next !== this.state) return false;
    if (next === this.state) {
      if (next !== AudioState.PLAYING) this.stopAllGameplayAudio();
      if (next === AudioState.MENU) this._startMenuMusic();
      return true;
    }
    this.state = next;
    if (next === AudioState.PLAYING) this.startEngineAudio();
    else {
      this.stopAllGameplayAudio();
      if (next === AudioState.MENU) this._startMenuMusic();
      else this._stopMenuMusic();
    }
    return true;
  }

  beginSession() {
    this.session++;
    this.state = AudioState.PLAYING;
    this._stopMenuMusic();
    this.resetEngineState();
    this.startEngineAudio({ fresh: true });
  }

  startEngineAudio(opts = {}) {
    this.state = AudioState.PLAYING;
    this._stopMenuMusic();
    if (!this.ready) return false;
    clearTimeout(this.idleTimer);
    const c = this.ctx;
    const n = this.nodes;
    const now = c.currentTime;
    this.wake();
    if (!this.assetsLoaded && !this.assetsPromise) this._loadAssets();
    this.killOneShots();
    if (opts.fresh || this.lastGear === null) this.resetEngineState();
    this.applyParams(this.idle, 0, 1, 0, true);
    n.duck.gain.cancelScheduledValues(now);
    n.duck.gain.setValueAtTime(1, now);
    n.gate.gain.cancelScheduledValues(now);
    n.gate.gain.setValueAtTime(Math.min(n.gate.gain.value, 0.02), now);
    n.gate.gain.linearRampToValueAtTime(1, now + (opts.fresh ? 0.45 : 0.25));
    return true;
  }

  stopEngineAudio() { return this.stopAllGameplayAudio(); }

  stopAllGameplayAudio() {
    if (this.state === AudioState.PLAYING) this.state = AudioState.MENU;
    this.burbleBudget = 0;
    if (!this.ready) return;
    const c = this.ctx;
    const n = this.nodes;
    const now = c.currentTime;
    n.gate.gain.cancelScheduledValues(now);
    n.gate.gain.setTargetAtTime(0, now, STOP_TC);
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.hush(), this.hushDelay);
  }

  hush() {
    if (!this.ready || this.state === AudioState.PLAYING) return;
    const n = this.nodes;
    const now = this.ctx.currentTime;
    n.gate.gain.cancelScheduledValues(now);
    n.gate.gain.setValueAtTime(0, now);
    this.killOneShots();
    if (this.suspendWhenIdle && !this.offline && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  killOneShots() {
    this.stopHorn();
    for (const r of [...this.remoteHorns]) { try { r.stop(); } catch { /* ignore */ } }
    this.remoteHorns.clear();
    for (const s of [...this.oneShots]) { try { s.stop(); } catch { /* ignore */ } }
    this.oneShots.clear();
  }

  setHornVolume(v) {
    this.hornVolume = clamp(Number.isFinite(v) ? v : 0.75, 0, 1);
    if (this.nodes?.hornBus && this.ctx) {
      this.nodes.hornBus.gain.setTargetAtTime(this.hornVolume, this.ctx.currentTime, 0.02);
    }
    writePref('vr-horn-vol', this.hornVolume);
  }

  getHornVolume() { return this.hornVolume; }

  applyMasterGain() {
    if (this.nodes?.out && this.ctx) {
      this.nodes.out.gain.setTargetAtTime(this.effectivelyMuted ? 0 : MASTER, this.ctx.currentTime, 0.02);
    }
    if (this.menuAudio) {
      this.menuAudio.muted = this.effectivelyMuted;
      if (this.effectivelyMuted) {
        try { this.menuAudio.pause(); } catch { /* ignore */ }
      } else if (this.state === AudioState.MENU) {
        this._startMenuMusic();
      }
    }
    if (this.effectivelyMuted) {
      this.stopHorn();
      for (const v of this.remoteHorns) v.stop();
      this.remoteHorns.clear();
    }
  }

  setPlatformMuted(muted) {
    const next = Boolean(muted);
    if (this.platformMuted === next) return;
    this.platformMuted = next;
    this.applyMasterGain();
    this.emitMute();
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this.applyMasterGain();
    writePref('vr-muted', this.muted ? '1' : '0');
    this.emitMute();
  }

  createHornVoice(gainScale = 1) {
    if (!this.ctx || !this.nodes) return { stop() {} };
    const c = this.ctx;
    const t = c.currentTime;
    const targetGain = 0.55 * clamp(gainScale, 0, 1.2);
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(targetGain, t + 0.022);
    env.connect(this.nodes.hornBus);

    const buf = this.buffers.get('horn-loop');
    const sources = [];
    let filter = null;
    if (buf) {
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(env);
      src.start(t);
      sources.push(src);
    } else {
      // Sustained dual-tone horn fallback (Indian highway/car horn interval)
      filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1850;
      filter.Q.value = 1.2;
      filter.connect(env);
      for (const freq of [392, 494]) {
        const osc = c.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        const g = c.createGain();
        g.gain.value = 0.24;
        osc.connect(g);
        g.connect(filter);
        osc.start(t);
        sources.push(osc);
      }
    }

    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      const now = c.currentTime;
      env.gain.cancelScheduledValues(now);
      env.gain.setTargetAtTime(0.0001, now, 0.018);
      for (const s of sources) {
        try { s.stop(now + 0.08); } catch { /* ignore */ }
      }
      setTimeout(() => {
        try {
          env.disconnect();
          if (filter) filter.disconnect();
          for (const s of sources) s.disconnect();
        } catch { /* ignore */ }
      }, 120);
    };
    return { stop };
  }

  startHorn() {
    if (this.state !== AudioState.PLAYING || !this.ready || this.effectivelyMuted || this.hornVolume <= 0.001) return false;
    if (this.hornVoice) return true;
    this.wake();
    this.hornVoice = this.createHornVoice(1);
    return true;
  }

  stopHorn() {
    if (!this.hornVoice) return;
    this.hornVoice.stop();
    this.hornVoice = null;
  }

  playRemoteHorn(_durationSec = 0.45, _gainScale = 0.42) {
    return false;
  }

  playCrash() {
    if (!this.ready || this.effectivelyMuted) return false;
    const buf = this.buffers.get('crash-hit');
    if (!buf || !this.ctx || !this.nodes) return false;
    this.wake();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = 0.72;
    src.connect(g);
    g.connect(this.nodes.sfxBus);
    src.onended = () => { try { g.disconnect(); src.disconnect(); } catch { /* ignore */ } };
    src.start();
    return true;
  }

  update(phys) {
    if (!phys || !phys.tx) return;
    this.updateEngineAudio(phys.tx.rpm, phys.throttle, phys.tx.gear, { speed: Math.abs(phys.speed || 0), brake: phys.brake || 0 });
  }

  updateEngineAudio(rpm, throttle, gear, extra = {}) {
    if (this.state !== AudioState.PLAYING || !this.ready) return false;
    const c = this.ctx;
    const now = c.currentTime;
    if (!this.offline && c.state !== 'running' && now - this.lastResume > 1) {
      this.lastResume = now;
      this.wake();
    }
    rpm = clamp(Number.isFinite(rpm) ? rpm : this.idle, this.idle * 0.8, this.redline * 1.1);
    throttle = clamp(Number.isFinite(throttle) ? throttle : 0, 0, 1);
    const speed = extra.speed || 0;
    this.applyParams(rpm, throttle, gear, speed, false);
    this.events(rpm, throttle, gear, speed, now);
    this.lastThrottle = throttle;
    this.lastGear = gear;
    return true;
  }

  applyParams(rpm, thr, gear, _speed, immediate) {
    const n = this.nodes;
    const now = this.ctx.currentTime;
    const set = (p, v, tc) => {
      if (immediate) { p.cancelScheduledValues(now); p.setValueAtTime(v, now); }
      else p.setTargetAtTime(v, now, tc);
    };
    const rpmN = clamp((rpm - this.idle) / (this.redline - this.idle), 0, 1.1);
    const r = Math.min(rpmN, 1);
    const load = gear === 0 ? 0.3 : 0.38 + 0.62 * thr;
    const lowGear = gear > 0 ? (6 - gear) / 5 : 0;
    const drive = clamp(0.3 * r + 0.7 * thr * (0.45 + 0.55 * r), 0, 1);
    set(n.engineMix.gain, 0.17 + 0.83 * drive, 0.08);
    const fc = rpm / 120;
    set(n.body.frequency, fc, 0.03);
    set(n.roar.frequency, fc, 0.03);
    set(n.sub.frequency, Math.max(26, rpm / 30), 0.04);
    set(n.lope.frequency, fc, 0.05);
    set(n.lopeD.gain, 0.2 * clamp(1 - (rpm - this.idle) / 1400, 0, 1) * (0.5 + 0.5 * (1 - thr)), 0.08);
    set(n.bodyG.gain, (0.34 - 0.12 * r) * (0.5 + 0.5 * load), 0.06);
    set(n.bodyLp.frequency, 430 + r * 1500 + thr * 500, 0.06);
    set(n.roarG.gain, Math.pow(r, 1.15) * (0.1 + 0.9 * thr) * (0.7 + 0.15 * lowGear), 0.07);
    set(n.roarBp.frequency, 520 + r * 1900, 0.07);
    set(n.subG.gain, (0.07 + 0.08 * r) * (0.45 + 0.55 * load), 0.08);
    set(n.airG.gain, 0.012 + 0.07 * thr * (0.3 + r), 0.09);
    set(n.airBp.frequency, 260 + r * 900, 0.1);
    set(n.raspG.gain, 0.045 * thr * r * r, 0.09);
    set(n.raspBp.frequency, 1100 + r * 900, 0.1);
  }

  events(rpm, thr, gear, speed, now) {
    const n = this.nodes;
    const rpmN = clamp((rpm - this.idle) / (this.redline - this.idle), 0, 1);
    if (this.lastThrottle - thr > 0.35 && rpm > 3000 && speed > 6) {
      this.burbleBudget = 2 + Math.round(rpmN * 4);
      this.liftTime = now;
      this.nextBurble = now + 0.06;
    }
    if (this.burbleBudget > 0) {
      if (thr > 0.15 || rpm < 2400 || now - this.liftTime > 1.6) this.burbleBudget = 0;
      else if (now >= this.nextBurble) {
        this.burble(0.35 + 0.65 * rpmN);
        this.burbleBudget--;
        this.nextBurble = now + 0.1 + Math.random() * 0.25;
      }
    }
    if (this.lastGear !== null && gear !== this.lastGear && gear > 0 && this.lastGear > 0) {
      const up = gear > this.lastGear;
      n.duck.gain.cancelScheduledValues(now);
      n.duck.gain.setTargetAtTime(up ? 0.5 : 0.7, now, 0.012);
      n.duck.gain.setTargetAtTime(1, now + 0.09, 0.07);
      if (!up && rpm > 2500) {
        this.burbleBudget = Math.max(this.burbleBudget, 2);
        this.liftTime = now;
        this.nextBurble = now + 0.05;
      } else if (up && thr > 0.5) {
        this.burble(0.3 + 0.4 * rpmN);
      }
    }
  }

  burble(level = 1) {
    if (!this.ready || this.state !== AudioState.PLAYING || !this.noiseBuf) return;
    const c = this.ctx;
    const n = this.nodes;
    const t = c.currentTime;
    const bus = n.burbleBus;
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(75 + Math.random() * 45, t);
    o.frequency.exponentialRampToValueAtTime(36, t + 0.13);
    const og = c.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(0.2 * level, t + 0.01);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 170 + Math.random() * 250;
    bp.Q.value = 1.4;
    const sg = c.createGain();
    sg.gain.setValueAtTime(0.0001, t);
    sg.gain.exponentialRampToValueAtTime(0.9 * level, t + 0.006);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    o.connect(og); og.connect(bus);
    s.connect(bp); bp.connect(sg); sg.connect(bus);
    const done = () => {
      this.oneShots.delete(o);
      this.oneShots.delete(s);
      try { og.disconnect(); sg.disconnect(); bp.disconnect(); } catch { /* ignore */ }
    };
    o.onended = done;
    this.oneShots.add(o);
    this.oneShots.add(s);
    o.start(t); o.stop(t + 0.18);
    s.start(t, Math.random() * 2); s.stop(t + 0.14);
  }

  dispose() {
    clearTimeout(this.idleTimer);
    this._stopMenuMusic();
    this.killOneShots();
    this.state = AudioState.MENU;
    if (this.ctx) this.ctx.close().catch(() => {});
    this.ready = false;
  }
}
