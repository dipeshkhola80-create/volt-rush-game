import * as THREE from 'three';
// Time of day: sky dome with procedural layered clouds + sun/moon, fog, lights, exposure, bloom and lamp brightness.
const C = h => new THREE.Color(h);
export const PRESETS = {
  morning: {
    label: 'DAY',
    top: C(0x1674d8),
    hor: C(0xcbe4f8),
    cloudLit: C(0xffffff),
    cloudShade: C(0x9fb8d4),
    clouds: 1.0,
    fog: C(0xc8dff2),
    fogNear: 120,
    fogFar: 460,
    hemiSky: C(0xc8e4ff),
    hemiGnd: C(0x7d7f7c),
    hemi: 1.25,
    sunC: C(0xfff6e2),
    sun: 2.9,
    az: -0.65,
    el: 0.72,
    exp: 1.02,
    bloom: 0.04,
    lamp: 0.25,
    head: 0.35,
    spot: 0,
    stars: 0,
    ground: C(0x6e7276),
    glow: 0.6,
  },
  sunset: {
    label: 'SUNSET',
    top: C(0x24346b),
    hor: C(0xff9448),
    cloudLit: C(0xffd09a),
    cloudShade: C(0x6b4560),
    clouds: 0.65,
    fog: C(0xe58a52),
    fogNear: 58,
    fogFar: 380,
    hemiSky: C(0xffc8a0),
    hemiGnd: C(0x4a3a30),
    hemi: 0.9,
    sunC: C(0xff9a55),
    sun: 2.8,
    az: -0.25,
    el: 0.14,
    exp: 1.05,
    bloom: 0.26,
    lamp: 1.8,
    head: 1.0,
    spot: 12,
    stars: 0,
    ground: C(0x4a4542),
    glow: 1.4,
  },
  night: {
    label: 'NIGHT',
    top: C(0x02040c),
    hor: C(0x16204a),
    cloudLit: C(0x26365e),
    cloudShade: C(0x0c1224),
    clouds: 0.25,
    fog: C(0x0b1228),
    fogNear: 35,
    fogFar: 320,
    hemiSky: C(0x3a4c90),
    hemiGnd: C(0x14161e),
    hemi: 0.6,
    sunC: C(0x8da6ff),
    sun: 0.65,
    az: 0.5,
    el: 0.75,
    exp: 1.12,
    bloom: 0.52,
    lamp: 4.0,
    head: 2.5,
    spot: 60,
    stars: 1,
    ground: C(0x191b20),
    glow: 0.35,
  },
};

const SKY_VS = `
varying vec3 vD;
void main() {
  vD = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FS = `
