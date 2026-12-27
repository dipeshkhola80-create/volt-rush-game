import {
  MP_CAR_COLORS,
  MP_DISTANCES,
  MP_WEATHERS,
  MIN_PLAYERS,
  MAX_PLAYERS,
  normalizeRoomCode,
  isValidRoomCode,
  sanitizeAvatarUrl,
  formatOrdinal,
  formatRaceTime,
} from './mp-logic.js';
import { crazyGames } from './crazygames.js';

const el = (tag, cls, html = '') => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html) n.innerHTML = html;
  return n;
};

const hexStr = c => '#' + (c >>> 0).toString(16).padStart(6, '0');

async function copyTextSafe(text) {
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fallback below for sandboxed iframes */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export class MultiplayerUI {
  constructor(game, client, mainMenu) {
    this.game = game;
    this.client = client;
    this.mainMenu = mainMenu;
    this.selectedColor = MP_CAR_COLORS[0];
    this.selectedMode = 'race'; // 'race' | 'free'
    this.selectedWeather = 'Sunset';
    this.selectedDistance = 2000;
    this.selectedDensity = 1;
    this.selectedMaxPlayers = MAX_PLAYERS;
    this.errorMsg = '';
    this.statusNote = '';
    this.inviteLinkRoomId = '';
    this.inviteLinkUrl = '';
    this.inviteFeedback = '';
    this.inviteFeedbackOk = true;
    this.busy = false;
    this.startedRoomId = null;
    this.launchInitialized = false;
    this.unsubJoinRoom = null;

    this.root = el('section', 'vr-mp hidden');
    this.root.innerHTML = '<div class="vr-mp-card"></div>';
    document.body.appendChild(this.root);
    this.card = this.root.querySelector('.vr-mp-card');

    const params = new URLSearchParams(location.search);
    this.prefillCode = normalizeRoomCode(params.get('roomId') || params.get('room') || '');

    this.client.subscribe((event, snap) => this.onEvent(event, snap));
  }

  async initLaunchFlow() {
    if (this.launchInitialized) return false;
    this.launchInitialized = true;

    await crazyGames.init();
    this.unsubJoinRoom?.();
    this.unsubJoinRoom = crazyGames.addJoinRoomListener((code, inviteParams) => {
      if (!code && inviteParams?.invalidCode) {
        this.errorMsg = 'Invalid room code in invite link.';
        this.statusNote = '';
        this._clearOverlaysForLobby();
        this.render();
        return;
      }
      this.joinFromInvite(code);
    });

    const inviteCode = crazyGames.getInviteRoomCode();
    if (inviteCode) {
      await this.joinFromInvite(inviteCode);
      return true;
    }

    if (crazyGames.isInstantMultiplayer()) {
      await this.createInstantLobby();
      return true;
    }

    return false;
  }

  _clearOverlaysForLobby() {
    document.querySelectorAll('.vr-result').forEach(node => node.remove());
    if (this.game.mpRoomId) {
      this.game.endMultiplayerToLobby();
    } else if (typeof this.game.enterMenu === 'function') {
      this.game.enterMenu();
    } else if (this.game.inGarage) {
      this.game.inGarage = false;
    }
    this.mainMenu.root.classList.add('hidden');
    this.root.classList.remove('hidden');
  }

  destroy() {
    this.unsubJoinRoom?.();
    this.unsubJoinRoom = null;
  }

  async joinFromInvite(rawCode) {
    const code = normalizeRoomCode(rawCode);
    if (!isValidRoomCode(code)) {
      this.statusNote = '';
      this.errorMsg = 'Invalid or missing 6-character room code in invite link.';
      this._clearOverlaysForLobby();
      this.render();
      return;
    }
    if (this.busy) return;
    this.busy = true;
    this.errorMsg = '';
    this.prefillCode = code;
    this.statusNote = `Joining room ${code}...`;
    this._clearOverlaysForLobby();
    this.render();

    try {
      if (this.client.roomId && this.client.roomId !== code) {
        await this.client.leaveRoom();
      }
      this.startedRoomId = null;
      this.game.syncAppearanceToMultiplayer?.();
      await this.client.joinRoom(code, {
        name: this.client.myName,
        color: this.selectedColor,
      });
      this.statusNote = '';
      this.render();
    } catch (err) {
      this.statusNote = '';
      this.errorMsg = err?.message || `Could not join room ${code}.`;
      this.render();
    } finally {
      this.busy = false;
    }
  }

  async createInstantLobby() {
    if (this.busy) return;
    this.busy = true;
    this.errorMsg = '';
    this.statusNote = 'Creating instant private lobby...';
    this._clearOverlaysForLobby();
    this.render();

    try {
      if (this.client.roomId) {
        await this.client.leaveRoom();
      }
      this.startedRoomId = null;
      this.game.syncAppearanceToMultiplayer?.();
      await this.client.createRoom({
        mode: this.selectedMode,
        weather: this.selectedWeather,
        density: this.selectedDensity,
        targetDistance: this.selectedDistance,
        maxPlayers: this.selectedMaxPlayers,
        name: this.client.myName,
        color: this.selectedColor,
      });
      this.statusNote = '';
      this.render();
    } catch (err) {
      this.statusNote = '';
      this.errorMsg = err?.message || 'Could not create instant lobby.';
      this.render();
    } finally {
      this.busy = false;
    }
  }

  open() {
    this.errorMsg = '';
    this.statusNote = '';
    this.mainMenu.root.classList.add('hidden');
    this.root.classList.remove('hidden');
    this.render();
    // Silently bootstrap CrazyGames SDK + anonymous guest session (zero login popup).
    this.client.ensureSession().catch(() => {
      this.render();
    });
  }

  async closeToMenu() {
    if (this.client.roomId) {
      try {
        await this.client.leaveRoom();
      } catch {
        crazyGames.leftRoom();
      }
    } else {
      crazyGames.leftRoom();
    }
    this.statusNote = '';
    this.inviteFeedback = '';
    this.root.classList.add('hidden');
    this.mainMenu.show();
  }

  onEvent(event, snap) {
    if (event === 'room-status' && snap.room?.status === 'racing' && this.startedRoomId !== snap.roomId) {
      this.startedRoomId = snap.roomId;
      this.statusNote = '';
      this.inviteFeedback = '';
      this.root.classList.add('hidden');
      this.game.beginMultiplayer(snap.roomId, snap.room);
      return;
    }
    if (event === 'room-closed') {
      this.errorMsg = 'The host closed the room.';
      this.statusNote = '';
      this.startedRoomId = null;
      this.inviteLinkRoomId = '';
      this.inviteLinkUrl = '';
      this.inviteFeedback = '';
      this.game.endMultiplayerToLobby();
      this.root.classList.remove('hidden');
      this.render();
      return;
    }
    if (event === 'left') {
      this.startedRoomId = null;
      this.inviteLinkRoomId = '';
      this.inviteLinkUrl = '';
      this.inviteFeedback = '';
    }
    if (!this.root.classList.contains('hidden')) this.render();
  }

  showResult(standings, myUid, stats, targetDistance, rewardSummary = null) {
    const mine = standings.find(p => p.uid === myUid);
    const rank = mine ? mine.rank : standings.length || 1;
    const rows = standings
      .map(
        p => `<div class="mp-res-row${p.uid === myUid ? ' me' : ''}">
          <b>${formatOrdinal(p.rank)}</b>
          ${this.avatarHtml(p.avatarUrl, p.color)}
          <span class="mp-res-name">${this.escape(p.name)}${p.uid === myUid ? ' (YOU)' : ''}</span>
          <span class="mp-res-meta">${p.finished ? formatRaceTime(p.finishTimeMs) : `${(Math.max(0, p.distance) / 1000).toFixed(2)} km`}</span>
        </div>`
      )
      .join('');
    const rewHtml = rewardSummary?.items?.length
      ? `<div class="vr-rewards">${rewardSummary.items.map(i => `<div class="vr-rew-row"><span>${this.escape(i.label)}${i.count > 1 ? ` ×${i.count}` : ''}</span><b>+${i.amount.toLocaleString()} VC</b></div>`).join('')}<div class="vr-rew-total"><span>TOTAL EARNED</span><b>+${rewardSummary.total.toLocaleString()} VC</b></div></div>`
      : '';

    const done = el('div', 'vr-result');
    done.innerHTML = `<div class="vr-result-card">
      <div class="vr-kicker">MULTIPLAYER RACE · ${(targetDistance / 1000).toFixed(1)} KM</div>
      <h2>${rank === 1 ? 'YOU WON!' : `${formatOrdinal(rank)} PLACE`}</h2>
      <div class="mp-res-list">${rows}</div>
      <div class="vr-stats">${Math.round(stats.maxSpeed * 3.6)} <small>KM/H TOP SPEED</small><br>${stats.overtakes} <small>OVERTAKES</small></div>
      ${rewHtml}
      <button type="button" class="vr-next">BACK TO MENU</button>
    </div>`;
    document.body.appendChild(done);
    done.querySelector('.vr-next').onclick = async () => {
      done.remove();
      await this.client.leaveRoom();
      this.closeToMenu();
    };
  }

  escape(s) {
    const d = document.createElement('div');
    d.textContent = String(s || '');
    return d.innerHTML;
  }

  avatarHtml(url, colorHex) {
    const safeUrl = sanitizeAvatarUrl(url);
    if (safeUrl) {
      return `<img class="mp-avatar" src="${this.escape(safeUrl)}" alt="" referrerpolicy="no-referrer" />`;
    }
    return `<span class="mp-swatch" style="background:${hexStr(colorHex)}"></span>`;
  }

  _ensureInviteLink(roomId) {
    if (!roomId || this.inviteLinkRoomId === roomId) return;
    this.inviteLinkRoomId = roomId;
    this.inviteLinkUrl = '';
    this.inviteFeedback = '';
    this.client
      .getInviteLinkInfo(roomId)
      .then(info => {
        if (this.inviteLinkRoomId !== roomId || !info?.url) return;
        this.inviteLinkUrl = info.url;
        const input = this.card.querySelector('#mp-invite-url');
        if (input) input.value = info.url;
      })
      .catch(() => {});
  }

  render() {
    const snap = this.client.getSnapshot();
    const displayError = this.errorMsg || snap.authError;
    const errHtml = displayError ? `<div class="mp-err">${this.escape(displayError)}</div>` : '';
    const statusHtml = this.statusNote ? `<p class="mp-wait">${this.escape(this.statusNote)}</p>` : '';
    const bindAvatarFallback = () => {
      this.card.querySelectorAll('.mp-avatar').forEach(img => {
        img.onerror = () => {
          img.style.display = 'none';
        };
      });
    };

    const identityBadge =
      snap.identitySource === 'crazygames-verified'
        ? '<span class="mp-id-badge verified">CRAZYGAMES VERIFIED</span>'
        : snap.identitySource === 'crazygames-display'
          ? '<span class="mp-id-badge cg">CRAZYGAMES PLAYER</span>'
          : '<span class="mp-id-badge guest">GUEST MODE · NO LOGIN REQUIRED</span>';

    // Active room waiting lobby
    if (snap.roomId && snap.room) {
      this._ensureInviteLink(snap.roomId);
      const maxP = snap.maxPlayers || MAX_PLAYERS;
      const minP = snap.minPlayers || MIN_PLAYERS;
      const isFull = snap.players.length >= maxP;
      const playersHtml = snap.players
        .map(
          p => `<div class="mp-player-row">
            ${this.avatarHtml(p.avatarUrl, p.color)}
            <span class="mp-player-name">${this.escape(p.name)}${snap.user && p.uid === snap.user.uid ? ' (YOU)' : ''}</span>
            ${p.uid === snap.room.hostUid ? '<span class="mp-host-tag">HOST</span>' : ''}
          </div>`
        )
        .join('');
      const modeLabel = snap.room.mode === 'free' ? 'Free Drive Together' : `${(snap.room.targetDistance / 1000).toFixed(1)} km Race`;
      const trafficLabel = ['Low', 'Medium', 'High'][snap.room.density] || 'Medium';
      const minTip = snap.players.length < minP ? `<p class="mp-wait">Min ${minP} players recommended · share the invite link to bring friends in!</p>` : '';

      this.card.innerHTML = `
        <div class="vr-kicker">PRIVATE ROOM CODE · ${isFull ? 'FULL' : 'OPEN'}</div>
        <div class="mp-code">${this.escape(snap.roomId)}</div>
        <div class="mp-copy-row">
          <button type="button" class="mp-mini" id="mp-copy-code">COPY CODE</button>
          <button type="button" class="mp-mini mp-invite-cta" id="mp-copy-link">INVITE FRIENDS</button>
        </div>
        <div class="mp-invite-box">
          <input id="mp-invite-url" type="text" readonly value="${this.escape(this.inviteLinkUrl)}" placeholder="Click INVITE FRIENDS to generate link" aria-label="Invite link" />
        </div>
        <p class="${this.inviteFeedbackOk ? 'mp-wait' : 'mp-err'}" id="mp-invite-feedback" ${this.inviteFeedback ? '' : 'hidden'}>${this.escape(this.inviteFeedback)}</p>
        <p class="mp-meta">${modeLabel} · ${this.escape(snap.room.weather)} · ${trafficLabel} Traffic · Lobby ${snap.players.length}/${maxP} (Min ${minP})</p>
        ${errHtml}
        ${statusHtml}
        <div class="mp-player-list">${playersHtml || '<div class="mp-empty">Waiting for racers...</div>'}</div>
        ${minTip}
        ${
          snap.isHost
            ? `<button type="button" class="mp-primary" id="mp-start">${snap.room.mode === 'free' ? 'START FREE DRIVE' : 'START RACE'}</button>`
            : `<p class="mp-wait">Waiting for host to start...</p>`
        }
        <button type="button" class="mp-ghost" id="mp-leave">LEAVE ROOM</button>
      `;
      bindAvatarFallback();

      const inviteInput = this.card.querySelector('#mp-invite-url');
      const inviteFb = this.card.querySelector('#mp-invite-feedback');
      const setInviteFeedback = (msg, ok = true) => {
        this.inviteFeedback = msg;
        this.inviteFeedbackOk = ok;
        if (!inviteFb) return;
        inviteFb.textContent = msg;
        inviteFb.className = ok ? 'mp-wait' : 'mp-err';
        inviteFb.hidden = !msg;
      };
      if (inviteInput) {
        inviteInput.onclick = () => inviteInput.select();
      }
      const copyCodeBtn = this.card.querySelector('#mp-copy-code');
      copyCodeBtn.onclick = async () => {
        const ok = await copyTextSafe(snap.roomId);
        copyCodeBtn.textContent = ok ? 'CODE COPIED!' : snap.roomId;
        setInviteFeedback(ok ? `Room code ${snap.roomId} copied.` : `Copy failed — share code ${snap.roomId} manually.`, ok);
      };
      const copyLinkBtn = this.card.querySelector('#mp-copy-link');
      copyLinkBtn.onclick = async () => {
        copyLinkBtn.disabled = true;
        try {
          const info = await this.client.getInviteLinkInfo(snap.roomId);
          const url = info?.url || '';
          if (!url) {
            copyLinkBtn.textContent = 'INVITE FAILED';
            setInviteFeedback(`Could not generate invite link. Share room code ${snap.roomId} manually.`, false);
            return;
          }
          this.inviteLinkUrl = url;
          if (inviteInput) {
            inviteInput.value = url;
            inviteInput.select();
          }
          const ok = await copyTextSafe(url);
          if (ok) {
            copyLinkBtn.textContent = 'LINK COPIED!';
            setInviteFeedback(
              info.source === 'crazygames'
                ? 'CrazyGames invite link copied! Share it with friends.'
                : 'Direct invite link copied! Share it with friends.',
              true
            );
          } else {
            copyLinkBtn.textContent = 'SELECT & COPY';
            setInviteFeedback('Could not copy automatically — select the link above and copy it.', false);
          }
        } catch {
          copyLinkBtn.textContent = 'INVITE FAILED';
          setInviteFeedback(`Could not generate invite link. Share room code ${snap.roomId} manually.`, false);
        } finally {
          copyLinkBtn.disabled = false;
        }
      };
      const startBtn = this.card.querySelector('#mp-start');
      if (startBtn) {
        startBtn.onclick = async () => {
          this.errorMsg = '';
          try {
            await this.client.startRace();
          } catch (err) {
            this.errorMsg = err?.message || 'Could not start session.';
            this.render();
          }
        };
      }
      this.card.querySelector('#mp-leave').onclick = async () => {
        await this.client.leaveRoom();
        this.render();
      };
      return;
    }

    // Instant entry lobby (no login screen, no Google/email/password popups).
    const colorsHtml = MP_CAR_COLORS.map(
      c => `<button type="button" class="mp-color${c === this.selectedColor ? ' active' : ''}" data-color="${c}" style="background:${hexStr(c)}" aria-label="Car color ${hexStr(c)}"></button>`
    ).join('');
    const distOptions = MP_DISTANCES.map(
      d => `<option value="${d}"${d === this.selectedDistance ? ' selected' : ''}>${(d / 1000).toFixed(0)} km</option>`
    ).join('');
    const weatherOptions = MP_WEATHERS.map(
      w => `<option value="${w}"${w === this.selectedWeather ? ' selected' : ''}>${w}</option>`
    ).join('');
    const sizeOptions = Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => {
      const n = MIN_PLAYERS + i;
      return `<option value="${n}"${n === this.selectedMaxPlayers ? ' selected' : ''}>${n} Racers</option>`;
    }).join('');

    this.card.innerHTML = `
      <div class="vr-kicker">INSTANT MULTIPLAYER · ${MIN_PLAYERS}–${MAX_PLAYERS} PLAYERS</div>
      <h2>PLAY TOGETHER</h2>
      <div class="mp-id-row">${this.avatarHtml(snap.myAvatar, this.selectedColor)}${identityBadge}</div>
      ${errHtml}
      ${statusHtml}
      <div class="mp-profile-row">
        <label for="mp-name">Racer Name</label>
        <input id="mp-name" type="text" maxlength="20" value="${this.escape(snap.myName)}" placeholder="Guest" />
      </div>
      <div class="mp-colors">${colorsHtml}</div>
      <div class="mp-split">
        <div class="mp-box">
          <h3>CREATE PRIVATE ROOM</h3>
          <div class="mp-field">
            <label for="mp-mode">Mode</label>
            <select id="mp-mode">
              <option value="race"${this.selectedMode === 'race' ? ' selected' : ''}>Highway Race</option>
              <option value="free"${this.selectedMode === 'free' ? ' selected' : ''}>Free Drive Together</option>
            </select>
          </div>
          <div class="mp-field" id="mp-dist-row" style="${this.selectedMode === 'free' ? 'display:none' : ''}">
            <label for="mp-dist">Distance</label>
            <select id="mp-dist">${distOptions}</select>
          </div>
          <div class="mp-field">
            <label for="mp-max-players">Max Size</label>
            <select id="mp-max-players">${sizeOptions}</select>
          </div>
          <div class="mp-field">
            <label for="mp-weather">Weather</label>
            <select id="mp-weather">${weatherOptions}</select>
          </div>
          <div class="mp-field">
            <label for="mp-density">Traffic</label>
            <select id="mp-density">
              <option value="0"${this.selectedDensity === 0 ? ' selected' : ''}>Low</option>
              <option value="1"${this.selectedDensity === 1 ? ' selected' : ''}>Medium</option>
              <option value="2"${this.selectedDensity === 2 ? ' selected' : ''}>High</option>
            </select>
          </div>
          <button type="button" class="mp-primary" id="mp-create">CREATE PRIVATE ROOM</button>
        </div>
        <div class="mp-box">
          <h3>JOIN ROOM</h3>
          <div class="mp-field">
            <label for="mp-code-input">6-Char Code</label>
            <input id="mp-code-input" type="text" maxlength="6" value="${this.escape(this.prefillCode)}" placeholder="e.g. A7K9P2" />
          </div>
          <p class="mp-meta">Lobby size: Min ${MIN_PLAYERS} · Max ${MAX_PLAYERS}. Join by code or friend invite link.</p>
          <button type="button" class="mp-primary" id="mp-join">JOIN ROOM</button>
        </div>
      </div>
      <div class="mp-foot-actions">
        <button type="button" class="mp-ghost" id="mp-back">BACK TO MENU</button>
      </div>
    `;
    bindAvatarFallback();

    this.card.querySelector('#mp-mode').onchange = e => {
      this.selectedMode = e.target.value === 'free' ? 'free' : 'race';
      this.card.querySelector('#mp-dist-row').style.display = this.selectedMode === 'free' ? 'none' : 'flex';
    };

    this.card.querySelectorAll('.mp-color').forEach(btn => {
      btn.onclick = () => {
        this.selectedColor = Number(btn.dataset.color);
        this.card.querySelectorAll('.mp-color').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      };
    });

    const getName = () => this.card.querySelector('#mp-name').value;

    this.card.querySelector('#mp-create').onclick = async () => {
      if (this.busy) return;
      this.busy = true;
      this.errorMsg = '';
      this.statusNote = '';
      this.selectedMode = this.card.querySelector('#mp-mode').value === 'free' ? 'free' : 'race';
      this.selectedDistance = Number(this.card.querySelector('#mp-dist').value);
      this.selectedMaxPlayers = Number(this.card.querySelector('#mp-max-players').value);
      this.selectedWeather = this.card.querySelector('#mp-weather').value;
      this.selectedDensity = Number(this.card.querySelector('#mp-density').value);
      try {
        this.game.syncAppearanceToMultiplayer?.();
        await this.client.createRoom({
          mode: this.selectedMode,
          weather: this.selectedWeather,
          density: this.selectedDensity,
          targetDistance: this.selectedDistance,
          maxPlayers: this.selectedMaxPlayers,
          name: getName(),
          color: this.selectedColor,
        });
      } catch (err) {
        this.errorMsg = err?.message || 'Could not create room.';
        this.render();
      } finally {
        this.busy = false;
      }
    };

    this.card.querySelector('#mp-join').onclick = async () => {
      if (this.busy) return;
      this.busy = true;
      this.errorMsg = '';
      this.statusNote = '';
      const code = this.card.querySelector('#mp-code-input').value;
      this.prefillCode = normalizeRoomCode(code);
      try {
        this.game.syncAppearanceToMultiplayer?.();
        await this.client.joinRoom(code, {
          name: getName(),
          color: this.selectedColor,
        });
      } catch (err) {
        this.errorMsg = err?.message || 'Could not join room.';
        this.render();
      } finally {
        this.busy = false;
      }
    };

    this.card.querySelector('#mp-back').onclick = () => this.closeToMenu();
  }
}
