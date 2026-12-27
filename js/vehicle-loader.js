// Realistic Draco-compressed GLB vehicle asset loader for VOLT RUSH.
// Models: Collect Cars (CC BY 4.0) by drcollect — bundled locally under ./assets/models/
// with local offline Draco WASM decoder under ./assets/draco/ (zero external CDN requests).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { getPaint, getFinish, getWindowTint } from './catalog.js';

export const AVAILABLE_GLB_MODELS = Object.freeze({
  'volt-pulse-s': './assets/models/wedge.glb',
  'kestrel-gtr': './assets/models/rally.glb',
  'apex-strada': './assets/models/wedge.glb',
  'vipera-rs': './assets/models/endurance.glb',
  'solis-coupe': './assets/models/streamliner.glb',
  'tempest-v10': './assets/models/hypercar.glb',
  'obsidian-gt': './assets/models/endurance.glb',
  'zenith-x9': './assets/models/hypercar.glb',
  'eclipse-hyper': './assets/models/streamliner.glb',
  'quantum-r': './assets/models/hypercar.glb',
});

let _loader = null;
function getLoader() {
  if (_loader) return _loader;
  const draco = new DRACOLoader();
  draco.setDecoderPath('./assets/draco/');
  draco.setDecoderConfig({ type: 'wasm' });
  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(draco);
  _loader = gltfLoader;
  return _loader;
}

const cache = new Map(); // url -> Promise<GLTF|null>

export function hasExternalModel(carId) {
  return Boolean(AVAILABLE_GLB_MODELS[carId]);
}

export function loadExternalCarModel(carId) {
  const url = AVAILABLE_GLB_MODELS[carId];
  if (!url) return Promise.resolve(null);
  if (cache.has(url)) return cache.get(url);
  const p = new Promise(resolve => {
    getLoader().load(
      url,
      gltf => resolve(gltf),
      undefined,
      () => {
        cache.delete(url);
        resolve(null);
      }
    );
  });
  cache.set(url, p);
  return p;
}

const isPaintMat = name => /paint|liquidgraphite|body_paint/i.test(name);
const isGlassMat = name => /glass/i.test(name);
const isHeadLightMat = name => /^light_white|headlight/i.test(name);
const isTailLightMat = name => /^light_red|brakelight|taillight/i.test(name);
const isRevLightMat = name => /reverselight/i.test(name);

const WHEEL_TINTS = {
  'sport-5': { color: 0xcbd2db, metalness: 0.85, roughness: 0.25 },
  'turbine': { color: 0x3b424d, metalness: 0.78, roughness: 0.3 },
  'mesh-bbs': { color: 0xd9a841, metalness: 0.88, roughness: 0.22 },
  'forged-y': { color: 0x1e2228, metalness: 0.72, roughness: 0.28 },
  'aero-blade': { color: 0x11151b, metalness: 0.55, roughness: 0.38 },
  'carbon-disc': { color: 0x1c2735, metalness: 0.65, roughness: 0.24 },
};

