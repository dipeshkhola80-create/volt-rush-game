// On-screen controls for phones/tablets. Feeds controls.touch (merged with the keyboard in Controls.state)
// and calls the same Controls callbacks the keyboard uses (camera, gear shift, time of day, ...).
import { playgama } from './playgama.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

export function isTouchDevice() {
  if (/[?&]touch=0/.test(location.search)) return false;
  return /[?&]touch=1/.test(location.search) || matchMedia('(pointer: coarse)').matches;
}

// A control that is "on" while at least one finger is on it (multi-touch safe).
function hold(node, on, off) {
  const ids = new Set();
  node.addEventListener('pointerdown', e => { e.preventDefault(); node.setPointerCapture(e.pointerId); ids.add(e.pointerId); node.classList.add('down'); on(); });
  const end = e => { if (!ids.delete(e.pointerId)) return; if (!ids.size) { node.classList.remove('down'); off(); } };
  node.addEventListener('pointerup', end); node.addEventListener('pointercancel', end); node.addEventListener('lostpointercapture', end);
}
const tap = (node, fn) => node.addEventListener('pointerdown', e => { e.preventDefault(); node.classList.add('down'); setTimeout(() => node.classList.remove('down'), 120); fn(); });

const WHEEL_SVG = `<svg viewBox="-54 -54 108 108" aria-hidden="true">
  <defs>
    <radialGradient id="vrwBoss" cx="42%" cy="28%" r="72%">
      <stop offset="0%" stop-color="#353942"/>
      <stop offset="48%" stop-color="#191c21"/>
      <stop offset="100%" stop-color="#090a0d"/>
    </radialGradient>
    <linearGradient id="vrwRim" x1="0" y1="-50" x2="0" y2="50" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#2e333c"/>
      <stop offset="32%" stop-color="#15171c"/>
      <stop offset="72%" stop-color="#0d0e12"/>
      <stop offset="100%" stop-color="#22262e"/>
    </linearGradient>
    <linearGradient id="vrwChrome" x1="-30" y1="0" x2="30" y2="42" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#c4cbd6"/>
      <stop offset="35%" stop-color="#6e7685"/>
      <stop offset="68%" stop-color="#d8dee8"/>
      <stop offset="100%" stop-color="#535a66"/>
    </linearGradient>
    <linearGradient id="vrwHighlight" x1="0" y1="-48" x2="0" y2="-10" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="rgba(255,255,255,0.28)"/>
      <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
    </linearGradient>
  </defs>

  <!-- Subtle dark contact disc backing for crisp separation over bright road -->
  <path d="M 0 -43 C 27 -43 44 -26 44 0 C 44 19 35 33 20 39 L -20 39 C -35 33 -44 19 -44 0 C -44 -26 -27 -43 0 -43 Z"
        fill="rgba(4,5,8,0.24)"/>

  <!-- Horizontal spokes (left & right) -->
  <path d="M -42 -8 L -14 -9 L -13 10 L -39 9 Z" fill="#181b21" stroke="#08090c" stroke-width="1.2"/>
  <path d="M 42 -8 L 14 -9 L 13 10 L 39 9 Z" fill="#181b21" stroke="#08090c" stroke-width="1.2"/>

  <!-- Lower U-spoke body -->
  <path d="M -18 9 L -11 39 L 11 39 L 18 9 Z" fill="#121418" stroke="#07080a" stroke-width="1"/>
  <!-- Brushed-silver/chrome lower U-spoke trim -->
  <path d="M -25 5 L -17 10 L -11 38 L 11 38 L 17 10 L 25 5 L 22 1 L 12 8 L 7 33 L -7 33 L -12 8 L -22 1 Z"
        fill="url(#vrwChrome)" stroke="#232830" stroke-width="0.9" stroke-linejoin="round"/>
  <!-- Dark hollow lower spoke cutout -->
  <path d="M -8 18 L 8 18 L 5 31 L -5 31 Z" fill="rgba(5,7,10,0.68)"/>

  <!-- Left & right multifunction button pods -->
  <g>
    <rect x="-35" y="-6.5" width="16" height="12.5" rx="2.6" fill="#0f1116" stroke="#7c8492" stroke-width="0.9"/>
    <rect x="-32.5" y="-4" width="4.4" height="2.4" rx="0.8" fill="#8b94a3"/>
    <rect x="-26.3" y="-4" width="4.4" height="2.4" rx="0.8" fill="#8b94a3"/>
    <circle cx="-30.2" cy="2.1" r="1.5" fill="#9aa3b2"/>
    <rect x="-26.3" y="0.9" width="4.4" height="2.4" rx="0.8" fill="#707887"/>
  </g>
  <g>
    <rect x="19" y="-6.5" width="16" height="12.5" rx="2.6" fill="#0f1116" stroke="#7c8492" stroke-width="0.9"/>
    <rect x="21.9" y="-4" width="4.4" height="2.4" rx="0.8" fill="#8b94a3"/>
    <rect x="28.1" y="-4" width="4.4" height="2.4" rx="0.8" fill="#8b94a3"/>
    <rect x="21.9" y="0.9" width="4.4" height="2.4" rx="0.8" fill="#707887"/>
    <circle cx="30.2" cy="2.1" r="1.5" fill="#9aa3b2"/>
  </g>

  <!-- Bulky matte-black flat-bottom leather outer rim -->
  <path d="M 0 -43 C 27 -43 44 -26 44 0 C 44 19 35 33 20 39 L -20 39 C -35 33 -44 19 -44 0 C -44 -26 -27 -43 0 -43 Z"
        fill="none" stroke="#050608" stroke-width="14.5" stroke-linejoin="round"/>
  <path d="M 0 -43 C 27 -43 44 -26 44 0 C 44 19 35 33 20 39 L -20 39 C -35 33 -44 19 -44 0 C -44 -26 -27 -43 0 -43 Z"
        fill="none" stroke="url(#vrwRim)" stroke-width="12" stroke-linejoin="round"/>

  <!-- Sculpted thumb bolsters at 10 & 2 o'clock -->
  <path d="M -39 -15 C -35 -21 -31 -19 -29 -13 L -33 -8 C -37 -9 -40 -12 -39 -15 Z"
        fill="#1e2229" stroke="#090a0d" stroke-width="0.9"/>
  <path d="M 39 -15 C 35 -21 31 -19 29 -13 L 33 -8 C 37 -9 40 -12 39 -15 Z"
        fill="#1e2229" stroke="#090a0d" stroke-width="0.9"/>

  <!-- Subtle leather upper specular sheen -->
  <path d="M -35 -23 C -26 -37 -14 -43 0 -43 C 14 -43 26 -37 35 -23"
        fill="none" stroke="url(#vrwHighlight)" stroke-width="4.2" stroke-linecap="round"/>

  <!-- Amber contrast stitching hugging the inner rim edge -->
  <path d="M 0 -37.2 C 23 -37.2 38.2 -22 38.2 0 C 38.2 15.8 30.8 27.6 18.2 33.4 L -18.2 33.4 C -30.8 27.6 -38.2 15.8 -38.2 0 C -38.2 -22 -23 -37.2 0 -37.2 Z"
        fill="none" stroke="#d9822b" stroke-width="0.95" stroke-dasharray="2.4 2.2" opacity="0.88"/>

  <!-- Subtle 12 o'clock amber leather centering stripe -->
  <rect x="-2.1" y="-49.2" width="4.2" height="12" rx="1.4" fill="#d9822b" stroke="#090a0d" stroke-width="0.8"/>

  <!-- Bulky rounded matte-black center airbag boss -->
  <path d="M 0 -17.5 C 12 -17.5 18.5 -10.5 19.2 -0.5 C 19.6 8.8 14.5 17 0 17.5 C -14.5 17 -19.6 8.8 -19.2 -0.5 C -18.5 -10.5 -12 -17.5 0 -17.5 Z"
        fill="url(#vrwBoss)" stroke="#07080b" stroke-width="1.8"/>
  <!-- Inner contoured boss seam & subtle silver trim ring -->
  <path d="M 0 -13.5 C 9.2 -13.5 14.6 -8 15 -0.5 C 15.3 6.5 11.2 13 0 13.4 C -11.2 13 -15.3 6.5 -15 -0.5 C -14.6 -8 -9.2 -13.5 0 -13.5 Z"
        fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1.05"/>
  <!-- Subtle boss sheen -->
  <ellipse cx="-2" cy="-7" rx="9" ry="3.2" fill="rgba(255,255,255,0.08)"/>
</svg>`;

