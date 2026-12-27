import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-700-italic.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource/oxanium/latin-500.css';
import '@fontsource/oxanium/latin-700.css';
import '@fontsource/oxanium/latin-800.css';
import { Game } from './game.js';
import { TouchControls, isTouchDevice } from './touch.js';
import { LevelMenu } from './level-menu.js';
import { ProfileStore } from './profile-store.js';
import { crazyGames } from './crazygames.js';
import { playgama } from './playgama.js';
import { DevConsole } from './dev-console.js';
import { trackRestart } from './analytics.js';
import { runWithModeLoading } from './loading.js';

const isPlaygama = typeof __BUILD_TARGET__ !== 'undefined' && __BUILD_TARGET__ === 'playgama';
const platformBridge = isPlaygama ? playgama : crazyGames;

const touch = isTouchDevice();
if (touch) document.body.classList.add('touch');

if (!isPlaygama) crazyGames.loadingStart();
const store = new ProfileStore(platformBridge);
const game = new Game(document.getElementById('app'), store);

if (isPlaygama) {
  game.audio.setPlatformMuted(playgama.isAudioMutedByPlatform());
  playgama.onAudioStateChange(muted => {
    game.audio.setPlatformMuted(Boolean(muted));
  });
  playgama.onPauseStateChange(paused => {
    if (paused) game.setPaused(true, 'platform');
    else game.setPaused(false, 'platform');
  });
} else {
  game.audio.setPlatformMuted(crazyGames.isAudioMutedByPlatform());
  crazyGames.onSettingsChange(settings => {
    game.audio.setPlatformMuted(Boolean(settings?.muteAudio));
  });
}

if (touch) {
  game.createTouchControls = controls => new TouchControls(controls);
  document.getElementById('hint').textContent = '◀ ▶ Steer · GAS/BRAKE · NOS · DRIFT';
  document.querySelectorAll('[title]').forEach(el => {
    const t = el.getAttribute('title');
    if (t && /\([^)]*\)/.test(t)) el.removeAttribute('title');
  });
}

store.onSaved?.(() => game.showSaveToast?.());

document.getElementById('hud').style.display = 'block';
const menu = new LevelMenu(game, store);
game.menu = menu;

let garageUI = null;
let garageUIPromise = null;
const ensureGarageUI = async () => {
  if (garageUI) return garageUI;
  if (!garageUIPromise) {
    garageUIPromise = import('./garage-ui.js')
      .catch(async () => {
        await new Promise(resolve => setTimeout(resolve, 250));
        return import('./garage-ui.js');
      })
      .then(({ GarageUI }) => {
        garageUI = new GarageUI(game, store, menu);
        return garageUI;
      })
      .catch(() => null)
      .finally(() => {
        if (!garageUI) garageUIPromise = null;
      });
  }
  return garageUIPromise;
};
menu.onOpenGarage = async tab => {
  await runWithModeLoading('LOADING GARAGE...', async () => {
    const garage = await game.ensureGarage();
    if (!garage) return;
    const ui = await ensureGarageUI();
    if (ui) ui.open(tab);
  });
};

let mpUI = null;
let mpInitPromise = null;
const hasInviteParam = !isPlaygama && /[?&](?:roomCode|roomId|room)=/i.test(location.search);

const ensureMultiplayerUI = () => {
  if (isPlaygama) return Promise.resolve(null);
  if (mpUI) return Promise.resolve(mpUI);
  if (!mpInitPromise) {
    mpInitPromise = Promise.all([
      import('./multiplayer.js'),
      import('./mp-ui.js'),
    ]).then(([{ MultiplayerClient }, { MultiplayerUI }]) => {
      const mpClient = new MultiplayerClient();
      mpUI = new MultiplayerUI(game, mpClient, menu);
      game.mp = mpClient;
      game.mpUI = mpUI;
      game.syncAppearanceToMultiplayer();
      return mpUI;
    }).catch(() => {
      mpInitPromise = null;
      return null;
    });
  }
  return mpInitPromise;
};

if (!isPlaygama) {
  menu.onMultiplayer = async () => {
    const ui = await ensureMultiplayerUI();
    if (ui) ui.open();
  };
} else {
  menu.onMultiplayer = null;
}

const devConsole = new DevConsole(game, store, menu);
if (/[?&]dev=1\b/.test(location.search)) setTimeout(() => devConsole.open(), 250);

const notifyPlaygamaReady = () => {
  if (!isPlaygama) return;
  playgama.sendGameReady();
};

