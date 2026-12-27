import { Game } from './game.js';
import { TouchControls, isTouchDevice } from './touch.js';
import { LevelMenu } from './level-menu.js';
import { MultiplayerClient } from './multiplayer.js';
import { MultiplayerUI } from './mp-ui.js';
import { ProfileStore } from './profile-store.js';
import { GarageUI } from './garage-ui.js';

const touch = isTouchDevice();
if (touch) document.body.classList.add('touch');

const store = new ProfileStore();
const game = new Game(document.getElementById('app'), store);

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

if (/[?&]room=[A-Za-z0-9]{6}/.test(location.search)) mpUI.open();
else if (/[?&]garage=1/.test(location.search)) garageUI.open('garage');

addEventListener('pointerdown', () => game.audio.unlock(), { once: true });
addEventListener('keydown', () => game.audio.unlock(), { once: true });

const pausedEl = document.getElementById('paused');
pausedEl.addEventListener('pointerdown', e => { if (game.paused && e.target === pausedEl) game.togglePause(); });
document.getElementById('resume-btn').addEventListener('click', () => { if (game.paused) game.togglePause(); });

const hornVolEl = document.getElementById('horn-vol');
if (hornVolEl) {
  hornVolEl.value = String(Math.round(game.audio.getHornVolume() * 100));
  hornVolEl.addEventListener('input', () => game.audio.setHornVolume(Number(hornVolEl.value) / 100));
}

const muteBtn = document.getElementById('audio-mute');
if (muteBtn) {
  const syncMuteLabel = () => { muteBtn.textContent = game.audio.muted ? 'SOUND: OFF' : 'SOUND: ON'; };
  syncMuteLabel();
  muteBtn.addEventListener('click', () => { game.audio.setMuted(!game.audio.muted); syncMuteLabel(); });
}

setTimeout(() => document.getElementById('hint').classList.add('hide'), touch ? 12000 : 8000);