export class TouchControls {
  constructor(controls) {
    this.c = controls; this.mode = ''; this.t = controls.touch;
    this.wheelSteer = 0; this.arrowL = false; this.arrowR = false;
    let pref = 'arrows';
    try {
      pref = (playgama.enabled ? playgama.dataGet('vr-steer') : localStorage.getItem('vr-steer')) || 'arrows';
    } catch (e) { /* storage may be blocked */ }
    this.steerMode = pref === 'wheel' ? 'wheel' : 'arrows';

    const root = this.root = el('div'); root.id = 'touch';
    root.classList.add('idle');
    root.addEventListener('contextmenu', e => e.preventDefault());
    this._idleTimer = null;
    const wake = () => {
      root.classList.remove('idle');
      clearTimeout(this._idleTimer);
      this._idleTimer = setTimeout(() => root.classList.add('idle'), 1700);
    };
    root.addEventListener('pointerdown', wake, { passive: true });
    root.addEventListener('pointermove', wake, { passive: true });

    // Minimal top-corner semi-transparent icon controls (keeps road clear)
    const bar = el('div', 'tbar');
    this.bCam = el('button', 'tb tb-ico', '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3 8.5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7Zm13 2 5-2.5v8L16 13.5"/></svg>');
    this.bCam.setAttribute('aria-label', 'Switch camera');
    this.bSteer = el('button', 'tb tb-ico', '⇄');
    this.bSteer.setAttribute('aria-label', 'Toggle steering mode');
    this.bMode = el('button', 'tb tb-sm', 'AUTO');
    this.bMode.setAttribute('aria-label', 'Toggle automatic or manual');
    this.bFull = el('button', 'tb tb-ico', '⛶');
    this.bFull.setAttribute('aria-label', 'Toggle fullscreen');
    this.bPause = el('button', 'tb tb-ico', '❚❚');
    this.bPause.setAttribute('aria-label', 'Pause game');
    bar.append(this.bCam, this.bSteer, this.bMode, this.bFull, this.bPause);
    tap(this.bCam, () => controls.onCamera && controls.onCamera());
    tap(this.bMode, () => controls.onMode && controls.onMode());
    tap(this.bSteer, () => this.setSteerMode(this.steerMode === 'wheel' ? 'arrows' : 'wheel'));
    tap(this.bPause, () => controls.onPause && controls.onPause());
    tap(this.bFull, () => this.fullscreen());

    // steering: large thumb arrows (default) or wheel (bottom-left)
    this.wheel = el('div', 'wheel', WHEEL_SVG); this.svg = this.wheel.firstElementChild;
    this.arrows = el('div', 'arrows');
    const bl = el('button', 'arrow', '◀'), br = el('button', 'arrow', '▶');
    bl.setAttribute('aria-label', 'Steer left');
    br.setAttribute('aria-label', 'Steer right');
    this.arrows.append(bl, br);
    hold(bl, () => { this.arrowL = true; this.applySteer(); }, () => { this.arrowL = false; this.applySteer(); });
    hold(br, () => { this.arrowR = true; this.applySteer(); }, () => { this.arrowR = false; this.applySteer(); });
    this.initWheel();

    // pedals (bottom-right): brake and gas
    const pedals = el('div', 'pedals');
    const brake = el('button', 'pedal brake', '<span>BRAKE</span>');
    const gas = el('button', 'pedal gas', '<span>GAS</span>');
    brake.setAttribute('aria-label', 'Brake');
    gas.setAttribute('aria-label', 'Accelerate');
    pedals.append(brake, gas);
    hold(brake, () => { this.t.brake = 1; }, () => { this.t.brake = 0; });
    hold(gas, () => { this.t.throttle = 1; }, () => { this.t.throttle = 0; });

    // manual gear shift (only visible in MANUAL mode)
    this.shift = el('div', 'shift'); const up = el('button', 'tb big', '▲'), dn = el('button', 'tb big', '▼');
    up.setAttribute('aria-label', 'Shift up');
    dn.setAttribute('aria-label', 'Shift down');
    this.shift.append(up, dn);
    tap(up, () => controls.onShiftUp && controls.onShiftUp());
    tap(dn, () => controls.onShiftDown && controls.onShiftDown());

    // right-side action cluster: NITRO, HANDBRAKE, HORN
    this.bNitro = el('button', 'nitro-btn', '<span>NOS</span>');
    this.bNitro.setAttribute('aria-label', 'Nitro boost');
    hold(this.bNitro, () => { this.t.nitro = 1; }, () => { this.t.nitro = 0; });

    this.bEbrake = el('button', 'ebrake-btn', '<span>BRAKE<br>HOLD</span>');
    this.bEbrake.setAttribute('aria-label', 'Handbrake');
    this.bEbrake.innerHTML = '<span>DRIFT</span>';
    hold(this.bEbrake, () => { this.t.ebrake = 1; }, () => { this.t.ebrake = 0; });

    this.bHorn = el('button', 'horn-btn', '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>');
    this.bHorn.setAttribute('aria-label', 'Horn');
    hold(this.bHorn, () => controls.onHornDown && controls.onHornDown(), () => controls.onHornUp && controls.onHornUp());

    root.append(bar, this.wheel, this.arrows, this.bHorn, this.bNitro, this.bEbrake, pedals, this.shift);
    document.body.appendChild(root);
    this.setSteerMode(this.steerMode);
    addEventListener('blur', () => this.releaseAll());
    document.addEventListener('gesturestart', e => e.preventDefault());
  }

