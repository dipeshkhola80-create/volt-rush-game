// Tabbed 3D Garage, Vehicle Shop, Upgrade Workshop, Visual Customization, and Settings overlay.
// Keeps the center 3D showroom viewport unobstructed by docking compact controls cleanly to the bottom & top edges.
import {
  CATEGORIES,
  CARS,
  UPGRADE_DEFS,
  getCarById,
  getCarsByCategory,
  getUpgradePrice,
  computeEffectiveSpec,
  computeRatings,
  getUpgradeStatDelta,
} from './catalog.js';
import { VISUAL_SLOT_CATALOG, isVisualOwned, getDailyChallenge } from './economy.js';
import { GRAPHICS_PRESETS, WEATHER_OPTIONS } from './gameplay-systems.js';
import { runWithModeLoading } from './loading.js';

const el = (tag, cls, html = '') => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html) n.innerHTML = html;
  return n;
};

const fmtVC = n => `${Math.max(0, Math.floor(n)).toLocaleString()} VC`;
const hexStr = c => '#' + (c >>> 0).toString(16).padStart(6, '0');

export class GarageUI {
  constructor(game, store, mainMenu) {
    this.game = game;
    this.store = store;
    this.mainMenu = mainMenu;
    this.tab = 'garage'; // 'garage' | 'shop' | 'upgrades' | 'customize' | 'settings'
    this.category = 'all';
    this.visualSlot = 'paintId';
    this.previewCarId = store.getProfile().selectedCarId;
    this.notice = '';
    this.noticeOk = true;
    this.noticeTimer = null;

    this.root = el('section', 'vr-garage hidden');
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '3D Garage Showroom');
    this.root.innerHTML = `
      <div class="gar-drag-surface" data-testid="garage-canvas-area"></div>
      <div class="gar-top">
        <div class="gar-top-left">
          <button type="button" class="gar-back" id="gar-back">← MENU</button>
          <div class="gar-tabs" role="tablist">
            <button type="button" class="gar-tab" data-tab="garage" role="tab">GARAGE</button>
            <button type="button" class="gar-tab" data-tab="shop" role="tab">SHOP</button>
            <button type="button" class="gar-tab" data-tab="upgrades" role="tab">UPGRADES</button>
            <button type="button" class="gar-tab" data-tab="customize" role="tab">CUSTOMIZE</button>
            <button type="button" class="gar-tab" data-tab="settings" role="tab">SETTINGS</button>
          </div>
        </div>
        <div class="gar-top-right">
          <div class="gar-vc" id="gar-vc">0 VC</div>
          <button type="button" class="gar-drive-btn" id="gar-drive">DRIVE NOW</button>
        </div>
      </div>
      <div class="gar-middle">
        <div class="gar-hero-info" id="gar-hero-info"></div>
        <div class="gar-cam-bar" role="group" aria-label="Showroom Camera Angles">
          <button type="button" class="gar-cam" data-cam="hero">3/4</button>
          <button type="button" class="gar-cam" data-cam="front">FRONT</button>
          <button type="button" class="gar-cam" data-cam="side">SIDE</button>
          <button type="button" class="gar-cam" data-cam="rear">REAR</button>
          <button type="button" class="gar-cam" data-cam="interior">INTERIOR</button>
        </div>
      </div>
      <div class="gar-toast" id="gar-toast"></div>
      <div class="gar-dock" id="gar-dock"></div>
    `;
    document.body.appendChild(this.root);

    this.dragSurface = this.root.querySelector('.gar-drag-surface');
    this.heroInfo = this.root.querySelector('#gar-hero-info');
    this.dock = this.root.querySelector('#gar-dock');
    this.vcEl = this.root.querySelector('#gar-vc');
    this.toastEl = this.root.querySelector('#gar-toast');
    this._opening = false;

