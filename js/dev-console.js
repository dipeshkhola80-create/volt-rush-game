import { parseCheatCode, CHEAT_CODE_HELP } from './cheat-codes.js';
import { LEVELS } from './levels.js';
import { CITY_CHALLENGES, saveCityProgress } from './city-data.js';

// Hidden Developer Cheat Console for jumping directly to any stage, level, city challenge,
// unlocking all progression, testing weather, or adding test VC credits.
// Trigger: press ` (backquote), Ctrl+Shift+D, or tap the VOLT RUSH logo 5 times.
export class DevConsole {
  constructor(game, store, menu) {
    this.game = game;
    this.store = store;
    this.menu = menu;
    this.isOpen = false;
    this.tapCount = 0;
    this.tapTimer = null;

    this.root = document.createElement('div');
    this.root.id = 'dev-console';
    this.root.className = 'hidden';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Developer Cheat Console');

    const hwyBtns = LEVELS.map((_, i) =>
      `<button type="button" class="dev-chip" data-code="LVL ${i + 1}">L${i + 1}</button>`
    ).join('');
    const cityBtns = CITY_CHALLENGES.map((ch, i) =>
      `<button type="button" class="dev-chip ${ch.type === 'parking' ? 'park' : ''}" data-code="CITY ${i + 1}">${i + 1} · ${ch.type === 'parking' ? 'PARK' : 'GATE'}</button>`
    ).join('');

    this.root.innerHTML = `
      <div class="dev-card">
        <div class="dev-head">
          <div>
            <div class="dev-kicker">DEVELOPER TOOLS</div>
            <h3>CHEAT CONSOLE</h3>
          </div>
          <button type="button" class="dev-close" aria-label="Close cheat console">✕</button>
        </div>
        <form class="dev-form" autocomplete="off">
          <input type="text" id="dev-input" placeholder="Enter code (e.g. UNLOCKALL, LVL 10, CITY, CITY 3, CASH)..." spellcheck="false" />
          <button type="submit" class="dev-run">RUN</button>
        </form>
        <div class="dev-status" id="dev-status" aria-live="polite">Shortcut: <code>\`</code> or <code>Ctrl+Shift+D</code> · Type <code>HELP</code> for all codes</div>

        <div class="dev-section">
          <span class="dev-label">QUICK ACTIONS</span>
          <div class="dev-row">
            <button type="button" class="dev-chip accent" data-code="UNLOCKALL">UNLOCK ALL</button>
            <button type="button" class="dev-chip city" data-code="CITY">STAGE 2 · CITY ROAM</button>
            <button type="button" class="dev-chip" data-code="FREE">HWY FREE DRIVE</button>
            <button type="button" class="dev-chip gold" data-code="CASH">+5,000 VC</button>
            <button type="button" class="dev-chip danger" data-code="RESETDEV">RESET LOCK</button>
          </div>
        </div>

        <div class="dev-section">
          <span class="dev-label">STAGE 1 · HIGHWAY LEVELS (1–10)</span>
          <div class="dev-row">${hwyBtns}</div>
        </div>

        <div class="dev-section">
          <span class="dev-label">STAGE 2 · CITY CHALLENGES (1–6)</span>
          <div class="dev-row">${cityBtns}</div>
        </div>

        <div class="dev-section">
          <span class="dev-label">TIME OF DAY</span>
          <div class="dev-row">
            <button type="button" class="dev-chip" data-code="DAY">DAY</button>
            <button type="button" class="dev-chip" data-code="SUNSET">SUNSET</button>
            <button type="button" class="dev-chip" data-code="NIGHT">NIGHT</button>
          </div>
        </div>

        <div class="dev-help" id="dev-help" hidden>
          ${CHEAT_CODE_HELP.map(h => `<div><b>${h.code}</b> — ${h.desc}</div>`).join('')}
        </div>
      </div>
    `;
    document.body.appendChild(this.root);

    this.input = this.root.querySelector('#dev-input');
    this.statusEl = this.root.querySelector('#dev-status');
    this.helpEl = this.root.querySelector('#dev-help');

    this._bindEvents();
  }

