# RoadCode Garden — Enchanted Bamboo Sanctuary Visual Upgrade Report

- **Branch:** `feat/garden-cinematic-visual-upgrade` (based on `main` at `e65fa02`)
- **Diff since `f8ce555`:** PR #7 (`feat/simple-analytics-release`) touched analytics/privacy/media only — zero changes to `client/src/garden/` or `client/src/pages/GardenPage.tsx` before this branch.
- **Asset & License Manifest:** [ASSET_MANIFEST.md](ASSET_MANIFEST.md) (100% original runtime procedural assets, `0 B` external downloads)
- **Hardware Tested:** `ANGLE (Intel, Mesa Intel(R) HD Graphics 620 (KBL GT2), OpenGL 4.6)` — integrated Intel GPU (matches the requested older Intel integrated graphics target).

## Before vs. After Screenshots (matched coordinates, seed `202604`, `quality: medium`, `autoCycleTime: false`)

| View | Settings | Before | After |
| --- | --- | --- | --- |
| Entrance / Grand Flower Valley | `1280×800`, morning, clear | [before/entrance.png](before/entrance.png) | [after/entrance.png](after/entrance.png) |
| Entrance (golden-hour showcase) | `1280×800`, sunset, clear | — | [after/sunset-entrance.png](after/sunset-entrance.png) |
| Waterfall Valley | `1280×800`, afternoon, clear | [before/waterfall.png](before/waterfall.png) | [after/waterfall.png](after/waterfall.png) |
| Bamboo Kingdom | `1280×800`, morning, clear | [before/bamboo.png](before/bamboo.png) | [after/bamboo.png](after/bamboo.png) |
| Enchanted Forest (night) | `1280×800`, night, clear | [before/night-forest.png](before/night-forest.png) | [after/night-forest.png](after/night-forest.png) |
| Emerald Grasslands & Wildlife | `1280×800`, morning, clear | [before/wildlife.png](before/wildlife.png) | [after/wildlife.png](after/wildlife.png) |
| Hidden Islands Lagoon | `1280×800`, afternoon, clear | — | [after/hidden-islands.png](after/hidden-islands.png) |
| Mobile Entrance | `390×844 @2×` (capped `1.5×` DPR), morning | [before/mobile.png](before/mobile.png) | [after/mobile.png](after/mobile.png) |

## Measured Performance (Intel HD Graphics 620, Chromium production `client/dist/`)

| Scene (`quality: medium`) | Before FPS / Avg Frame | Before Calls / Tris | After FPS / Avg Frame | After Calls / Tris |
| --- | --- | --- | --- | --- |
| Entrance (`1280×800`) | `45.7 fps` / `21.88 ms` (`p95 33.4 ms`) | `548` / `376k` | `40.8 fps` / `24.48 ms` (`p95 33.4 ms`) | `625` / `767k` |
| Waterfall (`1280×800`) | `53.3 fps` / `18.75 ms` (`p95 33.3 ms`) | `343` / `332k` | `45.9 fps` / `21.79 ms` (`p95 33.4 ms`) | `392` / `664k` |
| Bamboo (`1280×800`) | `41.7 fps` / `23.96 ms` (`p95 33.4 ms`) | `306` / `351k` | `33.9 fps` / `29.49 ms` (`p95 33.4 ms`) | `411` / `694k` |
| Night Forest (`1280×800`) | `54.9 fps` / `18.23 ms` (`p95 33.4 ms`) | `111` / `235k` | `55.7 fps` / `17.95 ms` (`p95 33.3 ms`) | `148` / `371k` |
| Wildlife (`1280×800`) | `56.5 fps` / `17.71 ms` (`p95 33.3 ms`) | `289` / `352k` | `47.3 fps` / `21.16 ms` (`p95 33.4 ms`) | `399` / `698k` |
| Hidden Islands (`1280×800`) | not captured | — | `50.0 fps` / — | `144` / `330k` |
| Mobile Entrance (`390×844`, `585×1266` canvas) | `60.0 fps` / `16.67 ms` (`p95 16.8 ms`) | — | `57.8 fps` / `17.31 ms` (`p95 16.8 ms`) | `300` / `662k` |

