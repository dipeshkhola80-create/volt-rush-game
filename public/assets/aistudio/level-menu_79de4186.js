import { LEVELS } from './levels.js';
import { getCarById } from './catalog.js';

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

export class LevelMenu {
  constructor(game, store = null) {
    this.game = game;
    this.store = store;
    this.onMultiplayer = null;
    this.onOpenGarage = null;

    this.root = el('section', 'vr-menu');
    this.root.innerHTML = `
      <div class="vr-panel">
        <div class="vr-top-strip">
          <span class="vr-active-car" id="vr-active-car">VOLT PULSE S</span>
          <span class="vr-vc-pill" id="vr-vc-pill">0 VC</span>
        </div>
        <div class="vr-brand">VOLT <span>RUSH</span></div>
        <div class="vr-kicker">HIGHWAY DRIVING EXPERIENCE</div>
        <h1>CHOOSE YOUR DRIVE</h1>
        <p class="vr-sub">Race traffic, earn VOLT CREDITS, collect 10 cars, and tune every part.</p>
        <div class="vr-actions">
          <button type="button" class="vr-free">FREE DRIVE</button>
          <button type="button" class="vr-levels">CAREER MODE</button>
          <button type="button" class="vr-mp-btn">PLAY TOGETHER</button>
        </div>
        <div class="vr-actions vr-actions-sub">
          <button type="button" class="vr-sec" data-gar="garage">GARAGE</button>
          <button type="button" class="vr-sec" data-gar="shop">VEHICLE SHOP</button>
          <button type="button" class="vr-sec" data-gar="upgrades">UPGRADES</button>
          <button type="button" class="vr-sec" data-gar="settings">SETTINGS</button>
        </div>
        <div class="vr-grid"></div>
        <div class="vr-foot">10 CARS · 10 CHALLENGES · ONLINE ROOMS · GUEST PLAY READY</div>
      </div>
    `;
    document.body.appendChild(this.root);
    this.grid = this.root.querySelector('.vr-grid');
    this.vcPill = this.root.querySelector('#vr-vc-pill');
    this.carPill = this.root.querySelector('#vr-active-car');

    this.root.querySelector('.vr-free').addEventListener('click', () => this.launch(null));
    this.root.querySelector('.vr-levels').addEventListener('click', () => this.grid.classList.toggle('show'));
    this.root.querySelector('.vr-mp-btn').addEventListener('click', () => {
      if (this.onMultiplayer) this.onMultiplayer();
    });
    this.root.querySelectorAll('.vr-sec').forEach(btn => {
      btn.addEventListener('click', () => {
        if (this.onOpenGarage) this.onOpenGarage(btn.dataset.gar);
      });
    });
    this.root.querySelectorAll('.vr-panel button').forEach(b => b.addEventListener('pointerdown', () => game.audio.unlock(), { once: true }));

    if (this.store) {
      this.store.subscribe(() => this.render());
    }
    this.render();
  }

  get unlocked() {
    if (this.store) return this.store.getProfile().unlockedLevel;
    try {
      return Math.max(1, Math.min(10, Number(localStorage.getItem('volt-rush-unlocked') || 1)));
    } catch {
      return 1;
    }
  }

  render() {
    if (this.store) {
      const p = this.store.getProfile();
      this.vcPill.textContent = `${p.credits.toLocaleString()} VC`;
      this.carPill.textContent = `${getCarById(p.selectedCarId).name.toUpperCase()} · ${p.ownedCars.length}/10 CARS`;
    }
    this.grid.innerHTML = '';
    LEVELS.forEach((l, i) => {
      const open = i < this.unlocked;
      const b = el('button', 'vr-level' + (open ? '' : ' locked'), `<b>${String(i + 1).padStart(2, '0')}</b><span>${l.name}</span><small>${open ? l.goal : '🔒 COMPLETE PREVIOUS LEVEL'}</small>`);
      b.disabled = !open;
      b.addEventListener('click', () => this.launch(i));
      this.grid.appendChild(b);
    });
  }

  launch(index) {
    this.root.classList.add('hidden');
    this.grid.classList.remove('show');
    this.game.begin(index);
  }

  show() {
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
    done.querySelector('.vr-lvl-btn').onclick = () => { done.remove(); this.show(); };
  }
}
