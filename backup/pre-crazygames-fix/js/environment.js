import * as THREE from 'three';
// Time of day: sky dome + sun/moon, fog, lights, exposure, bloom and lamp brightness, blended smoothly between presets.
const C = h => new THREE.Color(h);
export const PRESETS = {
  morning: { label: 'MORNING', top: C(0x3f78c4), hor: C(0xd5e6f4), fog: C(0xd5e6f4), fogNear: 90, fogFar: 430, hemiSky: C(0xbcd4ff), hemiGnd: C(0x6a7a55), hemi: 1.0, sunC: C(0xfff0d0), sun: 2.6, az: -0.9, el: 0.62, exp: 1.0, bloom: 0.08, lamp: 0.5, head: 0.4, spot: 0, stars: 0, ground: C(0x45663a), glow: 0.5 },
  sunset: { label: 'SUNSET', top: C(0x24346b), hor: C(0xff9448), fog: C(0xe58a52), fogNear: 50, fogFar: 380, hemiSky: C(0xffc8a0), hemiGnd: C(0x4a3a30), hemi: 0.85, sunC: C(0xff9a55), sun: 2.8, az: -0.25, el: 0.12, exp: 1.05, bloom: 0.3, lamp: 1.8, head: 1, spot: 12, stars: 0, ground: C(0x3d4428), glow: 1.4 },
  night: { label: 'NIGHT', top: C(0x02040c), hor: C(0x16204a), fog: C(0x0b1228), fogNear: 30, fogFar: 320, hemiSky: C(0x3a4c90), hemiGnd: C(0x0a0a14), hemi: 0.55, sunC: C(0x8da6ff), sun: 0.6, az: 0.5, el: 0.75, exp: 1.1, bloom: 0.55, lamp: 4, head: 2.5, spot: 60, stars: 1, ground: C(0x0f160f), glow: 0.35 }
};
const SKY_VS = 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SKY_FS = 'uniform vec3 top, hor, sunC, sunDir; uniform float glow; varying vec3 vD; void main(){ float h = clamp(vD.y, 0.0, 1.0); vec3 c = mix(hor, top, pow(h, 0.55)); float s = max(dot(normalize(vD), sunDir), 0.0); c += sunC * (pow(s, 6.0) * 0.45 + pow(s, 500.0) * 4.0) * glow; gl_FragColor = vec4(c, 1.0); }';

export class TimeOfDay {
  constructor(g) {
    this.g = g; this.names = Object.keys(PRESETS); this.i = 1; this.dir = new THREE.Vector3(); this.cur = {};
    for (const k in PRESETS.sunset) { const v = PRESETS.sunset[k]; if (v.isColor) this.cur[k] = v.clone(); else if (typeof v === 'number') this.cur[k] = v; }
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 16), new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunDir: { value: this.dir }, glow: { value: 1 } } }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10; g.scene.add(this.sky);
    const pos = []; for (let n = 0; n < 500; n++) { const a = Math.random() * 6.283, e = 0.08 + Math.random() * 1.4; pos.push(Math.cos(e) * Math.cos(a) * 400, Math.sin(e) * 400, Math.cos(e) * Math.sin(a) * 400); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.8, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
    this.stars.frustumCulled = false; g.scene.add(this.stars);
    this.label = document.getElementById('tod'); this.set('sunset', true);
  }
  set(name, instant = false) {
    this.i = this.names.indexOf(name); this.target = PRESETS[name];
    if (instant) for (const k in this.cur) this.cur[k].isColor ? this.cur[k].copy(this.target[k]) : (this.cur[k] = this.target[k]);
    if (this.label) this.label.textContent = 'TIME: ' + this.target.label + ' (N)';
  }
  next() { this.set(this.names[(this.i + 1) % this.names.length]); }
  update(dt, p) {
    const c = this.cur, t = this.target, k = 1 - Math.exp(-dt * 2.2), g = this.g;
    for (const key in c) c[key].isColor ? c[key].lerp(t[key], k) : (c[key] += (t[key] - c[key]) * k);
    const ce = Math.cos(c.el); this.dir.set(ce * Math.sin(c.az), Math.sin(c.el), -ce * Math.cos(c.az));
    g.scene.fog.color.copy(c.fog); g.scene.fog.near = c.fogNear; g.scene.fog.far = c.fogFar;
    g.hemi.color.copy(c.hemiSky); g.hemi.groundColor.copy(c.hemiGnd); g.hemi.intensity = c.hemi;
    g.sun.color.copy(c.sunC); g.sun.intensity = c.sun; g.sun.target.position.set(p.x, 0, 0); g.sun.position.set(p.x + this.dir.x * 60, this.dir.y * 60, this.dir.z * 60);
    g.renderer.toneMappingExposure = c.exp; g.fx.bloom.strength = c.bloom;
    g.road.mats.lamp.color.setRGB(1, 0.88, 0.63).multiplyScalar(c.lamp); g.road.mats.ground.color.copy(c.ground);
    g.vehicle.baseHead = c.head; g.vehicle.baseSpot = c.spot;
    const hf = g.vehicle.hornFlash || 0;
    g.vehicle.head.emissiveIntensity = c.head + hf * 4.8; g.vehicle.spot.intensity = c.spot + hf * 175;
    const u = this.sky.material.uniforms; u.top.value.copy(c.top); u.hor.value.copy(c.hor); u.sunC.value.copy(c.sunC); u.glow.value = c.glow;
    this.sky.position.copy(g.camera.position); this.stars.position.copy(g.camera.position); this.stars.material.opacity = c.stars; this.stars.visible = c.stars > 0.02;
  }
}
