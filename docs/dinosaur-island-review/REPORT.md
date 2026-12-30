# Dinosaur Island Expansion — Verification & Performance Report

- **Branch:** `feat/garden-dinosaur-island` (branched from `main` at `fa5e406b8386a4650691e12e8daae79f4c972f1a`)
- **Status:** Implemented, verified locally with real WebGL rendering, committed on branch (NOT merged to `main`, NOT deployed).
- **Hardware Tested:** `ANGLE (Intel, Mesa Intel(R) HD Graphics 620 (KBL GT2), OpenGL 4.6)`, Chromium headless/desktop via Chrome DevTools MCP (`1280×800@1x`, `390×844@2x mobile/touch`).

## Summary of Changes
1. **World Layout & Terrain (`core/dinosaurIsland.ts`, `core/worldLayout.ts`, `core/terrain.ts`, `engine/chunkManager.ts`):**
   - Added **Dinosaur Island** as the **11th region** centered at `(-200, -140)`, radius `60` (outer edge ~`304m`, inside the outer rim mountains starting at `310m` and `WORLD_RADIUS = 380`). Preserved all 10 existing mainland regions with zero shrinking or overlap.
   - Separated from Ancient Wilderness by a carved submerged sea strait (`WATER_LEVEL - 2.4`), with explicit safe landings at Mainland Dock `(-112, -95.5)` and Amber Cove Dock `(-154.5, -125)`.
   - Added 7 connected subregions: **Amber Cove**, **Prehistoric Jungle**, **Sauropod Valley** (with timber observation deck & gentle climbing ramp at `y=5.5`), **Fossil Canyon** (layered strata, giant ribcage/skull skeleton, amber deposits, 3-pedestal excavation puzzle), **Volcanic Ridge** (dark basalt caldera, hexagonal columns, rising steam plumes), **Raptor Forest** (dense conifers, fallen logs, observation blind), and **Waterfall Lagoon** (unobstructed terrain-sampled cascade, stepping stones, grounded hidden crystal cave).
   - Scoped prehistoric flora (giant tree ferns, cycads, fallen logs, basalt columns) strictly to chunks overlapping Dinosaur Island.
   - Fixed horizon scatter so distant outer-rim mountains never receive stray pink blossom trees from the `entrance` fallback.
2. **Prehistoric Wildlife (`core/wildlife.ts`, `engine/dinosaurRigs.ts`, `engine/wildlifeEcosystem.ts`):**
   - Replaced conditional deer/cow/lion fallback-to-lion with an exhaustive `Record<WildlifeSpeciesId, RigBuilder>` registry across all 9 species.
   - Added 6 original stylized procedural species: **Brachiosaurus** (3), **Triceratops** (3), **Stegosaurus** (2), **Tyrannosaurus rex** (1, roaring articulated jaw + species-aware safe territory warning), **Velociraptor** (3, feathered dromaeosaur with swept wing feathers & tail fan), and **Pteranodon** (2, explicitly classified as a flying prehistoric reptile — NOT a dinosaur).
   - Per-species `discoverDist` / `photoDist` thresholds, multi-species simultaneous discovery check, terrain/water/slope/observation-deck ground guards, lazy visibility gating outside 165m from the island, and distance-throttled AI updates.
3. **Progression, Map, Journal, Audio & Saves:**
   - Added 10 interactive island discoveries (3 fossils with grounded ammonite slabs, 3 amber deposits, 2 trackways, 2 empty fossilized eggshell shards — no stealing from active nests).
   - Added optional 5-step Dinosaur Island quest chain, `dinosaur-explorer` and `island-chronicler` badges (keeping `master-explorer` compatible with the 10 mainland regions so existing completions never disappear), and cosmetics (`amber_band` scarf, `fossil_pack` backpack, `amber_fossil` home decor).
   - Replaced hardcoded `toPct` map extents in `GardenExpansionPanels.tsx` with data-driven `getWorldMapBounds(22)`, dashed ferry route SVG, dock icons, and `Dinosaur Island` marker.
   - Upgraded Wildlife Journal to catalog-based totals (`ALL_SPECIES_IDS.length = 9`) with category filters (`All`, `Sanctuary`, `Dinosaurs`, `Pterosaurs`) and full era/diet/classification metadata.
   - Preserved v1 save compatibility (defaulted Zod fields) — verified live in-browser when an existing PR #8 save loaded cleanly as `10/11 Regions` without resetting.
   - Added optional Web Audio synthesized ambience cues (`sauropod`, `warning`, `ferry`) respecting `muted` and `volume`.
   - Reused the existing lightweight water shader with smooth diagonal warped sea-strait ripples (zero extra render-target passes).

## Performance Comparison (Intel HD Graphics 620)

| Scenario | FPS | Avg Frame Time | Draw Calls | Triangles | Chunks | Render Scale | PR #8 Baseline (`main`) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Island `low`** (Sauropod Valley Overlook) | **53.8** | 18.57 ms | 405 | 192k | 9 | 1.0 | 46.2 fps (21.67 ms, 452 calls, 467k tris) |
| **Island `medium`** (Sauropod Valley Overlook) | **43.2** | 23.17 ms | 547 | 236k | 25 | 1.0 | 41.4 fps (24.17 ms, 627 calls, 767k tris) |
| **Island `high`** (Sauropod Valley Overlook) | **36.1** | 27.70 ms | 561 | 243k | 49 | 1.0 | 38.7 fps (25.83 ms, 672 calls, 863k tris) |
| **Island `ultra`** (Sauropod Valley Overlook) | **42.1** | 23.75 ms | 563 | 243k | 49 | 1.0 | 37.5 fps (26.67 ms, 671 calls, 863k tris) |
| **Mainland Entrance `high`** (regression check) | **36.8** | 27.14 ms | 692 | 954k | 49 | 1.0 | 38.7 fps (25.83 ms, 672 calls, 863k tris) |
| **Waterfall Lagoon `high`** | **46.0** | ~21.7 ms | 343 | 352k | 49 | 1.0 | — |
| **Raptor Forest `high`** (during recording) | **39.0** | ~25.6 ms | 271 | 196k | 49 | 0.6* | — |
| **Mobile `390×844@2x` `medium`** (Overlook) | **60.8** | 16.45 ms | 369 | 182k | 25 | 1.0 | 57.8 fps (17.31 ms, 300 calls) |