const handleDirectLaunchParams = launched => {
  if (launched) return;
  if (/[?&]garage=1/.test(location.search)) menu.onOpenGarage('garage');
  else if (/[?&]stage=city\b/i.test(location.search)) {
    const camMatch = location.search.match(/[?&]cam=([a-z]+)/i);
    if (camMatch) game.rig.setModeByName(camMatch[1].toUpperCase());
    const chMatch = location.search.match(/[?&]cityChallenge=(\d+)/i);
    menu.launchCity(chMatch ? Number(chMatch[1]) : null);
    const todMatch = location.search.match(/[?&]tod=([a-z]+)/i);
    if (todMatch) game.tod.set(todMatch[1].toLowerCase(), true);
  } else if (/[?&]autostart=1/.test(location.search)) {
    const camMatch = location.search.match(/[?&]cam=([a-z]+)/i);
    if (camMatch) game.rig.setModeByName(camMatch[1].toUpperCase());
    menu.launch(null);
    const todMatch = location.search.match(/[?&]tod=([a-z]+)/i);
    if (todMatch) game.tod.set(todMatch[1].toLowerCase(), true);
  }
};

// Show the menu and mark the game usable as soon as the starter car + road frame paints,
// then progressively warm scenery, effects, cloud sync, and platform SDK in the background.
requestAnimationFrame(() => {
  game.warmBackgroundAssets();
  if (isPlaygama) {
    playgama.init().then(() => {
      game.audio.setPlatformMuted(playgama.isAudioMutedByPlatform());
      if (store.syncFromCrazyGamesData()) game.applySelectedCar();
      notifyPlaygamaReady();
    }).catch(() => notifyPlaygamaReady());
    return;
  }

  // Mark game ready immediately for normal website / free-play loads
  crazyGames.loadingStop();

  if (hasInviteParam) {
    ensureMultiplayerUI()
      .then(ui => (ui ? ui.initLaunchFlow() : false))
      .then(launched => {
        if (store.syncFromCrazyGamesData()) game.applySelectedCar();
        handleDirectLaunchParams(launched);
      })
      .catch(() => handleDirectLaunchParams(false));
  } else {
    handleDirectLaunchParams(false);
    // Sync CrazyGames SDK settings/data & optional instant multiplayer in background without stalling load
    crazyGames.init().then(() => {
      if (store.syncFromCrazyGamesData()) game.applySelectedCar();
      game.audio.setPlatformMuted(crazyGames.isAudioMutedByPlatform());
      if (crazyGames.isInstantMultiplayer()) {
        ensureMultiplayerUI().then(ui => ui?.initLaunchFlow?.()).catch(() => {});
      }
    }).catch(() => {});
  }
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


if (hudPauseBtn) {
  hudPauseBtn.addEventListener('click', () => {
    hudPauseBtn.blur();
    game.togglePause('manual');
  });
}
const hudCamBtn = document.getElementById('hud-cam');
if (hudCamBtn) {
  hudCamBtn.addEventListener('click', () => {
    hudCamBtn.blur();
    if (game.isInputBlocked()) return;
    game.rig.toggle();
    game.applyCam();
  });
}
const hudFullBtn = document.getElementById('hud-full');
if (hudFullBtn) {
  hudFullBtn.addEventListener('click', () => {
    hudFullBtn.blur();
    game.toggleFullscreen();
  });
}
const hudPhotoBtn = document.getElementById('hud-photo');
if (hudPhotoBtn) {
  hudPhotoBtn.addEventListener('click', () => {
    hudPhotoBtn.blur();
    game.togglePhotoMode();
  });
}
const photoShotBtn = document.getElementById('photo-shot');
if (photoShotBtn) {
  photoShotBtn.addEventListener('click', () => {
    photoShotBtn.blur();
    game.captureScreenshot();
  });
}
const photoExitBtn = document.getElementById('photo-exit');
if (photoExitBtn) {
  photoExitBtn.addEventListener('click', () => {
    photoExitBtn.blur();
    game.exitPhotoMode();
  });
}
const rotateDismissBtn = document.getElementById('rotate-dismiss');
if (rotateDismissBtn) {
  rotateDismissBtn.addEventListener('click', () => {
    document.getElementById('rotate-overlay')?.classList.add('dismissed');
  });
}
// Drag on canvas to orbit in Photo Mode
{
  let photoDrag = false;
  let lastX = 0;
  let lastY = 0;
  const appEl = document.getElementById('app');
  if (appEl) {
    appEl.addEventListener('pointerdown', e => {
      if (!game.photoMode) return;
      photoDrag = true;
      lastX = e.clientX;
      lastY = e.clientY;
    });
    addEventListener('pointermove', e => {
      if (!photoDrag || !game.photoMode) return;
      game.photoYaw -= (e.clientX - lastX) * 0.008;
      game.photoPitch = Math.max(0.05, Math.min(0.95, game.photoPitch + (e.clientY - lastY) * 0.006));
      lastX = e.clientX;
      lastY = e.clientY;
    });
    addEventListener('pointerup', () => { photoDrag = false; });
  }
}
const bindPauseQuick = (id, fn) => {
  const b = document.getElementById(id);
  if (!b) return;
  b.addEventListener('click', () => {
    b.blur();
    fn();
    game.syncPauseStats();
  });
};
bindPauseQuick('ps-time-btn', () => game.tod?.next());
bindPauseQuick('ps-weather-btn', () => game.cycleWeather());
bindPauseQuick('ps-lights-btn', () => {
  game.cockpitSystems.lowBeam = !game.cockpitSystems.lowBeam;
  if (!game.cockpitSystems.lowBeam) game.cockpitSystems.highBeam = false;
  game.syncCockpitSystems();
});
bindPauseQuick('ps-full-btn', () => game.toggleFullscreen());
const hudEbrakeBtn = document.getElementById('hud-ebrake');
if (hudEbrakeBtn) {
  const stopEbrake = () => {
    if (game.controls?.touch) game.controls.touch.ebrake = 0;
    hudEbrakeBtn.classList.remove('active');
    hudEbrakeBtn.setAttribute('aria-pressed', 'false');
  };
  hudEbrakeBtn.addEventListener('pointerdown', e => {
    e.preventDefault();
    hudEbrakeBtn.blur();
    if (game.isInputBlocked() || !game.controls?.touch) return;
    hudEbrakeBtn.setPointerCapture?.(e.pointerId);
    game.controls.touch.ebrake = 1;
    hudEbrakeBtn.classList.add('active');
    hudEbrakeBtn.setAttribute('aria-pressed', 'true');
  });
  hudEbrakeBtn.addEventListener('pointerup', stopEbrake);
  hudEbrakeBtn.addEventListener('pointercancel', stopEbrake);
  hudEbrakeBtn.addEventListener('lostpointercapture', stopEbrake);
  addEventListener('blur', stopEbrake);
}

pausedEl.addEventListener('pointerdown', e => {
  if (game.paused && e.target === pausedEl && !confirmOpen) game.setPaused(false, 'manual');
});
document.getElementById('resume-btn').addEventListener('click', () => {
  setConfirmOpen(false);
  game.setPaused(false, 'manual');
});
const restartBtn = document.getElementById('restart-btn');
if (restartBtn) {
  restartBtn.addEventListener('click', () => {
    setConfirmOpen(false);
    if (game.mpRoom) return;
    if (game.inCity) {
      const ch = game.city?.challengeIndex ?? null;
      trackRestart({ mode: ch === null ? 'city_free' : 'city_challenge', levelIndex: ch, from: 'pause' });
      menu.launchCity(ch);
    } else {
      game.submitFinalDistance?.('pause_restart');
      trackRestart({ mode: game.level ? 'career' : 'free', levelIndex: game.levelIndex, from: 'pause' });
      menu.launch(game.levelIndex);
    }
  });
}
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

// Vehicle interactive controls available in every camera view (horn, lights, camera, wipers, hazards, sound, P-R-N-D)
const ckHorn = document.getElementById('ck-horn');
if (ckHorn) {
  const stopHorn = () => {
    game.horn?.release();
    ckHorn.classList.remove('active');
  };
  ckHorn.addEventListener('pointerdown', e => {
    e.preventDefault();
    ckHorn.blur();
    if (game.isInputBlocked()) return;
    game.audio.unlock();
    ckHorn.setPointerCapture?.(e.pointerId);
    game.horn?.press();
    ckHorn.classList.add('active');
  });
  ckHorn.addEventListener('pointerup', stopHorn);
  ckHorn.addEventListener('pointercancel', stopHorn);
  ckHorn.addEventListener('lostpointercapture', stopHorn);
  addEventListener('blur', stopHorn);
}
const bindCkToggle = (id, fn) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('click', () => {
    el.blur();
    if (game.isInputBlocked()) return;
    game.audio.unlock();
    fn();
  });
};
bindCkToggle('ck-lowbeam', () => game.toggleLowBeam());
bindCkToggle('ck-highbeam', () => game.toggleHighBeam());
bindCkToggle('ck-wipers', () => game.toggleWipers());
bindCkToggle('ck-hazards', () => game.toggleHazards());
bindCkToggle('ck-cam', () => { game.rig.toggle(); game.applyCam(); });
bindCkToggle('ck-music', () => {
  if (game.audio.platformMuted) return;
  game.audio.setMuted(!game.audio.muted);
  game.syncCockpitSystems();
});
document.querySelectorAll('#cockpit-prnd .prnd-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    btn.blur();
    if (game.isInputBlocked()) return;
    game.audio.unlock();
    game.setPrnd(btn.dataset.prnd);
  });
});

