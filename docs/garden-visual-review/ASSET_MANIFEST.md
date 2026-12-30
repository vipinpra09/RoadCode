# RoadCode Garden — Asset & License Manifest

All 3D assets, textures, shaders, and audio used in RoadCode Garden (Enchanted Bamboo Sanctuary visual upgrade) are **100% original procedural assets generated at runtime** in TypeScript/Canvas2D/GLSL. No external glTF/GLB models, photographs, scraped assets, proprietary game assets, or paid asset packs were added.

| Category | Asset / Generator | Source File | Method | License | Attribution Required |
| --- | --- | --- | --- | --- | --- |
| Terrain & strata | Chunk terrain planes + world-space GLSL breakup & strata shader | `client/src/garden/engine/chunkManager.ts` | Procedural `PlaneGeometry` + `onBeforeCompile` | Original / MIT (RoadCode) | None |
| Ground microdetail | Seamless meadow/soil brushstroke map (256×256) | `client/src/garden/engine/textures.ts` (`createGroundDetailTexture`) | Procedural `DataTexture` | Original / MIT (RoadCode) | None |
| Tree variants | Branching oak, blossom, wisteria, alpine pine, umbrella acacia, coconut palm | `client/src/garden/engine/geometryBuilders.ts`, `vegetation.ts`, `chunkManager.ts` | Procedural merged `BufferGeometry` + vertex AO + wind shader | Original / MIT (RoadCode) | None |
| Bamboo groves | Tapered curved culms with built-in node ridges & feathery sprig cards (256×256 alpha cutout) | `geometryBuilders.ts`, `textures.ts` (`createBambooLeafCardTexture`) | Procedural geometry + Canvas2D alpha texture | Original / MIT (RoadCode) | None |
| Understory & flowers | Multi-blade curved grass tufts, fern rosettes, layered shrubs, 5-petal wildflowers, bioluminescent mushrooms | `geometryBuilders.ts`, `vegetation.ts`, `chunkManager.ts` | Procedural instanced `BufferGeometry` | Original / MIT (RoadCode) | None |
| Rocks & cliffs | Stratified mossy boulders & waterfall gorge cliff formations | `geometryBuilders.ts` (`buildSculptedRockGeo`), `waterAndWaterfall.ts` | Procedural vertex-displaced geometry + moss vertex colors | Original / MIT (RoadCode) | None |
| Timber, bark, stone & shingles | Wood planks, vertical bark, ashlar mossy stone, terracotta shingles, woven rug, welcome sign (256×256–512×256) | `client/src/garden/engine/textures.ts` | Procedural Canvas2D `CanvasTexture` | Original / MIT (RoadCode) | None |
| Sprites & VFX | Glow halo, billowing mist puff, tapered blossom petal, feathered contact shadow (128×128) | `client/src/garden/engine/textures.ts` | Procedural Canvas2D `CanvasTexture` | Original / MIT (RoadCode) | None |
| Water & waterfall | Pond & lagoon water shader (Fresnel, ripples, caustics, shore foam), dual-layer waterfall shader | `client/src/garden/engine/waterAndWaterfall.ts` | Original GLSL `ShaderMaterial` | Original / MIT (RoadCode) | None |
| Sky & weather | Gradient sky dome + sun halo + moon disc, twinkling stars, batched clouds, rain streaks | `client/src/garden/engine/skyAndWeather.ts` | Original GLSL + `InstancedMesh` | Original / MIT (RoadCode) | None |
| Zuno & Player rigs | Plush Fresnel rim-lit panda companion & sculpted explorer avatar | `client/src/garden/engine/zunoRig.ts`, `playerRig.ts` | Procedural rigged meshes + Canvas2D fur textures | Original / MIT (RoadCode) | None |
| Wildlife | Sculpted Meadow Deer (branching antlers), Highland/Meadow Cow, Savannah Lion (layered mane), butterflies, birds, koi | `client/src/garden/engine/wildlifeEcosystem.ts`, `wildlifeAndFx.ts` | Procedural rigged meshes + Canvas2D fur textures | Original / MIT (RoadCode) | None |
| Runtime dependency | Three.js `0.188.0` (`BufferGeometryUtils.mergeGeometries`) | `node_modules/three` | Existing repo dependency | MIT License | Copyright (c) three.js authors |

## External Asset Downloads
- **Total external network bytes added:** `0 B`
- **Impact on non-Garden routes:** `0 B` (Garden remains fully lazy-loaded via `React.lazy(() => import('./pages/GardenPage'))`)
