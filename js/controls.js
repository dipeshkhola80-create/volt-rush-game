// Keyboard input + normalized touch state merger.
const MAP = { KeyW:'up', ArrowUp:'up', KeyS:'down', ArrowDown:'down', KeyA:'left', ArrowLeft:'left', KeyD:'right', ArrowRight:'right', Space:'ebrake', KeyB:'ebrake', ShiftLeft:'nitro', ShiftRight:'nitro' };
const isEditable = target => {
  if (!target) return false;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || target.isContentEditable) return true;
  if (tag === 'INPUT') {
    const type = (target.type || 'text').toLowerCase();
    return type !== 'range' && type !== 'checkbox' && type !== 'radio' && type !== 'button';
  }
  return false;
};

export class Controls {
  constructor() {
    this.keys = {};
    this.touch = { throttle: 0, brake: 0, ebrake: 0, nitro: 0, steer: 0 };
    this.onCamera = null;
    this.onShiftUp = null;
    this.onShiftDown = null;
    this.onMode = null;
    this.onDensity = null;
    this.onTime = null;
    this.onFx = null;
    this.onPause = null;
    this.onHornDown = null;
    this.onHornUp = null;
    this.onLowBeam = null;
    this.onHighBeam = null;
    this.onHazards = null;
    this.onWipers = null;
    this.onPhoto = null;
    this.onFullscreen = null;
    this.onIsBlocked = null;
    this.onCanPause = null;
    addEventListener('keydown', e => {
      const editing = isEditable(e.target);
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (editing) return;
        const canPause = this.onCanPause ? this.onCanPause() : Boolean(this.onPause);
        if (!canPause) return;
        e.preventDefault();
        if (e.repeat) return;
        if (this.onPause) this.onPause(e);
        return;
      }
      if (editing) return;
      if (MAP[e.code] || e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      if (this.onIsBlocked && this.onIsBlocked()) return;
      if (MAP[e.code]) this.keys[MAP[e.code]] = true;
      if (e.code === 'KeyE' && this.onShiftUp) this.onShiftUp();
      if (e.code === 'KeyQ' && this.onShiftDown) this.onShiftDown();
      if (e.code === 'KeyT' && this.onMode) this.onMode();
      if (e.code === 'KeyN' && this.onTime) this.onTime();
      if (e.code === 'KeyG' && this.onFx) this.onFx();
      if (e.code === 'KeyV' && this.onDensity) this.onDensity();
      if (e.code === 'KeyC' && this.onCamera) this.onCamera();
      if (e.code === 'KeyH' && this.onHornDown) this.onHornDown();
      if (e.code === 'KeyL' && this.onLowBeam) this.onLowBeam();
      if (e.code === 'KeyF' && this.onHighBeam) this.onHighBeam();
      if (e.code === 'KeyZ' && this.onHazards) this.onHazards();
      if (e.code === 'KeyX' && this.onWipers) this.onWipers();
      if (e.code === 'KeyO' && this.onPhoto) this.onPhoto();
    });
    addEventListener('keyup', e => {
      if (MAP[e.code]) this.keys[MAP[e.code]] = false;
      if (e.code === 'KeyH' && this.onHornUp) this.onHornUp();
    });
    addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.reset();
    });
  }
  reset() {
    this.keys = {};
    this.touch.ebrake = 0;
    this.touch.nitro = 0;
    if (this.onHornUp) this.onHornUp();
  }
  get state() {
    if (this.onIsBlocked && this.onIsBlocked()) return { throttle: 0, brake: 0, ebrake: 0, nitro: 0, steer: 0 };
    const k = this.keys, t = this.touch, ks = (k.right ? 1 : 0) - (k.left ? 1 : 0);
    return {
      throttle: Math.max(k.up ? 1 : 0, t.throttle),
      brake: Math.max(k.down ? 1 : 0, t.brake),
      ebrake: Math.max(k.ebrake ? 1 : 0, t.ebrake || 0),
      nitro: Math.max(k.nitro ? 1 : 0, t.nitro || 0),
      steer: ks || t.steer,
    };
  }
}
