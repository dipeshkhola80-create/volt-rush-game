import { LEVELS } from './levels.js';
import { getCarById } from './catalog.js';
import { crazyGames } from './crazygames.js';

const el = (tag, cls, html = '') => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html) n.innerHTML = html;
  return n;
};

const renderRewardList = summary => {
  if (!summary || !summary.items || !summary.items.length) return '';
  const rows = summary.items
    .map(i => `<div class="vr-rew-row"><span>${i.label}${i.count > 1 ? ` ×${i.count}` : ''}</span><b>+${i.amount.toLocaleString()} VC</b></div>`)
    .join('');
  return `<div class="vr-rewards">${rows}<div class="vr-rew-total"><span>TOTAL EARNED</span><b>+${summary.total.toLocaleString()} VC</b></div></div>`;
};

const VOLT_MARK_SVG = `<svg class="vm-bolt" viewBox="0 0 28 32" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="vmBoltGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#6ef7ff" />
      <stop offset="55%" stop-color="#00e5ff" />
      <stop offset="100%" stop-color="#d946ef" />
    </linearGradient>
  </defs>
  <path d="M16.5 1.5L3 18.2h9.2L10.4 30.5 25 13.4h-9.4L16.5 1.5z" fill="url(#vmBoltGrad)" />
</svg>`;