  _bindEvents() {
    this.root.querySelector('.dev-close').addEventListener('click', () => this.close());
    this.root.addEventListener('pointerdown', e => {
      if (e.target === this.root) this.close();
    });

    this.root.querySelector('.dev-form').addEventListener('submit', e => {
      e.preventDefault();
      this.execute(this.input.value);
    });

    // Prevent typing inside the cheat console from steering the car or triggering shortcuts
    this.input.addEventListener('keydown', e => {
      e.stopPropagation();
    });
    this.input.addEventListener('keyup', e => e.stopPropagation());

    this.root.querySelectorAll('.dev-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const code = btn.dataset.code || '';
        this.input.value = code;
        this.execute(code);
      });
    });

    // Global keyboard shortcut: ` (Backquote) or Ctrl+Shift+D
    window.addEventListener('keydown', e => {
      const tag = document.activeElement?.tagName;
      const inOtherInput = !this.isOpen && (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT');
      if (inOtherInput) return;

      const isBackquote = e.code === 'Backquote' && !e.altKey && !e.metaKey && !e.ctrlKey;
      const isCombo = e.ctrlKey && e.shiftKey && (e.key === 'D' || e.key === 'd');
      if (isBackquote || isCombo) {
        e.preventDefault();
        e.stopPropagation();
        this.toggle();
      }
    }, true);

    // 5 quick taps on the VOLT RUSH brand logo opens the cheat console (touch-friendly)
    const brand = document.querySelector('.vm-brand-wrap');
    if (brand) {
      let lastTapAt = 0;
      const onTap = e => {
        const now = performance.now();
        // Prevent double-counting when both pointerup and click fire for the same tap.
        if (now - lastTapAt < 80) return;
        lastTapAt = now;
        if (e.type === 'pointerup' && e.pointerType === 'mouse' && e.button !== 0) return;
        this.tapCount++;
        clearTimeout(this.tapTimer);
        this.tapTimer = setTimeout(() => { this.tapCount = 0; }, 2200);
        if (this.tapCount >= 5) {
          this.tapCount = 0;
          clearTimeout(this.tapTimer);
          this.open();
        }
      };
      brand.addEventListener('pointerup', onTap);
      brand.addEventListener('click', onTap);
    }
  }

  _setStatus(msg, kind = 'info') {
    this.statusEl.textContent = msg;
    this.statusEl.dataset.kind = kind;
  }

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.root.classList.remove('hidden');
    if (this.game.sessionActive && !this.game.paused) {
      this.game.setPaused(true, 'manual');
    }
    this.game.controls?.reset();
    this.game.touch?.releaseAll();
    setTimeout(() => this.input?.focus(), 40);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.add('hidden');
    this.input.blur();
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  _unlockAll() {
    if (this.store?.devUnlockAll) this.store.devUnlockAll();
    saveCityProgress(CITY_CHALLENGES.map(c => c.id));
    this.menu?.render?.();
  }

  _hideOverlays() {
    document.querySelectorAll('.vr-result').forEach(el => el.remove());
    if (this.game.inGarage && this.game.exitGarage) this.game.exitGarage();
    this.menu?.setCareerOpen?.(false);
    this.close();
  }

  execute(raw) {
    const cmd = parseCheatCode(raw);
    if (!cmd.ok) {
      this._setStatus(cmd.error, 'err');
      return false;
    }

    switch (cmd.action) {
      case 'help':
        this.helpEl.hidden = false;
        this._setStatus('Showing all developer cheat codes below.', 'ok');
        return true;

      case 'unlockAll':
        this._unlockAll();
        this._setStatus('Unlocked all 10 Highway levels + Stage 2 Open City & all 6 City challenges.', 'ok');
        return true;

      case 'resetProgress':
        if (this.store?.devResetProgress) this.store.devResetProgress();
        saveCityProgress([]);
        this.menu?.render?.();
        this._setStatus('Progress reset to Level 1. Stage 2 Open City is locked again.', 'ok');
        return true;

      case 'highwayFree':
        this._hideOverlays();
        this.menu.launch(null);
        return true;

      case 'highwayLevel':
        if (this.store?.devUnlockAll) this.store.devUnlockAll();
        this.menu?.render?.();
        this._hideOverlays();
        this.menu.launch(cmd.index);
        return true;

      case 'cityRoam':
        this._unlockAll();
        this._hideOverlays();
        this.menu.launchCity(null);
        return true;

      case 'cityChallenge':
        this._unlockAll();
        this._hideOverlays();
        this.menu.launchCity(cmd.index);
        return true;

      case 'addCredits':
        this.store?.addCredits?.(cmd.amount);
        this.menu?.render?.();
        this._setStatus(`Added +${cmd.amount.toLocaleString()} VC.`, 'ok');
        return true;

      case 'tod':
        this.game.tod?.set(cmd.value, true);
        this._setStatus(`Time of day set to ${cmd.value.toUpperCase()}.`, 'ok');
        return true;

      default:
        return false;
    }
  }
}
