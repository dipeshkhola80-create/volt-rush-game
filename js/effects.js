import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
// Speed effects: radial blur toward the screen edges, streak lines and a vignette, all scaled by speed.
const FX = {
  uniforms: { tDiffuse: { value: null }, speed: { value: 0 }, time: { value: 0 }, aspect: { value: 1.7 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float speed, time, aspect; varying vec2 vUv;
    float h(float n){ return fract(sin(n * 91.3458) * 47453.5453); }
    void main(){ vec2 p = vUv - 0.5; vec2 q = vec2(p.x * aspect, p.y); float r = length(q);
      vec2 d = p * r * speed * 0.022;
      vec3 col = texture2D(tDiffuse, vUv).rgb * 0.4 + texture2D(tDiffuse, vUv - d).rgb * 0.3 + texture2D(tDiffuse, vUv - d * 2.0).rgb * 0.3;
      float id = floor(atan(q.y, q.x) * 110.0); float streak = step(0.93, h(id + floor(time * 14.0))) * smoothstep(0.5, 1.0, r) * speed;
      col += vec3(0.9, 0.95, 1.0) * streak * 0.09;
      col *= 1.0 - smoothstep(0.45, 1.05, r) * (0.3 + 0.25 * speed);
      gl_FragColor = vec4(col, 1.0); }`
};
export class Effects {
  constructor(renderer, scene, camera) {
    const s = renderer.getSize(new THREE.Vector2());
    const w = Math.max(1, s.x);
    const h = Math.max(1, s.y);
    const isGl2 = Boolean(renderer.capabilities?.isWebGL2);
    const rtOpts = isGl2
      ? { type: THREE.HalfFloatType, samples: 4 }
      : { type: THREE.UnsignedByteType };
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, rtOpts));
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.5, 0.5, 1.0); this.composer.addPass(this.bloom);
    this.pass = new ShaderPass(FX); this.composer.addPass(this.pass); this.composer.addPass(new OutputPass()); this.t = 0;
  }
  setSize(w, h, pr) {
    this.composer.setPixelRatio(pr);
    this.composer.setSize(Math.max(1, w), Math.max(1, h));
  }
  render(dt, kmh) {
    this.t += dt;
    const u = this.pass.uniforms;
    u.speed.value = THREE.MathUtils.smoothstep(kmh, 120, 260);
    u.time.value = this.t;
    u.aspect.value = Math.max(1, innerWidth) / Math.max(1, innerHeight);
    this.composer.render(dt);
  }
}