*\*`renderScale` transiently dipped to `0.6` during software H264/AV1 screencast encoding; stays at `1.0` during normal play. JS heap measured `46.8 MB`.*

## Bundle Sizes (`client/dist/`)

| Chunk | Size | Gzip | Notes |
| --- | --- | --- | --- |
| `index-BuJewU-Y.js` | `466.05 kB` | `135.56 kB` | Unchanged vs PR #8 (`466.24 kB` / `135.67 kB` gzip) |
| `vendor-three-core-LrFX2k3M.js` | `229.05 kB` | `62.21 kB` | Unchanged |
| `GardenPage-BsckL1IK.js` | `319.84 kB` | `94.32 kB` | Lazy-loaded Garden chunk only (`+18.98 kB` gzip vs PR #8) |

## Verification Summary
- `npm run build:shared`: PASS
- `npm run lint`: PASS (0 errors, 0 warnings)
- `npm --workspace=server run test`: PASS (`23/23` files, `158/158` tests)
- `npm --workspace=client run test`: PASS (`27/27` files, `155/155` tests — includes new Dinosaur Island tests in `garden.core.test.ts`)
- `npm --workspace=client run build`: PASS (`tsc -b && vite build`)
- Browser WebGL console: **0** WebGL/Three.js/shader/NaN errors (only expected `/api/*` 500s from standalone `vite preview` without backend).
- Verified live: v1 save load (`10/11 Regions`), ferry crossing to Amber Cove + Zuno follow, return ferry round-trip to `(-112, -95.5)`, simultaneous multi-species discovery (`9/9`), T. rex safe territorial warning banner + audio trigger, photo capture (`snapPhoto()`), grounded Crystal Cave, unobstructed Waterfall Lagoon cascade, Open-World Map (`11/11 Regions` + dashed ferry route), Wildlife Journal filter UI, mobile `390×844` touch UI.

## Screenshots & Gameplay Video
All saved under `docs/dinosaur-island-review/`:
- `01-mainland-ferry-dock.png` — Mainland dock, custom sails, turquoise sea strait, basalt volcano & Pteranodons
- `02-amber-cove.png` — Arrival beach, welcome sign, observation ramp & dinosaurs behind
- `03-sauropod-valley.png` — Elevated timber deck overlooking Brachiosaurus, Triceratops, Stegosaurus & T. rex
- `04-fossil-canyon.png` — Giant skeleton, amber clusters, 3 excavation pedestals, grounded ammonite fossil & Stegosaurus
- `05-volcanic-ridge.png` — T. rex roaring (zero neck gap, dark pupils), warning banner & dark basalt cone
- `06-raptor-forest.png` — Three feathered Velociraptors with swept wing feathers, fallen logs & conifers
- `07-waterfall-lagoon.png` — Unobstructed cascade, stepping stones, concentric foam & grounded Crystal Cave
- `08-night-jungle.png` — Nighttime Prehistoric Jungle with sleepy Zuno, glowing amber & soaring Pteranodon
- `09-wildlife-journal.png` — Catalog-based Wildlife Journal with category filter tabs & classification labels
- `10-mobile-island.png` — Mobile `390×844@2x` touch HUD on Sauropod Valley Overlook (`60.8 fps`)
- `11-world-map.png` — Data-driven `11/11 Regions` Open-World Map with dashed ferry route
- `gameplay.mp4` — Local gameplay recording (`3.3 MB`, `1280×800`, H.264 `yuv420p`, `faststart`): ferry crossing → Amber Cove → Sauropod Valley → Fossil Canyon → Volcanic Ridge → Raptor Forest → Waterfall Lagoon
- `ASSET_MANIFEST.md` — 100% original procedural asset/license manifest

## Known Limitations & Untested Paths
- **Real physical mobile/Safari/iOS WebGL hardware & low-end ARM GPUs** were not tested (only Chromium desktop Intel HD 620 + `390×844@2x` mobile viewport emulation).
- **Pre-existing mobile HUD clip** (outside Dinosaur Island scope): on `390px` width, the rightmost top icons (Trophy/Pause) slightly clip off the right edge as observed previously in PR #8.
- **Map center label overlap**: at `1×` zoom, the `Treehouse Village` label sits near the clustered central hub markers (resolves cleanly when zooming in with `+`).
- **Dinosaur rig draw calls**: individual limb/plate/crest sub-meshes currently add ~`150–250` draw calls near Sauropod Valley/Amber Cove (still comfortably runs `36–54 fps` on Intel HD 620; static sub-parts per material can be merged later if targeting even lower-power hardware).
- **Ferry crossing is an animated transition**, not free-roaming boat physics.
- **Full end-to-end playthrough** of all 3 excavation pedestal rotations, all 10 island discovery clicks, and unlocking all 3 new cosmetics in the UI was verified via unit tests and direct engine hooks rather than manually walking every meter in the browser.
- **Standalone preview API warnings:** `vite preview` has no backend server, so `/api/*` auth calls returned 500 during local static preview.
