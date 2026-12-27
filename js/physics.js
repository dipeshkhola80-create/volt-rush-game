// Road-relative vehicle model: the car stays at world z=0 while the road scrolls past,
// so there is no floating-point drift on an endless highway. Units: metres, seconds.
import { Transmission } from './transmission.js';
export const ROAD_HALF = 7.2;      // LANES * LANE_W / 2
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const approach = (c, t, step) => (c < t ? Math.min(c + step, t) : Math.max(c - step, t));

export class VehiclePhysics {
  constructor(spec) {
    this.s = spec; this.tx = new Transmission(spec);
    this.speed = 0; this.accel = 0;       // m/s (negative = reverse), m/s²
    this.x = 0; this.latV = 0;            // lateral position / velocity
    this.throttle = 0; this.brake = 0; this.ebrake = 0; this.steer = 0;
    this.distance = 0; this.maxSpeed = 0; this.wallHit = 0; this.wallCooldown = 0;
  }
  update(dt, inp, opts = null) {
    const s = this.s, tx = this.tx, v0 = this.speed;
    const parked = tx.gearLock === 'P';
    const eb = inp.ebrake || parked ? 1 : 0;
    this.ebrake = eb;
    // Smoothed pedals and steering: no instant acceleration or steering snap; emergency/park brake engages instantaneously.
    this.throttle = inp.ebrake ? 0 : approach(this.throttle, inp.throttle, dt * (inp.throttle ? 2.6 : 6));
    this.brake = eb ? 1 : approach(this.brake, inp.brake, dt * (inp.brake ? 6 : 9));
    this.steer = approach(this.steer, inp.steer, dt * (inp.steer ? 4.2 : 7));

    // Engine + gearbox decide the drive force; wheel brakes and reverse handling sit on top.
    // Pass 0 brake to tx when e-braking so auto transmission holds gear instead of slamming into Reverse.
    let a = tx.update(dt, v0, parked ? inp.throttle : this.throttle, eb ? 0 : this.brake);
    let v;
    if (eb) {
      const stopDecel = Math.max(s.brake * 2.4, 42);
      const dv = Math.min(Math.abs(v0), stopDecel * dt);
      v = v0 - Math.sign(v0) * dv;
      a = v0 !== 0 ? -Math.sign(v0) * stopDecel : 0;
      this.accel = a;
    } else {
      const explicitRevOrNeutral = tx.mode === 'manual' || tx.gearLock === 'R' || tx.gearLock === 'N';
      if (this.brake > 0) {
        if (v0 > 0.3) a -= s.brake * this.brake;
        else if (v0 < -0.3 && tx.gear <= 0 && explicitRevOrNeutral) a += s.brake * 0.85 * this.brake;
      }
      if (this.throttle > 0 && v0 < -0.3 && tx.gear > 0) a += s.brake * 0.8 * this.throttle; // brake out of reverse roll
      if (this.throttle > 0 && v0 > 0.3 && tx.gear < 0 && explicitRevOrNeutral) a -= s.brake * 0.8 * this.throttle; // brake out of forward roll when in R
      this.accel = a;
      v = v0 + a * dt;
      // Drag and rolling resistance applied separately so they never flip the sign of speed.
      const drag = 0.35 + (tx.gear === 0 ? 0.6 : 0) + s.drag * v * v;
      v -= Math.sign(v) * Math.min(Math.abs(v), drag * dt);
    }
    const maxSpd = opts && Number.isFinite(opts.maxSpeedCap) ? Math.min(s.vmax * 1.02, opts.maxSpeedCap) : s.vmax * 1.02;
    this.speed = clamp(v, -s.rmax, Math.max(0, maxSpd));

    // Lateral motion: needs forward motion, loses agility with speed and weight.
    const grip = clamp(Math.abs(this.speed) / 6, 0, 1) * Math.sign(this.speed || 1);
    const agility = 1 / (1 + (Math.abs(this.speed) / s.vmax) * s.hsDamp);
    const target = this.steer * s.steerRate * agility * grip;
    this.latV += (target - this.latV) * (1 - Math.exp(-s.latResp * dt));
    this.x += this.latV * dt;

    // Barrier contact scrubs speed and bounces the car back; right limit opens beside the petrol pump apron.
    this.wallHit = 0; this.wallCooldown = Math.max(0, this.wallCooldown - dt);
    const leftLim = -(ROAD_HALF - s.halfWidth);
    const extraRight = opts && Number.isFinite(opts.extraRightLimit) ? Math.max(0, opts.extraRightLimit) : 0;
    const rightLim = ROAD_HALF + extraRight - s.halfWidth;
    if (this.x < leftLim || this.x > rightLim) {
      const side = this.x < leftLim ? -1 : 1;
      this.x = side < 0 ? leftLim : rightLim;
      if (this.wallCooldown === 0 && Math.abs(this.latV) > 0.5) { this.speed *= 0.82; this.wallHit = Math.abs(this.latV); this.wallCooldown = 0.4; }
      this.latV = -side * Math.abs(this.latV) * 0.25;
    }
    this.distance += this.speed * dt;
    this.maxSpeed = Math.max(this.maxSpeed, this.speed);
  }
}
