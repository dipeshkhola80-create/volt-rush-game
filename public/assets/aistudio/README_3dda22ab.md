# VOLT RUSH

A browser-based 3D highway driving game with keyboard and mobile touch controls.
Game developed by **DIPESH YADAV**.

## What was fixed for CrazyGames
Previously, `index.html` loaded Three.js through a browser import map pointing to `./node_modules/three/...`, which causes `404 (Not Found)` errors and a black screen on static hosts like CrazyGames because `node_modules` is never uploaded or served.

Now:
- Three.js `0.160.0` and all required addons (`RoomEnvironment`, `BufferGeometryUtils`, `EffectComposer`, `RenderPass`, `UnrealBloomPass`, `ShaderPass`, `OutputPass`) are bundled directly into production JS assets with Vite.
- All asset paths are relative (`base: './'`), so the game works both at a domain root (`/`) and inside any subdirectory (such as CrazyGames iframe paths).
- No `node_modules` folder, Node.js server, or external CDN is required at runtime.
- All original gameplay, physics, traffic, camera modes, procedural V8 audio, Career Mode, Free Drive, weather effects, UI, and touch controls are preserved unchanged.

## Exactly what to upload to CrazyGames
Upload **ONE** of the following:
- **Recommended (direct ZIP upload):** `volt-rush-crazygames-upload.zip`
  - Its root contains `index.html` and `assets/` directly (no wrapper folder).
- **Or upload folder contents:** the contents of **`dist/`** (in this project) or **`crazygames-upload/`** (inside `volt-rush-complete-package.zip`).
  - Make sure `index.html` is at the **root** of the ZIP you upload to CrazyGames, right next to the `assets/` folder.
  - Do **NOT** upload `node_modules/`, `js/`, `src/`, `package.json`, or `START_VOLT_RUSH.bat` to CrazyGames.

## Test the production build locally on Windows
1. Double-click `START_VOLT_RUSH.bat`.
2. It automatically starts a local static HTTP server for `crazygames-upload/` (or `dist/`) using Python if available, or `npx serve` if Node.js is installed.
3. Open `http://localhost:8080/` in your browser (it opens automatically).

To test on a phone, connect the phone and computer to the same Wi-Fi, find the computer's IPv4 address, and open `http://COMPUTER-IP:8080/` on the phone. Landscape is recommended.

## Rebuild from source (optional, for future edits)
1. Install Node.js if not already installed.
2. Run `npm install` once.
3. Run `npm run build`.
4. The fresh static CrazyGames-ready build is generated in `dist/`.

For local development with Vite:
- Run `npm run dev` and open the printed local URL.

## Modes
- **Free Drive:** endless highway driving without level objectives.
- **Career Mode:** 10 progressive challenges. Level 1 starts unlocked; completing a level unlocks the next. Unlock progress is saved in the browser on that device.
- **Online Multiplayer (Instant Guest + CrazyGames SDK v3):** real-time highway rooms powered by Firebase Firestore with **zero mandatory login popups** and **no Google, Facebook, email, or password sign-in**.
  - Players enter Multiplayer immediately as **Guest** (Firebase Anonymous Auth) with a private 6-character room code or `?room=XXXXXX` invite link.
  - Supports **Highway Race** (1–5 km finish & standings) and **Free Drive Together** (endless cruising together with live opponent cars & nameplates).
  - When hosted on CrazyGames, the official CrazyGames SDK v3 User module (`getUser()`, `getUserToken()`, `addAuthListener()`) automatically displays the signed-in player's username and HTTPS profile picture. If not signed in on CrazyGames, players continue as Guest with no forced popup.
  - **Setup required for live guest rooms:** In the Firebase Console for project `emergent-elysium-b3rp2`, open **Authentication → Sign-in method → Anonymous** and enable it.
  - **Setup required for server-verified CrazyGames account linking:** Client-side profile fields are never trusted as auth identity. A pure RS256 JWT verification helper is included at `js/crazygames-verify.js` (verifies signature against `https://sdk.crazygames.com/publicKey.json`, `exp`, and `gameId`). To mint Firebase custom tokens (`createCustomToken` via `firebase-admin`), deploy a trusted backend or Cloud Function on a user-owned Firebase project with Cloud Billing enabled (Google-hosted Starter Tier projects cannot run `firebase-admin` token minting), then set `VITE_CRAZYGAMES_AUTH_URL` to that endpoint before rebuilding.
