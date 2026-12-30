import * as THREE from 'three';
import { getCarById, getPaint, PAINT_COLORS } from './catalog.js';
import { buildCarExterior, disposeCarGroup, getContactShadowTexture } from './vehicle-mesh.js';
import { predictRemotePose, STALE_PLAYER_MS } from './mp-logic.js';
import { computeHeadlightFlash, flashSequenceDuration } from './horn-logic.js';

function nearestPaintId(colorHex) {
  let best = PAINT_COLORS[0].id;
  let bestD = Infinity;
  const r = (colorHex >> 16) & 255;
  const g = (colorHex >> 8) & 255;
  const b = colorHex & 255;
  for (const p of PAINT_COLORS) {
    const pr = (p.hex >> 16) & 255;
    const pg = (p.hex >> 8) & 255;
    const pb = p.hex & 255;
    const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
    if (d < bestD) { bestD = d; best = p.id; }
  }
  return best;
}

function makeNameSprite(name, colorHex) {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 112;
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.4, 0.96, 1);
  sprite.position.set(0, 2.25, 0);
  sprite.renderOrder = 20;

  let lastText = '';
  const draw = (label, gapText, accentHex = colorHex) => {
    const key = `${label}|${gapText}|${accentHex}`;
    if (key === lastText) return;
    lastText = key;
    ctx.clearRect(0, 0, cv.width, cv.height);
    const col = '#' + (accentHex >>> 0).toString(16).padStart(6, '0');
    ctx.fillStyle = 'rgba(5, 10, 24, 0.84)';
    ctx.strokeStyle = col;
    ctx.lineWidth = 4;
    const w = 440, h = 84, x = (512 - w) / 2, y = 14, r = 20;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 32px system-ui, Segoe UI, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(label || 'Racer').slice(0, 14).toUpperCase(), 256, 44);
    ctx.fillStyle = col;
    ctx.font = '700 22px system-ui, Segoe UI, Arial, sans-serif';
    ctx.fillText(gapText, 256, 77);
    tex.needsUpdate = true;
  };
  draw(name, 'RACING');
  return { sprite, draw, dispose: () => { tex.dispose(); mat.dispose(); } };
}

function appearanceKey(p) {
  return [
    p.carId || 'maruti-baleno',
    p.paintId || '',
    p.finishId || '',
    p.wheelId || '',
    p.spoilerId || '',
    p.bodyKitId || '',
    p.tintId || '',
    p.color || 0,
  ].join('|');
}

