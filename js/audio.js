// VOLT RUSH audio: sample-based playback using locally bundled CC0 .ogg/.mp3 assets
// (seamless engine loop, dual-tone horn, crash impact).
// Menu background music only plays on the main menu (never during driving).
// Zero procedural oscillator synthesis. Audio only starts after a user gesture.
import { playgama } from './playgama.js';

export const AudioState = Object.freeze({
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  LEVEL_COMPLETED: 'LEVEL_COMPLETED',
  LEVEL_FAILED: 'LEVEL_FAILED',
});

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const STOP_TC = 0.015;
const MASTER = 1.0;
const ENGINE_REF_RPM = 4800; // Pitch reference keeping dual-layer race-car roar deep and thunderous

function pickAudioExt() {
  if (typeof document === 'undefined') return 'ogg';
  const a = document.createElement('audio');
  if (a.canPlayType && a.canPlayType('audio/ogg; codecs="vorbis"')) return 'ogg';
  return 'mp3';
}

const ASSET_NAMES = [
  'engine-loop',
  'horn-loop',
  'crash-hit',
];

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

export class EngineAudio {
  constructor(opts = {}) {
    this.ctx = null;
    this.nodes = null;
    this.ready = false;
    this.assetsLoaded = false;
    this.assetsPromise = null;
    this.buffers = new Map();
    this.sources = null;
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
    comp.threshold.value = -3;
    comp.knee.value = 10;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.008;
    comp.release.value = 0.12;
    comp.connect(out);

    const gate = c.createGain();
    gate.gain.value = 0;
    gate.connect(comp);

    const hornBus = c.createGain();
    hornBus.gain.value = this.hornVolume;
    hornBus.connect(gate);

    const sfxBus = c.createGain();
    sfxBus.gain.value = 0.85;
    sfxBus.connect(comp);

    const duck = c.createGain();
    duck.gain.value = 1;
    duck.connect(gate);

    const engineG = c.createGain(); engineG.gain.value = 0; engineG.connect(duck);
    const engineBody = c.createBiquadFilter(); engineBody.type = 'lowshelf'; engineBody.frequency.value = 145; engineBody.gain.value = 9.0; engineBody.connect(engineG);
    const engineLp = c.createBiquadFilter(); engineLp.type = 'lowpass'; engineLp.frequency.value = 900; engineLp.Q.value = 0.5; engineLp.connect(engineBody);

    this.nodes = { out, comp, gate, hornBus, sfxBus, duck, engineG, engineBody, engineLp };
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
      if (this.state === AudioState.PLAYING) {
        this._ensureLoopSources();
      }
    });
    return this.assetsPromise;
  }

  _findEngineLoopWindow(buf) {
    if (!buf || buf.duration < 0.6 || typeof buf.getChannelData !== 'function') {
      return { start: 0, end: buf ? buf.duration : 0 };
    }
    const sr = buf.sampleRate || 44100;
    const data = buf.getChannelData(0);
    const n = data.length;
    // OGG Vorbis is gapless and our asset is already phase-locked & equal-power crossfaded.
    if (this.ext === 'ogg' && Math.abs(data[0] - data[n - 1]) < 0.04) {
      return { start: 0, end: buf.duration };
    }
    // MP3 fallback: skip encoder padding and phase-match end to start via short correlation.
    const startIdx = Math.min(n - 1, Math.round(sr * 0.06));
    const probe = Math.min(Math.round(sr * 0.03), Math.floor(n / 8));
    const expectedLen = Math.round(sr * 1.7728);
    const searchLo = Math.max(startIdx + Math.round(sr * 0.8), startIdx + expectedLen - Math.round(sr * 0.08));
    const searchHi = Math.min(n - probe - 1, startIdx + expectedLen + Math.round(sr * 0.08));
    let bestEnd = Math.min(n - 1, startIdx + expectedLen);
    let bestScore = -Infinity;
    for (let e = searchLo; e <= searchHi; e += 1) {
      let s = 0;
      for (let k = 0; k < probe; k += 4) {
        s += data[startIdx + k] * data[e + k];
      }
      if (s > bestScore) {
        bestScore = s;
        bestEnd = e;
      }
    }
    if (bestEnd <= startIdx + Math.round(sr * 0.5)) {
      return { start: 0, end: buf.duration };
    }
    return { start: startIdx / sr, end: bestEnd / sr };
  }

  _ensureLoopSources() {
    if (!this.ctx || !this.nodes || this.sources) return;
    const buf = this.buffers.get('engine-loop');
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const win = this._findEngineLoopWindow(buf);
    if (win.end > win.start) {
      src.loopStart = win.start;
      src.loopEnd = win.end;
    }
    src.connect(this.nodes.engineLp);
    src.start(0, win.start);
    this.sources = { engine: src };
  }

  _ensureMenuAudio() {
    if (this.menuAudio || typeof Audio === 'undefined') return this.menuAudio;
    try {
      const a = new Audio(MENU_MUSIC_URL);
      a.loop = true;
      a.preload = 'auto';
      a.volume = MENU_MUSIC_VOL;
      a.muted = this.effectivelyMuted;
      // Never allow menu music to play outside MENU (e.g., OS media resume during driving).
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

  _stopLoopSources() {
    if (!this.sources) return;
    for (const s of Object.values(this.sources)) {
      if (s) {
        try { s.stop(); s.disconnect(); } catch { /* ignore */ }
      }
    }
    this.sources = null;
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
    this._ensureLoopSources();
    this.killOneShots();
    if (opts.fresh || this.lastGear === null) this.resetEngineState();
    this.applyParams(this.idle, 0, 1, 0, true);
    n.duck.gain.cancelScheduledValues(now);
    n.duck.gain.setValueAtTime(1, now);
    n.gate.gain.cancelScheduledValues(now);
    n.gate.gain.setValueAtTime(Math.min(n.gate.gain.value, 0.02), now);
    n.gate.gain.linearRampToValueAtTime(1, now + (opts.fresh ? 0.4 : 0.2));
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
    this._stopLoopSources();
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
    const buf = this.buffers.get('horn-loop');
    if (!buf || !this.ctx || !this.nodes) return { stop() {} };
    const c = this.ctx;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.55 * clamp(gainScale, 0, 1.2), t + 0.022);
    src.connect(env);
    env.connect(this.nodes.hornBus);
    src.start(t);
    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      const now = c.currentTime;
      env.gain.cancelScheduledValues(now);
      env.gain.setTargetAtTime(0.0001, now, 0.018);
      try { src.stop(now + 0.08); } catch { /* ignore */ }
      setTimeout(() => { try { env.disconnect(); src.disconnect(); } catch { /* ignore */ } }, 120);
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
    // Keep driving audio clean: no automatic remote background horns.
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
    if (!this.sources && this.assetsLoaded) this._ensureLoopSources();
    rpm = clamp(Number.isFinite(rpm) ? rpm : this.idle, this.idle * 0.8, this.redline * 1.1);
    throttle = clamp(Number.isFinite(throttle) ? throttle : 0, 0, 1);
    const speed = extra.speed || 0;
    this.applyParams(rpm, throttle, gear, speed, false);
    this.events(rpm, throttle, gear, speed, now);
    this.lastThrottle = throttle;
    this.lastGear = gear;
    return true;
  }

  applyParams(rpm, thr, gear, speed, immediate) {
    const n = this.nodes;
    const now = this.ctx.currentTime;
    const set = (p, v, tc) => {
      if (immediate) { p.cancelScheduledValues(now); p.setValueAtTime(v, now); }
      else p.setTargetAtTime(v, now, tc);
    };
    const rpmN = clamp((rpm - this.idle) / (this.redline - this.idle), 0, 1.1);
    const r = Math.min(rpmN, 1);
    const load = gear === 0 ? 0.52 : 0.58 + 0.42 * thr;
    const drive = clamp(0.35 * r + 0.65 * thr * (0.50 + 0.50 * r), 0, 1);
    set(n.engineG.gain, (0.72 + 0.68 * drive) * (0.82 + 0.18 * load), 0.065);
    set(n.engineLp.frequency, 520 + r * 780 + thr * 300, 0.065);
    if (this.sources?.engine) {
      const rate = clamp(rpm / ENGINE_REF_RPM, 0.46, 1.52);
      set(this.sources.engine.playbackRate, rate, 0.045);
    }
  }

  events(_rpm, _thr, gear, _speed, now) {
    const n = this.nodes;
    if (this.lastGear !== null && gear !== this.lastGear && gear > 0 && this.lastGear > 0) {
      const up = gear > this.lastGear;
      n.duck.gain.cancelScheduledValues(now);
      n.duck.gain.setTargetAtTime(up ? 0.72 : 0.85, now, 0.012);
      n.duck.gain.setTargetAtTime(1, now + 0.08, 0.06);
    }
  }

  dispose() {
    clearTimeout(this.idleTimer);
    this._stopMenuMusic();
    this._stopLoopSources();
    this.killOneShots();
    this.state = AudioState.MENU;
    if (this.ctx) this.ctx.close().catch(() => {});
    this.ready = false;
  }
}
