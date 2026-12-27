// VOLT RUSH audio: procedural premium supercar engine + exhaust, with road/wind ambience.
// Everything is synthesised with Web Audio (no external files). Audio can only start after a user gesture.
//
// A central state controller decides what may be heard:
//   MENU            -> silent
//   PLAYING         -> engine, exhaust, road and wind are live and follow rpm / throttle / gear / speed
//   PAUSED          -> silent (resumes with a short fade-in)
//   LEVEL_COMPLETED -> silent, locked: nothing can restart the engine until a new session begins
//   LEVEL_FAILED    -> silent, locked: nothing can restart the engine until a new session begins
export const AudioState = Object.freeze({ MENU: 'MENU', PLAYING: 'PLAYING', PAUSED: 'PAUSED', LEVEL_COMPLETED: 'LEVEL_COMPLETED', LEVEL_FAILED: 'LEVEL_FAILED' });

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const STOP_TC = 0.012;        // seconds: time constant of the stop fade (-60 dB in ~85 ms, click-free)
const MASTER = 0.72;

// Periodic wave for a V8: fundamental = crank frequency (rpm/120). Harmonic 8 is the firing order and carries most of the
// energy, half-orders add the lope/burble, upper harmonics roll off smoothly (no buzzy square/saw edge).
function engineWave(c) {
  const N = 64, re = new Float32Array(N + 1), im = new Float32Array(N + 1);
  for (let n = 4; n <= N; n++) {
    let a;
    if (n === 8) a = 0.6;                                      // firing order: kept moderate so phones still get a full-bodied tone
    else if (n % 8 === 0) a = 1 / Math.pow(n / 8, 0.8);        // its multiples
    else if (n % 4 === 0) a = 0.32 / Math.pow(n / 4, 0.9);    // cross-plane half orders: the deep burble
    else if (n % 2 === 0) a = 0.11;
    else a = 0.06;
    a /= 1 + n / 42;
    const ph = (n * n * 0.7391) % (Math.PI * 2);               // fixed pseudo-random phases keep the waveform round
    re[n] = a * Math.cos(ph); im[n] = a * Math.sin(ph);
  }
  return c.createPeriodicWave(re, im);
}
function softCurve(k = 1.5) {
  const n = 1024, cv = new Float32Array(n), d = Math.tanh(k);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; cv[i] = Math.tanh(k * x) / d; }
  return cv;
}
function pinkBuffer(c, seconds) {
  const len = Math.floor(c.sampleRate * seconds), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .96900 * b2 + w * .1538520;
    b3 = .86650 * b3 + w * .3104856; b4 = .55000 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .0168980;
    d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * .5362) * 0.11; b6 = w * .115926;
  }
  return b;
}

export class EngineAudio {
  constructor(opts = {}) {
    this.ctx = null; this.nodes = null; this.ready = false;
    this.state = AudioState.MENU; this.session = 0;
    this.createContext = opts.createContext || (() => { const AC = window.AudioContext || window.webkitAudioContext; return AC ? new AC() : null; });
    this.suspendWhenIdle = opts.suspendWhenIdle !== false;   // free the audio thread while silent
    this.idle = opts.idleRpm || 900; this.redline = opts.redlineRpm || 7200;
    this.hushDelay = opts.hushDelayMs ?? 300; this.oneShots = new Set(); this.idleTimer = null; this.lastResume = 0;
    this.hornVolume = 0.75; this.muted = false; this.platformMuted = false; this.muteListeners = new Set();
    this.hornVoice = null; this.remoteHorns = new Set();
    try {
      const savedVol = localStorage.getItem('vr-horn-vol');
      if (savedVol !== null) this.hornVolume = clamp(Number(savedVol), 0, 1);
      this.muted = localStorage.getItem('vr-muted') === '1';
    } catch (e) { /* storage optional */ }
    this.resetEngineState();
  }
  get effectivelyMuted() { return this.muted || this.platformMuted; }
  onMuteChange(fn) {
    if (typeof fn !== 'function') return () => {};
    this.muteListeners.add(fn);
    return () => this.muteListeners.delete(fn);
  }
  emitMute() {
    for (const fn of this.muteListeners) fn(this.effectivelyMuted, this.platformMuted, this.muted);
  }
  get offline() { return !!(this.ctx && typeof this.ctx.startRendering === 'function'); }
  resetEngineState() {
    this.lastThrottle = 0; this.lastGear = null; this.burbleBudget = 0; this.nextBurble = 0; this.liftTime = -9;
    this.thr = 0; this.rpmSm = this.idle;
  }