export function applyExternalCustomization(refs, custom) {
  if (!refs) return;
  const paint = getPaint(custom?.paintId);
  const finish = getFinish(custom?.finishId);
  const tint = getWindowTint(custom?.tintId);

  if (refs.paintMats && paint && finish) {
    for (const m of refs.paintMats) {
      m.color.setHex(paint.hex);
      m.metalness = finish.metalness;
      m.roughness = finish.roughness;
      if ('clearcoat' in m) {
        m.clearcoat = finish.clearcoat;
        m.clearcoatRoughness = finish.clearcoatRoughness;
      }
      m.needsUpdate = true;
    }
  }
  if (refs.glassMats && tint) {
    for (const m of refs.glassMats) {
      m.color.setHex(tint.color);
      m.transparent = tint.opacity < 0.98;
      m.opacity = Math.max(0.72, tint.opacity);
      m.roughness = 0.08;
      m.metalness = 0.25;
      m.needsUpdate = true;
    }
  }
  if (refs.rimMats && refs.rimMats.length) {
    const wt = WHEEL_TINTS[custom?.wheelId] || WHEEL_TINTS['sport-5'];
    for (const m of refs.rimMats) {
      m.color.setHex(wt.color);
      m.metalness = wt.metalness;
      m.roughness = wt.roughness;
      m.needsUpdate = true;
    }
  }
  if (refs.extSpoiler) {
    const sid = custom?.spoilerId || 'none';
    if (sid === 'none') {
      refs.extSpoiler.visible = false;
    } else {
      refs.extSpoiler.visible = true;
      const tall = sid === 'gt-wing' || sid === 'swan-neck' || sid === 'active-aero';
      const bladeW = sid === 'lip' ? 0.72 : sid === 'ducktail' ? 0.84 : 1.04;
      const yLift = sid === 'lip' ? -0.11 : sid === 'ducktail' ? -0.06 : 0.14;
      refs.extSpoiler.position.y = (refs.extSpoilerBaseY || 0.86) + yLift;
      if (refs.extSpoilerBlade) {
        refs.extSpoilerBlade.scale.set(bladeW, sid === 'ducktail' ? 1.5 : 1.0, sid === 'lip' ? 0.55 : 1.0);
        refs.extSpoilerBlade.rotation.x = sid === 'ducktail' ? -0.45 : -0.12;
      }
      if (refs.extSpoilerLegs) {
        for (const leg of refs.extSpoilerLegs) leg.visible = tall;
      }
    }
  }
}