function makeOpponentMesh(player, env) {
  const car = getCarById(player.carId || 'maruti-baleno');
  const paintId = player.paintId || nearestPaintId(player.color ?? 0x00b8ff);
  const custom = {
    paintId,
    finishId: player.finishId || car.body.defaultFinish,
    wheelId: player.wheelId || car.body.defaultWheel,
    spoilerId: player.spoilerId || car.body.defaultSpoiler,
    bodyKitId: player.bodyKitId || car.body.defaultBodyKit,
    tintId: player.tintId || car.body.defaultTint,
    interiorId: car.body.defaultInterior,
  };
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const built = buildCarExterior(car, custom, env);
  body.add(built.group);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 5.4),
    new THREE.MeshBasicMaterial({ map: getContactShadowTexture(), transparent: true, opacity: 0.65, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.scale.set(car.body.W / 2.0, car.body.L / 4.6, 1);
  root.add(shadow);

  const accentHex = getPaint(paintId).hex;
  const label = makeNameSprite(player.name, accentHex);
  label.sprite.position.set(0, car.body.H + 0.95, 0);
  root.add(label.sprite);

  return {
    root,
    body,
    extGroup: built.group,
    refs: built.refs,
    accentHex,
    shadow,
    label,
    appKey: appearanceKey(player),
  };
}

export class RemoteRacers {
  constructor(scene, env) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.env = env;
    this.map = new Map();
  }

  _disposeSlot(slot) {
    this.group.remove(slot.mesh.root);
    disposeCarGroup(slot.mesh.extGroup);
    slot.mesh.shadow.geometry.dispose();
    slot.mesh.shadow.material.dispose();
    slot.mesh.label.dispose();
  }

  sync(players, localUid, nowMs = Date.now()) {
    const activeUids = new Set();
    for (const p of players) {
      if (!p || !p.uid || p.uid === localUid) continue;
      const lastMs = p._recvMs || nowMs;
      if (!p.finished && nowMs - lastMs > STALE_PLAYER_MS) continue;
      activeUids.add(p.uid);
      let slot = this.map.get(p.uid);
      const nextKey = appearanceKey(p);
      if (!slot) {
        const mesh = makeOpponentMesh(p, this.env);
        this.group.add(mesh.root);
        slot = {
          data: p,
          recvMs: lastMs,
          mesh,
          curX: p.x || 0,
          curZ: 0,
          initialized: false,
          hornSeq: p.hornSeq || 0,
          flashTime: -1,
        };
        this.map.set(p.uid, slot);
      } else {
        if (slot.mesh.appKey !== nextKey) {
          this._disposeSlot(slot);
          const mesh = makeOpponentMesh(p, this.env);
          this.group.add(mesh.root);
          slot.mesh = mesh;
        }
        if ((p.hornSeq || 0) !== slot.hornSeq && (p.hornSeq || 0) > 0) {
          slot.hornSeq = p.hornSeq;
          slot.flashTime = 0;
        }
        slot.data = p;
        slot.recvMs = lastMs;
      }
    }
    for (const [uid, slot] of this.map.entries()) {
      if (!activeUids.has(uid)) {
        this._disposeSlot(slot);
        this.map.delete(uid);
      }
    }
  }

  update(dt, localPhys, nowMs = Date.now()) {
    const k = 1 - Math.exp(-8 * dt);
    for (const slot of this.map.values()) {
      const ageSec = Math.max(0, (nowMs - slot.recvMs) / 1000);
      const pose = predictRemotePose(slot.data, localPhys.distance, ageSec);
      if (!slot.initialized) {
        slot.curX = pose.x;
        slot.curZ = pose.z;
        slot.initialized = true;
      } else {
        slot.curX += (pose.x - slot.curX) * k;
        slot.curZ += (pose.z - slot.curZ) * k;
      }
      const visible = Math.abs(slot.curZ) < 380;
      slot.mesh.root.visible = visible;
      if (!visible) continue;

      slot.mesh.root.position.set(slot.curX, 0, slot.curZ);
      slot.mesh.root.rotation.y = -Math.atan(pose.latV / Math.max(Math.abs(pose.speed), 5));
      slot.mesh.body.rotation.z = THREE.MathUtils.lerp(slot.mesh.body.rotation.z, -pose.latV * 0.012, k);

      const mats = slot.mesh.refs.mats;
      mats.tail.emissiveIntensity = 1.2 + pose.brake * 4.0;
      if (mats.rev) mats.rev.emissiveIntensity = pose.speed < -0.25 ? 2.2 : 0.0;
      let hf = 0;
      if (slot.flashTime >= 0) {
        hf = computeHeadlightFlash(slot.flashTime);
        slot.flashTime += dt;
        if (slot.flashTime > flashSequenceDuration() + 0.02) slot.flashTime = -1;
      }
      mats.head.emissiveIntensity = 1.5 + hf * 5.0;
      if (mats.drl) mats.drl.emissiveIntensity = 2.0 + hf * 4.0;

      const spin = (pose.speed * dt) / (slot.mesh.refs.wheelR || 0.35);
      for (const w of slot.mesh.refs.wheels) w.rotation.x -= spin;
      for (const piv of slot.mesh.refs.pivots) piv.rotation.y = -pose.steer * 0.35;

      // Hide/clamp huge foreground nameplate sprites when an opponent is right beside/behind the chase camera.
      const sprite = slot.mesh.label.sprite;
      const behindOrClose = slot.curZ > -3.5 && slot.curZ < 14;
      sprite.visible = !behindOrClose;
      if (!behindOrClose) {
        const dScale = Math.min(1.4, Math.max(0.75, Math.abs(slot.curZ) / 28));
        sprite.scale.set(4.4 * dScale, 0.96 * dScale, 1);
      }

      const dRound = Math.round(Math.abs(pose.relDist));
      const gapText = slot.data.finished
        ? 'FINISHED'
        : pose.relDist >= 0
          ? `+${dRound}m AHEAD`
          : `-${dRound}m BEHIND`;
      slot.mesh.label.draw(slot.data.name, gapText, slot.mesh.accentHex);
    }
  }

  clear() {
    for (const slot of this.map.values()) {
      this._disposeSlot(slot);
    }
    this.map.clear();
  }
}