  // ---- context / graph -------------------------------------------------------------------------------------------
  unlock() {
    if (this.ready) { this.wake(); return; }
    try {
      const c = this.ctx = this.createContext(); if (!c) return;
      this.build(c); this.ready = true;
      this.wake();
      if (this.state === AudioState.PLAYING) this.startEngineAudio();   // gameplay began before the first gesture finished
    } catch (e) { this.ready = false; }
  }
  wake() { if (this.ctx && !this.offline && this.ctx.state !== 'running' && this.ctx.state !== 'closed') this.ctx.resume().catch(() => {}); }
  build(c) {
    const out = c.createGain(); out.gain.value = this.effectivelyMuted ? 0 : MASTER; out.connect(c.destination);
    const comp = c.createDynamicsCompressor();                 // safety limiter: no clipping on any device
    comp.threshold.value = -12; comp.knee.value = 10; comp.ratio.value = 8; comp.attack.value = 0.004; comp.release.value = 0.16; comp.connect(out);
    const gate = c.createGain(); gate.gain.value = 0; gate.connect(comp);   // everything gameplay-related sits behind this gate
    const hornBus = c.createGain(); hornBus.gain.value = this.hornVolume; hornBus.connect(gate);
    // tone shaping for phones and headphones: no sub rumble that small speakers cannot play, warm low-mids, tamed highs
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 48; hp.Q.value = 0.6;
    const warm = c.createBiquadFilter(); warm.type = 'lowshelf'; warm.frequency.value = 170; warm.gain.value = 3.5;
    const dip = c.createBiquadFilter(); dip.type = 'peaking'; dip.frequency.value = 2600; dip.Q.value = 0.8; dip.gain.value = -4;
    const top = c.createBiquadFilter(); top.type = 'lowpass'; top.frequency.value = 5200; top.Q.value = 0.5;
    const duck = c.createGain(); duck.gain.value = 1;          // brief dips during gear changes
    hp.connect(warm); warm.connect(dip); dip.connect(top); top.connect(duck); duck.connect(gate);
    const shaper = c.createWaveShaper(); shaper.curve = softCurve(1.5); shaper.oversample = '2x'; shaper.connect(hp);
    const engineMix = c.createGain(); engineMix.gain.value = 0.2; engineMix.connect(shaper);
    const burbleBus = c.createGain(); burbleBus.gain.value = 1;
    const burbleLp = c.createBiquadFilter(); burbleLp.type = 'lowpass'; burbleLp.frequency.value = 850; burbleBus.connect(burbleLp); burbleLp.connect(hp);

    const wave = engineWave(c), noiseBuf = this.noiseBuf = pinkBuffer(c, 3);
    const osc = (freq, detune) => { const o = c.createOscillator(); o.setPeriodicWave(wave); o.frequency.value = freq; o.detune.value = detune; o.start(); return o; };
    const noise = () => { const s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(0, Math.random() * 2.5); return s; };
    const filt = (type, f, q) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    const gain = (v = 0) => { const g = c.createGain(); g.gain.value = v; return g; };

    // body: deep, round, always present
    const body = osc(7.5, 0), bodyLp = filt('lowpass', 320, 0.7), bodyG = gain(); body.connect(bodyLp); bodyLp.connect(bodyG); bodyG.connect(engineMix);
    // roar: a slightly detuned second voice through a moving band-pass; grows with rpm and throttle
    const roar = osc(7.5, 9), roarBp = filt('bandpass', 700, 0.7), roarG = gain(); roar.connect(roarBp); roarBp.connect(roarG); roarG.connect(engineMix);
    // sub: second-order sine for chest weight on headphones (the shaper adds audible harmonics for phone speakers)
    const sub = c.createOscillator(); sub.type = 'sine'; sub.frequency.value = 30; const subG = gain(); sub.connect(subG); subG.connect(engineMix); sub.start();
    // lope: slow amplitude wobble at idle that melts away as rpm climbs
    const lope = c.createOscillator(); lope.type = 'sine'; lope.frequency.value = 7.5; const lopeD = gain(); lope.connect(lopeD); lopeD.connect(bodyG.gain); lope.start();
    // intake + exhaust air: soft filtered noise
    const air = noise(), airBp = filt('bandpass', 400, 0.6), airG = gain(); air.connect(airBp); airBp.connect(airG); airG.connect(engineMix);
    const rasp = noise(), raspBp = filt('bandpass', 1500, 0.6), raspG = gain(); rasp.connect(raspBp); raspBp.connect(raspG); raspG.connect(engineMix);
    // ambience: road rumble and wind, quiet and speed driven
    const road = noise(), roadLp = filt('lowpass', 200, 0.5), roadG = gain(); road.connect(roadLp); roadLp.connect(roadG); roadG.connect(gate);
    const wind = noise(), windBp = filt('bandpass', 700, 0.5), windG = gain(); wind.connect(windBp); windBp.connect(windG); windG.connect(gate);

    this.nodes = { out, comp, gate, hornBus, duck, engineMix, burbleBus, body, roar, sub, lope, bodyLp, roarBp, bodyG, roarG, subG, lopeD, airBp, airG, raspBp, raspG, roadLp, roadG, windBp, windG };
  }

