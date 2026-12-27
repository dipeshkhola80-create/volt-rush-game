import { Game } from './game.js';
import { TouchControls, isTouchDevice } from './touch.js';
import { LevelMenu } from './level-menu.js';
import { MultiplayerClient } from './multiplayer.js';
import { MultiplayerUI } from './mp-ui.js';
import { ProfileStore } from './profile-store.js';
import { GarageUI } from './garage-ui.js';
import { crazyGames } from './crazygames.js';

const touch = isTouchDevice();
if (touch) document.body.classList.add('touch');

crazyGames.loadingStart();
const store = new ProfileStore(crazyGames);
const game = new Game(document.getElementById('app'), store);

game.audio.setPlatformMuted(crazyGames.isAudioMutedByPlatform());
crazyGames.onSettingsChange(settings => {
  game.audio.setPlatformMuted(Boolean(settings?.muteAudio));
});

if (touch) {
  game.touch = new TouchControls(game.controls);
  document.getElementById('hint').textContent = 'Hold RACE to accelerate · BRAKE to stop (hold to reverse) · steer with the wheel or arrows · rotate your phone to landscape for the best view';
}

document.getElementById('hud').style.display = 'block';
const menu = new LevelMenu(game, store);
game.menu = menu;

const garageUI = new GarageUI(game, store, menu);
menu.onOpenGarage = tab => garageUI.open(tab);

const mpClient = new MultiplayerClient();
const mpUI = new MultiplayerUI(game, mpClient, menu);
game.mp = mpClient;
game.mpUI = mpUI;
game.syncAppearanceToMultiplayer();
menu.onMultiplayer = () => mpUI.open();

mpUI.initLaunchFlow().then(launched => {
  if (store.syncFromCrazyGamesData()) game.applySelectedCar();
  crazyGames.loadingStop();
  if (!launched && /[?&]garage=1/.test(location.search)) garageUI.open('garage');
}).catch(() => {
  crazyGames.loadingStop();
  if (/[?&]garage=1/.test(location.search)) garageUI.open('garage');
});

addEventListener('pointerdown', () => game.audio.unlock(), { once: true });
addEventListener('keydown', () => game.audio.unlock(), { once: true });

const pausedEl = document.getElementById('paused');
const pauseReasonEl = document.getElementById('pause-reason');
const hudPauseBtn = document.getElementById('hud-pause');
const menuReturnBtn = document.getElementById('menu-return-btn');
const pauseConfirmEl = document.getElementById('pause-confirm');
const pauseConfirmCancel = document.getElementById('pause-confirm-cancel');
const pauseConfirmOk = document.getElementById('pause-confirm-ok');

let confirmOpen = false;
const setConfirmOpen = open => {
  confirmOpen = Boolean(open);
  if (pauseConfirmEl) pauseConfirmEl.hidden = !confirmOpen;
  if (menuReturnBtn) menuReturnBtn.hidden = confirmOpen;
};

game.onPauseChange = (paused, reason) => {
  if (pauseReasonEl) {
    const showAuto = paused && reason === 'auto';
    pauseReasonEl.hidden = !showAuto;
    pauseReasonEl.textContent = showAuto ? 'Auto-paused while window was inactive' : '';
  }
  if (!paused) {
    setConfirmOpen(false);
    if (pauseConfirmOk) {
      pauseConfirmOk.disabled = false;
      pauseConfirmOk.textContent = 'CONFIRM';
    }
    if (pauseConfirmCancel) pauseConfirmCancel.disabled = false;
  }
};

game.onEscapeInPause = () => {
  if (!confirmOpen) return false;
  setConfirmOpen(false);
  return true;
};

if (hudPauseBtn) {
  hudPauseBtn.addEventListener('click', () => {
    hudPauseBtn.blur();
    game.togglePause('manual');
  });
}

pausedEl.addEventListener('pointerdown', e => {
  if (game.paused && e.target === pausedEl && !confirmOpen) game.setPaused(false, 'manual');
});
document.getElementById('resume-btn').addEventListener('click', () => {
  setConfirmOpen(false);
  game.setPaused(false, 'manual');
});
if (menuReturnBtn) {
  menuReturnBtn.addEventListener('click', () => {
    setConfirmOpen(true);
    pauseConfirmCancel?.focus();
  });
}
if (pauseConfirmCancel) {
  pauseConfirmCancel.addEventListener('click', () => {
    setConfirmOpen(false);
    menuReturnBtn?.focus();
  });
}
if (pauseConfirmOk) {
  pauseConfirmOk.addEventListener('click', async () => {
    pauseConfirmOk.disabled = true;
    pauseConfirmOk.textContent = 'LEAVING…';
    if (pauseConfirmCancel) pauseConfirmCancel.disabled = true;
    await game.exitToMenu();
    setConfirmOpen(false);
    pauseConfirmOk.disabled = false;
    pauseConfirmOk.textContent = 'CONFIRM';
    if (pauseConfirmCancel) pauseConfirmCancel.disabled = false;
  });
}

const hornVolEl = document.getElementById('horn-vol');
if (hornVolEl) {
  hornVolEl.value = String(Math.round(game.audio.getHornVolume() * 100));
  hornVolEl.addEventListener('input', () => game.audio.setHornVolume(Number(hornVolEl.value) / 100));
}

const muteBtn = document.getElementById('audio-mute');
if (muteBtn) {
  const syncMuteLabel = () => {
    muteBtn.disabled = game.audio.platformMuted;
    if (game.audio.platformMuted) {
      muteBtn.textContent = 'SOUND: MUTED (SDK)';
    } else {
      muteBtn.textContent = game.audio.muted ? 'SOUND: OFF' : 'SOUND: ON';
    }
  };
  syncMuteLabel();
  game.audio.onMuteChange(syncMuteLabel);
  muteBtn.addEventListener('click', () => {
    if (game.audio.platformMuted) return;
    game.audio.setMuted(!game.audio.muted);
    syncMuteLabel();
  });
}

setTimeout(() => document.getElementById('hint').classList.add('hide'), touch ? 12000 : 8000);
