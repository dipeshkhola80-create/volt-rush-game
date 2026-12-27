// Keyboard input (touch controls arrive in Stage 7). Produces a normalised input state.
const MAP = { KeyW:'up', ArrowUp:'up', KeyS:'down', ArrowDown:'down', KeyA:'left', ArrowLeft:'left', KeyD:'right', ArrowRight:'right' };
export class Controls {
  constructor() {
    this.keys = {}; this.touch = { throttle: 0, brake: 0, steer: 0 }; this.onCamera = null; this.onShiftUp = null; this.onShiftDown = null; this.onMode = null; this.onDensity = null; this.onTime = null; this.onFx = null; this.onPause = null; this.onHornDown = null; this.onHornUp = null;
    addEventListener('keydown', e => {
      if (MAP[e.code] || e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      if (MAP[e.code]) this.keys[MAP[e.code]] = true;
      if (e.code === 'KeyE' && this.onShiftUp) this.onShiftUp();
      if (e.code === 'KeyQ' && this.onShiftDown) this.onShiftDown();
      if (e.code === 'KeyT' && this.onMode) this.onMode();
      if (e.code === 'KeyN' && this.onTime) this.onTime();
      if (e.code === 'KeyG' && this.onFx) this.onFx();
      if (e.code === 'KeyV' && this.onDensity) this.onDensity();
      if (e.code === 'KeyC' && this.onCamera) this.onCamera();
      if (e.code === 'KeyH' && this.onHornDown) this.onHornDown();
      if ((e.code === 'KeyP' || e.code === 'Escape') && this.onPause) this.onPause();
    });
    addEventListener('keyup', e => {
      if (MAP[e.code]) this.keys[MAP[e.code]] = false;
      if (e.code === 'KeyH' && this.onHornUp) this.onHornUp();
    });
    addEventListener('blur', () => { this.keys = {}; if (this.onHornUp) this.onHornUp(); });
  }
  get state() {
    const k = this.keys, t = this.touch, ks = (k.right ? 1 : 0) - (k.left ? 1 : 0);   // keyboard and on-screen controls both work
    return { throttle: Math.max(k.up ? 1 : 0, t.throttle), brake: Math.max(k.down ? 1 : 0, t.brake), steer: ks || t.steer };
  }
}