  // ---- state controller --------------------------------------------------------------------------------------------
  // Returns false when a transition is refused (e.g. trying to pause/resume behind a result popup).
  setState(next) {
    if (!AudioState[next]) return false;
    const ended = this.state === AudioState.LEVEL_COMPLETED || this.state === AudioState.LEVEL_FAILED;
    if (ended && next !== AudioState.MENU && next !== this.state) return false;   // locked until menu or a brand-new session
    if (next === this.state) { if (next !== AudioState.PLAYING) this.stopAllGameplayAudio(); return true; }
    this.state = next;
    if (next === AudioState.PLAYING) this.startEngineAudio(); else this.stopAllGameplayAudio();
    return true;
  }
  // The only way back to PLAYING after a level ended: a genuinely new gameplay session (start, retry, next level, free drive).
  beginSession() {
    this.session++; this.state = AudioState.PLAYING; this.resetEngineState();
    this.startEngineAudio({ fresh: true });
  }

  startEngineAudio(opts = {}) {
    this.state = AudioState.PLAYING;
    if (!this.ready) return false;                              // unlock() will call this once the context exists
    clearTimeout(this.idleTimer);
    const c = this.ctx, n = this.nodes, now = c.currentTime;
    this.wake();
    this.killOneShots();
    if (opts.fresh || this.lastGear === null) this.resetEngineState();
    this.applyParams(this.idle, 0, 1, 0, true);                // start from calm idle values, never from a previous high-rpm state
    n.duck.gain.cancelScheduledValues(now); n.duck.gain.setValueAtTime(1, now);
    n.gate.gain.cancelScheduledValues(now); n.gate.gain.setValueAtTime(Math.min(n.gate.gain.value, 0.02), now);
    n.gate.gain.linearRampToValueAtTime(1, now + (opts.fresh ? 0.45 : 0.25));
    return true;
  }
  stopEngineAudio() { return this.stopAllGameplayAudio(); }
  // Engine, exhaust, burbles, road and wind all share one gate, so one fast fade silences everything.
  stopAllGameplayAudio() {
    if (this.state === AudioState.PLAYING) this.state = AudioState.MENU;   // stopping implies we are no longer playing
    this.burbleBudget = 0;
    if (!this.ready) return;
    const c = this.ctx, n = this.nodes, now = c.currentTime;
    n.gate.gain.cancelScheduledValues(now); n.gate.gain.setTargetAtTime(0, now, STOP_TC);
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.hush(), this.hushDelay);
  }
  hush() {                                                      // hard silence + tidy-up once the fade has finished
    if (!this.ready || this.state === AudioState.PLAYING) return;
    const n = this.nodes, now = this.ctx.currentTime;
    n.gate.gain.cancelScheduledValues(now); n.gate.gain.setValueAtTime(0, now);
    this.killOneShots();
    if (this.suspendWhenIdle && !this.offline && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }
  killOneShots() {
    this.stopHorn();
    for (const r of [...this.remoteHorns]) { try { r.stop(); } catch (e) {} }
    this.remoteHorns.clear();
    for (const s of [...this.oneShots]) { try { s.stop(); } catch (e) {} }
    this.oneShots.clear();
  }

  // ---- realistic dual-tone car horn (warm F4/A4 European snail horn, balanced with V8 mix) ----------------------
  setHornVolume(v) {
    this.hornVolume = clamp(Number.isFinite(v) ? v : 0.75, 0, 1);
    if (this.nodes?.hornBus && this.ctx) {
      this.nodes.hornBus.gain.setTargetAtTime(this.hornVolume, this.ctx.currentTime, 0.02);
    }
    try { localStorage.setItem('vr-horn-vol', String(this.hornVolume)); } catch (e) { /* ignore */ }
  }
  getHornVolume() { return this.hornVolume; }
  applyMasterGain() {
    if (this.nodes?.out && this.ctx) {
      this.nodes.out.gain.setTargetAtTime(this.effectivelyMuted ? 0 : MASTER, this.ctx.currentTime, 0.02);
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
    try { localStorage.setItem('vr-muted', this.muted ? '1' : '0'); } catch (e) { /* ignore */ }
    this.emitMute();
  }
  createHornVoice(gainScale = 1) {
    const c = this.ctx, n = this.nodes, t = c.currentTime;
    // Dual-tone acoustic frequencies (392 Hz & 494 Hz = classic G4+B4 warm car horn chord)
    const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.setValueAtTime(392, t);
    const o2 = c.createOscillator(); o2.type = 'sawtooth'; o2.frequency.setValueAtTime(494, t);
    const o1b = c.createOscillator(); o1b.type = 'triangle'; o1b.frequency.setValueAtTime(392 * 2, t); o1b.detune.value = -5;
    const o2b = c.createOscillator(); o2b.type = 'triangle'; o2b.frequency.setValueAtTime(494 * 2, t); o2b.detune.value = 6;
    const mix = c.createGain(); mix.gain.value = 1;
    const g1 = c.createGain(); g1.gain.value = 0.24;
    const g2 = c.createGain(); g2.gain.value = 0.22;
    const g1b = c.createGain(); g1b.gain.value = 0.07;
    const g2b = c.createGain(); g2b.gain.value = 0.06;
    // Formant shaping removes buzzy digital edge so it sounds like a real shell horn behind a bumper
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 820; bp.Q.value = 0.65;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2100; lp.Q.value = 0.8;
    const body = c.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 440; body.Q.value = 1.2; body.gain.value = 4.5;
    const env = c.createGain(); env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.62 * clamp(gainScale, 0, 1.2), t + 0.026);

    o1.connect(g1); g1.connect(mix); o2.connect(g2); g2.connect(mix);
    o1b.connect(g1b); g1b.connect(mix); o2b.connect(g2b); g2b.connect(mix);
    mix.connect(bp); bp.connect(body); body.connect(lp); lp.connect(env); env.connect(n.hornBus);
    o1.start(t); o2.start(t); o1b.start(t); o2b.start(t);
    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      const now = c.currentTime;
      env.gain.cancelScheduledValues(now);
      env.gain.setTargetAtTime(0.0001, now, 0.018);
      const end = now + 0.095;
      for (const o of [o1, o2, o1b, o2b]) { try { o.stop(end); } catch (e) {} }
      setTimeout(() => { try { env.disconnect(); lp.disconnect(); body.disconnect(); bp.disconnect(); mix.disconnect(); } catch (e) {} }, 130);
    };
    return { stop, oscs: [o1, o2, o1b, o2b] };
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
  playRemoteHorn(durationSec = 0.45, gainScale = 0.42) {
    if (this.state !== AudioState.PLAYING || !this.ready || this.effectivelyMuted || this.hornVolume <= 0.001) return false;
    const voice = this.createHornVoice(gainScale);
    this.remoteHorns.add(voice);
    const ms = Math.round(clamp(durationSec, 0.15, 1.4) * 1000);
    setTimeout(() => { voice.stop(); this.remoteHorns.delete(voice); }, ms);
    return true;
  }

  // ---- per-frame update ---------------------------------------------------------------------------------------------
  // Convenience wrapper used by the game loop.
  update(phys) {
    if (!phys || !phys.tx) return;
    this.updateEngineAudio(phys.tx.rpm, phys.throttle, phys.tx.gear, { speed: Math.abs(phys.speed || 0), brake: phys.brake || 0 });
  }
  updateEngineAudio(rpm, throttle, gear, extra = {}) {
    if (this.state !== AudioState.PLAYING || !this.ready) return false;   // nothing can restart the engine outside active driving
    const c = this.ctx, now = c.currentTime;
    if (!this.offline && c.state !== 'running' && now - this.lastResume > 1) { this.lastResume = now; this.wake(); }
    rpm = clamp(Number.isFinite(rpm) ? rpm : this.idle, this.idle * 0.8, this.redline * 1.1);
    throttle = clamp(Number.isFinite(throttle) ? throttle : 0, 0, 1);
    const speed = extra.speed || 0;
    this.applyParams(rpm, throttle, gear, speed, false);
    this.events(rpm, throttle, gear, speed, now);
    this.lastThrottle = throttle; this.lastGear = gear;
    return true;
  }
  applyParams(rpm, thr, gear, speed, immediate) {
    const n = this.nodes, now = this.ctx.currentTime;
    const set = (p, v, tc) => { if (immediate) { p.cancelScheduledValues(now); p.setValueAtTime(v, now); } else p.setTargetAtTime(v, now, tc); };
    const rpmN = clamp((rpm - this.idle) / (this.redline - this.idle), 0, 1.1), r = Math.min(rpmN, 1);
    const load = gear === 0 ? 0.3 : 0.38 + 0.62 * thr;            // off-throttle and neutral sound calmer, never stuck at full volume
    const lowGear = gear > 0 ? (6 - gear) / 5 : 0;                // lower gears sound a touch more mechanical
    const drive = clamp(0.3 * r + 0.7 * thr * (0.45 + 0.55 * r), 0, 1);
    set(n.engineMix.gain, 0.17 + 0.83 * drive, 0.08);              // overall level: quiet at idle/off-throttle, full only when revving hard
    const fc = rpm / 120;                                         // crank frequency: pitch follows rpm exactly
    set(n.body.frequency, fc, 0.03); set(n.roar.frequency, fc, 0.03);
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
    const sN = clamp(speed / 70, 0, 1);
    set(n.roadG.gain, 0.085 * Math.pow(sN, 0.8), 0.15); set(n.roadLp.frequency, 140 + sN * 420, 0.15);
    set(n.windG.gain, 0.07 * sN * sN, 0.15); set(n.windBp.frequency, 520 + sN * 1500, 0.15);
  }
  events(rpm, thr, gear, speed, now) {
    const n = this.nodes, rpmN = clamp((rpm - this.idle) / (this.redline - this.idle), 0, 1);
    // throttle lift: a short, limited run of soft burbles that dies away (never continuous popping)
    if (this.lastThrottle - thr > 0.35 && rpm > 3000 && speed > 6) { this.burbleBudget = 2 + Math.round(rpmN * 4); this.liftTime = now; this.nextBurble = now + 0.06; }
    if (this.burbleBudget > 0) {
      if (thr > 0.15 || rpm < 2400 || now - this.liftTime > 1.6) this.burbleBudget = 0;
      else if (now >= this.nextBurble) { this.burble(0.35 + 0.65 * rpmN); this.burbleBudget--; this.nextBurble = now + 0.1 + Math.random() * 0.25; }
    }
    // gear changes: small torque-cut dip, then a gentle burble on downshifts and hard upshifts
    if (this.lastGear !== null && gear !== this.lastGear && gear > 0 && this.lastGear > 0) {
      const up = gear > this.lastGear;
      n.duck.gain.cancelScheduledValues(now); n.duck.gain.setTargetAtTime(up ? 0.5 : 0.7, now, 0.012); n.duck.gain.setTargetAtTime(1, now + 0.09, 0.07);
      if (!up && rpm > 2500) { this.burbleBudget = Math.max(this.burbleBudget, 2); this.liftTime = now; this.nextBurble = now + 0.05; }
      else if (up && thr > 0.5) this.burble(0.3 + 0.4 * rpmN);
    }
  }
  burble(level = 1) {
    if (!this.ready || this.state !== AudioState.PLAYING) return;
    const c = this.ctx, n = this.nodes, t = c.currentTime, bus = n.burbleBus;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(75 + Math.random() * 45, t); o.frequency.exponentialRampToValueAtTime(36, t + 0.13);
    const og = c.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.2 * level, t + 0.01); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 170 + Math.random() * 250; bp.Q.value = 1.4;
    const sg = c.createGain(); sg.gain.setValueAtTime(0.0001, t); sg.gain.exponentialRampToValueAtTime(0.9 * level, t + 0.006); sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    o.connect(og); og.connect(bus); s.connect(bp); bp.connect(sg); sg.connect(bus);
    const done = () => { this.oneShots.delete(o); this.oneShots.delete(s); try { og.disconnect(); sg.disconnect(); bp.disconnect(); } catch (e) {} };
    o.onended = done; this.oneShots.add(o); this.oneShots.add(s);
    o.start(t); o.stop(t + 0.18); s.start(t, Math.random() * 2); s.stop(t + 0.14);
  }
  dispose() { clearTimeout(this.idleTimer); this.killOneShots(); this.state = AudioState.MENU; if (this.ctx) this.ctx.close().catch(() => {}); this.ready = false; }
}
