// On-screen controls for phones/tablets. Feeds controls.touch (merged with the keyboard in Controls.state)
// and calls the same Controls callbacks the keyboard uses (camera, gear shift, time of day, ...).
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

const WHEEL_SVG = `<svg viewBox="-50 -50 100 100" aria-hidden="true">
  <circle r="43" fill="rgba(6,10,22,.45)" stroke="#dbe3ff" stroke-width="7"/>
  <circle r="43" fill="none" stroke="#00e5ff" stroke-width="1.5" opacity=".6"/>
  <path d="M-41 0H-9M41 0H9M0 9V41" stroke="#dbe3ff" stroke-width="6" stroke-linecap="round"/>
  <circle r="10" fill="#11172c" stroke="#dbe3ff" stroke-width="3"/>
  <rect x="-3" y="-47" width="6" height="12" rx="2" fill="#00e5ff"/>
</svg>`;

export class TouchControls {
  constructor(controls) {
    this.c = controls; this.mode = ''; this.t = controls.touch;
    this.wheelSteer = 0; this.arrowL = false; this.arrowR = false;
    let pref = 'wheel'; try { pref = localStorage.getItem('vr-steer') || 'wheel'; } catch (e) { /* storage may be blocked */ }
    this.steerMode = pref === 'arrows' ? 'arrows' : 'wheel';

    const root = this.root = el('div'); root.id = 'touch';
    root.addEventListener('contextmenu', e => e.preventDefault());

    // top button row
    const bar = el('div', 'tbar');
    this.bCam = el('button', 'tb', 'CAM'); this.bMode = el('button', 'tb', 'AUTO'); this.bTime = el('button', 'tb', 'TIME'); this.bTraf = el('button', 'tb', 'TRAFFIC');
    this.bSteer = el('button', 'tb', ''); this.bPause = el('button', 'tb', '❚❚'); this.bFull = el('button', 'tb', '⛶');
    bar.append(this.bCam, this.bMode, this.bTime, this.bTraf, this.bSteer, this.bPause, this.bFull);
    tap(this.bCam, () => controls.onCamera && controls.onCamera());
    tap(this.bMode, () => controls.onMode && controls.onMode());
    tap(this.bTime, () => controls.onTime && controls.onTime());
    tap(this.bTraf, () => controls.onDensity && controls.onDensity());
    tap(this.bSteer, () => this.setSteerMode(this.steerMode === 'wheel' ? 'arrows' : 'wheel'));
    tap(this.bPause, () => controls.onPause && controls.onPause());
    tap(this.bFull, () => this.fullscreen());

    // steering: wheel or left/right arrows (bottom-left)
    this.wheel = el('div', 'wheel', WHEEL_SVG); this.svg = this.wheel.firstElementChild;
    this.arrows = el('div', 'arrows'); const bl = el('button', 'arrow', '◀'), br = el('button', 'arrow', '▶'); this.arrows.append(bl, br);
    hold(bl, () => { this.arrowL = true; this.applySteer(); }, () => { this.arrowL = false; this.applySteer(); });
    hold(br, () => { this.arrowR = true; this.applySteer(); }, () => { this.arrowR = false; this.applySteer(); });
    this.initWheel();

    // pedals (bottom-right): brake and race (accelerator)
    const pedals = el('div', 'pedals');
    const brake = el('button', 'pedal brake', '<span>BRAKE</span>'), gas = el('button', 'pedal gas', '<span>RACE</span>');
    pedals.append(brake, gas);
    hold(brake, () => { this.t.brake = 1; }, () => { this.t.brake = 0; });
    hold(gas, () => { this.t.throttle = 1; }, () => { this.t.throttle = 0; });

    // manual gear shift (only visible in MANUAL mode)
    this.shift = el('div', 'shift'); const up = el('button', 'tb big', '▲ GEAR'), dn = el('button', 'tb big', '▼ GEAR'); this.shift.append(up, dn);
    tap(up, () => controls.onShiftUp && controls.onShiftUp());
    tap(dn, () => controls.onShiftDown && controls.onShiftDown());

    // dedicated press-and-hold horn button (easy thumb reach above pedals)
    this.bHorn = el('button', 'horn-btn', '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.8a9 9 0 0 1 0 12.4"/></svg><span>HORN</span>');
    this.bHorn.setAttribute('aria-label', 'Horn');
    hold(this.bHorn, () => controls.onHornDown && controls.onHornDown(), () => controls.onHornUp && controls.onHornUp());

    root.append(bar, this.wheel, this.arrows, this.bHorn, pedals, this.shift);
    document.body.appendChild(root);
    this.setSteerMode(this.steerMode);
    addEventListener('blur', () => this.releaseAll());
    document.addEventListener('gesturestart', e => e.preventDefault());
  }

  setSteerMode(m) {
    this.steerMode = m; this.wheelRot = 0; this.wheelSteer = 0; this.arrowL = this.arrowR = false; this.paintWheel(); this.applySteer();
    this.wheel.style.display = m === 'wheel' ? 'block' : 'none'; this.arrows.style.display = m === 'arrows' ? 'flex' : 'none';
    this.bSteer.textContent = m === 'wheel' ? '⟳ WHEEL' : '◀▶ ARROWS';
    try { localStorage.setItem('vr-steer', m); } catch (e) { /* ignore */ }
  }
  applySteer() { this.t.steer = clamp(this.wheelSteer || ((this.arrowR ? 1 : 0) - (this.arrowL ? 1 : 0)), -1, 1); }
  paintWheel() { this.svg.style.transform = `rotate(${this.wheelRot || 0}rad)`; }
  releaseAll() { this.t.throttle = this.t.brake = this.t.steer = 0; this.wheelSteer = 0; this.wheelRot = 0; this.arrowL = this.arrowR = false; this.paintWheel(); if (this.c.onHornUp) this.c.onHornUp(); }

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