  setSteerMode(m) {
    this.steerMode = m; this.wheelRot = 0; this.wheelSteer = 0; this.arrowL = this.arrowR = false; this.paintWheel(); this.applySteer();
    this.wheel.style.display = m === 'wheel' ? 'block' : 'none'; this.arrows.style.display = m === 'arrows' ? 'flex' : 'none';
    this.bSteer.textContent = m === 'wheel' ? '⟳' : '◀▶';
    if (playgama.enabled) playgama.dataSet('vr-steer', m);
    else { try { localStorage.setItem('vr-steer', m); } catch (e) { /* ignore */ } }
  }
  applySteer() { this.t.steer = clamp(this.wheelSteer || ((this.arrowR ? 1 : 0) - (this.arrowL ? 1 : 0)), -1, 1); }
  paintWheel() { this.svg.style.transform = `rotate(${this.wheelRot || 0}rad)`; }
  releaseAll() { this.t.throttle = this.t.brake = this.t.ebrake = this.t.nitro = this.t.steer = 0; this.wheelSteer = 0; this.wheelRot = 0; this.arrowL = this.arrowR = false; this.paintWheel(); if (this.c.onHornUp) this.c.onHornUp(); }

  initWheel() {
    const MAX = 1.9, node = this.wheel; let pid = null, last = 0, raf = 0; this.wheelRot = 0;
    const ang = e => { const r = node.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
    const apply = () => { const s = this.wheelRot / MAX; this.wheelSteer = Math.abs(s) < 0.04 ? 0 : clamp(s, -1, 1); this.paintWheel(); this.applySteer(); };
    const spring = () => {                                   // self-centring when released
      cancelAnimationFrame(raf);
      const step = () => { if (pid !== null) return; this.wheelRot *= 0.78; if (Math.abs(this.wheelRot) < 0.01) this.wheelRot = 0; apply(); if (this.wheelRot) raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step);
    };
    node.addEventListener('pointerdown', e => { if (pid !== null) return; e.preventDefault(); pid = e.pointerId; node.setPointerCapture(pid); last = ang(e); cancelAnimationFrame(raf); });
    node.addEventListener('pointermove', e => {
      if (e.pointerId !== pid) return;
      const a = ang(e); let d = a - last; if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
      last = a; this.wheelRot = clamp(this.wheelRot + d, -MAX, MAX); apply();
    });
    const end = e => { if (e.pointerId !== pid) return; pid = null; spring(); };
    node.addEventListener('pointerup', end); node.addEventListener('pointercancel', end); node.addEventListener('lostpointercapture', end);
  }

  fullscreen() {
    const d = document, root = d.documentElement;
    if (d.fullscreenElement || d.webkitFullscreenElement) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); return; }
    const req = root.requestFullscreen || root.webkitRequestFullscreen; if (!req) return;
    Promise.resolve(req.call(root)).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
  }

  // called every frame from Game.hud(); only touches the DOM when something changed
  sync(tx) {
    if (tx.mode === this.mode) return;
    this.mode = tx.mode; this.bMode.textContent = tx.mode === 'manual' ? 'MANUAL' : 'AUTO'; this.shift.classList.toggle('on', tx.mode === 'manual');
  }
}