const SOUND_ICON_ON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 10v4h4l5 5V5L7 10H3zm13.5 2a4.5 4.5 0 0 0-2.5-4.03v8.05A4.48 4.48 0 0 0 16.5 12zM14 3.23v2.06a7 7 0 0 1 0 13.42v2.06a9 9 0 0 0 0-17.54z"/></svg>`;
const SOUND_ICON_OFF = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.5 12a4.5 4.5 0 0 0-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zM19 12a7 7 0 0 1-.54 2.64l1.51 1.51A8.8 8.8 0 0 0 21 12a9 9 0 0 0-7-8.77v2.06A7 7 0 0 1 19 12zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25A6.97 6.97 0 0 1 14 18.7v2.06a8.98 8.98 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>`;

export class LevelMenu {
  constructor(game, store = null) {
    this.game = game;
    this.store = store;
    this.onMultiplayer = null;
    this.onOpenGarage = null;
    this.careerOpen = false;
    this.activeKey = 'play';
    this.cgUser = crazyGames.getState()?.user || null;

    this.root = el('section', 'vr-menu');
    this.root.setAttribute('aria-label', 'VOLT RUSH Main Menu');
    this.root.innerHTML = `
      <div class="vm-amb" aria-hidden="true">
        <div class="vm-scrim-left"></div>
        <div class="vm-scrim-edges"></div>
        <div class="vm-glow-cyan"></div>
        <div class="vm-glow-mag"></div>
        <div class="vm-streaks">
          <i class="vm-streak s1"></i>
          <i class="vm-streak s2"></i>
          <i class="vm-streak s3"></i>
          <i class="vm-streak s4"></i>
          <i class="vm-streak s5"></i>
          <i class="vm-streak s6"></i>
        </div>
        <div class="vm-flare"></div>
      </div>

      <header class="vm-top">
        <div class="vm-brand-wrap">
          ${VOLT_MARK_SVG}
          <span class="vm-brand">VOLT <span>RUSH</span></span>
        </div>
        <div class="vm-top-rail" aria-hidden="true"></div>
        <div class="vm-stats-bar">
          <span class="vm-vc" id="vm-vc">0 VC</span>
          <span class="vm-sep" aria-hidden="true"></span>
          <div class="vm-prog">
            <span class="vm-lvl" id="vm-lvl">1/10</span>
            <span class="vm-prog-track"><i class="vm-prog-fill" id="vm-prog-fill"></i></span>
          </div>
          <span class="vm-sep vm-sep-user" aria-hidden="true"></span>
          <span class="vm-player" id="vm-player">VOLT PULSE S</span>
        </div>
      </header>

      <nav class="vm-nav" aria-label="Main Menu">
        <button type="button" class="vm-item active" data-action="play">
          <span class="vm-item-fx" aria-hidden="true"><i class="vm-shard sh1"></i><i class="vm-shard sh2"></i><i class="vm-shard sh3"></i></span>
          <span class="vm-item-label">PLAY</span>
        </button>
        <button type="button" class="vm-item" data-action="career" aria-expanded="false" aria-controls="vm-career-drawer">
          <span class="vm-item-fx" aria-hidden="true"><i class="vm-shard sh1"></i><i class="vm-shard sh2"></i><i class="vm-shard sh3"></i></span>
          <span class="vm-item-label">CAREER</span>
        </button>
        <button type="button" class="vm-item" data-action="garage">
          <span class="vm-item-fx" aria-hidden="true"><i class="vm-shard sh1"></i><i class="vm-shard sh2"></i><i class="vm-shard sh3"></i></span>
          <span class="vm-item-label">GARAGE</span>
        </button>
        <button type="button" class="vm-item" data-action="multiplayer">
          <span class="vm-item-fx" aria-hidden="true"><i class="vm-shard sh1"></i><i class="vm-shard sh2"></i><i class="vm-shard sh3"></i></span>
          <span class="vm-item-label">MULTIPLAYER</span>
        </button>
        <button type="button" class="vm-item" data-action="settings">
          <span class="vm-item-fx" aria-hidden="true"><i class="vm-shard sh1"></i><i class="vm-shard sh2"></i><i class="vm-shard sh3"></i></span>
          <span class="vm-item-label">SETTINGS</span>
        </button>
      </nav>

      <aside class="vm-career" id="vm-career-drawer" aria-label="Career Challenges" aria-hidden="true">
        <div class="vm-career-head">
          <div>
            <div class="vm-career-kicker">HIGHWAY PROGRESSION</div>
            <h2>CAREER</h2>
          </div>
          <button type="button" class="vm-career-close" aria-label="Close career list">✕</button>
        </div>
        <div class="vm-career-meta" id="vm-career-meta">0 / 10 COMPLETED</div>
        <div class="vr-grid" id="vm-career-grid"></div>
      </aside>

      <footer class="vm-bottom">
        <div class="vm-tagline-block">
          <span class="vm-tagline">FEEL THE POWER. OWN THE ROAD.</span>
        </div>
        <div class="vm-quick">
          <button type="button" class="vm-qbtn" data-gar="shop">SHOP</button>
          <button type="button" class="vm-qbtn" data-gar="upgrades">UPGRADES</button>
          <button type="button" class="vm-qbtn vm-sound-btn" id="vm-sound-btn" aria-label="Toggle sound">
            <span class="vm-sound-ico">${SOUND_ICON_ON}</span>
            <span class="vm-sound-txt">SOUND: ON</span>
          </button>
        </div>
      </footer>
    `;
    document.body.appendChild(this.root);

    this.grid = this.root.querySelector('#vm-career-grid');
    this.drawer = this.root.querySelector('#vm-career-drawer');
    this.careerBtn = this.root.querySelector('[data-action="career"]');
    this.careerMeta = this.root.querySelector('#vm-career-meta');
    this.vcEl = this.root.querySelector('#vm-vc');
    this.lvlEl = this.root.querySelector('#vm-lvl');
    this.progFill = this.root.querySelector('#vm-prog-fill');
    this.playerEl = this.root.querySelector('#vm-player');
    this.soundBtn = this.root.querySelector('#vm-sound-btn');
    this.soundIco = this.root.querySelector('.vm-sound-ico');
    this.soundTxt = this.root.querySelector('.vm-sound-txt');
    this.navItems = Array.from(this.root.querySelectorAll('.vm-item'));

    this._bindNav();
    this._bindQuickActions();
    this._bindSound();
    this._bindParallax();

    this.root.querySelectorAll('button').forEach(b => {
      b.addEventListener('pointerdown', () => game.audio.unlock(), { once: true });
    });

    if (this.store) this.store.subscribe(() => this.render());
    crazyGames.onChange(state => {
      this.cgUser = state?.user || null;
      this._syncProfile();
    });

    addEventListener('keydown', e => {
      if (this.root.classList.contains('hidden')) return;
      if (e.key === 'Escape' && this.careerOpen) {
        e.preventDefault();
        this.setCareerOpen(false);
        this.careerBtn?.focus();
      }
    });

    this.render();
  }

  _bindNav() {
    this.navItems.forEach((btn, idx) => {
      const action = btn.dataset.action;
      btn.addEventListener('pointerenter', () => this._setActive(action));
      btn.addEventListener('focus', () => this._setActive(action));
      btn.addEventListener('click', () => {
        this._setActive(action);
        if (action === 'play') {
          this.launch(null);
        } else if (action === 'career') {
          this.setCareerOpen(!this.careerOpen);
        } else if (action === 'garage') {
          this.setCareerOpen(false);
          if (this.onOpenGarage) this.onOpenGarage('garage');
        } else if (action === 'multiplayer') {
          this.setCareerOpen(false);
          if (this.onMultiplayer) this.onMultiplayer();
        } else if (action === 'settings') {
          this.setCareerOpen(false);
          if (this.onOpenGarage) this.onOpenGarage('settings');
        }
      });
      btn.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
          e.preventDefault();
          const next = this.navItems[(idx + 1) % this.navItems.length];
          next.focus();
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const prev = this.navItems[(idx - 1 + this.navItems.length) % this.navItems.length];
          prev.focus();
        }
      });
    });

    this.root.querySelector('.vm-career-close').addEventListener('click', () => {
      this.setCareerOpen(false);
      this.careerBtn?.focus();
    });
  }

  _bindQuickActions() {
    this.root.querySelectorAll('.vm-qbtn[data-gar]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.setCareerOpen(false);
        if (this.onOpenGarage) this.onOpenGarage(btn.dataset.gar);
      });
    });
  }

  _bindSound() {
    const sync = () => {
      const plat = Boolean(this.game.audio?.platformMuted);
      const eff = Boolean(this.game.audio?.effectivelyMuted);
      this.soundBtn.disabled = plat;
      this.soundBtn.classList.toggle('muted', eff);
      this.soundIco.innerHTML = eff ? SOUND_ICON_OFF : SOUND_ICON_ON;
      if (plat) {
        this.soundTxt.textContent = 'MUTED (SDK)';
      } else {
        this.soundTxt.textContent = this.game.audio?.muted ? 'SOUND: OFF' : 'SOUND: ON';
      }
    };
    sync();
    if (this.game.audio?.onMuteChange) this.game.audio.onMuteChange(sync);
    this.soundBtn.addEventListener('click', () => {
      if (this.game.audio?.platformMuted) return;
      this.game.audio.setMuted(!this.game.audio.muted);
      sync();
    });
  }

  _bindParallax() {
    if (!window.matchMedia || !window.matchMedia('(pointer: fine)').matches) return;
    addEventListener('pointermove', e => {
      if (this.root.classList.contains('hidden') || this.game.inGarage) return;
      if (e.pointerType && e.pointerType !== 'mouse') return;
      const nx = (e.clientX / Math.max(1, innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, innerHeight)) * 2 - 1;
      this.game.garage?.setParallax(nx, ny);
    });
    document.addEventListener('pointerleave', () => {
      this.game.garage?.setParallax(0, 0);
    });
  }

  _setActive(key) {
    this.activeKey = key;
    this.navItems.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.action === key);
    });
  }

  setCareerOpen(open) {
    this.careerOpen = Boolean(open);
    this.drawer.classList.toggle('show', this.careerOpen);
    this.drawer.setAttribute('aria-hidden', this.careerOpen ? 'false' : 'true');
    this.careerBtn?.setAttribute('aria-expanded', this.careerOpen ? 'true' : 'false');
    if (this.careerOpen) {
      this._setActive('career');
    } else if (this.activeKey === 'career') {
      this._setActive('play');
    }
  }

  get unlocked() {
    if (this.store) return this.store.getProfile().unlockedLevel;
    try {
      return Math.max(1, Math.min(10, Number(localStorage.getItem('volt-rush-unlocked') || 1)));
    } catch {
      return 1;
    }
  }

  _syncProfile() {
    const p = this.store ? this.store.getProfile() : null;
    if (p) {
      this.vcEl.textContent = `${p.credits.toLocaleString()} VC`;
      const done = Array.isArray(p.completedLevels) ? p.completedLevels.length : 0;
      const unlocked = Math.max(1, Math.min(LEVELS.length, p.unlockedLevel || 1));
      this.lvlEl.textContent = `${unlocked}/${LEVELS.length}`;
      this.progFill.style.width = `${Math.round((done / LEVELS.length) * 100)}%`;
      this.careerMeta.textContent = `${done} / ${LEVELS.length} COMPLETED · ${p.ownedCars.length}/10 CARS`;
      const carName = getCarById(p.selectedCarId).name.toUpperCase();
      this.playerEl.textContent = this.cgUser?.username ? this.cgUser.username.toUpperCase() : carName;
    } else {
      const unlocked = this.unlocked;
      this.lvlEl.textContent = `${unlocked}/${LEVELS.length}`;
      this.progFill.style.width = `${Math.round(((unlocked - 1) / LEVELS.length) * 100)}%`;
      this.careerMeta.textContent = `${unlocked - 1} / ${LEVELS.length} COMPLETED`;
      this.playerEl.textContent = this.cgUser?.username ? this.cgUser.username.toUpperCase() : 'RACER';
    }
  }

  render() {
    this._syncProfile();
    const completed = this.store ? (this.store.getProfile().completedLevels || []) : [];
    this.grid.innerHTML = '';
    LEVELS.forEach((l, i) => {
      const open = i < this.unlocked;
      const done = completed.includes(i);
      const cls = 'vr-level' + (open ? '' : ' locked') + (done ? ' done' : '');
      const status = done ? '✓ ' : '';
      const b = el(
        'button',
        cls,
        `<b>${String(i + 1).padStart(2, '0')}</b><span>${status}${l.name}</span><small>${open ? l.goal : 'LOCKED · COMPLETE PREVIOUS'}</small>`
      );
      b.type = 'button';
      b.disabled = !open;
      b.addEventListener('click', () => this.launch(i));
      this.grid.appendChild(b);
    });
  }

  launch(index) {
    this.setCareerOpen(false);
    this.root.classList.add('hidden');
    this.game.begin(index);
  }

  show() {
    this.setCareerOpen(false);
    this._setActive('play');
    this.game.enterMenu();
    this.root.classList.remove('hidden');
    this.render();
  }

  complete(index, stats, summary = null) {
    this.render();
    const done = el('div', 'vr-result');
    done.innerHTML = `<div class="vr-result-card">
      <div class="vr-kicker">${index === 9 ? 'CHAMPION' : 'LEVEL COMPLETE'}</div>
      <h2>${index === 9 ? 'ULTIMATE RUSH CONQUERED!' : 'NICE DRIVING!'}</h2>
      <p>${index === null ? 'Free drive session finished.' : `You completed ${LEVELS[index].name}.`}</p>
      <div class="vr-stats">${Math.round(stats.maxSpeed * 3.6)} <small>KM/H TOP SPEED</small><br>${stats.overtakes} <small>OVERTAKES</small></div>
      ${renderRewardList(summary)}
      <button type="button" class="vr-next">${index !== null && index < 9 ? 'NEXT LEVEL' : 'BACK TO MENU'}</button>
      <button type="button" class="vr-menu-btn vr-gar-btn">OPEN GARAGE</button>
      <button type="button" class="vr-menu-btn vr-lvl-btn">LEVEL SELECT</button>
    </div>`;
    document.body.appendChild(done);
    done.querySelector('.vr-next').onclick = () => {
      done.remove();
      if (index !== null && index < 9) this.launch(index + 1);
      else this.show();
    };
    done.querySelector('.vr-gar-btn').onclick = () => {
      done.remove();
      if (this.onOpenGarage) this.onOpenGarage('garage');
      else this.show();
    };
    done.querySelector('.vr-lvl-btn').onclick = () => {
      done.remove();
      this.show();
      this.setCareerOpen(true);
    };
  }

  failed(index, stats, reason, summary = null) {
    const done = el('div', 'vr-result');
    done.innerHTML = `<div class="vr-result-card">
      <div class="vr-kicker">CHALLENGE FAILED</div>
      <h2>TRY AGAIN</h2>
      <p>${reason}</p>
      <div class="vr-stats">${Math.round(stats.maxSpeed * 3.6)} <small>KM/H TOP SPEED</small><br>${stats.overtakes} <small>OVERTAKES</small></div>
      ${renderRewardList(summary)}
      <button type="button" class="vr-next">RETRY LEVEL</button>
      <button type="button" class="vr-menu-btn vr-gar-btn">UPGRADE CAR</button>
      <button type="button" class="vr-menu-btn vr-lvl-btn">LEVEL SELECT</button>
    </div>`;
    document.body.appendChild(done);
    done.querySelector('.vr-next').onclick = () => { done.remove(); this.launch(index); };
    done.querySelector('.vr-gar-btn').onclick = () => {
      done.remove();
      if (this.onOpenGarage) this.onOpenGarage('upgrades');
      else this.show();
    };
    done.querySelector('.vr-lvl-btn').onclick = () => {
      done.remove();
      this.show();
      this.setCareerOpen(true);
    };
  }
}