    this._bindEvents();
    this.store.subscribe(() => {
      if (!this.isOpen()) return;
      this._render();
    });
  }

  isOpen() {
    return !this.root.classList.contains('hidden');
  }

  async open(tab = 'garage') {
    if (this._opening) return;
    this.tab = tab;
    this.previewCarId = this.store.getProfile().selectedCarId;
    const enter = () => {
      this.mainMenu.root.classList.add('hidden');
      this.root.classList.remove('hidden');
      this.game.enterGarage(this.previewCarId, this.store.getCarCustomization(this.previewCarId));
      this.game.garage.setPreset('hero');
      this._render();
    };
    if (!this.game.garage) {
      this._opening = true;
      try {
        await runWithModeLoading('LOADING GARAGE...', () => {
          this.game.ensureGarage();
          enter();
        });
      } finally {
        this._opening = false;
      }
      return;
    }
    enter();
  }

  closeToMenu() {
    this.root.classList.add('hidden');
    this.game.exitGarage();
    this.mainMenu.show();
  }

  driveSelected() {
    const prof = this.store.getProfile();
    if (prof.ownedCars.includes(this.previewCarId) && prof.selectedCarId !== this.previewCarId) {
      this.store.chooseCar(this.previewCarId);
    }
    this.root.classList.add('hidden');
    this.game.exitGarage();
    this.mainMenu.launch(null);
  }

  _flash(msg, ok = true) {
    this.notice = msg;
    this.noticeOk = ok;
    this.toastEl.textContent = msg;
    this.toastEl.className = 'gar-toast show ' + (ok ? 'ok' : 'err');
    clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => {
      this.toastEl.classList.remove('show');
    }, 2600);
  }

  _bindEvents() {
    this.root.querySelector('#gar-back').onclick = () => this.closeToMenu();
    this.root.querySelector('#gar-drive').onclick = () => this.driveSelected();

    this.root.querySelectorAll('.gar-tab').forEach(btn => {
      btn.onclick = () => {
        this.tab = btn.dataset.tab;
        if (this.tab === 'upgrades' || this.tab === 'customize') {
          const prof = this.store.getProfile();
          if (!prof.ownedCars.includes(this.previewCarId)) {
            this.previewCarId = prof.selectedCarId;
            this._syncPreviewCar();
          }
        }
        this._render();
      };
    });

    this.root.querySelectorAll('.gar-cam').forEach(btn => {
      btn.onclick = () => {
        this.game.garage.setPreset(btn.dataset.cam);
        this.game.render();
        this.root.querySelectorAll('.gar-cam').forEach(b => b.classList.toggle('active', b === btn));
      };
    });

    // Pointer drag orbit + touch pinch zoom on open viewport area
    let activePtrs = new Map();
    const getDist = () => {
      const pts = [...activePtrs.values()];
      if (pts.length < 2) return 0;
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    };
    let lastPinch = 0;

    this.dragSurface.addEventListener('pointerdown', e => {
      this.dragSurface.setPointerCapture(e.pointerId);
      activePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.game.garage.dragging = true;
      lastPinch = getDist();
    });
    this.dragSurface.addEventListener('pointermove', e => {
      if (!activePtrs.has(e.pointerId)) return;
      const prev = activePtrs.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      activePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePtrs.size >= 2) {
        const d = getDist();
        if (lastPinch > 0) this.game.garage.zoomBy((lastPinch - d) * 3.5);
        lastPinch = d;
      } else {
        this.game.garage.rotateBy(dx, dy);
      }
    });
    const endPtr = e => {
      activePtrs.delete(e.pointerId);
      if (activePtrs.size < 2) lastPinch = 0;
      if (activePtrs.size === 0) this.game.garage.dragging = false;
    };
    this.dragSurface.addEventListener('pointerup', endPtr);
    this.dragSurface.addEventListener('pointercancel', endPtr);
    this.dragSurface.addEventListener('wheel', e => {
      e.preventDefault();
      this.game.garage.zoomBy(e.deltaY);
    }, { passive: false });
  }

  _syncPreviewCar() {
    const prof = this.store.getProfile();
    const car = getCarById(this.previewCarId);
    const custom = prof.ownedCars.includes(car.id) ? this.store.getCarCustomization(car.id) : null;
    this.game.garage.setCar(car, custom);
  }

  _renderHeroInfo() {
    const prof = this.store.getProfile();
    const car = getCarById(this.previewCarId);
    const owned = prof.ownedCars.includes(car.id);
    const selected = prof.selectedCarId === car.id;
    const upgrades = owned ? this.store.getCarUpgrades(car.id) : {};
    const eff = computeEffectiveSpec(car, upgrades);
    const r = computeRatings(eff);
    const cat = CATEGORIES.find(c => c.id === car.category);

    let actionBtn = '';
    if (selected) {
      actionBtn = `<span class="gar-badge selected">ACTIVE CAR</span>`;
    } else if (owned) {
      actionBtn = `<button type="button" class="gar-action-btn" id="gar-select-car">SELECT CAR</button>`;
    } else {
      const canBuy = prof.credits >= car.price;
      actionBtn = `<button type="button" class="gar-action-btn buy${canBuy ? '' : ' locked'}" id="gar-buy-car" ${canBuy ? '' : 'disabled'}>BUY · ${fmtVC(car.price)}</button>`;
    }

    const bar = (lbl, val) => `<div class="gar-stat"><span>${lbl}</span><div class="gar-bar"><i style="width:${val}%"></i></div><b>${val}</b></div>`;

    const dmgPct = owned ? Math.round(this.store.getCarDamage?.(car.id) || 0) : 0;
    const repairCost = dmgPct > 0 ? Math.max(50, Math.round(dmgPct * 4)) : 0;
    const repairHtml = owned && dmgPct > 0
      ? `<button type="button" class="gar-repair-btn" id="gar-repair-car">REPAIR (${dmgPct}%) · ${fmtVC(repairCost)}</button>`
      : '';

    this.heroInfo.innerHTML = `
      <div class="gar-car-meta">
        <div class="gar-cat">${cat ? cat.short : 'CAR'} · ${car.drivetrain} · ${car.engineType}</div>
        <h2>${car.name}</h2>
        <p>${car.tagline}</p>
        <div class="gar-specs-line">${eff.hp} HP · ${Math.round(eff.vmax * 3.6)} KM/H · ${car.weightKg} KG${owned ? ` · DMG ${dmgPct}%` : ''}</div>
      </div>
      <div class="gar-stats-box">
        ${bar('SPEED', r.speed)}
        ${bar('ACCEL', r.accel)}
        ${bar('HANDLING', r.handling)}
        ${bar('BRAKING', r.braking)}
        ${bar('GRIP', r.grip)}
      </div>
      <div class="gar-hero-action">${actionBtn}${repairHtml}</div>
    `;

    const repBtn = this.heroInfo.querySelector('#gar-repair-car');
    if (repBtn) {
      repBtn.onclick = () => {
        const res = this.store.repairCar?.(car.id, repairCost);
        if (res?.ok) {
          this.game.vehicle?.setDamage?.(0);
          this._flash(`${car.name} repaired to 100%!`, true);
        } else {
          this._flash(res?.reason || 'Not enough VC to repair.', false);
        }
      };
    }

    const selBtn = this.heroInfo.querySelector('#gar-select-car');
    if (selBtn) {
      selBtn.onclick = () => {
        const res = this.store.chooseCar(car.id);
        if (res.ok) {
          this.game.applySelectedCar();
          this._flash(`${car.name} selected for racing!`);
        }
      };
    }
    const buyBtn = this.heroInfo.querySelector('#gar-buy-car');
    if (buyBtn) {
      buyBtn.onclick = () => {
        const res = this.store.buyCar(car.id);
        if (res.ok) {
          this.game.applySelectedCar();
          this._syncPreviewCar();
          this._flash(`Purchased ${car.name}!`, true);
        } else {
          this._flash(res.reason, false);
        }
      };
    }
  }

  _renderGarageOrShop(isShop) {
    const prof = this.store.getProfile();
    const list = isShop
      ? getCarsByCategory(this.category)
      : CARS.filter(c => prof.ownedCars.includes(c.id));

    const filterHtml = isShop
      ? `<div class="gar-filters">
          <button type="button" class="gar-pill${this.category === 'all' ? ' active' : ''}" data-cat="all">ALL (10)</button>
          ${CATEGORIES.map(c => `<button type="button" class="gar-pill${this.category === c.id ? ' active' : ''}" data-cat="${c.id}">${c.short}</button>`).join('')}
        </div>`
      : `<div class="gar-filters"><span class="gar-note">OWNED GARAGE: ${list.length} / ${CARS.length} VEHICLES</span></div>`;

    const cards = list.map(car => {
      const owned = prof.ownedCars.includes(car.id);
      const selected = prof.selectedCarId === car.id;
      const previewing = this.previewCarId === car.id;
      const canBuy = !owned && prof.credits >= car.price;
      const badge = selected ? 'ACTIVE' : owned ? 'OWNED' : canBuy ? fmtVC(car.price) : `🔒 ${fmtVC(car.price)}`;
      const cat = CATEGORIES.find(c => c.id === car.category);
      return `<button type="button" class="gar-car-card${previewing ? ' active' : ''}${owned ? ' owned' : ' locked'}" data-car="${car.id}">
        <span class="gar-card-cat">${cat ? cat.short : ''}</span>
        <b>${car.name}</b>
        <small>${car.hp} HP · ${car.drivetrain}</small>
        <em class="${selected ? 'sel' : owned ? 'own' : canBuy ? 'buy' : 'lock'}">${badge}</em>
      </button>`;
    }).join('');

    this.dock.innerHTML = `${filterHtml}<div class="gar-strip">${cards}</div>`;

    this.dock.querySelectorAll('.gar-pill').forEach(btn => {
      btn.onclick = () => {
        this.category = btn.dataset.cat;
        this._renderGarageOrShop(true);
      };
    });
    this.dock.querySelectorAll('.gar-car-card').forEach(btn => {
      btn.onclick = () => {
        this.previewCarId = btn.dataset.car;
        this._syncPreviewCar();
        this._render();
      };
    });
  }

  _renderUpgrades() {
    const prof = this.store.getProfile();
    const car = getCarById(prof.ownedCars.includes(this.previewCarId) ? this.previewCarId : prof.selectedCarId);
    const upgrades = this.store.getCarUpgrades(car.id);

    const cards = UPGRADE_DEFS.map(def => {
      const lvl = upgrades[def.id] || 0;
      const price = getUpgradePrice(def.id, lvl);
      const delta = getUpgradeStatDelta(def.id, car, upgrades);
      const canBuy = price !== null && prof.credits >= price;
      const pips = Array.from({ length: def.maxLevel }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
      return `<div class="gar-upg-card">
        <div class="gar-upg-head"><b>${def.label}</b><span>LV ${lvl}/${def.maxLevel}</span></div>
        <div class="gar-pips">${pips}</div>
        <small>${delta}</small>
        <button type="button" class="gar-upg-btn${price === null ? ' max' : canBuy ? '' : ' locked'}" data-upg="${def.id}" ${price === null || !canBuy ? 'disabled' : ''}>
          ${price === null ? 'MAXED' : fmtVC(price)}
        </button>
      </div>`;
    }).join('');

    this.dock.innerHTML = `
      <div class="gar-filters"><span class="gar-note">UPGRADING: ${car.name.toUpperCase()} — ALL UPGRADES AFFECT REAL DRIVING PHYSICS</span></div>
      <div class="gar-upg-grid">${cards}</div>
    `;

    this.dock.querySelectorAll('.gar-upg-btn').forEach(btn => {
      btn.onclick = () => {
        const res = this.store.buyUpgrade(car.id, btn.dataset.upg);
        if (res.ok) {
          this.game.applySelectedCar();
          this._flash(`${btn.dataset.upg.toUpperCase()} upgraded to LV ${res.newLevel}!`, true);
        } else {
          this._flash(res.reason, false);
        }
      };
    });
  }

  _renderCustomize() {
    const prof = this.store.getProfile();
    const car = getCarById(prof.ownedCars.includes(this.previewCarId) ? this.previewCarId : prof.selectedCarId);
    const custom = this.store.getCarCustomization(car.id);
    const cfg = VISUAL_SLOT_CATALOG[this.visualSlot];

    const slotTabs = Object.entries(VISUAL_SLOT_CATALOG)
      .map(([slot, meta]) => `<button type="button" class="gar-pill${slot === this.visualSlot ? ' active' : ''}" data-slot="${slot}">${meta.label.toUpperCase()}</button>`)
      .join('');

    const itemsHtml = cfg.list.map(item => {
      const active = custom[this.visualSlot] === item.id;
      const owned = isVisualOwned(prof, this.visualSlot, item.id);
      const canBuy = owned || prof.credits >= item.price;
      const swatch = this.visualSlot === 'paintId' || this.visualSlot === 'underglowId'
        ? `<span class="gar-swatch" style="background:${hexStr(item.hex)}"></span>`
        : this.visualSlot === 'interiorId'
          ? `<span class="gar-swatch" style="background:linear-gradient(135deg,${hexStr(item.seat)},${hexStr(item.accent)})"></span>`
          : '';
      return `<button type="button" class="gar-vis-card${active ? ' active' : ''}${canBuy ? '' : ' locked'}" data-item="${item.id}" ${!owned && !canBuy ? 'disabled' : ''}>
        ${swatch}
        <b>${item.label}</b>
        <em>${active ? 'EQUIPPED' : owned ? 'OWNED' : fmtVC(item.price)}</em>
      </button>`;
    }).join('');

    const plateBar = `<div class="gar-plate-bar">
      <label for="gar-plate-in">PLATE</label>
      <input id="gar-plate-in" type="text" maxlength="10" value="${(custom.plateText || 'HR 26 VR').replace(/"/g, '&quot;')}" placeholder="HR 26 VR" />
      <button type="button" id="gar-plate-save">APPLY</button>
    </div>`;

    this.dock.innerHTML = `<div class="gar-filters">${slotTabs}${plateBar}</div><div class="gar-strip">${itemsHtml}</div>`;

    const plateBtn = this.dock.querySelector('#gar-plate-save');
    const plateIn = this.dock.querySelector('#gar-plate-in');
    if (plateBtn && plateIn) {
      plateBtn.onclick = () => {
        const res = this.store.setPlateText?.(car.id, plateIn.value);
        if (res?.ok) {
          this.game.applySelectedCar();
          this.game.garage.setPreset('rear');
          this._flash(`Number plate set to ${res.plateText}!`, true);
        }
      };
    }

    this.dock.querySelectorAll('.gar-pill').forEach(btn => {
      btn.onclick = () => {
        this.visualSlot = btn.dataset.slot;
        if (this.visualSlot === 'interiorId') this.game.garage.setPreset('interior');
        else if (this.game.garage.inInterior) this.game.garage.setPreset('hero');
        this._renderCustomize();
      };
    });

    this.dock.querySelectorAll('.gar-vis-card').forEach(btn => {
      btn.onclick = () => {
        const res = this.store.setVisual(car.id, this.visualSlot, btn.dataset.item);
        if (res.ok) {
          this.game.garage.applyCustomization(this.store.getCarCustomization(car.id));
          this.game.applySelectedCar();
          if (res.unlocked) this._flash(`Unlocked & equipped!`, true);
        } else {
          this._flash(res.reason, false);
        }
      };
    });
  }

  _renderSettings() {
    const prof = this.store.getProfile();
    const daily = getDailyChallenge();
    const audio = this.game.audio;
    const muteLabel = () => (audio.platformMuted ? 'MUTED (SDK)' : audio.muted ? 'OFF' : 'ON');
    const qCur = this.game.graphicsQuality || 'medium';
    const wCur = this.game.weatherMode || 'clear';
    const qBtns = Object.values(GRAPHICS_PRESETS)
      .map(p => `<button type="button" class="gar-pill${p.id === qCur ? ' active' : ''}" data-gfx="${p.id}">${p.label.toUpperCase()}</button>`)
      .join('');
    const wBtns = WEATHER_OPTIONS
      .map(w => `<button type="button" class="gar-pill${w.id === wCur ? ' active' : ''}" data-weather="${w.id}">${w.label.toUpperCase()}</button>`)
      .join('');
    this.dock.innerHTML = `
      <div class="gar-settings-grid">
        <div class="gar-set-box">
          <h3>GRAPHICS &amp; WEATHER</h3>
          <div class="gar-set-pills">${qBtns}</div>
          <div class="gar-set-pills">${wBtns}</div>
        </div>
        <div class="gar-set-box">
          <h3>AUDIO &amp; HORN</h3>
          <label class="gar-set-row"><span>Master Audio</span><button type="button" class="mp-mini" id="gar-mute"${audio.platformMuted ? ' disabled' : ''}>${muteLabel()}</button></label>
          <label class="gar-set-row"><span>Horn Volume</span><input id="gar-hvol" type="range" min="0" max="100" value="${Math.round(audio.getHornVolume() * 100)}" /></label>
        </div>
        <div class="gar-set-box">
          <h3>RECORDS &amp; DAILY</h3>
          <p class="gar-set-p">${daily.label} · <b>${prof.daily.claimed ? '✓ DONE' : fmtVC(daily.reward)}</b></p>
          <p class="gar-set-p">Cars: <b>${prof.ownedCars.length}/${CARS.length}</b> · Drift: <b>${Math.round(prof.stats.bestDriftScore || 0).toLocaleString()}</b> · Badges: <b>${(prof.achievements || []).length}/8</b></p>
        </div>
      </div>
      <div class="gar-disclaimer">Keys: <b>Shift</b> Nitro · <b>Space</b> Drift/E-Brake · <b>O</b> Photo Mode · <b>C</b> Camera · <b>P/Esc</b> Pause. Progress saves automatically.</div>
    `;
    this.dock.querySelectorAll('[data-gfx]').forEach(btn => {
      btn.onclick = () => {
        this.game.applyGraphicsQuality?.(btn.dataset.gfx, true);
        this._renderSettings();
      };
    });
    this.dock.querySelectorAll('[data-weather]').forEach(btn => {
      btn.onclick = () => {
        this.game.setWeather?.(btn.dataset.weather, true);
        this._renderSettings();
      };
    });
    const mute = this.dock.querySelector('#gar-mute');
    const syncMute = () => {
      if (!mute.isConnected) return;
      mute.disabled = audio.platformMuted;
      mute.textContent = muteLabel();
    };
    if (this._unsubAudioMute) this._unsubAudioMute();
    this._unsubAudioMute = audio.onMuteChange(syncMute);
    mute.onclick = () => {
      if (audio.platformMuted) return;
      audio.setMuted(!audio.muted);
      syncMute();
    };
    const hv = this.dock.querySelector('#gar-hvol');
    hv.oninput = () => audio.setHornVolume(Number(hv.value) / 100);
  }

  _render() {
    const prof = this.store.getProfile();
    this.vcEl.textContent = fmtVC(prof.credits);
    this.root.querySelectorAll('.gar-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === this.tab));
    this.root.querySelectorAll('.gar-cam').forEach(b => b.classList.toggle('active', b.dataset.cam === this.game.garage.preset));

    this._renderHeroInfo();
    if (this.tab === 'garage') this._renderGarageOrShop(false);
    else if (this.tab === 'shop') this._renderGarageOrShop(true);
    else if (this.tab === 'upgrades') this._renderUpgrades();
    else if (this.tab === 'customize') this._renderCustomize();
    else this._renderSettings();
  }
}