- **Pause Controls Menu:** press `P` or `Esc` while driving to view the full key-binding menu and click `RESUME` (or click outside / press `P`/`Esc`).

## Career challenges
1. First Gear — drive 1.5 km without crashing.
2. Traffic Test — overtake 8 vehicles.
3. Speed Trial — reach 140 km/h and drive 2 km.
4. Clean Overtakes — overtake 15 vehicles without crashing.
5. Highway Rush — survive 3 minutes in heavy traffic.
6. Night Drive — drive 3 km at night without crashing.
7. Rain Master — reach 120 km/h and overtake 10 vehicles in rain. Wet conditions add rain visuals and slightly reduce steering grip.
8. Truck Challenge — overtake 12 vehicles and drive 2 km.
9. Survivor — survive 4 minutes in fog and reach 160 km/h.
10. Ultimate Rush — drive 5 km, reach 180 km/h and overtake 20 vehicles.

## Sound
The engine and exhaust are generated in real time with Web Audio (no audio files). The mix models a deep V8 supercar with RPM-following pitch, roar layer, sub layer, intake/exhaust air, throttle-lift burbles, shift dips, plus road and wind ambience. Audio starts on the first user click/tap/key press.

## Controls
- Keyboard: W/↑ accelerate, S/↓ brake & reverse, A/D or ←/→ steer, H horn & headlight flash, E/Q shift (manual), T AUTO/MANUAL, C camera (Chase / Close / Hood / Cockpit), V traffic density, N time of day, G effects, P/Esc pause.
- Touch: steering wheel or arrows, RACE, BRAKE, HORN button, CAM, AUTO/MANUAL, gear controls, TIME, TRAFFIC, pause and fullscreen.

## 3D Garage, 10-Car Collection, Economy & Upgrades
- **10 Distinct Vehicles across 5 Categories** (*Starter*, *Street Performance*, *Sports*, *Supercars*, *Hypercars*): sculpted procedural composite geometry (`js/vehicle-mesh.js`) with distinct side-profile silhouettes, greenhouse canopies, wheels/discs/calipers, lights, reverse lights, exhausts, spoilers, body kits, and individual cockpits (`js/cockpit.js`). See `ASSETS.md` for dropping in licensed `.glb`/`.gltf` models via `js/vehicle-loader.js`.
- **VOLT CREDITS (VC) Economy** (`js/economy.js`): earn VC from Career levels, safe overtakes, distance milestones, sustained high speed, daily challenges, and multiplayer races. Balances never go negative. Client-side economy is **not cheat-proof** — see `server/economy-README.md` for moving mutations to a trusted backend.
- **8 Multi-Level Performance Upgrades** (`engine`, `turbo`, `transmission`, `brakes`, `tyres`, `suspension`, `aero`, `ecu`, levels `0..5`) directly modify `VehiclePhysics` and `Transmission` specs.
- **7 Visual Customization Slots** (Paint, Finish, Wheels, Spoiler, Body Kit, Window Tint, Interior Color) rendered live in the 3D Showroom Garage, gameplay, and **synced to opponent cars in multiplayer**.
- **Smart Horn & AI Traffic Clearing** (`js/horn-logic.js`): press-and-hold `H` (or touch HORN button) for dual-tone horn + 2 headlight flashes; nearby same-direction AI vehicles stagger-react, blink indicators, check adjacent lanes safely, and yield.

## Notes
- All textures are procedurally generated on HTML5 `<canvas>`.
- All shipped vehicles are sculpted procedural Three.js geometry (no external 3D model files required; GLB loader ready).
- All sounds are procedurally synthesized via Web Audio API (no external audio files).
- Player profile, cars, upgrades, customization, and level unlocks are saved in `localStorage` and synced to Firestore `/users/{uid}` when authenticated (works offline too).