### Quality Preset Matrix (Entrance, `1280×800`, Intel HD 620)

| Quality | Chunks | FPS | Avg Frame | Draw Calls | Triangles | Geometries | Textures |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `low` | `9` | `46.2` | `21.67 ms` | `452` | `467k` | `450` | `35` |
| `medium` | `25` | `41.4` | `24.17 ms` | `627` | `767k` | `457` | `37` |
| `high` | `49` | `38.7` | `25.83 ms` | `672` | `863k` | `464` | `37` |
| `ultra` | `49` | `37.5` | `26.67 ms` | `671` | `863k` | `464` | `37` |

## Bundle Impact (`client/dist/assets/`)

| Chunk | Before | After | Delta |
| --- | --- | --- | --- |
| `index-*.js` (non-Garden main bundle) | `466.05 kB` (`135.57 kB` gzip) | `466.05 kB` (`135.56 kB` gzip) | **`0 B`** |
| `three.module-*.js` | `366.59 kB` (`89.15 kB` gzip) | `366.59 kB` (`89.15 kB` gzip) | **`0 B`** |
| `vendor-three-core-*.js` | `189.06 kB` (`50.65 kB` gzip) | `229.05 kB` (`62.21 kB` gzip) | `+11.56 kB` gzip |
| `GardenPage-*.js` (lazy route) | `195.96 kB` (`57.31 kB` gzip) | `251.72 kB` (`74.28 kB` gzip) | `+16.97 kB` gzip |
| `MobileControls-*.js` | `3.6 kB` | `3.6 kB` | `0 B` |

## Major Visual & Technical Fixes Completed

1. **Unified Enchanted Bamboo Sanctuary Palette** (`palette.ts`): Harmonized morning, afternoon, sunset, and night palettes around `#183D32`, `#6DAD53`, `#91B965`, `#FFD89C`, `#58BFC2`, `#EFA8BA`, `#8C94A0`, and `#18263F`, plus cool/warm rim fill light, texel-snapped PCF shadows (removing deprecated `PCFSoftShadowMap` warning & shadow acne), and fog-matched grass/water shaders.
2. **Terrain & All 10 Regional Biomes** (`chunkManager.ts`, `textures.ts`): World-space multi-scale noise breakup, cliff rock strata shader, damp shorelines, uniform `segs=18` chunk edge matching (zero T-junctions), and region-specific flora across all 10 areas (branching oaks/blossoms, curved bamboo groves, umbrella acacias, coconut palms, alpine pines, mossy ruin pillars, clustered bioluminescent mushrooms, Enchanted Forest undergrowth/fireflies).
3. **Unobstructed Waterfall Cascade & Water** (`waterAndWaterfall.ts`, `adventureWorld.ts`): Repositioned the waterfall cascade to follow the actual sampled hillside slope (`x=-32.2` down to `x=-23.85`, previously buried underground inside the hill!), added wet slate backing, mossy stepped gorge boulders, concentric plunge-pool ripple rings, billowing mist puffs, richer turquoise Fresnel reflection, notched lily pads with lotus blossoms, and a Hidden Islands coastal lagoon water plane (zero extra render-target passes).
4. **Silky-Smooth Sculpted Vegetation & Landmarks** (`geometryBuilders.ts`, `vegetation.ts`, `landmarks.ts`): Preserved smooth vertex normals in `safeMerge`, fixed a `Math.pow` NaN bug on grass tuft vertices (zero console errors!), replaced lollipop spheres and cone-topped bamboo with branching trunks, irregular vertex-AO canopies, curved culms with built-in nodes, drooping feathery bamboo leaf sprays, multi-blade curved grass tufts, textured sakura petals, stepping stone pavers, continuous cedar rope bridge, shingled cabin with chimney smoke, buttress-rooted treehouse, unobstructed welcome sign, sculpted fountain with arcing streams, and batched lantern halos (`1` `Points` draw call instead of `~21` `Sprite` draw calls).
5. **Characters & Wildlife** (`playerRig.ts`, `zunoRig.ts`, `wildlifeEcosystem.ts`, `wildlifeAndFx.ts`): Plush Fresnel rim-lit Zuno with non-clipping collar & smile, sculpted explorer with curved non-clipping scarf & rolled-blanket backpack, organic Highland/Meadow cows (zero cube blocks), branching-antler deer, layered-mane lions, sculpted collectibles, double-lobe butterflies, tapered koi fish, swept-wing birds, and cached pickup burst materials.
6. **Sky Dome Tracking** (`skyAndWeather.ts`): Anchored sky dome, twinkling stars, and single-`InstancedMesh` clouds around player XZ so distant regions never clip the sky dome; added sun scattering halo & night moon disc.
7. **Verification Bug Fixed**: Caught and cleaned up stray debug-hook deletes in `GardenEngine.ts` so `window.__GARDEN_DEBUG__` persists across runtime switching and cleans up strictly in `dispose()`.

