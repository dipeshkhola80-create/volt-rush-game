# VOLT RUSH — 3D Vehicle Assets & GLB Integration Guide

## Current Shipped Vehicles
All 10 playable cars in `js/catalog.js` are rendered right out of the box using **sculpted procedural composite geometry** in `js/vehicle-mesh.js` (`ExtrudeGeometry` beveled side-silhouette hulls, separate greenhouse canopies, body-kit fender flares, splitters, diffusers, dive canards, 6 alloy wheel styles with slotted brake discs & fixed calipers, 6 spoiler styles, 7 headlight/DRL signatures, 6 taillight designs, reverse lights, amber turn indicators, exhaust variants, and cached procedural carbon-fibre weave textures).

These procedural models are optimized for fast CrazyGames/mobile loading and zero 404 errors, **but they are stylized procedural meshes — not photorealistic licensed CAD/high-poly supercar models.**

## Replacing Any Car with a Real Licensed `.glb` / `.gltf` Model

`js/vehicle-loader.js` ships ready for drop-in `.glb` replacements with zero code rewrites:

1. Obtain properly licensed `.glb` / `.gltf` models (CC0, CC-BY with attribution, or commercial royalty-free — e.g., Sketchfab downloadable CC assets, Kenney, Quaternius, or commissioned low/mid-poly automotive models). **Do not ship unlicensed trademarked car models without rights.**
2. Target optimization budgets for browser & mobile (CrazyGames):
   - Exterior + wheels: **15k–45k triangles per car**
   - Textures: **1024×1024** (max 2048×2048) PBR (`baseColor`, `roughnessMetalness`, `normalMap`), compressed with **Draco / Meshopt / WebP**.
   - Single-file `.glb` format, facing **-Z** forward, ground plane at **Y = 0**.
3. Optional named node conventions inside each `.glb` so physics/lighting hooks bind automatically:
   - `wheel_fl`, `wheel_fr`, `wheel_rl`, `wheel_rr` — spinning wheel meshes
   - `pivot_fl`, `pivot_fr` — steering knuckle parent groups for front wheels
   - `body_paint` — main paint mesh/material to tint with player paint customization
   - `headlights` — emissive headlamp mesh (flashes with Smart Horn Assist)
   - `brakelights` / `taillights` — emissive brake lamp mesh
   - `reverselights` — emissive white reverse lamp mesh
4. Place the file under `public/assets/models/<carId>.glb` (or hosted static path) and register its exact URL in `AVAILABLE_GLB_MODELS` inside `js/vehicle-loader.js`:
   ```js
   export const AVAILABLE_GLB_MODELS = Object.freeze({
     'volt-pulse-s': './assets/models/volt-pulse-s.glb',
     'tempest-v10': './assets/models/tempest-v10.glb',
   });
   ```
5. Rebuild with `npm run build`. Unregistered car IDs continue using the sculpted procedural exterior with zero network errors.

## Catalog Vehicle IDs
| Category | ID | Display Name | Price (VC) |
|---|---|---|---|
| Starter | `volt-pulse-s` | Volt Pulse S | Free |
| Street Performance | `kestrel-gtr` | Kestrel GT-R | 4,500 |
| Street Performance | `apex-strada` | Apex Strada | 7,200 |
| Sports Cars | `vipera-rs` | Vipera RS | 12,500 |
| Sports Cars | `solis-coupe` | Solis GT | 16,800 |
| Supercars | `tempest-v10` | Tempest V10 | 28,000 |
| Supercars | `obsidian-gt` | Obsidian GT | 36,500 |
| Hypercars | `zenith-x9` | Zenith X-9 | 58,000 |
| Hypercars | `eclipse-hyper` | Eclipse Longtail | 78,000 |
| Hypercars | `quantum-r` | Quantum R | 110,000 |
