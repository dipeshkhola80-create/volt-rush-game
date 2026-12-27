// Optional GLB/GLTF vehicle asset loader for VOLT RUSH.
// Ready for drop-in high-poly licensed car models placed under ./assets/models/<carId>.glb.
// Zero network 404 errors when models are not present because only explicitly registered IDs are fetched.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Register any licensed GLB assets you place in /public/assets/models/<carId>.glb (or bundled ./assets/models/).
// Expected optional named child nodes inside each GLB:
//   - wheel_fl, wheel_fr, wheel_rl, wheel_rr  (spinning wheels)
//   - pivot_fl, pivot_fr                      (steering knuckle parents for front wheels)
//   - body_paint                              (mesh/material to tint with player paint)
//   - headlights, brakelights, reverselights  (emissive lamp meshes)
//   - cockpit_eye                             (empty marker for driver eye position)
export const AVAILABLE_GLB_MODELS = Object.freeze({
  // Example: 'tempest-v10': './assets/models/tempest-v10.glb',
});

const loader = new GLTFLoader();
const cache = new Map(); // carId -> Promise<GLTF|null>

export function hasExternalModel(carId) {
  return Boolean(AVAILABLE_GLB_MODELS[carId]);
}

export function loadExternalCarModel(carId) {
  const url = AVAILABLE_GLB_MODELS[carId];
  if (!url) return Promise.resolve(null);
  if (cache.has(carId)) return cache.get(carId);
  const p = new Promise(resolve => {
    loader.load(
      url,
      gltf => resolve(gltf),
      undefined,
      () => resolve(null)
    );
  });
  cache.set(carId, p);
  return p;
}

// Normalizes an imported GLTF scene to VOLT RUSH coordinate conventions:
// facing -Z, grounded at y=0, fitted to car.body.L length.
export function normalizeExternalModel(gltf, car, env) {
  const root = new THREE.Group();
  const model = gltf.scene.clone(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const scale = size.z > 0.1 ? car.body.L / size.z : 1;
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  root.add(model);

  const refs = { wheels: [], pivots: [], paintMat: null, headMat: null, tailMat: null, revMat: null, indicators: [] };
  model.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = false;
      if (env && o.material?.isMeshStandardMaterial) {
        o.material.envMap = env;
        o.material.envMapIntensity = 0.85;
      }
      const name = (o.name || '').toLowerCase();
      if (name.includes('body_paint')) refs.paintMat = o.material;
      if (name.includes('headlight')) refs.headMat = o.material;
      if (name.includes('brakelight') || name.includes('taillight')) refs.tailMat = o.material;
      if (name.includes('reverselight')) refs.revMat = o.material;
    }
    const n = (o.name || '').toLowerCase();
    if (n === 'wheel_fl' || n === 'wheel_fr' || n === 'wheel_rl' || n === 'wheel_rr') refs.wheels.push(o);
    if (n === 'pivot_fl' || n === 'pivot_fr') refs.pivots.push(o);
  });

  return { root, refs };
}
