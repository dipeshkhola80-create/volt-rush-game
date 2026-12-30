import { LEVELS } from './levels.js';
import { CARS, getCarById } from './catalog.js';
import { getDailyChallenge } from './economy.js';
import { computeDailyLoginState, computeNextCarProgress, ACHIEVEMENTS } from './gameplay-systems.js';
import { crazyGames } from './crazygames.js';
import { playgama } from './playgama.js';
import { CITY_CHALLENGES, isStage2Unlocked, loadCityProgress } from './city-data.js';
import { trackRestart } from './analytics.js';
import { runWithModeLoading } from './loading.js';

const isPlaygamaBuild = () => typeof __BUILD_TARGET__ !== 'undefined' && __BUILD_TARGET__ === 'playgama';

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
const PLAY_ICON_SVG = `<svg class="vm-play-ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 4.5v15l12.5-7.5z"/></svg>`;
const BADGE_ICON_SVG = `<svg class="vm-q-ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.9z"/></svg>`;
const SHOP_ICON_SVG = `<svg class="vm-q-ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M6 8h12l-1 12H7L6 8zm3 0V6a3 3 0 0 1 6 0v2"/></svg>`;
const UPG_ICON_SVG = `<svg class="vm-q-ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>`;
const LOCK_ICON_SVG = `<svg class="vr-lock-ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M7 11V8a5 5 0 0 1 10 0v3"/><rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;

export class LevelMenu {
  constructor(game, store = null) {
    this.game = game;
    this.store = store;
    this.onMultiplayer = null;
    this.onOpenGarage = null;
    this.careerOpen = false;
    this.stageTab = 'highway';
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
          <span class="vm-vc" id="vm-vc" title="Volt Credits">0 VC</span>
          <span class="vm-sep" aria-hidden="true"></span>
          <div class="vm-prog" title="Career progression & unlocked level">
            <span class="vm-stat-k">LVL</span>
            <span class="vm-lvl" id="vm-lvl">1/10</span>
            <span class="vm-prog-track"><i class="vm-prog-fill" id="vm-prog-fill"></i></span>
          </div>
          <span class="vm-sep vm-sep-user" aria-hidden="true"></span>
          <span class="vm-player" id="vm-player" title="Active vehicle">BALENO ALPHA</span>
        </div>
      </header>

      <nav class="vm-nav" aria-label="Main Menu">
        <button type="button" class="vm-item vm-item-play active" data-action="play">
          <span class="vm-item-fx" aria-hidden="true"><i class="vm-shard sh1"></i><i class="vm-shard sh2"></i><i class="vm-shard sh3"></i></span>
          <span class="vm-play-row">
            <span class="vm-item-label">FREE RIDE</span>
            ${PLAY_ICON_SVG}
          </span>
          <span class="vm-play-sub">OPEN ROAD · INSTANT DRIVE</span>
        </button>
        <button type="button" class="vm-item" data-action="career" aria-expanded="false" aria-controls="vm-career-drawer">
          <span class="vm-item-fx" aria-hidden="true"><i class="vm-shard sh1"></i><i class="vm-shard sh2"></i><i class="vm-shard sh3"></i></span>
          <span class="vm-item-idx" aria-hidden="true">01</span>
          <span class="vm-item-label">CAREER</span>
        </button>
        <button type="button" class="vm-item" data-action="garage">
          <span class="vm-item-fx" aria-hidden="true"><i class="vm-shard sh1"></i><i class="vm-shard sh2"></i><i class="vm-shard sh3"></i></span>
          <span class="vm-item-idx" aria-hidden="true">02</span>
          <span class="vm-item-label">GARAGE</span>
        </button>
        ${isPlaygamaBuild() ? '' : `<button type="button" class="vm-item" data-action="multiplayer">
          <span class="vm-item-fx" aria-hidden="true"><i class="vm-shard sh1"></i><i class="vm-shard sh2"></i><i class="vm-shard sh3"></i></span>
          <span class="vm-item-idx" aria-hidden="true">03</span>
          <span class="vm-item-label">MULTIPLAYER</span>
        </button>`}
        <button type="button" class="vm-item" data-action="settings">
          <span class="vm-item-fx" aria-hidden="true"><i class="vm-shard sh1"></i><i class="vm-shard sh2"></i><i class="vm-shard sh3"></i></span>
          <span class="vm-item-idx" aria-hidden="true">${isPlaygamaBuild() ? '03' : '04'}</span>
          <span class="vm-item-label">SETTINGS</span>
        </button>
      </nav>

      <aside class="vm-career" id="vm-career-drawer" aria-label="Career Challenges" aria-hidden="true">
        <div class="vm-career-head">
          <div>
            <div class="vm-career-kicker" id="vm-career-kicker">HIGHWAY PROGRESSION</div>
            <h2>CAREER</h2>
          </div>
          <button type="button" class="vm-career-close" aria-label="Close career list">✕</button>
        </div>
        <div class="vm-stage-tabs" role="tablist" aria-label="Career Stage">
          <button type="button" class="vm-stage-tab active" data-stage="highway" role="tab" aria-selected="true">STAGE 1 · HIGHWAY</button>
          <button type="button" class="vm-stage-tab" data-stage="city" role="tab" aria-selected="false">STAGE 2 · CITY</button>
        </div>
        <div class="vm-career-meta" id="vm-career-meta">0 / 10 COMPLETED</div>
        <div class="vr-grid" id="vm-career-grid"></div>
      </aside>

      <div class="vm-retention" id="vm-retention">
        <div class="vm-ret-card vm-daily-card">
          <div class="vm-ret-row">
            <span class="vm-ret-label">DAILY</span>
            <b class="vm-streak" id="vm-streak">0D STREAK</b>
          </div>
          <div class="vm-ret-desc" id="vm-daily-desc">Drive 5 km today</div>
          <button type="button" class="vm-claim-btn" id="vm-claim-login" hidden>CLAIM +200 VC</button>
        </div>
        <div class="vm-ret-card vm-nextcar-card">
          <div class="vm-ret-row">
            <span class="vm-ret-label">NEXT CAR</span>
            <b id="vm-nextcar-name">—</b>
          </div>
          <div class="vm-nextcar-track"><i id="vm-nextcar-fill"></i></div>
          <div class="vm-ret-sub" id="vm-nextcar-sub"></div>
        </div>
      </div>

      <div class="vm-onboard-tip" id="vm-onboard-tip" hidden>
        <span><b>VC</b> buys cars &amp; upgrades · <b>1/10</b> shows your garage collection.</span>
        <button type="button" id="vm-tip-close" aria-label="Got it">OK</button>
      </div>

      <div class="vm-badges-modal" id="vm-badges-modal" hidden>
        <div class="vm-badges-card">
          <div class="vm-badges-head">
            <h3>BADGES &amp; RECORDS</h3>
            <button type="button" id="vm-badges-close" aria-label="Close">✕</button>
          </div>
          <div class="vm-records-row" id="vm-records-row"></div>
          <div class="vm-badges-list" id="vm-badges-list"></div>
        </div>
      </div>

      <footer class="vm-bottom">
        <div class="vm-tagline-block">
          <span class="vm-tagline">FEEL THE POWER. OWN THE ROAD.</span>
        </div>
        <div class="vm-quick">
          <button type="button" class="vm-qbtn" id="vm-badges-btn">${BADGE_ICON_SVG}<span>BADGES</span></button>
          <button type="button" class="vm-qbtn" data-gar="shop">${SHOP_ICON_SVG}<span>SHOP</span></button>
          <button type="button" class="vm-qbtn" data-gar="upgrades">${UPG_ICON_SVG}<span>UPGRADES</span></button>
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
    this.careerKicker = this.root.querySelector('#vm-career-kicker');
    this.stageTabs = Array.from(this.root.querySelectorAll('.vm-stage-tab'));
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

    this.stageTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        this.stageTab = tab.dataset.stage === 'city' ? 'city' : 'highway';
        this.stageTabs.forEach(t => {
          const active = t.dataset.stage === this.stageTab;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        this.render();
      });
    });
  }

  _bindQuickActions() {
    this.root.querySelectorAll('.vm-qbtn[data-gar]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.setCareerOpen(false);
        if (this.onOpenGarage) this.onOpenGarage(btn.dataset.gar);
      });
    });
    const claimBtn = this.root.querySelector('#vm-claim-login');
    if (claimBtn) {
      claimBtn.addEventListener('click', () => {
        const res = this.store?.claimDailyLogin?.();
        if (res?.ok) this.render();
      });
    }
    const tipClose = this.root.querySelector('#vm-tip-close');
    if (tipClose) {
      tipClose.addEventListener('click', () => {
        this.store?.markOnboarding?.('menuTipSeen');
        const tip = this.root.querySelector('#vm-onboard-tip');
        if (tip) tip.hidden = true;
      });
    }
    const badgesBtn = this.root.querySelector('#vm-badges-btn');
    const badgesModal = this.root.querySelector('#vm-badges-modal');
    const badgesClose = this.root.querySelector('#vm-badges-close');
    if (badgesBtn && badgesModal) {
      badgesBtn.addEventListener('click', () => {
        this._renderBadgesModal();
        badgesModal.hidden = false;
      });
    }
    if (badgesClose && badgesModal) {
      badgesClose.addEventListener('click', () => { badgesModal.hidden = true; });
    }
    if (badgesModal) {
      badgesModal.addEventListener('click', e => {
        if (e.target === badgesModal) badgesModal.hidden = true;
      });
    }
  }

  _renderBadgesModal() {
    const p = this.store?.getProfile?.();
    const recEl = this.root.querySelector('#vm-records-row');
    const listEl = this.root.querySelector('#vm-badges-list');
    if (!p || !recEl || !listEl) return;
    const totalStars = Object.values(p.missionStars || {}).reduce((s, n) => s + (Number(n) || 0), 0);
    recEl.innerHTML = `
      <div><b>${Math.round(p.stats?.bestDriftScore || 0).toLocaleString()}</b><span>BEST DRIFT</span></div>
      <div><b>${((p.stats?.totalDistanceM || 0) / 1000).toFixed(1)} km</b><span>DISTANCE</span></div>
      <div><b>★ ${totalStars}</b><span>STARS</span></div>
    `;
    const unlocked = new Set(p.achievements || []);
    listEl.innerHTML = ACHIEVEMENTS.map(a => {
      const done = unlocked.has(a.id);
      return `<div class="vm-badge-item${done ? ' done' : ''}">
        <div><b>${done ? '✓ ' : ''}${a.title}</b><small>${a.desc}</small></div>
        <em>+${a.rewardVC} VC</em>
      </div>`;
    }).join('');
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
      this.game.setMenuParallax?.(nx, ny);
      this.game.garage?.setParallax(nx, ny);
    });
    document.addEventListener('pointerleave', () => {
      this.game.setMenuParallax?.(0, 0);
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
    document.body.classList.toggle('vr-career-open', this.careerOpen);
    if (this.careerOpen) {
      this._setActive('career');
    } else if (this.activeKey === 'career') {
      this._setActive('play');
    }
  }

  get unlocked() {
    if (this.store) return this.store.getProfile().unlockedLevel;
    try {
      const raw = playgama.enabled ? playgama.dataGet('volt-rush-unlocked') : localStorage.getItem('volt-rush-unlocked');
      return Math.max(1, Math.min(10, Number(raw || 1)));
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

      // Daily login + streak + daily challenge
      const dayKey = new Date().toISOString().slice(0, 10);
      const loginState = computeDailyLoginState(p.daily || {}, dayKey);
      const streakEl = this.root.querySelector('#vm-streak');
      const dailyDesc = this.root.querySelector('#vm-daily-desc');
      const claimBtn = this.root.querySelector('#vm-claim-login');
      const dc = getDailyChallenge();
      if (streakEl) streakEl.textContent = `${loginState.streak}D STREAK`;
      if (dailyDesc) dailyDesc.textContent = p.daily?.claimed ? '✓ Daily challenge done' : dc.label;
      if (claimBtn) {
        claimBtn.hidden = !loginState.canClaim;
        if (loginState.canClaim) claimBtn.textContent = `CLAIM +${loginState.rewardVC} VC`;
      }

      // Next car progress bar
      const prog = computeNextCarProgress(CARS, p.ownedCars || [], p.credits || 0);
      const ncName = this.root.querySelector('#vm-nextcar-name');
      const ncFill = this.root.querySelector('#vm-nextcar-fill');
      const ncSub = this.root.querySelector('#vm-nextcar-sub');
      if (prog.car) {
        if (ncName) ncName.textContent = prog.car.name.toUpperCase();
        if (ncFill) ncFill.style.width = `${prog.pct}%`;
        if (ncSub) ncSub.textContent = prog.remaining === 0 ? 'Ready to buy in Shop!' : `${prog.remaining.toLocaleString()} VC to go (${prog.ownedCount}/${prog.totalCount})`;
      } else {
        if (ncName) ncName.textContent = 'ALL OWNED';
        if (ncFill) ncFill.style.width = '100%';
        if (ncSub) ncSub.textContent = `${prog.totalCount}/${prog.totalCount} cars collected`;
      }

      // One-time VC & collection tooltip
      const tip = this.root.querySelector('#vm-onboard-tip');
      if (tip) tip.hidden = Boolean(p.onboarding?.menuTipSeen);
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
    const starsMap = this.store ? (this.store.getProfile().missionStars || {}) : {};
    const cityUnlocked = isStage2Unlocked(completed);
    const cityTab = this.stageTabs.find(t => t.dataset.stage === 'city');
    if (cityTab) cityTab.textContent = 'STAGE 2 · CITY';

    this.grid.innerHTML = '';
    if (this.stageTab === 'city') {
      const doneCity = loadCityProgress();
      if (this.careerKicker) this.careerKicker.textContent = 'OPEN CITY & MISSIONS';
      this.careerMeta.textContent = `${doneCity.length} / ${CITY_CHALLENGES.length} CITY MISSIONS COMPLETED`;

      const roam = el(
        'button',
        'vr-level vr-city-roam',
        `<b>∞</b><span>City Free Roam</span><small>Pure open-city driving, drifting &amp; exploration</small>`
      );
      roam.type = 'button';
      roam.addEventListener('click', () => this.launchCity(null));
      this.grid.appendChild(roam);

      const tagLabels = {
        parking: 'PARKING',
        checkpoints: 'GATES',
        delivery: 'DELIVERY',
        drift: 'DRIFT',
        nocollision: 'CLEAN',
      };
      CITY_CHALLENGES.forEach((ch, i) => {
        const done = doneCity.includes(ch.id);
        const st = Number(starsMap[ch.id] || (done ? 1 : 0));
        const starStr = st > 0 ? ' ' + '★'.repeat(st) + '☆'.repeat(3 - st) : '';
        const cls = 'vr-level' + (done ? ' done' : '');
        const tag = tagLabels[ch.type] || 'MISSION';
        const b = el(
          'button',
          cls,
          `<b>${String(i + 1).padStart(2, '0')}</b><span>${ch.name}<em class="vr-city-tag ${ch.type}">${tag}</em>${starStr ? `<em class="vr-stars">${starStr}</em>` : ''}</span><small>${ch.goal} · +${ch.rewardVC} VC</small>`
        );
        b.type = 'button';
        b.addEventListener('click', () => this.launchCity(i));
        this.grid.appendChild(b);
      });
      return;
    }

    if (this.careerKicker) this.careerKicker.textContent = 'HIGHWAY PROGRESSION';
    LEVELS.forEach((l, i) => {
      const open = i < this.unlocked;
      const done = completed.includes(i);
      const cls = 'vr-level' + (open ? '' : ' locked') + (done ? ' done' : '');
      const status = done ? '✓ ' : '';
      const b = el(
        'button',
        cls,
        `<b>${open ? String(i + 1).padStart(2, '0') : LOCK_ICON_SVG}</b><span>${status}${l.name}</span><small>${open ? l.goal : 'LOCKED · COMPLETE PREVIOUS'}</small>`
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

  async launchCity(challengeIndex = null) {
    if (this._launchingCity) return;
    this.setCareerOpen(false);
    this.root.classList.add('hidden');
    if (!this.game.cityWorld || !this.game.city) {
      this._launchingCity = true;
      try {
        await runWithModeLoading('LOADING CITY...', async () => {
          await this.game.beginCity(challengeIndex);
        });
      } finally {
        this._launchingCity = false;
      }
      return;
    }
    await this.game.beginCity(challengeIndex);
  }

  showCityResult(won, challengeIndex, stats, reason = '', earnedVC = 0) {
    this.render();
    const ch = challengeIndex !== null ? CITY_CHALLENGES[challengeIndex] : null;
    const hasNext = won && challengeIndex !== null && challengeIndex < CITY_CHALLENGES.length - 1;
    const stars = Number(stats?.stars || 0);
    const starsHtml = won ? `<div class="vr-res-stars">${'★'.repeat(stars)}${'☆'.repeat(Math.max(0, 3 - stars))}</div>` : '';
    const done = el('div', 'vr-result');
    done.innerHTML = `<div class="vr-result-card">
      <div class="vr-kicker">${won ? 'MISSION COMPLETE' : 'MISSION FAILED'}</div>
      ${starsHtml}
      <h2>${won ? (ch ? ch.name.toUpperCase() : 'GREAT DRIVE!') : 'TRY AGAIN'}</h2>
      <p>${won ? `Cleared in ${stats.time.toFixed(1)}s with ${stats.wallHits} hit${stats.wallHits === 1 ? '' : 's'}.` : reason}</p>
      <div class="vr-stats">${Math.round((stats.maxSpeed || 0) * 3.6)} <small>KM/H TOP SPEED</small>${stats.driftScore ? `<br>${Math.round(stats.driftScore).toLocaleString()} <small>DRIFT PTS</small>` : ''}${earnedVC > 0 ? `<br>+${earnedVC.toLocaleString()} <small>VC EARNED</small>` : ''}</div>
      <button type="button" class="vr-next">${won ? (hasNext ? 'NEXT MISSION' : 'CITY FREE ROAM') : 'RETRY MISSION'}</button>
      <button type="button" class="vr-menu-btn vr-roam-btn">CITY FREE ROAM</button>
      <button type="button" class="vr-menu-btn vr-lvl-btn">CITY MISSIONS</button>
    </div>`;
    document.body.appendChild(done);
    done.querySelector('.vr-next').onclick = () => {
      done.remove();
      if (won) this.launchCity(hasNext ? challengeIndex + 1 : null);
      else {
        trackRestart({ mode: challengeIndex === null ? 'city_free' : 'city_challenge', levelIndex: challengeIndex, from: 'result' });
        this.launchCity(challengeIndex);
      }
    };
    done.querySelector('.vr-roam-btn').onclick = () => {
      done.remove();
      this.launchCity(null);
    };
    done.querySelector('.vr-lvl-btn').onclick = () => {
      done.remove();
      this.stageTab = 'city';
      this.stageTabs.forEach(t => {
        const active = t.dataset.stage === 'city';
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      this.show();
      this.setCareerOpen(true);
    };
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
    const showLb = playgama.isNativeLeaderboardPopupSupported();
    const done = el('div', 'vr-result');
    done.innerHTML = `<div class="vr-result-card">
      <div class="vr-kicker">${index === 9 ? 'STAGE 2 UNLOCKED!' : 'LEVEL COMPLETE'}</div>
      <h2>${index === 9 ? 'OPEN CITY UNLOCKED!' : 'NICE DRIVING!'}</h2>
      <p>${index === null ? 'Free drive session finished.' : index === 9 ? `You completed ${LEVELS[index].name}. Stage 2 Open City & Parking Challenges are now open in Career!` : `You completed ${LEVELS[index].name}.`}</p>
      <div class="vr-stats">${Math.round(stats.maxSpeed * 3.6)} <small>KM/H TOP SPEED</small><br>${stats.overtakes} <small>OVERTAKES</small></div>
      ${renderRewardList(summary)}
      <button type="button" class="vr-next">${index !== null && index < 9 ? 'NEXT LEVEL' : index === 9 ? 'ENTER STAGE 2 CITY' : 'BACK TO MENU'}</button>
      ${showLb ? '<button type="button" class="vr-menu-btn vr-lb-btn">LEADERBOARD</button>' : ''}
      <button type="button" class="vr-menu-btn vr-gar-btn">OPEN GARAGE</button>
      <button type="button" class="vr-menu-btn vr-lvl-btn">LEVEL SELECT</button>
    </div>`;
    document.body.appendChild(done);
    done.querySelector('.vr-next').onclick = () => {
      done.remove();
      if (index !== null && index < 9) this.launch(index + 1);
      else if (index === 9) this.launchCity(0);
      else this.show();
    };
    const lbBtn = done.querySelector('.vr-lb-btn');
    if (lbBtn) lbBtn.onclick = () => playgama.showNativeLeaderboard('longest_distance');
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

  failed(index, stats, reason, summary = null, opts = {}) {
    const isFree = Boolean(opts.isFreeDrive);
    const canRevive = Boolean(opts.canRevive && typeof opts.onRevive === 'function' && playgama.isRewardedSupported());
    const onRevive = opts.onRevive || null;
    const onFinalize = opts.onFinalize || null;
    const showLb = playgama.isNativeLeaderboardPopupSupported();
    const distMetres = Math.max(0, Math.round(stats?.distance || 0));
    document.querySelectorAll('.vr-result').forEach(node => node.remove());
    const done = el('div', 'vr-result');
    done.innerHTML = `<div class="vr-result-card">
      <div class="vr-kicker">${isFree ? 'CRASHED' : 'CHALLENGE FAILED'}</div>
      <h2>${isFree ? 'END OF RUN' : 'TRY AGAIN'}</h2>
      <p>${reason}</p>
      <div class="vr-stats">${distMetres.toLocaleString()} <small>M DISTANCE</small><br>${Math.round((stats?.maxSpeed || 0) * 3.6)} <small>KM/H TOP SPEED</small></div>
      ${renderRewardList(summary)}
      ${canRevive ? '<button type="button" class="vr-revive-btn">Watch an ad to continue</button><div class="vr-revive-msg" aria-live="polite" hidden></div>' : ''}
      <button type="button" class="vr-next">${isFree ? 'RESTART' : 'RETRY LEVEL'}</button>
      ${showLb ? '<button type="button" class="vr-menu-btn vr-lb-btn">LEADERBOARD</button>' : ''}
      <button type="button" class="vr-menu-btn vr-gar-btn">UPGRADE CAR</button>
      <button type="button" class="vr-menu-btn vr-lvl-btn">${isFree ? 'MAIN MENU' : 'LEVEL SELECT'}</button>
    </div>`;
    document.body.appendChild(done);

    const reviveBtn = done.querySelector('.vr-revive-btn');
    const reviveMsg = done.querySelector('.vr-revive-msg');
    const nextBtn = done.querySelector('.vr-next');
    const lbBtn = done.querySelector('.vr-lb-btn');
    const garBtn = done.querySelector('.vr-gar-btn');
    const lvlBtn = done.querySelector('.vr-lvl-btn');

    let busy = false;
    let finalized = false;
    const finalizeOnce = why => {
      if (finalized) return;
      finalized = true;
      onFinalize?.(why);
    };
    const setBusy = flag => {
      busy = flag;
      for (const b of [reviveBtn, nextBtn, lbBtn, garBtn, lvlBtn]) {
        if (b) b.disabled = flag;
      }
    };

    if (reviveBtn && onRevive) {
      reviveBtn.onclick = async () => {
        if (busy) return;
        setBusy(true);
        if (reviveMsg) {
          reviveMsg.hidden = true;
          reviveMsg.textContent = '';
        }
        try {
          const res = await onRevive();
          if (res?.revived) {
            done.remove();
            return;
          }
          if (reviveMsg) {
            reviveMsg.hidden = false;
            reviveMsg.textContent = res?.message || 'No ad available';
          }
          if (reviveBtn) reviveBtn.disabled = true;
          busy = false;
          for (const b of [nextBtn, lbBtn, garBtn, lvlBtn]) {
            if (b) b.disabled = false;
          }
        } catch {
          if (reviveMsg) {
            reviveMsg.hidden = false;
            reviveMsg.textContent = 'No ad available';
          }
          busy = false;
          for (const b of [nextBtn, lbBtn, garBtn, lvlBtn]) {
            if (b) b.disabled = false;
          }
        }
      };
    }

    if (lbBtn) {
      lbBtn.onclick = () => {
        if (busy) return;
        playgama.showNativeLeaderboard('longest_distance');
      };
    }

    nextBtn.onclick = async () => {
      if (busy) return;
      setBusy(true);
      await finalizeOnce('restart');
      done.remove();
      trackRestart({ mode: index === null ? 'free' : 'career', levelIndex: index, from: 'result' });
      this.launch(index);
    };
    garBtn.onclick = async () => {
      if (busy) return;
      setBusy(true);
      await finalizeOnce('garage');
      done.remove();
      if (this.onOpenGarage) this.onOpenGarage('upgrades');
      else this.show();
    };
    lvlBtn.onclick = async () => {
      if (busy) return;
      setBusy(true);
      await finalizeOnce('menu');
      done.remove();
      this.show();
      if (!isFree) this.setCareerOpen(true);
    };
  }
}