uniform vec3 top, hor, sunC, sunDir, cloudLit, cloudShade;
uniform float glow, clouds, time;
varying vec3 vD;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 d = normalize(vD);
  float h = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(hor, top, pow(h, 0.52));

  // Crisp horizon haze band
  float haze = pow(1.0 - h, 5.0) * 0.22;
  c = mix(c, hor, haze);

  // Soft sun disc + atmospheric corona
  float s = max(dot(d, sunDir), 0.0);
  c += sunC * (pow(s, 7.0) * 0.36 + pow(s, 420.0) * 3.2) * glow;

  // Fluffy layered cumulus clouds above horizon
  if (d.y > 0.015 && clouds > 0.01) {
    vec2 uv = d.xz / (d.y + 0.14);
    vec2 drift = vec2(time * 0.008, -time * 0.012);
    float n1 = fbm(uv * 0.95 + drift + vec2(1.9, -0.8));
    float n2 = fbm(uv * 2.05 + drift * 1.4 - vec2(3.7, 2.8));
    float density = smoothstep(0.37, 0.69, n1 * 0.72 + n2 * 0.36);
    float horizonFade = smoothstep(0.015, 0.18, d.y);
    float alpha = density * horizonFade * clouds * 0.96;

    // Bright cumulus sunlit tops with soft slate-blue undersides
    float litFactor = clamp(smoothstep(0.28, 0.70, n1 * 0.68 + n2 * 0.42 + 0.14 * s), 0.0, 1.0);
    vec3 col = mix(cloudShade, cloudLit, litFactor);
    col += sunC * pow(s, 6.0) * 0.18 * glow * (1.0 - density * 0.5);
    c = mix(c, col, alpha);
  }

  gl_FragColor = vec4(c, 1.0);
}`;

export class TimeOfDay {
  constructor(g) {
    this.g = g;
    this.names = Object.keys(PRESETS);
    this.i = 0;
    this.dir = new THREE.Vector3();
    this.cur = {};
    this.time = 0;
    for (const k in PRESETS.morning) {
      const v = PRESETS.morning[k];
      if (v.isColor) this.cur[k] = v.clone();
      else if (typeof v === 'number') this.cur[k] = v;
    }
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(440, 32, 18),
      new THREE.ShaderMaterial({
        vertexShader: SKY_VS,
        fragmentShader: SKY_FS,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color() },
          hor: { value: new THREE.Color() },
          sunC: { value: new THREE.Color() },
          sunDir: { value: this.dir },
          cloudLit: { value: new THREE.Color() },
          cloudShade: { value: new THREE.Color() },
          clouds: { value: 1 },
          glow: { value: 1 },
          time: { value: 0 },
        },
      })
    );
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    g.scene.add(this.sky);

    const pos = [];
    for (let n = 0; n < 500; n++) {
      const a = Math.random() * 6.283;
      const e = 0.08 + Math.random() * 1.4;
      pos.push(Math.cos(e) * Math.cos(a) * 410, Math.sin(e) * 410, Math.cos(e) * Math.sin(a) * 410);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.stars = new THREE.Points(
      sg,
      new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.8, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false })
    );
    this.stars.frustumCulled = false;
    g.scene.add(this.stars);

    this.label = document.getElementById('tod');
    this.set('morning', true);
  }

  set(name, instant = false) {
    const idx = this.names.indexOf(name);
    this.i = idx >= 0 ? idx : 0;
    this.target = PRESETS[this.names[this.i]];
    if (instant) {
      for (const k in this.cur) {
        if (this.cur[k].isColor) this.cur[k].copy(this.target[k]);
        else this.cur[k] = this.target[k];
      }
    }
    if (this.label) {
      const isTouch = typeof document !== 'undefined' && document.body?.classList?.contains('touch');
      this.label.textContent = isTouch ? `TIME: ${this.target.label}` : `TIME: ${this.target.label} (N)`;
    }
  }

  next() {
    this.set(this.names[(this.i + 1) % this.names.length]);
  }

  update(dt, p) {
    this.time += dt;
    const c = this.cur;
    const t = this.target;
    const k = 1 - Math.exp(-dt * 2.2);
    const g = this.g;
    for (const key in c) {
      if (c[key].isColor) c[key].lerp(t[key], k);
      else c[key] += (t[key] - c[key]) * k;
    }
    const ce = Math.cos(c.el);
    this.dir.set(ce * Math.sin(c.az), Math.sin(c.el), -ce * Math.cos(c.az));

    g.scene.fog.color.copy(c.fog);
    g.scene.fog.near = c.fogNear;
    g.scene.fog.far = c.fogFar;
    g.scene.background.copy(c.hor);

    g.hemi.color.copy(c.hemiSky);
    g.hemi.groundColor.copy(c.hemiGnd);
    g.hemi.intensity = c.hemi;

    const pz = p.z || 0;
    g.sun.color.copy(c.sunC);
    g.sun.intensity = c.sun;
    g.sun.target.position.set(p.x, 0, pz);
    g.sun.position.set(p.x + this.dir.x * 60, this.dir.y * 60, pz + this.dir.z * 60);

    g.renderer.toneMappingExposure = c.exp;
    if (g.fx?.bloom) g.fx.bloom.strength = c.bloom;
    if (g.road?.mats?.lamp) g.road.mats.lamp.color.setRGB(1, 0.90, 0.68).multiplyScalar(Math.max(0.2, c.lamp));
    if (g.road?.mats?.ground) g.road.mats.ground.color.copy(c.ground);
    if (g.road?.mats?.windowGlow) {
      const nightAmt = Math.max(0, 1 - c.clouds * 0.85);
      g.road.mats.windowGlow.emissiveIntensity = 0.05 + nightAmt * 0.85;
    }
    if (g.cityWorld?.mats?.lamp) g.cityWorld.mats.lamp.color.setRGB(1, 0.90, 0.68).multiplyScalar(Math.max(0.2, c.lamp));
    if (g.cityWorld?.mats?.windowGlow) {
      const nightAmt = Math.max(0, 1 - c.clouds * 0.85);
      g.cityWorld.mats.windowGlow.emissiveIntensity = 0.06 + nightAmt * 0.9;
    }

    g.vehicle.baseHead = c.head;
    g.vehicle.baseSpot = c.spot;
    if (g.vehicle.syncLights) {
      g.vehicle.syncLights();
    } else {
      const hf = g.vehicle.hornFlash || 0;
      if (g.vehicle.head) g.vehicle.head.emissiveIntensity = c.head + hf * 4.8;
      if (g.vehicle.spot) g.vehicle.spot.intensity = c.spot + hf * 175;
    }

    const u = this.sky.material.uniforms;
    u.top.value.copy(c.top);
    u.hor.value.copy(c.hor);
    u.sunC.value.copy(c.sunC);
    u.cloudLit.value.copy(c.cloudLit);
    u.cloudShade.value.copy(c.cloudShade);
    u.clouds.value = c.clouds;
    u.glow.value = c.glow;
    u.time.value = this.time;

    this.sky.position.copy(g.camera.position);
    this.stars.position.copy(g.camera.position);
    this.stars.material.opacity = c.stars;
    this.stars.visible = c.stars > 0.02;
  }
}
