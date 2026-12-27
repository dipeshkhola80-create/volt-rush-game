// Six-speed clutch-free sequential gearbox + engine model. Gears: -1 = R, 0 = N, 1..6.
// Wheel speed -> engine RPM through the gear ratio; RPM -> torque curve -> drive acceleration.
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export class Transmission {
  constructor(spec) {
    this.s = spec; this.mode = 'auto'; this.gear = 1; this.gearLock = null; this.rpm = spec.idle;
    this.shiftT = 0; this.cool = 0; this.reject = 0; this.limiter = false; this.event = null;
  }
  get label() { return this.gearLock === 'P' ? 'P' : this.gear < 0 ? 'R' : this.gear === 0 ? 'N' : String(this.gear); }
  ratio(g) { return g < 0 ? this.s.reverse * this.s.final : g === 0 ? 0 : this.s.ratios[g - 1] * this.s.final; }
  wheelRpm(v, g) { return Math.abs(v) / (TAU * this.s.wheelR) * 60 * Math.abs(this.ratio(g)); }
  torque(r) { const s = this.s; return clamp(1 - Math.pow((r - s.peak) / s.range, 2), 0.3, 1); }
  setMode(m) {
    this.mode = m;
    this.gearLock = null;
    if (m === 'auto' && this.gear === 0) this.gear = 1;
  }
  toggleMode() { this.setMode(this.mode === 'auto' ? 'manual' : 'auto'); }
  selectPrnd(sel) {
    if (sel === 'P') {
      this.gearLock = 'P';
      this.gear = 0;
    } else if (sel === 'R') {
      this.gearLock = 'R';
      this.mode = 'auto';
      this.gear = -1;
    } else if (sel === 'N') {
      this.gearLock = 'N';
      this.gear = 0;
    } else if (sel === 'D') {
      this.gearLock = null;
      this.mode = 'auto';
      if (this.gear <= 0) this.gear = 1;
    }
    this.shiftT = 0;
    this.cool = 0;
  }
  get prnd() {
    if (this.gearLock === 'P') return 'P';
    if (this.gear < 0) return 'R';
    if (this.gear === 0) return 'N';
    return 'D';
  }
  // Impossible states are refused: reverse only when (nearly) stopped, no forward gear that would over-rev.
  canEngage(g, v) {
    if (g === 0) return true;
    if (g < 0) return v < 2;
    return v >= -2 && this.wheelRpm(v, g) <= this.s.redline;
  }
  shift(dir, v) {
    if (this.mode !== 'manual' || this.cool > 0) return false;   // gear keys do nothing in automatic
    const t = this.gear + dir;
    if (t < -1 || t > 6 || !this.canEngage(t, v)) { this.reject = 0.5; return false; }
    this.gearLock = null;
    this.doShift(t, dir); return true;
  }
  doShift(t, dir) {
    this.gear = t; this.shiftT = this.s.shiftTime * (t === 0 ? 0.2 : 1);
    this.cool = this.shiftT + (this.mode === 'auto' ? 0.5 : 0.05); this.event = dir > 0 ? 'up' : 'down';
  }
  // Returns signed drive acceleration (m/s²; +forward, -reverse), incl. engine braking and rev limiter.
  update(dt, v, thr, brake) {
    const s = this.s; this.cool = Math.max(0, this.cool - dt); this.reject = Math.max(0, this.reject - dt); this.shiftT = Math.max(0, this.shiftT - dt);
    let eThr = thr;
    if (this.gearLock === 'P' || this.gearLock === 'N') {
      this.gear = 0;
    } else if (this.gearLock === 'R') {
      // Explicit Reverse selector: forward/gas pedal drives backward; brake pedal stops.
      this.gear = -1;
      eThr = thr;
    } else if (this.mode === 'auto') {
      if (this.gear <= 0 && thr > 0.05 && v > -0.5) this.gear = 1;
      else if (this.gear > 0 && v < 0.5 && brake > 0.05 && thr < 0.05) this.gear = -1;
      if (this.gear < 0) eThr = brake;                              // brake pedal drives reverse in auto
      else if (this.gear > 0 && this.cool === 0) {
        const g = this.gear, up = 4300 + thr * 2500, dn = 1700 + thr * 1500;
        if (g < 6 && this.rpm > up) this.doShift(g + 1, 1);
        else if (g > 1 && this.rpm < dn && this.wheelRpm(v, g - 1) < 5800) this.doShift(g - 1, -1);
      }
    }
    const g = this.gear, wr = g === 0 ? 0 : this.wheelRpm(v, g);
    let target;
    if (g === 0) target = s.idle + eThr * (s.limiter - s.idle - 300);
    else target = Math.max(s.idle, wr, wr < 2800 ? 2800 * eThr : 0);   // launch slip below 2800 rpm
    const k = g === 0 ? (target > this.rpm ? 8 : 3) : 14;
    this.rpm = Math.min(s.limiter, this.rpm + (target - this.rpm) * (1 - Math.exp(-k * dt)));
    this.limiter = eThr > 0.05 && target >= s.limiter - 20;
    if (g === 0 || this.shiftT > 0) return 0;                      // neutral / torque cut during shift
    const tot = Math.abs(this.ratio(g)), ref = s.ratios[2] * s.final, sgn = g < 0 ? -1 : 1;
    let drive = 0;
    if (eThr > 0.05 && !this.limiter) drive = sgn * Math.min(s.accel * this.torque(this.rpm) * tot / ref * eThr, g < 0 ? s.grip * 0.55 : s.grip);
    else if (eThr < 0.05 && Math.abs(v) > 0.3) drive = -Math.sign(v) * Math.min(s.engBrake * (tot / ref) * (this.rpm / s.redline), 5);
    if (wr > s.limiter) drive -= Math.sign(v) * clamp((wr - s.limiter) / s.limiter * 40, 0, 10); // gear's speed ceiling
    return drive;
  }
}