// Normalizes an imported GLTF scene to VOLT RUSH coordinate conventions:
// facing -Z, grounded at y=0, fitted uniformly to car.body.L, with grouped spinning/steering wheels.
export function normalizeExternalModel(gltf, car, env, custom = null) {
  const root = new THREE.Group();
  root.userData.isExternal = true;

  const model = gltf.scene.clone(true);
  // Collect Cars glTF noses point at +Z; rotate 180 deg so nose points along VOLT RUSH -Z.
  model.rotation.y = Math.PI;
  model.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const targetL = car?.body?.L || 4.6;
  const scale = size.z > 0.1 ? targetL / size.z : 1;
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  root.add(model);
  root.updateMatrixWorld(true);

  const matCloneMap = new Map();
  const cloneMat = orig => {
    if (!orig) return orig;
    if (matCloneMap.has(orig)) return matCloneMap.get(orig);
    const cloned = orig.clone();
    matCloneMap.set(orig, cloned);
    return cloned;
  };

  const refs = {
    wheels: [],
    pivots: [],
    cabinMeshes: [],
    paintMats: [],
    glassMats: [],
    rimMats: [],
    extSpoiler: null,
    extSpoilerBlade: null,
    extSpoilerLegs: [],
    extSpoilerBaseY: 0.86,
    headMat: null,
    tailMat: null,
    revMat: null,
    indicators: [],
    wheelR: car?.body?.wheelR || 0.35,
  };

  const seenPaint = new Set();
  const seenGlass = new Set();
  const seenRim = new Set();

  const wheelGroups = { fl: [], fr: [], rl: [], rr: [] };

  model.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = false;
      const mat = cloneMat(o.material);
      o.material = mat;

      if (mat) {
        const mName = String(mat.name || '');
        if (env && (mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial)) {
          mat.envMap = env;
          mat.envMapIntensity = isGlassMat(mName) ? 1.25 : 0.95;
        }
        if (isPaintMat(mName) || (o.name || '').toLowerCase().includes('body_paint')) {
          if (!seenPaint.has(mat)) {
            seenPaint.add(mat);
            refs.paintMats.push(mat);
          }
        } else if (isGlassMat(mName)) {
          if (!seenGlass.has(mat)) {
            seenGlass.add(mat);
            refs.glassMats.push(mat);
          }
        } else if (isHeadLightMat(mName) || (o.name || '').toLowerCase().includes('headlight')) {
          if (!refs.headMat) {
            mat.emissive = new THREE.Color(0xf4f8ff);
            mat.emissiveIntensity = 1.6;
            refs.headMat = mat;
          }
        } else if (isTailLightMat(mName) || /brakelight|taillight/i.test(o.name || '')) {
          if (!refs.tailMat) {
            mat.emissive = new THREE.Color(0xff1e24);
            mat.emissiveIntensity = 1.4;
            refs.tailMat = mat;
          }
        } else if (isRevLightMat(mName) || (o.name || '').toLowerCase().includes('reverselight')) {
          if (!refs.revMat) {
            mat.emissive = new THREE.Color(0xffffff);
            mat.emissiveIntensity = 0.0;
            refs.revMat = mat;
          }
        }
      }

      const lower = (o.name || '').toLowerCase();
      const wm = lower.match(/wheel_(fl|fr|rl|rr)(?:_|$)/);
      if (wm) {
        wheelGroups[wm[1]].push(o);
        if (/rim|alloy|spoke|hub/i.test(lower) || /rim|alloy|metal/i.test(String(mat?.name || ''))) {
          if (mat && !seenRim.has(mat)) {
            seenRim.add(mat);
            refs.rimMats.push(mat);
          }
        }
      }
    }
  });

  // Auto-group each corner's wheel parts around their center so all 4 wheels spin & front pair steers
  let wheelRSum = 0;
  let wheelRCount = 0;
  for (const key of ['fl', 'fr', 'rl', 'rr']) {
    const meshes = wheelGroups[key];
    if (!meshes.length) continue;
    const wb = new THREE.Box3();
    for (const m of meshes) wb.expandByObject(m);
    const wc = new THREE.Vector3();
    const ws = new THREE.Vector3();
    wb.getCenter(wc);
    wb.getSize(ws);
    if (ws.y > 0.1) {
      wheelRSum += ws.y * 0.5;
      wheelRCount++;
    }
    const pivot = new THREE.Group();
    pivot.name = `pivot_${key}`;
    pivot.position.copy(wc);
    root.add(pivot);
    const spin = new THREE.Group();
    spin.name = `spin_${key}`;
    pivot.add(spin);
    root.updateMatrixWorld(true);
    for (const m of meshes) {
      if (/brake|caliper/i.test(m.name || '')) {
        pivot.attach(m);
      } else {
        spin.attach(m);
      }
    }
    refs.wheels.push(spin);
    if (key === 'fl' || key === 'fr') refs.pivots.push(pivot);
    refs.cabinMeshes.push(pivot);
  }
  if (wheelRCount > 0) {
    refs.wheelR = wheelRSum / wheelRCount;
  }

  // Optional attachable carbon rear spoiler so customization changes GLB silhouettes visibly
  const postBox = new THREE.Box3().setFromObject(model);
  const postSize = new THREE.Vector3();
  postBox.getSize(postSize);
  const spGroup = new THREE.Group();
  const spMat = new THREE.MeshStandardMaterial({ color: 0x16191f, metalness: 0.45, roughness: 0.35 });
  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(postSize.x * 0.86, 0.055, 0.30), spMat);
  spGroup.add(wingBlade);
  const legGeo = new THREE.BoxGeometry(0.05, 0.24, 0.14);
  const legL = new THREE.Mesh(legGeo, spMat);
  legL.position.set(-postSize.x * 0.24, -0.12, 0.02);
  const legR = new THREE.Mesh(legGeo, spMat);
  legR.position.set(postSize.x * 0.24, -0.12, 0.02);
  spGroup.add(legL, legR);
  refs.extSpoilerBaseY = postSize.y * 0.68;
  spGroup.position.set(0, refs.extSpoilerBaseY, postBox.max.z - 0.32);
  root.add(spGroup);
  refs.extSpoiler = spGroup;
  refs.extSpoilerBlade = wingBlade;
  refs.extSpoilerLegs = [legL, legR];
  refs.cabinMeshes.push(spGroup);

  // Hide entire exterior shell in cockpit view (our dedicated Cockpit renders interior, wheel, mirrors & pillars)
  refs.cabinMeshes.push(model);

  if (custom) {
    applyExternalCustomization(refs, custom);
  }

  return { root, refs };
}