## Verification Results

- **ESLint (`npx eslint client/src/garden`)**: Passed (`0` errors, `0` warnings).
- **Garden core unit tests (`vitest run src/garden/garden.core.test.ts`)**: `11/11` passed (including new Sanctuary palette, quality preset scaling, and chunk seam test).
- **Client production build (`npm --workspace=client run build`)**: Passed (`tsc -b && vite build`).
- **Browser console (after rebuild)**: `0` Three.js, WebGL, shader, NaN, or React errors (only expected preview-server `/api` `500` responses because no backend server was running).
- **Runtime checks passed**: `low`/`medium`/`high`/`ultra` preset switching, `morning`/`afternoon`/`sunset`/`night`, `clear`/`rain`/`fog`, `KeyW` movement (`2.51 m`), `Hidden Islands` streaming (`144` calls), mobile `390×844 @2×` viewport (`57.8 fps`).
- **Full client suite (baseline run)**: `26/27` files passed (`151/152` tests). One **pre-existing** failure unrelated to Garden in `src/components/privacy/ConsentBanner.test.tsx` (`DPDP_NOTICE_VERSION` check from PR #7 on `main`), left untouched.

## Remaining Limitations & Untested Paths

- **Draw calls at `entrance` (`625` vs `548` baseline)** and **triangle count (`767k` vs `376k`)** are higher at the dense central hub due to hero landmarks, branching multi-lobe trees, multi-blade grass tufts, and shadow-pass double-submission, though frame rates remain solid (`41–46 fps` desktop on Intel HD 620, `57.8 fps` mobile). Further draw-call pooling (merging static cabin/treehouse/parkour pieces) would raise FPS further if needed.
- **Hidden Islands palm crowns & shore edges**: Palm frond vertex shading can be enriched further, and coarse `segs=18` terrain triangles show mild angular steps where shallow sand meets the coastal lagoon plane.
- **Rock shading**: `IcosahedronGeometry` vertices remain unmerged, giving rocks a crisp stylized faceted silhouette alongside smooth-shaded trees.
- **Mobile HUD right edge (`390px`)**: Existing `GardenHUD.tsx` top-right icon buttons slightly clip the Trophy/Pause buttons on narrow `390px` screens (pre-existing UI issue; left untouched to keep changes strictly scoped to 3D visual quality).
- **Untested on this run**: Physical iOS/Android hardware (only Chrome mobile emulation at `390×844` was run), Safari/Firefox WebGL drivers, live authenticated account save persistence against backend API, full end-to-end quest completion / rune puzzle / parkour finish playthrough, and live WebGL context-loss UI recovery trigger (code path preserved unchanged).
- **No `EffectComposer` post-processing**: Deliberately avoided fullscreen bloom/volumetric passes to protect Intel HD 620 and mobile frame rates; used lightweight additive halo sprites and soft shaft cones instead.
